import { triggerEvent, type EventModule } from "./triggerEvent.js";
import { logger } from "../../../utils/logger/logger.js";

type EventClient = {
  on(event: string, listener: (...args: unknown[]) => void): unknown;
};

type InitializableBot = {
  client: EventClient;
  events: {
    has(key: string): boolean;
    get(key: string): EventModule | undefined;
    forEach(callback: (event: EventModule) => void): void;
  };
};

function initializeEvents(bot: InitializableBot): void {
  const client = bot.client;
  bot.events.forEach((e) => {
    logger.info(`Event ${e.name} initialized`);
    client.on(e.name, (...args: unknown[]) => {
      triggerEvent(bot, e, ...args);
    });
  });
}

export { initializeEvents };
