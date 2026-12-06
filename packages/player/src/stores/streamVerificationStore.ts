import { LazyStore } from '@tauri-apps/plugin-store';
import omit from 'lodash-es/omit';
import { create } from 'zustand';

import type { Track } from '@nuclearplayer/model';

import { streamVerificationApi } from '../apis/streamVerificationApi';

const store = new LazyStore('stream-verifications.json');

const sameKey = (first: string, second: string): boolean =>
  first.toLocaleLowerCase() === second.toLocaleLowerCase();

export const findVerification = (
  verifications: Record<string, string>,
  key: string,
): string | undefined =>
  verifications[key] ??
  Object.entries(verifications).find(([candidate]) =>
    sameKey(candidate, key),
  )?.[1];

type StreamVerificationState = {
  verifications: Record<string, string>;
  loaded: boolean;

  loadFromDisk: () => Promise<void>;
  saveVerification: (track: Track, streamId: string) => Promise<void>;
  removeVerification: (track: Track) => Promise<void>;
  replaceAll: (verifications: Record<string, string>) => Promise<void>;
};

export const useStreamVerificationStore = create<StreamVerificationState>(
  (set, get) => {
    const write = async (verifications: Record<string, string>) => {
      set({ verifications });
      await store.set('verifications', verifications);
      await store.save();
    };

    return {
      verifications: {},
      loaded: false,

      loadFromDisk: async () => {
        const verifications =
          (await store.get<Record<string, string>>('verifications')) ?? {};
        set({ verifications, loaded: true });
      },

      replaceAll: write,

      saveVerification: (track, streamId) =>
        write({
          ...get().verifications,
          [streamVerificationApi.verificationKey(track)]: streamId,
        }),

      removeVerification: (track) => {
        const key = streamVerificationApi.verificationKey(track);
        return write(
          omit(
            get().verifications,
            Object.keys(get().verifications).filter((candidate) =>
              sameKey(candidate, key),
            ),
          ),
        );
      },
    };
  },
);

export const initializeStreamVerificationStore = async (): Promise<void> => {
  await useStreamVerificationStore.getState().loadFromDisk();
};
