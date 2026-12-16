const DEFAULT_HEAD_BYTES = 512 * 1024;
const DEFAULT_CAPACITY = 4;

export class AudioPrefetch {
  private readonly heads = new Map<string, Uint8Array>();
  private readonly pending = new Map<string, Promise<boolean>>();

  constructor(private readonly capacity = DEFAULT_CAPACITY) {}

  has(url: string): boolean {
    return this.heads.has(url);
  }

  prefetch(url: string, headBytes = DEFAULT_HEAD_BYTES): Promise<boolean> {
    if (this.heads.has(url)) {
      return Promise.resolve(true);
    }
    const inFlight = this.pending.get(url);
    if (inFlight) {
      return inFlight;
    }
    const request = this.fetchHead(url, headBytes).finally(() => {
      this.pending.delete(url);
    });
    this.pending.set(url, request);
    return request;
  }

  read(url: string, startByte: number, endByte: number): Uint8Array | null {
    const head = this.heads.get(url);
    if (!head || startByte < 0 || endByte >= head.length) {
      return null;
    }
    return head.slice(startByte, endByte + 1);
  }

  forget(url: string): void {
    this.heads.delete(url);
  }

  clear(): void {
    this.heads.clear();
    this.pending.clear();
  }

  private async fetchHead(url: string, headBytes: number): Promise<boolean> {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(15000),
        headers: { Range: `bytes=0-${headBytes - 1}` },
      });
      if (response.status !== 206) {
        await response.body?.cancel();
        return false;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      this.store(url, bytes);
      return true;
    } catch {
      return false;
    }
  }

  private store(url: string, bytes: Uint8Array): void {
    this.heads.delete(url);
    this.heads.set(url, bytes);
    while (this.heads.size > this.capacity) {
      const oldest = this.heads.keys().next().value;
      if (oldest === undefined) {
        return;
      }
      this.heads.delete(oldest);
    }
  }
}

export const audioPrefetch = new AudioPrefetch();
