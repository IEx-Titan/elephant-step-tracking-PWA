import { describe, expect, it } from "vitest";
import type { HerdRow } from "@/lib/api/types";
import {
  alertTargetHref,
  defaultSelectedId,
  defaultSelectionHref,
  parseSelectedId,
  tabHref,
} from "./selection";

const row = (id: string, status: HerdRow["status"], deltaPct: number | null = null): HerdRow =>
  ({ id, name: `Elephant ${id}`, status, deltaPct, stepsToday: 0 }) as HerdRow;

describe("parseSelectedId", () => {
  it("accepts valid ids and rejects the rest", () => {
    expect(parseSelectedId("07")).toBe("07");
    expect(parseSelectedId(["11", "03"])).toBe("11");
    expect(parseSelectedId("13")).toBe("13");
    expect(parseSelectedId("103")).toBe("103");
    expect(parseSelectedId("../x")).toBeNull();
    expect(parseSelectedId("7")).toBeNull();
    expect(parseSelectedId("")).toBeNull();
    expect(parseSelectedId(undefined)).toBeNull();
    expect(parseSelectedId(null)).toBeNull();
  });
});

describe("defaultSelectedId", () => {
  it("picks the largest shortfall first", () => {
    const rows = [row("03", "normal"), row("07", "low", -20), row("11", "low", -45), row("05", "offline")];
    expect(defaultSelectedId(rows)).toBe("11");
  });
  it("falls back to offline, then to the first by name", () => {
    expect(defaultSelectedId([row("02", "normal"), row("05", "offline")])).toBe("05");
    expect(defaultSelectedId([row("04", "normal"), row("02", "normal")])).toBe("02");
  });
  it("is null for an empty herd and does not mutate the input", () => {
    expect(defaultSelectedId([])).toBeNull();
    const rows = [row("04", "normal"), row("02", "normal")];
    defaultSelectedId(rows);
    expect(rows[0].id).toBe("04");
  });
});

describe("tabHref", () => {
  it("elephants tab: the selection on iPad, the list on phones", () => {
    expect(tabHref("elephants", "11", true)).toBe("/elephants/11");
    expect(tabHref("elephants", "11", false)).toBe("/");
    expect(tabHref("elephants", null, true)).toBe("/");
  });
  it("alerts and settings carry the selection", () => {
    expect(tabHref("alerts", "11", true)).toBe("/alerts?e=11");
    expect(tabHref("settings", "11", false)).toBe("/settings?e=11");
    expect(tabHref("alerts", null, true)).toBe("/alerts");
  });
});

describe("alertTargetHref", () => {
  it("stays on Alerts on iPad, opens the detail on phones", () => {
    expect(alertTargetHref("07", true)).toBe("/alerts?e=07");
    expect(alertTargetHref("07", false)).toBe("/elephants/07");
  });
});

describe("defaultSelectionHref", () => {
  const base = { wide: true, selectedId: null, defaultId: "11" };
  it("never acts on phones", () => {
    expect(defaultSelectionHref({ ...base, tab: "elephants", wide: false })).toBeNull();
  });
  it("redirects each tab to its own URL form", () => {
    expect(defaultSelectionHref({ ...base, tab: "elephants" })).toBe("/elephants/11");
    expect(defaultSelectionHref({ ...base, tab: "alerts" })).toBe("/alerts?e=11");
    expect(defaultSelectionHref({ ...base, tab: "settings" })).toBe("/settings?e=11");
  });
  it("does nothing once selected (no loop) or without data", () => {
    expect(defaultSelectionHref({ ...base, tab: "alerts", selectedId: "07" })).toBeNull();
    expect(defaultSelectionHref({ ...base, tab: "alerts", defaultId: null })).toBeNull();
    expect(defaultSelectionHref({ ...base, tab: "alerts", defaultId: "x" })).toBeNull();
  });
});
