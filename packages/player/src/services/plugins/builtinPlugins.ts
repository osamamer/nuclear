import type { NuclearPlugin, PluginMetadata } from '@nuclearplayer/plugin-sdk';

import kugouPlugin from './builtin/kugou';
import { metadata as kugouMetadata } from './builtin/kugou/metadata';
import lrclibPlugin from './builtin/lrclib';
import { metadata as lrclibMetadata } from './builtin/lrclib/metadata';
import spotifyPlugin from './builtin/spotify';
import { metadata as spotifyMetadata } from './builtin/spotify/metadata';
import youtubePlugin from './builtin/youtube';
import { metadata as youtubeMetadata } from './builtin/youtube/metadata';

export type BuiltinPlugin = {
  metadata: PluginMetadata;
  plugin: NuclearPlugin;
};

export const BUILTIN_PLUGINS: BuiltinPlugin[] = [
  { metadata: spotifyMetadata, plugin: spotifyPlugin },
  { metadata: youtubeMetadata, plugin: youtubePlugin },
  { metadata: lrclibMetadata, plugin: lrclibPlugin },
  { metadata: kugouMetadata, plugin: kugouPlugin },
];

const BUILTIN_PATH_PREFIX = 'builtin:';

export const builtinPathFor = (id: string): string =>
  `${BUILTIN_PATH_PREFIX}${id}`;

export const isBuiltinPluginId = (id: string): boolean =>
  BUILTIN_PLUGINS.some((builtin) => builtin.metadata.id === id);
