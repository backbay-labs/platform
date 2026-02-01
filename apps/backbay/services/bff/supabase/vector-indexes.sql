-- =============================================================================
-- Vector Search Indexes
-- =============================================================================
-- Run this after the Prisma schema is applied (search_embeddings table exists).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS vector;

DO $$
BEGIN
  IF to_regclass('public.search_embeddings') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS search_embeddings_embedding_hnsw_idx
      ON search_embeddings
      USING hnsw (embedding vector_cosine_ops);
  END IF;
END $$;
