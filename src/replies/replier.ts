import { join } from "path";
import { getAllInDir } from "../utils/getAllInDir.js";
import { logger } from "../utils/logger/logger.js";

// Loads all reply classes from ./reply_classes.
class Replier {
  replies_classes: unknown[];

  constructor() {
    this.replies_classes = [];
    this.loadReplies();
  }

  async loadReplies(): Promise<void> {
    const dir = join(import.meta.dirname, "reply_classes");
    // Load .ts when running from source (Vitest) and .js from compiled built/.
    const ext = import.meta.filename.endsWith(".ts") ? ".ts" : ".js";
    logger.debug(`Current directory from loadReplies: ${import.meta.dirname}`);
    const replies_classes_files = getAllInDir(dir, ext, "reply classes");
    for await (const file of replies_classes_files) {
      logger.info(`Loading file reply class ${file}`);
      const reply_class = await import(`./reply_classes/${file}`);
      this.replies_classes.push(reply_class);
    }
  }
}

export default Replier;
