CREATE TABLE public.umrah_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  source text NOT NULL DEFAULT 'umrah_inquiry_page',
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT umrah_leads_name_length CHECK (char_length(name) BETWEEN 2 AND 70),
  CONSTRAINT umrah_leads_phone_e164 CHECK (phone ~ '^\\+[1-9][0-9]{9,14}$'),
  CONSTRAINT umrah_leads_source_length CHECK (char_length(source) BETWEEN 1 AND 80),
  CONSTRAINT umrah_leads_utm_source_length CHECK (utm_source IS NULL OR char_length(utm_source) <= 160),
  CONSTRAINT umrah_leads_utm_medium_length CHECK (utm_medium IS NULL OR char_length(utm_medium) <= 160),
  CONSTRAINT umrah_leads_utm_campaign_length CHECK (utm_campaign IS NULL OR char_length(utm_campaign) <= 160),
  CONSTRAINT umrah_leads_utm_content_length CHECK (utm_content IS NULL OR char_length(utm_content) <= 160)
);
COMMENT ON TABLE public.umrah_leads IS 'Contact requests from the Umrah inquiry page. Personal data; no public read or write access.';
COMMENT ON COLUMN public.umrah_leads.phone IS 'Normalized international phone format (E.164).';
ALTER TABLE public.umrah_leads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.umrah_leads FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.umrah_leads TO service_role;
GRANT SELECT ON TABLE public.umrah_leads TO authenticated;
CREATE POLICY "Site admins can read umrah leads" ON public.umrah_leads FOR SELECT TO authenticated USING ((SELECT public.is_site_admin()));