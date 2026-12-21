import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Period, PriceHistoryResponse } from 'shared';
import { afterEach, expect, test, vi } from 'vitest';

import { subscribeToTicks } from '@/entities/live-price';
import { answer, pendingRequest, stubFetch } from '@/test/fetch';
import {
  day as history,
  historyAddress,
  settled,
  socket,
  tick,
} from '@/test/price-history';

import { useLiveHistory } from './use-live-history';

vi.mock('socket.io-client', async () => {
  const { socket } = await import('@/test/price-history');
  return { io: () => socket };
});

// The app's live prices outlive a test, and a tick may reach their store
// after its test ends: each test has a ticker of its own.
afterEach(() => {
  cleanup();
  socket.drop();
  vi.unstubAllGlobals();
});

// The hook for the ticker, from 1D, with a query client of the test's own
// that does not retry.
function renderHistory(symbol: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return renderHook(
    (props: { period: Period }) => useLiveHistory(symbol, props.period),
    {
      initialProps: { period: '1D' },
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    },
  );
}

test('the history is requested only after a tick of the ticker since the subscribe, a repeated one included; while its ticks flow, at once', async () => {
  socket.open();
  const fetchMock = stubFetch(answer(history));
  // AAPL's latest tick is known from before: something held AAPL, then let
  // it go.
  const earlier = subscribeToTicks('AAPL', vi.fn());
  await settled();
  tick('AAPL', 103.5, 150_000);
  earlier.unsubscribe();
  await settled();

  const { result, rerender } = renderHistory('AAPL');
  await settled();
  expect(socket.sent.at(-1)).toStrictEqual({
    event: 'subscribe',
    symbols: ['AAPL'],
  });
  expect(fetchMock).not.toHaveBeenCalled();

  // The server answers the subscribe with AAPL's latest tick, the one the
  // client knows.
  tick('AAPL', 103.5, 150_000);
  await waitFor(() => {
    expect(result.current.data).toStrictEqual(history);
  });
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(fetchMock).toHaveBeenCalledWith(
    historyAddress('AAPL', '1D'),
    expect.anything(),
  );

  // Another period while AAPL's ticks flow: no tick needed.
  rerender({ period: '1W' });
  await waitFor(() => {
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  expect(fetchMock).toHaveBeenLastCalledWith(
    historyAddress('AAPL', '1W'),
    expect.anything(),
  );
});

test('ticks that arrive while the history loads are in it when it shows, if newer than its asOf, the end of an interval among them', async () => {
  socket.open();
  const { request, respond } = pendingRequest();
  const fetchMock = stubFetch(request);
  const { result } = renderHistory('MSFT');
  await settled();
  tick('MSFT', 103, 140_000);
  await waitFor(() => {
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  // While the request runs: a tick the history holds already, the last tick
  // of its open interval, and a tick of the next one.
  tick('MSFT', 103.5, 150_000);
  tick('MSFT', 104, 170_000);
  tick('MSFT', 99, 185_000);
  respond(Response.json(history));

  await waitFor(() => {
    expect(result.current.data).toStrictEqual({
      interval: 60_000,
      asOf: 185_000,
      candles: [
        history.candles[1],
        { time: 120_000, open: 102, high: 104, low: 101, close: 104 },
        { time: 180_000, open: 99, high: 99, low: 99, close: 99 },
      ],
    });
  });
});

test('after a lost connection no tick goes into the history, and once the ticks flow again the shown period is fetched again', async () => {
  socket.open();
  const fetchMock = stubFetch(answer(history));
  const { result } = renderHistory('GOOG');
  await settled();
  tick('GOOG', 103.5, 150_000);
  await waitFor(() => {
    expect(result.current.data).toStrictEqual(history);
  });
  // A live tick goes into the history.
  tick('GOOG', 104, 160_000);
  await waitFor(() => {
    expect(result.current.data?.asOf).toBe(160_000);
  });
  const live = result.current.data;

  const { request, respond } = pendingRequest();
  fetchMock.mockImplementation(request);
  socket.drop();
  socket.open();
  await settled();
  expect(fetchMock).toHaveBeenCalledOnce();

  // The new connection's first tick: the ticks flow again. Neither it nor
  // the next goes into the old history.
  tick('GOOG', 105, 170_000);
  await waitFor(() => {
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  tick('GOOG', 106, 175_000);
  await settled();
  expect(result.current.data).toBe(live);

  const fresh: PriceHistoryResponse = {
    interval: 60_000,
    asOf: 172_000,
    candles: [
      history.candles[0],
      history.candles[1],
      { time: 120_000, open: 102, high: 105, low: 101, close: 105 },
    ],
  };
  respond(Response.json(fresh));
  // The fresh history, with the tick that came while it loaded.
  await waitFor(() => {
    expect(result.current.data).toStrictEqual({
      interval: 60_000,
      asOf: 175_000,
      candles: [
        history.candles[0],
        history.candles[1],
        { time: 120_000, open: 102, high: 106, low: 101, close: 106 },
      ],
    });
  });
});

test('a connection lost while the first history loads drops that load: once the ticks flow again the history is requested again, and the first answer, late, is ignored', async () => {
  socket.open();
  const first = pendingRequest();
  const second = pendingRequest();
  const fetchMock = stubFetch(first.request);
  const { result } = renderHistory('AMZN');
  await settled();
  tick('AMZN', 103.5, 150_000);
  await waitFor(() => {
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  // The first request is out when the connection drops.
  fetchMock.mockImplementation(second.request);
  socket.drop();
  socket.open();
  await settled();
  expect(fetchMock).toHaveBeenCalledOnce();

  // The new connection's first tick, then one more while the second
  // request runs.
  tick('AMZN', 105, 170_000);
  await waitFor(() => {
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  tick('AMZN', 106, 175_000);

  // The first answer comes late: it would show a history without the
  // closes of the gap.
  first.respond(Response.json(history));
  await settled();
  expect(result.current.data).toBeUndefined();

  const fresh: PriceHistoryResponse = {
    interval: 60_000,
    asOf: 172_000,
    candles: [
      history.candles[0],
      history.candles[1],
      { time: 120_000, open: 102, high: 105, low: 101, close: 105 },
    ],
  };
  second.respond(Response.json(fresh));
  await waitFor(() => {
    expect(result.current.data).toStrictEqual({
      interval: 60_000,
      asOf: 175_000,
      candles: [
        history.candles[0],
        history.candles[1],
        { time: 120_000, open: 102, high: 106, low: 101, close: 106 },
      ],
    });
  });
});

test('a stalled request cannot keep buffering ticks or publish an incomplete history', async () => {
  socket.open();
  const { request, respond } = pendingRequest();
  const requests = stubFetch(request);
  const { result } = renderHistory('AMD');
  await settled();
  tick('AMD', 103.5, 150_000);
  await waitFor(() => {
    expect(requests).toHaveBeenCalledOnce();
  });
  const signal = requests.mock.calls[0][1]?.signal;
  expect(signal?.aborted).toBe(false);
  for (let i = 1; i <= 1_100; i++) {
    tick('AMD', 104, 150_000 + i * 100);
  }
  expect(signal?.aborted).toBe(true);
  respond(Response.json(history));
  await waitFor(() => {
    expect(result.current.isError).toBe(true);
    expect(result.current.data).toBeUndefined();
  });
});
