import { configuredSinks, syncGoogleConsent } from "./sinks";
import { getConsentState, isGranted, readStoredConsent, setConsentState, storeConsent } from "./consent";
import { isMeasurementCookie, limitToConfigured, revokedCategories, type Category, type Consent } from "./consent-core";
import type { EventParams, Sink } from "./types";

export type { EventParams } from "./types";

const ATTRIBUTION_KEY = "mk_attribution";
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;
/** Browser storage written by analytics tools, removed on withdrawal. */
const ANALYTICS_STORAGE_PREFIXES = [ATTRIBUTION_KEY, "ph_", "mp_"] as const;

/** Categories that have at least one tool with an ID. Empty = nothing to ask about. */
export const configuredCategories: readonly Category[] = [...new Set(configuredSinks.map((sink) => sink.category))];

export const configuredTools: readonly string[] = configuredSinks.map((sink) => sink.product);
export const configuredCompanies: readonly string[] = [...new Set(configuredSinks.map((sink) => sink.company))];

/** The tools the visitor has allowed, started on first use. */
function liveSinks(): readonly Sink[] {
  const sinks = configuredSinks.filter((sink) => isGranted(sink.category));
  if (sinks.length === 0) return sinks;
  syncGoogleConsent(limitToConfigured(getConsentState().consent, configuredCategories));
  for (const sink of sinks) sink.start();
  return sinks;
}

/**
 * Sends an event to every allowed tool. Events from before consent are dropped, not held back.
 * Never pass personal data (name, email, phone, message).
 */
export function track(event: string, params: EventParams = {}): void {
  for (const sink of liveSinks()) sink.track(event, params);
}

/** Last path each tool was told about, so a tool allowed later still gets the current page exactly once. */
const lastPageBySink = new Map<string, string>();

export function pageView(path: string): void {
  for (const sink of liveSinks()) {
    if (lastPageBySink.get(sink.name) === path) continue;
    lastPageBySink.set(sink.name, path);
    sink.page(path);
  }
  attribution();
}

let landing: EventParams | null = null;

/** Notes where this page load came from, in memory only. It is stored once analytics is allowed. */
export function rememberLanding(): void {
  if (landing) return;
  const found: Record<string, string> = {};
  const query = new URLSearchParams(window.location.search);
  for (const key of UTM_KEYS) {
    const value = query.get(key);
    if (value) found[key] = value.slice(0, 100);
  }
  try {
    const referrer = document.referrer ? new URL(document.referrer).hostname : "";
    if (referrer && referrer !== window.location.hostname) found.referrer = referrer;
  } catch {
    // A malformed referrer is simply not recorded.
  }
  found.landing_path = window.location.pathname;
  landing = found;
}

/** First-touch source of this visit, kept for the session so a lead can be tied to where the visitor came from. */
export function attribution(): EventParams {
  if (!isGranted("analytics")) return {};
  try {
    const saved = sessionStorage.getItem(ATTRIBUTION_KEY);
    if (saved) return JSON.parse(saved) as EventParams;
    if (landing) sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(landing));
  } catch {
    // Storage is unavailable: the in-memory value is still good for this page.
  }
  return landing ?? {};
}

function removeTraces(revoked: readonly Category[]): void {
  const host = window.location.hostname;
  // Tools set their cookies on the registrable domain, so expire them on the host and every parent.
  const domains = ["", ...host.split(".").map((_, i, parts) => parts.slice(i).join("."))];
  for (const pair of document.cookie.split("; ")) {
    const name = pair.split("=")[0];
    if (!revoked.some((category) => isMeasurementCookie(name, category))) continue;
    for (const domain of domains) document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ""}`;
  }
  if (!revoked.includes("analytics")) return;
  try {
    for (const storage of [localStorage, sessionStorage]) {
      for (const key of Object.keys(storage)) {
        if (ANALYTICS_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))) storage.removeItem(key);
      }
    }
  } catch {
    // Storage is unavailable, so the tools could not write to it either.
  }
}

/**
 * A script that has loaded cannot be unloaded, so withdrawing stops the tool, removes what it stored
 * and reloads the page without it.
 */
function withdraw(revoked: readonly Category[]): void {
  for (const sink of configuredSinks) if (revoked.includes(sink.category)) sink.stop();
  removeTraces(revoked);
  window.location.reload();
}

function applyChoice(next: Consent): void {
  const revoked = revokedCategories(getConsentState().consent, next);
  if (revoked.length > 0) withdraw(revoked);
  else setConsentState({ consent: next, settingsOpen: false });
}

export function saveConsent(next: Consent): void {
  storeConsent(next);
  applyChoice(next);
  // Refusing also clears what an earlier visit left behind, e.g. cookies from before consent was asked.
  removeTraces(configuredCategories.filter((category) => next[category] === false));
}

/** Follows a choice made in another tab, or while this page sat in the back/forward cache. */
export function watchStoredConsent(): () => void {
  const sync = () => {
    const stored = readStoredConsent();
    const { consent } = getConsentState();
    if (stored.analytics !== consent.analytics || stored.ads !== consent.ads) applyChoice(stored);
  };
  window.addEventListener("storage", sync);
  window.addEventListener("pageshow", sync);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener("pageshow", sync);
  };
}
