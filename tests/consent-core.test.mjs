import assert from "node:assert/strict";
import { test } from "node:test";
import {
  consentSignals,
  decideAll,
  isDecisionNeeded,
  isMeasurementCookie,
  limitToConfigured,
  parseConsent,
  revokedCategories,
  serializeConsent,
} from "../src/lib/analytics/consent-core.ts";

test("nothing stored means nothing decided", () => {
  assert.deepEqual(parseConsent(null), {});
});

test("broken, foreign or old values are treated as undecided", () => {
  for (const raw of ["{", "null", '"yes"', '{"analytics":true}', '{"v":0,"analytics":true}', '{"v":1,"analytics":"true"}']) {
    assert.deepEqual(parseConsent(raw), {}, raw);
  }
});

test("a saved choice is read back as it was", () => {
  const choice = { analytics: true, ads: false };
  assert.deepEqual(parseConsent(serializeConsent(choice)), choice);
});

test("a decision is needed only for a configured category without an answer", () => {
  assert.equal(isDecisionNeeded({}, []), false);
  assert.equal(isDecisionNeeded({}, ["analytics"]), true);
  assert.equal(isDecisionNeeded({ analytics: false }, ["analytics"]), false);
  // Adding an ad tool later asks again instead of assuming the earlier answer covers it.
  assert.equal(isDecisionNeeded({ analytics: true }, ["analytics", "ads"]), true);
});

test("accept or refuse all answers only the configured categories", () => {
  assert.deepEqual(decideAll(["analytics"], true), { analytics: true });
  assert.deepEqual(decideAll(["analytics", "ads"], false), { analytics: false, ads: false });
});

test("only a granted category that is no longer granted counts as withdrawn", () => {
  assert.deepEqual(revokedCategories({}, { analytics: false }), []);
  assert.deepEqual(revokedCategories({ analytics: true }, { analytics: true, ads: true }), []);
  assert.deepEqual(revokedCategories({ analytics: true, ads: true }, { analytics: true, ads: false }), ["ads"]);
  assert.deepEqual(revokedCategories({ analytics: true, ads: true }, {}), ["analytics", "ads"]);
});

test("ad signals stay denied when only analytics is granted", () => {
  assert.deepEqual(consentSignals({ analytics: true, ads: false }), {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
});

test("measurement cookies are matched per category and other cookies are left alone", () => {
  for (const name of ["_ga", "_ga_3NNJJR8PK0", "_gid", "_gat_UA"]) assert.equal(isMeasurementCookie(name, "analytics"), true, name);
  for (const name of ["_fbp", "_fbc", "_gcl_au"]) assert.equal(isMeasurementCookie(name, "ads"), true, name);
  assert.equal(isMeasurementCookie("_fbp", "analytics"), false);
  assert.equal(isMeasurementCookie("_ga", "ads"), false);
  assert.equal(isMeasurementCookie("session", "analytics"), false);
});

test("a grant for a category with no tool is not used", () => {
  const saved = { analytics: true, ads: true };
  assert.deepEqual(limitToConfigured(saved, ["analytics"]), { analytics: true });
  assert.equal(consentSignals(limitToConfigured(saved, ["analytics"])).ad_storage, "denied");
  assert.deepEqual(limitToConfigured(saved, ["analytics", "ads"]), saved);
});
