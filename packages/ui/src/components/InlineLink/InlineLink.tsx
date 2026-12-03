import { ComponentProps, FC } from 'react';

import { cn } from '../../utils';

type InlineLinkProps = Omit<ComponentProps<'span'>, 'onClick'> & {
  onClick?: () => void;
};

export const InlineLink: FC<InlineLinkProps> = ({
  onClick,
  className,
  ...props
}) => {
  if (!onClick) {
    return <span className={className} {...props} />;
  }

  return (
    <span
      role="link"
      tabIndex={0}
      className={cn('cursor-pointer hover:underline', className)}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.stopPropagation();
          onClick();
        }
      }}
      {...props}
    />
  );
};
