import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ArtistLinks, InlineLink } from '.';

const artists = [
  { name: 'Ariel Pink', roles: [] },
  { name: 'John Maus', roles: [] },
];

describe('InlineLink', () => {
  it('(Snapshot) renders with and without a destination', () => {
    const { container } = render(
      <>
        <InlineLink onClick={() => {}}>Believer</InlineLink>
        <InlineLink>Believer</InlineLink>
      </>,
    );
    expect(container).toMatchSnapshot();
  });

  it('opens on click and Enter without activating the card around it', async () => {
    const onOpen = vi.fn();
    const onCardClick = vi.fn();
    render(
      <div onClick={onCardClick} onDoubleClick={onCardClick}>
        <InlineLink onClick={onOpen}>Believer</InlineLink>
      </div>,
    );

    await userEvent.dblClick(screen.getByRole('link', { name: 'Believer' }));
    await userEvent.keyboard('{Enter}');

    expect(onOpen).toHaveBeenCalledTimes(3);
    expect(onCardClick).not.toHaveBeenCalled();
  });
});

describe('ArtistLinks', () => {
  it('(Snapshot) renders every artist as a link', () => {
    const { container } = render(
      <ArtistLinks artists={artists} onArtistClick={() => {}} />,
    );
    expect(container).toMatchSnapshot();
  });

  it('reports which artist was clicked', async () => {
    const onArtistClick = vi.fn();
    render(<ArtistLinks artists={artists} onArtistClick={onArtistClick} />);

    await userEvent.click(screen.getByRole('link', { name: 'John Maus' }));

    expect(onArtistClick).toHaveBeenCalledExactlyOnceWith(artists[1]);
  });
});
