import { youtubeDl as youtubedl } from "youtube-dl-exec";
import {
  demuxProbe,
  createAudioResource,
  type AudioResource,
} from "@discordjs/voice";
import { spawn } from "child_process";
import { Readable } from "stream";
import type { ReadableStream as WebReadableStream } from "stream/web";
import { logger } from "../utils/logger/logger.mjs";
import { Item } from "../queue/Item.js";
import { IUrlExtractor } from "./UrlExtractor.js";

type PlaylistEntry = {
  url?: string | null;
  channel?: string | null;
  title?: string;
  [key: string]: unknown;
};

type PlaylistMetadata = {
  entries: PlaylistEntry[];
  [key: string]: unknown;
};

type StoppableProcess = {
  emit(event: string): boolean;
  kill(): unknown;
};

type UrlType = { type: "single" | "playlist" | "invalid" };

export class YtDlpExtractError extends Error {
  url: string | null;

  constructor(message: string, url: string | null) {
    super(message);
    this.name = "YtDlpExtractError";
    this.url = url;
  }
}

export class InvalidStreamUrl extends Error {
  url: string | null;

  constructor(message: string, url: string | null) {
    super(message);
    this.name = "noStreamUrlError";
    this.url = url;
  }
}

async function probeAndCreateResource(
  readableStream: Readable,
): Promise<AudioResource> {
  const { stream, type } = await demuxProbe(readableStream);
  return createAudioResource(stream, { inputType: type });
}

export default class Yt_dlp_Extractor extends IUrlExtractor {
  resolve_requests: StoppableProcess[];
  expirationTime: number;
  override options: Record<string, unknown>;

  constructor(options: Record<string, unknown> | null = null) {
    super();
    // Video urls expire after 6 hours usually.
    this.resolve_requests = [];
    this.expirationTime = 60 * 50 * 6;
    this.options = options ?? {
      dumpSingleJson: true,
      noCheckCertificates: true,
      noWarnings: true,
      preferFreeFormats: true,
      format: "bestaudio[protocol*=https]",
      audioFormat: "opus",
      audioQuality: "0",
      skipDownload: true,
      cookies: "cookies.txt",
      addHeader: ["referer:youtube.com", "user-agent:googlebot"],
    };
  }

  async getStreamUrl(url: string): Promise<string> {
    const urlType = this._validateUrl(url);
    if (urlType.type === "single") {
      return await this.getStreamSingleUrl(url);
    } else if (urlType.type === "playlist") {
      return await this.getStreamSingleUrl(
        this.getPlaylistUrls(url as unknown as PlaylistMetadata)[0],
      );
    } else {
      throw new Error("Invalid URL");
    }
  }

  async requestItems(url: string): Promise<Item[] | number> {
    logger.debug(`Requesting items for URL: ${url}`);
    const urlType = this._validateUrl(url);
    if (urlType.type === "single") {
      logger.debug("Single URL detected");
      const metadata = (await this.getSingleMetadata(url)) as {
        requested_downloads: { url: string }[];
      };
      const item = new Item(url, metadata.requested_downloads[0].url, metadata);
      this.emit("resolve", item);
      return [item];
    } else if (urlType.type === "playlist") {
      // TODO: Single and playlist should be handled the same way
      logger.debug("Getting playlist metadata");
      const metadata = (await this.getPlaylistMetadata(
        url,
      )) as unknown as PlaylistMetadata;
      const items = this.getPlaylistItems(metadata);
      this._resolveItems(items);
      return 0;
    } else {
      throw new Error("Invalid URL");
    }
  }

  async getMetadata(url: string): Promise<unknown> {
    logger.debug(`Getting metadata for URL: ${url}`);
    const urlType = this._validateUrl(url);
    if (urlType.type === "single") {
      logger.debug("Single URL detected");
      return await this.getSingleMetadata(url);
    } else if (urlType.type === "playlist") {
      logger.debug("Playlist URL detected");
      return await this.getPlaylistMetadata(url);
    } else {
      throw new Error("Invalid URL");
    }
  }

  async getSingleMetadata(url: string): Promise<unknown> {
    return new Promise((resolve, reject) => {
      let databuffer = ""; // This variable will accumulate data from stdout

      const child_spawn = spawn(
        "yt-dlp",
        [
          url,
          "--dump-single-json",
          "--no-check-certificates",
          "--no-warnings",
          "--prefer-free-formats",
          "--format",
          "bestaudio[protocol*=https]",
          "--audio-format",
          "opus",
          "--audio-quality",
          "0",
          "--skip-download",
          "--cookies",
          "cookies.txt",
          "--add-header",
          "referer:youtube.com",
          "--add-header",
          "user-agent:googlebot",
        ],
        {
          detached: false,
          stdio: ["ignore", "pipe", "pipe"],
        },
      );

      child_spawn.stdout.on("data", (data: Buffer) => {
        databuffer += data.toString();
      });

      child_spawn.stderr.on("data", (data: Buffer) => {
        logger.error(`yt-dlp stderr: ${data.toString()}`);
      });

      child_spawn.on("close", (code: number | null) => {
        if (code === 0) {
          // Process exited successfully
          try {
            // Take the last non-empty line in case yt-dlp prints warnings before the JSON object.
            const lines = databuffer
              .split("\n")
              .filter((line) => line.trim() !== "");
            const lastLine = lines[lines.length - 1];

            if (lastLine === "" || lastLine === "null") {
              logger.warn(
                "Empty or null line received from yt-dlp, item might be unavailable.",
              );
              return reject(new Error("Empty or null metadata received."));
            }

            const resource = JSON.parse(lastLine);
            if (!resource.requested_downloads && !resource.entries) {
              // yt-dlp returns 'entries' for playlists
              logger.error(`Invalid metadata for song: ${url}`);
              return reject(new Error(`Invalid metadata for URL: ${url}`));
            }
            resolve(resource);
          } catch (error) {
            logger.error(
              `Error parsing JSON from yt-dlp output for ${url}: ${error}`,
            );
            const message =
              error instanceof Error ? error.message : String(error);
            reject(
              new Error(`Error parsing JSON from yt-dlp output: ${message}`),
            );
          }
        } else {
          // Process exited with an error code
          logger.error(
            `yt-dlp process exited with code ${code} for URL: ${url}`,
          );
          reject(new Error(`yt-dlp process exited with code ${code}`));
        }
      });

      child_spawn.on("error", (err: Error) => {
        logger.error(`Failed to start yt-dlp process: ${err}`);
        reject(err);
      });
    });
  }

  // Method to get the URL using yt-dlp
  async getStreamSingleUrl(url: string): Promise<string> {
    try {
      // youtube-dl-exec's RequestedDownload type omits `url`, though yt-dlp returns it.
      const resource = (await youtubedl(url, this.options)) as unknown as {
        requested_downloads: { url: string }[];
      };
      return resource.requested_downloads[0].url;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`Error extracting stream URL for ${url}: ${message}`);
      throw new YtDlpExtractError(
        `Error extracting stream URL for ${url}`,
        url,
      );
    }
  }

  // Method to check if a URL is valid and determine its type
  _validateUrl(url: string): UrlType {
    const youtubeRegex =
      /^(https?:\/\/)?(www\.|m\.)?(youtube\.com|youtu\.?be)\/.+$/;
    if (youtubeRegex.test(url)) {
      if (
        url.includes("list=") ||
        url.includes("playlist?list=") ||
        url.includes("playlist?")
      ) {
        return { type: "playlist" };
      }
      return { type: "single" };
    } else {
      return { type: "invalid" };
    }
  }

  async getPlaylistMetadata(url_playlist: string) {
    // add to options flat-playlist
    const opt = {
      ...this.options,
      flatPlaylist: true,
    };
    const metadata = await youtubedl(url_playlist, opt);

    return metadata;
  }

  // Resolves playlist items in a batch and stops once accumulated duration passes expirationTime.
  async _resolveItems(items: Item[]): Promise<void> {
    let urls: string[] = [];
    const metadatas: unknown[] = [];
    for (let i = 0; i < items.length; i++) {
      const url = items[i].original_url;
      urls.push(url);
      metadatas.push(items[i].metadata);
    }
    const child_spawn = spawn(
      "yt-dlp",
      [
        ...urls,
        "--dump-single-json",
        "--no-check-certificates",
        "--no-warnings",
        "--prefer-free-formats",
        "--format",
        "bestaudio[protocol*=https]",
        "--audio-format",
        "opus",
        "--audio-quality",
        "0",
        "--skip-download",
        "--cookies",
        "cookies.txt",
        "--add-header",
        "referer:youtube.com",
        "--add-header",
        "user-agent:googlebot",
      ],
      {
        detached: false,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let databuffer = "";
    let url_index = 0;
    let acumulated_duration = 0;
    child_spawn.stdout.on("data", async (data: Buffer) => {
      const dataString = data.toString();
      databuffer += dataString;
      let newlineIndex: number;
      while ((newlineIndex = databuffer.indexOf("\n")) !== -1) {
        const str_metadata = databuffer.substring(0, newlineIndex);
        databuffer = databuffer.substring(newlineIndex + 1);
        try {
          if (str_metadata === "" || str_metadata == "null") {
            logger.warn("Empty line while parsing JSON, item unavailable");
            url_index += 1;
            continue;
          }
          const url = urls[url_index];
          const metadata = JSON.parse(str_metadata);
          if (!metadata.requested_downloads) {
            logger.error(`Invalid metadata for song: ${url}`);
          }
          // Retrieve and update the item before emitting resolve.
          const item = items[url_index];
          item.metadata = metadata;
          item.stream_url = metadata.requested_downloads[0].url;
          this.emit("resolve", item);
          url_index += 1;
          if (metadata.duration) {
            acumulated_duration += metadata.duration;
          } else {
            logger.warn(`No duration found for item: ${url}`);
          }
          if (acumulated_duration > this.expirationTime) {
            logger.debug(
              `Total duration of ${acumulated_duration} seconds reached. Stopping item resolution.`,
            );
            child_spawn.kill();
            break;
          }
        } catch (error) {
          logger.error(`Error parsing JSON: ${error}`);
        }
      }
    });
    child_spawn.stderr.on("data", (data: Buffer) => {
      logger.error(`Error: ${data}`);
    });
    // Custom event emitted by stopResolveRequests().
    child_spawn.on("stopped" as "close", () => {
      logger.debug("Child process stopped");
      if (databuffer.length > 0) {
        logger.error("Error: Buffer not empty");
        throw new Error("Buffer not empty");
      }
      urls = [];
      items = [];
      url_index = 0;
      databuffer = "";
    });
    child_spawn.on("close", (code: number | null) => {
      if (databuffer.length > 0) {
        logger.error("Error: Buffer not empty");
        throw new Error("Buffer not empty");
      }
      if (url_index < urls.length) {
        logger.debug(
          `Not all URLs were resolved. ${urls.length - url_index} left.`,
        );
        for (let i = url_index; i < urls.length; i++) {
          const item = items[i];
          this.emit("resolve", item);
        }
      }
      if (code !== 0) {
        logger.error(`Child process exited with code ${code}`);
      }
    });

    child_spawn.on("error", (err: Error) => {
      throw new Error(`Child process error: ${err}`);
    });
    this.resolve_requests.push(child_spawn);
  }

  stopResolveRequests(): void {
    logger.debug("Stopping resolve requests");
    for (const request of this.resolve_requests) {
      request.emit("stopped");
      request.kill();
    }
    this.resolve_requests = [];
  }

  getPlaylistUrls(metadata: PlaylistMetadata): string[] {
    const urls: string[] = [];
    for (const item of metadata.entries) {
      if (item.url) {
        if (item.channel !== null && item.title !== "[Deleted video]") {
          urls.push(item.url);
        }
      }
    }
    return urls;
  }

  getPlaylistItems(metadata: PlaylistMetadata): Item[] {
    const items: Item[] = [];
    for (const entry of metadata.entries) {
      if (entry.url) {
        if (entry.channel !== null && entry.title !== "[Deleted video]") {
          const item = new Item(entry.url, null, entry);
          items.push(item);
        }
      }
    }
    return items;
  }

  createStream(url: string): Promise<Readable> {
    logger.debug(`Creating stream from URL: ${url}`);
    return fetch(url).then((response) => {
      if (!response.ok) {
        logger.error(`Failed to fetch stream URL: ${response.statusText}`);
        logger.error(`Response status: ${response.status}`);
        throw new InvalidStreamUrl("Failed to fetch stream url", url);
      }
      return Readable.fromWeb(response.body as WebReadableStream);
    });
  }

  async createAudioResource(url: string): Promise<AudioResource> {
    if (!url) {
      throw new InvalidStreamUrl(`Invalid stream URL: ${url}`, url);
    }
    logger.debug(`creating audio resource from URL: ${url}`);
    const stream = await this.createStream(url);
    return await probeAndCreateResource(stream);
  }
}
