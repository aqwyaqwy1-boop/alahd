const PROJECT_URL = "https://fbwszuedxnvqshexsaee.supabase.co";
const PUBLIC_API_KEY = "sb_publishable_9Ia9agky8gf_qSh_tq0_XA_V-ujzZu_";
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
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Vary": "Origin",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function boundedText(value: unknown, limit: number): string {
  if (typeof value !== "string") return "";
  const text = value.trim();
  if (/\b[^\s@]+@[^\s@]+\.[^\s@]+\b/.test(text) || text.replace(/\D/g, "").length >= 10) return "";
  return text.slice(0, limit);
}
function validIp(value: string): boolean {
  if (value.length > 45 || value.includes("%") || value === "unknown") return false;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value)) {
    const parts = value.split(".").map(Number);
    if (parts.some((part) => part > 255)) return false;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19))) return false;
    return true;
  }
  if (!value.includes(":")) return false;
  try {
    const parsed = new URL(`http://[${value}]/`);
    if (!parsed.hostname) return false;
    const lower = value.toLowerCase();
    return lower !== "::1" && !lower.startsWith("fc") && !lower.startsWith("fd") && !lower.startsWith("fe8") && !lower.startsWith("fe9") && !lower.startsWith("fea") && !lower.startsWith("feb");
  } catch (_) { return false; }
}
function clientIp(req: Request): string | null {
  // Supabase's gateway appends the connection peer to X-Forwarded-For.
  // Select the right-most value (not a client-prepended left-most value) and validate it.
  const chain = (req.headers.get("x-forwarded-for") || "").split(",").map((part) => part.trim()).filter(Boolean);
  const candidate = chain.at(-1) || "";
  return validIp(candidate) ? candidate : null;
}
async function countryFor(ip: string | null): Promise<string | null> {
  if (!ip) return null;
  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country`, { signal: AbortSignal.timeout(2200) });
    if (!response.ok) return null;
    const result = await response.json();
    return result?.success && typeof result.country === "string" ? result.country.slice(0, 100) : null;
  } catch (_) { return null; }
}
function sanitizeEvent(input: Record<string, unknown>) {
  const name = typeof input.event_name === "string" ? input.event_name : "";
  const sessionId = typeof input.session_id === "string" ? input.session_id.trim().slice(0, 128) : "";
  if (!ALLOWED_EVENTS.has(name) || sessionId.length < 8 || !/^[a-zA-Z0-9-]+$/.test(sessionId)) return null;
  const row: Record<string, unknown> = { event_name: name, session_id: sessionId };
  for (const [key, limit] of Object.entries(FIELD_LIMITS)) row[key] = boundedText(input[key], limit);
  const when = typeof input.occurred_at === "string" ? Date.parse(input.occurred_at) : NaN;
  row.occurred_at = Number.isFinite(when) && Math.abs(Date.now() - when) < 7 * 86400000 ? new Date(when).toISOString() : new Date().toISOString();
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

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") return origin === SITE_ORIGIN ? new Response("ok", { headers: corsHeaders }) : new Response("forbidden", { status: 403 });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (origin !== SITE_ORIGIN) return json({ error: "origin_not_allowed" }, 403);
  if (req.headers.get("apikey") !== PUBLIC_API_KEY) return json({ error: "invalid_api_key" }, 401);

  let payload: unknown;
  try {
    const raw = await req.text();
    if (raw.length > 64000) return json({ error: "payload_too_large" }, 413);
    payload = JSON.parse(raw);
  } catch (_) { return json({ error: "invalid_json" }, 400); }
  if (!payload || typeof payload !== "object" || !Array.isArray((payload as { events?: unknown }).events)) return json({ error: "events_required" }, 400);
  const incoming = (payload as { events: unknown[] }).events;
  if (incoming.length < 1 || incoming.length > 10) return json({ error: "invalid_batch_size" }, 400);
  const rows = incoming.filter((item): item is Record<string, unknown> => !!item && typeof item === "object" && !Array.isArray(item)).map(sanitizeEvent);
  if (rows.length !== incoming.length || rows.some((row) => !row)) return json({ error: "invalid_event" }, 400);

  const ip = clientIp(req);
  const start = rows.find((row) => row?.event_name === "session_start");
  if (start) {
    start.ip_address = ip;
    start.country = await countryFor(ip);
  }

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) return json({ error: "analytics_unavailable" }, 503);
  const inserted = await fetch(`${PROJECT_URL}/rest/v1/site_analytics_events`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(rows),
  });
  if (!inserted.ok) return json({ error: "analytics_write_failed" }, 502);
  return json({ accepted: rows.length });
});
