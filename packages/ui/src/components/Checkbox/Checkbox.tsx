import { Check } from 'lucide-react';
import { ComponentProps, FC } from 'react';

import { cn } from '../../utils';

type CheckboxProps = Omit<
  ComponentProps<'button'>,
  'onChange' | 'role' | 'aria-checked' | 'type'
> & {
  checked: boolean;
  onChange: (checked: boolean) => void;
};

export const Checkbox: FC<CheckboxProps> = ({
  checked,
  onChange,
  className,
  children,
  ...props
}) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={cn(
      'group focus-visible:ring-ring inline-flex cursor-pointer items-center gap-3 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
  >
    {children}
    <span
      className={cn(
        'border-border flex size-5 shrink-0 items-center justify-center rounded-sm border-(length:--border-width) transition-colors',
        checked
          ? 'bg-primary text-primary-foreground'
          : 'surface-input group-hover:border-primary/40',
      )}
    >
      {checked && <Check size={14} strokeWidth={3} />}
    </span>
  </button>
);
