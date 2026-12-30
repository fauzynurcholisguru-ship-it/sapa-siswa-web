import { getSessionFromRequest, jsonResponse } from "./_lib/auth.js";

export async function onRequest(context) {
  const { request, env, next } = context;

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
      },
    });
  }

  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/")) {
    context.data.session = await getSessionFromRequest(request, env);
    try {
      const response = await next();
      const newHeaders = new Headers(response.headers);
      newHeaders.set("X-Content-Type-Options", "nosniff");
      newHeaders.set("X-Frame-Options", "SAMEORIGIN");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: newHeaders,
      });
    } catch (err) {
      console.error("API Error:", err);
      return jsonResponse(
        { error: "Terjadi kesalahan pada server.", detail: err?.message || String(err) },
        500
      );
    }
  }

  return next();
}
