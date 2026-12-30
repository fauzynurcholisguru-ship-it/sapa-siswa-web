import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { calcUsiaKehamilanMinggu, detectRestiANC, todayISO } from "../../_lib/clinical.js";
import { resolveTenantDesaId } from "../../_lib/db.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const url = new URL(request.url);
  const ibuId = url.searchParams.get("ibu_id");
  const desaId = resolveTenantDesaId(data.session, url.searchParams.get("desa_id"));

  let sql = `
    SELECT a.*, i.nama_lengkap, i.kode_qr, i.dusun
    FROM anc a
    JOIN ibu i ON i.id = a.ibu_id
    WHERE 1=1
  `;
  const params = [];
  if (ibuId) { sql += " AND a.ibu_id = ?"; params.push(Number(ibuId)); }
  if (desaId) { sql += " AND a.desa_id = ?"; params.push(desaId); }
  sql += " ORDER BY a.tgl_periksa DESC, a.id DESC LIMIT 100";

  const res = await env.DB.prepare(sql).bind(...params).all();
  return jsonResponse({ data: res.results || [] });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const kehamilanId = Number(body?.kehamilan_id);
  if (!kehamilanId) return jsonResponse({ error: "kehamilan_id wajib diisi." }, 400);

  const kehamilan = await env.DB.prepare("SELECT * FROM kehamilan WHERE id = ? AND status_aktif = 1")
    .bind(kehamilanId).first();
  if (!kehamilan) return jsonResponse({ error: "Data kehamilan aktif tidak ditemukan." }, 404);

  if (data.session.role === "bidan_desa" && Number(kehamilan.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: "Pasien berada di luar desa Anda." }, 403);
  }

  const tglPeriksa = body.tgl_periksa || todayISO();
  const ukMinggu = calcUsiaKehamilanMinggu(kehamilan.hpht, tglPeriksa);
  const risti = detectRestiANC({
    tensi_sistolik: body.tensi_sistolik,
    tensi_diastolik: body.tensi_diastolik,
    lila_cm: body.lila_cm,
    hb_gdl: body.hb_gdl,
    hpl: kehamilan.hpl,
    refDate: tglPeriksa,
  });

  const res = await env.DB.prepare(`
    INSERT INTO anc (
      kehamilan_id, ibu_id, desa_id, tgl_periksa, usia_kehamilan_minggu,
      tensi_sistolik, tensi_diastolik, bb_kg, lila_cm, tfu_cm, presentasi_janin, djj_bpm, status_tt, hb_gdl, tes_kehamilan, hasil_triple_e, gds_mgdl, usg_dokter, skrining_jiwa,
      tablet_fe, keluhan_anc, tindakan, is_risti, alasan_risti, jadwal_kontrol_berikutnya, petugas_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    kehamilanId,
    kehamilan.ibu_id,
    kehamilan.desa_id,
    tglPeriksa,
    ukMinggu,
    body.tensi_sistolik ? Number(body.tensi_sistolik) : null,
    body.tensi_diastolik ? Number(body.tensi_diastolik) : null,
    body.bb_kg ? Number(body.bb_kg) : null,
    body.lila_cm ? Number(body.lila_cm) : null,
    body.tfu_cm ? Number(body.tfu_cm) : null,
    body.presentasi_janin || null,
    body.djj_bpm ? Number(body.djj_bpm) : null,
    body.status_tt || null,
    body.hb_gdl ? Number(body.hb_gdl) : null,
    body.tes_kehamilan || null,
    body.hasil_triple_e || null,
    body.gds_mgdl ? Number(body.gds_mgdl) : null,
    body.usg_dokter || null,
    body.skrining_jiwa || null,
    body.tablet_fe ? Number(body.tablet_fe) : 0,
    body.keluhan_anc || null,
    body.tindakan || null,
    risti.is_risti,
    risti.alasan_risti || null,
    body.jadwal_kontrol_berikutnya || null,
    data.session.id
  ).run();

  await env.DB.prepare(`
    UPDATE kehamilan
    SET is_risti = ?,
        status_tt = COALESCE(?, status_tt),
        faktor_risti = CASE WHEN ? = 1 THEN ? ELSE faktor_risti END,
        jadwal_kontrol_berikutnya = COALESCE(?, jadwal_kontrol_berikutnya),
        updated_at = datetime('now')
    WHERE id = ?
  `).bind(risti.is_risti, body.status_tt || null, risti.is_risti, risti.alasan_risti || null, body.jadwal_kontrol_berikutnya || null, kehamilanId).run();

  return jsonResponse({
    ok: true,
    id: res.meta.last_row_id,
    is_risti: risti.is_risti,
    alasan_risti: risti.alasan_risti,
    message: risti.is_risti
      ? `ANC tersimpan. PERINGATAN RISIKO TINGGI: ${risti.alasan_risti}`
      : "Pemeriksaan ANC berhasil disimpan (Kondisi Normal).",
  }, 201);
}

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const ancId = Number(body?.id);
  if (!ancId) return jsonResponse({ error: "ID pemeriksaan ANC tidak valid." }, 400);

  const existing = await env.DB.prepare("SELECT * FROM anc WHERE id = ?").bind(ancId).first();
  if (!existing) return jsonResponse({ error: "Data pemeriksaan ANC tidak ditemukan." }, 404);

  if (data.session.role === "bidan_desa" && Number(existing.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: "Akses ditolak untuk pasien di luar desa Anda." }, 403);
  }

  const kehamilan = await env.DB.prepare("SELECT * FROM kehamilan WHERE id = ?").bind(existing.kehamilan_id).first();

  const tglPeriksa = body.tgl_periksa || existing.tgl_periksa || todayISO();
  const ukMinggu = kehamilan?.hpht
    ? calcUsiaKehamilanMinggu(kehamilan.hpht, tglPeriksa)
    : existing.usia_kehamilan_minggu;

  const toNumOrNull = (val) => (val === "" || val === null || val === undefined ? null : Number(val));
  const tensiSistolik = toNumOrNull(body.tensi_sistolik);
  const tensiDiastolik = toNumOrNull(body.tensi_diastolik);
  const bbKg = toNumOrNull(body.bb_kg);
  const lilaCm = toNumOrNull(body.lila_cm);
  const tfuCm = toNumOrNull(body.tfu_cm);
  const djjBpm = toNumOrNull(body.djj_bpm);
  const hbGdl = toNumOrNull(body.hb_gdl);
  const tabletFe = body.tablet_fe === "" || body.tablet_fe === null || body.tablet_fe === undefined ? 0 : Number(body.tablet_fe);
  const jadwalKontrol = body.jadwal_kontrol_berikutnya || null;

  const risti = detectRestiANC({
    tensi_sistolik: tensiSistolik,
    tensi_diastolik: tensiDiastolik,
    lila_cm: lilaCm,
    hb_gdl: hbGdl,
    hpl: kehamilan?.hpl || null,
    refDate: tglPeriksa,
  });

  await env.DB.prepare(`
    UPDATE anc
    SET tgl_periksa = ?,
        usia_kehamilan_minggu = ?,
        tensi_sistolik = ?,
        tensi_diastolik = ?,
        bb_kg = ?,
        lila_cm = ?,
        tfu_cm = ?,
        presentasi_janin = ?,
        djj_bpm = ?,
        status_tt = ?,
        hb_gdl = ?,
        tes_kehamilan = ?,
        hasil_triple_e = ?,
        gds_mgdl = ?,
        usg_dokter = ?,
        skrining_jiwa = ?,
        tablet_fe = ?,
        keluhan_anc = ?,
        tindakan = ?,
        is_risti = ?,
        alasan_risti = ?,
        jadwal_kontrol_berikutnya = ?,
        petugas_id = ?
    WHERE id = ?
  `).bind(
    tglPeriksa,
    ukMinggu,
    tensiSistolik,
    tensiDiastolik,
    bbKg,
    lilaCm,
    tfuCm,
    body.presentasi_janin !== undefined ? (body.presentasi_janin || null) : existing.presentasi_janin,
    djjBpm,
    body.status_tt !== undefined ? (body.status_tt || null) : existing.status_tt,
    hbGdl,
    body.tes_kehamilan !== undefined ? (body.tes_kehamilan || null) : existing.tes_kehamilan,
    body.hasil_triple_e !== undefined ? (body.hasil_triple_e || null) : existing.hasil_triple_e,
    body.gds_mgdl !== undefined ? toNumOrNull(body.gds_mgdl) : existing.gds_mgdl,
    body.usg_dokter !== undefined ? (body.usg_dokter || null) : existing.usg_dokter,
    body.skrining_jiwa !== undefined ? (body.skrining_jiwa || null) : existing.skrining_jiwa,
    tabletFe,
    body.keluhan_anc || null,
    body.tindakan || null,
    risti.is_risti,
    risti.alasan_risti || null,
    jadwalKontrol,
    data.session.id,
    ancId
  ).run();

  // Sinkronkan ulang status RESTI & jadwal kontrol pada kehamilan dari ANC terbaru
  const latestAnc = await env.DB.prepare(
    "SELECT is_risti, alasan_risti, jadwal_kontrol_berikutnya, status_tt FROM anc WHERE kehamilan_id = ? ORDER BY tgl_periksa DESC, id DESC LIMIT 1"
  ).bind(existing.kehamilan_id).first();

  if (latestAnc) {
    await env.DB.prepare(`
      UPDATE kehamilan
      SET is_risti = ?,
          status_tt = COALESCE(?, status_tt),
          faktor_risti = ?,
          jadwal_kontrol_berikutnya = COALESCE(?, jadwal_kontrol_berikutnya),
          updated_at = datetime('now')
      WHERE id = ?
    `).bind(
      latestAnc.is_risti,
      latestAnc.status_tt || null,
      latestAnc.is_risti ? (latestAnc.alasan_risti || null) : null,
      latestAnc.jadwal_kontrol_berikutnya || null,
      existing.kehamilan_id
    ).run();
  }

  return jsonResponse({
    ok: true,
    id: ancId,
    is_risti: risti.is_risti,
    alasan_risti: risti.alasan_risti,
    message: risti.is_risti
      ? `Data ANC diperbarui. PERINGATAN RISIKO TINGGI: ${risti.alasan_risti}`
      : "Data pemeriksaan ANC berhasil diperbarui (Kondisi Normal).",
  });
}
