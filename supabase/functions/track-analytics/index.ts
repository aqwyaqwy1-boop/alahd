import {
  clientIp,
  countryFromGateway,
  isAllowedPublishableKey,
  resolvePublishableKeys,
  type Country,
  type IpResult,
} from "./analytics-utils.ts";

const PROJECT_URL = Deno.env.get("SUPABASE_URL") ?? "https://fbwszuedxnvqshexsaee.supabase.co";
const PUBLISHABLE_KEYS = resolvePublishableKeys(
  Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? null,
  Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? null,
  "sb_publishable_9Ia9agky8gf_qSh_tq0_XA_V-ujzZu_",
);
const SITE_ORIGIN = "https://aqwyaqwy1-boop.github.io";
const ALLOWED_EVENTS = new Set([
  "session_start", "page_view", "section_view", "scroll_depth", "time_on_page",
  "package_view", "package_details_click", "whatsapp_click", "faq_open",
  "cta_click", "page_exit",
]);
const FIELD_LIMITS: Record<string, number> = {
  page_path: 500, page_title: 300, section_name: 120, source: 160, medium: 160,
  campaign: 160, referrer: 500, device_type: 40, operating_system: 80,
  browser: 80, language: 40, package_slug: 120, package_title: 240, package_price: 120,
};
const PARAM_LIMITS: Record<string, number> = {
  landing_page: 300, heading: 180, question: 240, label: 180, href: 300, last_section: 120,
};
const corsHeaders = {
  "Access-Control-Allow-Origin": SITE_ORIGIN,
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function boundedText(value: unknown, limit: number): string {
  if (typeof value !== "string") return "";
  const text = value.trim();
  // Analytics must never collect visitor contact details from event metadata.
  if (/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/.test(text) || text.replace(/\D/g, "").length >= 10) return "";
  return text.slice(0, limit);
}

function sanitizeEvent(input: Record<string, unknown>): Record<string, unknown> | null {
  const name = typeof input.event_name === "string" ? input.event_name : "";
  const sessionId = typeof input.session_id === "string" ? input.session_id.trim().slice(0, 128) : "";
  if (!ALLOWED_EVENTS.has(name) || sessionId.length < 8 || !/^[a-zA-Z0-9-]+$/.test(sessionId)) return null;

  const row: Record<string, unknown> = {
    event_name: name,
    session_id: sessionId,
    // Keep a uniform column set across every object in a PostgREST batch.
    ip_address: null,
    country: null,
    country_code: null,
    ip_captured_at: null,
  };
  for (const [key, limit] of Object.entries(FIELD_LIMITS)) row[key] = boundedText(input[key], limit);

  const when = typeof input.occurred_at === "string" ? Date.parse(input.occurred_at) : Number.NaN;
  row.occurred_at = Number.isFinite(when) && Math.abs(Date.now() - when) < 7 * 86400000
    ? new Date(when).toISOString()
    : new Date().toISOString();

  for (const key of ["screen_width", "screen_height"]) {
    const value = Number(input[key]);
    row[key] = Number.isInteger(value) && value >= 1 && value <= 10000 ? value : null;
  }
  const scroll = Number(input.scroll_percent);
  row.scroll_percent = [25, 50, 75, 100].includes(scroll) ? scroll : null;
  const duration = Number(input.duration_seconds);
  row.duration_seconds = Number.isFinite(duration) ? Math.max(0, Math.min(86400, Math.round(duration))) : null;

  const params: Record<string, string> = {};
  if (input.event_params && typeof input.event_params === "object" && !Array.isArray(input.event_params)) {
    for (const [key, limit] of Object.entries(PARAM_LIMITS)) {
      const value = (input.event_params as Record<string, unknown>)[key];
      if (typeof value === "string") params[key] = boundedText(value, limit);
    }
  }
  row.event_params = params;
  return row;
}

function authorizationError(req: Request): string | null {
  if (req.headers.get("origin") !== SITE_ORIGIN) return "origin_not_allowed";
  const suppliedKey = req.headers.get("apikey")?.trim() ?? "";
  if (!suppliedKey) return "publishable_api_key_missing";
  if (!isAllowedPublishableKey(suppliedKey, PUBLISHABLE_KEYS)) {
    return "publishable_api_key_not_allowed";
  }
  return null;
}

type ServiceCredentials = {
  apiKey: string;
  authorization: string | null;
};

function getServiceCredentials(): ServiceCredentials | null {
  // Prefer the modern secret-key map. Secret API keys must be sent only in the apikey header,
  // not in Authorization: Bearer, because they are not JWTs.
  const rawSecretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (rawSecretKeys) {
    try {
      const parsed: unknown = JSON.parse(rawSecretKeys);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const values = parsed as Record<string, unknown>;
        const secret = typeof values.default === "string"
          ? values.default
          : Object.values(values).find((value): value is string =>
            typeof value === "string" && value.startsWith("sb_secret_")
          );
        if (typeof secret === "string" && secret.startsWith("sb_secret_")) {
          return { apiKey: secret, authorization: null };
        }
      }
    } catch {
      console.error("analytics_secret_key_configuration_invalid");
    }
  }

  // Backwards compatibility for projects that still expose the legacy JWT service-role key.
  const legacyServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacyServiceRoleKey) {
    return {
      apiKey: legacyServiceRoleKey,
      authorization: "Bearer " + legacyServiceRoleKey,
    };
  }
  return null;
}

function serviceHeaders(
  credentials: ServiceCredentials,
  prefer = "return=minimal",
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: credentials.apiKey,
    "Content-Type": "application/json",
    Prefer: prefer,
  };
  if (credentials.authorization) {
    headers.Authorization = credentials.authorization;
  }
  return headers;
}

async function lookupCountryInBackground(ip: string): Promise<Country> {
  try {
    const response = await fetch(
      `https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country,country_code`,
      { signal: AbortSignal.timeout(2200) },
    );
    if (!response.ok) return { country: null, country_code: null };
    const result = await response.json();
    if (!result?.success) return { country: null, country_code: null };
    return {
      country: typeof result.country === "string" ? result.country.slice(0, 100) : null,
      country_code: typeof result.country_code === "string" && /^[A-Za-z]{2}$/.test(result.country_code)
        ? result.country_code.toUpperCase()
        : null,
    };
  } catch {
    return { country: null, country_code: null };
  }
}

async function enrichCountryInBackground(
  ip: string,
  sessionId: string,
  capturedAt: string,
  serviceCredentials: ServiceCredentials,
): Promise<void> {
  try {
    const geo = await lookupCountryInBackground(ip);
    if (!geo.country && !geo.country_code) return;

    const url = new URL(`${PROJECT_URL}/rest/v1/site_analytics_events`);
    url.searchParams.set("session_id", `eq.${sessionId}`);
    url.searchParams.set("event_name", "eq.session_start");
    // Match the exact session-start event that received this IP capture.
    url.searchParams.set("ip_captured_at", `eq.${capturedAt}`);

    const response = await fetch(url, {
      method: "PATCH",
      headers: serviceHeaders(serviceCredentials),
      body: JSON.stringify({ country: geo.country, country_code: geo.country_code }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      console.error("analytics_geo_update_failed", { status: response.status, session_id: sessionId });
    }
  } catch (error) {
    console.error("analytics_geo_background_error", {
      session_id: sessionId,
      message: error instanceof Error ? error.message : "unknown_error",
    });
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") ?? "";
  if (req.method === "OPTIONS") {
    return origin === SITE_ORIGIN
      ? new Response(null, { status: 204, headers: corsHeaders })
      : new Response("forbidden", { status: 403 });
  }
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const authError = authorizationError(req);
  if (authError) {
    console.warn("analytics_request_rejected", {
      reason: authError,
      origin_present: Boolean(req.headers.get("origin")),
      apikey_present: Boolean(req.headers.get("apikey")),
    });
    return json({ error: authError }, 403);
  }

  const ipResult = clientIp(req.headers);
  const gatewayCountry = ipResult.ip ? countryFromGateway(req.headers) : { country: null, country_code: null };

  // Safe diagnostic: confirms header presence without disclosing the visitor's IP address.
  if (req.method === "GET") {
    console.info("analytics_ip_diagnostic", {
      ip_detected: Boolean(ipResult.ip),
      ip_header_source: ipResult.source,
      country_code_detected: Boolean(gatewayCountry.country_code),
    });
    return json({
      ok: true,
      function: "track-analytics",
      ip_detected: Boolean(ipResult.ip),
      ip_header_source: ipResult.source,
      country_detected: Boolean(gatewayCountry.country_code),
      country_code: gatewayCountry.country_code,
      // The actual IP is deliberately never returned by this diagnostic endpoint.
    });
  }

  if (!req.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return json({ error: "content_type_must_be_application_json" }, 415);
  }

  let payload: unknown;
  try {
    const raw = await req.text();
    if (raw.length > 64000) return json({ error: "payload_too_large" }, 413);
    payload = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (!payload || typeof payload !== "object" || !Array.isArray((payload as { events?: unknown }).events)) {
    return json({ error: "events_required" }, 400);
  }
  const incoming = (payload as { events: unknown[] }).events;
  if (incoming.length < 1 || incoming.length > 10) return json({ error: "invalid_batch_size" }, 400);

  const rows = incoming
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && !Array.isArray(item))
    .map(sanitizeEvent);
  if (rows.length !== incoming.length || rows.some((row) => !row)) return json({ error: "invalid_event" }, 400);

  const validRows = rows as Record<string, unknown>[];
  const sessionStarts = validRows.filter((row) => row.event_name === "session_start");
  if (sessionStarts.length > 1) return json({ error: "multiple_session_start_events" }, 400);

  const serviceCredentials = getServiceCredentials();
  if (!serviceCredentials) {
    console.error("analytics_configuration_error", { missing: "SUPABASE_SECRET_KEYS or SUPABASE_SERVICE_ROLE_KEY" });
    return json({ error: "analytics_unavailable" }, 503);
  }

  let capturedAt: string | null = null;
  if (sessionStarts.length === 1) {
    const start = sessionStarts[0];
    capturedAt = ipResult.ip ? String(start.occurred_at) : null;
    start.ip_address = ipResult.ip;
    start.country = gatewayCountry.country;
    start.country_code = gatewayCountry.country_code;
    start.ip_captured_at = capturedAt;
  }

  let inserted: Response;
  try {
    inserted = await fetch(`${PROJECT_URL}/rest/v1/site_analytics_events`, {
      method: "POST",
      headers: serviceHeaders(serviceCredentials),
      body: JSON.stringify(validRows),
      signal: AbortSignal.timeout(6000),
    });
  } catch (error) {
    console.error("analytics_database_request_failed", {
      message: error instanceof Error ? error.message : "unknown_error",
    });
    return json({ error: "analytics_database_unreachable" }, 502);
  }

  if (!inserted.ok) {
    const details = (await inserted.text().catch(() => "")).slice(0, 1200);
    console.error("analytics_database_insert_failed", { status: inserted.status, details });
    return json({ error: "analytics_write_failed", database_status: inserted.status }, 502);
  }

  // Country lookup is never awaited in the visitor's request path.
  if (ipResult.ip && sessionStarts.length === 1 && !gatewayCountry.country_code && capturedAt) {
    const runtime = (globalThis as unknown as {
      EdgeRuntime?: { waitUntil: (task: Promise<unknown>) => void };
    }).EdgeRuntime;
    if (runtime?.waitUntil) {
      runtime.waitUntil(enrichCountryInBackground(
        ipResult.ip,
        String(sessionStarts[0].session_id),
        capturedAt,
        serviceCredentials,
      ));
    } else {
      console.warn("analytics_geo_fallback_skipped", { reason: "waitUntil_unavailable" });
    }
  }

  console.info("analytics_event_batch_saved", {
    accepted: validRows.length,
    session_start: sessionStarts.length === 1,
    ip_detected: Boolean(ipResult.ip),
    ip_header_source: ipResult.source,
    country_code_detected: Boolean(gatewayCountry.country_code),
  });
  return json({ accepted: validRows.length, ip_captured: Boolean(ipResult.ip && sessionStarts.length === 1) });
});
