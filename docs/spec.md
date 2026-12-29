# Vet PWA — product spec (step count)

Status: v0.3 · Dec 2026 · derived from the Figma wireframe (`docs/reference/figma/`) and the working lo-fi prototype (`docs/reference/lofi-prototype.html`).
Names, numbers and the camp name are placeholders. Items marked **[confirm]** are draft decisions waiting for the NEI vets.

---

## 1. Why

At NEI, elephants and mahouts sleep in separate places, so nobody watches the elephants overnight. Vets have no baseline for normal activity and rest, and early signs of illness (unusual lying down, restlessness, not moving) go unrecorded. A neck collar counts steps; this app lets a vet see each elephant's steps against its own normal and get alerted when something looks off.

## 2. Users and devices

- NEI veterinarians (primary). Mahouts may get read-only access later **[confirm]**.
- iPhone first, iPad second. Installed to the Home Screen and run in standalone mode. iOS web push needs iOS 16.4+ and an installed app.
- Often on weak mobile data in the field: the app must open fast and show the last data it has when offline.

## 3. Screens

Reference images are in `docs/reference/figma/`. The prototype implements all of them; open the HTML file in a browser to click through.

### 3.1 Install guide (`1-install-guide.png`)
- Shown on first open in a browser tab (not in standalone mode). Skipped automatically when launched from the Home Screen.
- Three numbered steps: tap Share → "Add to Home Screen" → open from the Home Screen. The hint at the bottom points at where the Share button is (bottom toolbar on iPhone, top bar on iPad); on non-iOS browsers, explain the browser's own install option.
- Buttons: "I've added it, continue" (primary) and "Continue in browser" (secondary). Re-openable from Settings.

### 3.2 Herd list (`2-herd-list.png`) — start screen
- Top bar: camp selector (sheet) and "Updated N min ago" (most recent sync across the camp's collars).
- Title "Elephants", search field (name, tag or collar ID, live filtering).
- Filter chips with live counts: All · Needs attention · Offline.
- Sort control: needs attention (default) · name · most steps · fewest steps. "Needs attention" order: low activity first (largest shortfall first), then offline, then normal; ties by name.
- Elephant row: avatar placeholder, name, tag (plus "last sync 3 h ago" when offline, plus "Only N days of data" for a new collar), status pill, steps today (large, no caption for online collars), and a 24-hour sparkline. An offline row shows the steps as of the last sync and "as of HH:MM" instead of the sparkline.
- Empty states: no match for the search; no elephants for the filter; camp with no collars.

### 3.3 Elephant detail (`3-elephant-detail.png`)
- Nav bar: back ("‹ Elephants"), name, "Tag | Collar ID", and a "···" menu (Mark as checked, Collar details).
- Status banner (only one, in this priority): Collar offline (neutral, dashed) → No movement (alert) → Low activity (alert) → Baseline building, day N of 7 (info) → none.
- Steps today, large, with "7-day average at this time: X (±N%)" and "Updated N min ago". Offline: "steps as of HH:MM".
- Segmented control Day / Week / Month.
  - **Day:** steps per clock hour 00–24, today as solid bars, the 7-day hourly average as dashed outline bars, night (18:00–06:00) shaded, a "Now" line. Tap a bar to show its value and the average. Offline: a dashed "Last sync" line; no bars after it.
  - **Week:** daily totals for the last 6 days plus today so far (lighter), a dashed average line, value labels.
  - **Month:** same for the last 30 days; date labels weekly.
- Stat tiles (3). Day: Active time, Longest rest, Last step. Week/Month: Daily average, Lowest day, Days below baseline.
- Collar card: "Collar ID · Battery N% · Synced N min ago · Signal good" → Collar details sheet (battery, last sync, signal, firmware). Leave out what the collar does not report: today that is everything but the last sync.
- Activity last 24h: 24 cells ending with the current hour; active / resting / no data; labels "HH:00 yesterday" … "Now".

### 3.4 Alerts (`4-alerts.png`)
- Title, "Mark all read", segmented Unread (n) / All.
- Grouped Today / Yesterday / Earlier. Row: icon (! for alerts, ✓ for recoveries), title "Low activity: Elephant 03", detail ("43% below the 7-day average"), time, unread dot.
- Tapping a row marks it read and opens the elephant. The tab-bar badge shows the unread count.

### 3.5 Settings (`5-settings.png`)
- Camp (sheet). Alert rules: the three rules from §5, each with a switch and a tappable threshold (sheet with options). Notifications: push on/off, quiet hours. General: language (English; Thai placeholder **[confirm]**), install guide, about.
- Footnote: push on iPhone/iPad needs the app on the Home Screen.

### 3.6 iPad split view (`6-ipad-split-view.png`)
- At ≥ 768 px wide: a 340 px sidebar (the herd list, or Alerts/Settings when that tab is active, with the tab bar at its bottom) beside a detail pane that always shows the selected elephant. The selected row is outlined. The first elephant needing attention is selected by default.

### 3.7 Shared components (`7-components.png`)
Status pill (Normal / Low activity / Offline), Elephant row (3 states), Tab bar (3 states, alert badge), Filter chips, Alert row (unread / read), Settings row (value / toggle), Stat tile, Button (primary / secondary).

### 3.8 Design tokens (Figma variables)

| Token | Hex | Use |
|---|---|---|
| `ink` | `#222222` | primary text |
| `dark` | `#444444` | primary buttons, active tab, selected chip |
| `muted` | `#777777` | secondary text |
| `line-strong` | `#9a9a9a` | outlines, dashed average bars, axis |
| `line` | `#d0d0d0` | card borders, dividers, resting cells |
| `bar` | `#8a8a8a` | chart bars, active cells |
| `night` | `#f1f1f1` | night shading, no-data cells |
| `surface` | `#f4f4f4` | search field, segmented control, offline pill |
| `surface-alt` | `#fafafa` | tab bar |
| `bg` | `#ffffff` | page and cards |
| `alert-bg` | `#ffe8d6` | low-activity pill and banner |
| `alert-line` | `#e8590c` | alert borders, badge, unread dot |
| `alert-text` | `#b34700` | alert text |

Radii: cards 12, banners 10, segmented 9/7, pills 11, buttons 12, chips 15. Spacing: 16 px page padding, 10–12 px between cards.

## 4. Data model

All times are ISO 8601 UTC on the wire. Step data is bucketed by clock hour in **Asia/Bangkok** time.

```ts
type Status = "normal" | "low" | "offline";
type Signal = "good" | "fair" | "none";

interface Camp { id: string; name: string; collarCount: number }

interface Elephant {
  id: string;            // "03"
  name: string;          // "Elephant 03"
  tag: string;           // "Tag #003"
  campId: string;
  collar: { id: string; battery: number | null; signal: Signal | null; lastSyncAt: string; firmware: string | null };
  firstDataDate: string; // YYYY-MM-DD, camp date of the first full day of data
}

// Steps per clock hour, camp time. null = no data for that hour. The hour of the
// last sync holds the steps up to then.
interface DaySteps { elephantId: string; date: string /* YYYY-MM-DD */; hours: (number | null)[] /* length 24 */ }

interface RuleSettings {
  noMovement:    { enabled: boolean; hours: number };   // default true, 2
  belowBaseline: { enabled: boolean; pct: number };     // default true, 40
  collarOffline: { enabled: boolean; hours: number };   // default true, 3
}

type AlertType = "no_movement" | "below_baseline" | "collar_offline" | "recovered" | "back_online";
interface Alert {
  id: string;            // stable: `${type}-${elephantId}-${date}`
  type: AlertType;
  elephantId: string;
  at: string;            // when the rule fired
  title: string;         // "Low activity: Elephant 03"
  detail: string;        // "43% below the 7-day average"
  readAt: string | null;
}
```

### 4.1 Steps from GPS

The app shows steps, but the collars send GPS fixes for now (docs/TELEMETRY.md). First, distance per clock hour is worked out from the fixes in `src/lib/domain/distance.ts`:

1. **Thin:** take the median position of each 5-minute window. This absorbs stray fixes and gives the same result whether a collar reports every second or every 5 minutes.
2. **Ignore wobble:** a GPS position drifts by several metres around a sleeping elephant. A move counts only once the elephant is 25 m from where it last settled.
3. **Drop jumps:** faster than 4 m/s (14 km/h) over 5 minutes is a GPS error or a truck, not walking.
4. **Don't guess:** fixes more than 90 minutes apart are not joined. Hours without data are unknown, not zero.
5. **Split** each move over the clock hours it spans, in camp time.

In simulation (GPS error 5-10 m, one fix a minute), adding up the raw fixes credits a motionless elephant with 170-340 m an hour; these rules give 0-30 m. Walking at 0.9 km/h or more comes out 0-3% low, slow grazing (0.24 km/h) 16-20% low. **[confirm]** all thresholds with a real collar left lying still for a few hours.

Then steps = distance ÷ **1.8 m**, the stride of a slowly walking Asian elephant. This is a **placeholder** in `src/lib/domain/steps.ts`, the only place that converts to steps, so the real step logic can replace it there. Steps are worked out on reading and never stored, so a better formula corrects past days too. **[confirm]** what counts as one step: a stride is a full cycle of one foot, and counting both front feet would double the number.

GPS cannot see movement on the spot: shifting weight, swaying, or walking within about 25 m, for example on a chain. A step count can.

## 5. Alert rules (draft **[confirm]**)

Evaluated per elephant at time `now`, using only data up to the collar's last sync.

1. **Collar offline** — no sync for ≥ `collarOffline.hours`. Status `offline`. Suppresses the no-movement rule.
2. **No movement** — ≥ `noMovement.hours` since the last hour with at least 30 steps (fewer is GPS wobble). Looks back 14 days; an elephant that has not moved in all that time stays flagged. Status `low`.
3. **Below baseline** — steps so far today < (100 − `pct`)% of the collar's own 7-day average up to the same time of day (the average for the current hour is pro-rated). Hours without data today are left out of both sides. Only evaluated once that average reaches 800 steps (avoids night-time noise) and only with a baseline. Status `low`. Not raised when no-movement already fired for the same elephant that day.
4. **Recovered / back online** — informational alerts when a condition clears.
- Status priority: offline > low > normal.
- The baseline is the 7 most recent days with data for at least 20 of 24 hours, going back at most 14 days, so one bad day does not reset it. Days with less show as "not enough data" in the charts.
- An elephant with < 7 such days is in **baseline building**: no below-baseline alerts, no average bars, banner "day N of 7".
- Derived numbers (prototype assumptions **[confirm]**): an hour with < 150 steps counts as resting; active time = Σ min(1, steps/2400) hours; longest rest = longest run of resting hours in the last 24.

The rules live in `src/lib/domain/metrics.ts`. They started as a port of `metrics()` in `docs/reference/lofi-prototype.html`.

## 6. API

Next.js route handlers under `src/app/api/`, all dynamic with `Cache-Control: no-store`. Types are in `src/lib/api/types.ts` and shared with the client. Response building is in pure functions in `src/lib/api/`; the route files are thin wrappers.

```ts
interface Settings {
  campId: string;                                   // default "camp-1"
  rules: RuleSettings;                              // defaults in §4
  notifications: { push: boolean; quietHours: "off" | "22:00-06:00" | "23:00-05:00" };
  language: "en" | "th";
  demoTime: "live" | "14:02";                       // default "14:02"; sample data only
}
interface HerdRow {
  id: string; name: string; tag: string; collarId: string;
  status: Status; stepsToday: number; deltaPct: number | null;
  baselineDay: number | null; lastSyncAt: string; minutesSinceSync: number;
  sparkline: (number | null)[];                     // 24 values, from Evaluation.cells
}
interface HerdResponse { now: string; demo: boolean; camp: Camp; updatedAt: string | null;
  counts: { all: number; attention: number; offline: number }; rows: HerdRow[] }
interface ElephantResponse { now: string; demo: boolean; elephant: Elephant; evaluation: Evaluation; rules: RuleSettings }
interface AlertItem extends Alert { elephantName: string }
interface AlertsResponse { now: string; demo: boolean; unreadCount: number; alerts: AlertItem[] }
```

- `updatedAt` is the latest sync among collars that aren't offline. `attention` counts status `low`. `rows` are unsorted: the client sorts and filters.
- `alerts` are newest first: today's alerts from every elephant's evaluation plus the historical alerts, with `readAt` filled in from the store. `unreadCount` counts all unread alerts of the camp, whatever `filter` is.
- `Evaluation` (see `src/lib/domain/metrics.ts`) covers the day, week and month: `todayHours`, `avgHours`, `cells`, `week`, `month`, stat-tile values and the rule states. There is no `range` parameter.

**Which time is "now".** A valid `at` (ISO 8601 with an offset, e.g. `2026-12-06T14:02:00+07:00`) wins; an invalid one returns 400. Otherwise, with sample data and `settings.demoTime` at `"14:02"`, now is today's camp date at 14:02 camp time, so the scenarios below always show. Otherwise it is the real time. Every response carries the `now` it used and `demo` (true when the data is made up, because no database is connected). The client computes "N min ago" against this `now`, never the device clock.

| Method | Path | Result |
|---|---|---|
| GET | `/api/camps` | `Camp[]` |
| GET | `/api/camps/:campId/herd?at=` | `HerdResponse`; unknown camp 404; "Second camp" has no rows |
| GET | `/api/elephants/:id?at=` | `ElephantResponse`; unknown id 404 |
| GET | `/api/alerts?campId=&filter=unread\|all&at=` | `AlertsResponse` (`campId` defaults to the settings' camp, `filter` to `unread`) |
| POST | `/api/alerts/:id/read` | 204 |
| POST | `/api/alerts/read-all?campId=` | 204 |
| POST | `/api/elephants/:id/checked` | 204 (marks that elephant's alerts read) |
| POST | `/api/telemetry` | 202 with counts. GPS fixes from the collars; needs the API key. See docs/TELEMETRY.md |
| GET / PUT | `/api/settings` | `Settings`. PUT takes a partial object, rejects unknown keys and out-of-range values with 400, and returns the merged settings. |

Settings limits (assumptions **[confirm]**): no-movement 1–12 h, below-baseline 10–90 %, collar-offline 1–24 h.

- **Two sources:** with `DATABASE_URL` set, the screens show the collars' data from Postgres (docs/TELEMETRY.md). Without it they show the sample data below. `src/lib/data` picks the source; nothing else knows there are two.
- **Per person:** read state and settings are per-browser cookies behind the `Store` interface in `src/lib/store` (read ids older than 31 days are pruned; invalid cookies fall back to defaults).
- **Sample data:** a seeded generator (port of `buildHerd()` from the prototype): 12 elephants, 30 days of hourly steps from a diurnal profile with day-to-day and hour-to-hour jitter. It must reproduce these scenarios at 14:02 camp time:
  - 03 low activity from 09:00 · 11 no steps since 08:00 · 07 offline since 10:40, battery 12% · 12 new collar with 2 days of history · 05 had low activity yesterday and recovered · the rest normal.
- **Not stored yet:** past alerts. With real data, an alert is only listed while its condition holds, so one that fired and cleared overnight is gone by morning.

## 7. PWA requirements

- Web app manifest (`app/manifest.ts`): name, short name, `display: standalone`, theme/background colors from the tokens, icons incl. a 180×180 Apple touch icon. Placeholder icon until there's a logo.
- `apple-mobile-web-app-capable`, status bar style, `viewport-fit=cover` with safe-area padding.
- Service worker: cache the app shell and the last API responses so the app opens offline and shows "Last updated …".
- Web push (later issue): VAPID keys, subscribe from Settings after install, send when a rule fires, respect quiet hours.

## 8. Out of scope for now

Sign-in and roles, Thai translation, notes on an elephant, temperature / heart rate / SpO₂, multi-camp analytics.

## 9. Open questions for the vets

1. Night: elephants lie down for hours. Does no-movement need a longer window at night, or a separate recumbency rule?
2. Baseline: the collar's own 7-day average, or also a camp-wide or manual baseline?
3. Alert lifecycle: auto-resolve, stay until checked, or expire at the end of the day?
4. Do mahouts get alerts (in Thai), or only vets?
5. Are elephants tethered overnight? GPS cannot tell pacing on a chain from standing still, so no-movement would fire for every tethered elephant, every night.
6. Should "Mark as checked" record an outcome (seen fine / treated / escalated) or a note?
