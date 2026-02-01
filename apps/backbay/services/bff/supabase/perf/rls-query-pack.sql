-- =============================================================================
-- RLS Query Pack (Vault + Marketplace)
-- =============================================================================
-- Use this to validate RLS performance with pg_stat_statements + EXPLAIN.
-- Replace placeholders below or set psql variables before running.
--
-- psql example:
--   \set realm_id 'realm-uuid'
--   \set entry_id 'entry-uuid'
--   \set user_id 'user-uuid'
--   \set wallet '0xabc123...'
--
-- SQL Editor example (replace literals directly):
--   SELECT set_config('request.jwt.claims', '{"sub":"user-uuid","wallet":"0xabc"}', true);
--   SELECT set_config('role', 'authenticated', true);
-- =============================================================================

-- Simulate authenticated session
SELECT set_config(
  'request.jwt.claims',
  json_build_object('sub', :'user_id', 'wallet', :'wallet')::text,
  true
);
SELECT set_config('role', 'authenticated', true);

-- Realm manifest list (root folders)
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, name, kind, size, "updatedLabel", access, sealed, "parentId", path
FROM vault_entries
WHERE "realmId" = :'realm_id'
  AND "parentId" IS NULL
ORDER BY name ASC
LIMIT 100;

-- Breadcrumb lookup (single entry)
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, "parentId", name, path
FROM vault_entries
WHERE "realmId" = :'realm_id'
  AND id = :'entry_id'
LIMIT 1;

-- Subtree query via ltree (if path_ltree is populated)
-- Requires :entry_id to be set (a folder entry id).
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, name, kind, path
FROM vault_entries
WHERE "realmId" = :'realm_id'
  AND path_ltree <@ text2ltree(replace(:'entry_id', '-', ''))
ORDER BY name ASC
LIMIT 200;

-- Council proposals
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title, "proposalType", status, "closesAt"
FROM vault_council_proposals
WHERE "realmId" = :'realm_id'
ORDER BY "createdAt" DESC
LIMIT 50;

-- Realm members
EXPLAIN (ANALYZE, BUFFERS)
SELECT "realmId", "userId", role
FROM vault_realm_members
WHERE "realmId" = :'realm_id'
ORDER BY "joinedAt" DESC
LIMIT 50;

-- Realm invites
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, invitee, role, status
FROM vault_realm_invites
WHERE "realmId" = :'realm_id'
ORDER BY "createdAt" DESC
LIMIT 50;

-- Audit log
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, action, "createdAt"
FROM vault_audit_log
WHERE "realmId" = :'realm_id'
ORDER BY "createdAt" DESC
LIMIT 50;

-- Public marketplace listings (anon)
SELECT set_config('role', 'anon', true);
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, title, status, "createdAt"
FROM listings
WHERE status = 'active'
ORDER BY "createdAt" DESC
LIMIT 50;
