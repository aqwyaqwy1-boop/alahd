-- Server-side IP metadata used by track-analytics.
-- IP is captured only on session_start and is treated as personal data.
ALTER TABLE public.site_analytics_events
  ADD COLUMN IF NOT EXISTS ip_address inet,
  ADD COLUMN IF NOT EXISTS country text,
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS ip_captured_at timestamptz;

COMMENT ON COLUMN public.site_analytics_events.ip_address IS
  'Client IP captured server-side by the site analytics Edge Function; stored only on session_start and treated as personal data.';
COMMENT ON COLUMN public.site_analytics_events.country IS
  'Country name resolved from the captured IP; null when unavailable.';
COMMENT ON COLUMN public.site_analytics_events.country_code IS
  'ISO 3166-1 alpha-2 country code resolved from the captured IP; null when unavailable.';
COMMENT ON COLUMN public.site_analytics_events.ip_captured_at IS
  'UTC timestamp recorded by the Edge Function when a valid public IP was captured; null when unavailable.';

DROP POLICY IF EXISTS "Public can record analytics events" ON public.site_analytics_events;
REVOKE INSERT ON TABLE public.site_analytics_events FROM anon, authenticated;

CREATE INDEX IF NOT EXISTS idx_sae_session_id ON public.site_analytics_events (session_id);
CREATE INDEX IF NOT EXISTS idx_sae_occurred_at ON public.site_analytics_events (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_sae_country ON public.site_analytics_events (country) WHERE country IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sae_ip_address ON public.site_analytics_events (ip_address) WHERE ip_address IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sae_event_name_occurred ON public.site_analytics_events (event_name, occurred_at DESC);
