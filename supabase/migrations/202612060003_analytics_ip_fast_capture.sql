-- Safe, repeatable schema alignment for the track-analytics Edge Function.
-- Run this in the Supabase SQL Editor before deploying the new function.
ALTER TABLE public.site_analytics_events
  ADD COLUMN IF NOT EXISTS ip_address inet,
  ADD COLUMN IF NOT EXISTS country text,
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS ip_captured_at timestamptz;

COMMENT ON COLUMN public.site_analytics_events.ip_address IS
  'Visitor public IP captured server-side from trusted gateway headers; personal data.';
COMMENT ON COLUMN public.site_analytics_events.country IS
  'Approximate country name based on gateway geolocation or asynchronous fallback.';
COMMENT ON COLUMN public.site_analytics_events.country_code IS
  'Approximate ISO 3166-1 alpha-2 country code from gateway geolocation or fallback.';
COMMENT ON COLUMN public.site_analytics_events.ip_captured_at IS
  'UTC time at which the Edge Function captured the public IP.';

CREATE INDEX IF NOT EXISTS idx_sae_ip_captured_at
  ON public.site_analytics_events (ip_captured_at DESC)
  WHERE ip_address IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sae_country_code
  ON public.site_analytics_events (country_code)
  WHERE country_code IS NOT NULL;

-- Ask PostgREST to reload its schema after the columns are confirmed.
NOTIFY pgrst, 'reload schema';
