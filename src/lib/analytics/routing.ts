/** Which scripts carry which tool, and who reports a page view. Unit tested (tests/routing.test.mjs). */

export interface ToolIds {
  readonly gtm: string;
  readonly ga4: string;
  readonly metaPixel: string;
}

export interface Loaders {
  readonly gtm: boolean;
  /** GA4 loaded directly. Never together with GTM, or every page view would be counted twice. */
  readonly gtag: boolean;
  readonly pixel: boolean;
}

export function loadersFor({ gtm, ga4, metaPixel }: ToolIds): Loaders {
  return { gtm: Boolean(gtm), gtag: !gtm && Boolean(ga4), pixel: Boolean(metaPixel) };
}

/** For tools whose tag counts the first screen itself: reports only the screens after it. */
export function createPageReporter(report: (path: string) => void): (path: string) => void {
  let firstSeen = false;
  return (path) => {
    if (!firstSeen) {
      firstSeen = true;
      return;
    }
    report(path);
  };
}
