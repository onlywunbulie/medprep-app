import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

/**
 * The connection is created on first query, not on import.
 *
 * This matters for `next build`: route modules import `db` transitively via
 * the auth instance, and eagerly constructing a Pool would make the build fail
 * on any machine without DATABASE_URL set, even though nothing queries at
 * build time.
 *
 * The pool is also stashed on globalThis, because Next reloads modules on
 * every edit in dev and would otherwise leak a pool per hot reload.
 */
const globalForDb = globalThis as unknown as {
  pool?: Pool;
  db?: NodePgDatabase<typeof schema>;
};

function getPool(): Pool {
  if (globalForDb.pool) return globalForDb.pool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.",
    );
  }

  const pool = new Pool({
    connectionString,
    // Neon closes idle connections itself; keep the local pool small so a
    // serverless invocation never holds more than it needs.
    max: 5,
    idleTimeoutMillis: 30_000,
  });

  globalForDb.pool = pool;
  return pool;
}

function getDb(): NodePgDatabase<typeof schema> {
  if (!globalForDb.db) {
    globalForDb.db = drizzle(getPool(), { schema });
  }
  return globalForDb.db;
}

export const db = new Proxy({} as NodePgDatabase<typeof schema>, {
  get(_target, prop) {
    const instance = getDb();
    const value = Reflect.get(instance, prop);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

/** Scripts must call this or the process will not exit. */
export async function closePool() {
  if (globalForDb.pool) {
    await globalForDb.pool.end();
    globalForDb.pool = undefined;
    globalForDb.db = undefined;
  }
}

export { schema };
export type Db = NodePgDatabase<typeof schema>;
