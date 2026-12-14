import { describe, expect, it } from "vitest";
import worker from "../src/index";

const env = { ALLOWED_ORIGINS: "https://moonklabs.com, https://www.moonklabs.com" };

function request(country: string | undefined, init: { method?: string; origin?: string; url?: string } = {}): Request {
  const headers = new Headers(init.origin ? { Origin: init.origin } : {});
  const req = new Request(init.url ?? "https://contact.moonklabs.com/geo", { method: init.method ?? "GET", headers });
  if (country) Object.defineProperty(req, "cf", { value: { country } });
  return req;
}

describe("GET /geo", () => {
  it("answers with the country Cloudflare saw, never cached", async () => {
    const res = await worker.fetch(request("KR", { origin: "https://moonklabs.com" }), env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ country: "KR" });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("access-control-allow-origin")).toBe("https://moonklabs.com");
  });

  it("answers null when the country is unknown", async () => {
    const res = await worker.fetch(request(undefined), env);
    expect(await res.json()).toEqual({ country: null });
  });

  it("ignores anything a caller puts in the address", async () => {
    const res = await worker.fetch(request("KR", { url: "https://contact.moonklabs.com/geo?country=DE" }), env);
    expect(await res.json()).toEqual({ country: "KR" });
  });

  it("lets only our own sites read the answer", async () => {
    const res = await worker.fetch(request("KR", { origin: "https://example.com" }), env);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("accepts GET only", async () => {
    const res = await worker.fetch(request("KR", { method: "POST" }), env);
    expect(res.status).toBe(405);
  });
});
