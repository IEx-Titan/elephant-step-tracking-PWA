import { describe, expect, it } from "vitest";
import { buildHerd } from "@/lib/api/builders";
import { sampleCampData } from "@/lib/data/sample";
import { campInstant } from "@/lib/domain/time";
import { DEFAULT_RULES } from "@/lib/domain/types";
import { CAMP_ID } from "@/lib/mock";
import { ago, visibleHerd } from "./view";

const now = campInstant("2026-12-06", 14 + 2 / 60);
const rows = buildHerd(sampleCampData(CAMP_ID, now)!, now, true, DEFAULT_RULES).rows;
const ids = (o: Parameters<typeof visibleHerd>[1]) => visibleHerd(rows, o).map((r) => r.id);
const base = { filter: "all", query: "", sort: "attention" } as const;

describe("visibleHerd", () => {
  it("orders by needs attention at 14:02", () => {
    expect(ids(base)).toEqual(["11", "03", "07", "01", "02", "04", "05", "06", "08", "09", "10", "12"]);
  });
  it("does not mutate the input", () => {
    const copy = rows.map((r) => r.id);
    ids(base);
    expect(rows.map((r) => r.id)).toEqual(copy);
  });
  it("filters", () => {
    expect(ids({ ...base, filter: "attention" })).toEqual(["11", "03"]);
    expect(ids({ ...base, filter: "offline" })).toEqual(["07"]);
  });
  it("searches name, tag and collar, case-insensitive", () => {
    expect(ids({ ...base, query: "07" })).toEqual(["07"]);
    expect(ids({ ...base, query: "  ELEPHANT 03 " })).toEqual(["03"]);
    expect(ids({ ...base, query: "tag #012" })).toEqual(["12"]);
    expect(ids({ ...base, query: rows[0].collarId.toUpperCase() })).toContain(rows[0].id);
    expect(ids({ ...base, query: "zzz" })).toEqual([]);
  });
  it("combines filter and search", () => {
    expect(ids({ ...base, filter: "offline", query: "03" })).toEqual([]);
  });
  it("sorts by name and steps", () => {
    expect(ids({ ...base, sort: "name" })).toEqual(rows.map((r) => r.id).sort());
    const most = visibleHerd(rows, { ...base, sort: "most" }).map((r) => r.stepsToday);
    expect(most).toEqual([...most].sort((a, b) => b - a));
    const least = visibleHerd(rows, { ...base, sort: "least" }).map((r) => r.stepsToday);
    expect(least).toEqual([...least].sort((a, b) => a - b));
  });
});

describe("ago", () => {
  it("formats", () => {
    expect(ago(0)).toBe("just now");
    expect(ago(5)).toBe("5 min ago");
    expect(ago(180)).toBe("3 h ago");
    expect(ago(60 * 49)).toBe("2 d ago");
  });
});
