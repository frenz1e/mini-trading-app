import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { Period, PriceHistoryResponse } from 'shared';

import { subscribeToTicks, type PricePoint } from '@/entities/live-price';
import { fetchPriceHistory, foldTick } from '@/entities/price-history';

function historiesKey(symbol: string) {
  return ['price-history', symbol] as const;
}

// More than a minute at the simulator's fastest rate. A stalled request
// must retry with a fresh snapshot before its replay buffer drops a tick.
const MAX_BUFFERED_TICKS = 1_000;

// Start the request only once the server is sending ticks. Keep those that
// arrive during the request so even the last tick of a closed interval is
// reflected in the result.
async function fetchLiveHistory(
  symbol: string,
  period: Period,
  signal: AbortSignal,
) {
  const ticks: PricePoint[] = [];
  const request = new AbortController();
  const cancel = () => {
    request.abort();
  };
  const subscription = subscribeToTicks(symbol, (tick) => {
    if (ticks.length === MAX_BUFFERED_TICKS) {
      cancel();
      return;
    }
    ticks.push(tick);
  });
  signal.addEventListener('abort', cancel);
  try {
    await subscription.waitUntilReady(signal);
    const history = await fetchPriceHistory(symbol, period, request.signal);
    request.signal.throwIfAborted();
    return ticks.reduce(foldTick, history);
  } finally {
    signal.removeEventListener('abort', cancel);
    subscription.unsubscribe();
  }
}

export function useLiveHistory(symbol: string, period: Period) {
  const client = useQueryClient();

  // While the chart is shown, each tick of its ticker goes into every
  // current cached period. A disconnect, or the chart leaving, invalidates
  // them: they may miss ticks from then on. The period is not a dependency,
  // so a switch keeps the listener.
  useEffect(() => {
    const histories = { queryKey: historiesKey(symbol) };
    const subscription = subscribeToTicks(
      symbol,
      (tick) => {
        client.setQueriesData<PriceHistoryResponse>(
          {
            ...histories,
            predicate: ({ state }) =>
              state.data !== undefined && !state.isInvalidated,
          },
          (history) =>
            history === undefined ? undefined : foldTick(history, tick),
        );
      },
      () => {
        // A first load can otherwise survive the disconnect and miss a close.
        void client
          .cancelQueries(histories)
          .then(() => client.invalidateQueries(histories));
      },
    );
    return () => {
      subscription.unsubscribe();
      void client.invalidateQueries({ ...histories, refetchType: 'none' });
    };
  }, [client, symbol]);

  return useQuery({
    queryKey: [...historiesKey(symbol), period],
    queryFn: ({ signal }) => fetchLiveHistory(symbol, period, signal),
    // The listener keeps every loaded period fresh until a gap invalidates
    // it.
    staleTime: Infinity,
  });
}
