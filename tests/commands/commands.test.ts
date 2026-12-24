import { Collection } from "discord.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@discordjs/voice", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@discordjs/voice")>();
  return {
    ...actual,
    getVoiceConnection: vi.fn(),
    createAudioPlayer: vi.fn(),
    entersState: vi.fn(),
  };
});

import {
  getVoiceConnection,
  createAudioPlayer,
  entersState,
} from "@discordjs/voice";
import * as loopCmd from "../../src/commands/loop.js";
import * as skipCmd from "../../src/commands/skip.js";
import * as stopCmd from "../../src/commands/stop.js";
import * as leaveCmd from "../../src/commands/leave.js";
import * as queueCmd from "../../src/commands/queue.js";
import * as playCmd from "../../src/commands/play.js";
import InteractionConnection from "../../src/voice/connections/InteractionConnection.js";
import Yt_dlp_Extractor from "../../src/extractor/Yt-dlp_Extractor.js";
import type Queue from "../../src/queue/queue.js";

const mockedGetVoiceConnection = vi.mocked(getVoiceConnection);
const mockedCreateAudioPlayer = vi.mocked(createAudioPlayer);
const mockedEntersState = vi.mocked(entersState);

function makeInteraction({
  guildId = "guild-1",
  stringOption = null as string | null,
  numberOption = null as number | null,
  channelId = "vc-1" as string | null,
  guildAvailable = true,
} = {}) {
  const collector = { on: vi.fn() };
  return {
    guild: { id: guildId, voiceAdapterCreator: vi.fn() as never },
    member: {
      guild: { available: guildAvailable },
      voice: { channelId },
    },
    options: {
      getString: vi.fn().mockReturnValue(stringOption),
      getNumber: vi.fn().mockReturnValue(numberOption),
    },
    deferReply: vi.fn().mockResolvedValue(undefined),
    editReply: vi
      .fn()
      .mockResolvedValue({ createMessageComponentCollector: () => collector }),
    followUp: vi.fn().mockResolvedValue(undefined),
  };
}

// Tests slash command handlers against bot.queues and mocked voice connections.
describe("Commands", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("loop", () => {
    it("replies when there is no active queue", async () => {
      const bot = { queues: new Collection<string, never>() };
      const interaction = makeInteraction({ stringOption: "song" });

      await loopCmd.run(bot, interaction);

      expect(interaction.editReply).toHaveBeenLastCalledWith({
        content: "No active queue found for this guild.",
        ephemeral: true,
      });
    });

    it("enables song loop mode", async () => {
      const queue = { setLoopMode: vi.fn() };
      const bot = { queues: new Collection([["guild-1", queue]]) };
      const interaction = makeInteraction({ stringOption: "song" });

      await loopCmd.run(bot, interaction);

      expect(queue.setLoopMode).toHaveBeenCalledWith("current");
    });

    it("enables playlist loop mode", async () => {
      const queue = { setLoopMode: vi.fn() };
      const bot = { queues: new Collection([["guild-1", queue]]) };
      const interaction = makeInteraction({ stringOption: "playlist" });

      await loopCmd.run(bot, interaction);

      expect(queue.setLoopMode).toHaveBeenCalledWith("playlist");
    });

    it("disables loop when mode is none", async () => {
      const queue = { setLoopMode: vi.fn() };
      const bot = { queues: new Collection([["guild-1", queue]]) };
      const interaction = makeInteraction({ stringOption: "none" });

      await loopCmd.run(bot, interaction);

      expect(queue.setLoopMode).toHaveBeenCalledWith("none");
    });
  });

  describe("skip", () => {
    it("skips to 0-based index when a target number is provided", async () => {
      const queue = {
        isEmpty: () => false,
        pointer: 1,
        skip: vi.fn(),
      };
      const bot = { queues: new Collection([["guild-1", queue]]) };
      const interaction = makeInteraction({ numberOption: 3 });

      await skipCmd.run(bot, interaction);

      expect(queue.skip).toHaveBeenCalledWith(2);
    });

    it("calls skip() with no argument when no number is provided", async () => {
      const queue = {
        isEmpty: () => false,
        pointer: 2,
        skip: vi.fn(),
      };
      const bot = { queues: new Collection([["guild-1", queue]]) };
      const interaction = makeInteraction({ numberOption: null });

      await skipCmd.run(bot, interaction);

      expect(queue.skip).toHaveBeenCalledWith();
    });
  });

  describe("stop and leave", () => {
    it("stops the queue and destroys the voice connection", async () => {
      const destroy = vi.fn();
      mockedGetVoiceConnection.mockReturnValue({ destroy } as never);
      const queue = { stop: vi.fn() };
      const bot = { queues: new Collection([["guild-1", queue]]) };
      const interaction = makeInteraction();

      await stopCmd.run(bot, interaction);

      expect(queue.stop).toHaveBeenCalledTimes(1);
      expect(destroy).toHaveBeenCalledTimes(1);
    });

    it("leave delegates to stop", async () => {
      const destroy = vi.fn();
      mockedGetVoiceConnection.mockReturnValue({ destroy } as never);
      const queue = { stop: vi.fn() };
      const bot = { queues: new Collection([["guild-1", queue]]) };
      const interaction = makeInteraction();

      await leaveCmd.run(bot, interaction);

      // leave.ts calls stop() without awaiting it.
      await vi.waitFor(() => {
        expect(queue.stop).toHaveBeenCalledTimes(1);
        expect(destroy).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("queue", () => {
    it("renders an embed with the current song highlighted", async () => {
      const queue = {
        isEmpty: () => false,
        pointer: 1,
        currentIndex: 0,
        items: [
          {
            original_url: "https://youtu.be/1",
            metadata: {
              title: "Song A",
              thumbnails: [{ url: "https://img.test/a.jpg" }],
            },
          },
        ],
      };
      const bot = { queues: new Collection([["guild-1", queue]]) };
      const interaction = makeInteraction();

      await queueCmd.run(bot, interaction);

      const calls = interaction.editReply.mock.calls;
      const lastCall = calls[calls.length - 1]?.[0];
      expect(lastCall.embeds[0].description).toContain("Now playing ->");
      expect(lastCall.embeds[0].description).toContain("Song A");
      expect(lastCall.components).toHaveLength(1);
    });
  });

  describe("play", () => {
    it("creates a queue in bot.queues, subscribes the player, and enqueues the url", async () => {
      const fakePlayer = { on: vi.fn(), play: vi.fn(), stop: vi.fn() };
      mockedCreateAudioPlayer.mockReturnValue(fakePlayer as never);
      const subscribe = vi.fn();
      mockedGetVoiceConnection.mockReturnValue({
        joinConfig: { channelId: "vc-1" },
        _state: { subscription: null },
        subscribe,
      } as never);
      mockedEntersState.mockResolvedValue(undefined as never);
      vi.spyOn(
        InteractionConnection.prototype,
        "createConnection",
      ).mockResolvedValue(true);
      const requestSpy = vi
        .spyOn(Yt_dlp_Extractor.prototype, "requestItems")
        .mockResolvedValue([]);

      const bot = {
        queues: new Collection<string, Queue>(),
      };
      const interaction = makeInteraction({
        stringOption: "https://youtu.be/abc",
      });

      await playCmd.run(bot, interaction);

      expect(bot.queues.has("guild-1")).toBe(true);
      expect(subscribe).toHaveBeenCalledWith(fakePlayer);
      expect(requestSpy).toHaveBeenCalledWith("https://youtu.be/abc");
    });
  });
});
