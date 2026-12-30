import { jsonResponse } from "../_lib/auth.js";

export async function onRequestGet({ env }) {
  const desa = await env.DB.prepare("SELECT COUNT(*) as total, SUM(aktif) as aktif FROM desa").first();
  const sa = await env.DB.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'super_admin' AND status_aktif = 1").first();
  return jsonResponse({
    status: "ok",
    app: env.APP_NAME || "SAHABAT BUNDA",
    turnstile_site_key: env.TURNSTILE_SITE_KEY || "1x00000000000000000000AA",
    desa_total: Number(desa?.total || 0),
    desa_aktif: Number(desa?.aktif || 0),
    needs_superadmin_setup: Number(sa?.c || 0) === 0,
  });
}
