import { DialogPanel, Dialog as HeadlessDialog } from '@headlessui/react';
import { Minus, Plus, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FC,
  PointerEvent as ReactPointerEvent,
  WheelEvent as ReactWheelEvent,
  useRef,
  useState,
} from 'react';

import { cn } from '../../utils';

export type ImageViewerLabels = {
  close: string;
  zoomIn: string;
  zoomOut: string;
  resetZoom: string;
};

type ImageViewerProps = {
  isOpen: boolean;
  onClose: () => void;
  src: string;
  alt: string;
  labels: ImageViewerLabels;
};

type View = { scale: number; x: number; y: number };

const MIN_SCALE = 1;
const MAX_SCALE = 6;
const STEP = 1.5;
const DOUBLE_CLICK_SCALE = 2.5;
const FIT: View = { scale: 1, x: 0, y: 0 };

const clampScale = (scale: number) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

const zoomAround = (
  view: View,
  nextScale: number,
  pointX: number,
  pointY: number,
): View => {
  const scale = clampScale(nextScale);
  if (scale === MIN_SCALE) {
    return FIT;
  }
  const ratio = scale / view.scale;
  return {
    scale,
    x: pointX - (pointX - view.x) * ratio,
    y: pointY - (pointY - view.y) * ratio,
  };
};

const ToolbarButton: FC<{
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}> = ({ label, onClick, disabled, children }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
    className="flex size-9 cursor-pointer items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent"
  >
    {children}
  </button>
);

export const ImageViewer: FC<ImageViewerProps> = ({
  isOpen,
  onClose,
  src,
  alt,
  labels,
}) => {
  const [view, setView] = useState<View>(FIT);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const close = () => {
    setView(FIT);
    onClose();
  };

  const pointFromEvent = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) {
      return { x: 0, y: 0 };
    }
    return {
      x: clientX - (rect.left + rect.width / 2),
      y: clientY - (rect.top + rect.height / 2),
    };
  };

  const zoomBy = (factor: number) => {
    setView((current) => zoomAround(current, current.scale * factor, 0, 0));
  };

  const onWheel = (event: ReactWheelEvent) => {
    const point = pointFromEvent(event.clientX, event.clientY);
    const factor = Math.exp(-event.deltaY * 0.0025);
    setView((current) =>
      zoomAround(current, current.scale * factor, point.x, point.y),
    );
  };

  const onPointerDown = (event: ReactPointerEvent) => {
    dragRef.current = { x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    const drag = dragRef.current;
    if (!drag || view.scale === MIN_SCALE) {
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) {
      drag.moved = true;
    }
    dragRef.current = { x: event.clientX, y: event.clientY, moved: drag.moved };
    setView((current) => ({
      ...current,
      x: current.x + dx,
      y: current.y + dy,
    }));
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const onDoubleClick = (event: React.MouseEvent) => {
    const point = pointFromEvent(event.clientX, event.clientY);
    setView((current) =>
      current.scale > MIN_SCALE
        ? FIT
        : zoomAround(current, DOUBLE_CLICK_SCALE, point.x, point.y),
    );
  };

  const isZoomed = view.scale > MIN_SCALE;

  return (
    <AnimatePresence>
      {isOpen && (
        <HeadlessDialog
          static
          open={isOpen}
          onClose={close}
          className="relative z-60"
        >
          <motion.div
            aria-hidden="true"
            className="fixed inset-0 bg-black/85 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          />
          <DialogPanel
            data-testid="image-viewer"
            className="fixed inset-0 flex flex-col"
          >
            <div className="relative z-10 flex items-center justify-end gap-1 p-3">
              <div className="flex items-center gap-1 rounded-full bg-black/50 px-1.5 py-1 ring-1 ring-white/15">
                <ToolbarButton
                  label={labels.zoomOut}
                  onClick={() => zoomBy(1 / STEP)}
                  disabled={!isZoomed}
                >
                  <Minus size={18} />
                </ToolbarButton>
                <span
                  data-testid="image-viewer-zoom"
                  className="w-12 text-center text-xs font-semibold text-white tabular-nums"
                >
                  {Math.round(view.scale * 100)}%
                </span>
                <ToolbarButton
                  label={labels.zoomIn}
                  onClick={() => zoomBy(STEP)}
                  disabled={view.scale >= MAX_SCALE}
                >
                  <Plus size={18} />
                </ToolbarButton>
                <ToolbarButton
                  label={labels.resetZoom}
                  onClick={() => setView(FIT)}
                  disabled={!isZoomed}
                >
                  <RotateCcw size={16} />
                </ToolbarButton>
              </div>
              <div className="rounded-full bg-black/50 p-1 ring-1 ring-white/15">
                <ToolbarButton label={labels.close} onClick={close}>
                  <X size={18} />
                </ToolbarButton>
              </div>
            </div>
            <div
              ref={stageRef}
              data-testid="image-viewer-stage"
              className={cn(
                'relative flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden px-6 pb-10 select-none',
                isZoomed
                  ? 'cursor-grab active:cursor-grabbing'
                  : 'cursor-zoom-in',
              )}
              onWheel={onWheel}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onDoubleClick={onDoubleClick}
              onClick={(event) => {
                if (event.target === event.currentTarget && !isZoomed) {
                  close();
                }
              }}
            >
              <div
                className="pointer-events-none flex size-full items-center justify-center will-change-transform"
                style={{
                  transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
                  transition: dragRef.current
                    ? 'none'
                    : 'transform 120ms ease-out',
                }}
              >
                <motion.img
                  src={src}
                  alt={alt}
                  draggable={false}
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  className="pointer-events-auto max-h-full max-w-full rounded-md object-contain shadow-2xl"
                />
              </div>
            </div>
          </DialogPanel>
        </HeadlessDialog>
      )}
    </AnimatePresence>
  );
};
