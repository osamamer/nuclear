import { EllipsisVerticalIcon } from 'lucide-react';
import { FC, ReactNode, Ref } from 'react';

import { Button } from '../Button';
import { Popover } from '../Popover';

type CardMenuProps = {
  children: ReactNode;
  label?: string;
  triggerRef?: Ref<HTMLButtonElement>;
};

export const CardMenu: FC<CardMenuProps> = ({
  children,
  label,
  triggerRef,
}) => (
  <Popover
    className="relative"
    panelClassName="surface-background px-0 py-0"
    anchor="bottom end"
    trigger={
      <Button
        ref={triggerRef}
        data-testid="card-menu-button"
        variant="text"
        size="icon-sm"
        aria-label={label}
        className="size-8 rounded-full border-0 bg-black/45 text-white shadow-none backdrop-blur-md hover:bg-black/65"
      >
        <EllipsisVerticalIcon size={16} />
      </Button>
    }
  >
    <Popover.Menu>{children}</Popover.Menu>
  </Popover>
);
