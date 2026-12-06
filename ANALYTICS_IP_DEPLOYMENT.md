# Analytics IP capture deployment

The analytics Edge Function is deployed separately from GitHub Pages.

## One-time GitHub setup

1. Open the repository Settings.
2. Open Secrets and variables, then Actions.
3. Create a repository secret named `SUPABASE_ACCESS_TOKEN` using a Supabase personal access token.
4. Do not add a service-role key, secret API key, database password, or publishable key as this GitHub Actions token.

## Deploy the function

After the secret is saved, pushes that change `supabase/functions/track-analytics/` or `supabase/config.toml` deploy the function automatically after type checks and regression tests pass. You can also open Actions, select **Deploy analytics Edge Function to Supabase**, and choose **Run workflow** on the `main` branch.

The workflow checks formatting, TypeScript types, and IP/key regression tests before deploying only `track-analytics` to project `fbwszuedxnvqshexsaee`.

## Verify without exposing visitor IPs

Open the browser developer tools, Network tab, and reload the website in a fresh session. Inspect the POST request to:

`https://fbwszuedxnvqshexsaee.supabase.co/functions/v1/track-analytics`

Expected successful response for a new session with a trusted IP header:

```json
{"accepted":2,"ip_captured":true}
```

The accepted count can vary with the events in the batch. The function's GET diagnostic returns only whether an IP was detected, the trusted header name, and the country code; it does not return the visitor IP.

If the response is `ip_captured:false`, inspect the Edge Function logs for `analytics_event_batch_saved` and `ip_header_source`. The function trusts only `cf-connecting-ip`; it intentionally ignores client-controlled `x-forwarded-for` and `x-real-ip` values.

## Database

The ordered migrations add `ip_address` and `country` to `public.site_analytics_events` and grant the service role insert permission. The duplicate migration version was corrected to a unique timestamp. Confirm the migrations have been applied in the Supabase migration history before diagnosing database-write errors.

IP addresses are personal data. Keep the analytics table readable only by authorized site administrators and retain the privacy notice shown on the website.
