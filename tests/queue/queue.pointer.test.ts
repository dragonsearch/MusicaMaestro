import { describe, expect, it } from "vitest";
import { makeQueue, makeItem } from "../helpers.js";

// Tests the pointer setter branches (replay, loop, empty, negative, end-of-queue).
// TODO: tests mutate queue internals directly (items.push, _pointer, currentIndex, queueState); consider using public methods where practical.
describe("Queue pointer", () => {
  // skip with no loop/replay just moves the pointer.
  it("advances on skip", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"), makeItem("c"));

    queue.skip(2);

    expect(queue.pointer).toBe(2);
  });

  // Skipping past the end wraps back to 0 in playlist loop mode.
  it("wraps to 0 at the end in playlist loop mode", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.setLoopMode("playlist");
    queue.toggleLoop();

    queue.skip(2);

    expect(queue.pointer).toBe(0);
  });

  // Clamps to items.length so _reachedEnd() knows the queue is done.
  it("clamps to the end when not looping", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));

    queue.skip(5);

    expect(queue.pointer).toBe(2);
  });

  // Skip accepts user input, so negative values clamp to 0 instead of going out of bounds.
  it("clamps negative values to 0", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));

    queue.skip(-3);

    expect(queue.pointer).toBe(0);
  });

  // Empty queue collapses any write to 0 so stale pointers don't survive stop().
  it("resets to 0 when the queue is empty", () => {
    const { queue } = makeQueue();
    // TODO: sets internal _pointer directly; consider setting up via normal methods if possible.
    queue._pointer = 4;

    queue.pointer = 2;

    expect(queue.pointer).toBe(0);
  });

  // Guards the early return in `set pointer`: in current loop mode without skip, writes are ignored.
  // This means, we are checking flags in the pointer setter.
  it("ignores writes in current loop mode unless the song was skipped", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"), makeItem("c"));
    queue.setLoopMode("current");
    queue.toggleLoop();
    // TODO: sets internal _pointer directly instead of advancing via skip()/playNext().
    queue._pointer = 1;

    queue.pointer = 2;

    expect(queue.pointer).toBe(1);
  });

  // skip() sets queueState.skipped, which bypasses the current-loop guard.
  // This was functionally defined but probably it is not how it should be done,
  // skipping while on a current loop if the queue ends should probably
  // just end the queue.
  it("wraps to 0 in current loop mode when the song was skipped", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.setLoopMode("current");
    queue.toggleLoop();

    queue.skip(2);

    expect(queue.pointer).toBe(0);
  });

  // When a track errors and replays (replaying = true), any write to pointer
  // is ignored and forced back to currentIndex so it retries the failed track.
  it("pins the pointer to currentIndex while replaying", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"), makeItem("c"));
    // TODO: mutates currentIndex and replay state directly instead of calling replay().
    queue.currentIndex = 1;
    queue.queueState.replay.replaying = true;

    queue.pointer = 2;

    expect(queue.pointer).toBe(1);
  });
});
