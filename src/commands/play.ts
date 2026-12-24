import InteractionConnection, {
  type VoiceInteraction,
} from "../voice/connections/InteractionConnection.js";
import {
  getVoiceConnection,
  createAudioPlayer,
  NoSubscriberBehavior,
  entersState,
  VoiceConnectionStatus,
  type AudioPlayer,
} from "@discordjs/voice";
import { ApplicationCommandOptionType } from "discord.js";
import Queue, { type QueueExtractor } from "../queue/queue.js";
import Yt_dlp_Extractor from "../extractor/Yt-dlp_Extractor.js";
import { logger } from "../utils/logger/logger.js";

export const name = "play";
export const description =
  "plays a video in a voice channel from a supported link";
export const options = [
  {
    name: "yt_url",
    description: "Yt_url of the sound to download",
    type: ApplicationCommandOptionType.String,
    required: true,
  },
];

type PlayBot = {
  queues: {
    get(guildId: string): Queue | undefined;
    set(guildId: string, queue: Queue): unknown;
  };
};

type PlayInteraction = VoiceInteraction & {
  options: { getString(name: string): string | null };
  deferReply(opts: { ephemeral: boolean }): Promise<unknown>;
  editReply(opts: { content: string; ephemeral?: boolean }): Promise<unknown>;
  followUp(opts: { content: string; ephemeral?: boolean }): Promise<unknown>;
};

export async function run(
  bot: PlayBot,
  interaction: PlayInteraction,
): Promise<null | undefined> {
  await interaction.deferReply({ ephemeral: true });
  await interaction.editReply({
    content: "Connecting to voice channel and playing...",
  });
  const url = interaction.options.getString("yt_url") ?? "";
  const player = createAudioPlayer({
    behaviors: {
      noSubscriber: NoSubscriberBehavior.Stop,
    },
  });
  const interactionConnection = new InteractionConnection(interaction);
  logger.debug("Creating connection");
  const connected = await interactionConnection.createConnection();
  if (connected) {
    logger.debug("Connected to voice channel");
    const connection = getVoiceConnection(interaction.guild.id);
    if (!connection) {
      logger.debug(
        `No connection to voice channel for ${interaction.guild.id}`,
      );
      await interaction.followUp({
        content: "No connection to voice channel",
        ephemeral: true,
      });
      return;
    }
    try {
      await entersState(connection, VoiceConnectionStatus.Ready, 30000);
      logger.debug("Voice connection ready");
    } catch (error) {
      logger.debug("Voice Connection not ready within 30s.", error);
      await interaction.followUp({
        content: "Voice Connection not ready within 30s.",
        ephemeral: true,
      });
      return null;
    }

    let queue = bot.queues.get(interaction.guild.id);
    if (!queue) {
      const extractor = new Yt_dlp_Extractor() as unknown as QueueExtractor;
      queue = new Queue(player, extractor);
      bot.queues.set(interaction.guild.id, queue);
    }
    // _state is internal to @discordjs/voice; kept until #11 rethinks subscription checks.
    const rawState = (connection as unknown as { _state?: { subscription?: unknown } })._state;
    if (rawState?.subscription) {
      logger.debug("Player already subscribed");
    } else {
      logger.debug("Player not subscribed");
      connection.subscribe(queue.player as unknown as AudioPlayer);
    }
    try {
      logger.debug("Queueing items");
      await queue.enqueue(url);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.debug(`Error while queueing items: ${message}`);
      await interaction.followUp({
        content: "Error: " + message,
        ephemeral: true,
      });
      return;
    }
  }
  return;
}
