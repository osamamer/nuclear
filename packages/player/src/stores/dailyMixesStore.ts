import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { DailyMix } from '../services/discover/dailyMixes';

type CachedMixes = {
  day: string;
  mixes: DailyMix[];
};

type DailyMixesState = {
  cached: CachedMixes | null;
  save: (day: string, mixes: DailyMix[]) => void;
};

export const useDailyMixesStore = create<DailyMixesState>()(
  persist(
    (set) => ({
      cached: null,
      save: (day, mixes) => set({ cached: { day, mixes } }),
    }),
    { name: 'nuclear-daily-mixes-v2' },
  ),
);
