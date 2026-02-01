-- =============================================================================
-- RLS + Realtime Publication
-- =============================================================================
-- Policy intent:
-- - Public read for listings + marketplace tables.
-- - Realm-member-only read for Vault + Council tables.
-- - Writes restricted to service_role (server-side).
-- =============================================================================

CREATE OR REPLACE FUNCTION backbay_actor_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(auth.jwt() ->> 'wallet', ''),
    NULLIF(auth.jwt() #>> '{app_metadata,wallet}', ''),
    NULLIF(auth.jwt() #>> '{user_metadata,wallet}', ''),
    auth.uid()::text
  );
$$;

CREATE OR REPLACE FUNCTION backbay_try_exec(sql text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  EXECUTE sql;
EXCEPTION
  WHEN undefined_table
    OR undefined_object
    OR undefined_column
    OR insufficient_privilege THEN
    RAISE NOTICE 'Skipping: %', SQLERRM;
END;
$$;

CREATE OR REPLACE FUNCTION backbay_is_realm_member(realm_id text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  result boolean;
BEGIN
  IF to_regclass('public.vault_realm_members') IS NULL THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vault_realm_members'
      AND column_name = 'realmId'
  ) THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vault_realm_members'
      AND column_name = 'userId'
  ) THEN
    RETURN false;
  END IF;

  BEGIN
    EXECUTE $sql$
      SELECT EXISTS (
        SELECT 1
        FROM vault_realm_members m
        WHERE m."realmId" = $1
          AND m."userId" = $2
      )
    $sql$
    INTO result
    USING realm_id, backbay_actor_id();
  EXCEPTION
    WHEN undefined_column THEN
      RETURN false;
  END;

  RETURN COALESCE(result, false);
END;
$$;

-- ---------------------------------------------------------------------------
-- Public read: listings + marketplace
-- ---------------------------------------------------------------------------

SELECT backbay_try_exec($$ALTER TABLE listings ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE listing_artifacts ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE market_offers ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE market_tasks ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE market_attestations ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE market_incidents ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE market_incident_verifications ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE market_decrypt_grants ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE providence_listings ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE providence_receipts ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE providence_nodes ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE providence_attestations ENABLE ROW LEVEL SECURITY$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "listings: public read" ON listings$$);
SELECT backbay_try_exec($$CREATE POLICY "listings: public read"
ON listings FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "listing_artifacts: public read" ON listing_artifacts$$);
SELECT backbay_try_exec($$CREATE POLICY "listing_artifacts: public read"
ON listing_artifacts FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_offers: public read" ON market_offers$$);
SELECT backbay_try_exec($$CREATE POLICY "market_offers: public read"
ON market_offers FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_tasks: public read" ON market_tasks$$);
SELECT backbay_try_exec($$CREATE POLICY "market_tasks: public read"
ON market_tasks FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_attestations: public read" ON market_attestations$$);
SELECT backbay_try_exec($$CREATE POLICY "market_attestations: public read"
ON market_attestations FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_incidents: public read" ON market_incidents$$);
SELECT backbay_try_exec($$CREATE POLICY "market_incidents: public read"
ON market_incidents FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_incident_verifications: public read" ON market_incident_verifications$$);
SELECT backbay_try_exec($$CREATE POLICY "market_incident_verifications: public read"
ON market_incident_verifications FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_decrypt_grants: public read" ON market_decrypt_grants$$);
SELECT backbay_try_exec($$CREATE POLICY "market_decrypt_grants: public read"
ON market_decrypt_grants FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "providence_listings: public read" ON providence_listings$$);
SELECT backbay_try_exec($$CREATE POLICY "providence_listings: public read"
ON providence_listings FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "providence_receipts: public read" ON providence_receipts$$);
SELECT backbay_try_exec($$CREATE POLICY "providence_receipts: public read"
ON providence_receipts FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "providence_nodes: public read" ON providence_nodes$$);
SELECT backbay_try_exec($$CREATE POLICY "providence_nodes: public read"
ON providence_nodes FOR SELECT TO public
USING (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "providence_attestations: public read" ON providence_attestations$$);
SELECT backbay_try_exec($$CREATE POLICY "providence_attestations: public read"
ON providence_attestations FOR SELECT TO public
USING (true)$$);

-- Service role full access
SELECT backbay_try_exec($$DROP POLICY IF EXISTS "listings: service role" ON listings$$);
SELECT backbay_try_exec($$CREATE POLICY "listings: service role"
ON listings FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "listing_artifacts: service role" ON listing_artifacts$$);
SELECT backbay_try_exec($$CREATE POLICY "listing_artifacts: service role"
ON listing_artifacts FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_offers: service role" ON market_offers$$);
SELECT backbay_try_exec($$CREATE POLICY "market_offers: service role"
ON market_offers FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_tasks: service role" ON market_tasks$$);
SELECT backbay_try_exec($$CREATE POLICY "market_tasks: service role"
ON market_tasks FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_attestations: service role" ON market_attestations$$);
SELECT backbay_try_exec($$CREATE POLICY "market_attestations: service role"
ON market_attestations FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_incidents: service role" ON market_incidents$$);
SELECT backbay_try_exec($$CREATE POLICY "market_incidents: service role"
ON market_incidents FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_incident_verifications: service role" ON market_incident_verifications$$);
SELECT backbay_try_exec($$CREATE POLICY "market_incident_verifications: service role"
ON market_incident_verifications FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "market_decrypt_grants: service role" ON market_decrypt_grants$$);
SELECT backbay_try_exec($$CREATE POLICY "market_decrypt_grants: service role"
ON market_decrypt_grants FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "providence_listings: service role" ON providence_listings$$);
SELECT backbay_try_exec($$CREATE POLICY "providence_listings: service role"
ON providence_listings FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "providence_receipts: service role" ON providence_receipts$$);
SELECT backbay_try_exec($$CREATE POLICY "providence_receipts: service role"
ON providence_receipts FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "providence_nodes: service role" ON providence_nodes$$);
SELECT backbay_try_exec($$CREATE POLICY "providence_nodes: service role"
ON providence_nodes FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "providence_attestations: service role" ON providence_attestations$$);
SELECT backbay_try_exec($$CREATE POLICY "providence_attestations: service role"
ON providence_attestations FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

-- ---------------------------------------------------------------------------
-- Vault + Council: member-only read
-- ---------------------------------------------------------------------------

SELECT backbay_try_exec($$ALTER TABLE vault_realms ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE vault_entries ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE vault_council_proposals ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE vault_council_votes ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE vault_realm_members ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE vault_realm_invites ENABLE ROW LEVEL SECURITY$$);
SELECT backbay_try_exec($$ALTER TABLE vault_audit_log ENABLE ROW LEVEL SECURITY$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_realms: members read" ON vault_realms$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_realms: members read"
ON vault_realms FOR SELECT TO authenticated
USING (backbay_is_realm_member(id))$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_entries: members read" ON vault_entries$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_entries: members read"
ON vault_entries FOR SELECT TO authenticated
USING (backbay_is_realm_member("realmId"))$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_council_proposals: members read" ON vault_council_proposals$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_council_proposals: members read"
ON vault_council_proposals FOR SELECT TO authenticated
USING (backbay_is_realm_member("realmId"))$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_council_votes: members read" ON vault_council_votes$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_council_votes: members read"
ON vault_council_votes FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM vault_council_proposals p
    WHERE p.id = vault_council_votes."proposalId"
      AND backbay_is_realm_member(p."realmId")
  )
)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_realm_members: members read" ON vault_realm_members$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_realm_members: members read"
ON vault_realm_members FOR SELECT TO authenticated
USING (backbay_is_realm_member("realmId"))$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_realm_invites: member or invitee read" ON vault_realm_invites$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_realm_invites: member or invitee read"
ON vault_realm_invites FOR SELECT TO authenticated
USING (
  backbay_is_realm_member("realmId") OR invitee = backbay_actor_id()
)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_audit_log: members read" ON vault_audit_log$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_audit_log: members read"
ON vault_audit_log FOR SELECT TO authenticated
USING (backbay_is_realm_member("realmId"))$$);

-- Service role full access for Vault + Council
SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_realms: service role" ON vault_realms$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_realms: service role"
ON vault_realms FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_entries: service role" ON vault_entries$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_entries: service role"
ON vault_entries FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_council_proposals: service role" ON vault_council_proposals$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_council_proposals: service role"
ON vault_council_proposals FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_council_votes: service role" ON vault_council_votes$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_council_votes: service role"
ON vault_council_votes FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_realm_members: service role" ON vault_realm_members$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_realm_members: service role"
ON vault_realm_members FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_realm_invites: service role" ON vault_realm_invites$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_realm_invites: service role"
ON vault_realm_invites FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

SELECT backbay_try_exec($$DROP POLICY IF EXISTS "vault_audit_log: service role" ON vault_audit_log$$);
SELECT backbay_try_exec($$CREATE POLICY "vault_audit_log: service role"
ON vault_audit_log FOR ALL TO service_role
USING (true) WITH CHECK (true)$$);

-- ---------------------------------------------------------------------------
-- Realtime publication
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION backbay_add_realtime_table(table_name text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF to_regclass(format('public.%I', table_name)) IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    JOIN pg_class c ON c.oid = pr.prrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE p.pubname = 'supabase_realtime'
      AND n.nspname = 'public'
      AND c.relname = table_name
  ) THEN
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.%I', 'public', table_name);
    EXCEPTION
      WHEN undefined_object THEN
        RAISE NOTICE 'Skipping realtime publication (missing supabase_realtime)';
      WHEN insufficient_privilege THEN
        RAISE NOTICE 'Skipping realtime publication (insufficient privilege)';
    END;
  END IF;
END;
$$;

SELECT backbay_add_realtime_table('listings');
SELECT backbay_add_realtime_table('listing_artifacts');
SELECT backbay_add_realtime_table('market_offers');
SELECT backbay_add_realtime_table('market_tasks');
SELECT backbay_add_realtime_table('market_attestations');
SELECT backbay_add_realtime_table('market_incidents');
SELECT backbay_add_realtime_table('market_incident_verifications');
SELECT backbay_add_realtime_table('market_decrypt_grants');
SELECT backbay_add_realtime_table('providence_listings');
SELECT backbay_add_realtime_table('providence_receipts');
SELECT backbay_add_realtime_table('providence_nodes');
SELECT backbay_add_realtime_table('providence_attestations');

SELECT backbay_add_realtime_table('vault_realms');
SELECT backbay_add_realtime_table('vault_entries');
SELECT backbay_add_realtime_table('vault_council_proposals');
SELECT backbay_add_realtime_table('vault_council_votes');
SELECT backbay_add_realtime_table('vault_realm_members');
SELECT backbay_add_realtime_table('vault_realm_invites');
SELECT backbay_add_realtime_table('vault_audit_log');
