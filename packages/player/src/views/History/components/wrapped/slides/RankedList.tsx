import { FC, ReactNode } from 'react';

export type RankedItem = {
  id: string;
  name: ReactNode;
  value?: string;
  onClick?: () => void;
};

type RankedListProps = {
  items: RankedItem[];
  firstRank?: number;
};

export const RankedList: FC<RankedListProps> = ({ items, firstRank = 1 }) => (
  <ol className="flex flex-col">
    {items.map((item, index) => (
      <li
        key={item.id}
        className={
          item.onClick
            ? 'hover:bg-foreground/10 -mx-2 flex cursor-pointer gap-3 rounded-md px-2 py-1.5'
            : '-mx-2 flex gap-3 px-2 py-1.5'
        }
        onClick={item.onClick}
      >
        <span className="w-4 shrink-0 text-right font-bold tabular-nums opacity-60">
          {index + firstRank}
        </span>
        <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
        {item.value && (
          <span className="shrink-0 tabular-nums opacity-70">{item.value}</span>
        )}
      </li>
    ))}
  </ol>
);
