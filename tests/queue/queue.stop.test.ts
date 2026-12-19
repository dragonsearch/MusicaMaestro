import { describe, expect, it } from "vitest";
import { makeQueue, makeItem } from "../helpers.js";

// TODO: tests mutate queue internals directly (items.push, _pointer, currentIndex, queueState); consider using public methods where practical.

// Tests that stop() resets all queue state, clears items, stops pending extraction, and keeps the queue usable.
describe("Queue.stop", () => {
  // Compares the whole object so this test fails if a new field is added to queueState and stop() forgets to reset it.
  it("resets the full queue state", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"));
    queue.queueState.status = "playing";

    queue.stop();

    expect(queue.queueState).toEqual({
      status: "idle",
      errored: false,
      skipped: false,
      replay: { replaying: false, last_replayed: null, tries: 0 },
    });
  });

  // stop() writes _pointer directly because the setter can redirect to currentIndex during replay
  // or ignore the write in current loop mode.
  it("resets pointer and currentIndex", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"), makeItem("c"));
    queue.queueState.status = "playing";
    queue.skip(2);

    queue.stop();

    expect(queue.pointer).toBe(0);
    expect(queue.currentIndex).toBe(0);
  });

  it("clears items and resource", () => {
    const { queue } = makeQueue();
    queue.items.push(makeItem("a"));
    queue.resource = { url: "x" } as never;

    queue.stop();

    expect(queue.items).toEqual([]);
    expect(queue.resource).toBeNull();
  });

  // Stops in-flight playlist extraction so it cannot keep emitting "resolve" and refill a cleared queue.
  it("stops pending resolve requests", () => {
    const { queue, extractor } = makeQueue();

    queue.stop();

    expect(extractor.stopped).toBe(true);
  });

  it("emits queueEnd", () => {
    const { queue } = makeQueue();
    let emitted = 0;
    queue.on("queueEnd", () => emitted++);

    queue.stop();

    expect(emitted).toBe(1);
  });

  // Makes sure a partial reset cannot leave the pointer setter reading undefined and throwing on skip().
  it("leaves the queue usable: skip() does not throw after stop()", () => {
    const { queue } = makeQueue();
    queue.stop();

    expect(() => queue.skip(0)).not.toThrow();
  });

  // Makes sure a player error after stop() does not crash with an uncaught exception.
  it("leaves the queue usable: player error handler does not throw after stop()", () => {
    const { queue, player } = makeQueue();
    queue.stop();

    expect(() => player.emit("error", new Error("boom"))).not.toThrow();
  });
});
