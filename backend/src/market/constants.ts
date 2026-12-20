import type { Period } from 'shared';

import type { AssetListing } from './types';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// The year a volatility is quoted over: 365 whole days, since the market
// trades around the clock.
export const YEAR = 365 * DAY;

// The gap from one tick of an asset to its next, in whole milliseconds, drawn
// anew for every tick. At most 180, not 200, so that a listener still gets at
// least 5 ticks of every asset in any second while the timer runs a little
// late.
export const TICK_GAP_MIN_MS = 100;
export const TICK_GAP_MAX_MS = 180;

// The jitter of a tick's price, as a bid-ask bounce would make it: up to this
// many basis points of the price either way, and at least one minor unit.
export const JITTER_BASIS_POINTS = 1.5;

// How often the timer advances the market to the current time.
export const TIMER_PERIOD_MS = 20;

// How long ago an asset's next tick may have been due before the market stops
// producing every tick it missed and fills the stall sparsely instead.
export const STALL_THRESHOLD_MS = 1_000;

// Each period's history: how long it reaches back and how long its candles
// are. Each interval divides the next, so a longer candle is made of whole
// shorter ones. A history holds `duration / interval` candles.
export const PERIODS: Record<Period, { duration: number; interval: number }> = {
  '1D': { duration: DAY, interval: 5 * MINUTE },
  '1W': { duration: 7 * DAY, interval: HOUR },
  '1M': { duration: 30 * DAY, interval: 4 * HOUR },
  '3M': { duration: 90 * DAY, interval: 12 * HOUR },
  '1Y': { duration: 365 * DAY, interval: DAY },
};

// How many points of the history generated at startup fall into one candle
// of the shortest period whose history covers them. A candle with fewer
// points has a narrower range, so these keep the generated candles close to
// the live ones, which get about 2,000 ticks per 5 minutes.
export const HISTORY_POINTS_PER_CANDLE: Record<Period, number> = {
  '1D': 60,
  '1W': 30,
  '1M': 30,
  '3M': 30,
  '1Y': 30,
};

// The companies of the S&P 100 as the index stood on 21 September 2026, one
// share class each: of Alphabet's two, only GOOGL. The reference price is the
// market price in December 2026, in whole dollars. The volatility is
// estimated by sector, and higher for the most volatile names.
const SP100: readonly (readonly [
  symbol: string,
  name: string,
  referencePrice: number,
  volatility: number,
])[] = [
  ['AAPL', 'Apple', 338, 0.38],
  ['ABBV', 'AbbVie', 285, 0.25],
  ['ABT', 'Abbott Laboratories', 105, 0.25],
  ['ACN', 'Accenture', 222, 0.38],
  ['ADBE', 'Adobe', 205, 0.38],
  ['AMAT', 'Applied Materials', 328, 0.38],
  ['AMD', 'Advanced Micro Devices', 513, 0.5],
  ['AMGN', 'Amgen', 476, 0.25],
  ['AMT', 'American Tower', 198, 0.22],
  ['AMZN', 'Amazon', 264, 0.32],
  ['ANET', 'Arista Networks', 226, 0.38],
  ['AVGO', 'Broadcom', 391, 0.42],
  ['AXP', 'American Express', 302, 0.25],
  ['BA', 'Boeing', 156, 0.38],
  ['BAC', 'Bank of America', 47, 0.25],
  ['BKNG', 'Booking Holdings', 153, 0.32],
  ['BLK', 'BlackRock', 1106, 0.25],
  ['BMY', 'Bristol Myers Squibb', 55, 0.25],
  ['BNY', 'BNY Mellon', 141, 0.25],
  ['BRK.B', 'Berkshire Hathaway (Class B)', 576, 0.25],
  ['C', 'Citigroup', 110, 0.25],
  ['CAT', 'Caterpillar', 571, 0.28],
  ['CMCSA', 'Comcast', 27, 0.3],
  ['COF', 'Capital One', 171, 0.25],
  ['COP', 'ConocoPhillips', 130, 0.28],
  ['COST', 'Costco', 1041, 0.18],
  ['CRM', 'Salesforce', 158, 0.38],
  ['CSCO', 'Cisco', 131, 0.38],
  ['CVS', 'CVS Health', 79, 0.25],
  ['CVX', 'Chevron', 201, 0.28],
  ['DE', 'Deere', 623, 0.28],
  ['DELL', 'Dell Technologies', 354, 0.45],
  ['DHR', 'Danaher', 233, 0.25],
  ['DIS', 'Walt Disney', 129, 0.3],
  ['DUK', 'Duke Energy', 125, 0.18],
  ['EMR', 'Emerson Electric', 163, 0.28],
  ['FDX', 'FedEx', 301, 0.28],
  ['GD', 'General Dynamics', 367, 0.28],
  ['GE', 'GE Aerospace', 339, 0.28],
  ['GEV', 'GE Vernova', 818, 0.45],
  ['GILD', 'Gilead Sciences', 157, 0.25],
  ['GM', 'General Motors', 85, 0.32],
  ['GOOGL', 'Alphabet (Class A)', 282, 0.3],
  ['GS', 'Goldman Sachs', 823, 0.25],
  ['HD', 'Home Depot', 332, 0.32],
  ['IBM', 'IBM', 277, 0.38],
  ['INTC', 'Intel', 59, 0.45],
  ['INTU', 'Intuit', 278, 0.38],
  ['ISRG', 'Intuitive Surgical', 417, 0.25],
  ['JNJ', 'Johnson & Johnson', 254, 0.25],
  ['JPM', 'JPMorgan Chase', 304, 0.25],
  ['KO', 'Coca-Cola', 93, 0.18],
  ['LIN', 'Linde', 494, 0.22],
  ['LLY', 'Eli Lilly', 1315, 0.25],
  ['LMT', 'Lockheed Martin', 601, 0.28],
  ['LOW', "Lowe's", 218, 0.32],
  ['LRCX', 'Lam Research', 197, 0.38],
  ['MA', 'Mastercard', 655, 0.25],
  ['MCD', "McDonald's", 283, 0.32],
  ['MDLZ', 'Mondelēz International', 63, 0.18],
  ['MDT', 'Medtronic', 93, 0.25],
  ['META', 'Meta Platforms', 712, 0.3],
  ['MMM', '3M', 185, 0.28],
  ['MO', 'Altria', 76, 0.18],
  ['MRK', 'Merck', 136, 0.25],
  ['MS', 'Morgan Stanley', 168, 0.25],
  ['MSFT', 'Microsoft', 452, 0.38],
  ['MU', 'Micron Technology', 806, 0.5],
  ['NEE', 'NextEra Energy', 82, 0.18],
  ['NFLX', 'Netflix', 62, 0.38],
  ['NOW', 'ServiceNow', 79, 0.38],
  ['NVDA', 'Nvidia', 141, 0.45],
  ['ORCL', 'Oracle', 120, 0.38],
  ['PANW', 'Palo Alto Networks', 487, 0.38],
  ['PEP', 'PepsiCo', 139, 0.18],
  ['PFE', 'Pfizer', 26, 0.25],
  ['PG', 'Procter & Gamble', 174, 0.18],
  ['PLTR', 'Palantir Technologies', 204, 0.65],
  ['PM', 'Philip Morris International', 181, 0.18],
  ['QCOM', 'Qualcomm', 169, 0.38],
  ['RTX', 'RTX', 202, 0.28],
  ['SBUX', 'Starbucks', 105, 0.32],
  ['SCHW', 'Charles Schwab', 93, 0.25],
  ['SNDK', 'Sandisk', 92, 0.6],
  ['SO', 'Southern Company', 92, 0.18],
  ['T', 'AT&T', 24, 0.3],
  ['TMO', 'Thermo Fisher Scientific', 712, 0.25],
  ['TMUS', 'T-Mobile US', 165, 0.3],
  ['TSLA', 'Tesla', 393, 0.65],
  ['TXN', 'Texas Instruments', 300, 0.38],
  ['UBER', 'Uber', 60, 0.4],
  ['UNH', 'UnitedHealth Group', 347, 0.25],
  ['UNP', 'Union Pacific', 282, 0.28],
  ['UPS', 'United Parcel Service', 110, 0.28],
  ['USB', 'U.S. Bancorp', 52, 0.25],
  ['V', 'Visa', 428, 0.25],
  ['VZ', 'Verizon', 50, 0.3],
  ['WFC', 'Wells Fargo', 78, 0.25],
  ['WMT', 'Walmart', 122, 0.18],
  ['XOM', 'ExxonMobil', 154, 0.28],
];

export const ASSETS: readonly AssetListing[] = SP100.map(
  ([symbol, name, referencePrice, volatility]) => ({
    symbol,
    name,
    currency: 'USD',
    referencePrice,
    volatility,
  }),
);
