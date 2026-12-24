import { pino } from "pino";

// Use pino-pretty for console output and save logs to files.
const ppino = {
  level: "debug",
  transport: {
    targets: [
      {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:standard",
          ignore: "pid,hostname",
        },
        level: "debug",
      },
      {
        target: "pino/file",
        options: {
          destination: "./logs/bot.log",
          mkdir: true,
        },
        level: "debug",
      },
      {
        target: "pino-pretty",
        options: {
          colorize: false,
          translateTime: "SYS:standard",
          ignore: "pid,hostname",
          destination: "./logs/bot_pretty.log",
          mkdir: true,
        },
        level: "debug",
      },
    ],
  },
};

export const logger = pino(ppino);
