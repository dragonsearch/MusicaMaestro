import { logger } from "../../../utils/logger/logger.js";

export type EventModule = {
  name: string;
  run: (bot: unknown, ...args: unknown[]) => unknown;
};

type EventBot = {
  events: {
    has(key: string): boolean;
    get(key: string): EventModule | undefined;
  };
};

function triggerEvent(
  bot: EventBot,
  event: { name: string },
  ...args: unknown[]
): void {
  try {
    const handler = bot.events.get(event.name);
    if (bot.events.has(event.name) && handler) {
      handler.run(bot, ...args);
    } else {
      throw new Error(`Event ${event.name} does not exist`);
    }
  } catch (error) {
    if (error instanceof Error) {
      logger.error(`Error in event ${event.name}: ${error.message}`);
      if (error.stack) logger.error(error.stack);
    } else {
      logger.error(`Error in event ${event.name}: ${String(error)}`);
    }
  }
}

export { triggerEvent };
