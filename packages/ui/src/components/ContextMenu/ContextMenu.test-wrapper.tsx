import { render, RenderResult, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RefreshCw } from 'lucide-react';
import { FC, useState } from 'react';

import { ContextMenu, ContextMenuPosition } from './ContextMenu';

type Item = {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
};

const Harness: FC<{ items: Item[] }> = ({ items }) => {
  const [position, setPosition] = useState<ContextMenuPosition | null>(null);
  return (
    <>
      <div
        data-testid="context-menu-area"
        onContextMenu={(event) => {
          event.preventDefault();
          setPosition({ x: event.clientX, y: event.clientY });
        }}
      >
        Right-click here
      </div>
      <ContextMenu position={position} onClose={() => setPosition(null)}>
        {items.map((item) => (
          <ContextMenu.Item
            key={item.label}
            icon={<RefreshCw size={16} />}
            onSelect={item.onSelect}
            disabled={item.disabled}
          >
            {item.label}
          </ContextMenu.Item>
        ))}
      </ContextMenu>
    </>
  );
};

export const ContextMenuWrapper = {
  mount(items: Item[]): RenderResult {
    return render(<Harness items={items} />);
  },

  async open() {
    await userEvent.pointer({
      keys: '[MouseRight]',
      target: screen.getByTestId('context-menu-area'),
    });
    await screen.findByTestId('context-menu');
  },

  get menu() {
    return screen.queryByTestId('context-menu');
  },

  item(label: string) {
    return screen.getByRole('menuitem', { name: label });
  },

  async select(label: string) {
    await userEvent.click(this.item(label));
  },
};
