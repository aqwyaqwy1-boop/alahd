import {
  clientIp,
  countryFromGateway,
  isAllowedPublishableKey,
  isPublicIp,
  resolvePublishableKeys,
} from "./analytics-utils.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("publishable key map accepts named publishable keys only", () => {
  const keys = resolvePublishableKeys(
    JSON.stringify({ default: "sb_publishable_default", web: "sb_publishable_web" }),
    null,
    "sb_publishable_fallback",
  );
  assert(keys.length === 3, "Expected named keys plus fallback");
  assert(isAllowedPublishableKey("sb_publishable_default", keys), "Default key should pass");
  assert(!isAllowedPublishableKey("sb_secret_private", keys), "Secret key must never be accepted from browsers");
  assert(!isAllowedPublishableKey("eyJlegacy-anon-jwt", keys), "Legacy JWT must not pass as a publishable key");
});

Deno.test("single publishable key and fallback are supported", () => {
  const keys = resolvePublishableKeys("not-json", "sb_publishable_single", "sb_publishable_fallback");
  assert(keys.includes("sb_publishable_single"), "Single publishable key should pass");
  assert(keys.includes("sb_publishable_fallback"), "Fallback key should pass");
});

Deno.test("public IPv4 and private/documentation IPv4 are classified correctly", () => {
  assert(isPublicIp("1.1.1.1"), "Public IPv4 should pass");
  assert(isPublicIp("8.8.8.8"), "Public IPv4 should pass");
  assert(!isPublicIp("192.168.1.10"), "Private IPv4 must fail");
  assert(!isPublicIp("127.0.0.1"), "Loopback must fail");
  assert(!isPublicIp("203.0.113.10"), "Documentation IP must fail");
  assert(!isPublicIp("999.1.1.1"), "Malformed IPv4 must fail");
});

Deno.test("only the Cloudflare client IP header is trusted", () => {
  const trusted = clientIp(new Headers({
    "cf-connecting-ip": "1.1.1.1",
    "x-forwarded-for": "8.8.8.8, 10.0.0.1",
    "x-real-ip": "9.9.9.9",
  }));
  assert(trusted.ip === "1.1.1.1", "Cloudflare client IP should be preferred");
  assert(trusted.source === "cf-connecting-ip", "Cloudflare source should be reported");

  const spoofedOnly = clientIp(new Headers({
    "x-forwarded-for": "8.8.8.8, 1.1.1.1",
    "x-real-ip": "9.9.9.9",
  }));
  assert(spoofedOnly.ip === null, "Untrusted forwarding headers must not create a visitor IP");

  const privateCloudflare = clientIp(new Headers({
    "cf-connecting-ip": "192.168.1.3",
    "x-forwarded-for": "8.8.8.8",
  }));
  assert(privateCloudflare.ip === null, "Invalid Cloudflare client IP must remain null");
});

Deno.test("country header is normalized and unknown values stay null", () => {
  const country = countryFromGateway(new Headers({ "cf-ipcountry": "eg" }));
  assert(country.country_code === "EG", "Country code should be normalized");
  assert(country.country === "Egypt", "Country name should resolve");
  const unknown = countryFromGateway(new Headers({ "cf-ipcountry": "XX" }));
  assert(unknown.country === null && unknown.country_code === null, "Unknown country should stay null");
});
