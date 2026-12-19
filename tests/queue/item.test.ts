import { describe, expect, it } from "vitest";
import { Item } from "../../src/queue/Item.mjs";

/**
 * Item is a plain data holder.
 *
 * This test basically tests the null parameter on the stream url still holds
 * and that the parameters are not changed or renamed.
 *
 */
describe("Item", () => {
  it("stores the url, stream url and metadata", () => {
    const metadata = { title: "song" };

    const item = new Item(
      "https://youtu.be/x",
      "https://stream.test/x",
      metadata,
    );

    expect(item.original_url).toBe("https://youtu.be/x");
    expect(item.stream_url).toBe("https://stream.test/x");
    expect(item.metadata).toBe(metadata);
  });

  it("allows a null stream url for unresolved playlist items", () => {
    const item = new Item("https://youtu.be/x", null, {});

    expect(item.stream_url).toBeNull();
  });
});
