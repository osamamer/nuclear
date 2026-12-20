import { invoke } from '@tauri-apps/api/core';

import { AudioSource } from '@nuclearplayer/hifi';
import type { StreamCandidate } from '@nuclearplayer/model';

type ResolvedStream = NonNullable<StreamCandidate['stream']>;

export class AudioSourceFactory {
  private cachedStreamServerPort: number | null = null;

  async fromCandidate(candidate: StreamCandidate): Promise<AudioSource> {
    const { stream } = candidate;
    if (!stream) {
      return { url: candidate.id, protocol: 'http' };
    }

    if (stream.protocol === 'hls') {
      return { url: stream.url, protocol: 'hls' };
    }

    const proxyUrl = this.proxiedUrl(stream.url, await this.streamServerPort());

    if (this.isLocallyCached(stream)) {
      return { url: proxyUrl, protocol: 'http' };
    }

    const durationMs = stream.durationMs ?? candidate.durationMs;
    if (this.isFmp4(stream) && durationMs) {
      return {
        url: proxyUrl,
        protocol: 'mse',
        durationSeconds: durationMs / 1000,
        codec: stream.codec,
      };
    }

    return { url: proxyUrl, protocol: stream.protocol };
  }

  async fromDownloadedFile(fileName: string): Promise<AudioSource> {
    const port = await this.streamServerPort();
    return {
      url: `http://127.0.0.1:${port}/local/${encodeURIComponent(fileName)}`,
      protocol: 'http',
    };
  }

  private async streamServerPort(): Promise<number> {
    if (this.cachedStreamServerPort === null) {
      this.cachedStreamServerPort = await invoke<number>('stream_server_port');
    }
    return this.cachedStreamServerPort;
  }

  private proxiedUrl(url: string, port: number): string {
    const encoded = btoa(url)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    return `http://127.0.0.1:${port}/stream/${encoded}`;
  }

  private isLocallyCached(stream: ResolvedStream): boolean {
    try {
      return new URL(stream.url).hostname.endsWith('googlevideo.com');
    } catch {
      return false;
    }
  }

  private isFmp4(stream: ResolvedStream): boolean {
    return (
      stream.container === 'm4a' ||
      stream.mimeType?.includes('audio/mp4') === true
    );
  }
}
