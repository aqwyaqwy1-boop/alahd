ALTER TABLE public.site_analytics_events
  ADD COLUMN IF NOT EXISTS ip_address inet,
  ADD COLUMN IF NOT EXISTS country text;

COMMENT ON COLUMN public.site_analytics_events.ip_address IS 'Client IP captured from the Supabase gateway on session_start; visible only to authenticated site admins.';
COMMENT ON COLUMN public.site_analytics_events.country IS 'Approximate country resolved from the session IP; null when unavailable.';
COMMENT ON TABLE public.site_analytics_events IS 'First-party analytics events. IP and approximate country are server-captured on session_start; no visitor email, name, phone, or contact message content is collected.';

DROP POLICY IF EXISTS "Public can record analytics events" ON public.site_analytics_events;
REVOKE INSERT ON TABLE public.site_analytics_events FROM anon, authenticated;
