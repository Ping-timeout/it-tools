const CACHE_TTL_SECONDS = 31536000; // 1 year (immutable)
const NOT_FOUND_TTL_SECONDS = 60;

export async function onRequestGet(context) {
  const { request, params, env, waitUntil } = context;
  const segments = params.path;
  const relPath = Array.isArray(segments) ? segments.join("/") : segments;

  if (!relPath) {
    return env.ASSETS.fetch(request);
  }

  const key = `assets/${relPath}`;
  const cache = caches.default;
  const url = new URL(request.url);
  url.search = "";
  const cacheKey = new Request(url.toString(), { method: "GET" });

  let response = await cache.match(cacheKey);

  if (!response) {
    const object = await env.R2_BUCKET.get(key);

    if (!object) {
      // Cache negative misses briefly only if not a static asset fallback
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status === 404) {
        const miss = new Response("Not found", {
          status: 404,
          headers: { "Cache-Control": `public, max-age=${NOT_FOUND_TTL_SECONDS}` },
        });
        waitUntil(cache.put(cacheKey, miss.clone()));
        return miss;
      }
      return assetResponse;
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    if (key.endsWith(".wasm") && !headers.has("content-type")) {
      headers.set("content-type", "application/wasm");
    }
    if (typeof object.size === "number") {
      headers.set("content-length", String(object.size));
    }
    headers.set("cache-control", `public, max-age=${CACHE_TTL_SECONDS}, immutable`);

    response = new Response(object.body, { status: 200, headers });
    waitUntil(cache.put(cacheKey, response.clone()));
  }

  const ifNoneMatch = request.headers.get("if-none-match");
  const etag = response.headers.get("etag");
  if (ifNoneMatch && etag && ifNoneMatch === etag) {
    return new Response(null, { status: 304, headers: response.headers });
  }

  return response;
}

export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
