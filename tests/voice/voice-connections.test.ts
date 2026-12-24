import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@discordjs/voice", () => ({
  getVoiceConnection: vi.fn(),
  joinVoiceChannel: vi.fn(),
}));

import { getVoiceConnection, joinVoiceChannel } from "@discordjs/voice";
import InteractionConnection from "../../src/voice/connections/InteractionConnection.js";

const mockedGetVoiceConnection = vi.mocked(getVoiceConnection);
const mockedJoinVoiceChannel = vi.mocked(joinVoiceChannel);

function makeInteraction({
  guildAvailable = true,
  channelId = "vc-1" as string | null,
  guildId = "guild-1",
} = {}) {
  return {
    guild: { id: guildId, voiceAdapterCreator: vi.fn() as never },
    member: {
      guild: { available: guildAvailable },
      voice: { channelId },
    },
  };
}

// Tests InteractionConnection joining logic and voice-state checks.
describe("InteractionConnection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("joins the voice channel when guild is available, member is in a channel, and bot is not", async () => {
    mockedGetVoiceConnection.mockReturnValue(undefined);
    const fakeConnection = { joinConfig: { channelId: "vc-1" } };
    mockedJoinVoiceChannel.mockReturnValue(fakeConnection as never);
    const interaction = makeInteraction();

    const ic = new InteractionConnection(interaction);
    const created = await ic.createConnection();

    expect(ic.possible_to_join).toBe(true);
    expect(created).toBe(true);
    expect(ic.connection).toBe(fakeConnection);
    expect(mockedJoinVoiceChannel).toHaveBeenCalledWith({
      channelId: "vc-1",
      guildId: "guild-1",
      adapterCreator: interaction.guild.voiceAdapterCreator,
    });
  });

  it("returns true without rejoining when already in the same voice channel", async () => {
    mockedGetVoiceConnection.mockReturnValue({
      joinConfig: { channelId: "vc-1" },
    } as never);
    const interaction = makeInteraction({ channelId: "vc-1" });

    const ic = new InteractionConnection(interaction);
    const created = await ic.createConnection();

    expect(ic.bot_in_voice_channel).toBe(true);
    expect(ic.possible_to_join).toBe(false);
    expect(created).toBe(true);
    expect(mockedJoinVoiceChannel).not.toHaveBeenCalled();
  });

  it("returns false when the member is not in a voice channel", async () => {
    mockedGetVoiceConnection.mockReturnValue(undefined);
    const interaction = makeInteraction({ channelId: null });

    const ic = new InteractionConnection(interaction);
    const created = await ic.createConnection();

    expect(ic.member_in_voice_channel).toBe(false);
    expect(ic.possible_to_join).toBe(false);
    expect(created).toBe(false);
    expect(mockedJoinVoiceChannel).not.toHaveBeenCalled();
  });

  it("returns false when the guild is unavailable", async () => {
    mockedGetVoiceConnection.mockReturnValue(undefined);
    const interaction = makeInteraction({ guildAvailable: false });

    const ic = new InteractionConnection(interaction);
    const created = await ic.createConnection();

    expect(ic.guild_available).toBe(false);
    expect(created).toBe(false);
  });
});
