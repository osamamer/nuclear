import { FC, ReactNode } from 'react';

import { cn } from '@nuclearplayer/ui';

type SlideFrameProps = {
  title: string;
  artworkUrl?: string | null;
  tone?: 'card' | 'primary';
  children: ReactNode;
};

export const SlideFrame: FC<SlideFrameProps> = ({
  title,
  artworkUrl,
  tone = 'card',
  children,
}) => (
  <div
    className={cn(
      'border-border shadow-shadow relative isolate flex min-h-[28rem] flex-col gap-6 overflow-hidden rounded-2xl border-(length:--border-width) p-8',
      tone === 'primary'
        ? 'bg-primary text-primary-foreground'
        : 'bg-card text-foreground',
    )}
  >
    {tone === 'card' && (
      <div
        aria-hidden="true"
        className="from-primary/35 to-card pointer-events-none absolute inset-0 -z-10 bg-linear-to-br"
      >
        {artworkUrl && (
          <img
            src={artworkUrl}
            alt=""
            className="size-full scale-125 object-cover opacity-35 blur-3xl"
          />
        )}
      </div>
    )}
    <h2 className="text-lg font-semibold">{title}</h2>
    {children}
  </div>
);
