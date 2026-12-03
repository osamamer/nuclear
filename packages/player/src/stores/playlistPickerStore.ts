import { create } from 'zustand';

import type { Track } from '@nuclearplayer/model';

type PlaylistPickerState = {
  track: Track | null;
  open: (track: Track) => void;
  close: () => void;
};

export const usePlaylistPickerStore = create<PlaylistPickerState>((set) => ({
  track: null,
  open: (track) => set({ track }),
  close: () => set({ track: null }),
}));
