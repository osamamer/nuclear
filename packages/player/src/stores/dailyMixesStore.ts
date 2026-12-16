import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { DailyMix } from '../services/discover/dailyMixes';

export type CachedMixes = {
  day: string;
  mixes: DailyMix[];
  revision?: string;
  savedAt?: number;
};

type DailyMixesState = {
  cached: CachedMixes | null;
  save: (day: string, mixes: DailyMix[], revision: string) => void;
};

export const useDailyMixesStore = create<DailyMixesState>()(
  persist(
    (set) => ({
      cached: null,
      save: (day, mixes, revision) =>
        set({ cached: { day, mixes, revision, savedAt: Date.now() } }),
    }),
    { name: 'nuclear-daily-mixes-v3' },
  ),
);
