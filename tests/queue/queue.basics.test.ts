import { describe, expect, it, vi } from "vitest";
import Queue from "../../src/queue/queue.js";
import { makeQueue, makeItem } from "../helpers.js";

// TODO: tests mutate queue internals directly (items.push, queueState); consider using public methods where practical.

/**
 * Small queue suite tests.
 *
 * The resolve-listener tests are the important ones here: enqueue() does not
 * add items, the extractor's "resolve" event does. That listener also starts
 * playback when the queue was idle, which is the only path that begins audio
 * without a command calling playNext directly.
 *
 * The loop-control tests cover the flags only. What those flags DO to the
 * pointer is in queue.pointer.test.ts.
 */
describe("Queue basics", () => {
  it("reports empty and size", () => {
    const { queue } = makeQueue();
    expect(queue.isEmpty()).toBe(true);
    expect(queue.size()).toBe(0);

    queue.items.push(makeItem("a"));
    expect(queue.isEmpty()).toBe(false);
    expect(queue.size()).toBe(1);
  });

  //TODO: Rework peek. Doesn't make much sense to throw on common operation.
  it("peek throws on an empty queue", () => {
    const { queue } = makeQueue();
    expect(() => queue.peek()).toThrow("Queue is empty");
  });

  it("peek returns the item at the pointer", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue._pointer = 1;

    expect(queue.peek().original_url).toBe("b");
  });

  // enqueue() requests adding items to the queue. We skip that part directly to add items through the extractor. See queue.enqueue.test.ts.
  it("adds resolved items to the queue", () => {
    const { queue, extractor } = makeQueue();

    extractor.resolveItem(makeItem("a"));

    expect(queue.items).toHaveLength(1);
    expect(queue.items[0].original_url).toBe("a");
  });

  // The only path that starts audio without a command calling playNext.
  // The idle -> playing flip and the play call both happen inside the
    // resolve listener, so we wait for the async playNext chain to settle.
  it("starts playing when the first item resolves on an idle queue", async () => {
    const { queue, player, extractor } = makeQueue();

    extractor.resolveItem(makeItem("a"));

      await vi.waitFor(() => {
        expect(queue.queueState.status).toBe("playing");
        expect(player.played).toHaveLength(1);
      });
  });

  // Adding a song to a playing queue must not interrupt the current song.
  // The item is queued; playback continues untouched.
  it("does not start playback when an item resolves while already playing", async () => {
    const { queue, player, extractor } = makeQueue();
    queue.queueState.status = "playing";

    extractor.resolveItem(makeItem("a"));

    await vi.waitFor(() => {
      expect(queue.items).toHaveLength(1);
      expect(player.played).toHaveLength(0);
    });
  });
});

describe("Queue construction", () => {
  // The extractor argument is optional. Production constructs Queue with only
  // a player, so the default must be a working extractor, not undefined.
  it("creates a real extractor when none is injected", () => {
    const { player } = makeQueue();

    const queue = new Queue(player);

    // The default is the yt-dlp extractor, which is an EventEmitter.
    expect(typeof queue.urlExtractor.on).toBe("function");
    expect(typeof queue.urlExtractor.requestItems).toBe("function");
  });

  it("starts idle with an empty queue and no resource", () => {
    const { queue } = makeQueue();

    expect(queue.queueState.status).toBe("idle");
    expect(queue.items).toEqual([]);
    expect(queue.resource).toBeNull();
    expect(queue.pointer).toBe(0);
    expect(queue.currentIndex).toBe(0);
  });
});

describe("Queue loop controls", () => {
  it("defaults to none and updates loopMode via setLoopMode", () => {
    const { queue } = makeQueue();

    expect(queue.loopMode).toBe("none");

    queue.setLoopMode("current");
    expect(queue.loopMode).toBe("current");

    queue.setLoopMode("playlist");
    expect(queue.loopMode).toBe("playlist");

    queue.setLoopMode("none");
    expect(queue.loopMode).toBe("none");
  });

  // In playlist loop mode, reaching items.length wraps instead of ending the queue.
  it("never reports the end in playlist loop mode", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"));
    queue._pointer = 1;
    queue.setLoopMode("playlist");

    expect(queue._reachedEnd()).toBe(false);
  });

  it("reports the end when the pointer passes the last item in none or current mode", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"));
    queue._pointer = 1;

    expect(queue._reachedEnd()).toBe(true);

    queue.setLoopMode("current");
    expect(queue._reachedEnd()).toBe(true);
  });
});
