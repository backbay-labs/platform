-- =============================================================================
-- Optional Index Tweaks (RLS + Hot Paths)
-- =============================================================================
-- Run this after the core schema is applied.
-- =============================================================================

DO $$
DECLARE
  realm_col text;
BEGIN
  IF to_regclass('public.vault_entries') IS NOT NULL THEN
    SELECT column_name
    INTO realm_col
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vault_entries'
      AND column_name IN ('realmId', 'realm_id')
    ORDER BY CASE WHEN column_name = 'realmId' THEN 0 ELSE 1 END
    LIMIT 1;

    IF realm_col IS NOT NULL AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'vault_entries'
        AND column_name = 'path'
    ) THEN
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS vault_entries_realm_path_idx ON vault_entries (%I, path)',
        realm_col
      );
    END IF;
  END IF;

  IF to_regclass('public.vault_realm_invites') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'vault_realm_invites'
        AND column_name = 'invitee'
    ) THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS vault_realm_invites_invitee_idx ON vault_realm_invites (invitee)';
    END IF;
  END IF;

  IF to_regclass('public.vault_council_proposals') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'vault_council_proposals'
        AND column_name = 'realmId'
    ) THEN
      EXECUTE 'CREATE INDEX IF NOT EXISTS vault_council_proposals_realm_status_idx ON vault_council_proposals ("realmId", status, "closesAt" DESC)';
    END IF;
  END IF;
END $$;
