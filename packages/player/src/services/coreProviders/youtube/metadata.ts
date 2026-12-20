import type { PluginMetadata } from '@nuclearplayer/plugin-sdk';

export const metadata: PluginMetadata = {
  id: 'nuclear-plugin-youtube',
  name: 'nuclear-plugin-youtube',
  displayName: 'YouTube',
  version: '0.1.3',
  description: 'YouTube streaming provider for Nuclear music player',
  author: 'nukeop',
  category: 'streaming',
  categories: ['streaming'],
  icon: {
    type: 'link',
    link: 'https://www.youtube.com/s/desktop/26a583e4/img/favicon_144x144.png',
  },
  permissions: [],
};
