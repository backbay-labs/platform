-- =============================================================================
-- Case-Insensitive Identity Columns (citext)
-- =============================================================================
-- Run this after extensions.sql.
-- Converts wallet/email identifiers to citext for case-insensitive comparisons.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS citext;

CREATE OR REPLACE FUNCTION backbay_try_citext(p_table text, p_column text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = p_table
      AND column_name = p_column
  ) THEN
    EXECUTE format(
      'ALTER TABLE %I ALTER COLUMN %I TYPE citext USING %I::citext',
      p_table,
      p_column,
      p_column
    );
  END IF;
END;
$$;

SELECT backbay_try_citext('users', 'email');
SELECT backbay_try_citext('market_offers', 'owner');
SELECT backbay_try_citext('market_tasks', 'requester');
SELECT backbay_try_citext('market_tasks', 'claimer');
SELECT backbay_try_citext('market_attestations', 'verifier');
SELECT backbay_try_citext('market_incidents', 'reporter');
SELECT backbay_try_citext('market_incident_verifications', 'verifier');
SELECT backbay_try_citext('market_decrypt_grants', 'recipient');
SELECT backbay_try_citext('workspaces', 'ownerId');
SELECT backbay_try_citext('workspaces', 'owner_id');
SELECT backbay_try_citext('collaborators', 'userId');
SELECT backbay_try_citext('collaborators', 'user_id');
SELECT backbay_try_citext('listings', 'sellerId');
SELECT backbay_try_citext('listings', 'seller_id');
SELECT backbay_try_citext('providence_listings', 'sellerId');
SELECT backbay_try_citext('providence_listings', 'seller_id');
SELECT backbay_try_citext('providence_nodes', 'ownerId');
SELECT backbay_try_citext('providence_nodes', 'owner_id');
SELECT backbay_try_citext('vault_realms', 'steward');
SELECT backbay_try_citext('vault_council_proposals', 'targetUserId');
SELECT backbay_try_citext('vault_council_proposals', 'target_user_id');
SELECT backbay_try_citext('vault_council_votes', 'voterId');
SELECT backbay_try_citext('vault_council_votes', 'voter_id');
SELECT backbay_try_citext('vault_realm_members', 'userId');
SELECT backbay_try_citext('vault_realm_members', 'user_id');
SELECT backbay_try_citext('vault_realm_invites', 'invitee');
SELECT backbay_try_citext('vault_realm_invites', 'inviterId');
SELECT backbay_try_citext('vault_realm_invites', 'inviter_id');
SELECT backbay_try_citext('vault_audit_log', 'actorId');
SELECT backbay_try_citext('vault_audit_log', 'actor_id');
