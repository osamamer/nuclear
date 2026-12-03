import { Music } from 'lucide-react';
import { FC, ReactNode } from 'react';

type HeroRowProps = {
  artworkUrl: string | null;
  name: ReactNode;
  detail?: ReactNode;
  stats: string;
};

export const HeroRow: FC<HeroRowProps> = ({
  artworkUrl,
  name,
  detail,
  stats,
}) => (
  <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
    <div className="border-border bg-muted shadow-shadow flex size-44 shrink-0 items-center justify-center overflow-hidden rounded-xl border-(length:--border-width)">
      {artworkUrl ? (
        <img src={artworkUrl} alt="" className="size-full object-cover" />
      ) : (
        <Music size={56} className="text-foreground/30" />
      )}
    </div>
    <div className="min-w-0">
      <div
        data-testid="wrapped-hero"
        dir="auto"
        className="font-heading line-clamp-3 text-4xl leading-tight font-extrabold tracking-tight break-words"
      >
        {name}
      </div>
      {detail && <div className="mt-1 text-lg">{detail}</div>}
      <div className="text-foreground/70 mt-2 tabular-nums">{stats}</div>
    </div>
  </div>
);
