# Guidelines for TypeScript/React Projects

These rules are for code we write. Code that a library or tool generates or copies into the repository — components added by a CLI, generated clients, scaffolding — keeps the structure it came with: do not reshape it to fit these rules, and do not copy its structure into our own code.

## Project Docs

| Doc | What it holds | Who changes it |
|---|---|---|
| `docs/PRODUCT.md` | What the app does and does not do | The user. Propose a change; do not make it. |
| `docs/ARCHITECTURE.md` | How the system is built now, and why | Whoever changes the code, in the same change. |

Read `docs/PRODUCT.md` when the task changes what the app does.

`docs/ARCHITECTURE.md` holds what the code does not show. Do not read it whole, and do not decide by guess whether you need it: find what you change in the table and read every section it names, in full, before changing code. A change that fits several rows reads them all. If no row fits, read the document's headings and pick by them.

| You change | Read in `docs/ARCHITECTURE.md` |
|---|---|
| Dependencies, the build, tsconfig, lint or format settings, or how packages import each other | "Packages", "Development and production", "The `@/` alias", "Toolchain" |
| An HTTP route, a socket event, a schema in `shared`, or code that calls or serves one | "HTTP and the socket between the frontend and the backend", "The contract": "Addresses", "Errors" |
| Prices, ticks, candles, history or subscriptions, on either side | "The contract": "Values", "Candles", "The current price", "Ticks", "Subscriptions" |
| A frontend slice: adding, moving or splitting one | "Frontend: simplified Feature-Sliced Design" |
| Routes, the layout, the header, navigation or scroll | "Frontend: addresses" |
| Colours, the theme, fonts or the chart's colours | "Frontend: the theme" |
| The live prices, their socket, or a component that shows a price | "Frontend: live prices" |
| The chart or the price history | "Frontend: price history" |
| The star or the watchlist | "Frontend: favourites" |
| Anything in `backend/src` | "Backend: the domain apart from the transport" |

Keep `docs/ARCHITECTURE.md` self-contained. Record intentional behaviour, decisions, rationale, relevant rejected alternatives and rules that span modules. Explain them directly without relying on ticket history. The rules for writing code are in this file, and the document does not repeat them.

The shape of the contract — fields and types — lives in the schemas in `shared`; the document links to them instead of repeating them. No retelling of the code: folder lists, file lists and type definitions stay in the code.

## External Services

- Never send project code, data, logs, or other content to an external service without the user's explicit permission. This includes uploading files, creating gists, issues, or pull requests, posting to chats, and sending feedback or reports.
- Permission to use a skill, plugin, MCP server, or other tool is not permission to send data through it, even when the tool requests or requires it.
- Reading public documentation is fine, but do not put project code or private details into search queries or URLs.

## Working Principles

- **Depth over speed.** Correctness and thoroughness come before speed and brevity. Take as many steps as the problem needs, and do not offer a simple solution to a complex problem. When unsure how a library or API behaves, read its types, docs, or source instead of guessing. Provide the right solution, not the fast one.
- **Right shape.** Depth is for understanding, not for the size of the change. Make the change proportional to the problem — whether that's a one-line fix or a rewrite of the module. When the same logic appears in multiple places, changes span multiple layers, or the task shifts midway, step back and reconsider where the responsibility belongs before proceeding. Finishing the task fully is in scope: update the callers, types, tests, and docs the change affects. Unrelated features and refactors are not — mention them instead.
- **The spec matters more than the current implementation.** If the code diverges from the spec, fix the code or the docs intentionally. Do not shape names and structures around accidental implementation details.
- **Dependencies.** Do not add, remove, or upgrade packages without the user's agreement. Prefer what the project, the language, and the platform already provide; a new dependency for one small function is rarely worth it.

## Fixing Bugs and Errors

- **Preserve behavior.** Do not remove functionality or existing logic to make an error go away — that hides the problem instead of fixing it. Existing code was written for a reason: before changing it, ask what it was trying to accomplish, find the specific flaw, and fix it while preserving the original intent. Never delete code you don't fully understand. Removing code is a valid fix only when you have established that this code is itself the flaw or is dead — and say so.
- **Do not silence the type checker or linter.** No `any`, `as` casts that override the checker, non-null assertions (`!`), `@ts-ignore`/`@ts-expect-error`, or `eslint-disable` to make an error disappear. Fix the types, or narrow `unknown` with runtime checks. If a suppression is truly unavoidable (for example, a broken third-party type), keep it to one line and explain why in a comment.
- **Root cause depth.** Reproduce the problem before fixing it — with a failing test when practical. Do not stop at the first layer: trace the full execution path from the trigger, through the abstraction layers, into library internals if needed. Understand every boundary it crosses (client/server, sync/async, app code/library code). The first fix that comes to mind is usually a band-aid; the correct fix requires understanding the full chain, and the reproduction confirms it.

## Renaming

**Search before renaming.** Text search is not an AST and misses references; use language-server references when available. When renaming or changing the signature of any function, type, variable, or file, search separately for:
- Direct calls and references
- Type-level references (interfaces, generics)
- String literals containing the name
- Import paths, including path aliases, when a file moves or is renamed
- Dynamic imports and `require()` calls
- Re-exports and barrel file entries
- Test files and mocks

Do not assume a single search caught everything. After the change, run the typecheck: it catches most references that text search missed.

## Frontend Architecture

A simplified Feature-Sliced Design. A slice is one folder of `pages/`, `features/` or `entities/`. The decisions made by these rules, with their reasons, are in `docs/ARCHITECTURE.md`, "Frontend: simplified Feature-Sliced Design".

### Which layer

Ask in order. The first yes decides.

1. Does it know nothing of the domain, so that it would work unchanged in an app about something else? → `shared/`.
2. Is it the data, state or rules of one domain concept, or UI that shows or changes that concept's state alone? → `entities/<concept>`.
3. Is it bound to one address: it reads the route's parameters, finds the entity they name, sets the heading or arranges the blocks? → `pages/<screen>`.
4. Does it wrap every page: startup, providers, routes, the layout? → `app/`.
5. Anything else the user sees or does → `features/<capability>`.

The layer follows what the code is for, not its size. A helper is the one case that counts its users: a helper that knows nothing of the domain stays in the slice that uses it until a second slice needs it, and then moves to `shared/`. A domain rule goes to its entity even with one caller.

### What a layer holds

| Layer | Holds | Imports |
|---|---|---|
| `shared/` | Transports, formatting, browser settings. UI without state: props in, events out | Libraries and the contract |
| `entities/` | One concept's requests, cache, store and rules. UI that reads its own store or takes its data as props | `shared/` |
| `features/` | A self-contained block: it loads its data and shows its own loading, error and empty states | `entities/`, `shared/` |
| `pages/` | One route: its parameters and the entity they name, with that lookup's loading, error and "Page not found"; the heading; the arrangement of blocks | `features/`, `entities/`, `shared/` |
| `app/` | Providers, routes and the layout, which places features and entity UI. No product UI of its own | Every layer below |

A page is named after its screen (`asset-list`), a feature after the capability (`price-chart`, `toggle-theme`), an entity after the concept, in the singular (`live-price`).

### Where two layers meet

- **Entity or feature.** Entity UI shows no loading, error or empty state of a request and uses no second entity. Either one makes the block a feature. An entity may take another entity's data as an argument, as in `useCurrentPrice(asset)`: the type is the contract's.
- **Feature or page.** A block that would move to another screen unchanged is a feature. What only its address explains is the page. A screen that is one such block stays a thin page: the heading and the feature.
- **A user's action is not always a feature.** A control over one entity's state is that entity's UI, as `FavoriteToggle` is. A control over state outside the domain is a feature, as `toggle-theme` is, because UI in `shared/` has no state.
- **An entity of its own or a part of another.** A concept is an entity of its own when it has its own address in the API, its own cache or store and its own rules.
- **A query hook in an entity or in a feature.** It lives in the entity that owns the data. When its cache policy and loading exist for one feature, the feature keeps the hook and the entity exports only the request and its rules.

### When the rules collide

- Two slices of one layer need the same code: it moves one layer down, never sideways.
- A feature needs another feature's UI: that UI is not a feature. If it works with one entity, it belongs to that entity; if with several, it goes inside the feature that needs it.
- Two entities need each other: a feature joins them, or they are one entity.

### Imports

- Dependencies follow `app → pages → features → entities → shared`. Imports may skip layers. Slices of one layer do not import each other.
- The only page another page may import is `NotFoundPage`: an unknown route or ticker keeps its address. Navigation tests may import several pages.
- Within a slice, use direct relative imports, never the slice's own `index.ts`. Other slices import through `@/<layer>/<slice>`, whose `index.ts` re-exports only what other slices use. The same holds for `@/shared/theme`. Shared utilities and shadcn components are imported by their file.
- The import `shared` is the workspace package with the API contract. `@/shared` is frontend code.
- ESLint checks these paths, in type imports, re-exports and dynamic imports too. Only tests import from `@/test`, which holds the setup and the helpers several suites use.

## File Structure

Keep concerns in separate files. Inside a slice or a module, code goes where this table puts it. Create a file only when it has content. Files and directories are kebab-case, React components PascalCase.

| File | Contents |
|---|---|
| `components/{name}.tsx` | Every component of a feature or an entity, and the child components of a page. One exported component per file. A visual block — a placeholder, an error block, a row — gets its own file even when one parent uses it. A private component of a single element may stay in its parent's file, unexported. |
| `{name}-page.tsx` | The page's component, at the root of its slice: the only component a slice keeps at its root. A standalone page can be a single file in `pages/`. |
| `hooks/use-{name}.ts` | A custom hook with logic, one per file. A query hook defines its query key and cache policy. Whether to extract a hook at all is decided by "Fewer abstractions, direct code". |
| `api/fetch-{resource}.ts` | An entity's HTTP read, `fetch<Resource>`: it passes the address, the schema and the abort signal to the shared HTTP client. `get*` names are for synchronous reads. |
| `store.ts` | An entity's domain store and its factory. |
| `types.ts` | Types used by more than one file or exported from the directory. A type one file uses stays in that file, and moves here in the change that reuses it. |
| `constants.ts` | Constants shared across files, or a map or configuration large enough to obscure its component. An obvious one-off value stays inline. A value whose name explains a non-obvious rule or keeps related uses in step is a local constant in the file that owns it. |
| `utils.ts` | Pure helpers: no React, no side effects. A trivial expression stays inline. |
| `styles.ts` | Style definitions imported by more than one file. Styles of one component stay in its file. |
| `index.ts` | A slice's public API: re-exports only. No logic, no components, no constants. |
| `{name}.test.ts(x)`, `test-helpers.ts(x)` | Tests and their helpers, next to the code they cover. |

Split a file that exceeds ~300 lines (excluding imports): extract sub-components, hooks and utilities as the table describes.

## Code Simplicity

- **Fewer abstractions, direct code.** Do not create intermediate models, helpers, hooks, or wrappers unless they provide real value: they remove real duplication, encapsulate a non-trivial rule, improve readability, or are used in multiple places. One that merely renames one line or hides an obvious `if` is not needed. If the code can be expressed clearly and directly at the point of use, do that. Prefer simple, readable code in the component over a chain like: model → display model → copy model → render helper → component.
- **Delete trash immediately.** If your change leaves dead types, unused aliases, empty wrappers, intermediate hooks, or meaningless helpers, delete them instead of leaving them "for later".

## Data and UI

The data layer is everything that produces data for components: API clients, stores, selectors, and hooks that load or compute data.

- **The data layer returns data, the UI decides how to show it.** The data layer returns facts, statuses, numbers, flags and raw entities. Text, styling, layout, truncation, labels, visual states and the composition of elements live in the component or next to it.
- **No text and no presentational fields from the data layer.** No `title`, `emptyMessage` or `badgeLabel`, no `muted` or `showChevron`: return a status or a code, and the UI maps it. A behaviour flag is named concretely: `checkoutDisabled`, not `isTappable`.
- **No fields for the component's convenience.** What the UI can derive from existing data is derived in the UI. No view model shaped as a ready-to-render object.
- **Names describe meaning, not appearance, and one fact takes one field.** `orderStatus` and `scheduledAt`, not `badge` and `primaryText`. Two facts the UI or the logic tells apart, such as `paymentCompleted` and `orderDelivered`, are two fields.

## React

- **Derive, don't sync.** Compute values from props and state during render instead of copying them into state and syncing with `useEffect`. Use effects only to synchronize with something outside React — subscriptions, timers, network, browser or native APIs — and clean them up.
- **Declarative render.** The returned JSX states each state as a flat condition, such as `{loading && <Placeholder />}`. Do not build JSX in a variable through `if`/`else` or assign it in branches.
- **Do not define components inside components.** A component declared in another component's body is a new type on every render, so React remounts it and drops its state. Declare it at module level and pass data through props.
- **Stable keys.** List keys come from the data (an `id`), not from the array index, unless the list is static and never reordered.

## Language

Commit messages and code comments are written in English, even when the ticket, the conversation, or the surrounding code are in another language. Product docs and UI copy keep the language they already use. Do not mix languages inside one commit message or one comment block.

This covers `//`, `/* */`, and JSDoc in app code, tests, scripts, and server code alike. When a change touches a comment block that is still in another language, rewrite the whole block in English. Comments in code the change does not touch stay until that code is next edited — no mass rewrite.

## Commits

- Subject: `type(scope): what changed`, imperative mood, no trailing period.
- Body: only when the subject doesn't show why the change was made — the reason, and what the diff doesn't show. No retelling of the diff: no file lists, no "changed X in Y". Wrap at ~72 columns.
- Do not rewrite existing history — amending pushed commits, rebasing shared branches, force-pushing — unless the user asks.

## Before Finishing

Run `nvm use` first: Node is pinned by `.nvmrc`, and pnpm refuses another version. Before reporting the task as done, run:
- `pnpm exec prettier --write` and `pnpm exec eslint --fix` on the changed files only, so unrelated files are not reformatted;
- `pnpm run typecheck`;
- `pnpm exec vitest run` with the paths of the tests relevant to the change.

`pnpm check` runs all of it for the whole repository, with the build.

Fix the failures your change caused. Report failures that existed before, and any check you could not run, instead of claiming everything passes.

Then check the change against `docs/PRODUCT.md` and the sections of `docs/ARCHITECTURE.md` it touches. Update the architecture in the same change, and ask the user about any product change it needs.
