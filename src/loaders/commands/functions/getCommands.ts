import { join } from "path";
import { getAllInDir } from "../../../utils/getAllInDir.js";
import { pino } from "pino";

const logger = pino({
  transport: {
    target: "pino-pretty",
    options: {
      colorize: true,
      translateTime: "SYS:standard",
    },
  },
});

export type CommandModule = {
  name: string;
  description?: string;
  options?: unknown[];
  run: (bot: unknown, interaction: unknown) => unknown;
};

type CommandBot = {
  commands: {
    set(key: string, value: CommandModule): unknown;
  };
};

async function getSaveCommands(bot: CommandBot): Promise<CommandModule[]> {
  const dir = join(import.meta.dirname, "..", "..", "..", "commands");
  // Load .ts when running from source (Vitest) and .js from compiled built/.
  const ext = import.meta.filename.endsWith(".ts") ? ".ts" : ".js";
  const commands = getAllInDir(dir, ext, "commands");
  const commandslist: CommandModule[] = [];
  for await (const file of commands) {
    logger.info(`Loading file command ${file}`);
    const command = (await import(`../../../commands/${file}`)) as CommandModule;
    bot.commands.set(command.name, command);
    commandslist.push(command);
    logger.info(`File command ${file} loaded`);
  }
  logger.info(
    `Total commands loaded: ${commandslist
      .map((command) => command.name)
      .join(", ")}`,
  );
  return commandslist;
}

export { getSaveCommands };
