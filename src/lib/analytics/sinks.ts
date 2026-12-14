import { analyticsIds } from "@/app/site-config";
import { consentSignals, type Consent } from "./consent-core";
import type { EventParams, MetaQueue, Sink } from "./types";

const { gtm, ga4, metaPixel, posthogKey, posthogHost, mixpanel } = analyticsIds;

/** Runs after the page has settled so analytics never competes with first paint. */
function whenIdle(): Promise<void> {
  return new Promise((resolve) => {
    if ("requestIdleCallback" in window) window.requestIdleCallback(() => resolve(), { timeout: 4000 });
    else setTimeout(resolve, 1500);
  });
}

/** Same contract as Meta's official snippet: hand over to fbevents.js once it has loaded, queue until then. */
function createMetaStub(): MetaQueue {
  const fbq: MetaQueue = Object.assign(
    (...args: unknown[]) => {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    },
    // disablePushState: route changes are reported by us, so the pixel must not count them again.
    // allowDuplicatePageViews: without it the pixel silently drops every PageView after the first.
    { queue: [] as unknown[][], loaded: true, version: "2.0", disablePushState: true, allowDuplicatePageViews: true },
  );
  fbq.push = fbq;
  return fbq;
}

/** gtag must push the `arguments` object itself, not an array. */
function ensureGtag(): void {
  window.dataLayer ??= [];
  window.gtag ??= function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments as unknown as Record<string, unknown>);
  };
}

let appliedSignals = "";

/**
 * Google Consent Mode. Google's scripts (GTM or gtag) load only with analytics consent, so this is what tells
 * them, and the tags inside the container, whether advertising use is allowed too. Runs before either loads.
 */
export function syncGoogleConsent(consent: Consent): void {
  if ((!gtm && !ga4) || !consent.analytics) return;
  const signals = consentSignals(consent);
  const next = JSON.stringify(signals);
  if (next === appliedSignals) return;
  ensureGtag();
  window.gtag?.("consent", appliedSignals ? "update" : "default", signals);
  appliedSignals = next;
  if (gtm) window.dataLayer?.push({ event: "consent_update", analytics_consent: signals.analytics_storage, ads_consent: signals.ad_storage });
}

/** Google's documented opt-out switch. Also covers measurement IDs that only the GTM container knows. */
function disableGa(): void {
  const fromCookies = [...document.cookie.matchAll(/(?:^|; )_ga_([A-Z0-9]+)=/g)].map((match) => `G-${match[1]}`);
  for (const id of new Set([ga4, ...fromCookies].filter(Boolean))) {
    (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = true;
  }
}

let gtmStarted = false;
let gtmFirstPageSeen = false;

/** GTM: one dataLayer event per call. GA4, ads tags etc. are wired inside the container. */
const gtmSink: Sink = {
  name: "gtm",
  category: "analytics",
  product: "Google Tag Manager·Google Analytics",
  company: "Google LLC",
  start: () => {
    if (gtmStarted) return;
    gtmStarted = true;
    ensureGtag();
    window.dataLayer?.push({ "gtm.start": Date.now(), event: "gtm.js" });
  },
  track: (event, params) => (window.dataLayer ??= []).push({ event, ...params }),
  // The first page is covered by GTM's own "All Pages" trigger. Use this event (not History Change)
  // as the trigger for page views on later routes.
  page: (path) => {
    if (!gtmFirstPageSeen) {
      gtmFirstPageSeen = true;
      return;
    }
    (window.dataLayer ??= []).push({ event: "route_change", page_path: path });
  },
  stop: disableGa,
};

let ga4Started = false;
let ga4FirstPageSeen = false;

/** Direct GA4 via gtag. Only used when there is no GTM container. */
const ga4Sink: Sink = {
  name: "ga4",
  category: "analytics",
  product: "Google Analytics",
  company: "Google LLC",
  start: () => {
    if (ga4Started) return;
    ga4Started = true;
    ensureGtag();
    window.gtag?.("js", new Date());
    window.gtag?.("config", ga4);
  },
  track: (event, params) => window.gtag?.("event", event, params),
  // The first page view is the one `config` sends. `send_page_view: false` is not relied on: our GA4 property
  // still sent it with that flag set, which counted every landing twice.
  page: (path) => {
    if (!ga4FirstPageSeen) {
      ga4FirstPageSeen = true;
      return;
    }
    window.gtag?.("event", "page_view", { page_path: path, page_location: window.location.href, page_title: document.title });
  },
  stop: disableGa,
};

/** Meta Pixel gets only what ad optimisation needs: page views and leads. */
const META_EVENTS: Readonly<Record<string, string>> = { generate_lead: "Lead" };
const metaSink: Sink = {
  name: "meta",
  category: "ads",
  product: "Meta Pixel",
  company: "Meta Platforms, Inc.",
  start: () => {
    if (window.fbq) return;
    window.fbq = createMetaStub();
    window._fbq ??= window.fbq;
    // No automatic events: the pixel would otherwise read button and form contents on its own.
    window.fbq("set", "autoConfig", false, metaPixel);
    window.fbq("init", metaPixel);
  },
  track: (event, params) => {
    const standard = META_EVENTS[event];
    if (standard) window.fbq?.("track", standard, { content_name: String(params.interest ?? "") });
  },
  page: () => window.fbq?.("track", "PageView"),
  stop: () => window.fbq?.("consent", "revoke"),
};

type PostHog = typeof import("posthog-js").default;
let posthogReady: Promise<PostHog> | null = null;
let loadedPostHog: PostHog | null = null;
function loadPostHog(): Promise<PostHog> {
  posthogReady ??= whenIdle()
    .then(() => import("posthog-js"))
    .then(({ default: posthog }) => {
      posthog.init(posthogKey, {
        api_host: posthogHost,
        capture_pageview: false, // sent manually so route changes are counted
        capture_pageleave: true,
        person_profiles: "identified_only", // anonymous visitors do not create billable profiles
        session_recording: { maskAllInputs: true },
      });
      // Left over from an earlier withdrawal; the visitor has granted it again.
      if (posthog.has_opted_out_capturing()) posthog.clear_opt_in_out_capturing();
      loadedPostHog = posthog;
      return posthog;
    });
  return posthogReady;
}
const posthogSink: Sink = {
  name: "posthog",
  category: "analytics",
  product: "PostHog",
  company: "PostHog Inc.",
  start: () => void loadPostHog(),
  track: (event, params) => void loadPostHog().then((ph) => ph.capture(event, params)),
  page: (path) => void loadPostHog().then((ph) => ph.capture("$pageview", { $current_url: window.location.origin + path })),
  stop: () => loadedPostHog?.opt_out_capturing(),
};

type Mixpanel = typeof import("mixpanel-browser").default;
let mixpanelReady: Promise<Mixpanel> | null = null;
let loadedMixpanel: Mixpanel | null = null;
function loadMixpanel(): Promise<Mixpanel> {
  mixpanelReady ??= whenIdle()
    .then(() => import("mixpanel-browser"))
    .then(({ default: mp }) => {
      mp.init(mixpanel, { track_pageview: false, persistence: "localStorage", ip: false });
      if (mp.has_opted_out_tracking()) mp.clear_opt_in_out_tracking();
      loadedMixpanel = mp;
      return mp;
    });
  return mixpanelReady;
}
const mixpanelSink: Sink = {
  name: "mixpanel",
  category: "analytics",
  product: "Mixpanel",
  company: "Mixpanel, Inc.",
  start: () => void loadMixpanel(),
  track: (event, params: EventParams) => void loadMixpanel().then((mp) => mp.track(event, params)),
  page: (path) => void loadMixpanel().then((mp) => mp.track("Page View", { path })),
  stop: () => loadedMixpanel?.opt_out_tracking(),
};

/** Sinks for the tools that have an ID configured. Whether they may run is up to consent (see index.ts). */
export const configuredSinks: readonly Sink[] = [
  gtm ? gtmSink : null,
  !gtm && ga4 ? ga4Sink : null,
  metaPixel ? metaSink : null,
  posthogKey ? posthogSink : null,
  mixpanel ? mixpanelSink : null,
].filter((sink): sink is Sink => sink !== null);
