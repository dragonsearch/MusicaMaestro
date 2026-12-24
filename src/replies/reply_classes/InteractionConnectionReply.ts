type ReplyableConnection = {
  guild_available: boolean;
  member_in_voice_channel: boolean;
  bot_in_voice_channel: boolean;
  possible_to_join: boolean;
  connection: unknown;
  interaction: {
    reply(options: { content: string; ephemeral: boolean }): Promise<unknown>;
  };
};

class InteractionConnectionReply {
  connection: ReplyableConnection;

  // I dont like this. Reconsider a refactor.
  constructor(connection: ReplyableConnection) {
    this.connection = connection;
  }

  async reply_guild_available(): Promise<boolean | undefined> {
    if (!this.connection.guild_available) {
      await this.connection.interaction.reply({
        content: "Guild not available",
        ephemeral: true,
      });
      return true;
    }
  }

  async reply_member_in_voice_channel(): Promise<boolean | undefined> {
    if (!this.connection.member_in_voice_channel) {
      await this.connection.interaction.reply({
        content: "You are not in a voice channel",
        ephemeral: true,
      });
      return true;
    }
  }

  async reply_bot_in_voice_channel(): Promise<boolean | undefined> {
    if (this.connection.bot_in_voice_channel) {
      await this.connection.interaction.reply({
        content: "I am already in a voice channel",
        ephemeral: true,
      });
      return true;
    }
  }

  async reply_possible_to_join(): Promise<boolean | undefined> {
    if (!this.connection.possible_to_join) {
      await this.connection.interaction.reply({
        content: "I can't join your voice channel",
        ephemeral: true,
      });
      return true;
    }
  }

  async reply_connection_created(): Promise<boolean | undefined> {
    if (this.connection.connection != undefined) {
      await this.connection.interaction.reply({
        content: "Joined your voice channel",
        ephemeral: true,
      });
      return true;
    }
  }

  async reply_connection_destroyed(): Promise<boolean | undefined> {
    if (this.connection.connection == undefined) {
      await this.connection.interaction.reply({
        content: "Left your voice channel",
        ephemeral: true,
      });
      return true;
    }
  }

  async reply_on_creation(): Promise<void> {
    if (await this.reply_guild_available()) {
      return;
    } else if (await this.reply_member_in_voice_channel()) {
      return;
    } else if (await this.reply_bot_in_voice_channel()) {
      return;
    } else if (await this.reply_possible_to_join()) {
      return;
    } else if (await this.reply_connection_created()) {
      return;
    }
  }
}

export { InteractionConnectionReply };
