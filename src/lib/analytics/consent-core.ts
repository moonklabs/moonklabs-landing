/** Consent rules with no browser access, so they can be unit tested (tests/consent-core.test.mjs). */

export type Category = "analytics" | "ads";

/** A category is absent until the visitor has answered for it. */
export type Consent = Readonly<Partial<Record<Category, boolean>>>;

const CATEGORIES: readonly Category[] = ["analytics", "ads"];
/** Raise this to ask everyone again, e.g. when the meaning of a category changes. */
const VERSION = 1;

export function parseConsent(raw: string | null): Consent {
  if (!raw) return {};
  try {
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== "object" || (saved as { v?: unknown }).v !== VERSION) return {};
    const record = saved as Partial<Record<Category, unknown>>;
    return Object.fromEntries(CATEGORIES.filter((c) => typeof record[c] === "boolean").map((c) => [c, record[c] as boolean]));
  } catch {
    return {};
  }
}

export function serializeConsent(consent: Consent): string {
  return JSON.stringify({ v: VERSION, ...consent });
}

export function isDecisionNeeded(consent: Consent, configured: readonly Category[]): boolean {
  return configured.some((category) => consent[category] === undefined);
}

export function decideAll(configured: readonly Category[], granted: boolean): Consent {
  return Object.fromEntries(configured.map((category) => [category, granted]));
}

export function revokedCategories(previous: Consent, next: Consent): readonly Category[] {
  return CATEGORIES.filter((category) => previous[category] === true && next[category] !== true);
}

/**
 * Drops answers for categories that have no tool configured. A grant saved while an ad tool was set
 * must not send an "advertising allowed" signal once that tool is gone.
 */
export function limitToConfigured(consent: Consent, configured: readonly Category[]): Consent {
  return Object.fromEntries(configured.filter((c) => consent[c] !== undefined).map((c) => [c, consent[c] as boolean]));
}

/** "pending" until the visitor's country is known. */
export type RegionState = "pending" | "optin" | "optout";

/**
 * What may run right now. A stored answer always wins. Without one, a category is on only outside the banner
 * region, and only for a visitor who has refused nothing: a refusal given when fewer tools were offered also
 * covers the ones added since.
 */
export function effectiveConsent(stored: Consent, region: RegionState): Readonly<Record<Category, boolean>> {
  const byDefault = region === "optout" && !Object.values(stored).includes(false);
  return { analytics: stored.analytics ?? byDefault, ads: stored.ads ?? byDefault };
}

/** Google Consent Mode v2 signals. */
export function consentSignals(consent: Consent): Readonly<Record<string, "granted" | "denied">> {
  const signal = (granted: boolean | undefined) => (granted ? "granted" : "denied");
  return {
    analytics_storage: signal(consent.analytics),
    ad_storage: signal(consent.ads),
    ad_user_data: signal(consent.ads),
    ad_personalization: signal(consent.ads),
  };
}

const COOKIE_PATTERNS: Readonly<Record<Category, RegExp>> = {
  analytics: /^(_ga($|_)|_gid$|_gat)/,
  ads: /^(_fbp$|_fbc$|_gcl_)/,
};

export function isMeasurementCookie(name: string, category: Category): boolean {
  return COOKIE_PATTERNS[category].test(name);
}

/** `document.cookie` writes that delete the revoked categories' cookies, on the host and every parent domain. */
export function cookieExpiries(cookieHeader: string, hostname: string, revoked: readonly Category[]): readonly string[] {
  // Tools set their cookies on the registrable domain.
  const domains = ["", ...hostname.split(".").map((_, i, parts) => parts.slice(i).join("."))];
  return cookieHeader
    .split("; ")
    .map((pair) => pair.split("=")[0])
    .filter((name) => revoked.some((category) => isMeasurementCookie(name, category)))
    .flatMap((name) => domains.map((domain) => `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ""}`));
}
