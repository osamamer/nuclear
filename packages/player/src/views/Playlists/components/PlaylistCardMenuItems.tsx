import {
  DownloadIcon,
  FolderInputIcon,
  FolderOutputIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  ShareIcon,
  Trash2Icon,
} from 'lucide-react';
import { type FC } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { Popover } from '@nuclearplayer/ui';

import { useAutoDownloadPlaylist } from '../../../hooks/useAutoDownloadPlaylist';
import { usePlaylistExport } from '../../../hooks/usePlaylistExport';
import { usePlaylistPreferencesStore } from '../../../stores/playlistPreferencesStore';

type PlaylistCardMenuItemsProps = {
  playlistId: string;
  onAddToQueue?: () => void;
  onDelete: () => void;
  canMoveToFolder: boolean;
  isInFolder: boolean;
  onMoveToFolder: () => void;
  onRemoveFromFolder: () => void;
};

export const PlaylistCardMenuItems: FC<PlaylistCardMenuItemsProps> = ({
  playlistId,
  onAddToQueue,
  onDelete,
  canMoveToFolder,
  isInFolder,
  onMoveToFolder,
  onRemoveFromFolder,
}) => {
  const { t } = useTranslation('playlists');
  const { exportAsJson } = usePlaylistExport(playlistId);
  const { isSelected, toggle } = useAutoDownloadPlaylist(playlistId);
  const isPinned = usePlaylistPreferencesStore((state) =>
    state.pinnedPlaylistIds.includes(playlistId),
  );
  const togglePinned = usePlaylistPreferencesStore(
    (state) => state.togglePinned,
  );

  return (
    <>
      {onAddToQueue && (
        <Popover.Item
          icon={<PlusIcon size={16} />}
          onClick={onAddToQueue}
          data-testid="add-to-queue-action"
        >
          {t('addToQueue')}
        </Popover.Item>
      )}
      <Popover.Item
        icon={isPinned ? <PinOffIcon size={16} /> : <PinIcon size={16} />}
        onClick={() => togglePinned(playlistId)}
        data-testid="pin-playlist-action"
      >
        {t(isPinned ? 'unpin' : 'pin')}
      </Popover.Item>
      <Popover.Item
        icon={<ShareIcon size={16} />}
        onClick={exportAsJson}
        data-testid="export-json-action"
      >
        {t('exportJson')}
      </Popover.Item>
      <Popover.Item
        icon={<DownloadIcon size={16} />}
        onClick={toggle}
        data-testid="auto-download-playlist-action"
      >
        {t(isSelected ? 'downloads.stopAutomatic' : 'downloads.keepDownloaded')}
      </Popover.Item>
      {canMoveToFolder && (
        <Popover.Item
          icon={<FolderInputIcon size={16} />}
          onClick={onMoveToFolder}
          data-testid="move-to-folder-action"
        >
          {t('folders.moveTo')}
        </Popover.Item>
      )}
      {isInFolder && (
        <Popover.Item
          icon={<FolderOutputIcon size={16} />}
          onClick={onRemoveFromFolder}
          data-testid="remove-from-folder-action"
        >
          {t('folders.removeFrom')}
        </Popover.Item>
      )}
      <Popover.Item
        intent="danger"
        icon={<Trash2Icon size={16} />}
        onClick={onDelete}
        data-testid="delete-playlist-action"
      >
        {t('delete')}
      </Popover.Item>
    </>
  );
};
