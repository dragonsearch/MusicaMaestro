import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getFiles } from "../../src/utils/getFiles.js";
import { getAllInDir } from "../../src/utils/getAllInDir.js";
import { logger } from "../../src/utils/logger/logger.js";

// Characterization tests for file listing helpers before migrating them to TypeScript.
describe("File utils", () => {
  const dirs: string[] = [];

  function makeTempDir() {
    const dir = mkdtempSync(join(tmpdir(), "mm-files-"));
    dirs.push(dir);
    return dir;
  }

  afterEach(() => {
    vi.restoreAllMocks();
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("getFiles returns only files matching the given ending", () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, "a.mjs"), "");
    writeFileSync(join(dir, "b.ts"), "");
    writeFileSync(join(dir, "c.mjs"), "");

    expect(getFiles(dir, ".mjs").sort()).toEqual(["a.mjs", "c.mjs"]);
  });

  it("getAllInDir returns matching files without warning", () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, "one.mjs"), "");
    const warnSpy = vi.spyOn(logger, "warn");

    expect(getAllInDir(dir, ".mjs", "commands")).toEqual(["one.mjs"]);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("getAllInDir warns when no matching files exist", () => {
    const dir = makeTempDir();
    const warnSpy = vi.spyOn(logger, "warn");

    expect(getAllInDir(dir, ".mjs", "commands")).toEqual([]);
    expect(warnSpy).toHaveBeenCalledWith("There are no commands to load.");
  });
});
