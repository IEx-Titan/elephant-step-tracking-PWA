import { describe, expect, it } from "vitest";
import { generateDummyData, historicalAlerts } from "@/lib/mock";
import { MOVING_STEPS_PER_HOUR, evaluateElephant } from "./metrics";
import { addCampDays, campInstant } from "./time";
import { DEFAULT_RULES, type DaySteps, type RuleSettings } from "./types";

const at = (h: number, date = "2026-12-05") => campInstant(date, h);
const NOW = at(14 + 2 / 60);

function run(now: Date, id: string, rules: RuleSettings = DEFAULT_RULES) {
  const data = generateDummyData(now);
  const e = data.elephants.find((x) => x.id === id)!;
  return evaluateElephant(e, data.days, now, rules);
}
function herd(now: Date, rules: RuleSettings = DEFAULT_RULES) {
  const data = generateDummyData(now);
  return data.elephants.map((e) => evaluateElephant(e, data.days, now, rules));
}
const rules = (patch: Partial<Record<keyof RuleSettings, object>>): RuleSettings =>
  ({
    noMovement: { ...DEFAULT_RULES.noMovement, ...patch.noMovement },
    belowBaseline: { ...DEFAULT_RULES.belowBaseline, ...patch.belowBaseline },
    collarOffline: { ...DEFAULT_RULES.collarOffline, ...patch.collarOffline },
  }) as RuleSettings;

describe("scenarios at 14:02 camp time", () => {
  const all = herd(NOW);
  const byId = Object.fromEntries(all.map((r) => [r.elephantId, r]));

  it("sets statuses", () => {
    expect(byId["03"].status).toBe("low");
    expect(byId["11"].status).toBe("low");
    expect(byId["07"].status).toBe("offline");
    for (const r of all.filter((x) => !["03", "11", "07"].includes(x.elephantId))) {
      expect(r.status).toBe("normal");
    }
  });

  it("03 is below baseline, 11 is no movement since 08:00", () => {
    expect(byId["03"].rules.belowBaseline.triggered).toBe(true);
    expect(byId["03"].rules.noMovement.triggered).toBe(false);
    expect(byId["03"].deltaPct).toBeLessThan(-40);
    expect(byId["11"].rules.noMovement.triggered).toBe(true);
    expect(byId["11"].lastStepAt).toBe(at(8).toISOString());
    expect(byId["11"].rules.belowBaseline.suppressed).toBe(true);
  });

  it("12 is baseline building with no average and no below-baseline alert", () => {
    const r = byId["12"];
    expect(r.baselineBuilding).toBe(true);
    expect(r.baselineDay).toBe(3);
    expect(r.avgHours).toBeNull();
    expect(r.avgToNow).toBeNull();
    expect(r.deltaPct).toBeNull();
    expect(r.alerts).toEqual([]);
    expect(r.status).toBe("normal");
  });

  it("raises exactly 3 alerts with stable ids", () => {
    const alerts = all.flatMap((r) => r.alerts);
    expect(alerts.map((a) => a.id).sort()).toEqual([
      "below_baseline-03-2026-12-05",
      "collar_offline-07-2026-12-05",
      "no_movement-11-2026-12-05",
    ]);
    expect(alerts.find((a) => a.type === "below_baseline")!.title).toBe("Low activity: Elephant 03");
  });

  it("07 counts distance only up to 10:40", () => {
    const r = byId["07"];
    expect(r.lastSyncAt).toBe(at(10 + 40 / 60).toISOString());
    expect(r.todayHours.slice(11).every((v) => v === null)).toBe(true);
    const data = generateDummyData(NOW);
    const raw = data.days.find((d) => d.elephantId === "07" && d.date === "2026-12-05")!.hours;
    // The 10:00 hour already holds just its first 40 minutes: it is not scaled again.
    expect(r.todayHours[10]).toBe(raw[10]);
    expect(r.stepsToday).toBe(raw.slice(0, 11).reduce<number>((s, v) => s + (v ?? 0), 0));
    expect(r.alerts[0].detail).toBe("No data for 3 h 22 m");
  });

  it("returns the 24 cells, daily totals and stats", () => {
    const r = byId["01"];
    expect(r.cells).toHaveLength(24);
    expect(r.cells[23].hour).toBe(14);
    expect(r.week).toHaveLength(7);
    expect(r.month).toHaveLength(30);
    expect(r.week[6]).toMatchObject({ date: "2026-12-05", today: true, steps: r.stepsToday });
    expect(r.weekAvg).toBeGreaterThan(0);
    expect(r.monthAvg).toBeGreaterThan(0);
    expect(r.activeHours).toBeGreaterThan(0);
    expect(byId["07"].cells.slice(-3).every((c) => c.state === "nodata")).toBe(true);
    expect(byId["12"].monthAvg).toBeNull();
  });
});

describe("rule toggles and thresholds", () => {
  it("turning each rule off removes its alert and its status effect", () => {
    const noMove = rules({ noMovement: { enabled: false } });
    expect(run(NOW, "11", noMove).status).toBe("low"); // falls back to below-baseline
    expect(run(NOW, "11", noMove).alerts.map((a) => a.type)).toEqual(["below_baseline"]);
    expect(run(NOW, "11", rules({ noMovement: { enabled: false }, belowBaseline: { enabled: false } }))).toMatchObject({
      status: "normal",
      alerts: [],
    });
    expect(run(NOW, "03", rules({ belowBaseline: { enabled: false } }))).toMatchObject({
      status: "normal",
      alerts: [],
    });
    const off = run(NOW, "07", rules({ collarOffline: { enabled: false } }));
    // No longer offline, so the stale data now shows as no movement since 10:40.
    expect(off.alerts.map((a) => a.type)).toEqual(["no_movement"]);
    expect(off.status).toBe("low");
    const both = run(NOW, "07", rules({ collarOffline: { enabled: false }, noMovement: { enabled: false } }));
    expect(both.status).toBe("normal");
    expect(both.alerts).toEqual([]);
  });

  it("offline suppresses no-movement", () => {
    const r = run(NOW, "07");
    expect(r.rules.noMovement.triggered).toBe(false);
    expect(r.alerts.map((a) => a.type)).toEqual(["collar_offline"]);
  });

  it("thresholds move results the expected way", () => {
    const quiet = { noMovement: { enabled: false } };
    expect(run(NOW, "07", rules({ ...quiet, collarOffline: { hours: 4 } })).status).toBe("normal"); // 3h22 < 4h
    expect(run(NOW, "07", rules({ ...quiet, collarOffline: { hours: 3 } })).status).toBe("offline");
    expect(run(NOW, "11", rules({ noMovement: { hours: 7 } })).rules.noMovement.triggered).toBe(false); // 6h02
    expect(run(NOW, "11", rules({ noMovement: { hours: 6 } })).rules.noMovement.triggered).toBe(true);
    expect(run(NOW, "03", rules({ belowBaseline: { pct: 70 } })).status).toBe("normal"); // ~-44%
    expect(run(NOW, "03", rules({ belowBaseline: { pct: 20 } })).status).toBe("low");
    expect(run(NOW, "01", rules({ belowBaseline: { pct: 1 } })).alerts.length).toBeLessThanOrEqual(1);
  });
});

describe("edge cases", () => {
  it("midnight rollover at 00:30: one partial hour today, strip uses yesterday", () => {
    const now = at(0.5);
    const r = run(now, "01");
    const hours = r.todayHours;
    expect(hours[0]).not.toBeNull();
    expect(hours.slice(1).every((v) => v === null)).toBe(true);
    expect(r.stepsToday).toBe(hours[0]);
    expect(r.cells).toHaveLength(24);
    expect(r.cells[23].hour).toBe(0);
    expect(r.cells[0].hour).toBe(1);
    const data = generateDummyData(now);
    const yest = data.days.find((d) => d.elephantId === "01" && d.date === "2026-12-04")!.hours;
    expect(r.cells[1].steps).toBe(yest[2]);
    expect(r.cells[22].steps).toBe(yest[23]);
  });

  it("night at 02:00: no below-baseline alerts (average-to-now < 800)", () => {
    const now = at(2);
    const all = herd(now);
    for (const r of all) {
      expect(r.alerts.some((a) => a.type === "below_baseline")).toBe(false);
      if (r.avgToNow !== null) expect(r.avgToNow).toBeLessThan(800);
    }
    expect(all.find((r) => r.elephantId === "03")!.status).toBe("normal");
  });

  it("is a pure function of its inputs", () => {
    expect(run(NOW, "03")).toEqual(run(NOW, "03"));
  });

  it("historical alerts match the prototype", () => {
    const h = historicalAlerts(NOW);
    expect(h.map((a) => a.id)).toEqual([
      "recovered-05-2026-12-04",
      "below_baseline-05-2026-12-04",
      "back_online-07-2026-12-03",
      "collar_offline-07-2026-12-03",
    ]);
    expect(h.every((a) => a.readAt !== null)).toBe(true);
  });
});

describe("gaps in real collar data", () => {
  const data = generateDummyData(NOW);
  const elephant = (id: string) => data.elephants.find((x) => x.id === id)!;
  /** Evaluate `id` with its hours changed: (value, hour, days before today) => value. */
  const withHours = (id: string, f: (v: number | null, h: number, ago: number) => number | null) => {
    const days: DaySteps[] = data.days.map((d) => {
      const ago = Math.round((Date.parse("2026-12-05") - Date.parse(d.date)) / 86_400_000);
      return d.elephantId === id ? { ...d, hours: d.hours.map((v, h) => f(v, h, ago)) } : d;
    });
    return evaluateElephant(elephant(id), days, NOW);
  };

  it("a few missing hours do not cost the baseline", () => {
    const r = withHours("03", (v, h, ago) => (ago === 3 && h < 4 ? null : v));
    expect(r.baselineBuilding).toBe(false);
    // The average for those hours comes from the other six days.
    const others = [1, 2, 4, 5, 6, 7].map((ago) => {
      const date = addCampDays("2026-12-05", -ago);
      return data.days.find((d) => d.elephantId === "03" && d.date === date)!.hours[2]!;
    });
    expect(r.avgHours![2]).toBeCloseTo(others.reduce((x, y) => x + y) / 6);
    expect(r.alerts.map((a) => a.type)).toEqual(["below_baseline"]);
  });

  it("a day with too little data is skipped, and an earlier day takes its place", () => {
    const r = withHours("03", (v, h, ago) => (ago === 3 && h < 5 ? null : v));
    expect(r.baselineBuilding).toBe(false);
    expect(r.week.find((d) => d.date === "2026-12-02")!.steps).toBeNull();
    expect(r.weekAvg).toBeGreaterThan(0);
  });

  it("no baseline with fewer than 7 usable days in the last 14", () => {
    const r = withHours("03", (v, _h, ago) => (ago >= 7 ? null : v));
    expect(r.baselineBuilding).toBe(true);
    expect(r.baselineDay).toBe(7);
    expect(r.alerts).toEqual([]);
  });

  it("hours missing today are left out of the comparison, not counted as standing still", () => {
    // 01 is a normal elephant; its collar had no GPS from 06:00 to 11:00.
    const r = withHours("01", (v, h, ago) => (ago === 0 && h >= 6 && h < 11 ? null : v));
    expect(r.stepsToday).toBeLessThan(run(NOW, "01").stepsToday * 0.6);
    expect(Math.abs(r.deltaPct!)).toBeLessThan(25);
    expect(r.alerts).toEqual([]);
  });

  it("still flags an elephant that has not moved for days", () => {
    const r = withHours("01", (v, _h, ago) => (ago <= 2 && v !== null ? 0 : v));
    expect(r.lastStepAt).toBe(at(0, "2026-12-03").toISOString());
    expect(r.alerts.map((a) => a.type)).toEqual(["no_movement"]);
  });

  it("flags one that has never moved, from the start of its data", () => {
    const r = withHours("12", (v) => (v === null ? null : 0));
    expect(r.lastStepAt).toBe(at(0, "2026-12-03").toISOString());
    expect(r.status).toBe("low");
  });

  it("GPS wobble does not count as movement", () => {
    const wobble = (m: number) => withHours("01", (v, h, ago) => (ago === 0 && h >= 9 && v !== null ? m : v));
    expect(wobble(MOVING_STEPS_PER_HOUR - 1).rules.noMovement.triggered).toBe(true);
    expect(wobble(MOVING_STEPS_PER_HOUR - 1).lastStepAt).toBe(at(9).toISOString());
    expect(wobble(MOVING_STEPS_PER_HOUR).rules.noMovement.triggered).toBe(false);
  });
});
