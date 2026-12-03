import { useVirtualizer } from '@tanstack/react-virtual';
import { RefObject, useLayoutEffect } from 'react';

type UseVirtualRowsOptions = {
  count: number;
  rowHeight: number;
  overscan: number;
  scrollParentRef: RefObject<HTMLDivElement | null>;
  scrollMargin?: number;
};

export const useVirtualRows = ({
  count,
  rowHeight,
  overscan,
  scrollParentRef,
  scrollMargin = 0,
}: UseVirtualRowsOptions) => {
  const virtualizer = useVirtualizer({
    count,
    estimateSize: () => rowHeight,
    getScrollElement: () => scrollParentRef.current,
    overscan,
    scrollMargin,
    useFlushSync: false,
  });

  useLayoutEffect(() => {
    virtualizer.measure();
  }, [virtualizer, rowHeight]);

  const virtualItems = virtualizer.getVirtualItems();
  const firstRowStart = virtualItems.at(0)?.start ?? scrollMargin;
  const lastRowEnd = virtualItems.at(-1)?.end ?? scrollMargin;

  return {
    virtualItems,
    paddingTop: firstRowStart - scrollMargin,
    paddingBottom: virtualizer.getTotalSize() + scrollMargin - lastRowEnd,
  };
};
