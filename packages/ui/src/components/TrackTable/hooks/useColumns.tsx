import { ColumnDef, createColumnHelper } from '@tanstack/react-table';
import { HashIcon, Heart, Trash2 } from 'lucide-react';
import { useMemo } from 'react';

import { Track } from '@nuclearplayer/model';

import { formatTimeMillis } from '../../../utils/time';
import { FavoriteCell } from '../Cells/FavoriteCell';
import { PositionCell } from '../Cells/PositionCell';
import { RemoveCell } from '../Cells/RemoveCell';
import { TextCell } from '../Cells/TextCell';
import { TitleCell } from '../Cells/TitleCell';
import { IconHeader } from '../Headers/IconHeader';
import { TextHeader } from '../Headers/TextHeader';
import { TrackTableProps } from '../types';

const streamCountFormat = new Intl.NumberFormat();

export function useColumns<T extends Track = Track>(
  props: Pick<TrackTableProps<T>, 'display' | 'labels' | 'actions'>,
): ColumnDef<T>[] {
  const { display, labels, actions } = props;
  const columnHelper = createColumnHelper<T>();

  const showFavorite =
    display?.displayFavorite && Boolean(actions?.onToggleFavorite);
  const showDelete = display?.displayDeleteButton && Boolean(actions?.onRemove);

  const columns: ColumnDef<T>[] = useMemo(
    () =>
      [
        display?.displayPosition &&
          columnHelper.accessor((track) => track.trackNumber, {
            id: 'position',
            enableSorting: true,
            header: (context) => (
              <IconHeader Icon={HashIcon} context={context} />
            ),
            cell: PositionCell,
          }),
        columnHelper.accessor((track) => track.title, {
          id: 'title',
          enableSorting: true,
          header: (context) => (
            <TextHeader
              context={context}
              className={display?.displayThumbnail ? 'pl-15' : undefined}
            >
              {labels.headers.title}
            </TextHeader>
          ),
          cell: TitleCell,
        }),
        display?.displayAlbum &&
          columnHelper.accessor((track) => track.album?.title, {
            id: 'album',
            enableSorting: true,
            header: (context) => (
              <TextHeader context={context}>{labels.headers.album}</TextHeader>
            ),
            cell: TextCell,
          }),
        showFavorite &&
          columnHelper.display({
            id: 'favorite',
            header: (context) => <IconHeader Icon={Heart} context={context} />,
            cell: FavoriteCell,
          }),
        display?.displaySpotifyStreams &&
          columnHelper.accessor((track) => track.spotifyStreamCount, {
            id: 'spotifyStreams',
            enableSorting: true,
            sortUndefined: 'last',
            header: (context) => (
              <TextHeader
                context={context}
                className="whitespace-nowrap [&>span]:justify-end"
              >
                {labels.headers.spotifyStreams}
              </TextHeader>
            ),
            cell: (context) => {
              const count = context.getValue();
              return (
                <td className="px-2 text-right whitespace-nowrap tabular-nums">
                  {count === undefined ? '—' : streamCountFormat.format(count)}
                </td>
              );
            },
          }),
        display?.displayDuration &&
          columnHelper.accessor((track) => formatTimeMillis(track.durationMs), {
            id: 'duration',
            enableSorting: true,
            header: (context) => (
              <TextHeader context={context} className="[&>span]:justify-end">
                {labels.headers.duration}
              </TextHeader>
            ),
            cell: TextCell,
          }),
        showDelete &&
          columnHelper.display({
            id: 'delete',
            header: (context) => <IconHeader Icon={Trash2} context={context} />,
            cell: RemoveCell,
          }),
      ].filter(Boolean) as ColumnDef<T>[],
    [labels, display, showFavorite, showDelete],
  );

  return columns;
}
