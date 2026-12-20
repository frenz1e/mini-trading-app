# Stage 3 · Visual base

The look of the app and the frame every screen is placed in: the theme, light
and dark with a toggle, the layout, and the addresses of the asset list and the
asset detail as empty pages. The screens fill them in later.

## Scope

### Addresses

- `/` is the asset list: an empty page headed "Assets".
- `/assets/:symbol` is the asset detail: an empty page headed by the ticker
  from the address, exactly as written. Tickers match exactly, so `/assets/aapl`
  shows `aapl`, and `/assets/BRK.B` shows `BRK.B`. Stage 8 checks whether the
  asset exists.
- Any other address shows "Page not found" with a link to the asset list.
- If a page throws while rendering, the app shows "Something went wrong" with a
  link to the asset list, inside the layout. React Router's developer screen
  does not appear.

### Layout

- Every page has a header with the app's name and mark, which links to the asset
  list, and the theme toggle on the right. It stays at the top of the window
  while the page scrolls: decided in
  [Stage 7](07-asset-list.md#the-header-stays-at-the-top).
- The page sits below the header in a centred column with a maximum width. Its
  side padding narrows on a phone. Stage 10 fits the finished screens to phones,
  but the frame already fits a 375px-wide screen without horizontal scrolling.
- A newly opened page starts at the top. "Back" returns to the scroll position
  the user left.

### Theme

- Colours:
  - neutral cool greys for surfaces and text;
  - one accent colour for links, focus and primary actions;
  - green for a price that went up, red for a price that went down.
- Text meets WCAG AA contrast in both themes: 4.5:1, or 3:1 for large text.
- The light and dark palettes use the same names.
- Type: Inter, served by the app itself with no third-party font service, on
  Tailwind's type scale. Numbers that change live use tabular figures, so their
  width stays the same as their digits change.
- Spacing: Tailwind's spacing scale. There is one corner radius, shadcn's
  `--radius`, and every other radius derives from it.
- The favicon is the app's mark.

### The theme toggle

1. With no saved choice, the theme follows the device's setting, including when
   that setting changes while the app is open.
2. The toggle switches to the other theme and saves the choice in localStorage.
   After that the app ignores the device's setting.
3. Every load applies the saved theme, or the device's, before the first paint,
   so a dark page never flashes light.
4. Other open tabs pick up a new choice on their next load.
5. If localStorage cannot be read or written, the toggle still works until the
   page closes. Nothing is remembered, and no error shows.
6. A saved value other than light or dark is ignored, as if nothing were saved.
7. The toggle is a button with a sun or moon icon. Its accessible name says which
   theme it switches to, such as "Switch to dark theme".

### Removed

- The backend status line and the frontend's `health` feature, as Stage 1
  planned. The backend's health route and its shared schema stay.

## Not in this stage

- The screens' content and data, and the components they need: Stages 7 and 8.
  The only component the layout adds is the button for its toggle.
- Live prices and the lost-connection indicator: Stage 6.
- The chart's colours in both themes: Stage 8, by the rule under "Colours are
  tokens".
- The star: Stage 9.
- Fitting the screens to phones, and the loading, empty and error states:
  Stage 10.
- "Not found" for a ticker that does not exist: Stage 8.
- A title per page in the browser tab: no stage covers it.
- Serving the built frontend: no stage covers it, as in Stage 1. The address
  fallback it needs is a rule in ARCHITECTURE.md.

## Decisions

### Light and dark, with a toggle

Both themes are available. The device's setting applies until the user picks a
theme with the toggle. Rejected:

- Dark only: the cheapest, but ignores people who prefer light.
- Following the device with no toggle: the device's setting cannot be
  overridden.
- A three-way menu (device, light, dark): it offers a way back to the device's
  setting, but needs a menu for a rarely used choice. Clearing the site's data
  also returns to the device's setting.

### How the theme is applied

- The dark theme is the class `dark` on `<html>`. This is how shadcn does it,
  and Tailwind's `dark:` variant follows the class.
- A small inline script in `index.html` sets the class before the app's code
  loads, from the saved choice or the device's setting. The app's module script
  is deferred, so applying the theme there would paint the light theme first.
- The choice is saved under one localStorage key as `light` or `dark`. No saved
  value means the device's setting. The inline script and the theme feature both
  read the key, so they must use the same key and values.
- The app treats the theme as a browser setting, not app state. It reads the
  setting through React's `useSyncExternalStore`, from localStorage and the
  `prefers-color-scheme` media query. Zustand arrives with live prices in
  Stage 6 and is not added for one value. Its `persist` also stores a wrapped
  JSON object, which the inline script would have to unwrap.
- The app reads the saved choice once, as the page loads, and keeps it in
  memory. That is why the toggle still works when storage is blocked, and why
  another tab sees a new choice only on its next load.
- The CSS `color-scheme` follows the theme, so the browser's own scrollbars and
  form controls match it.

### Colours are tokens

- Every colour is a CSS variable of the theme, defined in one file. The variables
  use shadcn's names, plus `up` and `down` for price movement.
- Components use the tokens (`bg-background`, `text-up`), never Tailwind's
  palette colours. A palette change, or a fix to the dark theme, is then made in
  one place.
- Code that needs a colour as a value, such as the chart in Stage 8, reads the
  variable from the document and reads it again when the theme changes.
- Up and down have colours of their own, `up` and `down`. The colour alone
  tells the direction, with no sign or arrow: decided in
  [Stage 7](07-asset-list.md#the-direction-is-told-by-colour-alone).

### shadcn

- Set up with its CLI, on the Radix base.
- Its files in `components/ui` keep the structure the CLI gives them
  (`AGENTS.md`). Any lint rule those files break is turned off for
  `components/ui` only, with the reason next to it in the ESLint config.
- Prettier sorts Tailwind classes through the Tailwind plugin, and
  `pnpm check` checks the order.

### Routing

- React Router 8 runs in data mode. The routes are declared once, as a list of
  route objects. The app runs them in a browser router, the tests in a memory
  router.
- Data mode provides scroll restoration and route error pages. Rejected:
  - framework mode: a Vite plugin and file-based routes for three addresses, and
    server rendering is not needed;
  - declarative mode: it has no scroll restoration.
- The detail's address mirrors the API's: `/assets/:symbol`.
- The frontend's addresses never start with `/api`, because the dev proxy sends
  those to the backend. A server that serves the built frontend must answer every
  other address with `index.html`. Vite's dev server and preview already do this.

### Where the code lives

- The pages live in the `asset-list` and `asset-detail` feature folders and are
  exported through each folder's `index.ts`. Stages 7 and 8 fill them in without
  touching the router or each other.
- `app/` holds the layout, the not-found page, the error page and the routes.
- The theme is a feature of its own. The layout shows its toggle, and the Stage 8
  chart reads the current theme from it.

### Type

Inter is used as a variable font from Fontsource, bundled by Vite. That means no
request to a third-party service, the same look on every system, and tabular
figures. Rejected: the system font stack. It downloads nothing, but its face and
figure widths differ from system to system.

## How to verify

Tests:

1. `/` shows the asset list page inside the layout, under a header with the
   app's name and the toggle.
2. `/assets/AAPL` shows the detail page headed `AAPL`, and `/assets/BRK.B` shows
   `BRK.B`.
3. An unknown address, such as `/no-such-page`, shows "Page not found" with a
   link to the asset list.
4. On the detail page, the app's name in the header leads to the asset list.
5. A page that throws shows "Something went wrong" inside the layout.
6. The theme:
   - with nothing saved, a dark device setting gives the dark theme and a light
     one gives light, and the theme follows a change of the device's setting
     while the app is open;
   - the toggle switches the theme and saves the choice, and its name says which
     theme it switches to;
   - a saved choice wins over the device's setting, and later device changes are
     ignored;
   - an invalid saved value is ignored;
   - when localStorage throws, the toggle still switches the theme, with no
     error.

In the browser:

1. `/`, `/assets/AAPL` and `/no-such-page` each show the layout and their page.
   Reloading `/assets/AAPL` opens the same page.
2. The theme follows an emulated light or dark device setting. The toggle
   switches the theme, and the choice survives a reload. A dark theme loads dark,
   with no flash of light.
3. At 375px wide, the header fits and there is no horizontal scrolling.
4. Text is set in Inter.
5. No console errors and no failed requests, the favicon included.

`pnpm check` passes.
