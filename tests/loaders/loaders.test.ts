import { EventEmitter } from "events";
import { Collection } from "discord.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  triggerEvent,
  type EventModule,
} from "../../src/loaders/events/functions/triggerEvent.js";
import { initializeEvents } from "../../src/loaders/events/functions/initializeEvents.js";
import eventsLoader from "../../src/loaders/events/eventsLoader.js";
import { getSaveCommands } from "../../src/loaders/commands/functions/getCommands.js";
import { logger } from "../../src/utils/logger/logger.js";

// Tests event dispatching, event loading, and command loading.
describe("Event loaders", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("triggerEvent calls the matching event handler with bot and args", () => {
    const run = vi.fn();
    const bot = {
      events: new Collection<string, { name: string; run: typeof run }>([
        ["ready", { name: "ready", run }],
      ]),
    };

    triggerEvent(bot, { name: "ready" }, "arg1", 42);

    expect(run).toHaveBeenCalledWith(bot, "arg1", 42);
  });

  it("triggerEvent logs an error instead of throwing when the event does not exist", () => {
    const errorSpy = vi.spyOn(logger, "error");
    const bot = { events: new Collection<string, EventModule>() };

    expect(() => triggerEvent(bot, { name: "missing" })).not.toThrow();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("Event missing does not exist"),
    );
  });

  it("triggerEvent catches and logs errors thrown by an event handler", () => {
    const errorSpy = vi.spyOn(logger, "error");
    const bot = {
      events: new Collection([
        [
          "boom",
          {
            name: "boom",
            run: () => {
              throw new Error("handler failed");
            },
          },
        ],
      ]),
    };

    expect(() => triggerEvent(bot, { name: "boom" })).not.toThrow();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("handler failed"),
    );
  });

  it("initializeEvents registers listeners on bot.client that forward to bot.events", () => {
    const client = new EventEmitter();
    const run = vi.fn();
    const bot = {
      client,
      events: new Collection([["ping", { name: "ping", run }]]),
    };

    initializeEvents(bot);
    client.emit("ping", "hello");

    expect(run).toHaveBeenCalledWith(bot, "hello");
  });

  it("eventsLoader loads all event files into bot.events and binds them on bot.client", async () => {
    const client = new EventEmitter();
    const bot = {
      client,
      events: new Collection<string, EventModule>(),
    };

    await eventsLoader(bot);

    expect(bot.events.has("clientReady")).toBe(true);
    expect(bot.events.has("interactionCreate")).toBe(true);
    expect(bot.events.has("messageCreate")).toBe(true);
    expect(client.listenerCount("interactionCreate")).toBe(1);
  });
});

describe("Command loader", () => {
  it("getSaveCommands loads all command modules into bot.commands", async () => {
    const bot = {
      commands: new Collection<string, unknown>(),
    };

    const list = await getSaveCommands(bot);

    expect(list.length).toBeGreaterThanOrEqual(6);
    for (const name of ["leave", "loop", "play", "queue", "skip", "stop"]) {
      expect(bot.commands.has(name)).toBe(true);
    }
  });
});
