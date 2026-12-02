import { ActionMenuWrapper as Wrapper } from './ActionMenu.test-wrapper';

describe('ActionMenu', () => {
  it('(Snapshot) renders items when opened', async () => {
    Wrapper.mount([
      { label: 'Check for updates', onSelect: () => {} },
      { label: 'Disabled item', onSelect: () => {}, disabled: true },
    ]);
    await Wrapper.open();
    expect(document.body).toMatchSnapshot();
  });

  it('is closed until the trigger is clicked', () => {
    Wrapper.mount([{ label: 'Check for updates', onSelect: () => {} }]);
    expect(Wrapper.menu).not.toBeInTheDocument();
  });

  it('calls onSelect and closes when an item is chosen', async () => {
    const onSelect = vi.fn();
    Wrapper.mount([{ label: 'Check for updates', onSelect }]);
    await Wrapper.open();
    await Wrapper.select('Check for updates');
    expect(onSelect).toHaveBeenCalledOnce();
    expect(Wrapper.menu).not.toBeInTheDocument();
  });
});
