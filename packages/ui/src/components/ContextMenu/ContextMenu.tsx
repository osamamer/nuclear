import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { FC, ReactNode } from 'react';

import { cn } from '../../utils';

export type ContextMenuPosition = {
  x: number;
  y: number;
};

type ContextMenuProps = {
  position: ContextMenuPosition | null;
  onClose: () => void;
  children: ReactNode;
};

type ContextMenuItemProps = {
  icon?: ReactNode;
  children: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  'data-testid'?: string;
};

const ContextMenuItem: FC<ContextMenuItemProps> = ({
  icon,
  children,
  onSelect,
  disabled,
  'data-testid': testId,
}) => (
  <DropdownMenu.Item
    className={cn(
      'flex w-full cursor-pointer items-center gap-3 border-t border-transparent px-3 py-2 text-left text-sm outline-none not-last:border-b',
      'data-[highlighted]:bg-muted data-[highlighted]:border-border first:border-t-transparent',
      'data-[disabled]:cursor-default data-[disabled]:opacity-50',
    )}
    onSelect={onSelect}
    disabled={disabled}
    data-testid={testId}
  >
    {icon && <span className="shrink-0">{icon}</span>}
    <span>{children}</span>
  </DropdownMenu.Item>
);

const ContextMenuImpl: FC<ContextMenuProps> = ({
  position,
  onClose,
  children,
}) => (
  <DropdownMenu.Root
    open={position !== null}
    onOpenChange={(open) => {
      if (!open) {
        onClose();
      }
    }}
  >
    <DropdownMenu.Trigger asChild>
      <span
        aria-hidden
        className="pointer-events-none fixed size-0"
        style={{ left: position?.x ?? 0, top: position?.y ?? 0 }}
      />
    </DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align="start"
        side="bottom"
        collisionPadding={8}
        data-testid="context-menu"
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        className="surface-popover border-border data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 shadow-shadow z-50 w-56 origin-top-left overflow-hidden rounded-sm border-(length:--border-width) backdrop-blur-xl outline-none"
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
);

type ContextMenuComponent = FC<ContextMenuProps> & {
  Item: typeof ContextMenuItem;
};

export const ContextMenu = ContextMenuImpl as ContextMenuComponent;
ContextMenu.Item = ContextMenuItem;
