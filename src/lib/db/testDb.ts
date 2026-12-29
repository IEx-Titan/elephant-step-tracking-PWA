// An empty in-process Postgres for tests, with the real schema.

import { PGlite } from "@electric-sql/pglite";
import type { Db, Queryable } from ".";
import { applySchema } from "./schema";

export async function createTestDb(): Promise<Db> {
  const pg = new PGlite();
  const wrap = (q: Pick<PGlite, "query">): Queryable => ({
    query: async <R>(sql: string, params?: unknown[]) => ({
      rows: (await q.query<R>(sql, params)).rows,
    }),
  });
  const db: Db = { ...wrap(pg), transaction: (run) => pg.transaction((tx) => run(wrap(tx as never))) as never };
  await db.transaction(applySchema);
  return db;
}

/** Starting Postgres takes about a second, so tests share one and empty it in between. */
export async function clearDb(db: Db): Promise<void> {
  await db.query("TRUNCATE elephants, telemetry_points, hourly_distance");
}
