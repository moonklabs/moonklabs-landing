import { parseConsent, serializeConsent, type Category, type Consent } from "./consent-core";

/** The visitor's choice, kept in this browser. Nothing is measured until a category is granted. */
const STORAGE_KEY = "mk_consent";

export interface ConsentState {
  readonly consent: Consent;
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
  state ??= { consent: readStoredConsent(), blockedByBrowser: browserRefuses(), settingsOpen: false };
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
  const { consent, blockedByBrowser } = getConsentState();
  return !blockedByBrowser && consent[category] === true;
}

export function openConsentSettings(): void {
  setConsentState({ settingsOpen: true });
}
