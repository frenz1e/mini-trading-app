# Stage 1 · Foundation

The environment the later stages build on: a pnpm workspace with `frontend`,
`backend` and `shared`, one command to start the app, one command to run all
checks, and a smoke check that the three packages work together in
development and in a production build.

The AI setup and the docs were committed before any code (`179c856`).

## Scope

- Three packages in a pnpm workspace, named `frontend`, `backend` and
  `shared`.
- `pnpm dev` starts the whole app: the frontend's Vite dev server and the
  backend under `tsx watch`, run from the backend package so that tsx uses the
  backend's tsconfig. `shared` is read from its sources.
- `pnpm build` builds for production: Vite builds the frontend; tsdown builds
  the backend into `backend/dist/server.js`, which runs with
  `node dist/server.js`.
- `pnpm check` runs every check and fails if any fails: formatting, lint,
  type check, tests and both builds.
- The backend answers `GET /api/health` with `200 { "status": "ok" }`.
- The frontend shows an empty page with one line, the backend status:
  - "checking" while the request is in flight, TanStack Query's default
    retries included: when the backend does not answer, "unavailable" comes
    after about 7 seconds;
  - "available" when the health route answers with a body that matches the
    schema;
  - "unavailable" when the request fails, the status is not 2xx, or the body
    does not match the schema.
- `pnpm install` refuses to run on a Node outside the pinned range.

## Not in this stage

- The contract schemas: Stage 2 · Contract.
- The look, the layout, the screen addresses, React Router, Tailwind and
  shadcn: Stage 3 · Visual base. It replaces the smoke page and removes the
  status line.
- The price simulation, the market API and the socket: Stages 4–6.
- The screens and the watchlist: Stages 7–9.
- Running the checks on every push: Stage 11 · Delivery.
- Serving the built frontend in production, and deployment: no stage covers
  it. The frontend calls the API by the relative address `/api`, so in
  production the frontend and the API share one origin, for example behind a
  reverse proxy.

## Decisions

### Development runs TypeScript, production runs JavaScript

- Development: Vite serves the frontend; tsx runs the backend in watch mode.
  Nothing is compiled ahead of time.
- Production: Vite builds the frontend; tsdown bundles the backend into one
  JavaScript file. Production never executes TypeScript.
- tsdown is pinned to an exact version: it is still 0.x. tsup is no longer
  maintained.

### `shared` is an internal source package

- It exports its TypeScript sources and is never built on its own. Each
  consumer compiles it with its own tool: Vite in the frontend, tsx and
  tsdown in the backend.
- Inside `shared` only relative imports are used. Its code is compiled by
  the consumer, so an `@/` inside it would resolve to the consumer's `src`.
- From outside it is imported by its package name, `shared`.

### The backend bundle

- tsdown inlines `shared` (`deps.alwaysBundle: ['shared']`); every other
  package stays external and is resolved from `backend/node_modules` at run
  time.
- `deps.onlyBundle: []` makes the build fail if any package from
  `node_modules` ends up in the bundle.
- So a runtime dependency of `shared` (now `zod`) is also a dependency of
  `backend`, with one version for both through the pnpm catalog. Without it,
  the inlined code of `shared` would import a package that
  `node dist/server.js` cannot find.

### The health route uses the schema at run time

- The health route's response schema is the shared schema converted with
  Zod's own `z.toJSONSchema`; Fastify serializes the reply by it.
- The conversion targets draft-07: Fastify's serializer takes Draft 7, and
  Zod's default, draft 2020-12, names definitions and tuples differently.
- Fastify serializes by the schema but does not validate the reply; the
  handler's result is held to the shared type at compile time.
- Why: a type-only import is erased by the build, `shared` would not enter
  the bundle, and the bundling check would prove nothing.
- How the backend enforces the contract in general is for Contract and
  Market API to decide; they may replace this, for example with a Zod type
  provider.

### Frontend

- The status line is a small `health` feature. TanStack Query fetches
  `/api/health`; the response is parsed with the shared schema.
- `app/` holds the root page and the providers.
- The Vite dev server proxies `/api` to the backend, so the frontend uses
  relative addresses and needs no CORS.

### TypeScript

- `strict` and `isolatedModules` in every package, `moduleResolution:
  bundler`; types are checked with `tsc --noEmit` in each package.
- TypeScript 6.0, not 7: typescript-eslint, needed for type-aware lint
  rules, supports TypeScript below 6.1.

### The `@/` alias

- `@/` points to `src/` in `frontend` and in `backend`.
- In the backend the alias is defined once, in tsconfig `paths`: tsc, tsx
  and tsdown read it, and so does Vitest through Vite's own
  `resolve.tsconfigPaths`.
- In the frontend tsconfig `paths` serves tsc, and `resolve.alias` in
  `vite.config.ts` serves Vite and Vitest; shadcn expects it there.
- In the frontend, imports between top-level folders go through `@/`, and
  relative imports stay inside one folder. ESLint's `no-restricted-imports`
  checks import strings, not files, so this is what lets it enforce the
  folder boundaries from `ARCHITECTURE.md`.

### Tooling

- Node 24: `.nvmrc` holds `24`; `engines.node` is `^24.15.0`, the lowest
  version that jsdom and tsdown support. `.npmrc` sets `engine-strict`:
  without it pnpm 9 only warns when the project's own `engines` does not
  match.
- pnpm 9.15.4 through `packageManager`.
- Vitest for every package, `shared` included, one run with a project per
  package; frontend tests run in jsdom with Testing Library.
- ESLint: typescript-eslint strict type-checked rules, React hooks and
  React refresh rules, Prettier compatibility, the import boundaries; in
  `shared`, `@/` imports and imports of `shared` itself are forbidden.
- `frontend` and `backend` never import each other because neither depends
  on the other: pnpm's isolated `node_modules` leaves such an import
  unresolvable, so no lint rule is needed for it.
- Prettier formats code and configuration, not Markdown: the docs are
  written by hand.
- Ports come from the environment, one variable per port, so a second copy
  of the app can run next to the first: `BACKEND_PORT` (3000) and
  `BACKEND_HOST` (localhost) for the backend, `FRONTEND_PORT` (5173) for the
  frontend, whose `/api` proxy targets `BACKEND_PORT`.
- The backend server closes on SIGINT and SIGTERM.

### Rejected

- Running TypeScript in production through Node's type stripping: production
  must run JavaScript.
- tsx in development plus `tsc` builds into `dist`: tsdown bundles `shared`
  and the backend in one step, with no build order.
- A pre-built `shared` library: it needs a watch build in development and
  its `dist` goes stale.
- Turborepo or Nx: a task runner for three packages that pnpm already runs.
- Jest: Vitest shares Vite's configuration and alias.
- TypeScript 7: typescript-eslint does not support it yet.
- `vite-tsconfig-paths` and `tsc-alias`: every tool reads the alias itself.

## How to verify

1. `pnpm install` works on Node 24.15 or later and refuses on an older Node.
2. `pnpm dev` starts both; the frontend shows "available". A frontend whose
   `/api` proxy points to a port where nothing listens shows "unavailable"
   after the retries.
3. Backend test: `GET /api/health` answers 200 with a body that passes the
   shared schema.
4. Frontend tests: the status line shows "available" for a valid body and
   "unavailable" for a failed request, a non-2xx status and an invalid body.
5. The `@/` alias resolves in every tool: tsx (the development backend
   answers the health route), tsdown (the build succeeds; `dist` contains
   neither `@/` nor an import of `shared`), Vitest (the backend test
   imports `@/app`; the frontend's root page test renders `App`, which
   imports `@/features/health`), tsc (the type check passes) and Vite (the
   frontend runs in development and builds).
6. After `pnpm build`, `node dist/server.js` in `backend` answers
   `GET /api/health` with `{ "status": "ok" }`.
7. Removing `zod` from the backend's dependencies makes the backend build
   fail. Checked once, not committed.
8. An import from `lib/` into `features/` in the frontend fails lint.
   Checked once, not committed.
9. `pnpm check` passes.
