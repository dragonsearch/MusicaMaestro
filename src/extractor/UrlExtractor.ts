import { EventEmitter } from "events";
import type { Readable } from "stream";
import type { AudioResource } from "@discordjs/voice";

// Base class for URL extractors. Subclasses override these methods.
export class IUrlExtractor extends EventEmitter {
  options: Record<string, unknown> | null;

  constructor() {
    super();
    this.options = null;
  }

  async getStreamUrl(_url: string): Promise<string | undefined> {
    return undefined;
  }

  async getUrls(_url: string): Promise<unknown> {
    return undefined;
  }

  async getMetadata(_url: string): Promise<unknown> {
    return undefined;
  }

  createStream(_url: string): Promise<Readable> | undefined {
    return undefined;
  }

  createAudioResource(_url: string): Promise<AudioResource> | undefined {
    return undefined;
  }
}
