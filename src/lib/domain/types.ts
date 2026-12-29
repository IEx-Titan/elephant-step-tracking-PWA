// Domain types from docs/spec.md §4. Times on the wire are ISO 8601 UTC;
// dates ("YYYY-MM-DD") are camp dates in Asia/Bangkok.

export type Status = "normal" | "low" | "offline";
export type Signal = "good" | "fair" | "none";

export interface Camp {
  id: string;
  name: string;
  collarCount: number;
}

export interface Elephant {
  id: string; // "03"
  name: string; // "Elephant 03"
  tag: string; // "Tag #003"
  campId: string;
  collar: {
    id: string;
    /** null while the collars do not report it. */
    battery: number | null;
    signal: Signal | null;
    lastSyncAt: string;
    firmware: string | null;
  };
  /** Camp date of the first full day of data. */
  firstDataDate: string;
}

/**
 * Steps per clock hour in camp time. `null` = no data for that hour.
 * The hour of the last sync holds the steps up to then.
 */
export interface DaySteps {
  elephantId: string;
  date: string;
  hours: (number | null)[]; // length 24
}

export interface RuleSettings {
  noMovement: { enabled: boolean; hours: number };
  belowBaseline: { enabled: boolean; pct: number };
  collarOffline: { enabled: boolean; hours: number };
}

export type AlertType =
  | "no_movement"
  | "below_baseline"
  | "collar_offline"
  | "recovered"
  | "back_online";

export interface Alert {
  id: string; // `${type}-${elephantId}-${campDate}`
  type: AlertType;
  elephantId: string;
  at: string;
  title: string;
  detail: string;
  readAt: string | null;
}

export const DEFAULT_RULES: RuleSettings = {
  noMovement: { enabled: true, hours: 2 },
  belowBaseline: { enabled: true, pct: 40 },
  collarOffline: { enabled: true, hours: 3 },
};
