import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { todayISO } from "../../_lib/clinical.js";
import { resolveTenantDesaId } from "../../_lib/db.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa"]);
  if (err) return err;

  const url = new URL(request.url);
  const desaId = resolveTenantDesaId(data.session, url.searchParams.get("desa_id"));
  const status = url.searchParams.get("status") || "";

  const where = [];
  const params = [];
  if (desaId) { where.push("n.desa_id = ?"); params.push(desaId); }
  if (status) { where.push("n.status_kunjungan = ?"); params.push(status); }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const res = await env.DB.prepare(`
    SELECT n.*, i.nama_lengkap, i.kode_qr, i.dusun, i.tipe_kontak, i.no_wa, i.nama_pemilik_wa,
           d.nama_desa, p.tgl_persalinan
    FROM nifas n
    JOIN ibu i ON i.id = n.ibu_id
    JOIN desa d ON d.id = n.desa_id
    JOIN persalinan p ON p.id = n.persalinan_id
    ${whereSql}
    ORDER BY LOWER(i.nama_lengkap) ASC, n.tgl_jadwal ASC
    LIMIT 100
  `).bind(...params).all();

  return jsonResponse({ data: res.results || [] });
}

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!id) return jsonResponse({ error: "ID kunjungan nifas wajib diisi." }, 400);

  const row = await env.DB.prepare("SELECT * FROM nifas WHERE id = ?").bind(id).first();
  if (!row) return jsonResponse({ error: "Data nifas tidak ditemukan." }, 404);
  if (data.session.role === "bidan_desa" && Number(row.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: "Akses ditolak." }, 403);
  }

  const isRisti = (Number(body.tensi_sistolik) >= 140 || Number(body.tensi_diastolik) >= 90 || Number(body.suhu_c) >= 38 || body.pendarahan === "Banyak") ? 1 : 0;

  await env.DB.prepare(`
    UPDATE nifas
    SET tgl_kunjungan = ?,
        tensi_sistolik = ?,
        tensi_diastolik = ?,
        suhu_c = ?,
        pendarahan = ?,
        asi_eksklusif = ?,
        vit_a_nifas = ?,
        status_kunjungan = 'selesai',
        is_risti = ?,
        catatan = ?,
        petugas_id = ?
    WHERE id = ?
  `).bind(
    body.tgl_kunjungan || todayISO(),
    body.tensi_sistolik ? Number(body.tensi_sistolik) : null,
    body.tensi_diastolik ? Number(body.tensi_diastolik) : null,
    body.suhu_c ? Number(body.suhu_c) : null,
    body.pendarahan || "Normal",
    body.asi_eksklusif ? 1 : 0,
    body.vit_a_nifas ? 1 : 0,
    isRisti,
    body.catatan || null,
    data.session.id,
    id
  ).run();

  // Jika KF4 selesai, status ibu otomatis menjadi pasca_nifas
  if (row.jenis_kf === "KF4") {
    await env.DB.prepare("UPDATE ibu SET status_kia = 'pasca_nifas', updated_at = datetime('now') WHERE id = ?")
      .bind(row.ibu_id).run();
  }

  return jsonResponse({ ok: true, is_risti: isRisti, message: `Kunjungan ${row.jenis_kf} berhasil dicatat.` });
}
