import assert from "node:assert/strict";
import { test } from "node:test";
import { BANNER_COUNTRIES, fetchRegion, regionFor } from "../src/lib/analytics/region.ts";

test("the banner covers the EU 27, Iceland, Liechtenstein, Norway, the UK and Switzerland", () => {
  assert.equal(BANNER_COUNTRIES.length, 43);
  assert.equal(new Set(BANNER_COUNTRIES).size, 43);
  for (const code of BANNER_COUNTRIES) assert.equal(regionFor(code), "optin", code);
});

test("the banner covers European territories that have their own country code", () => {
  for (const code of ["RE", "GP", "MQ", "GF", "YT", "MF", "AX", "GI", "JE", "GG", "IM"]) assert.equal(regionFor(code), "optin", code);
});

test("other countries measure by default", () => {
  for (const code of ["KR", "US", "JP", "CN", "BR"]) assert.equal(regionFor(code), "optout", code);
});

test("an unknown country gets the banner", () => {
  for (const code of [null, undefined, "", "XX", "T1", "kr", "KOR", 82]) assert.equal(regionFor(code), "optin", String(code));
});

const answering = (status, body) => async () => new Response(body, { status });

test("the looked-up country decides the region", async () => {
  assert.equal(await fetchRegion("/geo", answering(200, '{"country":"KR"}')), "optout");
  assert.equal(await fetchRegion("/geo", answering(200, '{"country":"DE"}')), "optin");
});

test("a failed lookup gets the banner", async () => {
  assert.equal(await fetchRegion("/geo", answering(404, '{"country":"KR"}')), "optin");
  assert.equal(await fetchRegion("/geo", answering(200, "not json")), "optin");
  assert.equal(await fetchRegion("/geo", async () => Promise.reject(new Error("blocked"))), "optin");
});

test("a lookup that never answers is given up on and gets the banner", async () => {
  const hanging = (_url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  assert.equal(await fetchRegion("/geo", hanging, 20), "optin");
});

test("the lookup sends no cookies and is never answered from a cache", async () => {
  let seen;
  await fetchRegion("/geo", async (_url, init) => ((seen = init), new Response('{"country":"KR"}')));
  assert.equal(seen.credentials, "omit");
  assert.equal(seen.cache, "no-store");
});
