// View-model helpers for the Week and Month views of the elephant detail
// screen. Pure. Reference: dayChartSVG() and the Week/Month branch of
// tilesHTML() in docs/reference/lofi-prototype.html.

import { formatSteps, type Tile } from "./detail";
import type { DayTotal } from "./metrics";

export const DAILY_CHART_HEIGHT = 130;
const TOP = 14;
const PLOT = 100;
const AXIS_Y = TOP + PLOT;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** Camp date "2026-12-01" -> "Tue". Calendar maths only, so no time zone is involved. */
export function weekdayOf(date: string): string {
  return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
}

/** "2026-12-01" -> "1 Dec". */
export function dayMonth(date: string): string {
  const [, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** "2026-12-01" -> "Tue 1 Dec". */
export const dayName = (date: string): string => `${weekdayOf(date)} ${dayMonth(date)}`;

export interface DailyBar {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Today's partial bar: lighter, dashed outline. */
  today: boolean;
  /** Week only; null for the Month view. */
  valueLabel: { text: string; x: number; y: number; inside: boolean } | null;
}

export interface DailyChartGeometry {
  width: number;
  height: number;
  slot: number;
  axisY: number;
  top: number;
  plotHeight: number;
  /** One entry per day; null where the day has no data. */
  bars: (DailyBar | null)[];
  /** Dashed baseline stubs for days with no data. */
  stubs: ({ x1: number; x2: number; y: number } | null)[];
  /** Null when there is no average (baseline building). */
  avgLine: { y: number; label: string } | null;
  labels: { index: number; text: string; x: number; anchor: "start" | "middle" | "end" }[];
}

export function dailyChartGeometry(input: {
  width: number;
  days: readonly DayTotal[];
  avg: number | null;
}): DailyChartGeometry {
  const { days, avg } = input;
  const n = days.length;
  const week = n <= 7;
  const width = Math.max(200, input.width);
  const slot = width / Math.max(1, n);
  const barWidth = week ? slot * 0.56 : slot * 0.62;
  const maxV = Math.max(1, ...days.map((d) => d.steps ?? 0), avg ?? 0) * 1.15;
  const yOf = (v: number) => AXIS_Y - (v / maxV) * PLOT;

  const bars: (DailyBar | null)[] = [];
  const stubs: DailyChartGeometry["stubs"] = [];
  days.forEach((d, i) => {
    const x = i * slot + (slot - barWidth) / 2;
    if (d.steps == null) {
      bars.push(null);
      stubs.push({ x1: x, x2: x + barWidth, y: AXIS_Y - 1 });
      return;
    }
    stubs.push(null);
    const height = Math.max(1, AXIS_Y - yOf(d.steps));
    const inside = !d.today && height > 24;
    bars.push({
      x,
      y: AXIS_Y - height,
      width: barWidth,
      height,
      today: d.today,
      valueLabel: week
        ? {
            text: formatSteps(d.steps),
            x: x + barWidth / 2,
            y: inside ? AXIS_Y - height + 11 : AXIS_Y - height - 3,
            inside,
          }
        : null,
    });
  });

  const labels: DailyChartGeometry["labels"] = [];
  days.forEach((d, i) => {
    let text: string | null = null;
    if (week) text = d.today ? "Today" : weekdayOf(d.date);
    else if ((n - 1 - i) % 7 === 0) text = d.today ? "Today" : dayMonth(d.date);
    if (text === null) return;
    // Month: the first label starts at the left edge of its slot and the last
    // ends at the right edge of the card, so neither clips.
    const anchor = week ? "middle" : labels.length === 0 ? "start" : i === n - 1 ? "end" : "middle";
    labels.push({
      index: i,
      text,
      anchor,
      x: anchor === "start" ? i * slot : anchor === "end" ? width : i * slot + slot / 2,
    });
  });

  return {
    width,
    height: DAILY_CHART_HEIGHT,
    slot,
    axisY: AXIS_Y,
    top: TOP,
    plotHeight: PLOT,
    bars,
    stubs,
    avgLine: avg == null ? null : { y: yOf(avg), label: `avg ${formatSteps(avg)}` },
    labels,
  };
}

/** Tap text: "Tue 1 Dec · 7,564 steps", "Today so far · 2,991 steps" or "… · not enough data". */
export function dayTooltip(d: DayTotal): string {
  return `${d.today ? "Today so far" : dayName(d.date)} · ${d.steps == null ? "not enough data" : `${formatSteps(d.steps)} steps`}`;
}

/** Daily average · Lowest day · Days below baseline, over complete days with data. */
export function rangeTiles(days: readonly DayTotal[], belowBaselinePct: number): Tile[] {
  const full = days.filter((d): d is DayTotal & { steps: number } => !d.today && d.steps != null);
  if (full.length === 0) {
    return [
      { label: "Daily average", value: "—" },
      { label: "Lowest day", value: "—" },
      { label: "Days below baseline", value: "—" },
    ];
  }
  const avg = full.reduce((s, d) => s + d.steps, 0) / full.length;
  const low = full.reduce((a, b) => (a.steps <= b.steps ? a : b));
  const below = full.filter((d) => d.steps < avg * (1 - belowBaselinePct / 100)).length;
  return [
    { label: "Daily average", value: formatSteps(avg) },
    { label: `Lowest · ${dayName(low.date)}`, value: formatSteps(low.steps) },
    { label: "Days below baseline", value: `${below} of ${full.length}` },
  ];
}
