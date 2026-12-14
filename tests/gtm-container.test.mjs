import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const { container, tag, trigger } = JSON.parse(read("gtm/moonklabs-web-container.json")).containerVersion;

test("every GA4 tag waits for statistics consent", () => {
  for (const item of tag) {
    assert.equal(item.consentSettings.consentStatus, "NEEDED", item.name);
    assert.deepEqual(item.consentSettings.consentType.list.map((entry) => entry.value), ["analytics_storage"], item.name);
  }
});

test("the container holds GA4 only: the pixel is loaded by the site, or leads would be counted twice", () => {
  assert.deepEqual([...new Set(tag.map((item) => item.type))].sort(), ["gaawe", "googtag"]);
  assert.doesNotMatch(read("gtm/moonklabs-web-container.json"), /fbq|facebook/i);
});

test("page views after the first are sent by one tag, on route_change", () => {
  const routeTrigger = trigger.find((item) => item.customEventFilter[0].parameter[1].value === "route_change");
  const onRoute = tag.filter((item) => item.firingTriggerId.includes(routeTrigger.triggerId));
  assert.equal(onRoute.length, 1);
  assert.ok(!trigger.some((item) => item.type === "HISTORY_CHANGE"));
});

test("there is a trigger for every event the site pushes", () => {
  const filters = trigger.map((item) => item.customEventFilter[0]);
  for (const event of ["route_change", "generate_lead", "contact_form_start", "form_error", "outbound_click"]) {
    const matches = filters.filter((f) => new RegExp(f.type === "EQUALS" ? `^${f.parameter[1].value}$` : f.parameter[1].value).test(event));
    assert.equal(matches.length, 1, event);
  }
});

test("the production deploy uses the container this file is for", () => {
  assert.match(read(".github/workflows/deploy-amplify.yml"), new RegExp(`\\|\\| '${container.publicId}'`));
});
