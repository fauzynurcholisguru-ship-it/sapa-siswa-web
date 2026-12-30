import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { parseKMonitor } from "../../_lib/clinical.js";

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const kehamilanId = Number(body?.kehamilan_id);
  if (!kehamilanId || !body?.k_monitor) {
    return jsonResponse({ error: "kehamilan_id dan data k_monitor wajib diisi." }, 400);
  }

  const kehamilan = await env.DB.prepare("SELECT id, desa_id FROM kehamilan WHERE id = ?").bind(kehamilanId).first();
  if (!kehamilan) return jsonResponse({ error: "Data kehamilan tidak ditemukan." }, 404);

  if (data.session.role === "bidan_desa" && Number(kehamilan.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: "Pasien berada di luar wilayah desa Anda." }, 403);
  }

  const cleanMonitor = parseKMonitor(body.k_monitor);
  const statusTt = body.status_tt !== undefined ? (String(body.status_tt || "").trim() || null) : undefined;
  if (statusTt !== undefined) {
    await env.DB.prepare(
      "UPDATE kehamilan SET k_monitor_json = ?, status_tt = ?, updated_at = datetime('now') WHERE id = ?"
    ).bind(JSON.stringify(cleanMonitor), statusTt, kehamilanId).run();
  } else {
    await env.DB.prepare(
      "UPDATE kehamilan SET k_monitor_json = ?, updated_at = datetime('now') WHERE id = ?"
    ).bind(JSON.stringify(cleanMonitor), kehamilanId).run();
  }

  return jsonResponse({
    ok: true,
    k_monitor: cleanMonitor,
    message: "Monitor pemeriksaan K1–K6 berhasil disimpan.",
  });
}
