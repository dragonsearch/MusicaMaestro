import { describe, expect, it, vi } from "vitest";
import { InteractionConnectionReply } from "../../src/replies/reply_classes/InteractionConnectionReply.js";
import Replier from "../../src/replies/replier.js";

function makeConnection(overrides: Record<string, unknown> = {}) {
  return {
    guild_available: true,
    member_in_voice_channel: true,
    bot_in_voice_channel: false,
    possible_to_join: true,
    connection: undefined as unknown,
    interaction: { reply: vi.fn().mockResolvedValue(undefined) },
    ...overrides,
  };
}

// Tests InteractionConnectionReply messages and Replier dynamic loading.
describe("InteractionConnectionReply", () => {
  it("replies when guild is unavailable", async () => {
    const conn = makeConnection({ guild_available: false });
    const reply = new InteractionConnectionReply(conn);

    await reply.reply_on_creation();

    expect(conn.interaction.reply).toHaveBeenCalledWith({
      content: "Guild not available",
      ephemeral: true,
    });
  });

  it("replies when member is not in a voice channel", async () => {
    const conn = makeConnection({ member_in_voice_channel: false });
    const reply = new InteractionConnectionReply(conn);

    await reply.reply_on_creation();

    expect(conn.interaction.reply).toHaveBeenCalledWith({
      content: "You are not in a voice channel",
      ephemeral: true,
    });
  });

  it("replies when bot is already in a voice channel", async () => {
    const conn = makeConnection({ bot_in_voice_channel: true });
    const reply = new InteractionConnectionReply(conn);

    await reply.reply_on_creation();

    expect(conn.interaction.reply).toHaveBeenCalledWith({
      content: "I am already in a voice channel",
      ephemeral: true,
    });
  });

  it("replies when joining is not possible", async () => {
    const conn = makeConnection({ possible_to_join: false });
    const reply = new InteractionConnectionReply(conn);

    await reply.reply_on_creation();

    expect(conn.interaction.reply).toHaveBeenCalledWith({
      content: "I can't join your voice channel",
      ephemeral: true,
    });
  });

  it("replies when a connection is created", async () => {
    const conn = makeConnection({ connection: {} });
    const reply = new InteractionConnectionReply(conn);

    await reply.reply_on_creation();

    expect(conn.interaction.reply).toHaveBeenCalledWith({
      content: "Joined your voice channel",
      ephemeral: true,
    });
  });

  it("replies when a connection is destroyed", async () => {
    const conn = makeConnection({ connection: undefined });
    const reply = new InteractionConnectionReply(conn);

    const handled = await reply.reply_connection_destroyed();

    expect(handled).toBe(true);
    expect(conn.interaction.reply).toHaveBeenCalledWith({
      content: "Left your voice channel",
      ephemeral: true,
    });
  });
});

describe("Replier", () => {
  it("loads reply classes from reply_classes", async () => {
    const replier = new Replier();
    await vi.waitFor(() => {
      expect(replier.replies_classes.length).toBeGreaterThan(0);
    });

    expect(replier.replies_classes[0]).toHaveProperty(
      "InteractionConnectionReply",
    );
  });
});
