-- Restrict the exposed admin check to authenticated sessions only.
REVOKE ALL ON FUNCTION public.is_site_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_site_admin() TO authenticated;

-- Split public reads from the authenticated admin check so anonymous program
-- requests do not need EXECUTE permission on the SECURITY DEFINER helper.
DROP POLICY IF EXISTS "Published programs are readable publicly" ON public.programs;
CREATE POLICY "Published programs are readable publicly"
  ON public.programs FOR SELECT TO anon, authenticated
  USING (is_published = true);
DROP POLICY IF EXISTS "Site admins can read all programs" ON public.programs;
CREATE POLICY "Site admins can read all programs"
  ON public.programs FOR SELECT TO authenticated
  USING ((SELECT public.is_site_admin()));

-- Remove broad/default table grants and restore only the privileges required
-- by the public website and authenticated admin UI.
REVOKE ALL ON TABLE public.programs, public.hero_media,
  public.site_analytics_events, public.umrah_leads, public.site_admins
  FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.programs, public.hero_media TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.programs, public.hero_media TO authenticated;
GRANT SELECT ON TABLE public.site_analytics_events, public.umrah_leads TO authenticated;

-- Never allow API roles to perform table-level operations that bypass RLS.
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.programs, public.hero_media,
  public.site_analytics_events, public.umrah_leads, public.site_admins
  FROM PUBLIC, anon, authenticated;

-- This event-trigger helper is invoked by PostgreSQL, not by browser clients.
-- Revoke last so it remains available while the DDL above runs.
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
