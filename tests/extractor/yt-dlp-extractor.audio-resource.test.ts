import { PassThrough } from "stream";
import {
  AudioPlayerStatus,
  NoSubscriberBehavior,
  createAudioPlayer,
} from "@discordjs/voice";
import { afterEach, describe, expect, it } from "vitest";
import Yt_dlp_Extractor, {
  InvalidStreamUrl,
} from "../../src/extractor/Yt-dlp_Extractor.mjs";

// Integration tests for Yt_dlp_Extractor.createAudioResource() with a real AudioPlayer.
// Stubs only createStream so demuxProbe and @discordjs/voice still run without hitting the network.
describe("Yt_dlp_Extractor.createAudioResource", () => {
  const players: ReturnType<typeof createAudioPlayer>[] = [];
  const streams: PassThrough[] = [];

  afterEach(() => {
    for (const player of players.splice(0)) {
      player.stop(true);
    }
    for (const stream of streams.splice(0)) {
      stream.destroy();
    }
  });

  // Replaces the network fetch with an in-memory stream and writes initial bytes
  // so demuxProbe does not wait forever trying to read them.
  function makeExtractor() {
    const stream = new PassThrough();
    streams.push(stream);
    stream.write(Buffer.alloc(3840));

    const extractor = new Yt_dlp_Extractor();
    extractor.createStream = async () => stream;
    return { extractor, stream };
  }

  it("produces a resource the real AudioPlayer accepts", async () => {
    const { extractor } = makeExtractor();

    const resource = await extractor.createAudioResource(
      "https://example.test/track",
    );

    const player = createAudioPlayer({
      behaviors: { noSubscriber: NoSubscriberBehavior.Play },
    });
    players.push(player);

    player.play(resource);

    // Fail explicitly if the player stayed idle and rejected the resource.
    // This also lets TypeScript know state.resource exists below.
    const state = player.state;
    if (state.status === AudioPlayerStatus.Idle) {
      throw new Error("player stayed idle: it rejected the resource");
    }
    expect(state.resource).toBe(resource);
  });

  it("rejects an empty stream url before touching the network", async () => {
    const extractor = new Yt_dlp_Extractor();
    let fetched = false;
    extractor.createStream = async () => {
      fetched = true;
      return new PassThrough();
    };

    await expect(extractor.createAudioResource("")).rejects.toBeInstanceOf(
      InvalidStreamUrl,
    );
    expect(fetched).toBe(false);
  });

  it("propagates a failed fetch as InvalidStreamUrl", async () => {
    const extractor = new Yt_dlp_Extractor();
    extractor.createStream = async () => {
      throw new InvalidStreamUrl("Failed to fetch stream url", "https://x");
    };

    await expect(
      extractor.createAudioResource("https://example.test/track"),
    ).rejects.toBeInstanceOf(InvalidStreamUrl);
  });
});
