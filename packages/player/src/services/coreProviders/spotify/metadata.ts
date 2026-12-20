import type { PluginMetadata } from '@nuclearplayer/plugin-sdk';

export const metadata: PluginMetadata = {
  id: 'nuclear-plugin-something',
  name: 'nuclear-plugin-something',
  displayName: 'Spotify',
  version: '0.3.0',
  description: 'Spotify metadata provider for Nuclear music player',
  author: 'nukeop',
  category: 'metadata',
  categories: ['metadata', 'playlists'],
  icon: {
    type: 'link',
    link: 'https://storage.googleapis.com/pr-newsroom-wp/1/2023/05/Spotify_Primary_Logo_RGB_Green.png',
  },
  permissions: [],
};
