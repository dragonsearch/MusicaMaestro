import { run as stop, type StopBot, type StopInteraction } from "./stop.js";

export const name = "leave";
export const description = "leave a voice channel";

export async function run(
  bot: StopBot,
  interaction: StopInteraction,
): Promise<void> {
  stop(bot, interaction);
}
