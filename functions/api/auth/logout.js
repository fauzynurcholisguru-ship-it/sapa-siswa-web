import { clearSessionCookie, jsonResponse } from "../../_lib/auth.js";

export async function onRequestPost({ request }) {
  return jsonResponse(
    { ok: true, message: "Berhasil keluar." },
    200,
    { "Set-Cookie": clearSessionCookie(request) }
  );
}
