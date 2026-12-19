import { AudioPlayerStatus } from "@discordjs/voice";
import { describe, expect, it, vi } from "vitest";
import { makeQueue, makeItem } from "../helpers.js";

// TODO: tests mutate queue internals directly (items.push, _pointer, currentIndex, queueState); consider using public methods where practical.

// Tests how Queue handles AudioPlayer "stateChange" (idle guards) and "error" events,
// plus _restartPlaying().

// Emits "stateChange" -> Idle directly without changing player.state.
function emitIdle(player: ReturnType<typeof makeQueue>["player"]) {
  player.emit("stateChange", {}, { status: AudioPlayerStatus.Idle });
}

describe("Queue player events", () => {
  // If nobody is listening, bail before touching the pointer so the queue is not consumed silently.
  it("does nothing when there is no playable connection", () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"));
    queue.queueState.status = "playing";
    player.playable = [];

    emitIdle(player);

    expect(player.played).toHaveLength(0);
  });

  // After stop() or queue end, an idle queue should ignore Idle events.
  it("does nothing when the queue is not playing", () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"));

    emitIdle(player);

    expect(player.played).toHaveLength(0);
  });

  // Ignore a stale Idle event if the player is already playing so it does not start a second track.
  it("does nothing when the player is already playing", () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"));
    queue.queueState.status = "playing";
    player.state = { status: AudioPlayerStatus.Playing };

    emitIdle(player);

    expect(player.played).toHaveLength(0);
  });

  // _onQueueEmpty() is currently a no-op, so nothing plays when the queue is empty.
  it("does nothing when the queue is empty", () => {
    const { queue, player } = makeQueue();
    queue.queueState.status = "playing";

    emitIdle(player);

    expect(player.played).toHaveLength(0);
  });

  it("keeps the queue playing when it is empty but not ended", () => {
    const { queue, player } = makeQueue();
    queue.queueState.status = "playing";
    // Pinned here because _onQueueEmpty is currently a no-op, so status stays "playing".
    emitIdle(player);

    expect(queue.queueState.status).toBe("playing");
    expect(queue.pointer).toBe(0);
  });

  // When the last song finishes, emit "queueEnd" and flip status back to idle.
  it("ends the queue when the pointer reached the end", () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"));
    queue.queueState.status = "playing";
    queue._pointer = 1;
    let ended = 0;
    queue.on("queueEnd", () => ended++);

    emitIdle(player);

    expect(ended).toBe(1);
    expect(queue.queueState.status).toBe("idle");
    expect(player.played).toHaveLength(0);
  });

  // Normal path when a song ends and the next one can start.
  it("plays the next item when idle and conditions allow it", async () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"));
    queue.queueState.status = "playing";

    emitIdle(player);

    await vi.waitFor(() => {
      expect(player.played).toHaveLength(1);
      expect(queue.pointer).toBe(1);
    });
  });

  it("ignores a player error while a replay is already in progress", () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"));
    queue.queueState.status = "playing";
    queue.queueState.replay.replaying = true;

    player.emit("error", new Error("boom"));

    // Prevents overlapping replays and leaves the retry budget untouched.
    expect(queue.queueState.replay.tries).toBe(0);
    expect(queue.queueState.replay.replaying).toBe(true);
  });

  // On player error, call replay() and then clear the flags so the next error is treated as new.
  it("replays the current song on a player error", () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    queue.currentIndex = 0;
    queue._pointer = 0;

    player.emit("error", new Error("boom"));

    expect(queue.queueState.replay.tries).toBe(1);
    expect(queue.queueState.replay.last_replayed).toBe(0);
    expect(queue.queueState.replay.replaying).toBe(false);
    expect(queue.queueState.errored).toBe(false);
  });
});

describe("Queue._restartPlaying", () => {
  // skip() and replay() call this so the player moves to the new pointer.
  // Stopping a playing player makes the real AudioPlayer emit Idle and call _onPlayerIdle.
  it("stops the player when it is playing", () => {
    const { queue, player } = makeQueue();
    queue.queueState.status = "playing";
    player.state = { status: AudioPlayerStatus.Playing };

    queue._restartPlaying();

    expect(player.state.status).toBe(AudioPlayerStatus.Idle);
  });

  it("plays the next item when the player is idle", async () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"));
    queue.queueState.status = "playing";

    queue._restartPlaying();

    await vi.waitFor(() => {
      expect(player.played).toHaveLength(1);
    });
  });

  it("does nothing when the queue is not playing", () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"));

    queue._restartPlaying();

    expect(player.played).toHaveLength(0);
  });

  // Buffering is neither playing nor idle, so leave the player alone.
  it("does nothing while the player is buffering", () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"));
    queue.queueState.status = "playing";
    player.state = { status: AudioPlayerStatus.Buffering };

    queue._restartPlaying();

    expect(player.played).toHaveLength(0);
    expect(player.state.status).toBe(AudioPlayerStatus.Buffering);
  });
});
