import { LazyStore } from '@tauri-apps/plugin-store';
import omit from 'lodash-es/omit';
import { create } from 'zustand';

import { sameSongByParts, type Track } from '@nuclearplayer/model';

import { streamVerificationApi } from '../apis/streamVerificationApi';

const store = new LazyStore('stream-verifications.json');

const parseVerificationKey = (
  key: string,
): { artist: string; title: string; provider: string } | null => {
  const firstColon = key.indexOf(':');
  const lastColon = key.lastIndexOf(':');
  if (firstColon <= 0 || lastColon <= firstColon) {
    return null;
  }
  return {
    artist: key.slice(0, firstColon),
    title: key.slice(firstColon + 1, lastColon),
    provider: key.slice(lastColon + 1).toLowerCase(),
  };
};

const sameKey = (first: string, second: string): boolean => {
  if (first.toLocaleLowerCase() === second.toLocaleLowerCase()) {
    return true;
  }
  const parsedFirst = parseVerificationKey(first);
  const parsedSecond = parseVerificationKey(second);
  if (!parsedFirst || !parsedSecond) {
    return false;
  }
  return (
    parsedFirst.provider === parsedSecond.provider &&
    sameSongByParts(
      parsedFirst.artist,
      parsedFirst.title,
      parsedSecond.artist,
      parsedSecond.title,
    )
  );
};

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
