import type { NuclearPlugin, PluginMetadata } from '@nuclearplayer/plugin-sdk';

import { Logger } from '../logger';
import { createPluginAPI } from '../plugins/createPluginAPI';
import kugouProvider from './kugou';
import { metadata as kugouMetadata } from './kugou/metadata';
import lrclibProvider from './lrclib';
import { metadata as lrclibMetadata } from './lrclib/metadata';
import spotifyProvider from './spotify';
import { metadata as spotifyMetadata } from './spotify/metadata';
import youtubeProvider from './youtube';
import { metadata as youtubeMetadata } from './youtube/metadata';

export type CoreProvider = {
  metadata: PluginMetadata;
  plugin: NuclearPlugin;
};

export const CORE_PROVIDERS: CoreProvider[] = [
  { metadata: spotifyMetadata, plugin: spotifyProvider },
  { metadata: youtubeMetadata, plugin: youtubeProvider },
  { metadata: lrclibMetadata, plugin: lrclibProvider },
  { metadata: kugouMetadata, plugin: kugouProvider },
];

export const isCoreProviderId = (id: string): boolean =>
  CORE_PROVIDERS.some((provider) => provider.metadata.id === id);

export const registerCoreProviders = async (
  providers: CoreProvider[] = CORE_PROVIDERS,
): Promise<void> => {
  for (const { metadata, plugin } of providers) {
    try {
      const api = createPluginAPI(metadata.id, metadata.displayName);
      await plugin.onLoad?.(api);
      await plugin.onEnable?.(api);
    } catch (error) {
      Logger.plugins.error(
        `Failed to start ${metadata.displayName}: ${String(error)}`,
      );
    }
  }
};
