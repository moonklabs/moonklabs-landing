import { effectiveConsent, parseConsent, serializeConsent, type Category, type Consent, type RegionState } from "./consent-core";

/** The visitor's choice, kept in this browser. What runs without one depends on the region (see effectiveConsent). */
const STORAGE_KEY = "mk_consent";

export interface ConsentState {
  /** Only what the visitor answered. Defaults are never stored. */
  readonly consent: Consent;
  /** Looked up once per page load and kept in memory only. */
  readonly region: RegionState;
  /** Do Not Track or Global Privacy Control is on: every category counts as refused and nothing is asked. */
  readonly blockedByBrowser: boolean;
  /** The footer «측정 설정» was clicked. */
  readonly settingsOpen: boolean;
}

let state: ConsentState | null = null;
const listeners = new Set<() => void>();

function browserRefuses(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return navigator.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

export function readStoredConsent(): Consent {
  try {
    return parseConsent(localStorage.getItem(STORAGE_KEY));
  } catch {
    return {};
  }
}

export function storeConsent(consent: Consent): void {
  try {
    localStorage.setItem(STORAGE_KEY, serializeConsent(consent));
  } catch {
    // Storage is unavailable: drop any older grant so it cannot come back after a reload.
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing was stored in the first place.
    }
  }
}

/** Client only. */
export function getConsentState(): ConsentState {
  state ??= { consent: readStoredConsent(), region: "pending", blockedByBrowser: browserRefuses(), settingsOpen: false };
  return state;
}

export function setConsentState(patch: Partial<ConsentState>): void {
  state = { ...getConsentState(), ...patch };
  for (const listener of listeners) listener();
}

export function subscribeConsent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isGranted(category: Category): boolean {
  if (typeof window === "undefined") return false;
  const { consent, region, blockedByBrowser } = getConsentState();
  return !blockedByBrowser && effectiveConsent(consent, region)[category];
}

export function openConsentSettings(): void {
  setConsentState({ settingsOpen: true });
}
