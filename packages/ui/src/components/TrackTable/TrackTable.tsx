import type { DragEndEvent } from '@dnd-kit/core';
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { Track } from '@nuclearplayer/model';

import { useVirtualRows } from '../../hooks';
import { cn } from '../../utils';
import { ScrollableArea } from '../ScrollableArea';
import { defaultDisplay, defaultFeatures } from './defaults';
import { useColumns } from './hooks/useColumns';
import { useGlobalFilter } from './hooks/useGlobalFilter';
import { useReorder } from './hooks/useReorder';
import { useSorting } from './hooks/useSorting';
import { ReorderLayer } from './ReorderLayer';
import { TrackTableSkeleton } from './Skeleton/TrackTableSkeleton';
import { SortableRow } from './SortableRow';
import { Toolbar } from './Toolbar';
import { TrackTableProvider } from './TrackTableContext';
import { TrackTableProps } from './types';
import {
  DEFAULT_OVERSCAN,
  DEFAULT_ROW_HEIGHT,
  TRACK_COLUMN_WIDTHS,
} from './utils/constants';
import { VirtualizedBody } from './VirtualizedBody';

const defaultGetItemId = <T extends Track>(track: T) => track.source.id;

function TrackTableBase<T extends Track = Track>({
  tracks,
  scrollHeader,
  filterValue: externalFilterValue,
  onFilterChange: externalOnFilterChange,
  getItemId = defaultGetItemId,
  labels,
  classes,
  display,
  features,
  actions,
  meta,
  rowHeight = DEFAULT_ROW_HEIGHT,
  overscan = DEFAULT_OVERSCAN,
}: TrackTableProps<T>) {
  const resolvedFeatures = useMemo(
    () => ({
      ...defaultFeatures,
      ...features,
    }),
    [features],
  );

  const resolvedDisplay = useMemo(
    () => ({
      ...defaultDisplay,
      ...display,
    }),
    [display],
  );

  const { sorting, setSorting, isSorted } = useSorting();
  const {
    globalFilter: localFilterValue,
    setGlobalFilter: setLocalFilterValue,
    globalFilterFn,
  } = useGlobalFilter<T>();
  const globalFilter = externalFilterValue ?? localFilterValue;
  const setGlobalFilter = externalOnFilterChange ?? setLocalFilterValue;
  const hasFilter = (globalFilter ?? '').trim().length > 0;

  const columns: ColumnDef<T>[] = useColumns<T>({
    display: resolvedDisplay,
    labels,
    actions,
  });

  const tableMeta = useMemo(
    () => ({
      displayQueueControls: resolvedDisplay.displayQueueControls,
      displayThumbnail: resolvedDisplay.displayThumbnail,
      displayArtist: resolvedDisplay.displayArtist,
      onAddToQueue: actions?.onAddToQueue,
      onToggleFavorite: actions?.onToggleFavorite,
      onRemove: actions?.onRemove,
      isTrackFavorite: meta?.isTrackFavorite,
      ContextMenuWrapper: meta?.ContextMenuWrapper,
      activeTrackKey: meta?.activeTrackKey,
      isActiveTrackPaused: meta?.isActiveTrackPaused,
    }),
    [
      resolvedDisplay.displayQueueControls,
      resolvedDisplay.displayThumbnail,
      resolvedDisplay.displayArtist,
      actions?.onAddToQueue,
      actions?.onToggleFavorite,
      actions?.onRemove,
      meta?.isTrackFavorite,
      meta?.ContextMenuWrapper,
      meta?.activeTrackKey,
      meta?.isActiveTrackPaused,
    ],
  );

  const table = useReactTable({
    columns,
    data: tracks,
    state: { sorting, globalFilter },
    enableSortingRemoval: true,
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    meta: tableMeta,
  });

  const { rows } = table.getRowModel();
  const visibleColumns = table.getVisibleLeafColumns();

  const scrollParentRef = useRef<HTMLDivElement | null>(null);
  const scrollHeaderRef = useRef<HTMLDivElement | null>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const hasScrollHeader = Boolean(scrollHeader);
  useLayoutEffect(() => {
    const element = scrollHeaderRef.current;
    if (!element) {
      setScrollMargin(0);
      return;
    }
    const measure = () => setScrollMargin(element.offsetHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [hasScrollHeader]);
  const { virtualItems, paddingTop, paddingBottom } = useVirtualRows({
    count: rows.length,
    rowHeight,
    overscan,
    scrollParentRef,
    scrollMargin,
  });

  const isReorderable = Boolean(
    resolvedFeatures?.reorderable && !isSorted && !hasFilter,
  );

  const dndItems = useMemo(
    () =>
      isReorderable
        ? tracks.map((track, index) => getItemId(track, index))
        : [],
    [getItemId, isReorderable, tracks],
  );
  const { onDragStart, onDragEnd } = useReorder({
    itemIds: dndItems,
    onReorder: actions?.onReorder,
  });

  const contextValue = useMemo(
    () => ({
      isReorderable,
      features: resolvedFeatures,
      actions,
      labels,
      tableMeta,
    }),
    [actions, isReorderable, labels, resolvedFeatures, tableMeta],
  );
  const rowStyle = useMemo(() => ({ height: rowHeight }), [rowHeight]);

  const testViewportHeight = rowHeight * 12;

  const toolbar = (
    <Toolbar
      filterValue={globalFilter}
      onFilterChange={setGlobalFilter}
      className="mb-2 shrink-0"
    />
  );

  return (
    <TrackTableProvider value={contextValue}>
      <div className="flex h-full flex-col">
        {!hasScrollHeader && toolbar}
        <ScrollableArea
          viewportRef={scrollParentRef}
          className="min-h-0 flex-1"
          testViewportHeight={testViewportHeight}
        >
          {hasScrollHeader && (
            <div
              ref={scrollHeaderRef}
              className="shrink-0"
              data-testid="track-table-scroll-header"
            >
              {scrollHeader}
              {toolbar}
            </div>
          )}
          <ReorderLayer
            enabled={isReorderable}
            items={dndItems}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd as (evt: DragEndEvent) => void}
          >
            <table
              role="table"
              className={cn(
                'relative w-full table-fixed border-separate border-spacing-0',
                classes?.root,
              )}
            >
              <colgroup>
                {visibleColumns.map(({ id }) => (
                  <col key={id} className={TRACK_COLUMN_WIDTHS[id]} />
                ))}
              </colgroup>
              {resolvedFeatures?.header && (
                <thead className="sticky top-0 z-10">
                  {table.getHeaderGroups().map((headerGroup) => (
                    <tr
                      key={headerGroup.id}
                      role="row"
                      className="border-border/50 bg-background/95 text-foreground/55 border-b text-xs font-semibold tracking-wide uppercase"
                    >
                      {headerGroup.headers.map((header) =>
                        flexRender(header.column.columnDef.header, {
                          ...header.getContext(),
                          key: header.id,
                        }),
                      )}
                    </tr>
                  ))}
                </thead>
              )}
              <VirtualizedBody
                rows={rows}
                virtualItems={virtualItems}
                paddingTop={paddingTop}
                paddingBottom={paddingBottom}
                colSpan={visibleColumns.length}
                rowHeight={rowHeight}
                renderRow={({ row }) => (
                  <SortableRow
                    key={getItemId(row.original, row.index)}
                    row={row}
                    cells={row.getVisibleCells()}
                    itemId={getItemId(row.original, row.index)}
                    style={rowStyle}
                    isReorderable={isReorderable}
                    isActive={
                      meta?.activeTrackKey ===
                      `${row.original.source.provider}/${row.original.source.id}`
                    }
                    onClick={actions?.onRowClick}
                  />
                )}
              />
            </table>
          </ReorderLayer>
        </ScrollableArea>
      </div>
    </TrackTableProvider>
  );
}

export const TrackTable = Object.assign(TrackTableBase, {
  Skeleton: TrackTableSkeleton,
});
