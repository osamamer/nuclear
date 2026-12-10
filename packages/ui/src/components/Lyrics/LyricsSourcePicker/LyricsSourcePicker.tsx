import { ComponentProps, FC } from 'react';

import { cn } from '../../../utils';
import { Select } from '../../Select';
import { LyricsTypeBadge } from '../LyricsTypeBadge';
import type { LyricsSource, LyricsTypeLabels } from './types';

type LyricsSourcePickerProps = Omit<ComponentProps<'div'>, 'children'> & {
  sources: LyricsSource[];
  value: string;
  onValueChange: (sourceId: string) => void;
  typeLabels: LyricsTypeLabels;
};

export const LyricsSourcePicker: FC<LyricsSourcePickerProps> = ({
  sources,
  value,
  onValueChange,
  typeLabels,
  className,
  ...props
}) => {
  const options = sources.map((source) => ({
    id: source.id,
    label: source.name,
    icon: (
      <LyricsTypeBadge
        type={source.type}
        variant="icon"
        label={typeLabels[source.type]}
      />
    ),
  }));

  return (
    <div className={cn('w-auto max-w-48', className)} {...props}>
      <Select.Root
        options={options}
        value={value}
        onValueChange={onValueChange}
        variant="muted"
        size="sm"
        className="gap-2 px-2 text-xs font-bold"
      >
        <Select.Button />
        <Select.Options
          portal={false}
          variant="primary"
          className="min-w-40 p-1 shadow-lg"
        >
          {options.map((option) => (
            <Select.Option
              key={option.id}
              id={option.id}
              label={option.label}
              icon={option.icon}
              as="li"
              classes={{
                root: 'rounded-sm px-2 py-1.5 text-xs font-medium transition-colors hover:bg-foreground/10 in-data-focus:bg-foreground/10 outline-none',
                selectedCheckmark: 'ml-3 text-primary text-xs font-bold',
              }}
            />
          ))}
        </Select.Options>
      </Select.Root>
    </div>
  );
};
