import { Collection } from "discord.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as interactionCreate from "../../src/events/interactionCreate.js";
import * as clientReady from "../../src/events/clientReady.js";
import * as messageCreate from "../../src/events/messageCreate.js";
import { logger } from "../../src/utils/logger/logger.js";
import type { CommandModule } from "../../src/loaders/commands/functions/getCommands.js";

// Tests Discord event handlers.
describe("Events", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("interactionCreate runs the matching command from bot.commands", async () => {
    const run = vi.fn();
    const bot = {
      commands: new Collection([["play", { name: "play", run }]]),
    };
    const interaction = { commandName: "play" };

    await interactionCreate.run(bot, interaction);

    expect(run).toHaveBeenCalledWith(bot, interaction);
  });

  it("interactionCreate warns when the command is not in bot.commands", async () => {
    const warnSpy = vi.spyOn(logger, "warn");
    const bot = { commands: new Collection<string, CommandModule>() };

    await interactionCreate.run(bot, { commandName: "unknown" });

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("not in the command list"),
    );
  });

  it("clientReady logs the logged-in user tag", async () => {
    const infoSpy = vi.spyOn(logger, "info");
    const bot = { client: { user: { tag: "Bot#1234" } } };

    await clientReady.run(bot);

    expect(infoSpy).toHaveBeenCalledWith("Logged in as Bot#1234");
  });

  it("messageCreate exports its name and runs without throwing", async () => {
    expect(messageCreate.name).toBe("messageCreate");
    await expect(messageCreate.run({}, {})).resolves.toBeUndefined();
  });
});
