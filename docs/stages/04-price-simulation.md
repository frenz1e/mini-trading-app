# Stage 4 · Price simulation

The core of the simulated market, in the backend's domain: which assets
exist, how their prices move, and the price history of every period. Live
prices and the history come from one price path per asset, so they agree.
Nothing serves them yet: that is Stage 5 · Market API.

## Scope

### The assets

- The market holds the 100 companies of the S&P 100, as the index stood on
  21 September 2026. The index lists 101 securities: Alphabet has two share
  classes, and only `GOOGL` is kept.
- Every asset is in USD.
- Each asset has its ticker as the index spells it (`BRK.B`, `C`, `T`, `V`
  included), a short common name without legal suffixes or a leading
  "The" ("Apple", "Walt Disney", "Alphabet (Class A)", "Berkshire Hathaway
  (Class B)"), a reference price and an annual volatility.
- The reference price is the asset's market price in December 2026, in whole
  dollars. When the server starts, the asset is priced there.
- The volatility is estimated by sector, from about 18% (utilities,
  consumer staples) to about 65% (the most volatile names, such as TSLA and
  PLTR).

### Periods

| Period | Length | Interval | Candles |
|---|---|---|---|
| 1D | 1 day | 5 minutes | 288 |
| 1W | 7 days | 1 hour | 168 |
| 1M | 30 days | 4 hours | 180 |
| 3M | 90 days | 12 hours | 180 |
| 1Y | 365 days | 1 day | 365 |

- Candles start at multiples of their interval since the Unix epoch, UTC: a
  daily candle starts at midnight UTC, an hourly one on the hour.
- A history always holds the number of candles in the table. The last one is
  the current, unfinished candle; when a tick opens a new candle, the oldest
  one drops out. So a history covers between `(count − 1) × interval` and
  `count × interval`.
- Each interval divides the next, so a longer candle is exactly the
  candles of a shorter period that it spans.

### Startup: a year of history

- At startup the simulator generates each asset's price path from the start
  of the first 1Y candle up to now. Every point of the path is a tick, folded
  into the candles of every period with the shared tick → candle function.
  These ticks are not sent to anyone.
- The path is denser near now: in the last day, a point about every 5
  seconds (60 per 5-minute candle); further back, at least 30 points per
  candle of the shortest period that covers the time.
- The path is generated so that it ends at the asset's reference price, so
  every asset starts at its reference price, give or take the jitter below.
- The first candle of every period is complete: the path starts at the
  beginning of the oldest 1Y candle, which no other period predates.

### How a price moves

- Each asset follows a random walk of its price's logarithm, with no drift
  and the asset's volatility. A step of any length `dt` has the spread the
  volatility gives over `dt`, so the history's coarse steps, the live ticks
  and the catch-up after a stall all lie on the same kind of path. In
  logarithms the price never reaches zero.
- That price, the latent one, stays unrounded and internal. A tick's price
  is the latent price rounded to the currency's minor unit, plus a jitter of
  `k` minor units:
  - `k` is a random whole number from `−n` to `n`, drawn anew for each tick;
  - `n` is 1.5 basis points of the price in minor units, rounded, and at
    least 1: ±1 cent at $25, ±3 cents at $200, ±23 cents at $1,500;
  - the jitter is never fed back into the latent price, so it does not
    accumulate, and the year's volatility stays the asset's own.
- The minor unit comes from the currency, by what `Intl.NumberFormat`
  resolves for it: 2 digits for USD. A price is never below one minor unit.
- Every point of the generated history gets the jitter too, so the generated
  candles and the live ones look alike.

### Live ticks

- Each asset ticks on its own schedule: the gap to its next tick is random,
  from 100 to 180 milliseconds, about 7 ticks a second. So every asset ticks
  at least 5 times in any second, and any subscription, even to a single
  asset, receives at least 5 messages a second. All 100 assets make about
  700 ticks a second.
- A tick carries the time it was scheduled for, and the next one is
  scheduled from that time, not from the clock, so the schedule does not
  drift and the ticks of an asset have strictly increasing times.
- A timer about every 20 milliseconds advances the market to the current
  time and produces every tick that has come due.
- Each tick updates the last candle of every period, or opens a new one, by
  the shared function, and becomes the asset's current price.
- Every live tick is sent to the market's listeners, one tick at a time, in
  each asset's time order. A tick whose price equals the previous one is sent
  too: the jitter makes that rare (about one tick in three at $25, one in
  seven at $200).

### A stall

- When the timer runs late by up to a second, every tick that has come due
  is produced and sent as usual.
- When the process stalls for longer — a laptop asleep, a paused process —
  each 5-minute candle the stall skipped gets one tick at its start, the
  current time gets one, and the schedule restarts from now. These ticks
  are sent like any other.
- So no candle is empty after a stall. Eight hours asleep make about 96
  ticks per asset, about 10,000 in all, once.
- The fill reaches back at most to the first 1Y candle: an older tick would
  open a candle that drops out at once. A stall of more than a year refills
  every history from scratch, at about 105,000 ticks per asset.

### The market data source

- The simulator implements the backend's market data source:
  - the list of assets, each with its current price and the time of it;
  - one asset by its ticker;
  - the history of one asset for one period: its interval, `asOf` and its
    candles;
  - a listener for ticks, which can be removed.
- The answers have the shapes of the shared schemas: an asset, a price
  history, a tick.
- A ticker matches exactly: `BRK.B` is an asset, `brk.b` is not. An unknown
  ticker has no asset and no history.
- An asset's price and `asOf` are its latest tick; a history's `asOf` is the
  same time, and the close of its last candle is the same price.
- The market's clock and its random numbers are passed in, so tests advance
  the market by hand and repeat a run exactly.
- The timer is started by a call that returns the means to stop it.
- A tick listener must not throw. If one does, the exception leaves the
  market's advance, and the other listeners and assets miss that round; the
  market's own state is already up to date, and the next advance carries on
  from the next tick due, the next tick of a stall fill included.

## Not in this stage

- Serving the market: the routes, the socket, subscriptions by asset, starting
  the market and its timer with the server and stopping them on close:
  Stage 5 · Market API.
- The frontend under 700 ticks a second:
  - Stage 6 · Live prices: parses every tick, and moves the latest price of
    each asset into the store once per animation frame; a hidden tab gets
    none and paints nothing, so its buffer keeps one price per asset until
    the tab returns;
  - Stage 7 · Asset list: each row changes about 7 times a second, so its
    highlight of a change is cheap and restarts; the jitter makes the up and
    down colours flicker, as a real feed does;
  - Stage 8 · Asset detail: folds every tick into the live candle, since its
    high and low need them all, and redraws the chart once per frame.
- Keeping the market across restarts: the history is generated again at
  every start (see Decisions).
- Trading hours, splits, dividends, news, and assets that move together: the
  market trades around the clock and every asset walks on its own.
- Changes to the S&P 100 after 21 September 2026: the list is a snapshot.
- Search and pagination of the 100 assets: not in the roadmap.

## Decisions

### One price path per asset

The history of every period and the live ticks are folded from one path per
asset by one function, the same that the frontend will use for its live
candle. So the periods agree with each other — the last day of the 1W chart
is the 1D chart, a daily candle's high is the high of its hours — and a
history fetched later agrees with the ticks that came before it.

Rejected: generating each period on its own, by a random walk at that
period's interval. Its code is shorter by about one loop, but switching 1D →
1W on the chart would draw the same day with a different shape, which reads
as a bug, and the generated history would come from a different mechanism
than the live candles.

### Everything in memory, regenerated at every start

The market lives in the backend's memory: about 1,200 candles per asset,
about 10 MB for 100 assets, and the same after weeks of running, because the
oldest candle drops out as a new one opens. Ticks are not kept: each one
goes straight into the current candle of every period, and only the latest
stays, as the asset's current price. The year's path is generated and folded
one asset at a time and then dropped, so startup holds one asset's path at
most, about 40,000 points.

After a restart the history is new and the prices start again from the
reference prices. A page that stays open copes: it fetches the history again
after it reconnects, and the new prices carry later times. One process is
one market: two backends would show two different markets.

Rejected:

- Saving the market to a file or a database: a new dependency and a feature
  the product doesn't ask for.
- A path that is a function of absolute time, which would survive restarts
  without storage: keeping five periods consistent with each other that way
  is far more complex.
- Keeping the whole year at the finest step and aggregating per request:
  about 100,000 candles per asset in memory.

### The generated history is dense enough to look live

A candle with more points has a wider range, so a generated candle that is
much sparser than a live one is visibly shorter. Live 5-minute candles get
about 2,000 ticks; generated ones in the last day get 60 points, and older
ones at least 30 per candle, together with the same jitter, whose extremes
show within a few dozen points. The difference is a few percent of a
candle's range, not visible on the chart, and the generation stays under a
second for 100 assets, so `tsx watch` restarts quickly.

### At least 5 ticks a second per asset

The live stream is dense on purpose: the frontend must be checked for
performance under it. Every asset ticks at least 5 times a second, so the
detail page's single subscription gets as many messages as the rule
requires. Gaps of 100–180 milliseconds, not up to 200, leave room for the
timer's lateness, so that no second has fewer than 5 ticks.

Each asset keeps its own schedule, so the rows of a list change at
different moments, as in a real feed. Rejected: one timer for every asset at
once, which makes the whole list change in step and looks synthetic.

The bounds of the gap and the size of the jitter are named constants, so the
load can be tuned in one place.

### Realistic volatility, plus a jitter

At a realistic volatility an asset barely moves in 150 milliseconds: about
0.4 cents for a $200 asset at 30% a year. After rounding to cents about two
ticks in three would carry the same price, and nearly all of them for a
cheap, calm asset, so the rows would rarely change and the frontend's load
would not be tested. The jitter, like a bid-ask bounce, changes the price on
most ticks and stays within a few basis points, so it does not show on the
long charts. It lengthens the wicks of the candles by about 1.5 basis points;
on a cheap, calm asset the wicks come close to the bodies, as such assets
really trade.

Rejected:

- Realistic volatility alone: most messages would change nothing on the
  screen.
- A higher volatility: 150–300% a year would make the 1Y chart absurd, and
  raising it for the live ticks alone would make the live candles far taller
  than the generated ones next to them.

### A tick may repeat the price

A tick whose price did not change is sent anyway. Skipping it would need a
second rule to keep the ticks at least 5 a second. The contract already
copes with a repeated price: it leaves the live candle as it is, and the
latest tick is sent again on subscribe anyway. So a tick is an update of an
asset's price, not necessarily a change; the frontend highlights a row when
its price differs from the previous one, not when a tick arrives.

### One tick per message

Ticks are sent one per message, as the contract has them. Rejected:
batching the ticks of every 200 milliseconds into one message — it would cut
the load the frontend is to be checked under and reopen the contract.

### A stall is filled sparsely

Filling a stall at the live rate would make about 25,000 ticks per asset for
an hour. One tick per skipped 5-minute candle keeps every candle non-empty,
as the contract requires, and keeps the burst small. The ticks are sent: a
page whose socket survived the stall would otherwise show empty candles that
a history fetched later has filled. Rejected: sending only the last tick of
the stall, for that reason.

### Candles start on the epoch, one interval per period

All candles start at multiples of their interval since the Unix epoch, and
each interval divides the next: 5 minutes, 1 hour, 4 hours, 12 hours, a day.
So the candles of every asset share their boundaries, a candle never moves
as time passes, and a longer candle is made of whole shorter ones. Each
period has its own interval, so the frontend cannot get by without reading
it. 3M takes 12 hours rather than a day, as 1Y does, to keep about 180
candles on its chart.

### The tick → candle function works on one candle

The function in `shared` takes the last candle, the interval and a tick, and
returns the candle the tick belongs to: the same start time means it
replaces the last candle, a later one means it is appended. It is pure and
never changes the candle it is given.

So the backend keeps its candles in arrays of its own and pays nothing for a
copy per tick, which matters for the 40,000 points an asset's year takes at
startup, and the frontend's chart takes exactly such a candle in its
update-the-last-or-append call. Ignoring a tick that is not later than the
history's `asOf` stays with the caller, which holds `asOf`. Rejected: a
function over the whole history that returns a new one, which copies the
candles on every tick.

### The market data source answers at once

The market data source answers synchronously. The contract has the backend
build its current candle by the shared rule, so its candles are in its own
memory whatever feeds them: a real provider behind the same interface would
fill them from its own stream, and reading them would still be synchronous.
It answers with the shapes of the shared schemas, with no types of its own
between them and the routes, as "Backend: the domain apart from the
transport" in ARCHITECTURE.md describes.

### The companies of the S&P 100

The 100 largest US companies, from both exchanges and every sector, banks
included: a reviewer recognises them, and `BRK.B` takes a ticker with a dot
through every layer with real data. One share class per company, because
each asset walks on its own and two classes of one company would drift
apart. Rejected:

- The Nasdaq-100: only companies listed on Nasdaq, mostly technology, no
  banks, no ticker with a dot.
- The S&P 500: 500 rows need search or a virtualised list, about 3,500 ticks
  a second, and a startup five times longer.
- A dozen assets in mixed currencies: the user chose USD only. Rounding by
  the currency's minor unit is still read from the currency, not assumed.

### Rejected

- Pulling the price back towards its reference: the logarithm keeps it
  positive, and in the days a server runs it does not drift far.
- A common market factor that moves assets together: no screen compares
  assets.

## How to verify

Tests in `shared`:

1. The tick → candle function: a tick inside the last candle's interval keeps
   its time and open, sets the close and widens the high or the low; a tick
   at exactly the end of the interval opens the next candle; a tick several
   intervals later opens the candle that contains it, at its start, with
   open, high, low and close at its price; the candle it was given is not
   changed.

Tests in `backend`, with a seeded random and a clock set by the test:

2. The assets: 100 assets with unique tickers, all USD; each starts at its
   reference price give or take its jitter, in whole cents, with `asOf` the
   start time. `BRK.B` is found and `brk.b` is not; an unknown ticker has no
   asset and no history.
3. The history of every period, at the start and after the market has run
   past several candle boundaries: the number of candles and the interval of
   the table; every candle starts at a multiple of the interval; each starts
   where the previous one ends; `last.time <= asOf < last.time + interval`;
   every low is at most the open and the close, every high at least; every
   price positive and in whole cents.
4. The history and the live prices agree: in every period the close of the
   last candle is the asset's price and the history's `asOf` its `asOf`; a
   history fetched earlier, with every tick sent since then applied by the
   shared function, equals the history fetched later over the candles both
   hold.
5. The periods agree: every candle of a longer period that lies within a
   shorter period's history is made of the shorter candles it spans — the
   open of the first, the close of the last, the highest high, the lowest
   low.
6. Live ticks: in any second of the market's time each asset sends at least 5
   ticks, 100–180 milliseconds apart, with strictly increasing times; most of
   an asset's ticks change its price; a listener that was removed gets
   nothing more. With fake timers, the started timer makes ticks flow and
   stopping it stops them.
7. A stall: moving the market an hour ahead at once sends one tick at the
   start of every 5-minute candle in between and one at the new time, leaves
   no candle empty, and the ticks then come at the usual rate again. A stall
   just over a second inside one candle sends only the tick at the new time;
   stalls of two days and of more than a year leave every history valid, and
   the longer one sends no ticks older than the 1Y window.
8. A long run: after more than a day every history still has the number of
   candles of the table and stays contiguous.

The time to generate the market of 100 assets is measured and reported; it
should stay under a second.

`pnpm check` passes. No browser check: nothing is served yet, so nothing
visible changes.
