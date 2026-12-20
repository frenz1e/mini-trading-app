import { JITTER_BASIS_POINTS, YEAR } from './constants';

// The change of an asset's log price over `dt` milliseconds. The log price
// walks at random with no drift, and a step of any length has the spread the
// annual volatility gives over that length, so the coarse steps of the
// generated history, the live ticks and the catch-up after a stall all lie on
// the same kind of path.
export function logPriceStep(
  volatility: number,
  dt: number,
  random: () => number,
): number {
  return volatility * Math.sqrt(dt / YEAR) * standardNormal(random);
}

// A draw from the standard normal distribution, by the Box–Muller transform.
// `1 - random()` lies in (0, 1], so its logarithm is finite.
function standardNormal(random: () => number): number {
  const radius = Math.sqrt(-2 * Math.log(1 - random()));
  return radius * Math.cos(2 * Math.PI * random());
}

// How many minor units make one unit of a currency: 100 for USD. The digits
// are the ones `Intl.NumberFormat` resolves for the currency.
export function minorUnitsPerUnit(currency: string): number {
  const { maximumFractionDigits } = new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
  }).resolvedOptions();
  // The currency style always resolves it; the type leaves it optional for
  // rounding by significant digits, which is not asked for here.
  if (maximumFractionDigits === undefined) {
    throw new Error(`No minor unit is resolved for the currency ${currency}`);
  }
  return 10 ** maximumFractionDigits;
}

// The price of a tick: the latent price rounded to the minor unit, plus a
// jitter of `k` minor units, `k` a random whole number from −n to n, where n
// is JITTER_BASIS_POINTS of the price, rounded, and at least 1. The jitter
// belongs to this tick alone: the caller never feeds it back into the latent
// price, so it does not accumulate. The price is at least one minor unit.
export function tickPrice(
  latentPrice: number,
  minorUnits: number,
  random: () => number,
): number {
  const units = latentPrice * minorUnits;
  const n = Math.max(1, Math.round((units * JITTER_BASIS_POINTS) / 10_000));
  const k = Math.floor(random() * (2 * n + 1)) - n;
  return Math.max(1, Math.round(units) + k) / minorUnits;
}
