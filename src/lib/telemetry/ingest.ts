// Store a telemetry batch and refresh the hourly distances it touches.

import type { TelemetryPoint } from "@/lib/api/telemetry";
import type { Db, Queryable } from "@/lib/db";
import {
  FIX_WINDOW_MINUTES,
  MAX_GAP_MINUTES,
  hourlyDistance,
  type Fix,
} from "@/lib/domain/distance";
import { MS_DAY, MS_HOUR, MS_MINUTE, addCampDays, campDate, campInstant } from "@/lib/domain/time";

/** Fixes dated further ahead than this come from a collar whose clock is wrong. */
const MAX_AHEAD_MINUTES = 5;
/** Older than this, too: a clock that was never set reports 1970. */
const MAX_AGE_DAYS = 90;
/** How far outside a day to read, so its first and last hours come out the same every time. */
const MARGIN_MS = 2 * MAX_GAP_MINUTES * MS_MINUTE;

export interface IngestResult {
  /** New points written. */
  stored: number;
  /** Points we already had (same collar, same time), e.g. a re-sent batch. */
  duplicates: number;
  /** Points without a usable position or time. */
  ignored: number;
}

/** False for "no GPS lock" (0, 0) and for impossible times. */
export function isUsable(p: TelemetryPoint, now: Date): boolean {
  const t = Date.parse(p.time);
  return (
    !(p.lat === 0 && p.lon === 0) &&
    t <= now.getTime() + MAX_AHEAD_MINUTES * MS_MINUTE &&
    t >= now.getTime() - MAX_AGE_DAYS * MS_DAY
  );
}

/** Collar 3 -> elephant "03". Placeholder names until someone renames the row. */
export function placeholderElephant(deviceId: number) {
  const id = String(deviceId).padStart(2, "0");
  return { id, name: `Elephant ${id}`, tag: `Tag #${String(deviceId).padStart(3, "0")}` };
}

export async function ingestTelemetry(
  db: Db,
  points: readonly TelemetryPoint[],
  now: Date,
): Promise<IngestResult> {
  const usable = points.filter((p) => isUsable(p, now));
  const ignored = points.length - usable.length;
  if (usable.length === 0) return { stored: 0, duplicates: 0, ignored };

  // All or nothing: if anything fails the collar sends the same batch again.
  return db.transaction(async (tx) => {
    const devices = [...new Set(usable.map((p) => p.id))].sort((a, b) => a - b);
    await registerCollars(tx, devices);

    const { rows } = await tx.query<{ device_id: string; hour: number; points: number }>(
      `WITH added AS (
         INSERT INTO telemetry_points (device_id, time, lat, lon)
         SELECT * FROM unnest($1::bigint[], $2::timestamptz[], $3::float8[], $4::float8[])
         ON CONFLICT DO NOTHING
         RETURNING device_id, time
       )
       SELECT device_id::text, floor(extract(epoch FROM time) / 3600)::int AS hour, count(*)::int AS points
       FROM added GROUP BY 1, 2`,
      [
        usable.map((p) => p.id),
        usable.map((p) => p.time),
        usable.map((p) => p.lat),
        usable.map((p) => p.lon),
      ],
    );

    const days = new Map<string, { deviceId: string; date: string }>();
    for (const r of rows) {
      const from = campDate(r.hour * MS_HOUR - MARGIN_MS);
      const to = campDate((r.hour + 1) * MS_HOUR + MARGIN_MS);
      for (let date = from; date <= to; date = addCampDays(date, 1)) {
        days.set(`${r.device_id} ${date}`, { deviceId: r.device_id, date });
      }
    }
    await refreshDays(tx, [...days.values()]);

    const stored = rows.reduce((n, r) => n + r.points, 0);
    return { stored, duplicates: usable.length - stored, ignored };
  });
}

/** Add elephants for collars we have not seen, and lock them for this transaction. */
async function registerCollars(tx: Queryable, devices: readonly number[]) {
  const e = devices.map(placeholderElephant);
  await tx.query(
    `INSERT INTO elephants (id, device_id, name, tag)
     SELECT * FROM unnest($1::text[], $2::bigint[], $3::text[], $4::text[])
     ON CONFLICT DO NOTHING`,
    [e.map((x) => x.id), devices, e.map((x) => x.name), e.map((x) => x.tag)],
  );
  // Two batches for one collar must refresh its distances one after the other,
  // or the slower one could overwrite the newer totals.
  await tx.query(
    `SELECT 1 FROM elephants WHERE device_id = ANY($1::bigint[]) ORDER BY device_id FOR UPDATE`,
    [devices],
  );
}

/**
 * Recompute whole camp days from the raw points. That keeps late, repeated and
 * out-of-order batches simple: the result only depends on what is stored.
 */
async function refreshDays(tx: Queryable, days: readonly { deviceId: string; date: string }[]) {
  if (days.length === 0) return;
  const windows = days.map(({ deviceId, date }) => {
    const from = campInstant(date).getTime();
    return { deviceId, from, to: from + MS_DAY, fixes: [] as Fix[] };
  });
  const iso = (ms: number) => new Date(ms).toISOString();
  const ids = windows.map((w) => w.deviceId);

  // One median position per time window. The median shrugs off a stray fix, and
  // doing it here means a collar that reports every second costs no more to read.
  const { rows } = await tx.query<{ n: number; t: number; lat: number; lon: number }>(
    `SELECT w.n::int AS n,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM p.time)::float8) AS t,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY p.lat) AS lat,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY p.lon) AS lon
     FROM unnest($1::bigint[], $2::timestamptz[], $3::timestamptz[])
       WITH ORDINALITY AS w (device_id, lo, hi, n)
     JOIN telemetry_points p ON p.device_id = w.device_id AND p.time >= w.lo AND p.time < w.hi
     GROUP BY w.n, floor(extract(epoch FROM p.time) / $4::float8)
     ORDER BY 1, 2`,
    [
      ids,
      windows.map((w) => iso(w.from - MARGIN_MS)),
      windows.map((w) => iso(w.to + MARGIN_MS)),
      FIX_WINDOW_MINUTES * 60,
    ],
  );
  for (const r of rows) windows[r.n - 1].fixes.push({ t: r.t * 1000, lat: r.lat, lon: r.lon });

  await tx.query(
    `DELETE FROM hourly_distance h
     USING unnest($1::bigint[], $2::timestamptz[], $3::timestamptz[]) AS w (device_id, lo, hi)
     WHERE h.device_id = w.device_id AND h.hour_start >= w.lo AND h.hour_start < w.hi`,
    [ids, windows.map((w) => iso(w.from)), windows.map((w) => iso(w.to))],
  );
  const hours = windows.flatMap((w) =>
    hourlyDistance(w.fixes, w.from, w.to).map((h) => ({ ...h, deviceId: w.deviceId })),
  );
  if (hours.length === 0) return;
  await tx.query(
    `INSERT INTO hourly_distance (device_id, hour_start, metres, covered_minutes)
     SELECT * FROM unnest($1::bigint[], $2::timestamptz[], $3::float8[], $4::float8[])`,
    [
      hours.map((h) => h.deviceId),
      hours.map((h) => iso(h.hourStart)),
      hours.map((h) => h.metres),
      hours.map((h) => h.coveredMinutes),
    ],
  );
}
