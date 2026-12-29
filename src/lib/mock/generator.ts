// Seeded dummy data. Port of buildHerd()/histAlerts() from the prototype.
// Same `now` -> identical output. Data for a given camp date does not depend
// on which `now` it was generated for.

import type { Alert, Camp, DaySteps, Elephant, Signal } from "@/lib/domain/types";
import { MS_MINUTE, addCampDays, campDate, campHour, campInstant } from "@/lib/domain/time";

export const CAMP_ID = "camp-1";
export const SECOND_CAMP_ID = "camp-2";

// Typical diurnal profile, steps per clock hour (~9,500/day).
export const PROFILE = [
  120, 90, 70, 50, 40, 60, 200, 520, 760, 900, 980, 860, 620, 560, 700, 820, 760, 520, 300, 180, 120,
  90, 70, 80,
];

type Scenario = "normal" | "low" | "nomove" | "offline" | "new";

interface RosterEntry {
  id: string;
  level: number;
  scenario: Scenario;
  battery: number;
  signal: Signal;
  /** Camp time of the last sync today (offline scenario). */
  syncAt?: { h: number; m: number };
  historyDays?: number;
}

export const ROSTER: RosterEntry[] = [
  { id: "01", level: 1.05, scenario: "normal", battery: 78, signal: "good" },
  { id: "02", level: 1.2, scenario: "normal", battery: 64, signal: "good" },
  { id: "03", level: 0.95, scenario: "low", battery: 71, signal: "good" }, // low from 09:00
  { id: "04", level: 0.9, scenario: "normal", battery: 88, signal: "fair" },
  { id: "05", level: 1.0, scenario: "normal", battery: 55, signal: "good" }, // low yesterday, recovered
  { id: "06", level: 0.85, scenario: "normal", battery: 93, signal: "good" },
  { id: "07", level: 1.0, scenario: "offline", battery: 12, signal: "none", syncAt: { h: 10, m: 40 } },
  { id: "08", level: 1.1, scenario: "normal", battery: 47, signal: "fair" },
  { id: "09", level: 0.8, scenario: "normal", battery: 82, signal: "good" },
  { id: "10", level: 1.15, scenario: "normal", battery: 69, signal: "good" },
  { id: "11", level: 1.0, scenario: "nomove", battery: 60, signal: "good" }, // no steps since 08:00
  { id: "12", level: 0.95, scenario: "new", battery: 99, signal: "good", historyDays: 2 },
];

const HISTORY_DAYS = 30;

function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scenarioFactor(s: Scenario, h: number): number {
  if (s === "low") return h >= 9 ? 0.35 : 1;
  if (s === "nomove") return h >= 8 ? 0 : 1;
  return 1;
}

const dayOrdinal = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);

function fullDay(idx: number, r: RosterEntry, date: string, isToday: boolean): number[] {
  const rnd = mulberry32(1000 + idx * 7919 + dayOrdinal(date) * 104729 + (isToday ? 1 : 0));
  const dayFactor = isToday ? 1 : 0.82 + 0.36 * rnd();
  return PROFILE.map((p, h) => {
    const jitter = isToday ? 0.85 + 0.3 * rnd() : 0.8 + 0.4 * rnd();
    return Math.round(p * r.level * dayFactor * jitter * (isToday ? scenarioFactor(r.scenario, h) : 1));
  });
}

export interface DummyData {
  camps: Camp[];
  elephants: Elephant[];
  days: DaySteps[];
  /** Past alerts (already read) for the "All" tab and grouping. */
  historicalAlerts: Alert[];
}

export function generateDummyData(now: Date): DummyData {
  const today = campDate(now);
  const elephants: Elephant[] = [];
  const days: DaySteps[] = [];

  ROSTER.forEach((r, idx) => {
    const hist = r.historyDays ?? HISTORY_DAYS;
    const offsetRnd = mulberry32(5000 + idx * 7919);
    let lastSync = now.getTime() - (1 + Math.floor(offsetRnd() * 5)) * MS_MINUTE;
    if (r.syncAt) {
      const at = campInstant(today, r.syncAt.h + r.syncAt.m / 60).getTime();
      lastSync = at <= now.getTime() ? at : now.getTime() - MS_MINUTE;
    }

    for (let d = hist; d >= 1; d--) {
      const date = addCampDays(today, -d);
      days.push({ elephantId: r.id, date, hours: fullDay(idx, r, date, false) });
    }
    // Today ends at the last sync: later hours have no data yet, and the hour
    // that contains the sync only has the part before it.
    const syncHour = campHour(lastSync) + (campDate(lastSync) === today ? 0 : -24);
    const todayFull = fullDay(idx, r, today, true);
    days.push({
      elephantId: r.id,
      date: today,
      hours: todayFull.map((v, h) => (h < syncHour ? Math.round(v * Math.min(1, syncHour - h)) : null)),
    });

    elephants.push({
      id: r.id,
      name: `Elephant ${r.id}`,
      tag: `Tag #0${r.id}`,
      campId: CAMP_ID,
      collar: {
        id: `C-0${r.id}`,
        battery: r.battery,
        signal: r.signal,
        lastSyncAt: new Date(lastSync).toISOString(),
        firmware: "0.0.0-dummy",
      },
      firstDataDate: addCampDays(today, -hist),
    });
  });

  return {
    camps: [
      { id: CAMP_ID, name: "Camp name", collarCount: elephants.length },
      { id: SECOND_CAMP_ID, name: "Second camp", collarCount: 0 },
    ],
    elephants,
    days,
    historicalAlerts: historicalAlerts(now),
  };
}

/** Port of histAlerts(): 05 low yesterday + recovered; 07 offline + back online two days ago. */
export function historicalAlerts(now: Date): Alert[] {
  const today = campDate(now);
  const y = addCampDays(today, -1);
  const y2 = addCampDays(today, -2);
  const mk = (
    type: Alert["type"],
    elephantId: string,
    date: string,
    h: number,
    m: number,
    title: string,
    detail: string,
  ): Alert => {
    const at = campInstant(date, h + m / 60).toISOString();
    return { id: `${type}-${elephantId}-${date}`, type, elephantId, at, title, detail, readAt: at };
  };
  return [
    mk("recovered", "05", y, 18, 30, "Back to normal: Elephant 05", "Activity within the 7-day average"),
    mk("below_baseline", "05", y, 13, 15, "Low activity: Elephant 05", "44% below the 7-day average"),
    mk("back_online", "07", y2, 23, 40, "Back online: Elephant 07", "Collar synced again"),
    mk("collar_offline", "07", y2, 21, 5, "Collar offline: Elephant 07", "No data for 3 h"),
  ];
}
