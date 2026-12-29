// Database schema. Every statement can run again safely, and they run once per
// server start (see ./index.ts), so there is no separate migration step yet.
// Add new statements at the end; never edit one that has already shipped.

import type { Queryable } from ".";

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS camps (
    id text PRIMARY KEY,
    name text NOT NULL
  )`,
  // Placeholder name, as in the wireframe. Rename the row, not this file.
  `INSERT INTO camps (id, name) VALUES ('camp-1', 'Camp name') ON CONFLICT DO NOTHING`,

  // One collar per elephant. Rows are added the first time a collar reports.
  `CREATE TABLE IF NOT EXISTS elephants (
    id text PRIMARY KEY,
    device_id bigint NOT NULL UNIQUE,
    name text NOT NULL,
    tag text NOT NULL,
    camp_id text NOT NULL DEFAULT 'camp-1' REFERENCES camps (id),
    created_at timestamptz NOT NULL DEFAULT now()
  )`,

  // Raw GPS fixes, exactly as received. The source for everything derived.
  // The primary key is what makes a re-sent batch harmless.
  `CREATE TABLE IF NOT EXISTS telemetry_points (
    device_id bigint NOT NULL,
    time timestamptz NOT NULL,
    lat double precision NOT NULL,
    lon double precision NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (device_id, time)
  )`,

  // Derived from telemetry_points on every batch; safe to delete and rebuild.
  `CREATE TABLE IF NOT EXISTS hourly_distance (
    device_id bigint NOT NULL,
    hour_start timestamptz NOT NULL,
    metres double precision NOT NULL,
    covered_minutes double precision NOT NULL,
    PRIMARY KEY (device_id, hour_start)
  )`,

  // Supabase publishes tables through a web API unless row security is on. With
  // it on and no policies, only this app's own connection can read them. Where
  // the elephants are must not be public.
  ...["camps", "elephants", "telemetry_points", "hourly_distance"].map(
    (table) => `ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`,
  ),
];

/** Any constant works; it only has to be the same for every server instance. */
const SCHEMA_LOCK = 20261229;

/** Create what is missing. Run inside a transaction. */
export async function applySchema(tx: Queryable): Promise<void> {
  // Two servers starting together must not both run CREATE TABLE.
  await tx.query("SELECT pg_advisory_xact_lock($1)", [SCHEMA_LOCK]);
  for (const sql of STATEMENTS) await tx.query(sql);
}
