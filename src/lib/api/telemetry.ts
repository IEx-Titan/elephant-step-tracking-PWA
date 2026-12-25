import { parseAt } from "./now";

export const MAX_BATCH_SIZE = 10_000;

export interface TelemetryPoint {
  id: number;
  lat: number;
  lon: number;
  /** Normalized ISO 8601 UTC timestamp. */
  time: string;
}

export type TelemetryBatchResult =
  | { ok: true; data: TelemetryPoint[] }
  | { ok: false; error: string };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

class Invalid extends Error {}
const fail = (msg: string): never => {
  throw new Invalid(msg);
};

function onlyKeys(o: Obj, allowed: readonly string[], path: string) {
  for (const k of Object.keys(o)) {
    if (!allowed.includes(k)) fail(`Unknown key: ${path}${k}`);
  }
}

function parseId(v: unknown, path: string): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) {
    return fail(`${path} must be a non-negative integer`);
  }
  return v;
}

function parseCoord(v: unknown, path: string, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) {
    return fail(`${path} must be a number from ${min} to ${max}`);
  }
  return v;
}

/**
 * Parse a timestamp into an ISO 8601 UTC string.
 * Accepts an ISO 8601 date-time string with an explicit timezone offset,
 * or a finite Unix epoch number (seconds if < 1e12, otherwise milliseconds).
 */
function parseTimestamp(v: unknown, path: string): string {
  if (typeof v === "string") {
    const parsed = parseAt(v);
    if (!parsed) {
      return fail(
        `${path} must be an ISO 8601 date-time with timezone offset or a Unix timestamp`,
      );
    }
    return parsed.toISOString();
  }
  if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
    const ms = v < 1e12 ? v * 1000 : v;
    const date = new Date(ms);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }
  return fail(`${path} must be an ISO 8601 date-time with timezone offset or a Unix timestamp`);
}

/** Validate and normalize a `{ data: [...] }` telemetry batch payload. */
export function parseTelemetryBatch(raw: unknown): TelemetryBatchResult {
  try {
    if (!isObj(raw)) return fail("Body must be a JSON object");
    onlyKeys(raw, ["data"], "");
    if (!Array.isArray(raw.data)) return fail("data must be an array");
    if (raw.data.length > MAX_BATCH_SIZE) {
      return fail(`data must contain at most ${MAX_BATCH_SIZE} items`);
    }

    const points: TelemetryPoint[] = raw.data.map((item, i) => {
      const prefix = `data[${i}].`;
      if (!isObj(item)) return fail(`data[${i}] must be an object`);
      onlyKeys(item, ["id", "lat", "lon", "time"], prefix);
      return {
        id: parseId(item.id, `${prefix}id`),
        lat: parseCoord(item.lat, `${prefix}lat`, -90, 90),
        lon: parseCoord(item.lon, `${prefix}lon`, -180, 180),
        time: parseTimestamp(item.time, `${prefix}time`),
      };
    });

    return { ok: true, data: points };
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, error: e.message };
    throw e;
  }
}
