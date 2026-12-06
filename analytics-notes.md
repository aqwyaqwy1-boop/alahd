# Analytics implementation notes

- Supabase project: `fbwszuedxnvqshexsaee`, name `tasheel-umrah-cms`, status `ACTIVE_HEALTHY`.
- Existing public tables: `site_admins`, `programs`, `hero_media`; existing Auth admin flow uses `public.is_site_admin()`.
- Table `public.site_analytics_events` stores first-party events. RLS permits SELECT only to site admins. Public direct INSERT is revoked; events are accepted by the `track-analytics` Edge Function only.
- The Edge Function accepts a fixed set of event fields and event-param keys, verifies the exact site Origin and publishable API key, caps batches at 10 events, and writes with the server-side service-role key. The service-role key is never sent to GitHub Pages.
- On `session_start` only, the function takes the right-most validated address from the Supabase gateway `x-forwarded-for` chain, stores it in `ip_address`, and resolves the approximate country with `https://ipwho.is/`. This sends the IP to that geolocation provider. Both values are server-generated; client-supplied IP/country fields are discarded. IP/country are null if the forwarded address is absent/invalid or country lookup fails.
- New sessions after deployment only will have IP/country; prior events are not backfilled.
- Do not collect visitor emails, names, phone numbers, or contact-message content. URL queries are excluded from referrers and page paths except a validated non-personal program `id`; the server strips email-like and long numeric values from accepted text fields.
- Supabase RLS guidance source: https://supabase.com/docs/guides/database/postgres/row-level-security
- Tracked events: session_start, section_view, scroll_depth, time_on_page, package_view, package_details_click, whatsapp_click, faq_open, cta_click, page_exit.
- Tracked dimensions: device/OS/browser/screen/language/source/referrer, section, package, price, scroll, duration, session IP, and approximate country.
- Repository: https://github.com/aqwyaqwy1-boop/alahd
- Public site: https://aqwyaqwy1-boop.github.io/alahd/
