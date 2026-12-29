// View-model helpers for the elephant detail screen (Day view). Pure: all
// times come from the API response's `now` and the Evaluation, never a clock.
// Reference: bannerHTML(), compareText(), hourChartSVG(), tilesHTML(),
// collarCard(), stripCard() in docs/reference/lofi-prototype.html.

import type { ActivityCell, Evaluation } from "./metrics";
import { formatDuration } from "./metrics";
import { MS_HOUR, campDate, campHour, campInstant, formatCampTime, type Instant } from "./time";
import type { Elephant } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

/** 1234 -> "1,234". Fixed locale so server and browser agree. */
export const formatSteps = (n: number): string => Math.round(n).toLocaleString("en-US");

const signed = (pct: number) => `${pct >= 0 ? "+" : "−"}${Math.abs(Math.round(pct))}%`;

/** "just now" / "N min ago" / "N h ago" / "N d ago". */
export function agoText(minutes: number): string {
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${Math.round(minutes)} min ago`;
  const h = Math.floor(minutes / 60);
  return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
}

export type BannerKind = "offline" | "no_movement" | "low" | "building";
export interface Banner {
  kind: BannerKind;
  title: string;
  text: string;
}

/** The one banner to show, in priority order, or null. */
export function pickBanner(ev: Evaluation, elephant: Elephant): Banner | null {
  if (ev.rules.collarOffline.triggered) {
    return {
      kind: "offline",
      title: "Collar offline",
      text: `No data since ${formatCampTime(ev.lastSyncAt)} (${formatDuration(ev.minutesSinceSync)}).${
        elephant.collar.battery === null ? "" : ` Battery was ${elephant.collar.battery}% at the last sync.`
      }`,
    };
  }
  if (ev.rules.noMovement.triggered && ev.lastStepAt !== null && ev.minutesSinceStep !== null) {
    return {
      kind: "no_movement",
      title: "No movement",
      text: `No steps recorded since ${formatCampTime(ev.lastStepAt)} (${formatDuration(ev.minutesSinceStep)}).`,
    };
  }
  if (ev.rules.belowBaseline.triggered) {
    return {
      kind: "low",
      title: "Low activity",
      text: `Steps are ${Math.round(-(ev.deltaPct ?? 0))}% below the 7-day average for this time of day.`,
    };
  }
  if (ev.baselineBuilding) {
    return {
      kind: "building",
      title: `Baseline building — day ${ev.baselineDay ?? 1} of 7`,
      text: "The 7-day comparison and low-activity alerts start once this collar has a week of data.",
    };
  }
  return null;
}

/** Line under the big number, before "· Updated …". */
export function compareText(ev: Evaluation): string {
  if (ev.avgToNow === null) return "No 7-day average yet";
  if (ev.rules.collarOffline.triggered) {
    return `Compared to the same time on other days: ${ev.deltaPct === null ? "—" : signed(ev.deltaPct)}`;
  }
  const pct = ev.deltaPct === null ? "" : ` (${signed(ev.deltaPct)})`;
  return `7-day average at this time: ${formatSteps(ev.avgToNow)}${pct}`;
}

export const updatedText = (ev: Evaluation): string => `Updated ${agoText(ev.minutesSinceSync)}`;

/** "steps today", or "steps as of HH:MM" when the collar is offline. */
export const stepsLabel = (ev: Evaluation): string =>
  ev.rules.collarOffline.triggered ? `steps as of ${formatCampTime(ev.lastSyncAt)}` : "steps today";

export interface Tile {
  label: string;
  value: string;
}

/** The three Day-view stat tiles. */
export function dayTiles(ev: Evaluation): Tile[] {
  const offline = ev.rules.collarOffline.triggered;
  let last = "—";
  if (offline) last = "offline";
  else if (ev.lastStepAt !== null && ev.minutesSinceStep !== null) {
    last = ev.minutesSinceStep < 60 ? agoText(ev.minutesSinceStep) : formatCampTime(ev.lastStepAt);
  }
  return [
    { label: "Active time", value: offline ? "—" : `${ev.activeHours.toFixed(1)} h` },
    { label: "Longest rest", value: ev.longestRestHours > 0 ? `${ev.longestRestHours} h` : "—" },
    { label: "Last step", value: last },
  ];
}

/** Tooltip for the bar of clock hour `hour`: "10:00–11:00 · 341 steps · avg 932". */
export function hourTooltip(
  hour: number,
  today: readonly (number | null)[],
  avg: readonly number[] | null,
): string {
  const v = today[hour];
  return (
    `${pad(hour)}:00–${pad(hour + 1)}:00 · ${v == null ? "no data" : `${formatSteps(v)} steps`}` +
    (avg ? ` · avg ${formatSteps(avg[hour])}` : "")
  );
}

/** One line about the collar. Leaves out what the collar does not report. */
export function collarCardLine(elephant: Elephant, ev: Evaluation): string {
  const { battery, signal } = elephant.collar;
  const parts = ev.rules.collarOffline.triggered
    ? [
        battery !== null && `Battery ${battery}% at last sync`,
        `Last sync ${formatCampTime(ev.lastSyncAt)}`,
        signal !== null && "No signal",
      ]
    : [
        battery !== null && `Battery ${battery}%`,
        `Synced ${agoText(ev.minutesSinceSync)}`,
        signal !== null && `Signal ${signal}`,
      ];
  return parts.filter(Boolean).join(" · ");
}

export function collarRows(elephant: Elephant, ev: Evaluation): { label: string; value: string }[] {
  const offline = ev.rules.collarOffline.triggered;
  const { battery, signal, firmware } = elephant.collar;
  const rows = [
    { label: "Battery", value: battery === null ? null : `${battery}%${offline ? " at last sync" : ""}` },
    { label: "Last sync", value: `${formatCampTime(ev.lastSyncAt)} (${agoText(ev.minutesSinceSync)})` },
    { label: "Signal", value: signal !== null && offline ? "none" : signal },
    { label: "Firmware", value: firmware },
  ];
  return rows.filter((r): r is { label: string; value: string } => r.value !== null);
}

/** Labels under the 24-cell strip. The first cell is yesterday unless it is 23:00 now. */
export function stripLabels(cells: readonly ActivityCell[]): { first: string; last: string } {
  const first = cells[0];
  const last = cells[cells.length - 1];
  const yesterday = first && last && first.hour > last.hour;
  return { first: first ? `${pad(first.hour)}:00${yesterday ? " yesterday" : ""}` : "", last: "Now" };
}

// ---- hourly chart geometry ------------------------------------------------

export const CHART_HEIGHT = 130;
const TOP = 14;
const PLOT = 100;
export const CHART_AXIS_Y = TOP + PLOT;

export interface Bar {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HourChartGeometry {
  width: number;
  slot: number;
  axisY: number;
  top: number;
  plotHeight: number;
  /** One per hour; null where there is no data (e.g. after the last sync). */
  bars: (Bar | null)[];
  /** Dashed outline bars, or null when there is no 7-day average. */
  avgBars: Bar[] | null;
  nightBands: { x: number; width: number }[];
  nowX: number;
  /** Set only when the collar is offline. */
  syncX: number | null;
  ticks: { hour: number; x: number; anchor: "start" | "middle" | "end" }[];
}

/** Fractional camp hour of today (0-24) that `instant` falls on, clamped; yesterday -> 0. */
export function hourOfToday(instant: Instant, now: Instant): number {
  const start = campInstant(campDate(now)).getTime();
  const ms = new Date(instant).getTime();
  return Math.min(24, Math.max(0, (ms - start) / MS_HOUR));
}

export function hourChartGeometry(input: {
  width: number;
  today: readonly (number | null)[];
  avg: readonly number[] | null;
  now: Instant;
  /** Pass the last sync time only when the collar is offline. */
  offlineSyncAt?: Instant | null;
}): HourChartGeometry {
  const { today, avg } = input;
  const width = Math.max(200, input.width);
  const slot = width / 24;
  const barWidth = Math.max(3, slot * 0.68);
  const values = [...today.filter((v): v is number => v != null), ...(avg ?? [])];
  const maxV = Math.max(1, ...values) * 1.08;
  const yOf = (v: number) => CHART_AXIS_Y - (v / maxV) * PLOT;
  const bar = (h: number, v: number, minHeight: number): Bar => {
    const height = Math.max(minHeight, CHART_AXIS_Y - yOf(v));
    return { x: h * slot + (slot - barWidth) / 2, y: CHART_AXIS_Y - height, width: barWidth, height };
  };
  return {
    width,
    slot,
    axisY: CHART_AXIS_Y,
    top: TOP,
    plotHeight: PLOT,
    bars: today.map((v, h) => (v == null ? null : bar(h, v, 1))),
    avgBars: avg ? avg.map((v, h) => bar(h, v, 0)) : null,
    nightBands: [
      { x: 0, width: slot * 6 },
      { x: slot * 18, width: slot * 6 },
    ],
    nowX: campHour(input.now) * slot,
    syncX: input.offlineSyncAt == null ? null : hourOfToday(input.offlineSyncAt, input.now) * slot,
    ticks: [0, 6, 12, 18, 24].map((hour) => ({
      hour,
      x: hour * slot,
      anchor: hour === 0 ? "start" : hour === 24 ? "end" : "middle",
    })),
  };
}
