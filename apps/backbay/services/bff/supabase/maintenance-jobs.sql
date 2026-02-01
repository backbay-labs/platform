-- =============================================================================
-- Maintenance Jobs (pg_cron)
-- =============================================================================
-- Adjust schedules/retention to match your compliance requirements.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Expire pending invites after 30 days (mark as revoked).
SELECT cron.schedule(
  'backbay_expire_invites',
  '30 2 * * *',
  $$
  UPDATE vault_realm_invites
  SET status = 'revoked'
  WHERE status = 'pending'
    AND "createdAt" < now() - interval '30 days';
  $$
);

-- Prune live events older than 60 days.
SELECT cron.schedule(
  'backbay_prune_live_events',
  '0 3 * * *',
  $$
  DELETE FROM live_events
  WHERE "timestamp" < now() - interval '60 days';
  $$
);

-- Prune ops job logs older than 30 days.
SELECT cron.schedule(
  'backbay_prune_ops_logs',
  '30 3 * * *',
  $$
  DELETE FROM ops_job_logs
  WHERE "timestamp" < now() - interval '30 days';
  $$
);

-- Prune vault audit logs older than 180 days.
SELECT cron.schedule(
  'backbay_prune_vault_audit',
  '0 4 * * *',
  $$
  DELETE FROM vault_audit_log
  WHERE "createdAt" < now() - interval '180 days';
  $$
);
