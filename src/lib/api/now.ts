import { campDate, campInstant } from "@/lib/domain/time";
import type { DemoTime } from "./types";

const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/** Parse an ISO 8601 date-time with an explicit offset. null if invalid. */
export function parseAt(at: string): Date | null {
  if (!ISO_8601.test(at)) return null;
  const ms = Date.parse(at);
  return Number.isNaN(ms) ? null : new Date(ms);
}

/**
 * Which time is "now": a valid `at` wins; otherwise demo time (today's camp
 * date at 14:02 camp time); otherwise the real time. Null for an invalid `at`.
 */
export function resolveNow(
  at: string | null,
  demoTime: DemoTime,
  realNow: Date,
): Date | null {
  if (at !== null) return parseAt(at);
  return demoTime === "14:02" ? campInstant(campDate(realNow), 14 + 2 / 60) : realNow;
}
