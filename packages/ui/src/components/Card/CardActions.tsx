import { AnimatePresence } from 'motion/react';
import { FC, ReactNode, Ref } from 'react';

import { cn } from '../../utils';
import { CardLoadingBar } from './CardLoadingBar';
import { CardMenu } from './CardMenu';
import { CardPlayButton } from './CardPlayButton';

export type CardLabels = {
  play?: string;
  menu?: string;
};

type CardActionsProps = {
  onPlay?: () => void;
  menuItems?: ReactNode;
  labels?: CardLabels;
  isLoading?: boolean;
  menuButtonRef?: Ref<HTMLButtonElement>;
  revealOnHover?: boolean;
};

export const CardActions: FC<CardActionsProps> = ({
  onPlay,
  menuItems,
  labels,
  isLoading = false,
  menuButtonRef,
  revealOnHover = false,
}) => (
  <div className="pointer-events-none absolute inset-x-0 top-0 p-2">
    <div className="relative aspect-square transition-[translate] duration-300 ease-out group-hover:-translate-y-1 motion-reduce:group-hover:translate-y-0">
      {menuItems && !isLoading && (
        <div
          className={cn(
            'pointer-events-auto absolute top-2 right-2 transition-opacity duration-200',
            {
              'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 has-[[aria-expanded=true]]:opacity-100':
                revealOnHover,
            },
          )}
        >
          <CardMenu label={labels?.menu} triggerRef={menuButtonRef}>
            {menuItems}
          </CardMenu>
        </div>
      )}
      {onPlay && !isLoading && (
        <div className="pointer-events-auto absolute right-2.5 bottom-2.5 translate-y-2 opacity-0 transition-[opacity,translate] duration-250 ease-out group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100">
          <CardPlayButton onClick={onPlay} label={labels?.play} />
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 h-1.5 overflow-hidden rounded-b-lg">
        <AnimatePresence initial={false}>
          {isLoading && <CardLoadingBar key="loading" />}
        </AnimatePresence>
      </div>
    </div>
  </div>
);
