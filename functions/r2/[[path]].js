export async function onRequestGet({ params, env }) {
  const segments = params.path;
  const key = Array.isArray(segments) ? segments.join("/") : segments;
  if (!key) {
    return new Response("Not found", { status: 404 });
  }

  const object = await env.R2_BUCKET.get(key);
  if (!object) {
    return new Response("Not found", { status: 404 });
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
