import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { instrumentPg } from "./instrument";

/**
 * Connection pooling
 * ------------------
 * - One Pool per server instance, cached on globalThis so dev hot-reload does not leak pools.
 * - `max` is deliberately small (DB_POOL_MAX). On serverless every concurrent function
 *   instance owns its own pool, so total connections = instances x max. Postgres only
 *   allows ~100 connections, hence DATABASE_URL should point at an EXTERNAL pooler
 *   (Neon "-pooler" host / Supabase pgbouncer on 6543) that multiplexes many app
 *   connections onto a few real ones. Migrations use DIRECT_URL instead (see drizzle.config.ts).
 * - Scripts import this file directly; application code imports "@/db" (server-only guard).
 */
instrumentPg();

const globalForDb = globalThis as unknown as { __cmPool?: Pool };

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const pool = new Pool({
    connectionString,
    max: Number(process.env.DB_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on("error", (err) => console.error("pg pool error", err.message));
  return pool;
}

export const pool = globalForDb.__cmPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.__cmPool = pool;

export const db = drizzle(pool, { schema });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
