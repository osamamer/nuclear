import { render, screen } from '@testing-library/react';

import { DetailHero } from './DetailHero';

describe('DetailHero', () => {
  it('(Snapshot) renders a square hero with every slot', () => {
    const { container } = render(
      <DetailHero
        title="Giant Steps"
        eyebrow="Album"
        meta={<span>1960</span>}
        actions={<button>Play</button>}
        artworkUrl="https://img/cover.jpg"
      />,
    );
    expect(container).toMatchSnapshot();
  });

  it('(Snapshot) renders a round hero', () => {
    const { container } = render(
      <DetailHero
        title="Doris Day"
        shape="round"
        artworkUrl="https://img/avatar.jpg"
        backdropUrl="https://img/backdrop.jpg"
      />,
    );
    expect(container).toMatchSnapshot();
  });

  it('(Snapshot) renders skeletons', () => {
    const { container } = render(
      <>
        <DetailHero.Skeleton />
        <DetailHero.Skeleton shape="round" />
      </>,
    );
    expect(container).toMatchSnapshot();
  });

  it('shows the placeholder when there is no artwork', () => {
    render(<DetailHero title="Untitled" placeholder={<span>No cover</span>} />);

    expect(screen.getByText('No cover')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('describes the artwork with the title by default', () => {
    render(<DetailHero title="Giant Steps" artworkUrl="https://img/a.jpg" />);

    expect(screen.getByRole('img', { name: 'Giant Steps' })).toBeVisible();
  });
});
