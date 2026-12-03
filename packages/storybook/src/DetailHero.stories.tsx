import { Meta, StoryObj } from '@storybook/react-vite';
import { Disc3, Play } from 'lucide-react';

import { Button, DetailHero } from '@nuclearplayer/ui';

const meta = {
  title: 'Components/DetailHero',
  component: DetailHero,
  tags: ['autodocs'],
} satisfies Meta<typeof DetailHero>;

export default meta;

type Story = StoryObj<typeof DetailHero>;

export const Album: Story = {
  args: {
    title: 'Giant Steps',
    eyebrow: 'Album',
    meta: <span>John Coltrane · 1960 · 7 songs</span>,
    artworkUrl: 'https://picsum.photos/seed/giant-steps/600',
    actions: (
      <Button size="icon">
        <Play size={16} />
      </Button>
    ),
  },
};

export const Artist: Story = {
  args: {
    title: 'John Coltrane',
    eyebrow: 'Artist',
    shape: 'round',
    artworkUrl: 'https://picsum.photos/seed/coltrane/600',
  },
};

export const WithoutArtwork: Story = {
  args: {
    title: 'Untitled',
    placeholder: <Disc3 size={64} className="opacity-30" />,
  },
};

export const Loading: Story = {
  args: { title: '' },
  render: () => <DetailHero.Skeleton />,
};
