-- PostgREST needs SELECT on columns used in UPDATE filters.
GRANT SELECT (session_id, event_name, ip_captured_at)
ON TABLE public.site_analytics_events
TO service_role;
