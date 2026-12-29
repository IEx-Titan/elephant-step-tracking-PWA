import { describe, expect, it } from "vitest";
import { resolveNow } from "./now";

const real = new Date("2026-12-06T20:30:00Z"); // 03:30 on 7 Dec, camp time

describe("resolveNow", () => {
  it("a valid `at` wins, even in demo mode", () => {
    const r = resolveNow("2026-12-06T10:00:00+07:00", "14:02", real)!;
    expect(r.toISOString()).toBe("2026-12-06T03:00:00.000Z");
  });

  it("demo time is today's camp date at 14:02 camp time", () => {
    const r = resolveNow(null, "14:02", real)!;
    expect(r.toISOString()).toBe("2026-12-07T07:02:00.000Z");
  });

  it("live uses the real time", () => {
    const r = resolveNow(null, "live", real)!;
    expect(r).toEqual(real);
  });

  it("rejects a bad `at`", () => {
    for (const bad of ["", "yesterday", "2026-13-40T00:00:00Z", "2026-12-06", "2026-12-06T10:00"]) {
      expect(resolveNow(bad, "live", real)).toBeNull();
    }
  });
});
