import { render, RenderResult, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MoreVertical, RefreshCw } from 'lucide-react';

import { ActionMenu } from './ActionMenu';

type Item = {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
};

export const ActionMenuWrapper = {
  mount(items: Item[]): RenderResult {
    return render(
      <ActionMenu
        trigger={
          <button type="button" aria-label="More options">
            <MoreVertical />
          </button>
        }
      >
        {items.map((item) => (
          <ActionMenu.Item
            key={item.label}
            icon={<RefreshCw size={16} />}
            onSelect={item.onSelect}
            disabled={item.disabled}
          >
            {item.label}
          </ActionMenu.Item>
        ))}
      </ActionMenu>,
    );
  },

  async open() {
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await screen.findByTestId('action-menu');
  },

  get menu() {
    return screen.queryByTestId('action-menu');
  },

  item(label: string) {
    return screen.getByRole('menuitem', { name: label });
  },

  async select(label: string) {
    await userEvent.click(this.item(label));
  },
};
