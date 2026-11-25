import type { Meta, StoryObj } from '@storybook/react-vite';
import { MoreVertical, RefreshCw, Settings } from 'lucide-react';

import { ActionMenu, Button } from '@nuclearplayer/ui';

const meta: Meta<typeof ActionMenu> = {
  title: 'Components/ActionMenu',
  component: ActionMenu,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<Meta<typeof ActionMenu>>;

export const Default: Story = {
  render: () => (
    <ActionMenu
      trigger={
        <Button size="icon-sm" variant="text" aria-label="More options">
          <MoreVertical />
        </Button>
      }
    >
      <ActionMenu.Item icon={<RefreshCw size={16} />} onSelect={() => {}}>
        Check for updates
      </ActionMenu.Item>
      <ActionMenu.Item
        icon={<Settings size={16} />}
        onSelect={() => {}}
        disabled
      >
        Disabled item
      </ActionMenu.Item>
    </ActionMenu>
  ),
};
