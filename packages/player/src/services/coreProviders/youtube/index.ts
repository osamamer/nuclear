import { invoke } from '@tauri-apps/api/core';

import type {
  NuclearPlugin,
  NuclearPluginAPI,
  StreamingProvider,
  YtdlpSearchResult,
  YtdlpStreamInfo,
} from '@nuclearplayer/plugin-sdk';

import { YoutubeAccountSetting } from './YoutubeAccountSetting';

const PROVIDER_ID = 'youtube';
const ACCOUNT_WIDGET_ID = 'youtube-account';

const searchYoutube = (query: string): Promise<YtdlpSearchResult[]> =>
  invoke<YtdlpSearchResult[]>('youtube_search', { query, maxResults: 12 });

const getYoutubeStream = (videoId: string): Promise<YtdlpStreamInfo> =>
  invoke<YtdlpStreamInfo>('youtube_get_stream', { videoId });

const createProvider = (): StreamingProvider => ({
  id: PROVIDER_ID,
  kind: 'streaming',
  name: 'YouTube',

  searchForTrack: async (artist, title) => {
    const results = await searchYoutube(`${artist} ${title}`);

    return results.map((result) => ({
      id: result.id,
      title: result.title,
      durationMs: result.duration ? result.duration * 1000 : undefined,
      thumbnail: result.thumbnail ?? undefined,
      uploader: result.channel ?? undefined,
      viewCount: result.view_count ?? undefined,
      failed: false,
      source: { provider: PROVIDER_ID, id: result.id },
    }));
  },

  getStreamUrl: async (candidateId) => {
    const info = await getYoutubeStream(candidateId);

    return {
      url: info.stream_url,
      protocol: 'https',
      durationMs: info.duration ? info.duration * 1000 : undefined,
      container: info.container ?? undefined,
      codec: info.codec ?? undefined,
      bitrateKbps: info.abr ? Math.round(info.abr) : undefined,
      title: info.title ?? undefined,
      source: { provider: PROVIDER_ID, id: candidateId },
    };
  },
});

const plugin: NuclearPlugin = {
  onEnable(api: NuclearPluginAPI) {
    api.Providers.register(createProvider());
    api.Settings.registerWidget(ACCOUNT_WIDGET_ID, YoutubeAccountSetting);
    void api.Settings.register([
      {
        id: 'account',
        title: 'preferences.playback.youtubeAccount.title',
        category: 'playback',
        kind: 'custom',
        widgetId: ACCOUNT_WIDGET_ID,
      },
    ]);
  },

  onDisable(api: NuclearPluginAPI) {
    api.Providers.unregister(PROVIDER_ID);
  },
};

export default plugin;
