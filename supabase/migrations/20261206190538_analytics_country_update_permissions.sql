-- Allow the analytics Edge Function to enrich only geographic metadata.
GRANT UPDATE (country, country_code)
ON TABLE public.site_analytics_events
TO service_role;
