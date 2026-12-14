"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect } from "react";
import { analyticsIds, geoEndpoint } from "@/app/site-config";
import ConsentBanner from "@/components/ConsentBanner";
import { configuredCategories, pageView, rememberLanding, track, watchStoredConsent } from "@/lib/analytics";
import { getConsentState, isGranted, setConsentState } from "@/lib/analytics/consent";
import { fetchRegion } from "@/lib/analytics/region";
import { useConsent } from "@/lib/analytics/use-consent";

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

/**
 * Looks up the visitor's region, asks for consent where required, loads only the allowed tools, and reports page
 * views on every route and outbound clicks. The HTML is the same for every country and carries no measurement
 * script; scripts are added in the browser once the region or a stored answer allows them.
 */
export default function Analytics() {
  const pathname = usePathname();
  const state = useConsent();

  useEffect(() => {
    rememberLanding();
    return watchStoredConsent();
  }, []);

  useEffect(() => {
    // Nothing to decide without a tool, or when the browser already refuses.
    if (configuredCategories.length === 0 || getConsentState().blockedByBrowser) return;
    void fetchRegion(geoEndpoint).then((region) => setConsentState({ region }));
  }, []);

  useEffect(() => {
    if (state) pageView(pathname);
  }, [state, pathname]);

  useEffect(() => {
    // track() drops the event unless a tool is allowed at the time of the click.
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const params = outboundParams(anchor);
      if (params) track("outbound_click", params);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  if (!state) return null;
  const analytics = isGranted("analytics");
  const ads = isGranted("ads");
  return (
    <>
      {analytics && gtm ? <Script id="gtm" src={`https://www.googletagmanager.com/gtm.js?id=${gtm}`} strategy="lazyOnload" /> : null}
      {analytics && !gtm && ga4 ? <Script id="ga4" src={`https://www.googletagmanager.com/gtag/js?id=${ga4}`} strategy="lazyOnload" /> : null}
      {ads && metaPixel ? <Script id="meta-pixel" src="https://connect.facebook.net/en_US/fbevents.js" strategy="lazyOnload" /> : null}
      <ConsentBanner state={state} />
    </>
  );
}
