import type { Meta, StoryObj } from '@storybook/react-vite';
import { RefreshCw, Settings } from 'lucide-react';
import { useState } from 'react';

import { ContextMenu, ContextMenuPosition } from '@nuclearplayer/ui';

const meta: Meta<typeof ContextMenu> = {
  title: 'Components/ContextMenu',
  component: ContextMenu,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<Meta<typeof ContextMenu>>;

export const Default: Story = {
  render: () => {
    const [position, setPosition] = useState<ContextMenuPosition | null>(null);
    return (
      <>
        <div
          className="border-border flex h-48 w-96 items-center justify-center rounded-md border-2 border-dashed text-sm"
          onContextMenu={(event) => {
            event.preventDefault();
            setPosition({ x: event.clientX, y: event.clientY });
          }}
        >
          Right-click anywhere in this box
        </div>
        <ContextMenu position={position} onClose={() => setPosition(null)}>
          <ContextMenu.Item icon={<RefreshCw size={16} />} onSelect={() => {}}>
            Check for updates
          </ContextMenu.Item>
          <ContextMenu.Item
            icon={<Settings size={16} />}
            onSelect={() => {}}
            disabled
          >
            Disabled item
          </ContextMenu.Item>
        </ContextMenu>
      </>
    );
  },
};
