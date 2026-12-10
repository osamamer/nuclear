import type { PluginMetadata } from '@nuclearplayer/plugin-sdk';

export const metadata: PluginMetadata = {
  id: 'nuclear-plugin-lrclib',
  name: 'nuclear-plugin-lrclib',
  displayName: 'LRCLIB',
  version: '0.1.0',
  description: 'LRCLIB lyrics provider for Nuclear',
  author: 'nukeop',
  categories: ['lyrics'],
  icon: {
    type: 'link',
    link: 'https://raw.githubusercontent.com/NuclearPlayer/nuclear-plugin-lrclib/master/assets/icon.png',
  },
  permissions: [],
};
