-- =============================================================================
-- RLS Lockdown (Service Role Only)
-- =============================================================================
-- Enables RLS on every public table and grants full access to service_role.
-- Run this before rls-realtime.sql so public/member policies are re-applied.
-- =============================================================================

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    EXECUTE format('DROP POLICY IF EXISTS "%s: service role" ON public.%I', r.tablename, r.tablename);
    EXECUTE format(
      'CREATE POLICY "%s: service role" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
      r.tablename,
      r.tablename
    );
  END LOOP;
END $$;
