import { describe, expect, it } from "vitest";
import { generateDummyData } from "@/lib/mock";
import {
  agoText,
  collarCardLine,
  collarRows,
  compareText,
  dayTiles,
  hourChartGeometry,
  hourTooltip,
  pickBanner,
  stepsLabel,
  stripLabels,
  updatedText,
} from "./detail";
import { evaluateElephant, type ActivityCell } from "./metrics";
import { campInstant } from "./time";
import { DEFAULT_RULES } from "./types";

const NOW = campInstant("2026-12-05", 14 + 2 / 60);

function scenario(id: string, now = NOW) {
  const data = generateDummyData(now);
  const elephant = data.elephants.find((e) => e.id === id)!;
  const ev = evaluateElephant(elephant, data.days, now, DEFAULT_RULES);
  return { elephant, ev };
}

describe("pickBanner", () => {
  it("offline: neutral banner with last sync, duration and battery", () => {
    const { elephant, ev } = scenario("07");
    const b = pickBanner(ev, elephant)!;
    expect(b.kind).toBe("offline");
    expect(b.text).toBe(
      `No data since 10:40 (3 h 22 m). Battery was ${elephant.collar.battery}% at the last sync.`,
    );
  });

  it("no movement: since the last step", () => {
    const { elephant, ev } = scenario("11");
    const b = pickBanner(ev, elephant)!;
    expect(b.kind).toBe("no_movement");
    expect(b.text).toMatch(/^No steps recorded since 08:00 \(\d+ h( \d+ m)?\)\.$/);
  });

  it("low activity: percentage below average", () => {
    const { elephant, ev } = scenario("03");
    const b = pickBanner(ev, elephant)!;
    expect(b.kind).toBe("low");
    expect(b.text).toBe(
      `Steps are ${Math.round(-ev.deltaPct!)}% below the 7-day average for this time of day.`,
    );
  });

  it("new collar: baseline building with the day number", () => {
    const { elephant, ev } = scenario("12");
    const b = pickBanner(ev, elephant)!;
    expect(b.kind).toBe("building");
    expect(b.title).toBe(`Baseline building — day ${ev.baselineDay} of 7`);
  });

  it("normal elephant: no banner", () => {
    const { elephant, ev } = scenario("01");
    expect(pickBanner(ev, elephant)).toBeNull();
  });

  it("offline beats no movement; low activity beats building", () => {
    const { elephant, ev } = scenario("11");
    const offline = { ...ev, rules: { ...ev.rules, collarOffline: { enabled: true, triggered: true } } };
    expect(pickBanner(offline, elephant)!.kind).toBe("offline");
    const building = { ...scenario("03").ev, baselineBuilding: true, baselineDay: 4 };
    expect(pickBanner(building, elephant)!.kind).toBe("low");
  });
});

describe("compareText and labels", () => {
  it("shows the average at this time with a signed percentage", () => {
    const { ev } = scenario("03");
    expect(compareText(ev)).toBe(
      `7-day average at this time: ${Math.round(ev.avgToNow!).toLocaleString("en-US")} (−${Math.round(-ev.deltaPct!)}%)`,
    );
  });

  it("says there is no average while the baseline is building", () => {
    expect(compareText(scenario("12").ev)).toBe("No 7-day average yet");
  });

  it("offline compares to other days", () => {
    expect(compareText(scenario("07").ev)).toMatch(/^Compared to the same time on other days: [+−]\d+%$/);
  });

  it("uses '+' above average and drops the percentage when unknown", () => {
    const { ev } = scenario("01");
    expect(compareText({ ...ev, deltaPct: 12.4 })).toMatch(/\(\+12%\)$/);
    expect(compareText({ ...ev, deltaPct: null })).toMatch(/^7-day average at this time: [\d,]+$/);
  });

  it("steps label and updated text follow the offline state", () => {
    expect(stepsLabel(scenario("07").ev)).toBe("steps as of 10:40");
    expect(stepsLabel(scenario("01").ev)).toBe("steps today");
    expect(updatedText({ ...scenario("01").ev, minutesSinceSync: 2 })).toBe("Updated 2 min ago");
  });

  it("agoText", () => {
    expect(agoText(0.4)).toBe("just now");
    expect(agoText(2)).toBe("2 min ago");
    expect(agoText(180)).toBe("3 h ago");
    expect(agoText(60 * 49)).toBe("2 d ago");
  });
});

describe("collars that only send GPS", () => {
  const { elephant, ev } = scenario("07");
  const bare = { ...elephant, collar: { ...elephant.collar, battery: null, signal: null, firmware: null } };
  it("leaves out battery, signal and firmware instead of making them up", () => {
    expect(pickBanner(ev, bare)!.text).toBe("No data since 10:40 (3 h 22 m).");
    expect(collarCardLine(bare, ev)).toBe("Last sync 10:40");
    expect(collarCardLine(bare, { ...scenario("01").ev, minutesSinceSync: 2 })).toBe("Synced 2 min ago");
    expect(collarRows(bare, ev).map((r) => r.label)).toEqual(["Last sync"]);
  });
});

describe("dayTiles", () => {
  it("normal: active time, longest rest, last step", () => {
    const { ev } = scenario("01");
    const t = dayTiles(ev);
    expect(t.map((x) => x.label)).toEqual(["Active time", "Longest rest", "Last step"]);
    expect(t[0].value).toBe(`${ev.activeHours.toFixed(1)} h`);
  });

  it("last step under an hour is relative, otherwise HH:MM", () => {
    const { ev } = scenario("01");
    const recent = { ...ev, lastStepAt: NOW.toISOString(), minutesSinceStep: 2 };
    expect(dayTiles(recent)[2].value).toBe("2 min ago");
    const older = { ...ev, lastStepAt: campInstant("2026-12-05", 8).toISOString(), minutesSinceStep: 362 };
    expect(dayTiles(older)[2].value).toBe("08:00");
  });

  it("no movement shows the time of the last step", () => {
    expect(dayTiles(scenario("11").ev)[2].value).toBe("08:00");
  });

  it("offline: active time and last step are not shown", () => {
    const t = dayTiles(scenario("07").ev);
    expect(t[0].value).toBe("—");
    expect(t[2].value).toBe("offline");
  });

  it("no rest and no step at all show a dash", () => {
    const { ev } = scenario("01");
    const t = dayTiles({ ...ev, longestRestHours: 0, lastStepAt: null, minutesSinceStep: null });
    expect(t[1].value).toBe("—");
    expect(t[2].value).toBe("—");
  });
});

describe("hourTooltip", () => {
  const today: (number | null)[] = Array(24).fill(0);
  today[10] = 341;
  today[23] = 5;
  today[15] = null;
  const avg = Array.from({ length: 24 }, (_, h) => (h === 10 ? 931.6 : 100));

  it("shows hour range, steps and average", () => {
    expect(hourTooltip(10, today, avg)).toBe("10:00–11:00 · 341 steps · avg 932");
  });
  it("omits the average when there is none", () => {
    expect(hourTooltip(10, today, null)).toBe("10:00–11:00 · 341 steps");
  });
  it("says no data after the last sync", () => {
    expect(hourTooltip(15, today, avg)).toBe("15:00–16:00 · no data · avg 100");
  });
  it("last hour ends at 24:00", () => {
    expect(hourTooltip(23, today, null)).toBe("23:00–24:00 · 5 steps");
  });
});

describe("hourChartGeometry", () => {
  const today = Array.from({ length: 24 }, (_, h) => (h < 14 ? 100 * (h + 1) : null));
  const avg = Array.from({ length: 24 }, () => 700);

  it("scales bars to the width and drops bars without data", () => {
    const g = hourChartGeometry({ width: 480, today, avg, now: NOW });
    expect(g.slot).toBe(20);
    expect(g.bars).toHaveLength(24);
    expect(g.bars[14]).toBeNull();
    expect(g.bars[0]!.width).toBeCloseTo(13.6);
    expect(g.bars[0]!.y + g.bars[0]!.height).toBeCloseTo(g.axisY);
    expect(g.bars[13]!.height).toBeGreaterThan(g.bars[0]!.height);
  });

  it("the tallest value sets the scale, with headroom", () => {
    const g = hourChartGeometry({ width: 480, today, avg, now: NOW });
    const tallest = Math.max(...g.bars.map((b) => b?.height ?? 0));
    expect(tallest).toBeCloseTo(100 / 1.08);
    expect(g.avgBars![0].height).toBeCloseTo((700 / 1400) * (100 / 1.08));
    expect(tallest).toBeLessThan(g.plotHeight);
  });

  it("omits average bars when there is no average", () => {
    expect(hourChartGeometry({ width: 480, today, avg: null, now: NOW }).avgBars).toBeNull();
  });

  it("zero steps still draw a 1px bar; an all-empty day does not divide by zero", () => {
    const g = hourChartGeometry({ width: 480, today: Array(24).fill(0), avg: null, now: NOW });
    expect(g.bars[3]!.height).toBe(1);
    const e = hourChartGeometry({ width: 480, today: Array(24).fill(null), avg: null, now: NOW });
    expect(e.bars.every((b) => b === null)).toBe(true);
  });

  it("night bands cover 00-06 and 18-24, ticks every six hours", () => {
    const g = hourChartGeometry({ width: 480, today, avg, now: NOW });
    expect(g.nightBands).toEqual([
      { x: 0, width: 120 },
      { x: 360, width: 120 },
    ]);
    expect(g.ticks.map((t) => t.hour)).toEqual([0, 6, 12, 18, 24]);
    expect(g.ticks.map((t) => t.anchor)).toEqual(["start", "middle", "middle", "middle", "end"]);
  });

  it("puts the Now line at the camp hour, not the browser hour", () => {
    const g = hourChartGeometry({ width: 480, today, avg, now: NOW });
    expect(g.nowX).toBeCloseTo((14 + 2 / 60) * 20);
    expect(g.syncX).toBeNull();
  });

  it("offline: a Last sync line at the sync time", () => {
    const sync = campInstant("2026-12-05", 10 + 40 / 60);
    const g = hourChartGeometry({ width: 480, today, avg, now: NOW, offlineSyncAt: sync });
    expect(g.syncX).toBeCloseTo((10 + 40 / 60) * 20);
  });

  it("a sync from before midnight puts the line at the left edge", () => {
    const sync = campInstant("2026-12-04", 22);
    const g = hourChartGeometry({ width: 480, today, avg, now: NOW, offlineSyncAt: sync });
    expect(g.syncX).toBe(0);
  });

  it("uses a minimum width", () => {
    expect(hourChartGeometry({ width: 10, today, avg, now: NOW }).width).toBe(200);
  });
});

describe("strip and collar", () => {
  const cell = (hour: number): ActivityCell => ({ hour, steps: 0, state: "resting" });
  it("labels the first cell as yesterday when the day wrapped", () => {
    const cells = Array.from({ length: 24 }, (_, i) => cell((14 - 23 + i + 24) % 24));
    expect(stripLabels(cells)).toEqual({ first: "15:00 yesterday", last: "Now" });
  });
  it("at 23:xx the first cell is today's midnight hour", () => {
    const cells = Array.from({ length: 24 }, (_, i) => cell(i));
    expect(stripLabels(cells)).toEqual({ first: "00:00", last: "Now" });
  });

  it("collar card line, online and offline", () => {
    const on = scenario("01");
    expect(collarCardLine(on.elephant, on.ev)).toBe(
      `Battery ${on.elephant.collar.battery}% · Synced ${agoText(on.ev.minutesSinceSync)} · Signal ${on.elephant.collar.signal}`,
    );
    const off = scenario("07");
    expect(collarCardLine(off.elephant, off.ev)).toBe("Battery 12% at last sync · Last sync 10:40 · No signal");
  });

  it("collar sheet rows", () => {
    const off = scenario("07");
    expect(collarRows(off.elephant, off.ev)).toEqual([
      { label: "Battery", value: "12% at last sync" },
      { label: "Last sync", value: "10:40 (3 h ago)" },
      { label: "Signal", value: "none" },
      { label: "Firmware", value: off.elephant.collar.firmware },
    ]);
  });
});
