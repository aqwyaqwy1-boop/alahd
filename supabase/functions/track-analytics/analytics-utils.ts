export type Country = {
  country: string | null;
  country_code: string | null;
};

export type IpResult = {
  ip: string | null;
  source: "cf-connecting-ip" | "x-forwarded-for" | "x-real-ip" | null;
};

export function resolvePublishableKeys(
  namedKeysJson: string | null,
  singleKey: string | null,
  fallbackKey: string,
): string[] {
  const keys = new Set<string>();

  if (namedKeysJson) {
    try {
      const parsed: unknown = JSON.parse(namedKeysJson);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const value of Object.values(parsed as Record<string, unknown>)) {
          if (typeof value === "string" && value.startsWith("sb_publishable_")) {
            keys.add(value);
          }
        }
      }
    } catch {
      // Ignore malformed environment data; the fallback key remains available.
    }
  }

  if (singleKey?.startsWith("sb_publishable_")) keys.add(singleKey);
  if (fallbackKey.startsWith("sb_publishable_")) keys.add(fallbackKey);
  return [...keys];
}

export function isAllowedPublishableKey(
  suppliedKey: string,
  allowedKeys: string[],
): boolean {
  return suppliedKey.length > 0 && allowedKeys.includes(suppliedKey);
}

function normalizeIp(raw: string): string | null {
  const input = raw.trim();
  if (!input || input.length > 64) return null;
  let value = input.toLowerCase();
  if (value.startsWith("[") && value.endsWith("]")) value = value.slice(1, -1);
  if (value.includes("%")) return null;

  const dottedMapped = value.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (dottedMapped) return dottedMapped[1];

  const hexMapped = value.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMapped) {
    const high = Number.parseInt(hexMapped[1], 16);
    const low = Number.parseInt(hexMapped[2], 16);
    return String(high >> 8) + "." + String(high & 255) + "." +
      String(low >> 8) + "." + String(low & 255);
  }

  return value;
}

export function isPublicIp(ip: string): boolean {
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
    const octets = ip.split(".").map(Number);
    if (octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
    const [a, b, c] = octets;

    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && c === 0) ||
      (a === 192 && b === 0 && c === 2) ||
      (a === 192 && b === 88 && c === 99) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113));
  }

  if (!ip.includes(":")) return false;
  try {
    const parsed = new URL("http://[" + ip + "]/");
    const canonical = parsed.hostname.slice(1, -1).toLowerCase();
    if (!canonical || canonical === "::" || canonical === "::1") return false;
    if (!/^[23]/.test(canonical)) return false;
    return !(canonical.startsWith("2001:db8") || canonical.startsWith("2001:10") ||
      canonical.startsWith("2001:20") || canonical.startsWith("64:ff9b") ||
      canonical.startsWith("ff"));
  } catch {
    return false;
  }
}

export function clientIp(headers: Headers): IpResult {
  const cloudflareIp = normalizeIp(headers.get("cf-connecting-ip") ?? "");
  if (cloudflareIp && isPublicIp(cloudflareIp)) {
    return { ip: cloudflareIp, source: "cf-connecting-ip" };
  }

  const forwarded = headers.get("x-forwarded-for") ?? "";
  const firstForwarded = forwarded.split(",", 1)[0] ?? "";
  const forwardedIp = normalizeIp(firstForwarded);
  if (forwardedIp && isPublicIp(forwardedIp)) {
    return { ip: forwardedIp, source: "x-forwarded-for" };
  }

  const realIp = normalizeIp(headers.get("x-real-ip") ?? "");
  if (realIp && isPublicIp(realIp)) {
    return { ip: realIp, source: "x-real-ip" };
  }
  return { ip: null, source: null };
}

export function countryFromGateway(headers: Headers): Country {
  const code = (headers.get("cf-ipcountry") ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === "XX") {
    return { country: null, country_code: null };
  }
  try {
    const country = new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? null;
    return { country, country_code: code };
  } catch {
    return { country: null, country_code: code };
  }
}
