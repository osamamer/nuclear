import { SidebarOrderWrapper } from './SidebarOrder.test-wrapper';

describe('Sidebar order', () => {
  beforeEach(() => {
    SidebarOrderWrapper.resetState();
  });

  it('starts with the default order', async () => {
    await SidebarOrderWrapper.mount();

    expect(SidebarOrderWrapper.labels).toEqual([
      'Dashboard',
      'Discover',
      'Playlists',
      'Favorite albums',
      'Favorite tracks',
      'Favorite artists',
      'History',
      'Sources',
    ]);
  });

  it('moves a page down and remembers it after a restart', async () => {
    await SidebarOrderWrapper.mount();

    await SidebarOrderWrapper.drag('Dashboard', 'Playlists');

    const expected = ['Discover', 'Playlists', 'Dashboard', 'Favorite albums'];
    expect(SidebarOrderWrapper.labels.slice(0, 4)).toEqual(expected);

    await SidebarOrderWrapper.restart();

    expect(SidebarOrderWrapper.labels.slice(0, 4)).toEqual(expected);
  });

  it('moves a page up past hidden pages', async () => {
    SidebarOrderWrapper.hideItem('favorite-tracks');
    SidebarOrderWrapper.hideItem('favorite-artists');
    await SidebarOrderWrapper.mount();

    await SidebarOrderWrapper.drag('History', 'Discover');

    expect(SidebarOrderWrapper.labels).toEqual([
      'Dashboard',
      'History',
      'Discover',
      'Playlists',
      'Favorite albums',
      'Sources',
    ]);
  });
});
