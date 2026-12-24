import { logger } from "../utils/logger/logger.js";

export const name = "clientReady";

type ReadyBot = {
  client: {
    user: { tag: string } | null;
  };
};

export async function run(bot: ReadyBot): Promise<void> {
  logger.info("Logged in as " + bot.client.user?.tag);
}
