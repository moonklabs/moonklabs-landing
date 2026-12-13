"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { analyticsIds } from "@/app/site-config";
import { attribution, initQueues, pageView, track, trackingAllowed } from "@/lib/analytics";

const { gtm, ga4, metaPixel } = analyticsIds;

/** Hosts we treat as our own products, so outbound clicks are reported by product name. */
const PRODUCT_HOSTS: Readonly<Record<string, string>> = {
  "mkbot.ai": "MKbot.ai",
  "beejet.ai": "Beejet",
  "sellerking.io": "장사왕",
  "www.sellerking.io": "장사왕",
  "sprintable.ai": "Sprintable",
};

function outboundParams(anchor: HTMLAnchorElement): Record<string, string> | null {
  let url: URL;
  try {
    url = new URL(anchor.href);
  } catch {
    return null;
  }
  if (url.origin === window.location.origin || !/^https?:$/.test(url.protocol)) return null;
  return { link_domain: url.hostname, link_url: url.origin + url.pathname, product: PRODUCT_HOSTS[url.hostname] ?? "other" };
}

const subscribeNever = (): (() => void) => () => undefined;

/** Loads the configured analytics tools, reports page views on every route, and reports outbound clicks. */
export default function Analytics() {
  const pathname = usePathname();
  // false on the server and during hydration, then the real answer on the client.
  const allowed = useSyncExternalStore(subscribeNever, trackingAllowed, () => false);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (!allowed || lastPath.current === pathname) return;
    initQueues();
    if (lastPath.current === null) attribution();
    lastPath.current = pathname;
    pageView(pathname);
  }, [allowed, pathname]);

  useEffect(() => {
    if (!allowed) return;
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const params = outboundParams(anchor);
      if (params) track("outbound_click", params);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [allowed]);

  if (!allowed) return null;
  return (
    <>
      {gtm ? <Script id="gtm" src={`https://www.googletagmanager.com/gtm.js?id=${gtm}`} strategy="lazyOnload" /> : null}
      {!gtm && ga4 ? <Script id="ga4" src={`https://www.googletagmanager.com/gtag/js?id=${ga4}`} strategy="lazyOnload" /> : null}
      {metaPixel ? <Script id="meta-pixel" src="https://connect.facebook.net/en_US/fbevents.js" strategy="lazyOnload" /> : null}
    </>
  );
}
