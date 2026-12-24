import { getFiles } from "./getFiles.js";
import { logger } from "./logger/logger.js";

function getAllInDir(
  path: string,
  ext: string,
  object_to_print: string,
): string[] {
  // Uses the working directory as root (where the bot is running).
  // TODO: change relative paths to absolute paths
  const events = getFiles(path, ext);
  if (events.length === 0) {
    logger.warn(`There are no ${object_to_print} to load.`);
  }
  return events;
}

export { getAllInDir };
