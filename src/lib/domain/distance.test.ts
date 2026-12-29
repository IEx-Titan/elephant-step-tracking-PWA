import { describe, expect, it } from "vitest";
import { hourlyDistance, metresBetween, type Fix } from "./distance";
import { MS_HOUR, campInstant } from "./time";

const LAT = 18.36;
const LON = 99.25;
const DEG = 111_195; // metres per degree of latitude
const DAY = "2026-12-28";
const day = campInstant(DAY).getTime();

/** A fix `north` metres from camp at camp hour `h`. */
const at = (h: number, north: number): Fix => ({ t: day + h * MS_HOUR, lat: LAT + north / DEG, lon: LON });
/** Fixes every 5 minutes over [from, to] hours; `north(minutes since from)`. */
const every5 = (from: number, to: number, north: (min: number) => number): Fix[] =>
  Array.from({ length: Math.round((to - from) * 12) + 1 }, (_, i) => at(from + i / 12, north(i * 5)));

const run = (fixes: Fix[]) =>
  Object.fromEntries(
    hourlyDistance(fixes, day, day + 24 * MS_HOUR).map((h) => [
      (h.hourStart - day) / MS_HOUR,
      { m: Math.round(h.metres), min: Math.round(h.coveredMinutes) },
    ]),
  );

describe("metresBetween", () => {
  it("matches known distances", () => {
    expect(metresBetween({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(111_195, -1);
    // A degree of longitude is shorter away from the equator.
    expect(metresBetween({ lat: 60, lon: 0 }, { lat: 60, lon: 1 })).toBeCloseTo(55_597, -1);
    expect(metresBetween({ lat: LAT, lon: LON }, { lat: LAT, lon: LON })).toBe(0);
  });
});

describe("hourlyDistance", () => {
  it("adds up a straight walk per clock hour", () => {
    // 10 m/min for two hours.
    expect(run(every5(9, 11, (m) => m * 10))).toEqual({ 9: { m: 600, min: 60 }, 10: { m: 600, min: 60 } });
  });

  it("counts GPS wobble around one spot as zero, not as walking", () => {
    const wobble = [0, 9, -8, 12, -10, 4, -12, 11];
    const fixes = every5(1, 4, (m) => wobble[(m / 5) % wobble.length]);
    expect(run(fixes)).toEqual({ 1: { m: 0, min: 60 }, 2: { m: 0, min: 60 }, 3: { m: 0, min: 60 } });
  });

  it("still counts slow grazing that adds up", () => {
    // 3 m/min: each 15 m move is below the threshold, the total is not.
    const r = run(every5(6, 8, (m) => m * 3));
    expect(r[6].m + r[7].m).toBeGreaterThan(320);
    expect(r[6].m + r[7].m).toBeLessThanOrEqual(360);
  });

  it("splits a move across the clock hours it spans, midnight included", () => {
    expect(run([at(9.75, 0), at(10.25, 100)])).toEqual({ 9: { m: 50, min: 15 }, 10: { m: 50, min: 15 } });
    // Yesterday 23:30 to today 00:30: only today's half belongs to today.
    expect(run([at(-0.5, 0), at(0.5, 100)])).toEqual({ 0: { m: 50, min: 30 } });
    expect(run([at(23.5, 0), at(24.5, 100)])).toEqual({ 23: { m: 50, min: 30 } });
  });

  it("puts a move after a long rest in the hour it happened, not across the rest", () => {
    const fixes = [...every5(1, 5, () => 0), at(5 + 1 / 12, 60)];
    expect(run(fixes)).toMatchObject({ 1: { m: 0 }, 4: { m: 0 }, 5: { m: 60 } });
  });

  it("leaves hours without data out instead of reporting zero", () => {
    const fixes = [...every5(6, 7, (m) => m * 10), ...every5(10, 11, (m) => 5000 + m * 10)];
    const r = run(fixes);
    expect(Object.keys(r)).toEqual(["6", "10"]);
    // The 4.4 km between the two stretches is not counted.
    expect(r[10].m).toBe(600);
  });

  it("joins sparse fixes, up to 90 minutes apart", () => {
    expect(run([at(8, 0), at(9, 300), at(10, 700)])).toEqual({ 8: { m: 300, min: 60 }, 9: { m: 400, min: 60 } });
    expect(run([at(8, 0), at(9.6, 300)])).toEqual({});
  });

  it("ignores a single position that jumps away and back", () => {
    const fixes = every5(9, 10, (m) => m * 10);
    fixes[6] = at(9.5, 90_000);
    expect(run(fixes)).toEqual({ 9: { m: 600, min: 60 } });
  });

  it("does not count being moved by truck, and carries on from the new place", () => {
    const fixes = [...every5(9, 10, (m) => m * 10), ...every5(10 + 1 / 12, 11, (m) => 20_000 + m * 10)];
    const r = run(fixes);
    expect(r[9].m).toBe(600);
    expect(r[10].m).toBe(550);
  });

  it("handles no fixes and one fix", () => {
    expect(run([])).toEqual({});
    expect(run([at(9, 0)])).toEqual({});
  });

  it("handles two fixes with the same time", () => {
    expect(run([at(9, 0), at(9, 40), at(9.5, 140)])).toEqual({ 9: { m: 100, min: 30 } });
  });
});
