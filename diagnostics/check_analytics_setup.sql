-- Run in Supabase SQL Editor. This reports schema and RLS configuration only;
-- it does not return visitor IP addresses or other analytics records.

SELECT
  c.column_name,
  c.data_type,
  c.udt_name,
  CASE WHEN c.column_name IN ('ip_address', 'country', 'country_code', 'ip_captured_at')
       THEN 'required_for_ip_capture' ELSE 'other' END AS purpose
FROM information_schema.columns AS c
WHERE c.table_schema = 'public'
  AND c.table_name = 'site_analytics_events'
ORDER BY c.ordinal_position;

SELECT
  t.relrowsecurity AS rls_enabled,
  t.relforcerowsecurity AS rls_forced
FROM pg_class AS t
JOIN pg_namespace AS n ON n.oid = t.relnamespace
WHERE n.nspname = 'public'
  AND t.relname = 'site_analytics_events';

SELECT
  policyname,
  permissive,
  roles,
  cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'site_analytics_events'
ORDER BY policyname;
