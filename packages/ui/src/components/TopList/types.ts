import { ComponentProps, ReactNode } from 'react';

export type TopListEntry = {
  id: string;
  label: string;
  sublabel?: ReactNode;
  imageUrl?: string | null;
  value: number;
  onClick?: () => void;
  onLabelClick?: () => void;
};

export type TopListProps = ComponentProps<'div'> & {
  title: string;
  entries: TopListEntry[];
  formatValue: (value: number) => string;
};
