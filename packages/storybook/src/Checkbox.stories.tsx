import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Checkbox } from '@nuclearplayer/ui';

const meta = {
  title: 'Components/Checkbox',
  component: Checkbox,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
  args: { checked: false, onChange: () => {}, children: 'Road Trip' },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unchecked: Story = {};

export const Checked: Story = { args: { checked: true } };

export const Disabled: Story = { args: { checked: true, disabled: true } };

export const Controlled: Story = {
  render: () => {
    const [checked, setChecked] = useState(false);

    return (
      <Checkbox checked={checked} onChange={setChecked}>
        Road Trip
      </Checkbox>
    );
  },
};
