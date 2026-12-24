import { describe, expect, it } from "vitest";
import { makeQueue, makeItem } from "../helpers.js";

// Tests pointer movement methods (setPointer, advancePointer, rewindToCurrent) and loop rules.
// TODO: tests mutate queue internals directly (items.push, _pointer, currentIndex, queueState); consider using public methods where practical.
describe("Queue pointer", () => {
  // skip with no loop just moves the pointer to the target index.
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

  // Empty queue collapses any pointer write to 0 so stale pointers don't survive stop().
  it("resets to 0 when the queue is empty", () => {
    const { queue } = makeQueue();
    // TODO: sets internal _pointer directly; consider setting up via normal methods if possible.
    queue._pointer = 4;

    queue.setPointer(2);

    expect(queue.pointer).toBe(0);
  });

  // In current loop mode, advancePointer() keeps the pointer in place so the current song repeats.
  it("stays on the same index on advancePointer in current loop mode", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"), makeItem("c"));
    queue.setLoopMode("current");
    queue.setPointer(1);

    queue.advancePointer();

    expect(queue.pointer).toBe(1);
  });

  // Finishing the last song in current loop mode keeps pointer on that song and replays it.
  it("replays the last song when it finishes in current loop mode", async () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    queue.setLoopMode("current");
    queue.setPointer(1);

    await queue.playNext();

    expect(queue.currentIndex).toBe(1);
    expect(queue.pointer).toBe(1);
    expect(queue._reachedEnd()).toBe(false);

    await queue.playNext();

    expect(queue.currentIndex).toBe(1);
    expect(player.played).toHaveLength(2);
  });

  // Calling skip() with no argument moves past currentIndex even in current loop mode
  // where pointer stayed on the repeating track.
  it("advances past currentIndex on skip() with no argument in current loop mode", async () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    queue.setLoopMode("current");

    await queue.playNext();
    expect(queue.currentIndex).toBe(0);
    expect(queue.pointer).toBe(0);

    queue.skip();

    expect(queue.pointer).toBe(1);
  });

  // Skipping past the end in current loop mode clamps to items.length and ends the queue.
  it("ends the queue when skipping past the end in current loop mode", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    queue.setLoopMode("current");
    let ended = 0;
    queue.on("queueEnd", () => ended++);

    queue.skip(2);

    expect(queue.pointer).toBe(2);
    expect(queue._reachedEnd()).toBe(true);
    expect(ended).toBe(1);
    expect(queue.queueState.status).toBe("idle");
  });

  // rewindToCurrent() puts pointer back on currentIndex so replay() retries the failed track.
  it("rewinds pointer to currentIndex on rewindToCurrent", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"), makeItem("c"));
    // TODO: mutates currentIndex directly instead of starting playback.
    queue.currentIndex = 1;
    queue.setPointer(2);

    queue.rewindToCurrent();

    expect(queue.pointer).toBe(1);
  });
});
