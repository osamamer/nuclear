import { create } from 'zustand';

export type StreamStatus =
  | { phase: 'idle' }
  | { phase: 'searching'; itemId: string; title: string }
  | {
      phase: 'trying';
      itemId: string;
      title: string;
      attempt: number;
      total: number;
    }
  | { phase: 'buffering'; itemId: string; title: string }
  | { phase: 'failed'; itemId: string; title: string; reason: string };

type StreamStatusState = {
  status: StreamStatus;
  setStatus: (status: StreamStatus) => void;
  clearFor: (itemId: string) => void;
};

export const useStreamStatusStore = create<StreamStatusState>((set, get) => ({
  status: { phase: 'idle' },
  setStatus: (status) => set({ status }),
  clearFor: (itemId) => {
    const { status } = get();
    if (status.phase !== 'idle' && status.itemId === itemId) {
      set({ status: { phase: 'idle' } });
    }
  },
}));

export const isResolvingStream = (): boolean => {
  const { phase } = useStreamStatusStore.getState().status;
  return phase === 'searching' || phase === 'trying';
};
