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
function normalizeIp(raw: string): string | null {
  if (!raw || raw.length > 45) return null;
  const value = raw.split("%")[0].trim().toLowerCase();
  if (!value) return null;
  const decimalMapped = value.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (decimalMapped) return decimalMapped[1];
  const hexMapped = value.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMapped) {
    const hi = parseInt(hexMapped[1].padStart(4, "0"), 16);
    const lo = parseInt(hexMapped[2].padStart(4, "0"), 16);
    return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  }
  return value;
}
function isPublicIp(ip: string): boolean {
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
    const [a, b, c, d] = ip.split(".").map(Number);
    if ([a, b, c, d].some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 0 && c === 0) ||
      (a === 192 && b === 0 && c === 2) || (a === 192 && b === 88 && c === 99) ||
      (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113));
  }
  if (!ip.includes(":")) return false;
  try {
    const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1).toLowerCase();
    return !(canonical === "::" || canonical === "::1" || canonical.startsWith("fc") ||
      canonical.startsWith("fd") || /^fe[89ab]/.test(canonical) || canonical.startsWith("ff") ||
      canonical.startsWith("2001:db8") || canonical.startsWith("64:ff9b"));
  } catch (_) { return false; }
}
function clientIp(req: Request): string | null {
  // Headers are supplied by the hosting gateway; reject all non-public values.
  for (const header of ["cf-connecting-ip", "x-real-ip"]) {
    const ip = normalizeIp(req.headers.get(header) || "");
    if (ip && isPublicIp(ip)) return ip;
  }
  for (const raw of (req.headers.get("x-forwarded-for") || "").split(",")) {
    const ip = normalizeIp(raw);
    if (ip && isPublicIp(ip)) return ip;
  }
  return null;
}
async function countryFor(ip: string | null): Promise<{ country: string | null; country_code: string | null }> {
  if (!ip) return { country: null, country_code: null };
  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country,country_code`, { signal: AbortSignal.timeout(2800) });
    if (!response.ok) return { country: null, country_code: null };
    const result = await response.json();
    return {
      country: result?.success && typeof result.country === "string" ? result.country.slice(0, 100) : null,
      country_code: result?.success && typeof result.country_code === "string" && /^[A-Za-z]{2}$/.test(result.country_code) ? result.country_code.toUpperCase() : null,
    };
  } catch (_) { return { country: null, country_code: null }; }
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
    const geo = await countryFor(ip);
    start.country = geo.country;
    start.country_code = geo.country_code;
    start.ip_captured_at = ip ? new Date().toISOString() : null;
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
