import { hasDatabase } from "@/lib/db";
import { resolveNow } from "./now";
import type { Settings } from "./types";

const NO_STORE = { "Cache-Control": "no-store" };

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: NO_STORE });
export const noContent = () => new Response(null, { status: 204, headers: NO_STORE });
export const error = (status: number, message: string) => json({ error: message }, status);

/**
 * "Now" for a request, or a 400 response for a bad `at`. `demo` means the data
 * is made up; the pinned demo time never applies to real data.
 */
export function nowFor(url: URL, settings: Settings): { now: Date; demo: boolean } | Response {
  const demo = !hasDatabase();
  const now = resolveNow(url.searchParams.get("at"), demo ? settings.demoTime : "live", new Date());
  return now
    ? { now, demo }
    : error(400, "Invalid `at`: expected an ISO 8601 date-time, e.g. 2026-12-06T14:02:00+07:00");
}
