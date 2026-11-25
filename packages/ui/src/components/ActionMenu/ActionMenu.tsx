import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { FC, ReactNode } from 'react';

import { cn } from '../../utils';

type ActionMenuProps = {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'center' | 'end';
};

type ActionMenuItemProps = {
  icon?: ReactNode;
  children: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  'data-testid'?: string;
};

const ActionMenuItem: FC<ActionMenuItemProps> = ({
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

const ActionMenuImpl: FC<ActionMenuProps> = ({
  trigger,
  children,
  align = 'end',
}) => (
  <DropdownMenu.Root modal={false}>
    <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align={align}
        sideOffset={4}
        collisionPadding={8}
        data-testid="action-menu"
        className="surface-popover border-border data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 shadow-shadow z-50 w-56 origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden rounded-sm border-(length:--border-width) backdrop-blur-xl outline-none"
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
);

type ActionMenuComponent = FC<ActionMenuProps> & {
  Item: typeof ActionMenuItem;
};

export const ActionMenu = ActionMenuImpl as ActionMenuComponent;
ActionMenu.Item = ActionMenuItem;
