import { PlayIcon } from 'lucide-react';
import { FC } from 'react';

type CardPlayButtonProps = {
  onClick: () => void;
  label?: string;
};

export const CardPlayButton: FC<CardPlayButtonProps> = ({ onClick, label }) => (
  <button
    type="button"
    data-testid="card-play-button"
    aria-label={label}
    className="bg-primary text-primary-foreground focus-visible:ring-foreground flex size-11 cursor-pointer items-center justify-center rounded-full shadow-[0_8px_20px_-6px_rgb(0_0_0/0.6)] transition-transform duration-150 outline-none hover:scale-106 focus-visible:ring-2 active:scale-95"
    onClick={(event) => {
      event.stopPropagation();
      onClick();
    }}
  >
    <PlayIcon size={18} fill="currentColor" className="translate-x-px" />
  </button>
);
