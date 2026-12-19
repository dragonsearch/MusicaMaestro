export class Item {
  original_url: string;
  // Null for playlist items whose stream URL has not been resolved yet.
  stream_url: string | null;
  metadata: unknown;

  constructor(
    original_url: string,
    stream_url: string | null,
    metadata: unknown,
  ) {
    this.original_url = original_url;
    this.stream_url = stream_url;
    this.metadata = metadata;
  }
}
