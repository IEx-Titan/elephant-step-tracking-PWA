// Pretend to be the collars: post made-up GPS batches to /api/telemetry.
//
//   npm run simulate                       12 collars, 9 days, to localhost:3000
//   npm run simulate -- --days 31 --every 5
//   npm run simulate -- --url https://… --key …
//
// Do not point it at the database the vets use: it adds made-up movement.
// At the time it runs: 03 has been slow, 11 has not moved and 07 has not
// reported for a while, and 12 is a new collar.

import { parseArgs } from "node:util";

const { values: arg } = parseArgs({
  options: {
    url: { type: "string", default: "http://localhost:3000" },
    key: { type: "string", default: process.env.TELEMETRY_API_KEY ?? "" },
    collars: { type: "string", default: "12" },
    days: { type: "string", default: "9" },
    /** Minutes between fixes. */
    every: { type: "string", default: "2" },
    /** Typical GPS error in metres. */
    error: { type: "string", default: "5" },
  },
});
const every = Number(arg.every);
const gpsError = Number(arg.error);

// Metres per camp clock hour on an ordinary day; same shape as the sample data.
const PROFILE = [
  120, 90, 70, 50, 40, 60, 200, 520, 760, 900, 980, 860, 620, 560, 700, 820, 760, 520, 300, 180, 120, 90, 70, 80,
];
const HOUR = 3_600_000;
const LAT = 18.36;
const LON = 99.25;
const DEG = 111_195;

let seed = 7;
const random = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

async function post(data) {
  const res = await fetch(new URL("/api/telemetry", arg.url), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(arg.key && { Authorization: `Bearer ${arg.key}` }) },
    body: JSON.stringify({ data }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${body.error ?? res.statusText}`);
  return body;
}

const now = Date.now();
for (let id = 1; id <= Number(arg.collars); id++) {
  const days = id === 12 ? 2.5 : Number(arg.days);
  const level = 0.85 + 0.35 * random();
  const end = id === 7 ? now - 5 * HOUR : now;
  let [x, y, heading, ex, ey] = [0, 0, random() * 6.28, 0, 0];
  let walkedToday = 0;
  const midnight = Math.floor((now + 7 * HOUR) / (24 * HOUR)) * 24 * HOUR - 7 * HOUR;
  const points = [];
  for (let t = now - days * 24 * HOUR; t <= end; t += every * 60_000) {
    const hour = Math.floor(((t / HOUR + 7) % 24 + 24) % 24);
    let speed = (PROFILE[hour] / 60) * level * Math.max(0, 1 + 0.4 * gauss());
    if (id === 3 && t > midnight) speed *= 0.3;
    if (id === 11 && t > now - 4 * HOUR) speed = 0;
    heading += gauss() * 0.3 * Math.sqrt(every);
    // Turn back towards camp before wandering off the map.
    if (Math.hypot(x, y) > 2500) heading = Math.atan2(-y, -x);
    x += speed * every * Math.cos(heading);
    y += speed * every * Math.sin(heading);
    if (t > midnight) walkedToday += speed * every;
    // GPS error drifts slowly rather than jumping about.
    const keep = 0.9 ** every;
    ex = keep * ex + Math.sqrt(1 - keep * keep) * gpsError * gauss();
    ey = keep * ey + Math.sqrt(1 - keep * keep) * gpsError * gauss();
    points.push({
      id,
      lat: LAT + (y + ey) / DEG,
      lon: LON + (x + ex) / (DEG * Math.cos((LAT * Math.PI) / 180)),
      time: new Date(t).toISOString(),
    });
  }
  let stored = 0;
  for (let i = 0; i < points.length; i += 5000) stored += (await post(points.slice(i, i + 5000))).stored;
  console.log(`Collar ${id}: ${stored} new points, really walked ${(walkedToday / 1000).toFixed(2)} km today`);
}
