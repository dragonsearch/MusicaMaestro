export const name = "clientReady";
import { logger } from "../utils/logger/logger.js";
export async function run(bot) {
  logger.info("Logged in as " + bot.client.user.tag);
}
