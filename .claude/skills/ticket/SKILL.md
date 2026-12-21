---
name: ticket
description: Work on a ticket described in the prompt. Analyzes the task, explains the problem in plain words and proposes solution options. After the user picks one — a separate worktree with its own branch → the plan written down, as a stage document when the ticket is a roadmap stage → the user's go → implementation by an Opus agent (xhigh) → checks → review and an architecture check by separate agents → fixes → browser check by a Sonnet agent when possible → report. After approval — commit, push and PR (without origin — commit only). Use on "/ticket" or when the user asks to take, do or implement a ticket or task described in the message.
---

# Ticket → worktree → PR

The ticket is the prompt text: what the user wrote after `/ticket`, plus attachments
(screenshots, logs). Clarifications given during the conversation are part of the
ticket too. No description — ask what needs to be done.

Talk to the user in the language they write in. Code, comments, commits and PRs
follow `AGENTS.md`.

Work happens in a separate worktree on its own branch, unless the user explicitly
says to work somewhere else. Don't touch the main copy: the user may be working in
it.

## Role of the main session — tech lead

The main session leads the work instead of doing it. Its job is to analyze the
ticket and plan the logic and architecture (§1), write the plan down (§2a), write
briefs for agents, check their reports and decide what to do with findings. Only the
implementation agent writes code and runs the checks (§3); the review and the
architecture check only read (§4); only the check agent tests in the browser
(§4a). The main session keeps git (worktree, commit, PR), starting the app from the
worktree for the check, and the report to the user.

**The plan doesn't fit the code — report it, don't work around it.** A rule for
every agent. If the chosen option or the architecture from §1 doesn't work (a
consumer was missed, the data is shaped differently, a workaround is needed), the
agent stops and comes back with a description of the problem. Hacks are not a
solution:

- escaping the type system: casts to an untyped value, comments that silence type
  or compiler errors;
- disabled linter rules;
- tests fitted to the result;
- home-made queues, retries, timers, caches and wrappers where the framework or
  library already does this.

On such a report the main session fixes the plan — and the stage document, if there
is one — and gives a new brief. If what the user chose has to change — that's a
blocker.

The cycle has three stops, all mandatory:

1. **Choosing the option** (or a "yes" if there is only one). Until the user
   answers, change nothing and write nothing.
2. **The go for implementation**, after the plan is written down (§2a). Choosing
   the option is not the go: no agent starts until the user says so.
3. **Approving the result.** Until the user says so — no commits, pushes or PRs.

Between the stops, work proceeds without questions. The exception is real blockers:
the ticket is unclear, a new dependency or an env-file change is needed, checks fail
for reasons unrelated to the change, the chosen option doesn't fit the code.

## 0 · Checks before starting

These are blockers: report and stop, don't work around them. Commands run from the
root of the main copy.

1. **A base exists**: `git rev-parse --verify main`. No commits in `main` — nothing
   to create a worktree from.
2. **Remote**: `git remote get-url origin`.
   - `origin` exists. `gh auth status`: if `gh` isn't authenticated, the user logs
     in themselves (`gh auth login`) — those are their credentials. Then
     `git fetch origin` and `git rev-list --left-right --count origin/main...main`.
     If `main` has unpushed commits, they'll end up in the PR: ask whether to push
     `main` first or base on `origin/main` without them.
   - No `origin`. The base is `main`; the final step (§6) is a commit without push
     or PR.
3. **The ticket isn't about another branch**: `git worktree list`. If the ticket's
   code lives only in another branch (not `main`), base on it and ask which branch
   the PR should target.

## 1 · Analyze and explain → STOP

### Ticket type

First determine the type — the analysis path depends on it:

- **Bug** — the app behaves differently from what was intended. Task: find the real
  cause and propose how to remove it.
- **Feature** — the needed behavior doesn't exist yet, or the intended behavior
  changes. Task: design how it will work.

The type is the first line of the analysis. If it's unclear whether it's a bug or
intended — check `docs/PRODUCT.md` and the other project docs (`docs/`, README); no
answer there — ask. A bug
that can only be fixed with new behavior goes the feature path, but the cause is
still named.

**Roadmap stage.** A feature ticket may be a stage of `docs/ROADMAP.md`. Then the
stage's section sets the frame: "Done when" is what the ticket delivers, "Not in
this ticket" is what it leaves out, and the stages under "Depends on" must already
be in the base — if one isn't, say so and stop. The analysis designs inside this
frame; changing the frame is the user's decision.

### Common to both types

- read `docs/PRODUCT.md` and the sections of `docs/ARCHITECTURE.md` that the table
  in `AGENTS.md`, "Project Docs", names for the ticket's area: what the app should
  do and the rules the code doesn't show;
- find the code for the ticket and walk the whole execution path — through the
  frontend and the backend if the ticket touches both;
- check that the ticket is **still relevant** on the current code: it may already be
  done, or the description may disagree with the code;
- don't guess. If the ticket doesn't make clear what's wanted — state the possible
  readings and ask.

### Bug: the real cause

The ticket describes a symptom, not a fix. The cause counts as found when all of
these hold:

1. **The path is traced from action to symptom** — through the code, across all
   layers (UI, request, backend handler, database), into library sources if needed
   (`AGENTS.md`, "Root cause depth").
2. **The point of failure is named** — the place where the state *first* becomes
   wrong, not where it becomes visible.
3. **The cause explains the whole symptom** — every example in the ticket, including
   "sometimes" and "only for me".
4. **Other explanations are checked** — what else could produce this symptom and why
   it isn't that.
5. **It's clear why the broken code was written** — what behavior it holds and what
   must not be lost in the fix (`AGENTS.md`, "Preserve behavior").
6. **Neighbors are checked** — whether other consumers of this code have the same
   bug.

If the cause can't be proven from the code (it depends on data, environment, time) —
say so: "hypothesis", and what's missing to verify it. Don't present a hypothesis as
fact.

The solution removes the cause. Working around the symptom is acceptable only as a
separate option, marked as leaving the cause in place.

### Feature: architecture

First — what already exists: entities, endpoints, screens, components and modules to
build on. Then design four parts:

1. **Data and contract** — which entities and fields appear or change; database
   schema and migrations; API: endpoints, requests, responses, errors; types shared
   between the frontend and the backend; access rights.
2. **Modules and files** — where the code lives on the frontend and the backend, what
   is reused, which new files and why. On the frontend — the layer and the slice of
   each new file, decided by what the code is for under the project's architecture
   rules, not by which imports the linter lets through.
3. **Behavior and states** — the scenario step by step; screen states (empty,
   loading, error); edge cases: empty and large data, network and server errors,
   permissions and roles.
4. **Breakdown into steps** — implementation order; for a large feature — what goes
   into a separate PR or ticket.

Design exactly for the ticket: no mechanisms "for the future". A part where nothing
changes gets one line: "unchanged".

### Options

As many options as really exist, usually 1–3. They must differ in substance:
behavior for the person, design, or cost. Don't invent a weak option to fill the
count.

For each: what changes for the person, what we risk, how big the change is (which
layers: frontend, backend, database). One is recommended, with the reason.

If there's only one option — show it and say in one line what else was considered
and why it was dropped. The stop is still mandatory.

### Message to the user

Short and clear, in two layers. The top one reads without the bottom one: the
decision is made from it.

**Layer 1 — plain words**, no function or file names, no longer than a screen:

- First line — type and gist: "Bug: …" or "Feature: …".
- **Problem.** Bug — what the person sees, on a concrete step-by-step example: what
  they did, what they expected, what they got. Feature — what can't be done now and
  what should become possible, on the same kind of example.
- **Cause** (bug) — in what order the app makes decisions and at which step it goes
  wrong. **How it will work** (feature) — what appears, where, and what happens to
  the data. 2–4 sentences.
- **Options** — per the section above.

**Layer 2 — technical block**, below a divider, as lists. Function and type names
and links to files with line numbers — only here.

- Bug: execution path as a chain → point of failure → rejected explanations →
  neighbors with the same bug → key files.
- Feature: the four architecture parts for the recommended option (for the others —
  only the differences) → open questions → key files.

If the ticket is no longer relevant, say so and stop there.

**Stop and wait for the choice.** The user may propose their own option or ask
again — that's normal. Answer questions until a decision is made.

## 2 · Worktree with a branch

Right after the option is chosen. If the user said to work somewhere else, skip
this section: that place is the working folder wherever the text below says
"worktree". Slug — Latin letters, 2–4 words from the ticket;
`fix/` for a bug, `feat/` for new behavior. The base comes from §0: `origin/main`,
`main` or another branch. Commands run from the root of the main copy.

```bash
git worktree add --no-track -b <fix|feat>/<slug> .claude/worktrees/<slug> <base>
```

Then — what isn't in git:

- **Env files** of the main copy — as symlinks. They are found automatically; new
  ones need no change to the skill:

  ```bash
  wt=.claude/worktrees/<slug>
  git ls-files --others --ignored --exclude-standard --directory | grep -E '(^|/)\.env[^/]*$' |
    while read -r f; do ln -s "$PWD/$f" "$wt/$f"; done
  ```

- **Dependencies** — install them in the worktree with the same command as in the
  main copy: from the lock file, the command from the README or project scripts.
  Don't add new ones.

Last — `git -C "$wt" status --short`: the output must be empty. `.claude/worktrees/`
is excluded in `.gitignore`, and git already ignores the env files: they were found
precisely as ignored files. If `status` shows anything — don't go on until the
output is empty: otherwise extra files end up in the commit.

The env files are shared with the main copy. So a ticket that needs an env-file
change is a blocker: ask, don't edit.

## 2a · The plan written down → STOP

Right after the worktree is ready, the main session writes the plan down and stops
for the go.

**Roadmap stage — the stage document.** The roadmap keeps a short section per
stage; the details go into `docs/stages/<NN>-<slug>.md` in the worktree: `<NN>` is
the stage's number from the roadmap, two digits, `<slug>` its name in Latin letters
(`07-asset-list.md`). A stage split into several tickets keeps its number, and its
parts are numbered under it (`08.1-asset-page.md`, `08.2-price-chart.md`); later
stages are not renumbered. In the stage's section of the roadmap the main session
adds one line, `Details: [stages/07-asset-list.md](stages/07-asset-list.md)`, and
changes nothing else there: if "Done when" or the stage's boundaries turn out to be
wrong, that goes to the user in the report (§5).

The document is short: the important points and the implementation decisions that
were made explicitly, nothing else.

- **Scope** — the behavior step by step, screen states, edge cases;
- **Not in this stage** — and which stage covers it, if any;
- **Decisions** — the chosen option and why; data and contract; where the code
  lives, by module, and on the frontend by layer and slice; rejected options — one
  line each, with the reason. A decision takes 2–3 lines;
- **How to verify** — the examples from §1: the tests and the browser check follow
  them.

No estimates, no tables of numbers, no repeats of `docs/ARCHITECTURE.md`. Only the
current state: when a decision changes, rewrite it in place — no history of
changes, no log of the work. No retelling of the code: file lists and function
names go into the briefs as key files, not here.

A decision that outlives the stage — a change to the contract, the data flow or the
project structure — goes into `docs/ARCHITECTURE.md` as well, in the same ticket.

The agents work from this document: the briefs in §3, §4 and §4a point to it
instead of retelling the option and the architecture.

**Any other ticket — no document.** The plan is the chosen option: what changes and
where, in a short message. The commit body records it (§6).

**Stop and wait for the go.** Show the stage document, or the plan, and wait.
Changes from the user go into it first.

## 3 · Implementation by an agent

After the go (§2a). Agent: `Agent`, `subagent_type: general-purpose`,
`model: opus`, `effort: xhigh`. It starts from scratch, so the brief must be self-contained:

- the ticket — the prompt text and the clarifications, verbatim;
- **the chosen option**. For a roadmap stage — the path to the stage document
  (§2a): read it first, it holds the option, the architecture and the examples to
  verify. Otherwise — the option in detail: what should change and how to verify it
  on the examples from §1;
- the technical block from §1: for a bug — the cause and the point of failure, for a
  feature without a stage document — the architecture; key files with line numbers
  in every case;
- the sections of `docs/ARCHITECTURE.md` that cover the change, by name: the agent
  reads only those (`AGENTS.md`, "Project Docs"), so a rule from a section left out
  doesn't reach it;
- **the working folder** — the absolute path to the worktree: work only there;
- rules: follow `AGENTS.md`; don't commit, stash or switch branches; don't run dev
  servers, builds, deploys, or migrations against the real database; don't install
  new dependencies or edit env files — if needed, come back with a question; don't
  edit the docs in `docs/` — the main session keeps them; if they don't fit the
  code, that's the rule below;
- code comments in English, even when the ticket and the brief are in another
  language;
- the rule "The plan doesn't fit the code" from the top of this file — into the
  brief in full, with the list of hacks: the agent doesn't read this file;
- for a frontend change — the layer and the slice of each new file, from §1;
- tests: one test per example from §1;
- the order: first finish the whole task, tests included, and run nothing while
  writing — no tests, no type check, no linter. Then run the checks ("Checks"
  below). Then fix what they show. This order holds for a bug too: that its test
  fails without the fix is shown by mutation at the checks, not by a run before the
  fix;
- the agent's report: what changed and why, the list of files, the check numbers,
  and which docs in `docs/` the change makes outdated.

**Multi-step ticket.** Each step of the breakdown (§1) gets a new implementation
agent with a short brief: the ticket, the chosen option (or the stage document), the
technical block and the previous step's report. Don't continue a single agent: its
context grows with every step and is re-read each time. Only the last step's agent
runs the checks, and the review covers all the steps at once.

While the agent works, tell the user in one line what's going on and wait for the
notification. Don't do the same work in parallel and don't read its output file.

### Checks — after the implementation, and after every fix

When the task is finished, the implementation agent runs, with the project's
commands (`AGENTS.md`, scripts, README), for each affected part — the frontend and
the backend:

- the formatter and the linter with autofix on the changed files, the type check,
  the full test suite. Separate pre-existing errors from ours;
- "the test fails without the fix" — by mutation, only for the key tests (one per
  example from §1): revert the fix, confirm the test fails, restore the fix.

On failure the same agent fixes it, rerunning only what failed plus the type check.
The report is the check numbers.

After the fixes that §4 and §4a bring, the same agent (`SendMessage`) runs the
checks again: the fix first, then the checks.

## 4 · Review and architecture check by agents

After the checks pass. Two agents that only read, started in one message so they
run in parallel: `subagent_type: general-purpose`, `model: opus`, `effort: xhigh`
each. The architecture check runs only when the ticket touched the frontend.

### Review

Brief:

- the ticket; for a roadmap stage — the stage document (§2a); otherwise the chosen
  option, the examples from §1 and, for a feature, the architecture from the
  technical block of §1;
- the sections of `docs/ARCHITECTURE.md` that cover the change, by name, the same
  as in §3: the change is checked against them;
- the ticket's diff: `git -C <worktree> diff HEAD` and new files from
  `git -C <worktree> status --short` (before the commit, `HEAD` is the base);
- change nothing and run nothing: the checks have already run;
- look for bugs and regressions: all consumers of the changed code, edge cases,
  compliance with `AGENTS.md`; whether every example from §1 has a test;
- if the change touches both the frontend and the backend — the contract matches on
  both sides (fields, types, error codes), and the frontend handles backend errors;
- compare the change with the chosen option, and for a feature — with the
  architecture from §1 as well (for a roadmap stage — with the stage document):
  what was chosen is done, and nothing beyond it. Extra mechanisms, flags and "just
  in case" abstractions are findings. Hacks from the rule "The plan doesn't fit the
  code" are too; the list of hacks goes into the brief. Where the code and the stage
  document disagree, that's a finding too: one of them is wrong;
- could it be simpler: fewer places changed, the logic in another place, or
  rewriting a piece entirely;
- the report contains only verified findings, most serious first: a bug — with a
  concrete failure scenario, a deviation from the option — with what exactly is
  extra or wrong. Plus at most 2–3 simplifications.

### Architecture check — when the frontend changed

This agent checks one thing: that the frontend code follows the architecture the
project chose. The reviewer does not do this for it. Brief:

- the project's frontend architecture rules, to read in full: in `AGENTS.md`, the
  sections on the frontend's architecture and its file structure, and in
  `docs/ARCHITECTURE.md`, the section with the decisions on the slices;
- the ticket's diff and new files, as for the reviewer; for a roadmap stage — where
  the stage document puts the code;
- change nothing and run nothing;
- for every new, moved or changed frontend file:
  - the layer and the slice — by what the code is for, answered with the rules'
    own questions. Imports that pass the linter prove nothing: code can import
    correctly and still sit in the wrong layer;
  - the slice holds only what its layer may hold;
  - the imports follow the layers' direction and go through each slice's public
    API;
  - the file's place inside the slice;
- the report contains only verified findings: the file, the rule it breaks and
  where the code belongs. No findings — say so in one line.

### Handling findings

The same for both agents:

- verify each one yourself in the code; an agent's report is an opinion, not a
  fact;
- send confirmed ones to the implementation agent (`SendMessage`, load it via
  `ToolSearch`): it has the context. Even small things go through it;
- if you disagree with a finding — don't apply it and explain why in the report;
- a finding outside the diff, when the same thing exists elsewhere (a rule extracted
  into a shared function is still written out inline in a neighboring file; a
  document now says something different; the same bug next door), — don't silently
  leave it "out of scope". Ask the user in the report whether to fix that place too,
  and explain why: what's there now, what the risk of leaving it is (the rule gets
  changed in one place and forgotten in the other), and what the fix costs (lines,
  whether behavior changes). Without a "yes", don't fix it.

## 4a · Browser check — when possible

The check comes after §4, its fixes and their checks, before the report.
It doesn't replace tests: it shows that the change works in the live app. A change
with no visible effect in the browser — skip this step and say so in the report.

The browser is the one built into the Claude app (tools `mcp__Claude_Browser__*`),
not the user's own browser.

### Preparation — done by the main session

1. **What to start.** If the ticket touched only the frontend — the frontend from the
   worktree is enough; the backend can be the main copy's, if it's running. If the
   backend is touched — start both from the worktree: the main copy's frontend talks
   to the main copy's backend.
2. **Ports** — free ones, not those the main copy uses (check that nothing listens on
   them). Set the ports and the backend address for the frontend via environment
   variables in the start command — in this repo `BACKEND_PORT` and
   `FRONTEND_PORT`; don't edit env files. If the frontend can't be
   pointed at the worktree's backend without changing code or env files — skip the
   check and put the reason in the report.
3. **Migrations.** The env files are shared, so the database is shared with the main
   copy too. Don't apply the ticket's migration without the user's "yes": otherwise
   the main copy ends up on someone else's schema. No "yes" — skip the check.
4. **Start** — with the commands from the README or project scripts, as background
   processes from the worktree folders. Wait until the server responds at its
   address. If it doesn't come up — skip the check; the reason and the error text go
   into the report.
5. **The ticket's servers run until the final step (§6).** Re-checks after fixes use
   the same servers (restart a backend that doesn't reload on its own), and the user
   can open the app themselves. Stop only what was started here, by process id.

### Check agent

`Agent`, `subagent_type: general-purpose`, `model: sonnet`. Set the model
explicitly: without it the agent inherits the main session's model, and the check is
hundreds of "read the page → click" steps that eat the usage limit on a larger
model. Brief:

- the ticket's frontend address. Work in your own new tab (`tabs_create`), don't
  touch other tabs, close yours at the end;
- the scenarios from §1 (for a roadmap stage — "How to verify" in the stage
  document) in the app's terms: where to go, what to click and what should happen
  under the chosen option;
- read the page as text (`read_page`, `find`, `get_page_text`); screenshots — for
  layout and what text doesn't show;
- open only the ticket app's addresses, don't go to other sites;
- if a sign-in or sign-up page opens — **stop** and return "sign-in needed". Don't
  sign up or sign in yourself;
- data: create and change only what the scenario needs. Name new items `Test …` so
  the user can tell them apart, and list them in the report. The database is shared
  with the main copy: don't touch other data;
- after each scenario — console errors and failed requests (`read_console_messages`,
  `read_network_requests`);
- a scenario tied to a time of day or a date that can't be reached now — don't fake
  it, record it as unverified;
- if the change seems not to have applied — reload the page; if that doesn't help,
  it's not a "doesn't work" verdict but a note in the report;
- no browser tools — report that right away, don't work around it;
- report: for each scenario — steps, what was expected, what was seen, result
  (works / doesn't work / couldn't check and why); console and network errors; the
  list of created `Test` items.

If the agent returned "sign-in needed" — ask the user to sign in to the app in the
built-in browser at the ticket's address, then repeat the check.

If something doesn't work in the app — it's a finding. To the implementation agent
for a fix, then "Checks" from §3 and a repeat of this step.

## 5 · Report → STOP

Before the report — the docs (`AGENTS.md`, "Project Docs"), for every ticket, bugs
included. The main session checks them against what was built, using the
implementation agent's list of outdated docs:

- `docs/ARCHITECTURE.md` — fix it now, in the worktree;
- the stage document, for a roadmap stage — decisions that changed during
  implementation and review are rewritten in place (§2a);
- `docs/PRODUCT.md` and `docs/ROADMAP.md` — don't change them: a change they need
  goes into the report as a question. After a "yes" it's made in the worktree and
  committed with the ticket.

One message in plain words, in the same order as §1:

1. What was done — on the same examples from §1.
2. What the review and the architecture check found and what became of it.
   Findings outside the diff (§4) — as
   the question "fix this place too?" with the reason, not a line "deliberately left
   alone".
3. Checks: numbers for tests, type check, linter and formatter.
4. Browser (§4a): which scenarios were checked and what the app shows; what wasn't
   checked and why; console and network errors; created `Test` items. If the check
   was skipped — why, and how to check it yourself.
5. Branch, worktree path, files as links — the stage document first, if there is
   one. Changes `docs/PRODUCT.md` or `docs/ROADMAP.md` need — as a question, with
   the reason. The ticket app's address, if the servers from §4a are running — to
   open it yourself.
6. What happens after approval: commit, branch push and PR — or only a commit if
   there's no `origin`. The approval is the permission to send the code out
   (`AGENTS.md`, "External Services").

**Stop and wait for approval.** Changes from the user → the stage document, if there
is one → back to the implementation agent → checks → a new report. The approval
applies to this ticket, not to the next ones.

## 6 · Commit and PR — after approval

1. `git -C <worktree> status --short`: only the ticket's files in the worktree —
   the changes in `docs/` count as the ticket's files. Don't commit stray files
   (agent drafts, logs) — remove them or ask.
2. Commit to the ticket's branch per `AGENTS.md`, in English. The type
   matches the branch prefix (§2): `fix(scope): …` for a bug, `feat(scope): …` for
   a feature. The body:
   - bug — the cause and how the fix removes it: the commit is the only record of
     it;
   - roadmap stage — one line, `Details: docs/stages/<NN>-<slug>.md`: the why is
     there;
   - other feature — the why, if the subject doesn't show it; otherwise no body.

   At the end — the commit attribution line from the session's system reminder.
3. `origin` exists:

   ```bash
   git -C <worktree> push -u origin <branch>
   gh pr create --base <base> --head <branch> --title "<commit subject>" --body "<body>"
   ```

   Body: bug — what was broken → why → what changed; feature — what becomes
   possible, with the link to the stage document if there is one. Then what the
   review found. At the end — the PR attribution line from the session's system
   reminder.

   No `origin` — stop at the commit and name the branch: the user does the merge.

The commit and the PR describe the change in your own words. Private things from the
prompt — links to internal systems, user data, logs with keys — don't go there:
everyone with access to the repo sees the PR.

After the commit and PR — stop the ticket's servers from §4a, by process id.

Merging is the user's decision. Don't remove the worktree: the PR may still need
fixes. `git worktree remove .claude/worktrees/<slug>` — when the user asks.
