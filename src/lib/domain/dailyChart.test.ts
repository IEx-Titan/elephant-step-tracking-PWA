import { describe, expect, it } from "vitest";
import { generateDummyData } from "@/lib/mock";
import { dailyChartGeometry, dayName, dayTooltip, rangeTiles, weekdayOf } from "./dailyChart";
import { evaluateElephant, type DayTotal } from "./metrics";
import { campInstant } from "./time";
import { DEFAULT_RULES } from "./types";

const NOW = campInstant("2026-12-05", 14 + 2 / 60);
const day = (date: string, steps: number | null, today = false): DayTotal => ({ date, steps, today });

const month = (n = 30): DayTotal[] =>
  Array.from({ length: n }, (_, i) => day(`2026-11-${String(i + 1).padStart(2, "0")}`, 1000 * (i + 1), i === n - 1));

describe("date helpers", () => {
  it("names days in the calendar of the date string", () => {
    expect(weekdayOf("2026-12-01")).toBe("Tue");
    expect(dayName("2026-12-01")).toBe("Tue 1 Dec");
  });
});

describe("dailyChartGeometry: week", () => {
  const days = [
    day("2026-11-29", 8000),
    day("2026-11-30", 9000),
    day("2026-12-01", 7564),
    day("2026-12-02", 10000),
    day("2026-12-03", 8000),
    day("2026-12-04", 9000),
    day("2026-12-05", 2991, true),
  ];
  const g = dailyChartGeometry({ width: 350, days, avg: 8915 });

  it("has 7 bars, today last and flagged", () => {
    expect(g.bars).toHaveLength(7);
    expect(g.bars.map((b) => b?.today)).toEqual([false, false, false, false, false, false, true]);
  });
  it("labels weekdays and Today, centred", () => {
    expect(g.labels.map((l) => l.text)).toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Today"]);
    expect(g.labels.every((l) => l.anchor === "middle")).toBe(true);
  });
  it("prints values inside tall complete bars and above short or partial ones", () => {
    expect(g.bars[3]!.valueLabel).toMatchObject({ text: "10,000", inside: true });
    expect(g.bars[6]!.valueLabel).toMatchObject({ text: "2,991", inside: false });
    expect(g.bars[6]!.valueLabel!.y).toBeLessThan(g.bars[6]!.y);
  });
  it("draws the average line with its label, within the plot", () => {
    expect(g.avgLine!.label).toBe("avg 8,915");
    expect(g.avgLine!.y).toBeGreaterThan(g.top);
    expect(g.avgLine!.y).toBeLessThan(g.axisY);
  });
  it("omits the average line when the average is null", () => {
    expect(dailyChartGeometry({ width: 350, days, avg: null }).avgLine).toBeNull();
  });
  it("bars stay inside the card width", () => {
    for (const b of g.bars) {
      expect(b!.x).toBeGreaterThanOrEqual(0);
      expect(b!.x + b!.width).toBeLessThanOrEqual(g.width);
    }
  });
});

describe("dailyChartGeometry: month", () => {
  const g = dailyChartGeometry({ width: 350, days: month(), avg: 15000 });
  it("has 30 bars and no value labels", () => {
    expect(g.bars).toHaveLength(30);
    expect(g.bars.every((b) => b?.valueLabel === null)).toBe(true);
  });
  it("labels every 7 days, ending with Today; first anchored left, last right", () => {
    expect(g.labels.map((l) => l.index)).toEqual([1, 8, 15, 22, 29]);
    expect(g.labels[0]).toMatchObject({ anchor: "start", x: g.slot });
    expect(g.labels.at(-1)).toMatchObject({ text: "Today", anchor: "end", x: g.width });
  });
  it("anchors the first label left when it falls on day 0", () => {
    const g31 = dailyChartGeometry({ width: 350, days: month(29), avg: null });
    expect(g31.labels[0]).toMatchObject({ index: 0, anchor: "start", x: 0 });
  });
});

describe("missing data", () => {
  it("a day with no data gets a dashed stub, not a bar", () => {
    const days = [day("2026-12-03", 5000), day("2026-12-04", null), day("2026-12-05", 100, true)];
    const g = dailyChartGeometry({ width: 300, days, avg: null });
    expect(g.bars[1]).toBeNull();
    expect(g.stubs[1]).toMatchObject({ y: g.axisY - 1 });
    expect(g.stubs[0]).toBeNull();
  });
  it("copes with all-zero data", () => {
    const g = dailyChartGeometry({ width: 300, days: [day("2026-12-05", 0, true)], avg: null });
    expect(g.bars[0]!.height).toBe(1);
  });
});

describe("dayTooltip", () => {
  it("formats complete, partial and missing days", () => {
    expect(dayTooltip(day("2026-12-01", 7564))).toBe("Tue 1 Dec · 7,564 steps");
    expect(dayTooltip(day("2026-12-05", 2991, true))).toBe("Today so far · 2,991 steps");
    expect(dayTooltip(day("2026-12-02", null))).toBe("Wed 2 Dec · not enough data");
  });
});

describe("rangeTiles", () => {
  it("computes average, lowest day and days below baseline over complete days", () => {
    const days = [
      day("2026-11-29", 10000),
      day("2026-11-30", 10000),
      day("2026-12-01", 2000),
      day("2026-12-02", 10000),
      day("2026-12-05", 500, true),
    ];
    expect(rangeTiles(days, 40)).toEqual([
      { label: "Daily average", value: "8,000" },
      { label: "Lowest · Tue 1 Dec", value: "2,000" },
      { label: "Days below baseline", value: "1 of 4" },
    ]);
  });
  it("ignores today's partial total and missing days", () => {
    const t = rangeTiles([day("2026-12-03", 6000), day("2026-12-04", null), day("2026-12-05", 1, true)], 40);
    expect(t[0].value).toBe("6,000");
    expect(t[2].value).toBe("0 of 1");
  });
  it("shows dashes when no complete day exists", () => {
    expect(rangeTiles([day("2026-12-05", 100, true)], 40).map((t) => t.value)).toEqual(["—", "—", "—"]);
  });
});

describe("with the dummy herd", () => {
  const data = generateDummyData(NOW);
  const ev = (id: string) =>
    evaluateElephant(data.elephants.find((e) => e.id === id)!, data.days, NOW, DEFAULT_RULES);

  it("elephant 03: 6 full days plus a partial today, with an average line", () => {
    const e = ev("03");
    expect(e.week).toHaveLength(7);
    expect(e.week.slice(0, 6).every((d) => d.steps != null && !d.today)).toBe(true);
    expect(e.week[6].today).toBe(true);
    const g = dailyChartGeometry({ width: 330, days: e.week, avg: e.weekAvg });
    expect(g.avgLine).not.toBeNull();
    expect(rangeTiles(e.week, 40)[2].value).toMatch(/ of 6$/);
  });
  it("elephant 12 (new collar): no average line, month shows stubs for days before the collar", () => {
    const e = ev("12");
    const g = dailyChartGeometry({ width: 330, days: e.week, avg: e.weekAvg });
    expect(g.avgLine).toBeNull();
    const m = dailyChartGeometry({ width: 330, days: e.month, avg: e.monthAvg });
    expect(m.stubs.some((s) => s !== null)).toBe(true);
  });
});
