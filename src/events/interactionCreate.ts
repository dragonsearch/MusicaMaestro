import { logger } from "../utils/logger/logger.js";
import type { CommandModule } from "../loaders/commands/functions/getCommands.js";

export const name = "interactionCreate";

type InteractionBot = {
  commands: {
    get(key: string): CommandModule | undefined;
  };
};

type CommandInteractionLike = {
  commandName: string;
};

export async function run(
  bot: InteractionBot,
  interaction: CommandInteractionLike,
): Promise<void> {
  const command = bot.commands.get(interaction.commandName);
  if (command) {
    command.run(bot, interaction);
  } else {
    logger.warn(
      `Interaction received not in the command list (possible queue interaction)`,
    );
  }
}
