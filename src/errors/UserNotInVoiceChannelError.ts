import UserError from "./UserError.js";

class UserNotInVoiceChannelError extends UserError {
  constructor(_message?: string) {
    super("You are not in a voice channel");
    this.name = "UserNotInVoiceChannelError";
  }
}

export default UserNotInVoiceChannelError;
