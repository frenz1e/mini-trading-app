# Mini Trading App — Architecture

How the app is built, in what the code alone doesn't show: the rules that hold
across folders and packages, and why they were chosen. Fields and types of the
contract live in the schemas in `shared`.

## Packages

- `frontend` — the web app.
- `backend` — the simulated market service.
- `shared` — the contract between them: the schemas both sides import.

`frontend` and `backend` import `shared`; `shared` imports neither of them, and
`frontend` and `backend` never import each other. Neither lists the other as a
dependency, so pnpm's isolated `node_modules` leaves such an import
unresolvable; no lint rule is needed for it.

### `shared` is a source package

- `shared` exports its TypeScript sources and has no build of its own. Each
  consumer compiles it with its own tool: Vite in the frontend, tsx and tsdown
  in the backend.
- Inside `shared` only relative imports are used. A consumer compiles the files
  of `shared` with its own settings, so an `@/` there would point into the
  consumer's `src`. ESLint forbids `@/` and imports of `shared` itself inside
  it.
- From outside, `shared` is imported by its package name.

Why: no build order and no stale `dist` in development. A pre-built `shared`
library was rejected because it needs a watch build next to every dev server.

## Development and production

- Development runs TypeScript: Vite serves the frontend; the backend runs under
  `tsx watch`, started from its own package so that tsx uses the backend's
  tsconfig.
- Production runs JavaScript: Vite builds the frontend; tsdown bundles the
  backend into `backend/dist/server.js`, which runs with `node dist/server.js`.
- The bundle inlines `shared` and keeps every other package external, resolved
  from `backend/node_modules` at run time. So every runtime dependency of
  `shared` is a dependency of `backend` too, with one version for both through
  the pnpm catalog. tsdown's `deps.onlyBundle: []` fails the build when a
  package from `node_modules` would end up in the bundle instead.
- tsdown is pinned to an exact version while it is 0.x.

Why: production must not execute TypeScript. Rejected:

- Node's type stripping in production: it still runs TypeScript.
- `tsc` builds into `dist`: a build order across packages, and `shared` would
  need a build of its own.
- Turborepo or Nx: a task runner for three packages that pnpm already runs.

## HTTP between the frontend and the backend

- HTTP routes live under `/api`. The frontend calls them by relative addresses.
  In development the Vite dev server proxies `/api` to the backend, so there is
  no CORS; in production the frontend and the API must share one origin, for
  example behind a reverse proxy.
- A route's response schema is its shared Zod schema converted with
  `z.toJSONSchema` to draft-07, the draft Fastify's serializer takes; Zod's
  default, draft 2020-12, names definitions and tuples differently. Fastify
  serializes the reply by the schema and drops unknown fields, but does not
  validate it: handlers are held to the shared types at compile time.
- The frontend parses every response with its shared schema; a response that
  does not match is an error.
- Ports come from the environment, one variable per port: `BACKEND_PORT` and
  `BACKEND_HOST` for the backend, `FRONTEND_PORT` for the frontend, whose `/api`
  proxy follows `BACKEND_PORT`. Why: a second copy of the app, such as a
  ticket's worktree, runs next to the first.

## The `@/` alias

`@/` points to `src/` in `frontend` and in `backend`, never in `shared`.

- In `backend` it is defined once, in tsconfig `paths`: tsc, tsx and tsdown
  read it, and so does Vitest through Vite's own `resolve.tsconfigPaths`.
- In `frontend` it is defined twice, and the two must agree: tsconfig `paths`
  for tsc, and `resolve.alias` in `vite.config.ts` for Vite and Vitest, where
  shadcn expects it.

## Toolchain

- TypeScript 6.0, not 7: typescript-eslint, which the type-aware lint rules
  need, supports TypeScript below 6.1. Upgrade the two together.
- `strict` and `isolatedModules` in every package: Vite, tsx and tsdown compile
  one file at a time, without types. Types are checked by `tsc --noEmit` in
  each package.
- Node 24 is pinned by `.nvmrc` and `engines`; `.npmrc` sets `engine-strict`,
  because pnpm 9 otherwise only warns when the project's own `engines` does not
  match.

## Frontend: feature folders

Code in `frontend/src/` is grouped by feature:

- `features/<name>/` — everything one feature needs, laid out as "File
  Structure" in `AGENTS.md` describes. Its `index.ts` is its public API.
- `components/`, `hooks/`, `lib/` — code used by more than one feature: UI
  components (shadcn adds its own to `components/ui`), hooks, utilities and
  clients.
- `app/` — the router and the providers.

Code starts inside its feature and moves to `components/`, `hooks/` or `lib/`
once a second feature needs it.

Import rules, checked by ESLint's `no-restricted-imports`:

- `components/`, `hooks/` and `lib/` never import from `features/`;
- a feature is imported only through its `index.ts`, from every folder, `app/`
  included;
- `app/` may import any folder.

Imports between top-level folders go through `@/`; relative imports stay inside
one folder, and inside one feature in `features/`. `no-restricted-imports` sees
import strings, not files, so this is what makes the rules checkable: a
relative path that climbs out of its folder is an error.

Why feature folders:

- Strict Feature-Sliced Design was rejected: for two screens its layers are
  ceremony, and deciding whether something is a feature, an entity or a widget
  is ambiguous. It would also move shadcn away from its default folders.
- Folders per route were rejected: the watchlist and the live prices are used on
  both screens.
- Folders per file type (`components/`, `hooks/`, `services/` for everything)
  were rejected: they spread one feature's code over the whole project.

## Backend: the domain apart from the transport

- The domain — the price simulation — doesn't import Fastify or Socket.IO. HTTP
  and the socket depend on the domain, never the other way round.
- The market data source is the one interface. The simulator implements it; a
  real market data provider could replace it, and tests use it to substitute
  the data.
- No use-case classes, repositories, DTO mappers or DI container: there is no
  database and no external service, so they would add layers without a payoff.

Why: full Clean Architecture was rejected for the same reason as the last point.
The part of it kept here — a domain that knows nothing about the transport — is
what keeps the price simulation testable on its own.
