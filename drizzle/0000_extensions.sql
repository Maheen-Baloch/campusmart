-- Trigram index support for fast ILIKE '%term%' search on product titles.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
-- Query statistics for monitoring evidence. Needs shared_preload_libraries=pg_stat_statements
-- to collect data (docker-compose.yml sets it); creating the extension is harmless without it.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_stat_statements not available: %', SQLERRM;
END
$$;
