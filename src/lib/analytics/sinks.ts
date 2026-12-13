import { analyticsIds } from "@/app/site-config";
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
    { queue: [] as unknown[][], loaded: true, version: "2.0", disablePushState: true },
  );
  fbq.push = fbq;
  return fbq;
}

/**
 * Queue stubs are created eagerly so events fired before a tool's script arrives are not lost;
 * the scripts themselves load lazily (see components/Analytics.tsx) and drain these queues.
 */
let initialised = false;
export function initQueues(): void {
  if (initialised) return;
  initialised = true;
  window.dataLayer ??= [];
  if (gtm) window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  if (!gtm && ga4) {
    // gtag must push the `arguments` object itself, not an array.
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments as unknown as Record<string, unknown>);
    };
    window.gtag("js", new Date());
    window.gtag("config", ga4);
  }
  if (metaPixel && !window.fbq) {
    window.fbq = createMetaStub();
    window._fbq ??= window.fbq;
    window.fbq("init", metaPixel);
  }
}

let gtmFirstPageSeen = false;

/** GTM: one dataLayer event per call. GA4, ads tags etc. are wired inside the container. */
const gtmSink: Sink = {
  name: "gtm",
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
};

let ga4FirstPageSeen = false;

/** Direct GA4 via gtag. Only used when there is no GTM container. */
const ga4Sink: Sink = {
  name: "ga4",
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
};

/** Meta Pixel gets only what ad optimisation needs: page views and leads. */
const META_EVENTS: Readonly<Record<string, string>> = { generate_lead: "Lead" };
const metaSink: Sink = {
  name: "meta",
  track: (event, params) => {
    const standard = META_EVENTS[event];
    if (standard) window.fbq?.("track", standard, { content_name: String(params.interest ?? "") });
  },
  page: () => window.fbq?.("track", "PageView"),
};

type PostHog = typeof import("posthog-js").default;
let posthogReady: Promise<PostHog> | null = null;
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
      return posthog;
    });
  return posthogReady;
}
const posthogSink: Sink = {
  name: "posthog",
  track: (event, params) => void loadPostHog().then((ph) => ph.capture(event, params)),
  page: (path) => void loadPostHog().then((ph) => ph.capture("$pageview", { $current_url: window.location.origin + path })),
};

type Mixpanel = typeof import("mixpanel-browser").default;
let mixpanelReady: Promise<Mixpanel> | null = null;
function loadMixpanel(): Promise<Mixpanel> {
  mixpanelReady ??= whenIdle()
    .then(() => import("mixpanel-browser"))
    .then(({ default: mp }) => {
      mp.init(mixpanel, { track_pageview: false, persistence: "localStorage", ip: false });
      return mp;
    });
  return mixpanelReady;
}
const mixpanelSink: Sink = {
  name: "mixpanel",
  track: (event, params: EventParams) => void loadMixpanel().then((mp) => mp.track(event, params)),
  page: (path) => void loadMixpanel().then((mp) => mp.track("Page View", { path })),
};

/** Sinks for the tools that have an ID configured. */
export const activeSinks: readonly Sink[] = [
  gtm ? gtmSink : null,
  !gtm && ga4 ? ga4Sink : null,
  metaPixel ? metaSink : null,
  posthogKey ? posthogSink : null,
  mixpanel ? mixpanelSink : null,
].filter((sink): sink is Sink => sink !== null);
