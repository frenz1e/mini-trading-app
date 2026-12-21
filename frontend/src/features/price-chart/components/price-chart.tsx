import { useState } from 'react';
import type { Asset, Period } from 'shared';

import { useCurrentPrice } from '@/entities/live-price';
import { periodChange } from '@/entities/price-history';
import { ErrorBlock } from '@/shared/ui/error-block';

import { useLiveHistory } from '../hooks/use-live-history';
import { trendOf } from '../utils';
import { PeriodSwitch } from './period-switch';
import { PriceChange } from './price-change';
import { PriceChangePlaceholder } from './price-change-placeholder';
import { PriceChartCanvas } from './price-chart-canvas';
import { PriceChartPlaceholder } from './price-chart-placeholder';

// The asset's history over the selected period: the change over it, under
// the price, the periods, and the chart. The period lives here, not in the
// address, and starts at 1D. docs/ARCHITECTURE.md, "Frontend: price
// history".
export function PriceChart({ asset }: { asset: Asset }) {
  const [period, setPeriod] = useState<Period>('1D');
  const {
    data: history,
    isError,
    isFetching,
    refetch,
  } = useLiveHistory(asset.symbol, period);
  // The price the page shows: the change counts to it.
  const { price } = useCurrentPrice(asset);
  // Once here for the change and the line's colour.
  const change =
    history === undefined ? undefined : periodChange(history, price);
  const trend = change === undefined ? undefined : trendOf(change.amount);
  // Data wins over an error: a failed refresh keeps the line. A fetch
  // without data puts the query back to pending, so "Try again" shows the
  // placeholders again; with data, the message hides while it fetches.
  const loading = history === undefined && !isError;
  const failed = history === undefined && isError;
  const refreshFailed = history !== undefined && isError && !isFetching;
  const retry = () => {
    void refetch();
  };

  return (
    <div className="flex flex-col gap-4">
      {change !== undefined && trend !== undefined && (
        <PriceChange {...change} trend={trend} currency={asset.currency} />
      )}
      {loading && <PriceChangePlaceholder />}
      <PeriodSwitch period={period} onChange={setPeriod} />
      {/*
        Mounts with the page already saying "Loading the chart…", so the
        first load is usually not announced. It stays in place between
        states, so a later loading is.
      */}
      <p role="status" className="sr-only">
        {loading && 'Loading the chart…'}
      </p>
      {/*
        A failed load or refresh of the history. Each message is the same for
        every error: no answer, any code, a body that fails its schema.
      */}
      {failed && (
        <ErrorBlock message="Couldn't load the chart." onRetry={retry} />
      )}
      {refreshFailed && (
        <ErrorBlock message="Couldn't update the chart." onRetry={retry} />
      )}
      {history !== undefined && trend !== undefined && (
        <PriceChartCanvas candles={history.candles} trend={trend} />
      )}
      {loading && <PriceChartPlaceholder />}
    </div>
  );
}
