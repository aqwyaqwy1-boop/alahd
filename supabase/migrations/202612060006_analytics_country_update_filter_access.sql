-- PostgREST needs SELECT on columns used in UPDATE filters.
-- Limit read access to the three metadata keys used to target one session-start row.
GRANT SELECT (session_id, event_name, ip_captured_at)
ON TABLE public.site_analytics_events
TO service_role;
