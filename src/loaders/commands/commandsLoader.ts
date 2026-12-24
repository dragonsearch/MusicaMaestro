import "dotenv/config";
import { REST, Routes } from "discord.js";
import { pino } from "pino";
import {
  getSaveCommands,
  type CommandModule,
} from "./functions/getCommands.js";

const logger = pino({
  transport: {
    target: "pino-pretty",
    options: {
      colorize: true,
      translateTime: "SYS:standard",
    },
  },
});

const rest = new REST({ version: "10" }).setToken(process.env.TOKEN ?? "");

type CommandLoaderBot = {
  commands: {
    set(key: string, value: CommandModule): unknown;
  };
};

async function loadCommands(bot: CommandLoaderBot): Promise<void> {
  // getSaveCommands returns a promise so we need to await it.
  const commandslist = await getSaveCommands(bot);
  try {
    logger.info("Started refreshing application (/) commands.");
    await rest.put(Routes.applicationCommands(process.env.CLIENT_ID ?? ""), {
      body: commandslist,
    });
    logger.info("Successfully reloaded application (/) commands.");
  } catch (error) {
    logger.error("Error reloading application (/) commands.");
    logger.error(error);
  }
}

export default loadCommands;
