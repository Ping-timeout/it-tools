export async function onRequestGet({ request, params, env }) {
  const segments = params.path;
  const relPath = Array.isArray(segments) ? segments.join("/") : segments;
  if (!relPath) {
    return env.ASSETS.fetch(request);
  }

  const key = `assets/${relPath}`;
  const object = await env.R2_BUCKET.get(key);

  if (!object) {
    // Normal static assets (JS, CSS, small WASM files) live in Pages assets
    return env.ASSETS.fetch(request);
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  if (key.endsWith(".wasm") && !headers.has("content-type")) {
    headers.set("content-type", "application/wasm");
  }
  headers.set("cache-control", "public, max-age=31536000, immutable");

  return new Response(object.body, { headers });
}
