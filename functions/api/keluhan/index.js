import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { resolveTenantDesaId } from "../../_lib/db.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "warga"]);
  if (err) return err;

  const url = new URL(request.url);
  if (data.session.role === "warga") {
    const res = await env.DB.prepare(
      "SELECT * FROM keluhan_warga WHERE ibu_id = ? ORDER BY created_at DESC LIMIT 30"
    ).bind(data.session.ibu_id).all();
    return jsonResponse({ data: res.results || [] });
  }

  const desaId = resolveTenantDesaId(data.session, url.searchParams.get("desa_id"));
  const status = url.searchParams.get("status") || "";
  const where = [];
  const params = [];
  if (desaId) { where.push("kw.desa_id = ?"); params.push(desaId); }
  if (status) { where.push("kw.status = ?"); params.push(status); }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const res = await env.DB.prepare(`
    SELECT kw.*, i.nama_lengkap, i.kode_qr, i.dusun, i.tipe_kontak, i.no_wa, i.nama_pemilik_wa
    FROM keluhan_warga kw
    JOIN ibu i ON i.id = kw.ibu_id
    ${whereSql}
    ORDER BY CASE kw.tingkat WHEN 'bahaya' THEN 1 WHEN 'sedang' THEN 2 ELSE 3 END, kw.created_at DESC
    LIMIT 100
  `).bind(...params).all();

  return jsonResponse({ data: res.results || [] });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["warga", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const ibuId = data.session.role === "warga" ? Number(data.session.ibu_id) : Number(body?.ibu_id);
  const isi = String(body?.isi_keluhan || "").trim();
  if (!ibuId || !isi) return jsonResponse({ error: "Isi keluhan wajib diisi." }, 400);

  const ibu = await env.DB.prepare("SELECT id, desa_id FROM ibu WHERE id = ?").bind(ibuId).first();
  if (!ibu) return jsonResponse({ error: "Data ibu tidak ditemukan." }, 404);

  const tingkat = ["ringan", "sedang", "bahaya"].includes(body.tingkat) ? body.tingkat : "sedang";
  const res = await env.DB.prepare(`
    INSERT INTO keluhan_warga (ibu_id, desa_id, kategori, tingkat, isi_keluhan, status)
    VALUES (?, ?, ?, ?, ?, 'baru')
  `).bind(ibu.id, ibu.desa_id, body.kategori || "Kehamilan", tingkat, isi).run();

  return jsonResponse({
    ok: true,
    id: res.meta.last_row_id,
    message: tingkat === "bahaya"
      ? "Laporan BAHAYA telah masuk ke Radar Merah Bidan Desa! Jika gawat darurat, segera hubungi Bidan/Puskesmas."
      : "Laporan keluhan berhasil dikirim ke Bidan Desa.",
  }, 201);
}

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!id) return jsonResponse({ error: "ID keluhan wajib diisi." }, 400);

  const status = ["baru", "ditindaklanjuti", "selesai"].includes(body.status) ? body.status : "selesai";
  await env.DB.prepare(`
    UPDATE keluhan_warga
    SET status = ?, balasan_bidan = COALESCE(?, balasan_bidan), ditangani_oleh = ?, updated_at = datetime('now')
    WHERE id = ?
  `).bind(status, body.balasan_bidan || null, data.session.id, id).run();

  return jsonResponse({ ok: true, message: "Tindak lanjut keluhan berhasil disimpan." });
}
