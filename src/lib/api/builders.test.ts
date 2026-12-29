import { describe, expect, it } from "vitest";
import { campInstant } from "@/lib/domain/time";
import { DEFAULT_RULES, type RuleSettings } from "@/lib/domain/types";
import { sampleCampData, sampleElephantData } from "@/lib/data/sample";
import { CAMP_ID, SECOND_CAMP_ID } from "@/lib/mock";
import { buildAlerts, buildElephant, buildHerd, unreadAlertIds } from "./builders";

const now = campInstant("2026-12-06", 14 + 2 / 60);
const camp = sampleCampData(CAMP_ID, now)!;
const rules = (patch: Partial<{ [K in keyof RuleSettings]: Partial<RuleSettings[K]> }>): RuleSettings => ({
  noMovement: { ...DEFAULT_RULES.noMovement, ...patch.noMovement },
  belowBaseline: { ...DEFAULT_RULES.belowBaseline, ...patch.belowBaseline },
  collarOffline: { ...DEFAULT_RULES.collarOffline, ...patch.collarOffline },
});
const herd = (r: RuleSettings) => buildHerd(camp, now, true, r);
const status = (r: RuleSettings, id: string) => herd(r).rows.find((x) => x.id === id)!.status;
const alerts = (r: RuleSettings, read = {}, filter: "unread" | "all" = "unread") =>
  buildAlerts(camp, now, true, r, read, filter);

describe("buildHerd", () => {
  it("counts and updatedAt at 14:02", () => {
    const h = herd(DEFAULT_RULES);
    expect(h.counts).toEqual({ all: 12, attention: 2, offline: 1 });
    expect(h.rows).toHaveLength(12);
    expect(h.now).toBe(now.toISOString());
    expect(h.demo).toBe(true);
    const by = Object.fromEntries(h.rows.map((r) => [r.id, r.status]));
    expect(by["03"]).toBe("low");
    expect(by["11"]).toBe("low");
    expect(by["07"]).toBe("offline");
    const online = h.rows.filter((r) => r.id !== "07").map((r) => Date.parse(r.lastSyncAt));
    expect(h.updatedAt).toBe(new Date(Math.max(...online)).toISOString());
    expect(h.rows.every((r) => r.sparkline.length === 24)).toBe(true);
  });

  it("returns 0 rows for the second camp", () => {
    const c2 = sampleCampData(SECOND_CAMP_ID, now)!;
    const h = buildHerd(c2, now, true, DEFAULT_RULES);
    expect(h.rows).toEqual([]);
    expect(h.counts).toEqual({ all: 0, attention: 0, offline: 0 });
    expect(h.updatedAt).toBeNull();
  });

  it("flags an unknown camp as not found", () => {
    expect(sampleCampData("nope", now)).toBeNull();
  });
});

describe("buildAlerts", () => {
  it("has 3 unread, newest first, and historical alerts already read", () => {
    const a = alerts(DEFAULT_RULES);
    expect(a.unreadCount).toBe(3);
    expect(a.alerts.map((x) => x.elephantId).sort()).toEqual(["03", "07", "11"]);
    const all = alerts(DEFAULT_RULES, {}, "all");
    expect(all.alerts).toHaveLength(7);
    const times = all.alerts.map((x) => Date.parse(x.at));
    expect(times).toEqual([...times].sort((x, y) => y - x));
    expect(all.alerts.filter((x) => x.readAt !== null)).toHaveLength(4);
    expect(all.alerts[0].elephantName).toMatch(/^Elephant /);
  });

  it("is 0 unread after marking all read", () => {
    const ids = unreadAlertIds(camp, now, DEFAULT_RULES, {});
    expect(ids).toHaveLength(3);
    const read = Object.fromEntries(ids.map((id) => [id, now.toISOString()]));
    const a = alerts(DEFAULT_RULES, read);
    expect(a.unreadCount).toBe(0);
    expect(a.alerts).toEqual([]);
    expect(alerts(DEFAULT_RULES, read, "all").alerts).toHaveLength(7);
  });

  it("checked marks only that elephant's alerts", () => {
    expect(unreadAlertIds(camp, now, DEFAULT_RULES, {}, "07")).toHaveLength(1);
    expect(unreadAlertIds(camp, now, DEFAULT_RULES, {}, "01")).toEqual([]);
  });

  it("second camp has no alerts", () => {
    const c2 = sampleCampData(SECOND_CAMP_ID, now)!;
    expect(buildAlerts(c2, now, true, DEFAULT_RULES, {}, "all").alerts).toEqual([]);
  });
});

describe("rule settings flow through", () => {
  it("below-baseline off: 03 normal, 2 unread (07, 11)", () => {
    const r = rules({ belowBaseline: { enabled: false } });
    expect(status(r, "03")).toBe("normal");
    const a = alerts(r);
    expect(a.unreadCount).toBe(2);
    expect(a.alerts.map((x) => x.elephantId).sort()).toEqual(["07", "11"]);
  });

  it("no-movement off: 11 still low via below-baseline", () => {
    const r = rules({ noMovement: { enabled: false } });
    expect(status(r, "11")).toBe("low");
    const a = alerts(r).alerts.find((x) => x.elephantId === "11");
    expect(a?.type).toBe("below_baseline");
  });

  it("both off: only 07 flagged", () => {
    const r = rules({ noMovement: { enabled: false }, belowBaseline: { enabled: false } });
    const h = herd(r);
    expect(h.rows.filter((x) => x.status !== "normal").map((x) => x.id)).toEqual(["07"]);
    expect(alerts(r).unreadCount).toBe(1);
  });
});

describe("buildElephant", () => {
  it("returns the evaluation and rules", () => {
    const found = sampleElephantData("03", now)!;
    const e = buildElephant(found.data, "03", now, true, DEFAULT_RULES)!;
    expect(e.elephant.id).toBe("03");
    expect(e.evaluation.status).toBe("low");
    expect(e.evaluation.week).toHaveLength(7);
    expect(e.evaluation.month).toHaveLength(30);
    expect(e.rules).toEqual(DEFAULT_RULES);
  });

  it("unknown elephant is not found", () => {
    expect(sampleElephantData("99", now)).toBeNull();
    expect(buildElephant(camp, "99", now, true, DEFAULT_RULES)).toBeNull();
  });
});
