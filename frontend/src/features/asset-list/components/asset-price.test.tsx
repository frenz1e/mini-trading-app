import { act, render, screen } from '@testing-library/react';
import { Profiler } from 'react';
import { afterEach, expect, test } from 'vitest';

import { livePrices } from '@/features/live-prices';
import { fakeAsset } from '@/test/fixtures';

import { AssetPrice } from './asset-price';

// The cell reads the app's instance, which never connects in tests: a test
// sets its store directly.
afterEach(() => {
  livePrices.store.setState(livePrices.store.getInitialState(), true);
});

const apple = fakeAsset('AAPL', { price: 190, asOf: 2_000 });

// Sets AAPL's entry in the store as a frame's update leaves it: the latest
// tick, and the latest earlier point with another price that the store
// keeps with it.
function tick(
  price: number,
  time: number,
  previous?: { price: number; time: number },
) {
  act(() => {
    livePrices.store.setState({
      prices: new Map([['AAPL', { price, time, previous }]]),
    });
  });
}

// The direction the price's colour tells, or none: the theme's `up` and
// `down`.
function colour(text: string) {
  const { classList } = screen.getByText(text);
  if (classList.contains('text-up')) {
    return 'up';
  }
  return classList.contains('text-down') ? 'down' : 'none';
}

test('the price has no colour until an earlier different price is known, then up after a higher price and down after a lower one; the same price keeps it', () => {
  render(<AssetPrice asset={apple} />);
  expect(colour('$190.00')).toBe('none');

  // The first tick, with the answer's price.
  tick(190, 2_100);
  expect(colour('$190.00')).toBe('none');

  tick(191, 2_200, { price: 190, time: 2_100 });
  expect(colour('$191.00')).toBe('up');

  // A tick with the same price, as the jitter sends.
  tick(191, 2_300, { price: 190, time: 2_100 });
  expect(colour('$191.00')).toBe('up');

  // Lower than the previous price, though higher than the answer's.
  tick(190.5, 2_400, { price: 191, time: 2_300 });
  expect(colour('$190.50')).toBe('down');

  tick(190.5, 2_500, { price: 191, time: 2_300 });
  expect(colour('$190.50')).toBe('down');
});

test("the first tick, such as the latest one the server sends on subscribe, is compared with the answer's price", () => {
  render(<AssetPrice asset={apple} />);
  tick(189, 2_100);
  expect(colour('$189.00')).toBe('down');
});

test("a cell mounted again shows the last change's colour at once, and a refetch of the list that brings the same price keeps it", () => {
  const { unmount } = render(<AssetPrice asset={apple} />);
  tick(191, 2_100);
  tick(189.5, 2_200, { price: 191, time: 2_100 });
  expect(colour('$189.50')).toBe('down');

  // As a row that scrolls out and back in, or the list after Back.
  unmount();
  const { rerender } = render(<AssetPrice asset={apple} />);
  expect(colour('$189.50')).toBe('down');

  // A refetch answers with the tick's price, at its time or later.
  rerender(<AssetPrice asset={{ ...apple, price: 189.5, asOf: 2_200 }} />);
  expect(colour('$189.50')).toBe('down');
  rerender(<AssetPrice asset={{ ...apple, price: 189.5, asOf: 2_300 }} />);
  expect(colour('$189.50')).toBe('down');
});

test('a new price is committed in its own colour: no frame shows it in the old one', () => {
  // The cell as each commit leaves it: a Profiler reports a commit after
  // React has changed the DOM, before the browser paints.
  const commits: string[] = [];
  function recordCommit() {
    const text = document.querySelector('span')?.textContent ?? '';
    commits.push(`${text} ${colour(text)}`);
  }
  render(
    <Profiler id="price" onRender={recordCommit}>
      <AssetPrice asset={apple} />
    </Profiler>,
  );

  tick(191, 2_100);
  tick(189.5, 2_200, { price: 191, time: 2_100 });
  expect(commits).toStrictEqual(['$190.00 none', '$191.00 up', '$189.50 down']);
});
