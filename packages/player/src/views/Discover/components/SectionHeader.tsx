import { FC, ReactNode } from 'react';

type SectionHeaderProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
};

export const SectionHeader: FC<SectionHeaderProps> = ({
  title,
  subtitle,
  actions,
}) => (
  <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
    <div className="min-w-0">
      <h2 className="text-foreground text-lg leading-tight font-bold">
        {title}
      </h2>
      {subtitle && (
        <p className="text-foreground/55 mt-0.5 text-xs">{subtitle}</p>
      )}
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-1">{actions}</div>
    )}
  </div>
);
