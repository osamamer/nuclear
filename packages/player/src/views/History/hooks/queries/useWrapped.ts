import { useQuery } from '@tanstack/react-query';

import type { TimeRange } from '../../../../services/tauri/bindings';
import { commands } from '../../../../services/tauri/bindings';
import { unwrapResult } from '../../../../services/tauri/results';

const TOP_SIZE = 5;
const TOP_TRACKS_SIZE = 50;

const fetchWrapped = async (range: TimeRange) => {
  const [summary, artists, albums, tracks, hourly, daily] = await Promise.all([
    commands.historyListeningSummary(range),
    commands.historyTopArtists(range, TOP_SIZE),
    commands.historyTopAlbums(range, TOP_SIZE),
    commands.historyTopTracks(range, TOP_TRACKS_SIZE),
    commands.historyHourlyListeningTime(range),
    commands.historyDailyListeningTime(range),
  ]);

  return {
    summary: unwrapResult(summary),
    artists: unwrapResult(artists),
    albums: unwrapResult(albums),
    tracks: unwrapResult(tracks),
    hourly: unwrapResult(hourly).values,
    daily: unwrapResult(daily),
  };
};

export type WrappedData = Awaited<ReturnType<typeof fetchWrapped>>;

export const useWrapped = (range: TimeRange | null) =>
  useQuery({
    queryKey: ['history', 'wrapped', range?.from, range?.to],
    queryFn: () => fetchWrapped(range!),
    enabled: range !== null,
  });
