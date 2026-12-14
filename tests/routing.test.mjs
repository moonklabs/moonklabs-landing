import assert from "node:assert/strict";
import { test } from "node:test";
import { createPageReporter, loadersFor } from "../src/lib/analytics/routing.ts";

const GA4 = "G-TEST";
const GTM = "GTM-TEST";

test("GA4 has exactly one path: the GTM container when there is one, else gtag", () => {
  assert.deepEqual(loadersFor({ gtm: GTM, ga4: GA4, metaPixel: "" }), { gtm: true, gtag: false, pixel: false });
  assert.deepEqual(loadersFor({ gtm: "", ga4: GA4, metaPixel: "" }), { gtm: false, gtag: true, pixel: false });
});

test("an empty ID loads no script", () => {
  assert.deepEqual(loadersFor({ gtm: "", ga4: "", metaPixel: "" }), { gtm: false, gtag: false, pixel: false });
  assert.deepEqual(loadersFor({ gtm: GTM, ga4: "", metaPixel: "123456" }), { gtm: true, gtag: false, pixel: true });
});

test("page_view once per screen: the first screen is left to the tag, later ones are reported once", () => {
  const sent = [];
  const report = createPageReporter((path) => sent.push(path));
  for (const path of ["/", "/contact/", "/company/"]) report(path);
  assert.deepEqual(sent, ["/contact/", "/company/"]);
});
