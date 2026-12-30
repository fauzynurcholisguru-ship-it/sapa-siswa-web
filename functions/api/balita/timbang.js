import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { calcUsiaBulan, evaluateGiziBalita, todayISO } from "../../_lib/clinical.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu", "warga"]);
  if (err) return err;

  const url = new URL(request.url);
  const anakId = Number(url.searchParams.get("anak_id"));
  if (!anakId) return jsonResponse({ error: "anak_id wajib diisi." }, 400);

  const res = await env.DB.prepare(
    "SELECT * FROM penimbangan WHERE anak_id = ? ORDER BY tgl_timbang DESC, id DESC LIMIT 36"
  ).bind(anakId).all();

  return jsonResponse({ data: res.results || [] });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const anakId = Number(body?.anak_id);
  const bbKg = Number(body?.bb_kg);
  const tbCm = Number(body?.tb_cm);
  if (!anakId || !bbKg || !tbCm) {
    return jsonResponse({ error: "anak_id, Berat Badan (kg), dan Tinggi Badan (cm) wajib diisi." }, 400);
  }

  const anak = await env.DB.prepare("SELECT * FROM anak WHERE id = ? AND status_aktif = 1").bind(anakId).first();
  if (!anak) return jsonResponse({ error: "Data anak tidak ditemukan." }, 404);
  if ((data.session.role === "bidan_desa" || data.session.role === "kader_posyandu") && Number(anak.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: "Akses ditolak." }, 403);
  }

  const prev = await env.DB.prepare(
    "SELECT bb_kg FROM penimbangan WHERE anak_id = ? ORDER BY tgl_timbang DESC, id DESC LIMIT 1"
  ).bind(anakId).first();

  const tglTimbang = body.tgl_timbang || todayISO();
  const usiaBulan = calcUsiaBulan(anak.tgl_lahir, tglTimbang);
  const evalGizi = evaluateGiziBalita({
    usia_bulan: usiaBulan,
    bb_kg: bbKg,
    tb_cm: tbCm,
    prev_bb_kg: prev?.bb_kg ?? null,
  });

  const res = await env.DB.prepare(`
    INSERT INTO penimbangan (anak_id, desa_id, posyandu_id, tgl_timbang, usia_bulan, bb_kg, tb_cm, lk_cm, tren_bb, status_gizi, is_alert, vit_a, catatan, petugas_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    anakId,
    anak.desa_id,
    anak.posyandu_id || data.session.posyandu_id || null,
    tglTimbang,
    usiaBulan,
    bbKg,
    tbCm,
    body.lk_cm ? Number(body.lk_cm) : null,
    evalGizi.tren_bb,
    evalGizi.status_gizi,
    evalGizi.is_alert,
    body.vit_a ? 1 : 0,
    body.catatan || null,
    data.session.id
  ).run();

  await env.DB.prepare(`
    UPDATE anak
    SET status_gizi_terakhir = ?, tren_terakhir = ?, is_stunting_alert = ?, updated_at = datetime('now')
    WHERE id = ?
  `).bind(evalGizi.status_gizi, evalGizi.tren_bb, evalGizi.is_alert, anakId).run();

  return jsonResponse({
    ok: true,
    id: res.meta.last_row_id,
    ...evalGizi,
    usia_bulan: usiaBulan,
    message: evalGizi.is_alert
      ? `Penimbangan tercatat. PERHATIAN: ${evalGizi.status_gizi} (Tren: ${evalGizi.tren_bb}).`
      : `Penimbangan tercatat (${evalGizi.status_gizi}, Tren: ${evalGizi.tren_bb}).`,
  }, 201);
}
