/**
 * The visitor's country, as Cloudflare saw the connection. moonklabs.com is a static site served by AWS, so it
 * asks here to decide who is shown the consent banner. Nothing from the request is read except the country and
 * the origin, nothing is stored, and the answer is never cached: it differs per visitor.
 */
export interface GeoEnv {
  readonly ALLOWED_ORIGINS?: string;
}

export function handleGeo(request: Request, env: GeoEnv): Response {
  const origin = request.headers.get("origin");
  const allowed = (env.ALLOWED_ORIGINS ?? "").split(",").map((value) => value.trim());
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    Vary: "Origin",
    ...(origin && allowed.includes(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
  };
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  const country = (request as Request & { cf?: { country?: unknown } }).cf?.country;
  return new Response(JSON.stringify({ country: typeof country === "string" ? country : null }), { status: 200, headers });
}
