import { describe, expect, it } from "vitest";
import { makeQueue } from "../helpers.js";

// enqueue() only forwards URLs to the extractor; items are added on "resolve" (see queue.basics.test.ts).
describe("Queue.enqueue", () => {
  // Pushing directly to `items` here would duplicate them once "resolve" fires.
  it("forwards the url to the extractor", async () => {
    const { queue, extractor } = makeQueue();

    await queue.enqueue("https://youtu.be/x");

    expect(extractor.requested).toEqual(["https://youtu.be/x"]);
    expect(queue.items).toHaveLength(0);
  });

  it("forwards a list of urls unchanged", async () => {
    const { queue, extractor } = makeQueue();
    const urls = ["https://youtu.be/x", "https://youtu.be/y"];

    await queue.enqueue(urls);

    expect(extractor.requested).toEqual([urls]);
  });

  // Guards the await so extraction errors reach the caller instead of becoming unhandled rejections.
  it("propagates extractor failures to the caller", async () => {
    const { queue, extractor } = makeQueue();
    extractor.requestItems = () => Promise.reject(new Error("nope"));

    await expect(queue.enqueue("https://youtu.be/x")).rejects.toThrow("nope");
  });
});
