// Postgres connection. The only module that imports the driver, so the rest of
// the code (and the tests, which use PGlite) only sees `Db`.

import { Pool } from "pg";
import { applySchema } from "./schema";
import { withTls } from "./url";

export interface Queryable {
  query<R>(sql: string, params?: unknown[]): Promise<{ rows: R[] }>;
}

export interface Db extends Queryable {
  transaction<T>(run: (tx: Queryable) => Promise<T>): Promise<T>;
}

function connect(connectionString: string): Db {
  const pool = new Pool({
    connectionString: withTls(connectionString),
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  // Without a listener, a dropped idle connection would crash the server.
  pool.on("error", (e) => console.error("Postgres idle connection error:", e.message));
  return {
    query: async <R>(sql: string, params?: unknown[]) => ({
      rows: (await pool.query(sql, params)).rows as R[],
    }),
    async transaction(run) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await run({
          query: async <R>(sql: string, params?: unknown[]) => ({
            rows: (await client.query(sql, params)).rows as R[],
          }),
        });
        await client.query("COMMIT");
        client.release();
        return result;
      } catch (e) {
        // A connection that cannot roll back is broken: drop it from the pool.
        const broken = await client.query("ROLLBACK").then(
          () => false,
          () => true,
        );
        client.release(broken);
        throw e;
      }
    },
  };
}

/** True when a database is configured. Without one the app shows sample data. */
export const hasDatabase = (): boolean => !!process.env.DATABASE_URL;

// On globalThis so the dev server's module reloads don't leak a pool each time.
const shared = globalThis as typeof globalThis & { __stepDb?: Promise<Db> };

/** The database with its schema in place, or null when none is configured. */
export async function getDb(): Promise<Db | null> {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  shared.__stepDb ??= (async () => {
    const db = connect(url);
    await db.transaction(applySchema);
    return db;
  })();
  try {
    return await shared.__stepDb;
  } catch (e) {
    shared.__stepDb = undefined; // try again on the next request
    throw e;
  }
}
