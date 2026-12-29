import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TelemetryPoint } from "@/lib/api/telemetry";
import type { Db } from "@/lib/db";
import { applySchema } from "@/lib/db/schema";
import { clearDb, createTestDb } from "@/lib/db/testDb";
import { MS_MINUTE, campInstant } from "@/lib/domain/time";
import { ingestTelemetry, isUsable, placeholderElephant } from "./ingest";

const NOW = campInstant("2026-12-28", 15);
let db: Db;
beforeAll(async () => {
  db = await createTestDb();
}, 30_000);
beforeEach(() => clearDb(db));

const point = (id: number, h: number, north: number, date = "2026-12-28"): TelemetryPoint => ({
  id,
  lat: 18.36 + north / 111_195,
  lon: 99.25,
  time: campInstant(date, h).toISOString(),
});
/** One fix a minute at 10 m/min. */
const walk = (id: number, from: number, to: number, date?: string) =>
  Array.from({ length: Math.round((to - from) * 60) }, (_, i) => point(id, from + i / 60, i * 10, date));

const hourly = async (id = 3) => {
  const { rows } = await db.query<{ h: string; m: number; c: number }>(
    `SELECT to_char(hour_start AT TIME ZONE 'Asia/Bangkok', 'DD HH24') AS h,
       round(metres)::int AS m, round(covered_minutes)::int AS c
     FROM hourly_distance WHERE device_id = $1 ORDER BY hour_start`,
    [id],
  );
  return Object.fromEntries(rows.map((r) => [r.h, r.m]));
};

describe("ingestTelemetry", () => {
  it("stores points, registers the collar and computes distance per camp hour", async () => {
    expect(await ingestTelemetry(db, walk(3, 9, 12), NOW)).toEqual({ stored: 180, duplicates: 0, ignored: 0 });
    const h = await hourly();
    expect(Object.keys(h)).toEqual(["28 09", "28 10", "28 11"]);
    expect(h["28 10"]).toBe(600);
    const { rows } = await db.query("SELECT id, name, tag, camp_id FROM elephants");
    expect(rows).toEqual([{ id: "03", name: "Elephant 03", tag: "Tag #003", camp_id: "camp-1" }]);
  });

  it("gives the same distances for repeated, split and out-of-order batches", async () => {
    const all = [...walk(3, 21, 24, "2026-12-27"), ...walk(3, 0, 3)];
    await ingestTelemetry(db, all, NOW);
    const expected = await hourly();
    expect(Object.keys(expected)).toHaveLength(6);

    await clearDb(db);
    const chunks = [all.slice(200), all.slice(0, 90), all.slice(90, 200), all.slice(50, 250)];
    const results: Awaited<ReturnType<typeof ingestTelemetry>>[] = [];
    for (const c of chunks) results.push(await ingestTelemetry(db, c, NOW));
    expect(results.map((r) => r.duplicates)).toEqual([0, 0, 0, 200]);
    expect(await hourly()).toEqual(expected);
  });

  it("keeps collars apart", async () => {
    await ingestTelemetry(db, [...walk(3, 9, 10), ...walk(4, 9, 10).map((p) => ({ ...p, lat: 18.36 }))], NOW);
    expect((await hourly(3))["28 09"]).toBeGreaterThan(500);
    expect((await hourly(4))["28 09"]).toBe(0);
  });

  it("counts a repeated point inside one batch once", async () => {
    const p = point(3, 9, 0);
    expect(await ingestTelemetry(db, [p, p], NOW)).toEqual({ stored: 1, duplicates: 1, ignored: 0 });
  });

  it("skips points without a GPS lock or with an impossible clock, and keeps the rest", async () => {
    const batch = [
      ...walk(3, 9, 10),
      { ...point(3, 9.5, 0), lat: 0, lon: 0 },
      point(3, 9, 0, "1970-01-01"),
      point(3, 9, 0, "2027-06-01"),
    ];
    expect(await ingestTelemetry(db, batch, NOW)).toEqual({ stored: 60, duplicates: 0, ignored: 3 });
    expect(await ingestTelemetry(db, batch.slice(-3), NOW)).toEqual({ stored: 0, duplicates: 0, ignored: 3 });
  });

  it("accepts an empty batch", async () => {
    expect(await ingestTelemetry(db, [], NOW)).toEqual({ stored: 0, duplicates: 0, ignored: 0 });
  });

  it("does not undo a renamed elephant", async () => {
    await ingestTelemetry(db, walk(3, 9, 10), NOW);
    await db.query("UPDATE elephants SET name = 'Renamed' WHERE device_id = 3");
    await ingestTelemetry(db, walk(3, 10, 11), NOW);
    const { rows } = await db.query("SELECT name FROM elephants");
    expect(rows).toEqual([{ name: "Renamed" }]);
  });
});

describe("isUsable", () => {
  it("allows a slightly fast collar clock", () => {
    const p = (min: number) => ({ ...point(1, 0, 0), time: new Date(NOW.getTime() + min * MS_MINUTE).toISOString() });
    expect(isUsable(p(4), NOW)).toBe(true);
    expect(isUsable(p(6), NOW)).toBe(false);
  });
});

describe("placeholderElephant", () => {
  it("gives every collar number its own id", () => {
    expect([0, 3, 12, 103].map((n) => placeholderElephant(n).id)).toEqual(["00", "03", "12", "103"]);
    expect(placeholderElephant(103).tag).toBe("Tag #103");
  });
});

describe("applySchema", () => {
  it("can run again without losing data", async () => {
    await ingestTelemetry(db, walk(3, 9, 10), NOW);
    await db.transaction(applySchema);
    expect(Object.keys(await hourly())).toEqual(["28 09"]);
  });
});
