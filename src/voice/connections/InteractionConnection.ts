import {
  joinVoiceChannel,
  getVoiceConnection,
  type DiscordGatewayAdapterCreator,
  type VoiceConnection,
} from "@discordjs/voice";

export type VoiceInteraction = {
  guild: {
    id: string;
    voiceAdapterCreator: DiscordGatewayAdapterCreator;
  };
  member: {
    guild: { available: boolean };
    voice: { channelId: string | null };
  };
};

class InteractionConnection {
  interaction: VoiceInteraction;
  guild_available: boolean;
  member_in_voice_channel: boolean;
  bot_in_voice_channel: boolean;
  possible_to_join: boolean;
  connection: VoiceConnection | undefined;

  // Interactions last 3 seconds so this is not meant to be reused.
  constructor(interaction: VoiceInteraction) {
    this.interaction = interaction;
    this.guild_available = this.guildAvailable();
    this.member_in_voice_channel = this.memberInVoiceChannel();
    this.bot_in_voice_channel = this.botInVoiceChannel();
    this.possible_to_join =
      this.guild_available &&
      this.member_in_voice_channel &&
      !this.bot_in_voice_channel;
    this.connection = undefined;
  }

  async createConnection(): Promise<boolean> {
    if (this.possible_to_join) {
      this.connection = joinVoiceChannel({
        channelId: this.interaction.member.voice.channelId as string,
        guildId: this.interaction.guild.id,
        adapterCreator: this.interaction.guild.voiceAdapterCreator,
      });
      return true;
    } else if (this.InTheSameVoiceChannel()) {
      return true;
    }
    return false;
  }

  guildAvailable(): boolean {
    return this.interaction.member.guild.available;
  }

  memberInVoiceChannel(): boolean {
    return this.interaction.member.voice.channelId != null;
  }

  InTheSameVoiceChannel(): boolean {
    const connection = getVoiceConnection(this.interaction.guild.id);
    if (connection != undefined) {
      return (
        connection.joinConfig.channelId ==
        this.interaction.member.voice.channelId
      );
    } else {
      return false;
    }
  }

  botInVoiceChannel(): boolean {
    const connection = getVoiceConnection(this.interaction.guild.id);
    if (connection != undefined && this.InTheSameVoiceChannel()) {
      return true;
    } else {
      return false;
    }
  }
}

export default InteractionConnection;
