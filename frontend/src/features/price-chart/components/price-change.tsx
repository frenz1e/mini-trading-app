import { memo, useMemo } from 'react';

import type { PeriodChange } from '@/entities/price-history';
import { cn } from '@/shared/lib/utils';

import type { Trend } from '../types';

const percentFormatter = new Intl.NumberFormat('en-US', {
  style: 'percent',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});

// The change over the period in amount and percent, `+$2.15 (+1.14%)`: in
// `up` or `down`, in the text colour when zero.
export const PriceChange = memo(function PriceChange({
  amount,
  ratio,
  trend,
  currency,
}: PeriodChange & { trend: Trend; currency: string }) {
  const amountFormatter = useMemo(
    () =>
      new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        signDisplay: 'exceptZero',
      }),
    [currency],
  );

  return (
    <p
      className={cn(
        'font-medium tabular-nums',
        trend === 'up' && 'text-up',
        trend === 'down' && 'text-down',
      )}
    >
      {`${amountFormatter.format(amount)} (${percentFormatter.format(ratio)})`}
    </p>
  );
});
