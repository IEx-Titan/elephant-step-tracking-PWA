// Response and settings types shared by the route handlers and the client
// (docs/spec.md §6). Times are ISO 8601 UTC.

import type { Alert, Camp, Elephant, RuleSettings, Status } from "@/lib/domain/types";
import type { Evaluation } from "@/lib/domain/metrics";

export type QuietHours = "off" | "22:00-06:00" | "23:00-05:00";
export type Language = "en" | "th";
export type DemoTime = "live" | "14:02";

export interface Settings {
  campId: string;
  rules: RuleSettings;
  notifications: { push: boolean; quietHours: QuietHours };
  language: Language;
  /** "14:02" pins "now" to 14:02 camp time today. Only used with sample data. */
  demoTime: DemoTime;
}

export interface HerdRow {
  id: string;
  name: string;
  tag: string;
  collarId: string;
  status: Status;
  stepsToday: number;
  deltaPct: number | null;
  baselineDay: number | null;
  lastSyncAt: string;
  minutesSinceSync: number;
  /** 24 values, from Evaluation.cells. */
  sparkline: (number | null)[];
}

export interface HerdResponse {
  now: string;
  /** The data is made up: no database is connected. */
  demo: boolean;
  camp: Camp;
  /** Latest sync among collars that aren't offline. */
  updatedAt: string | null;
  counts: { all: number; attention: number; offline: number };
  /** Unsorted: the client sorts and filters. */
  rows: HerdRow[];
}

export interface ElephantResponse {
  now: string;
  demo: boolean;
  elephant: Elephant;
  evaluation: Evaluation;
  rules: RuleSettings;
}

export interface AlertItem extends Alert {
  elephantName: string;
}

export interface AlertsResponse {
  now: string;
  demo: boolean;
  unreadCount: number;
  /** Newest first. */
  alerts: AlertItem[];
}

export type AlertFilter = "unread" | "all";
