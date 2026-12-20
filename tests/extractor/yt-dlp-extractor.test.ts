import { EventEmitter } from "events";
import { afterEach, describe, expect, it, vi } from "vitest";
import Yt_dlp_Extractor, {
  InvalidStreamUrl,
  YtDlpExtractError,
} from "../../src/extractor/Yt-dlp_Extractor.js";
import { Item } from "../../src/queue/Item.js";

// Tests that prove current behaviour before migrating to typescript
describe("Yt_dlp_Extractor", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("preserves name, message, and url on custom errors", () => {
    const extractErr = new YtDlpExtractError("failed", "https://youtu.be/a");
    expect(extractErr.name).toBe("YtDlpExtractError");
    expect(extractErr.message).toBe("failed");
    expect(extractErr.url).toBe("https://youtu.be/a");

    // Current error name is "noStreamUrlError", pinned here so migration does not change
    const streamErr = new InvalidStreamUrl("bad", "https://youtu.be/b");
    expect(streamErr.name).toBe("noStreamUrlError");
    expect(streamErr.message).toBe("bad");
    expect(streamErr.url).toBe("https://youtu.be/b");
  });

  it("sets default yt-dlp options when none are passed", () => {
    const extractor = new Yt_dlp_Extractor();

    expect(extractor.options).toMatchObject({
      dumpSingleJson: true,
      skipDownload: true,
      format: "bestaudio[protocol*=https]",
    });
    expect(extractor.resolve_requests).toEqual([]);
  });

  it("keeps custom options when provided", () => {
    const custom = { format: "bestaudio" };
    const extractor = new Yt_dlp_Extractor(custom);

    expect(extractor.options).toBe(custom);
  });

  describe("_validateUrl", () => {
    it("recognizes single YouTube URLs", () => {
      const extractor = new Yt_dlp_Extractor();

      expect(
        extractor._validateUrl("https://www.youtube.com/watch?v=abc"),
      ).toEqual({ type: "single" });
      expect(extractor._validateUrl("https://youtu.be/abc")).toEqual({
        type: "single",
      });
      expect(extractor._validateUrl("https://m.youtube.com/watch?v=abc")).toEqual(
        { type: "single" },
      );
    });

    it("recognizes playlist YouTube URLs", () => {
      const extractor = new Yt_dlp_Extractor();

      expect(
        extractor._validateUrl("https://www.youtube.com/playlist?list=PL123"),
      ).toEqual({ type: "playlist" });
      expect(
        extractor._validateUrl(
          "https://www.youtube.com/watch?v=abc&list=PL123",
        ),
      ).toEqual({ type: "playlist" });
    });

    it("rejects non-YouTube URLs", () => {
      const extractor = new Yt_dlp_Extractor();

      expect(extractor._validateUrl("https://example.com/video")).toEqual({
        type: "invalid",
      });
      expect(extractor._validateUrl("")).toEqual({ type: "invalid" });
    });
  });

  describe("playlist entry helpers", () => {
    const metadata = {
      entries: [
        { url: "https://youtu.be/ok", channel: "Artist", title: "Good song" },
        { url: null, channel: "Artist", title: "Missing url" },
        { url: "https://youtu.be/nullch", channel: null, title: "No channel" },
        {
          url: "https://youtu.be/del",
          channel: "Artist",
          title: "[Deleted video]",
        },
      ],
    };

    it("filters out missing urls, null channels, and deleted videos in getPlaylistUrls", () => {
      const extractor = new Yt_dlp_Extractor();

      expect(extractor.getPlaylistUrls(metadata)).toEqual([
        "https://youtu.be/ok",
      ]);
    });

    // Playlist items start with stream_url = null because the extractor resolves them later.
    it("creates unresolved Item instances in getPlaylistItems", () => {
      const extractor = new Yt_dlp_Extractor();

      const items = extractor.getPlaylistItems(metadata);

      expect(items).toHaveLength(1);
      expect(items[0]).toBeInstanceOf(Item);
      expect(items[0].original_url).toBe("https://youtu.be/ok");
      expect(items[0].stream_url).toBeNull();
      expect(items[0].metadata).toBe(metadata.entries[0]);
    });
  });

  describe("requestItems", () => {
    it("emits resolve with an Item and returns it for a single URL", async () => {
      const extractor = new Yt_dlp_Extractor();
      const fakeMetadata = {
        requested_downloads: [{ url: "https://stream.test/1" }],
      };
      vi.spyOn(extractor, "getSingleMetadata").mockResolvedValue(fakeMetadata);
      const resolved: Item[] = [];
      extractor.on("resolve", (item: Item) => resolved.push(item));

      const result = await extractor.requestItems("https://youtu.be/abc");

      expect(resolved).toHaveLength(1);
      expect(resolved[0]).toBeInstanceOf(Item);
      expect(resolved[0].original_url).toBe("https://youtu.be/abc");
      expect(resolved[0].stream_url).toBe("https://stream.test/1");
      expect(result).toEqual(resolved);
    });

    it("calls _resolveItems and returns 0 for a playlist URL", async () => {
      const extractor = new Yt_dlp_Extractor();
      const playlistMetadata = {
        entries: [{ url: "https://youtu.be/1", channel: "A", title: "One" }],
      };
      // Cast because youtube-dl-exec types this return value as a huge Payload object.
      vi.spyOn(extractor, "getPlaylistMetadata").mockResolvedValue(
        playlistMetadata as never,
      );
      const resolveSpy = vi
        .spyOn(extractor, "_resolveItems")
        .mockResolvedValue(undefined);

      const result = await extractor.requestItems(
        "https://www.youtube.com/playlist?list=PL123",
      );

      expect(resolveSpy).toHaveBeenCalledTimes(1);
      expect(resolveSpy.mock.calls[0][0]).toHaveLength(1);
      expect(result).toBe(0);
    });

    it("throws on an invalid URL", async () => {
      const extractor = new Yt_dlp_Extractor();

      await expect(
        extractor.requestItems("https://example.com/nope"),
      ).rejects.toThrow("Invalid URL");
    });
  });

  describe("getStreamUrl", () => {
    it("returns the stream url for a single URL", async () => {
      const extractor = new Yt_dlp_Extractor();
      vi.spyOn(extractor, "getStreamSingleUrl").mockResolvedValue(
        "https://stream.test/single",
      );

      await expect(
        extractor.getStreamUrl("https://youtu.be/abc"),
      ).resolves.toBe("https://stream.test/single");
    });

    it("throws on an invalid URL", async () => {
      const extractor = new Yt_dlp_Extractor();

      await expect(
        extractor.getStreamUrl("https://example.com/nope"),
      ).rejects.toThrow("Invalid URL");
    });
  });

  describe("createStream", () => {
    it("throws InvalidStreamUrl when fetch returns a non-OK response", async () => {
      const extractor = new Yt_dlp_Extractor();
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: false,
          status: 403,
          statusText: "Forbidden",
        }),
      );

      await expect(
        extractor.createStream("https://stream.test/expired"),
      ).rejects.toBeInstanceOf(InvalidStreamUrl);
    });
  });

  describe("stopResolveRequests", () => {
    it("emits stopped, kills each tracked process, and clears the list", () => {
      const extractor = new Yt_dlp_Extractor();
      const proc = Object.assign(new EventEmitter(), { kill: vi.fn() });
      let stoppedEmitted = false;
      proc.on("stopped", () => {
        stoppedEmitted = true;
      });
      extractor.resolve_requests.push(proc);

      extractor.stopResolveRequests();

      expect(stoppedEmitted).toBe(true);
      expect(proc.kill).toHaveBeenCalledTimes(1);
      expect(extractor.resolve_requests).toEqual([]);
    });
  });
});
