# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Kopiyka** (Копійка) — web client of an expense tracker. A user sends a photo / screenshot / PDF of a receipt to a Telegram bot (or uploads it here), the backend recognizes it and creates an expense with line items. This app shows expenses, uploads receipts and renders the analytics dashboard.

- Backend: `../backend.kopiyka` (FastAPI). Its `openapi.json` is the API contract.
- Task tracker: Jira project **KOP** — https://specter-service.atlassian.net/jira/software/projects/KOP/boards/37. Connect through the Atlassian MCP (cloudId `specter-service.atlassian.net`). Frontend work is epic **KOP-9** (KOP-49…KOP-54), frontend deploy is KOP-56. **Read the ticket before implementing**: it has the spec and acceptance criteria. Change a ticket's status only after the user approves.
- Git: finished work goes straight into `develop`, one commit per ticket with the Jira key in the message, no pull requests; releases `develop → main`.
- User-facing text is in Ukrainian.

## Local data without a bot

```bash
(cd ../backend.kopiyka && uv run python -m app.scripts.seed_demo)   # demo data + one-time login link
(cd ../backend.kopiyka && uv run uvicorn app.main:app --reload)     # API on :8000
```

`npm run login` does both steps of logging in: seeds if needed and opens a fresh link in the browser.

Open the printed `http://localhost:4200/auth/callback?token=…` link to log in. It works once, for 5 minutes; run the script again for a new one.

## Stack

Angular 22 (standalone, zoneless, signals) · TypeScript strict · SCSS · Angular Material + CDK · ng-openapi-gen · Vitest · angular-eslint · Prettier. Node 22 (`.nvmrc`; Angular 22 does not run on Node 20).

## Commands

```bash
nvm use
npm start              # dev server on :4200, API at http://localhost:8000
npm run build          # production build
npm test               # unit tests, watch mode
npm run test:ci        # unit tests once, with coverage
npm run lint
npm run format
npm run api:generate   # regenerate the client from ../backend.kopiyka/openapi.json
```

## Architecture

```
src/app/core/            app-wide singletons: auth, layout shell, theme, title strategy
src/app/core/api/generated/   generated client — never edit by hand
src/app/features/<name>/ one lazy-loaded feature per route, with its own <name>.routes.ts
src/app/shared/ui/       reusable presentational components, no API calls
src/styles/_tokens.scss  design tokens, the only place with raw colours
src/environments/        apiBaseUrl, telegramBotName
```

- `/login` and `/auth/callback` render outside the shell; everything else is a child of `core/layout/shell.ts`.
- Charts: ECharts, lazy-loaded through `features/dashboard/chart.ts`. Money formatting and timezone-aware dates live in `core/format/` — use them instead of `Intl` or `Date` math in components.
- `features` may import from `core` and `shared`, never from another feature.

## Code conventions

- Standalone components, `OnPush`, `inject()`, `input()` / `output()` / `model()`, built-in control flow (`@if`, `@for` with `track`). No NgModules, no `*ngIf`, no `ngClass` / `ngStyle`.
- State in signals and `computed`; RxJS for async streams only. Load data with `resource` / `rxResource` or services, clean up with `takeUntilDestroyed`.
- Functional guards and interceptors. Route params and data come in as inputs (`withComponentInputBinding`).
- Talk to the backend only through the generated client, wrapped in feature services. API errors have the shape `{"error": {"code", "message", "details"}}`.
- **Money arrives as a string** (`NUMERIC(12,2)`) with an ISO currency code. Never do float arithmetic on it; sums and aggregates come from the backend. Timestamps are UTC, display them in the user's timezone.
- No `any`, no disabled lint rules without a reason.

## Tests

Every piece of functionality has tests, error paths included. Spec files sit next to the code (`foo.spec.ts`), Vitest + TestBed, HTTP mocked with `HttpTestingController`. Test behaviour through the DOM and public API. Before committing: `npm run lint && npm run test:ci && npm run build`.

## Design

Minimal and quiet, derived from the app icon (a receipt under a mint scan line on graphite). It must not look like a generic AI-generated dashboard.

- Colours only through the CSS variables in `_tokens.scss`; every screen works in light and dark.
- One accent: mint `--accent`. Amber `--warn` for warnings, `--danger` for errors. No gradients, glassmorphism, glow, emoji icons or heavy shadows.
- Separate content with whitespace and 1px lines (dashed = receipt tear line) before reaching for cards. Don't wrap everything in cards.
- Onest for text, JetBrains Mono with tabular figures (`.num`) for money, dates and codes.
- Icons are 1.6px stroke SVGs from `shared/ui/icon.ts`. Angular Material is for behaviour-heavy controls (menus, dialogs, datepickers, form fields), themed through the tokens.
- Mobile first-class: sidebar on desktop, bottom nav under 768px.
