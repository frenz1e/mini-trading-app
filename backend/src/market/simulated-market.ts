import { periodSchema, type Asset } from 'shared';

import {
  PERIODS,
  STALL_THRESHOLD_MS,
  TICK_GAP_MAX_MS,
  TICK_GAP_MIN_MS,
  TIMER_PERIOD_MS,
} from './constants';
import { addTick, firstCandleTime, generateHistory } from './history';
import { logPriceStep, minorUnitsPerUnit, tickPrice } from './price-model';
import type {
  AssetHistory,
  AssetListing,
  SimulatedMarket,
  TickListener,
} from './types';

interface MarketOptions {
  assets: readonly AssetListing[];
  // The current time in whole Unix milliseconds, as `Date.now` gives it. Read
  // once, at the start, and then by the timer.
  now: () => number;
  // A random number from 0 up to but not including 1, as `Math.random` gives
  // it.
  random: () => number;
}

// An asset as the market keeps it.
interface AssetState {
  listing: AssetListing;
  // Minor units per unit of the asset's currency.
  minorUnits: number;
  // The log of the latent price: unrounded, without the jitter.
  latentLogPrice: number;
  // The price and the time of the latest tick.
  price: number;
  time: number;
  // When the next tick is due.
  nextTickTime: number;
  history: AssetHistory;
}

// Creates the market as it stands at `now()`: each asset at its reference
// price, give or take the jitter, with a year of history behind it. The
// history is generated one asset at a time.
export function createSimulatedMarket({
  assets,
  now,
  random,
}: MarketOptions): SimulatedMarket {
  const start = now();
  const states = new Map<string, AssetState>();
  for (const listing of assets) {
    const minorUnits = minorUnitsPerUnit(listing.currency);
    const { history, price } = generateHistory(
      listing,
      start,
      minorUnits,
      random,
    );
    states.set(listing.symbol, {
      listing,
      minorUnits,
      latentLogPrice: Math.log(listing.referencePrice),
      price,
      time: start,
      nextTickTime: start + tickGap(random),
      history,
    });
  }
  const listeners = new Set<TickListener>();

  // Moves the asset's latent price on to `time`, makes the tick, adds it to
  // every period and then sends it: the market's state is up to date before
  // any listener runs.
  function produceTick(state: AssetState, time: number): void {
    const { listing } = state;
    state.latentLogPrice += logPriceStep(
      listing.volatility,
      time - state.time,
      random,
    );
    const price = tickPrice(
      Math.exp(state.latentLogPrice),
      state.minorUnits,
      random,
    );
    state.price = price;
    state.time = time;
    const tick = { symbol: listing.symbol, price, time };
    for (const period of periodSchema.options) {
      addTick(state.history[period], period, tick);
    }
    for (const listener of listeners) {
      listener(tick);
    }
  }

  // After a stall, instead of every tick it missed: one tick at the start of
  // each 1D candle the stall skipped, the shortest candle of all, so that no
  // candle of any period is empty, then one at `to`, from which the schedule
  // starts again. The fill starts no earlier than the first 1Y candle for
  // `to`: an older tick would open a candle that drops out at once, so a stall
  // of any length costs at most a year of 5-minute ticks, and every period's
  // history is still refilled whole.
  function fillStall(state: AssetState, to: number): void {
    const { interval } = PERIODS['1D'];
    const first = Math.max(
      state.time - (state.time % interval) + interval,
      firstCandleTime(to, '1Y'),
    );
    const currentCandle = to - (to % interval);
    for (let time = first; time < currentCandle; time += interval) {
      // The schedule moves on before the tick is sent, as in `advance`: after
      // a listener throws, the next advance goes on from the next tick of
      // the fill.
      state.nextTickTime =
        time + interval < currentCandle ? time + interval : to;
      produceTick(state, time);
    }
    state.nextTickTime = to + tickGap(random);
    produceTick(state, to);
  }

  function advance(to: number): void {
    for (const state of states.values()) {
      if (to - state.nextTickTime > STALL_THRESHOLD_MS) {
        fillStall(state, to);
        continue;
      }
      // A tick carries the time it was due, and the next one is due a gap
      // after it, whenever the timer runs: the schedule does not drift. The
      // schedule moves on before the tick is sent, so a listener that throws
      // cannot make the next advance produce a tick at the same time again.
      while (state.nextTickTime <= to) {
        const time = state.nextTickTime;
        state.nextTickTime += tickGap(random);
        produceTick(state, time);
      }
    }
  }

  return {
    getAssets: () => Array.from(states.values(), toAsset),
    getAsset: (symbol) => {
      const state = states.get(symbol);
      return state === undefined ? undefined : toAsset(state);
    },
    getHistory: (symbol, period) => {
      const state = states.get(symbol);
      if (state === undefined) {
        return undefined;
      }
      return {
        interval: PERIODS[period].interval,
        asOf: state.time,
        candles: state.history[period].map((candle) => ({ ...candle })),
      };
    },
    addTickListener: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    advance,
    start: () => {
      const timer = setInterval(() => {
        advance(now());
      }, TIMER_PERIOD_MS);
      return () => {
        clearInterval(timer);
      };
    },
  };
}

function toAsset({ listing, price, time }: AssetState): Asset {
  return {
    symbol: listing.symbol,
    name: listing.name,
    currency: listing.currency,
    price,
    asOf: time,
  };
}

// The gap to an asset's next tick: a whole number of milliseconds, uniform
// from TICK_GAP_MIN_MS to TICK_GAP_MAX_MS.
function tickGap(random: () => number): number {
  return (
    TICK_GAP_MIN_MS +
    Math.floor(random() * (TICK_GAP_MAX_MS - TICK_GAP_MIN_MS + 1))
  );
}
