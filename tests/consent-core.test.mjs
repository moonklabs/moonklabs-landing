import assert from "node:assert/strict";
import { test } from "node:test";
import {
  consentSignals,
  cookieExpiries,
  effectiveConsent,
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

test("nothing is granted by default while the region is unknown or needs consent", () => {
  for (const region of ["pending", "optin"]) assert.deepEqual(effectiveConsent({}, region), { analytics: false, ads: false }, region);
});

test("outside the banner region both categories are on until turned off", () => {
  assert.deepEqual(effectiveConsent({}, "optout"), { analytics: true, ads: true });
});

test("a stored answer wins in every region", () => {
  assert.deepEqual(effectiveConsent({ analytics: true, ads: false }, "optin"), { analytics: true, ads: false });
  assert.deepEqual(effectiveConsent({ analytics: false, ads: false }, "optout"), { analytics: false, ads: false });
});

test("an earlier refusal is not overridden by a category that was not asked then", () => {
  // Stored by the banner that offered only statistics. Turning the pixel on must not reach these visitors.
  assert.deepEqual(effectiveConsent({ analytics: false }, "optout"), { analytics: false, ads: false });
  assert.deepEqual(effectiveConsent({ analytics: true }, "optout"), { analytics: true, ads: true });
});

test("turning measurement off deletes _ga and _fbp on the registrable domain", () => {
  const header = "_ga=1; _ga_ABC=2; _fbp=3; keep=4";
  for (const host of ["moonklabs.com", "www.moonklabs.com"]) {
    const writes = cookieExpiries(header, host, ["analytics", "ads"]);
    for (const name of ["_ga", "_ga_ABC", "_fbp"]) {
      assert.ok(writes.includes(`${name}=; Max-Age=0; path=/; domain=moonklabs.com`), `${host} ${name}`);
    }
    assert.ok(writes.every((write) => !write.startsWith("keep=")));
  }
});

test("only the revoked category's cookies are deleted", () => {
  const writes = cookieExpiries("_ga=1; _fbp=2", "moonklabs.com", ["ads"]);
  assert.ok(writes.length > 0 && writes.every((write) => write.startsWith("_fbp=")));
});
