# Analytics implementation notes

- Supabase project: `fbwszuedxnvqshexsaee`, name `tasheel-umrah-cms`, status `ACTIVE_HEALTHY`.
- Existing public tables: `site_admins`, `programs`, `hero_media`; existing Auth admin flow uses `public.is_site_admin()`.
- Applied migration: `create_site_analytics`; table `public.site_analytics_events` stores privacy-conscious events without IP/direct identifiers. RLS allows anon/authenticated INSERT and admin-only SELECT.
- Supabase RLS guidance source: https://supabase.com/docs/guides/database/postgres/row-level-security
- User-requested tracked events: session_start, section_view, scroll_depth, time_on_page, package_view, package_details_click, whatsapp_click, faq_open, cta_click, page_exit.
- User-requested dimensions: device/OS/browser/screen/language/source/referrer, section, package, price, scroll, duration.
- Repository: https://github.com/aqwyaqwy1-boop/alahd
- Public site: https://aqwyaqwy1-boop.github.io/alahd/
