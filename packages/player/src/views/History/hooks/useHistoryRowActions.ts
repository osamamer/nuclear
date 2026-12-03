import { useSongNavigation } from '../../../hooks/useSongNavigation';
import { useTrackActions } from '../../../hooks/useTrackActions';
import type { HistoryEntry } from '../../../services/tauri/bindings';
import { entryToTrack } from '../utils/entryToTrack';

export type HistoryRowActions = {
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onAddToQueue: () => void;
  onPlayNow: () => void;
  onTitleClick: () => void;
};

export const useHistoryRowActions = () => {
  const trackActions = useTrackActions();
  const { openSong } = useSongNavigation();

  return (entry: HistoryEntry): HistoryRowActions | null => {
    const track = entryToTrack(entry);
    if (track === null) {
      return null;
    }

    return {
      isFavorite: trackActions.isFavorite(track),
      onToggleFavorite: () => trackActions.toggleFavorite(track),
      onAddToQueue: () => trackActions.addToQueue(track),
      onPlayNow: () => trackActions.playNow(track),
      onTitleClick: () => openSong(track),
    };
  };
};
