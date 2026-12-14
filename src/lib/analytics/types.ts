import type { Category } from "./consent-core";

export type EventParams = Readonly<Record<string, string | number | boolean>>;

/** One destination (GA4, Meta Pixel, PostHog, ...). track and page must be safe to call before the tool has loaded. */
export interface Sink {
  readonly name: string;
  readonly category: Category;
  /** Shown on the consent banner: the tool, and the company that receives the data. */
  readonly product: string;
  readonly company: string;
  /** Prepares the tool's queue. Called only once its category is granted, and safe to call again. */
  start(): void;
  track(event: string, params: EventParams): void;
  page(path: string): void;
  /** Stops sending at once. The page is reloaded right after, which unloads the tool. */
  stop(): void;
}

export type MetaQueue = ((...args: unknown[]) => void) & {
  queue: unknown[][];
  loaded: boolean;
  version: string;
  disablePushState: boolean;
  allowDuplicatePageViews: boolean;
  push?: MetaQueue;
  /** Added by fbevents.js when it loads. */
  callMethod?: (...args: unknown[]) => void;
};

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    gtag?: (...args: unknown[]) => void;
    fbq?: MetaQueue;
    _fbq?: MetaQueue;
  }
}
