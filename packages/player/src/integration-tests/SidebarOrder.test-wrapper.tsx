import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useLayoutStore } from '../stores/layoutStore';
import { NavigationWrapper } from './Navigation.test-wrapper';

const user = userEvent.setup();

const rowWidth = 200;
const rowHeight = 40;

const stackRows = (element: HTMLElement, position: number) => {
  const top = position * rowHeight;
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: top,
    left: 0,
    top,
    right: rowWidth,
    bottom: top + rowHeight,
    width: rowWidth,
    height: rowHeight,
    toJSON: () => ({}),
  });
};

export const SidebarOrderWrapper = {
  async mount() {
    return NavigationWrapper.mount('/dashboard');
  },

  async restart() {
    cleanup();
    await useLayoutStore.persist.rehydrate();
    return SidebarOrderWrapper.mount();
  },

  resetState() {
    useLayoutStore.setState(useLayoutStore.getInitialState(), true);
  },

  hideItem(id: string) {
    useLayoutStore.getState().setSidebarItemVisible(id, false);
  },

  get rows() {
    return screen.getAllByTestId('sidebar-sortable-item');
  },

  get labels() {
    return SidebarOrderWrapper.rows.map(
      (row) =>
        within(row).getAllByTestId('sidebar-navigation-item')[0].textContent,
    );
  },

  row(label: string) {
    const index = SidebarOrderWrapper.labels.indexOf(label);
    return within(SidebarOrderWrapper.rows[index]).getAllByTestId(
      'sidebar-navigation-item',
    )[0];
  },

  async drag(label: string, targetLabel: string) {
    SidebarOrderWrapper.rows.forEach(stackRows);
    const from = SidebarOrderWrapper.labels.indexOf(label);
    const to = SidebarOrderWrapper.labels.indexOf(targetLabel);
    const startY = from * rowHeight + rowHeight / 2;
    const endY = to * rowHeight + rowHeight / 2;

    await user.pointer([
      {
        keys: '[MouseLeft>]',
        target: SidebarOrderWrapper.row(label),
        coords: { clientX: 5, clientY: startY },
      },
      { coords: { clientX: 5, clientY: startY + 10 } },
      { coords: { clientX: 5, clientY: endY } },
      { keys: '[/MouseLeft]' },
    ]);
    await new Promise((resolve) => setTimeout(resolve, 50));
  },
};
