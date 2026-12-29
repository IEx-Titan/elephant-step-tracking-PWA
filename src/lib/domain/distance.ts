// Distance walked, from GPS fixes. Pure: no clock, no I/O.
//
// GPS positions wobble by several metres even when the animal stands still, so
// adding up every fix-to-fix move reports a sleeping elephant as walking. The
// caller first thins the fixes to one median position per FIX_WINDOW_MINUTES;
// this module then only counts a move once the animal is MIN_MOVE_METRES away
// from where it last settled. See docs/spec.md §4.1.

import { MS_HOUR, MS_MINUTE } from "./time";

/** Fixes are thinned to one median position per window of this length. */
export const FIX_WINDOW_MINUTES = 5;
/** Moves shorter than this from the last settled position are GPS wobble. */
export const MIN_MOVE_METRES = 25;
/** Fixes further apart than this are not joined: what happened between is unknown. */
export const MAX_GAP_MINUTES = 90;
/** Faster than this between two windows is a GPS jump or a truck, not walking. */
export const MAX_SPEED_M_PER_S = 4;

export interface Fix {
  /** Epoch ms. */
  t: number;
  lat: number;
  lon: number;
}

export interface HourDistance {
  /** Epoch ms of the start of the clock hour. */
  hourStart: number;
  metres: number;
  /** Minutes of the hour that lie between two joined fixes, 0-60. */
  coveredMinutes: number;
}

const EARTH_RADIUS_M = 6_371_000;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in metres (haversine). */
export function metresBetween(a: Pick<Fix, "lat" | "lon">, b: Pick<Fix, "lat" | "lon">): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

const tooFast = (a: Fix, b: Fix) =>
  metresBetween(a, b) > MAX_SPEED_M_PER_S * Math.max(1, (b.t - a.t) / 1000);

/** Drop single positions that jump away and straight back. */
function withoutSpikes(fixes: readonly Fix[]): Fix[] {
  return fixes.filter((f, i) => {
    const prev = fixes[i - 1];
    const next = fixes[i + 1];
    return !(prev && next && tooFast(prev, f) && tooFast(f, next) && !tooFast(prev, next));
  });
}

/**
 * Metres walked in each clock hour of [from, to), from thinned fixes in time
 * order. Pass fixes up to MAX_GAP_MINUTES outside the range too, so moves that
 * cross its edges are counted. Hours with no joined fixes are left out: unknown
 * is not the same as zero.
 */
export function hourlyDistance(fixes: readonly Fix[], from: number, to: number): HourDistance[] {
  const hours = new Map<number, HourDistance>();
  /** Spread `metres` over the clock hours between two fixes, by time. */
  const add = (start: number, end: number, metres: number) => {
    for (let h = Math.floor(start / MS_HOUR) * MS_HOUR; h < end; h += MS_HOUR) {
      if (h < from || h >= to) continue;
      const ms = Math.min(end, h + MS_HOUR) - Math.max(start, h);
      const hour = hours.get(h) ?? { hourStart: h, metres: 0, coveredMinutes: 0 };
      hour.metres += metres * (ms / (end - start));
      hour.coveredMinutes += ms / MS_MINUTE;
      hours.set(h, hour);
    }
  };

  let settled: Fix | undefined;
  let prev: Fix | undefined;
  for (const fix of withoutSpikes(fixes)) {
    if (prev && settled && fix.t > prev.t && fix.t - prev.t <= MAX_GAP_MINUTES * MS_MINUTE) {
      const moved = metresBetween(settled, fix);
      if (tooFast(prev, fix)) {
        // Relocated (or a GPS jump at the end of the data): carry on from there.
        add(prev.t, fix.t, 0);
        settled = fix;
      } else if (moved >= MIN_MOVE_METRES) {
        add(prev.t, fix.t, moved);
        settled = fix;
      } else {
        add(prev.t, fix.t, 0);
      }
    } else {
      settled = fix;
    }
    prev = fix;
  }
  return [...hours.values()].sort((a, b) => a.hourStart - b.hourStart);
}
