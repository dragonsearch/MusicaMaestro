import { logger } from "../utils/logger/logger.mjs";
export const name = "interactionCreate";
export async function run(bot, interaction) {
  if (bot.commands.get(interaction.commandName)) {
    bot.commands
      .get(interaction.commandName)
      .run(bot, interaction);
  } else {
    logger.warn(
      `Interaction received not in the command list (possible queue interaction)`
    );
  }
}
