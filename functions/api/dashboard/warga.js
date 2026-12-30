import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { buildJadwalImunisasiForAnak, calcUsiaBulan, calcUsiaKehamilanMinggu, getKategoriK, parseKMonitor, todayISO } from "../../_lib/clinical.js";

export async function onRequestGet({ data, env }) {
  const err = requireRoles(data.session, ["warga"]);
  if (err) return err;

  const ibuId = Number(data.session.ibu_id);
  const today = todayISO();

  const ibu = await env.DB.prepare(`
    SELECT i.*, d.nama_desa, d.nama_bidan_pj, d.no_wa_bidan, p.nama_posyandu, p.jadwal_rutin, p.nama_kader_pj, p.no_wa_kader
    FROM ibu i JOIN desa d ON d.id = i.desa_id LEFT JOIN posyandu p ON p.id = i.posyandu_id WHERE i.id = ?
  `).bind(ibuId).first();
  if (!ibu) return jsonResponse({ error: "Profil warga tidak ditemukan." }, 404);

  const kehamilanAktif = await env.DB.prepare("SELECT * FROM kehamilan WHERE ibu_id = ? AND status_aktif = 1 ORDER BY id DESC LIMIT 1").bind(ibuId).first();
  const ancTerakhir = await env.DB.prepare("SELECT * FROM anc WHERE ibu_id = ? ORDER BY tgl_periksa DESC LIMIT 5").bind(ibuId).all();
  const nifas = await env.DB.prepare("SELECT * FROM nifas WHERE ibu_id = ? ORDER BY tgl_jadwal ASC").bind(ibuId).all();
  const anakRes = await env.DB.prepare("SELECT * FROM anak WHERE ibu_id = ? AND status_aktif = 1 ORDER BY tgl_lahir DESC").bind(ibuId).all();

  const anakList = [];
  for (const a of anakRes.results || []) {
    let im = await env.DB.prepare("SELECT * FROM imunisasi WHERE anak_id = ? ORDER BY COALESCE(usia_bulan, 0) ASC, tgl_jadwal ASC").bind(a.id).all();
    if (!im.results || im.results.length === 0) {
      const jadwal = await buildJadwalImunisasiForAnak(env.DB, a.desa_id, a.tgl_lahir);
      if (jadwal.length > 0) {
        await env.DB.batch(
          jadwal.map((j) =>
            env.DB.prepare("INSERT INTO imunisasi (anak_id, desa_id, jenis_vaksin, fungsi, usia_bulan, tgl_jadwal, status) VALUES (?, ?, ?, ?, ?, ?, 'belum')")
              .bind(a.id, a.desa_id, j.jenis_vaksin, j.fungsi, j.usia_bulan, j.tgl_jadwal)
          )
        );
        im = await env.DB.prepare("SELECT * FROM imunisasi WHERE anak_id = ? ORDER BY COALESCE(usia_bulan, 0) ASC, tgl_jadwal ASC").bind(a.id).all();
      }
    }
    const pb = await env.DB.prepare("SELECT * FROM penimbangan WHERE anak_id = ? ORDER BY tgl_timbang DESC LIMIT 6").bind(a.id).all();
    anakList.push({ ...a, usia_bulan: calcUsiaBulan(a.tgl_lahir, today), imunisasi: im.results || [], penimbangan: pb.results || [] });
  }

  const keluhan = await env.DB.prepare("SELECT * FROM keluhan_warga WHERE ibu_id = ? ORDER BY created_at DESC LIMIT 10").bind(ibuId).all();

  let kehamilanMapped = null;
  if (kehamilanAktif) {
    const uk = calcUsiaKehamilanMinggu(kehamilanAktif.hpht, today);
    kehamilanMapped = { ...kehamilanAktif, usia_kehamilan_minggu: uk, kategori_k: getKategoriK(uk), k_monitor: parseKMonitor(kehamilanAktif.k_monitor_json) };
  }

  return jsonResponse({ today, ibu, kehamilan_aktif: kehamilanMapped, anc: ancTerakhir.results || [], nifas: nifas.results || [], anak: anakList, keluhan: keluhan.results || [] });
}
