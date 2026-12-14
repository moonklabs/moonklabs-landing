"use client";

import { useSyncExternalStore } from "react";
import { getConsentState, subscribeConsent, type ConsentState } from "./consent";

/** null on the server and during hydration, then the visitor's real state. */
export function useConsent(): ConsentState | null {
  return useSyncExternalStore<ConsentState | null>(subscribeConsent, getConsentState, () => null);
}
