import type { PluginMetadata } from '@nuclearplayer/plugin-sdk';

export const metadata: PluginMetadata = {
  id: 'nuclear-plugin-kugou',
  name: 'nuclear-plugin-kugou',
  displayName: 'Kugou',
  version: '0.1.1',
  description: 'Kugou lyrics provider for Nuclear',
  author: 'nukeop',
  categories: ['lyrics'],
  icon: {
    type: 'link',
    link: 'https://raw.githubusercontent.com/NuclearPlayer/nuclear-plugin-kugou/master/assets/icon.png',
  },
  permissions: [],
};
