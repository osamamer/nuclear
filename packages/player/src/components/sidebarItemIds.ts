export const SIDEBAR_ITEM_IDS = {
  playlists: 'playlists',
  dashboard: 'dashboard',
  discover: 'discover',
  favoriteAlbums: 'favorite-albums',
  favoriteTracks: 'favorite-tracks',
  favoriteArtists: 'favorite-artists',
  history: 'history',
  sources: 'sources',
  settings: 'settings',
} as const;

export const DEFAULT_SIDEBAR_ORDER: string[] = [
  SIDEBAR_ITEM_IDS.dashboard,
  SIDEBAR_ITEM_IDS.discover,
  SIDEBAR_ITEM_IDS.playlists,
  SIDEBAR_ITEM_IDS.favoriteAlbums,
  SIDEBAR_ITEM_IDS.favoriteTracks,
  SIDEBAR_ITEM_IDS.favoriteArtists,
  SIDEBAR_ITEM_IDS.history,
  SIDEBAR_ITEM_IDS.sources,
];

export const customSidebarItemId = (pluginId: string, viewId: string) =>
  `plugin:${pluginId}/${viewId}`;
