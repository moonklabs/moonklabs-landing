/**
 * Which visitors are asked before anything is measured. No browser or framework imports, so it can be unit
 * tested (tests/region.test.mjs).
 */

/** "optin": ask first. "optout": measure until turned off. */
export type Region = "optin" | "optout";

/** EU 27; Iceland, Liechtenstein, Norway, the United Kingdom and Switzerland; territories with their own code. */
export const BANNER_COUNTRIES: readonly string[] = [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE",
  "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  "IS", "LI", "NO", "GB", "CH",
  "RE", "GP", "MQ", "GF", "YT", "MF", "AX", "GI", "JE", "GG", "IM",
];

/** Cloudflare's codes for "no country": unknown, and Tor. */
const NO_COUNTRY = ["XX", "T1"];

const LOOKUP_TIMEOUT_MS = 3000;

/** Anything that is not clearly a country outside the list gets the banner. */
export function regionFor(country: unknown): Region {
  if (typeof country !== "string" || !/^[A-Z]{2}$/.test(country) || NO_COUNTRY.includes(country)) return "optin";
  return BANNER_COUNTRIES.includes(country) ? "optin" : "optout";
}

/** Asks the server which country this request came from. Sends no cookies; any failure means the banner. */
export async function fetchRegion(url: string, request: typeof fetch = fetch, timeoutMs = LOOKUP_TIMEOUT_MS): Promise<Region> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await request(url, { cache: "no-store", credentials: "omit", signal: controller.signal });
    if (!response.ok) return "optin";
    const body: unknown = await response.json();
    return regionFor((body as { country?: unknown } | null)?.country);
  } catch {
    return "optin";
  } finally {
    clearTimeout(timer);
  }
}
