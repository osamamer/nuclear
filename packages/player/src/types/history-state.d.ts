import type { Track } from '@nuclearplayer/model';

declare module '@tanstack/react-router' {
  interface HistoryState {
    song?: Track;
  }
}
