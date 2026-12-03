import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Checkbox } from '.';

describe('Checkbox', () => {
  it('(Snapshot) renders unchecked, checked and disabled', () => {
    const { asFragment } = render(
      <>
        <Checkbox checked={false} onChange={() => {}}>
          Unchecked
        </Checkbox>
        <Checkbox checked onChange={() => {}}>
          Checked
        </Checkbox>
        <Checkbox checked disabled onChange={() => {}}>
          Disabled
        </Checkbox>
      </>,
    );
    expect(asFragment()).toMatchSnapshot();
  });

  it('reports the opposite state when clicked', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <Checkbox checked={false} onChange={onChange}>
        Road Trip
      </Checkbox>,
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Road Trip' }));
    expect(onChange).toHaveBeenLastCalledWith(true);

    rerender(
      <Checkbox checked onChange={onChange}>
        Road Trip
      </Checkbox>,
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Road Trip' }));
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it('can be toggled with the keyboard', async () => {
    const onChange = vi.fn();
    render(
      <Checkbox checked={false} onChange={onChange}>
        Road Trip
      </Checkbox>,
    );
    await userEvent.tab();
    await userEvent.keyboard(' ');
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
