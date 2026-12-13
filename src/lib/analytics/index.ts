import { activeSinks, initQueues } from "./sinks";
import type { EventParams } from "./types";

export type { EventParams } from "./types";

const ATTRIBUTION_KEY = "mk_attribution";
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;

/** Honour Do Not Track and Global Privacy Control: no tool is loaded and nothing is sent. */
export function trackingAllowed(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return navigator.doNotTrack !== "1" && nav.globalPrivacyControl !== true;
}

export { initQueues };

export const hasAnalytics = activeSinks.length > 0;

/** Sends an event to every configured tool. Never pass personal data (name, email, phone, message). */
export function track(event: string, params: EventParams = {}): void {
  if (!hasAnalytics || !trackingAllowed()) return;
  for (const sink of activeSinks) sink.track(event, params);
}

export function pageView(path: string): void {
  if (!hasAnalytics || !trackingAllowed()) return;
  for (const sink of activeSinks) sink.page(path);
}

/** First-touch source of this visit, kept for the session so a lead can be tied to where the visitor came from. */
export function attribution(): EventParams {
  if (typeof window === "undefined") return {};
  try {
    const saved = sessionStorage.getItem(ATTRIBUTION_KEY);
    if (saved) return JSON.parse(saved) as EventParams;
    const query = new URLSearchParams(window.location.search);
    const found: Record<string, string> = {};
    for (const key of UTM_KEYS) {
      const value = query.get(key);
      if (value) found[key] = value.slice(0, 100);
    }
    const referrer = document.referrer ? new URL(document.referrer).hostname : "";
    if (referrer && referrer !== window.location.hostname) found.referrer = referrer;
    found.landing_path = window.location.pathname;
    sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(found));
    return found;
  } catch {
    return {};
  }
}
