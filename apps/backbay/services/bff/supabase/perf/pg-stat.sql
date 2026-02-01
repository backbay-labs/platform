-- =============================================================================
-- pg_stat_statements Report
-- =============================================================================
-- Run after pg_stat_statements is enabled.
-- Optional: SELECT pg_stat_statements_reset(); (after you capture a baseline)
-- =============================================================================

SELECT
  queryid,
  calls,
  total_exec_time,
  mean_exec_time,
  rows,
  shared_blks_hit,
  shared_blks_read,
  temp_blks_read,
  temp_blks_written,
  blk_read_time,
  blk_write_time,
  query
FROM pg_stat_statements
WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
ORDER BY total_exec_time DESC
LIMIT 25;
