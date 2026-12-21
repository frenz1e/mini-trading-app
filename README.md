# Mini Trading App

A real-time market tracking application featuring the S&P 100 stocks, interactive price charts and a persistent watchlist.

The backend simulates market activity with at least 5 price updates per second per asset and a year of historical data.

## Getting Started

Requires Node.js 24.15+ (24.x) and pnpm 9.

```bash
nvm use
corepack enable
pnpm install
pnpm dev
```

Open [http://localhost:5173](http://localhost:5173).

- `pnpm check` — formatting, linting, type checking, tests and production build.
- `pnpm test` — run the test suite.

## Architecture

A TypeScript monorepo managed with pnpm workspaces.

| Package    | Responsibility                                           | Stack                                |
| ---------- | -------------------------------------------------------- | ------------------------------------ |
| `frontend` | UI, server state and live market data                    | React, Vite, TanStack Query, Zustand |
| `backend`  | Market simulation, historical data and live streaming    | Node.js, Fastify, Socket.IO          |
| `shared`   | API contracts, runtime validation and candle aggregation | TypeScript, Zod                      |

The frontend follows a simplified Feature-Sliced Design with architectural boundaries enforced by ESLint.

The backend separates market simulation from HTTP and WebSocket transport, allowing the data source to be replaced independently.

## Engineering Highlights

### Real-time updates

The client processes every valid tick but batches updates to price cells at most once every 300 ms. This decouples rendering frequency from the incoming tick rate while preserving every tick for the chart.

### Rendering performance

Both the asset list and watchlist are virtualized. Only mounted items subscribe to live prices, and price changes re-render individual price cells.

Automated tests verify rendering isolation and check virtualization with 1,000 assets in each list.

### WebSocket subscriptions

A single connection per browser tab handles shared, deduplicated subscriptions. The client batches subscription changes and automatically restores active subscriptions after reconnecting.

### Chart consistency

The chart subscribes to live prices before requesting historical data. It buffers incoming ticks while the request is in flight and applies only those newer than the snapshot. This preserves the closing price of any candle that ends during the request.

Both frontend and backend use the same OHLC aggregation logic. After a disconnect, the client invalidates cached history and reloads the active period once ticks resume.

## Development Workflow

I worked with AI from the first step, defining product requirements, evaluating architectural options and breaking the project into stages with dependencies and acceptance criteria.

I built a custom [`/ticket`](.claude/skills/ticket/SKILL.md) skill to coordinate multiple AI agents.

1. **Planning** — I evaluated the proposed trade-offs, chose an approach and approved a written plan.
2. **Implementation** — a dedicated agent implemented the change in an isolated Git worktree and ran automated checks.
3. **Review and verification** — separate agents reviewed the code, checked architectural consistency and tested user flows in the browser.
4. **Approval** — I reviewed the results and approved the changes before each pull request.

I kept the architecture documentation in sync with the code so later sessions could build on earlier decisions.

## Documentation

- [Product requirements and tech stack](docs/PRODUCT.md)
- [Architecture and trade-offs](docs/ARCHITECTURE.md)
- [Development roadmap](docs/ROADMAP.md)
- [Implementation plans and verification scenarios](docs/stages)
- [Engineering guidelines](AGENTS.md)
