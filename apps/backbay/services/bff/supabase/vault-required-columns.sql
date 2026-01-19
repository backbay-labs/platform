-- =============================================================================
-- Vault Required Columns Backfill
-- =============================================================================
-- Adds required columns with backfill so Prisma db:push can succeed.
-- Run this after extensions.sql and before vault-ltree.sql.
-- =============================================================================

DO $$
DECLARE
  existing_name text;
BEGIN
  SELECT typname
  INTO existing_name
  FROM pg_type
  WHERE lower(typname) = 'vaultproposaltype'
    AND typtype = 'e'
  LIMIT 1;

  IF existing_name IS NULL THEN
    CREATE TYPE "VaultProposalType" AS ENUM (
      'seal_entry',
      'unseal_entry',
      'grant_role',
      'revoke_role'
    );
  ELSIF existing_name <> 'VaultProposalType' THEN
    EXECUTE format('ALTER TYPE %I RENAME TO %I', existing_name, 'VaultProposalType');
  END IF;
END $$;

ALTER TABLE vault_realms
  ADD COLUMN IF NOT EXISTS "storageBucket" text;

UPDATE vault_realms
SET "storageBucket" = 'vault-' || lower(regexp_replace(id, '[^a-z0-9-]', '-', 'g'))
WHERE "storageBucket" IS NULL;

ALTER TABLE vault_realms
  ALTER COLUMN "storageBucket" SET NOT NULL;

ALTER TABLE vault_entries
  ADD COLUMN IF NOT EXISTS path text;

DO $$
DECLARE
  parent_col text;
  sql text;
BEGIN
  SELECT column_name
  INTO parent_col
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'vault_entries'
    AND column_name IN ('parentId', 'parent_id')
  LIMIT 1;

  IF parent_col IS NULL THEN
    UPDATE vault_entries
    SET path = '/' || name
    WHERE path IS NULL;
    RETURN;
  END IF;

  sql := format($fmt$
    WITH RECURSIVE tree AS (
      SELECT
        id,
        %1$I AS parent_id,
        name,
        ('/' || name) AS path
      FROM vault_entries
      WHERE %1$I IS NULL
      UNION ALL
      SELECT
        e.id,
        e.%1$I AS parent_id,
        e.name,
        (t.path || '/' || e.name) AS path
      FROM vault_entries e
      JOIN tree t ON t.id = e.%1$I
    )
    UPDATE vault_entries e
    SET path = t.path
    FROM tree t
    WHERE e.id = t.id
      AND e.path IS NULL;
  $fmt$, parent_col);

  EXECUTE sql;

  UPDATE vault_entries
  SET path = '/' || name
  WHERE path IS NULL;
END;
$$;

ALTER TABLE vault_entries
  ALTER COLUMN path SET NOT NULL;

ALTER TABLE vault_council_proposals
  ADD COLUMN IF NOT EXISTS "proposalType" "VaultProposalType";

DO $$
DECLARE
  target_entry_col text;
  target_user_col text;
  target_role_col text;
  sql text;
BEGIN
  SELECT column_name
  INTO target_entry_col
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'vault_council_proposals'
    AND column_name IN ('targetEntryId', 'target_entry_id')
  LIMIT 1;

  SELECT column_name
  INTO target_user_col
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'vault_council_proposals'
    AND column_name IN ('targetUserId', 'target_user_id')
  LIMIT 1;

  SELECT column_name
  INTO target_role_col
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'vault_council_proposals'
    AND column_name IN ('targetRole', 'target_role')
  LIMIT 1;

  IF target_entry_col IS NULL AND target_user_col IS NULL THEN
    UPDATE vault_council_proposals
    SET "proposalType" = 'seal_entry'
    WHERE "proposalType" IS NULL;
    RETURN;
  END IF;

  sql := format($fmt$
    UPDATE vault_council_proposals
    SET "proposalType" = CASE
      WHEN %1$s IS NOT NULL THEN 'seal_entry'
      WHEN %2$s IS NOT NULL AND %3$s IS NOT NULL THEN 'grant_role'
      WHEN %2$s IS NOT NULL THEN 'revoke_role'
      ELSE 'seal_entry'
    END
    WHERE "proposalType" IS NULL;
  $fmt$,
    COALESCE(format('%I', target_entry_col), 'NULL'),
    COALESCE(format('%I', target_user_col), 'NULL'),
    COALESCE(format('%I', target_role_col), 'NULL')
  );

  EXECUTE sql;
END;
$$;

ALTER TABLE vault_council_proposals
  ALTER COLUMN "proposalType" SET NOT NULL;
