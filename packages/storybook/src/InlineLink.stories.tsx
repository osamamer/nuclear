import { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { ArtistLinks, InlineLink } from '@nuclearplayer/ui';

const meta = {
  title: 'Components/InlineLink',
  component: InlineLink,
  tags: ['autodocs'],
} satisfies Meta<typeof InlineLink>;

export default meta;
type Story = StoryObj<typeof InlineLink>;

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-col gap-2">
      <InlineLink onClick={fn()}>Paranoid Android</InlineLink>
      <InlineLink>Without a destination</InlineLink>
      <ArtistLinks
        artists={[
          { name: 'Ariel Pink', roles: [] },
          { name: 'John Maus', roles: [] },
        ]}
        onArtistClick={fn()}
      />
    </div>
  ),
};
