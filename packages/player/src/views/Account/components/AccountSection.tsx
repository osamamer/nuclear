import { FC, ReactNode } from 'react';

type AccountSectionProps = {
  title: string;
  description?: string;
  children?: ReactNode;
};

export const AccountSection: FC<AccountSectionProps> = ({
  title,
  description,
  children,
}) => (
  <section className="border-foreground/10 flex flex-col gap-3 border-t pt-5">
    <div>
      <h2 className="text-foreground text-lg leading-tight font-bold">
        {title}
      </h2>
      {description && (
        <p className="text-foreground/60 mt-1 text-sm">{description}</p>
      )}
    </div>
    {children}
  </section>
);
