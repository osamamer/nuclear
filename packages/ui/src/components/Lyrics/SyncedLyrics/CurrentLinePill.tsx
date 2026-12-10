import { ArrowDown, ArrowUp } from 'lucide-react';
import { FC } from 'react';

import { Button } from '../../Button';
import { ActiveLineDirection } from './useActiveLineDirection';

type CurrentLinePillProps = {
  direction: ActiveLineDirection;
  label: string;
  onClick: () => void;
};

export const CurrentLinePill: FC<CurrentLinePillProps> = ({
  direction,
  label,
  onClick,
}) => (
  <div className="pointer-events-none sticky bottom-6 z-10 flex shrink-0 justify-center font-sans tracking-normal font-stretch-normal">
    <Button
      variant="text"
      size="xs"
      onClick={onClick}
      data-direction={direction}
      className="surface-popover border-border hover:bg-primary hover:text-primary-foreground pointer-events-auto h-8 gap-1.5 rounded-full border-(length:--border-width) px-3.5 text-xs font-bold shadow-lg backdrop-blur-xl transition-colors"
    >
      {direction === 'up' && <ArrowUp className="size-3.5" />}
      {direction === 'down' && <ArrowDown className="size-3.5" />}
      {label}
    </Button>
  </div>
);
