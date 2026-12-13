export type EventParams = Readonly<Record<string, string | number | boolean>>;

/** One destination (GA4, Meta Pixel, PostHog, ...). Both methods must be safe to call before the tool has loaded. */
export interface Sink {
  readonly name: string;
  track(event: string, params: EventParams): void;
  page(path: string): void;
}

export type MetaQueue = ((...args: unknown[]) => void) & {
  queue: unknown[][];
  loaded: boolean;
  version: string;
  disablePushState: boolean;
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
