import "./_env";
import { pool } from "../src/db/client";

/** Top queries by total time from pg_stat_statements (M4.4 monitoring evidence). */
async function main() {
  try {
    const r = await pool.query(`
      SELECT calls, round(total_exec_time::numeric, 1) AS total_ms, round(mean_exec_time::numeric, 2) AS mean_ms,
             rows, left(regexp_replace(query, '\\s+', ' ', 'g'), 110) AS query
      FROM pg_stat_statements
      WHERE query NOT ILIKE '%pg_stat_statements%' AND query NOT ILIKE 'EXPLAIN%' AND query NOT ILIKE 'ANALYZE%' AND query NOT ILIKE 'SET %' AND dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
      ORDER BY total_exec_time DESC LIMIT 10`);
    console.table(r.rows);
  } catch (e) {
    console.error("pg_stat_statements is not available:", (e as Error).message);
    console.error("Use `docker compose up -d db` (it preloads the extension) and re-run after some traffic.");
  }
  await pool.end();
}
main();
