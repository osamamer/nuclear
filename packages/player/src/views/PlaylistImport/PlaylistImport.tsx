import { useParams, useSearch } from '@tanstack/react-router';
import { useCallback, useMemo, type FC } from 'react';

import { ConnectedTrackTable } from '../../components/ConnectedTrackTable';
import { buildThumbnails } from '../../services/playlistFileService/buildThumbnails';
import { PlaylistDetailHeader } from '../Playlists/components/PlaylistDetailHeader';
import { PlaylistImportActions } from './PlaylistImportActions';
import { usePlaylistFromProvider } from './usePlaylistFromProvider';
import { useSaveLocally } from './useSaveLocally';

export const PlaylistImport: FC = () => {
  const { providerId } = useParams({
    from: '/playlists/import/$providerId',
  });
  const { url } = useSearch({ from: '/playlists/import/$providerId' });

  const { playlist, items, tracks } = usePlaylistFromProvider(providerId, url);
  const { saveLocally } = useSaveLocally(playlist);

  const thumbnails = useMemo(
    () => (playlist ? buildThumbnails(playlist) : []),
    [playlist],
  );

  const getItemId = useCallback(
    (_track: unknown, index: number) => items[index]?.id ?? String(index),
    [items],
  );

  const header = playlist && (
    <PlaylistDetailHeader
      playlist={playlist}
      thumbnails={thumbnails}
      className="mb-4"
    >
      <PlaylistImportActions tracks={tracks} onSaveLocally={saveLocally} />
    </PlaylistDetailHeader>
  );

  return (
    <div
      className="surface-background h-full min-h-0 px-6 pt-4 pb-6"
      data-testid="playlist-import-view"
    >
      {tracks.length > 0 ? (
        <ConnectedTrackTable
          scrollHeader={header}
          tracks={tracks}
          getItemId={getItemId}
          features={{ header: true, reorderable: false }}
          display={{
            displayThumbnail: true,
            displayArtist: true,
            displayDuration: tracks.some((track) => track.durationMs != null),
            displayQueueControls: true,
            displayDeleteButton: false,
          }}
        />
      ) : (
        header
      )}
    </div>
  );
};
