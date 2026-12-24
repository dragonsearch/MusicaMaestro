import { ComponentType } from "discord.js";

export const name = "queue";
export const description = "Shows the current queue";
export const options: unknown[] = [];

type QueueItemView = {
  original_url: string;
  metadata: {
    title: string;
    thumbnails: { url: string }[];
  };
};

type QueueView = {
  pointer: number;
  currentIndex: number;
  items: QueueItemView[];
  isEmpty(): boolean;
};

type QueueBot = {
  queues: {
    get(guildId: string): QueueView | undefined;
  };
};

type ButtonInteractionLike = {
  customId: string;
  update(options: unknown): unknown;
};

type QueueInteraction = {
  guild: { id: string };
  deferReply(opts: { ephemeral: boolean }): Promise<unknown>;
  editReply(opts: unknown): Promise<{
    createMessageComponentCollector(opts: {
      componentType: ComponentType.Button;
      time: number;
    }): {
      on(
        event: "collect",
        listener: (buttonInteraction: ButtonInteractionLike) => void,
      ): unknown;
    };
  }>;
};

export async function run(
  bot: QueueBot,
  interaction: QueueInteraction,
): Promise<void> {
  await interaction.deferReply({ ephemeral: true });
  await interaction.editReply({
    content: "Fetching the current queue...",
  });
  const queue = bot.queues.get(interaction.guild.id);
  if (!queue || queue.isEmpty()) {
    await interaction.editReply({
      content: "No active queue found for this guild.",
      ephemeral: true,
    });
    return;
  }
  // Get 2 before the current pointer and show up to 10 items.
  const start = Math.max(0, queue.pointer - 3);
  const end = Math.min(queue.items.length, start + 10);
  let view_start_pointer = start;
  const reply_options = createQueueMessage(queue, start, end);

  const response = await interaction.editReply(reply_options);

  const collector = response.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: 3_600_000,
  });

  collector.on("collect", async (buttonInteraction) => {
    let next_reply_options = null;
    if (buttonInteraction.customId === "queue_next") {
      const nextStart = Math.min(
        queue.items.length - 10,
        view_start_pointer + 10,
      );
      view_start_pointer = nextStart;
      next_reply_options = createQueueMessage(
        queue,
        nextStart,
        nextStart + 10,
      );
    } else if (buttonInteraction.customId === "queue_previous") {
      const prevStart = Math.max(0, view_start_pointer - 10);
      view_start_pointer = prevStart;
      next_reply_options = createQueueMessage(
        queue,
        prevStart,
        prevStart + 10,
      );
    } else if (buttonInteraction.customId === "queue_start") {
      view_start_pointer = 0;
      next_reply_options = createQueueMessage(queue, view_start_pointer, 10);
    } else if (buttonInteraction.customId === "queue_end") {
      view_start_pointer = queue.items.length - 10;
      next_reply_options = createQueueMessage(
        queue,
        view_start_pointer,
        view_start_pointer + 10,
      );
    } else if (buttonInteraction.customId === "queue_current") {
      const currentStart = Math.max(0, queue.pointer - 3);
      const currentEnd = Math.min(queue.items.length, currentStart + 10);
      view_start_pointer = currentStart;
      next_reply_options = createQueueMessage(queue, currentStart, currentEnd);
    }

    buttonInteraction.update(next_reply_options);
  });
}

function createQueueMessage(queue: QueueView, start: number, end: number) {
  let queueList = queue.items
    .slice(start, end)
    .map((item, index) => {
      // Display if the current item is playing.
      if (queue.currentIndex === start + index) {
        return `Now playing -> **${start + index + 1}. [${
          item.metadata.title
        }](${item.original_url})**`;
      }
      return `${start + index + 1}. [${item.metadata.title}](${
        item.original_url
      })`;
    })
    .join("\n");

  if (queueList.length > 2000) {
    queueList = queueList.slice(0, 1980) + "...";
  }
  const embed = {
    color: 0x0099ff,
    title: "Current Queue",
    description: queueList,
    thumbnail: {
      url: queue.items[queue.currentIndex].metadata.thumbnails[0].url,
    },
    footer: {
      text: `Total items in queue: ${queue.items.length}`,
    },
  };
  const row = {
    type: 1,
    components: [
      { type: 2, label: "⏮ Start", style: 1, custom_id: "queue_start" },
      { type: 2, label: "⬅ Previous", style: 1, custom_id: "queue_previous" },
      { type: 2, label: "Current", style: 1, custom_id: "queue_current" },
      { type: 2, label: "➡ Next", style: 1, custom_id: "queue_next" },
      { type: 2, label: "⏭ End", style: 1, custom_id: "queue_end" },
    ],
  };
  return { embeds: [embed], components: [row], ephemeral: true };
}
