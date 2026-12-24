import { ApplicationCommandOptionType } from "discord.js";

export const name = "skip";
export const description = "Skips the currently playing song";
export const options = [
  {
    name: "to",
    description: "where to skip",
    type: ApplicationCommandOptionType.Number,
    required: false,
  },
];

type SkipQueue = {
  pointer: number;
  isEmpty(): boolean;
  skip(to?: number): void;
};

type SkipBot = {
  queues: {
    get(guildId: string): SkipQueue | undefined;
  };
};

type SkipInteraction = {
  guild: { id: string };
  options: { getNumber(name: string): number | null };
  deferReply(opts: { ephemeral: boolean }): Promise<unknown>;
  editReply(opts: { content: string; ephemeral?: boolean }): Promise<unknown>;
};

export async function run(
  bot: SkipBot,
  interaction: SkipInteraction,
): Promise<void> {
  const queue = bot.queues.get(interaction.guild.id);
  await interaction.deferReply({ ephemeral: true });
  await interaction.editReply({
    content: "Skipping the current song...",
  });
  if (!queue || queue.isEmpty()) {
    await interaction.editReply({
      content: "No active queue found for this guild.",
      ephemeral: true,
    });
    return;
  }

  const to = interaction.options.getNumber("to");
  if (typeof to === "number" && !isNaN(to)) {
    queue.skip(to - 1);
  } else {
    queue.skip(queue.pointer);
  }
  await interaction.editReply({
    content: `Skipped to song ${queue.pointer + 1} in the queue.`,
  });
}
