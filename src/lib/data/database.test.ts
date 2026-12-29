import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildElephant, buildHerd } from "@/lib/api/builders";
import type { TelemetryPoint } from "@/lib/api/telemetry";
import type { Db } from "@/lib/db";
import { clearDb, createTestDb } from "@/lib/db/testDb";
import { STRIDE_METRES } from "@/lib/domain/steps";
import { addCampDays, campInstant } from "@/lib/domain/time";
import { DEFAULT_RULES } from "@/lib/domain/types";
import { ingestTelemetry } from "@/lib/telemetry/ingest";
import { dbCampData, dbCamps, dbElephantData } from "./database";

const TODAY = "2026-12-28";
const NOW = campInstant(TODAY, 15);
let db: Db;
beforeAll(async () => {
  db = await createTestDb();
}, 30_000);
beforeEach(() => clearDb(db));

/** A fix every 10 minutes over [from, to) hours of `date`, walking `perHour` metres an hour. */
const walk = (id: number, date: string, from: number, to: number, perHour: number): TelemetryPoint[] =>
  Array.from({ length: Math.round((to - from) * 6) }, (_, i) => ({
    id,
    lat: 18.36 + (((from + i / 6) * perHour) / 111_195),
    lon: 99.25,
    time: campInstant(date, from + i / 6).toISOString(),
  }));
const send = (...points: TelemetryPoint[][]) => ingestTelemetry(db, points.flat(), NOW);
const herd = async () => buildHerd((await dbCampData(db, "camp-1", NOW))!, NOW, false, DEFAULT_RULES);

describe("reading collar data from the database", () => {
  it("has a camp but no elephants before the first batch", async () => {
    expect(await dbCamps(db)).toEqual([{ id: "camp-1", name: "Camp name", collarCount: 0 }]);
    expect(await herd()).toMatchObject({ rows: [], updatedAt: null });
    expect(await dbCampData(db, "nope", NOW)).toBeNull();
    expect(await dbElephantData(db, "03", NOW)).toBeNull();
  });

  it("shows today's steps, status and new-collar state", async () => {
    await send(walk(3, TODAY, 8, 15, 600));
    const h = await herd();
    expect(h.camp.collarCount).toBe(1);
    expect(h.rows).toHaveLength(1);
    expect(h.rows[0]).toMatchObject({ id: "03", name: "Elephant 03", collarId: "C-003", status: "normal", baselineDay: 1 });
    // 08:00 to the last fix at 14:50 is 4,100 m.
    expect(h.rows[0].stepsToday).toBeGreaterThan(4000 / STRIDE_METRES);
    expect(h.rows[0].stepsToday).toBeLessThanOrEqual(4100 / STRIDE_METRES + 7);
    expect(h.rows[0].minutesSinceSync).toBe(10);
  });

  it("raises every alert from real fixes", async () => {
    const past = Array.from({ length: 8 }, (_, i) => addCampDays(TODAY, -(i + 1)));
    const history = (id: number) => past.flatMap((d) => walk(id, d, 0, 24, 300));
    await send(history(1), walk(1, TODAY, 0, 15, 300)); // normal
    await send(history(2), walk(2, TODAY, 0, 15, 120)); // less than usual
    await send(history(3), walk(3, TODAY, 0, 11, 300), walk(3, TODAY, 11, 15, 0)); // still since 11:00
    await send(history(4), walk(4, TODAY, 0, 10, 300)); // offline since 10:00
    const h = await herd();
    expect(h.rows.map((r) => r.status)).toEqual(["normal", "low", "low", "offline"]);
    expect(h.counts).toEqual({ all: 4, attention: 2, offline: 1 });
    expect(Math.round(h.rows[1].deltaPct! / 5) * 5).toBe(-60);

    const { data } = (await dbElephantData(db, "03", NOW))!;
    const still = buildElephant(data, "03", NOW, false, DEFAULT_RULES)!.evaluation;
    expect(still.rules.noMovement.triggered).toBe(true);
    expect(still.month.filter((d) => d.steps !== null)).toHaveLength(9);
  });

  it("does not report battery, signal or firmware it does not have", async () => {
    await send(walk(3, TODAY, 8, 9, 600));
    const { elephant } = (await dbElephantData(db, "03", NOW))!;
    expect(elephant.collar).toMatchObject({ battery: null, signal: null, firmware: null });
  });

  it("an hour with only a sliver of data is unknown, except the current one", async () => {
    // Fixes 08:00-10:10, nothing until 13:00, then up to 14:10.
    await send(walk(3, TODAY, 8, 10.34, 600), walk(3, TODAY, 13, 14.34, 600));
    const { data } = (await dbElephantData(db, "03", campInstant(TODAY, 14.4)))!;
    const hours = data.days.find((d) => d.date === TODAY)!.hours;
    expect(hours.map((v, h) => (v === null ? null : h)).filter((h) => h !== null)).toEqual([8, 9, 13, 14]);
  });
});
