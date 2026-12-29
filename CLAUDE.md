@AGENTS.md

# Elephant step monitor — vet PWA

A progressive web app for the veterinarians at the National Elephant Institute (NEI), Lampang, Thailand, to remotely check the **step count** of each elephant in a camp, mostly at night when nobody is watching. A neck collar sends data; this app turns it into step counts and flags elephants that need a look.

- **Users:** NEI vets. Mostly iPhone, some iPad, using the app installed to the Home Screen (iOS Safari standalone mode, iOS 16.4+).
- **Scope:** step count only. Temperature, heart rate and SpO₂ are out of scope until step tracking is complete and proven useful. Do not add UI for them.
- **Steps are the number the vets see.** Collars send GPS for now, so steps are estimated from distance in `src/lib/domain/steps.ts`. That formula is a placeholder a teammate will replace; keep the conversion in that one file and never show distance instead of steps.
- **Backend:** collars post to `/api/telemetry`, stored in Postgres when `DATABASE_URL` is set. Without it the app serves deterministic **sample data**. Build every screen against the API contract in `docs/spec.md`, so both work.
- **Where the elephants are is sensitive.** Never return coordinates from an API or show them on a screen, and keep real locations out of this public repo: there is no sign-in yet.

## Read before building

- `docs/spec.md` — screens, behaviour, alert rules, data model and API contract. **The source of truth.**
- `docs/TELEMETRY.md` — how collars send data, database setup, tables.
- `docs/reference/figma/*.png` — the wireframe frames (iPhone 390×844, iPad 1180×820) and the component sheet. Match the layout, spacing and hierarchy.
- `docs/reference/lofi-prototype.html` — a working single-file prototype of the whole app. Use it as the reference for behaviour, the rules engine (`metrics()`), the mock data generator (`buildHerd()`), chart drawing and edge cases. Port logic from it; don't copy its string-built HTML.
- `docs/reference/prototype-screens/*.png` — the prototype's states that the wireframe doesn't show (week/month charts, offline, no movement, new collar, sheets).
- `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md` — the Next.js 16 PWA guide (manifest, service worker, web push).

## Stack and layout

- Next.js 16 App Router, React 19, TypeScript (strict), Tailwind CSS v4. Node 24 in CI.
- Design tokens: the 13 Figma color variables, as CSS custom properties exposed through Tailwind `@theme` in `src/app/globals.css`. Use the tokens, never raw hex values in components.
- Font: the system font stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, system-ui, sans-serif`). The wireframe uses Inter only because Figma has no SF Pro.
- Charts: hand-written SVG components, as in the prototype. No chart library.
- Suggested structure (create it as you need it):
  - `src/app/` — routes and API route handlers (`src/app/api/...`)
  - `src/lib/domain/` — types, metrics and the alert rules engine. Pure functions, no React, no I/O. Fully unit-tested.
  - `src/lib/mock/` — the seeded dummy-data generator
  - `src/lib/db/` — Postgres connection and schema; `testDb.ts` runs the real SQL in tests (PGlite)
  - `src/lib/telemetry/` — storing collar batches
  - `src/lib/store/` — per-browser settings and read state behind an interface
  - `src/components/` — UI components, named after the Figma components (ElephantRow, StatusPill, TabBar, AlertRow, SettingsRow, StatTile, FilterChips, Button)
- Time: step data is bucketed by **clock hour in camp time, Asia/Bangkok (UTC+7)**. Store and send timestamps as ISO 8601 UTC; convert only for bucketing and display. Never rely on the server's or the browser's local time zone.

## Commands

```bash
npm ci               # install
npm run dev          # dev server on :3000
npm run lint         # ESLint
npm run typecheck    # next typegen + tsc --noEmit
npm test             # unit tests (Vitest)
npm run simulate     # post made-up collar data to a local server with a database
npm run build        # production build
```

## Rules for every change

- One issue → one branch → one PR. Keep PRs small enough to review on a phone.
- Before you finish: `npm run lint`, `npm run typecheck`, `npm test` (if tests exist) and `npm run build` must all pass. Fix failures; don't disable rules or skip tests to get green.
- Domain logic (`src/lib/domain`) needs unit tests for every rule and edge case you touch: offline collar, new collar with < 7 days of data, no movement, night hours, midnight rollover.
- iOS first: tap targets ≥ 44 px, respect `env(safe-area-inset-*)`, no hover-only interactions, no layout that needs a mouse. Test layouts at 390 px wide and at the iPad split width (≥ 768 px shows the sidebar + detail pane).
- Every screen needs loading, empty and error states, and must still show the last data when the network is down.
- Don't add a runtime dependency without saying why in the PR description. Prefer the platform and what's already installed.
- Never commit secrets or `.env` files. Never edit `.github/workflows/` unless the issue asks for it.
- Placeholder data stays obviously placeholder ("Elephant 03", "Camp name", "Tag #003"). Don't invent real elephant names, NEI staff or camp names.
- In the PR description: what changed, how to check it on the preview (which screen, which state, what to tap), and anything left open.
- If the issue is ambiguous or conflicts with `docs/spec.md`, say so in your comment and pick the option closest to the spec rather than guessing silently.

## Current state of the repo

All screens in `docs/spec.md` §3 are built, installable and work offline. Real data flows: GPS fixes → metres per hour (`domain/distance.ts`) → steps (`domain/steps.ts`, placeholder) → alert rules (`domain/metrics.ts`).

Not built yet: stored alert history, web push, sign-in, Thai.
