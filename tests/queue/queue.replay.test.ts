import { describe, expect, it, vi } from "vitest";
import { makeQueue, makeItem } from "../helpers.js";

// TODO: tests mutate queue internals directly (items.push, _pointer, currentIndex, queueState); consider using public methods where practical.

// Tests replay() retry counting, budget exhaustion, and resetting tries when the song changes.
describe("Queue.replay", () => {
  // Tracks which song is being retried in last_replayed so a later song can reset tries.
  it("retries the current song and increments tries", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    queue.currentIndex = 1;
    queue._pointer = 1;

    queue.replay();

    expect(queue.queueState.replay.tries).toBe(1);
    expect(queue.queueState.replay.replaying).toBe(true);
    expect(queue.queueState.replay.last_replayed).toBe(1);
  });

  // Keeps a broken track from retrying forever. Note that the cycle is 5 calls
  // (4 retries then a reset), so 10 calls lands on false by parity; the next test is deterministic.
  it("gives up after repeated failures instead of retrying forever", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    queue.currentIndex = 1;
    queue._pointer = 1;

    for (let i = 0; i < 10; i++) {
      queue.replay();
    }

    expect(queue.queueState.replay.replaying).toBe(false);
  });

  // Starts one call away from the retry limit instead of looping.
  it("clears the retry budget and advances to the next song once exhausted", async () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    queue.currentIndex = 0;
    queue._pointer = 0;
    queue.queueState.replay = {
      replaying: true,
      last_replayed: 0,
      tries: 4,
    };

    queue.replay();

    expect(queue.queueState.replay.tries).toBe(0);
    expect(queue.queueState.replay.replaying).toBe(false);
    // skip(currentIndex + 1) moves to index 1 and starts playing "b".
    await vi.waitFor(() => {
      expect(queue.currentIndex).toBe(1);
      expect(queue.pointer).toBe(2);
      expect(player.played).toHaveLength(1);
    });
  });

  // If the failing song is the last one (and not looping), exhausting retries reaches the end of the queue.
  it("reaches the end of the queue when the last song exhausts retries", () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    queue.currentIndex = 1;
    queue._pointer = 1;
    queue.queueState.replay = {
      replaying: true,
      last_replayed: 1,
      tries: 4,
    };
    let ended = 0;
    queue.on("queueEnd", () => ended++);

    queue.replay();

    expect(queue.queueState.replay.tries).toBe(0);
    expect(queue.queueState.replay.replaying).toBe(false);
    expect(queue.pointer).toBe(2);
    expect(ended).toBe(1);
    expect(queue.queueState.status).toBe("idle");
    expect(player.played).toHaveLength(0);
  });

  // Without this reset, a second broken track would have no retries left.
  it("resets tries when replaying a different song", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"), makeItem("c"));
    queue.queueState.status = "playing";

    queue.currentIndex = 0;
    queue._pointer = 0;
    queue.replay();
    queue.replay();
    expect(queue.queueState.replay.tries).toBe(2);

    queue.currentIndex = 2;
    queue._pointer = 2;
    queue.replay();

    expect(queue.queueState.replay.tries).toBe(1);
    expect(queue.queueState.replay.last_replayed).toBe(2);
  });

  // After the error handler clears replaying, the next retry must set it back
  // before writing pointer so it stays on currentIndex instead of rewinding.
  it("pins pointer to currentIndex on retry when replaying was cleared", () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    player.state = { status: "playing" as never };
    queue.currentIndex = 1;
    queue._pointer = 1;
    queue.queueState.replay = {
      replaying: false,
      last_replayed: 1,
      tries: 1,
    };

    queue.replay();

    expect(queue.pointer).toBe(1);
    expect(queue.queueState.replay.tries).toBe(2);
    expect(queue.queueState.replay.replaying).toBe(true);
  });
});
