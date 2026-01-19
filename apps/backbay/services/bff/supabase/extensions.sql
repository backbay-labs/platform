-- =============================================================================
-- Supabase Extensions for Backbay BFF
-- =============================================================================
-- Run this in the Supabase SQL Editor for your Backbay project.
--
-- Notes:
-- - pg_stat_statements and pg_cron may require enabling extensions in Supabase.
-- - The vector extension powers pgvector (semantic search).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS ltree;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS vector;
