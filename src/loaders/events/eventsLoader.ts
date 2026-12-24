import { initializeEvents } from "./functions/initializeEvents.js";
import type { EventModule } from "./functions/triggerEvent.js";
import { getAllInDir } from "../../utils/getAllInDir.js";
import { logger } from "../../utils/logger/logger.js";

type EventLoaderBot = {
  client: {
    on(event: string, listener: (...args: unknown[]) => void): unknown;
    removeAllListeners(event: string): unknown;
  };
  events: {
    has(key: string): boolean;
    get(key: string): EventModule | undefined;
    set(key: string, value: EventModule): unknown;
    forEach(callback: (event: EventModule) => void): void;
  };
};

export default async (bot: EventLoaderBot): Promise<void> => {
  const client = bot.client;
  // Uses the working directory as root (where the bot is running).
  const events = getAllInDir("./src/events/", ".mjs", "events");
  for await (const file of events) {
    logger.info(`Loading file event ${file}`);
    const event = (await import(`../../events/${file}`)) as EventModule;
    client.removeAllListeners(event.name);
    bot.events.set(event.name, event);
    logger.info(`File event ${file} loaded`);
  }

  initializeEvents(bot);
};
