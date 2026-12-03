import { create } from 'zustand';

type SmartShuffleStore = {
  isActive: boolean;
};

export const useSmartShuffleStore = create<SmartShuffleStore>(() => ({
  isActive: false,
}));
