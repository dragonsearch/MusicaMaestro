import { ApplicationCommandOptionType } from "discord.js";
import { logger } from "../utils/logger/logger.js";
import type { LoopMode } from "../queue/queue.js";

export const name = "loop";
export const description = "Set the loop mode of the queue";
export const options = [
  {
    name: "mode",
    description: "The mode to set the queue loop to",
    type: ApplicationCommandOptionType.String,
    required: false,
    choices: [
      { name: "none", value: "none" },
      { name: "song", value: "song" },
      { name: "playlist", value: "playlist" },
    ],
  },
];

type LoopQueue = {
  disableLoop(): void;
  setLoopMode(mode: LoopMode): void;
  toggleLoop(): void;
};

type LoopBot = {
  queues: {
    get(guildId: string): LoopQueue | undefined;
  };
};

type LoopInteraction = {
  guild: { id: string };
  options: { getString(name: string): string | null };
  deferReply(opts: { ephemeral: boolean }): Promise<unknown>;
  editReply(opts: { content: string; ephemeral?: boolean }): Promise<unknown>;
};

export async function run(
  bot: LoopBot,
  interaction: LoopInteraction,
): Promise<void> {
  const queue = bot.queues.get(interaction.guild.id);
  await interaction.deferReply({ ephemeral: true });
  await interaction.editReply({
    content: "Setting loop mode...",
  });
  if (!queue) {
    await interaction.editReply({
      content: "No active queue found for this guild.",
      ephemeral: true,
    });
    return;
  }
  const mode = interaction.options.getString("mode");
  await interaction.editReply({
    content: `Loop mode set to ${mode}`,
  });

  if (mode === "none") {
    queue.disableLoop();
  } else if (mode === "song") {
    queue.setLoopMode("current");
    queue.toggleLoop();
  } else if (mode === "playlist") {
    queue.setLoopMode("playlist");
    queue.toggleLoop();
  } else {
    logger.warn(`Invalid loop mode ${mode} for server ${interaction.guild.id}`);
    return;
  }
}
