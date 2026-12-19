import { EventEmitter } from "events";
import { AudioPlayerStatus, AudioResource } from "@discordjs/voice";
import Queue from "../src/queue/queue.js";
import type {
  QueueExtractor,
  QueueItem,
  QueuePlayer,
} from "../src/queue/queue.js";

// Shared fakes and factories for the Queue tests. See tests/README.md for the state model.

// Stands in for @discordjs/voice AudioPlayer.
export class FakePlayer extends EventEmitter implements QueuePlayer {
  state: { status: AudioPlayerStatus } = { status: AudioPlayerStatus.Idle };
  // One fake connection so the playable condition in _onPlayerIdle passes.
  playable: unknown[] = [{ connection: {} }];
  // Records what Queue handed to play, so tests can assert it played.
  played: AudioResource[] = [];

  play(resource: AudioResource) {
    this.played.push(resource);
    this.state = { status: AudioPlayerStatus.Playing };
    return Promise.resolve();
  }

  stop() {
    const prev = this.state;
    this.state = { status: AudioPlayerStatus.Idle };
    this.emit("stateChange", prev, this.state);
  }
}

// Stands in for Yt_dlp_Extractor and records requests without spawning yt-dlp.
export class FakeExtractor extends EventEmitter implements QueueExtractor {
  requested: (string | string[])[] = [];
  resolvedItems: QueueItem[][] = [];
  stopped = false;
  // Set this to make createAudioResource() reject and exercise the error branches in playNext().
  failWith: Error | null = null;

  stopResolveRequests() {
    this.stopped = true;
  }

  requestItems(urls: string | string[]) {
    this.requested.push(urls);
    return Promise.resolve();
  }

  createAudioResource(url: string): Promise<AudioResource> {
    if (this.failWith) {
      return Promise.reject(this.failWith);
    }
    // This only needs to be an object Queue can pass to play.
    // The cast is here because a real AudioResource has many more fields.
    return Promise.resolve({ url } as unknown as AudioResource);
  }

  _resolveItems(items: QueueItem[]) {
    this.resolvedItems.push(items);
    return Promise.resolve();
  }

  // Simulate the extractor resolving an item.
  resolveItem(item: QueueItem) {
    this.emit("resolve", item);
  }
}

// Builds a minimal queue item. Pass null for stream_url to simulate an expired playlist entry.
export function makeItem(
  original_url: string,
  stream_url: string | null = "s",
): QueueItem {
  return { original_url, stream_url, metadata: {} };
}

// Builds an idle, empty Queue wired to the fakes.
export function makeQueue() {
  const player = new FakePlayer();
  const extractor = new FakeExtractor();
  const queue = new Queue(player, extractor);
  return { queue, player, extractor };
}
