-- =============================================================================
-- Search + Performance Indexes
-- =============================================================================
-- Run this after extensions.sql.
-- Adds pg_trgm indexes for fuzzy search and a few hot-path B-tree indexes.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$
DECLARE
  parent_col text;
  realm_col text;
  version_group_col text;
  invite_realm_col text;
  audit_realm_col text;
  audit_created_col text;
BEGIN
  -- Vault entries
  IF to_regclass('public.vault_entries') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'vault_entries'
        AND column_name = 'name'
    ) THEN
      CREATE INDEX IF NOT EXISTS vault_entries_name_trgm_idx
        ON vault_entries USING GIN (name gin_trgm_ops);
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'vault_entries'
        AND column_name = 'path'
    ) THEN
      CREATE INDEX IF NOT EXISTS vault_entries_path_trgm_idx
        ON vault_entries USING GIN (path gin_trgm_ops);
    END IF;

    SELECT column_name
    INTO realm_col
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vault_entries'
      AND column_name IN ('realmId', 'realm_id')
    ORDER BY CASE WHEN column_name = 'realmId' THEN 0 ELSE 1 END
    LIMIT 1;

    SELECT column_name
    INTO parent_col
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vault_entries'
      AND column_name IN ('parentId', 'parent_id')
    ORDER BY CASE WHEN column_name = 'parentId' THEN 0 ELSE 1 END
    LIMIT 1;

    IF realm_col IS NOT NULL AND parent_col IS NOT NULL THEN
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS vault_entries_realm_parent_idx ON vault_entries (%I, %I)',
        realm_col,
        parent_col
      );
    END IF;

    SELECT column_name
    INTO version_group_col
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vault_entries'
      AND column_name IN ('versionGroupId', 'version_group_id')
    ORDER BY CASE WHEN column_name = 'versionGroupId' THEN 0 ELSE 1 END
    LIMIT 1;

    IF version_group_col IS NOT NULL THEN
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS vault_entries_version_group_idx ON vault_entries (%I)',
        version_group_col
      );
    END IF;
  END IF;

  -- Vault realm invites
  IF to_regclass('public.vault_realm_invites') IS NOT NULL THEN
    SELECT column_name
    INTO invite_realm_col
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vault_realm_invites'
      AND column_name IN ('realmId', 'realm_id')
    ORDER BY CASE WHEN column_name = 'realmId' THEN 0 ELSE 1 END
    LIMIT 1;

    IF invite_realm_col IS NOT NULL AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'vault_realm_invites'
        AND column_name = 'status'
    ) THEN
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS vault_realm_invites_realm_status_idx ON vault_realm_invites (%I, status)',
        invite_realm_col
      );
    END IF;
  END IF;

  -- Vault audit log
  IF to_regclass('public.vault_audit_log') IS NOT NULL THEN
    SELECT column_name
    INTO audit_realm_col
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vault_audit_log'
      AND column_name IN ('realmId', 'realm_id')
    ORDER BY CASE WHEN column_name = 'realmId' THEN 0 ELSE 1 END
    LIMIT 1;

    SELECT column_name
    INTO audit_created_col
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vault_audit_log'
      AND column_name IN ('createdAt', 'created_at')
    ORDER BY CASE WHEN column_name = 'createdAt' THEN 0 ELSE 1 END
    LIMIT 1;

    IF audit_realm_col IS NOT NULL AND audit_created_col IS NOT NULL THEN
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS vault_audit_log_realm_created_idx ON vault_audit_log (%I, %I DESC)',
        audit_realm_col,
        audit_created_col
      );
    END IF;
  END IF;

  -- Listings
  IF to_regclass('public.listings') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'listings'
        AND column_name = 'title'
    ) THEN
      CREATE INDEX IF NOT EXISTS listings_title_trgm_idx
        ON listings USING GIN (title gin_trgm_ops);
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'listings'
        AND column_name = 'description'
    ) THEN
      CREATE INDEX IF NOT EXISTS listings_description_trgm_idx
        ON listings USING GIN (description gin_trgm_ops);
    END IF;
  END IF;

  -- Projects
  IF to_regclass('public.projects') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'projects'
        AND column_name = 'name'
    ) THEN
      CREATE INDEX IF NOT EXISTS projects_name_trgm_idx
        ON projects USING GIN (name gin_trgm_ops);
    END IF;
  END IF;

  -- Artifacts
  IF to_regclass('public.artifacts') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'artifacts'
        AND column_name = 'name'
    ) THEN
      CREATE INDEX IF NOT EXISTS artifacts_name_trgm_idx
        ON artifacts USING GIN (name gin_trgm_ops);
    END IF;
  END IF;
END $$;
