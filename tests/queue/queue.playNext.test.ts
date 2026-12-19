import { describe, expect, it, vi } from "vitest";
import { YtDlpExtractError } from "../../src/extractor/Yt-dlp_Extractor.mjs";
import { makeQueue, makeItem } from "../helpers.js";

// TODO: tests mutate queue internals directly (items.push, _pointer, currentIndex, queueState); consider using public methods where practical.

// Tests playNext(): plays items[pointer], advances pointer, and handles the 3 error branches
// (YtDlpExtractError -> skip, InvalidStreamUrl/null -> re-resolve tail, other -> stay still).
describe("Queue.playNext", () => {
  // Happy path: currentIndex tracks what is playing, the pointer moves to the next item.
  it("plays the item at the pointer and advances", async () => {
    const { queue, player } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";

    await queue.playNext();

    expect(player.played).toHaveLength(1);
    expect(queue.currentIndex).toBe(0);
    expect(queue.pointer).toBe(1);
  });

  // Unknown error leaves the pointer where it is so the item isn't lost.
  // TODO: review if this is intended behaviour
  it("does not advance the pointer when resource creation fails", async () => {
    const { queue, extractor } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    extractor.failWith = new Error("kaboom");

    await queue.playNext();

    // The failed item is still at the pointer so it can be retried/skipped.
    expect(queue.pointer).toBe(0);
  });

  // When one item fails with YtDlpExtractError, skip() stops the player,
  // which emits Idle and moves on to play the next item.
  it("skips past an item the extractor cannot resolve and plays the next one", async () => {
    const { queue, player, extractor } = makeQueue();
    queue.items.push(makeItem("a", "stream-a"), makeItem("b", "stream-b"));
    queue.queueState.status = "playing";
    player.state = { status: "playing" as never };
    const originalCreateAudioResource =
      extractor.createAudioResource.bind(extractor);
    extractor.createAudioResource = (url: string) => {
      if (url === "stream-a") {
        return Promise.reject(new YtDlpExtractError("extract failed", "a"));
      }
      return originalCreateAudioResource(url);
    };

    await queue.playNext();

    await vi.waitFor(() => {
      expect(queue.currentIndex).toBe(1);
      expect(queue.pointer).toBe(2);
      expect(player.played).toHaveLength(1);
    });
  });

  // Because stop() emits Idle, consecutive YtDlpExtractError failures skip through
  // until the pointer reaches the end of the queue.
  it("skips consecutive items that fail to extract until the end", async () => {
    const { queue, player, extractor } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    player.state = { status: "playing" as never };
    extractor.failWith = new YtDlpExtractError("extract failed", "a");

    await queue.playNext();

    await vi.waitFor(() => {
      expect(queue.pointer).toBe(2);
      expect(player.played).toHaveLength(0);
    });
  });

  // playNext checks instanceof Error before reading .stack, so rejecting with a string should not crash it.
  it("swallows a non-Error rejection without advancing", async () => {
    const { queue, extractor } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"));
    queue.queueState.status = "playing";
    extractor.createAudioResource = () => Promise.reject("plain string");

    await expect(queue.playNext()).resolves.toBeUndefined();

    expect(queue.pointer).toBe(0);
  });

  // A null stream_url means the item expired, so playNext throws InvalidStreamUrl.
  // It keeps what already played, drops the rest, goes idle, and asks the extractor to resolve them again.
  it("drops the expired tail and asks the extractor to resolve it again", async () => {
    const { queue, extractor } = makeQueue();
    queue.items.push(makeItem("a"), makeItem("b"), makeItem("c"));
    queue.queueState.status = "playing";
    queue._pointer = 1;
    // A null stream_url is an expired playlist item,
    queue.items[1] = makeItem("b", null);

    await queue.playNext();

    expect(queue.queueState.status).toBe("idle");
    expect(queue.items.map((item) => item.original_url)).toEqual(["a"]);
    expect(extractor.resolvedItems).toHaveLength(1);
    expect(extractor.resolvedItems[0].map((item) => item.original_url)).toEqual(
      ["b", "c"],
    );
  });
});
