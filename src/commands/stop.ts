import { getVoiceConnection } from "@discordjs/voice";

export const name = "stop";
export const description =
  "Stops and disconnects the bot from the voice channel";
export const options: unknown[] = [];

type StopQueue = {
  stop(): void;
};

export type StopBot = {
  queues: {
    get(guildId: string): StopQueue | undefined;
  };
};

export type StopInteraction = {
  guild: { id: string };
  member: {
    guild: { available: boolean };
    voice: { channelId: string | null };
  };
  deferReply(opts: { ephemeral: boolean }): Promise<unknown>;
  editReply(opts: { content: string; ephemeral?: boolean }): Promise<unknown>;
};

export async function run(
  bot: StopBot,
  interaction: StopInteraction,
): Promise<void> {
  await interaction.deferReply({ ephemeral: true });
  await interaction.editReply({
    content: "Stopping playback and disconnecting from the voice channel...",
  });

  const queue = bot.queues.get(interaction.guild.id);
  if (!queue) {
    await interaction.editReply({
      content: "No active queue found for this guild.",
      ephemeral: true,
    });
    return;
  }

  queue.stop();
  if (interaction.member.guild.available) {
    if (interaction.member.voice.channelId) {
      const connection = getVoiceConnection(interaction.guild.id);
      if (connection) {
        connection.destroy();
      }
      // Notify the user that the bot has stopped playing.
      await interaction.editReply({
        content: "Playback stopped and disconnected from the voice channel.",
      });
    }
  }
}
