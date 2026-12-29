# Collar data: sending it and storing it

## For the collar / gateway

```
POST /api/telemetry
Authorization: Bearer <TELEMETRY_API_KEY>
Content-Type: application/json

{ "data": [ { "id": 3, "lat": 18.3592, "lon": 99.2485, "time": "2026-12-29T02:30:00Z" } ] }
```

- `id`: the collar's number, a whole number. Collar 3 shows up as "Elephant 03" the first time it reports.
- `lat`, `lon`: decimal degrees.
- `time`: when the fix was taken, not when it was sent. ISO 8601 with an offset, or a Unix timestamp in seconds or milliseconds.
- Up to 10,000 points per request, for any mix of collars, in any order.

| Answer | Meaning | What to do |
|---|---|---|
| 202 `{ accepted, stored, duplicates, ignored, receivedAt }` | Saved | Delete the batch |
| 400 | The batch is malformed; `error` says where. Nothing was saved | Fix it; sending it again won't help |
| 401 | Missing or wrong key | Check the key |
| 503, any other 5xx, or no answer | Nothing was saved | Keep the batch and send it again |

Sending a batch twice is harmless: a point with the same `id` and `time` is counted under `duplicates` and stored once. `ignored` counts points without a GPS lock (`0, 0`), more than 5 minutes in the future or over 90 days old.

## Setting up the database (once)

Any Postgres works. **Supabase's** free plan suits collars that report day and night, because its database is always on. Neon's free plan allows about 400 awake hours a month and then stops until the next month.

1. Create a Supabase project in the **Singapore** region (`vercel.json` runs the app there too, so the two are close together).
2. In Supabase, open **Connect** and copy the **Transaction pooler** connection string. Put your database password in it.
3. In Vercel, open the project's **Settings → Environment Variables** and add these for **Production** only:
   - `DATABASE_URL`: the connection string
   - `TELEMETRY_API_KEY`: a long random string, e.g. from `openssl rand -hex 32`. Give it to whoever programs the collars, privately. The repo is public.
4. Redeploy. The tables are created on the first request.

Previews have no database this way, so a PR can never write to the real data.

Supabase's free plan holds 500 MB. A point takes about 100 bytes, so 12 collars sending one fix a minute fill it in about 9 months, and one fix every 10 seconds in about 7 weeks.

## Trying it on your machine

```bash
DATABASE_URL=postgres://localhost/steps npm run dev   # any local Postgres
npm run simulate                                      # 12 made-up collars, 9 days
```

## What is stored

| Table | What |
|---|---|
| `camps`, `elephants` | One row per camp and per collar. Names are placeholders: rename them here |
| `telemetry_points` | Every fix as received. The source of truth |
| `hourly_distance` | Metres per clock hour, worked out from the points (docs/spec.md §4.1). Rebuilt for the affected days on every batch |
