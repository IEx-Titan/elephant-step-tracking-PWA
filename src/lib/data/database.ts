// Real collar data: steps from the hourly distances in Postgres, shaped like the
// sample data.

import type { CampData } from "@/lib/api/builders";
import type { Queryable } from "@/lib/db";
import { BASELINE_LOOKBACK_DAYS } from "@/lib/domain/metrics";
import { estimateSteps } from "@/lib/domain/steps";
import { MS_HOUR, addCampDays, campDate, campHour, campInstant } from "@/lib/domain/time";
import type { Camp, DaySteps, Elephant } from "@/lib/domain/types";

/** The month chart shows 29 days before today and averages 30. */
const MONTH_DAYS = 30;
/** An hour with less data than this is reported as unknown, except the current one. */
const MIN_COVERED_MINUTES = 30;

export async function dbCamps(db: Queryable): Promise<Camp[]> {
  const { rows } = await db.query<Camp>(
    `SELECT c.id, c.name, count(e.id)::int AS "collarCount"
     FROM camps c LEFT JOIN elephants e ON e.camp_id = c.id
     GROUP BY c.id ORDER BY c.id`,
  );
  return rows;
}

/** The whole camp, with as many days as the alert rules need. `null` for an unknown camp. */
export async function dbCampData(db: Queryable, campId: string, now: Date): Promise<CampData | null> {
  const camp = (await dbCamps(db)).find((c) => c.id === campId);
  if (!camp) return null;
  return { camp, ...(await load(db, "camp_id", campId, now, BASELINE_LOOKBACK_DAYS)), historicalAlerts: [] };
}

/** One elephant with a month of days, or null for an unknown id. */
export async function dbElephantData(
  db: Queryable,
  id: string,
  now: Date,
): Promise<{ elephant: Elephant; data: CampData } | null> {
  const loaded = await load(db, "id", id, now, MONTH_DAYS);
  const elephant = loaded.elephants[0];
  if (!elephant) return null;
  const camp = (await dbCamps(db)).find((c) => c.id === elephant.campId)!;
  return { elephant, data: { camp, ...loaded, historicalAlerts: [] } };
}

interface Row {
  id: string;
  name: string;
  tag: string;
  camp_id: string;
  device_id: string;
  first_ms: number;
  last_ms: number;
  /** Hours since the epoch, and the metres walked in each. */
  hours: number[] | null;
  metres: number[] | null;
}

async function load(
  db: Queryable,
  column: "camp_id" | "id",
  value: string,
  now: Date,
  daysBack: number,
): Promise<Pick<CampData, "elephants" | "days">> {
  const today = campDate(now);
  // Hours come back as two arrays per elephant: the app polls every minute, and
  // free databases limit how much can be read each month.
  const { rows } = await db.query<Row>(
    `SELECT e.id, e.name, e.tag, e.camp_id, e.device_id::text,
       extract(epoch FROM f.first)::float8 * 1000 AS first_ms,
       extract(epoch FROM f.last)::float8 * 1000 AS last_ms,
       h.hours, h.metres
     FROM elephants e
     CROSS JOIN LATERAL (
       SELECT min(p.time) AS first, max(p.time) AS last
       FROM telemetry_points p WHERE p.device_id = e.device_id AND p.time <= $2
     ) f
     CROSS JOIN LATERAL (
       SELECT array_agg((extract(epoch FROM d.hour_start) / 3600)::int ORDER BY d.hour_start) AS hours,
         array_agg(round(d.metres)::int ORDER BY d.hour_start) AS metres
       FROM hourly_distance d
       WHERE d.device_id = e.device_id AND d.hour_start >= $3 AND d.hour_start <= $2
         AND (d.covered_minutes >= $4 OR d.hour_start > f.last - interval '1 hour')
     ) h
     WHERE e.${column} = $1 AND f.last IS NOT NULL
     ORDER BY e.id`,
    [value, now.toISOString(), campInstant(addCampDays(today, -daysBack)).toISOString(), MIN_COVERED_MINUTES],
  );

  const elephants: Elephant[] = [];
  const days: DaySteps[] = [];
  for (const r of rows) {
    elephants.push({
      id: r.id,
      name: r.name,
      tag: r.tag,
      campId: r.camp_id,
      collar: {
        id: `C-${r.device_id.padStart(3, "0")}`,
        battery: null,
        signal: null,
        firmware: null,
        // The newest GPS fix, not when it arrived: that is how far the data goes.
        lastSyncAt: new Date(r.last_ms).toISOString(),
      },
      firstDataDate: addCampDays(campDate(r.first_ms), 1),
    });
    const byDate = new Map<string, DaySteps>();
    r.hours?.forEach((hour, i) => {
      const at = hour * MS_HOUR;
      const date = campDate(at);
      let day = byDate.get(date);
      if (!day) {
        day = { elephantId: r.id, date, hours: Array<number | null>(24).fill(null) };
        byDate.set(date, day);
      }
      day.hours[campHour(at)] = estimateSteps(r.metres![i]);
    });
    days.push(...byDate.values());
  }
  return { elephants, days };
}
