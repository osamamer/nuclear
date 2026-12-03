import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { ExploreResult } from '../services/discover/explore';

type CachedExplore = {
  result: ExploreResult;
  savedAt: number;
};

type ExploreCacheState = {
  cached: CachedExplore | null;
  save: (result: ExploreResult) => void;
  clear: () => void;
};

export const useExploreCacheStore = create<ExploreCacheState>()(
  persist(
    (set) => ({
      cached: null,
      save: (result) =>
        set({
          cached:
            result.status === 'ready' ? { result, savedAt: Date.now() } : null,
        }),
      clear: () => set({ cached: null }),
    }),
    { name: 'nuclear-explore-cache' },
  ),
);
