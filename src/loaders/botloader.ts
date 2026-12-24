import loadCommands from "./commands/commandsLoader.js";
import loadEvents from "./events/eventsLoader.js";

type LoadableBot = Parameters<typeof loadEvents>[0] &
  Parameters<typeof loadCommands>[0];

async function load_bot(bot: LoadableBot): Promise<void> {
  await loadEvents(bot);
  await loadCommands(bot);
}

export default load_bot;
