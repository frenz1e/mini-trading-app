# Stage 10 · Polish

A pass over the finished screens: the header and the watchlist's strip fit a
phone, and the loading and the error look the same on every screen because
every screen shows the same two components. The strip is in
[Stage 9](09-watchlist.md), the chart in [Stage 8.2](08.2-price-chart.md).

## Scope

- Below 640 px the header shows the app's mark without its name, so
  "Reconnecting…" fits next to it on one line down to 320 px. The mark still
  links to the list, and the link keeps its name, "Mini Trading App", for
  assistive technology. From 640 px the name shows as before.
- The watchlist's strip is more compact at every width: 32 px tall instead of
  40, chips 128 px wide instead of 160, their text 12 px instead of 14. A
  375 px screen shows nearly three chips instead of two. It stays on a phone.
- A chip still fits a five-letter ticker next to a price such as $1,106.00; a
  longer ticker is cut and the price stays whole.
- The header with the strip is 89 px tall. The window's scroll padding
  follows, so a row or a chip reached by Tab still stops below the header.
- A failed load looks the same on the list, the asset's page and the chart:
  one error block, the screen's own message and "Try again". The texts, the
  roles and what "Try again" does stay as they are.
- A bar that stands for content while it loads is one component on the list,
  the asset's page and the chart. Their sizes stay, so nothing moves when the
  content comes.
- A row of the list and a chip of the strip get the asset's address from one
  place.

## Not in this stage

- How prices look while the connection is down: put off, no stage covers it.
- The star and the period buttons stay 32 px: above WCAG 2.2's 24 px minimum,
  below the 44 px of a comfortable touch target.
- A title per page in the browser tab: no stage covers it.
- The look itself: [Stage 3](03-visual-base.md).

## Decisions

### The name hidden, not shortened

On a phone the mark alone says which app this is, and the row keeps its
56 px in every state of the connection. Rejected: an icon without
"Reconnecting…", which hides the one thing the indicator tells; a shorter
name, a second name to keep.

### One compact strip for every width

The strip takes a row of the header on every screen, so it is small
everywhere. At 12 px a five-letter ticker and a price such as $1,106.00 take
104 px; with 16 px of padding and a 6 px gap the chip fills 126 of its
128 px. Rejected: the same padding at 14 px, which saves only 16 px a chip,
since the two texts take 121 px there; a compact strip on a phone only,
which needs the chip's width to follow the window's, because the virtualiser
counts in px.

The overscan grows from 3 chips to 4, 512 px each way: about as far ahead as
before, in narrower chips.

### A failed refresh shows on the chart alone

The list and the asset's page keep their answer and say nothing: live ticks
replace its prices, so the user loses nothing. A history takes no ticks after
a gap until it loads again, so a refresh that fails leaves a line that has
stopped, and the chart says so, with "Try again".

### The strip has no states of its own

While the list's answer loads or after it fails, the strip is shown with no
chips. The loading and the error are the page's, whose "Try again" is the
same query; a second error in the header would say it twice.

### No empty state for the chart

A history has at least one candle, by its schema, so the chart has nothing
empty to show.

### Where the code lives

- `shared/ui`: the error block and the placeholder bar. Both know nothing of
  the domain, props in and events out. The list's and the chart's own error
  components only set a message, so they go. The bar is ours: hidden from
  assistive technology and still under reduced motion. It is not named
  `skeleton`, the name of shadcn's component, which its CLI would write over
  ours.
- `entities/asset`: the asset's address. A rule of the concept, used by two
  features; the route in `app` matches it.
- `app/layout`: the header's name. `features/watchlist`: the strip's sizes.

Rejected for `shared/ui`: the page's heading and the loading status, one
element each, where a component would hide nothing.

## How to verify

Tests:

1. The header's link to the list is still named "Mini Trading App".
2. The list, the asset's page and the chart show their error with its
   message and "Try again", which shows the placeholders, then the content:
   the tests they have pass as they are.
3. A failed refresh keeps the list and the asset silent and shows "Couldn't
   update the chart." on the chart: the tests they have.
4. With 1,000 favourites only the chips in view and the overscan are
   rendered, at the new width and overscan.
5. A row and a chip link to `/assets/BRK.B` for `BRK.B`: the tests they have.

Live, at 320, 375 and 1280 px, in both themes:

- With the connection lost, the header is one line and 56 px tall; no name
  below 640 px, the name from 640 px.
- The strip is 32 px tall with chips of 128 px; a long ticker is cut, the
  price is whole; a chip opens its page.
- Tab and Shift+Tab through the rows stop below the header, with the strip
  and without it.
- With the backend down, the list and the asset's page show the same error
  block; "Try again" shows the placeholders.
- No horizontal scroll on any screen.

`pnpm check` passes.
