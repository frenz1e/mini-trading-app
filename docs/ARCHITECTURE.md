# Mini Trading App — Architecture

How the app is built, in what the code alone doesn't show: the rules that hold
across folders and packages, and why they were chosen. Fields and types of the
contract live in the schemas in `shared`.

## Packages

- `frontend` — the web app.
- `backend` — the simulated market service.
- `shared` — the contract between them: the schemas both sides import.

`frontend` and `backend` import `shared`; `shared` imports neither of them, and
`frontend` and `backend` never import each other.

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
- a feature imports another feature only through that feature's `index.ts`;
- `app/` may import anything.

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
