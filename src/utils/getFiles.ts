import { readdirSync } from "fs";

const getFiles = (path: string, end: string): string[] => {
  return readdirSync(path).filter((f) => f.endsWith(end));
};

export { getFiles };
