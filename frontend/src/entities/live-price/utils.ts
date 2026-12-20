import type { Asset } from 'shared';

import type { CurrentPrice, LatestTick, PricePoint } from './types';

/**
 * An asset's current price and its previous price, from the price it came
 * with over HTTP and the latest tick of its ticker, by docs/ARCHITECTURE.md,
 * "The current price". The current point is the later of the two; a tick no
 * later than the HTTP price is ignored. The previous price is the latest of
 * the other points known — the HTTP price, the tick and the tick's previous —
 * that is earlier than the current one and differs from it.
 */
export function pickCurrentPrice(
  asset: Pick<Asset, 'price' | 'asOf'>,
  tick: LatestTick | undefined,
): CurrentPrice {
  const answer: PricePoint = { price: asset.price, time: asset.asOf };
  const current = tick !== undefined && tick.time > answer.time ? tick : answer;

  let previous: PricePoint | undefined;
  for (const point of [answer, tick, tick?.previous]) {
    if (
      point !== undefined &&
      point.time < current.time &&
      point.price !== current.price &&
      (previous === undefined || point.time > previous.time)
    ) {
      previous = point;
    }
  }

  const { price, time } = current;
  return previous === undefined
    ? { price, time }
    : { price, time, previousPrice: previous.price };
}
