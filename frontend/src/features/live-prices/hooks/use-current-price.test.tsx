import { act, render, screen } from '@testing-library/react';
import { Profiler } from 'react';
import type { Asset } from 'shared';
import { afterEach, expect, test, vi } from 'vitest';

import { livePrices } from '../live-prices';
import type { LatestTick } from '../types';
import { useCurrentPrice } from './use-current-price';

// The hook reads the app's instance, which never connects in tests: a test
// sets its store directly.
afterEach(() => {
  livePrices.store.setState(livePrices.store.getInitialState(), true);
  vi.restoreAllMocks();
});

const apple: Asset = {
  symbol: 'AAPL',
  name: 'Apple Inc.',
  currency: 'USD',
  price: 190,
  asOf: 2_000,
};

const microsoft: Asset = {
  symbol: 'MSFT',
  name: 'Microsoft Corporation',
  currency: 'USD',
  price: 400,
  asOf: 2_000,
};

function CurrentPrice({ asset }: { asset: Asset }) {
  const { price, time, previousPrice } = useCurrentPrice(asset);
  return (
    <p>{`${asset.symbol} ${String(price)} at ${String(time)} after ${String(previousPrice)}`}</p>
  );
}

function setPrices(prices: [string, LatestTick][]) {
  act(() => {
    livePrices.store.setState({ prices: new Map(prices) });
  });
}

test('useCurrentPrice returns the later of the HTTP price and the tick with the previous price, and holds its ticker while mounted', () => {
  const release = vi.fn<() => void>();
  const hold = vi.spyOn(livePrices, 'hold').mockReturnValue(release);

  const { rerender, unmount } = render(<CurrentPrice asset={apple} />);
  expect(hold).toHaveBeenCalledOnce();
  expect(hold).toHaveBeenCalledWith('AAPL');
  expect(release).not.toHaveBeenCalled();
  screen.getByText('AAPL 190 at 2000 after undefined');

  // Ticks no later than the HTTP price; an earlier one is a previous price.
  setPrices([['AAPL', { price: 189, time: 2_000 }]]);
  screen.getByText('AAPL 190 at 2000 after undefined');
  setPrices([['AAPL', { price: 188, time: 1_500 }]]);
  screen.getByText('AAPL 190 at 2000 after 188');

  // The first tick: its previous price is the HTTP price.
  setPrices([['AAPL', { price: 191, time: 2_500 }]]);
  screen.getByText('AAPL 191 at 2500 after 190');

  // A later tick, with the previous price the store keeps with it.
  setPrices([
    [
      'AAPL',
      { price: 193, time: 2_700, previous: { price: 191, time: 2_500 } },
    ],
  ]);
  screen.getByText('AAPL 193 at 2700 after 191');

  // A later answer over HTTP, such as a refetch: the tick is its previous.
  rerender(<CurrentPrice asset={{ ...apple, price: 192, asOf: 3_000 }} />);
  screen.getByText('AAPL 192 at 3000 after 193');

  unmount();
  expect(hold).toHaveBeenCalledOnce();
  expect(release).toHaveBeenCalledOnce();
});

test('a component re-renders only when the price of its own ticker changes', () => {
  const renders: string[] = [];
  const onRender = (id: string) => {
    renders.push(id);
  };
  render(
    <>
      <Profiler id="AAPL" onRender={onRender}>
        <CurrentPrice asset={apple} />
      </Profiler>
      <Profiler id="MSFT" onRender={onRender}>
        <CurrentPrice asset={microsoft} />
      </Profiler>
    </>,
  );
  expect(renders).toStrictEqual(['AAPL', 'MSFT']);

  // As a frame's update leaves the store: a new object for a ticker whose
  // price changed, the same object for one whose price did not.
  const microsoftPrice = { price: 401, time: 2_100 };
  setPrices([
    ['AAPL', { price: 191, time: 2_100 }],
    ['MSFT', microsoftPrice],
  ]);
  setPrices([
    ['AAPL', { price: 192, time: 2_200 }],
    ['MSFT', microsoftPrice],
  ]);
  act(() => {
    livePrices.store.setState({ status: 'disconnected' });
  });

  expect(renders).toStrictEqual(['AAPL', 'MSFT', 'AAPL', 'MSFT', 'AAPL']);
  screen.getByText('AAPL 192 at 2200 after 190');
  screen.getByText('MSFT 401 at 2100 after 400');
});
