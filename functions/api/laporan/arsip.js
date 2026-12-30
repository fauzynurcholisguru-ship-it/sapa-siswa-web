import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { calcUsiaBulan, calcUsiaKehamilanMinggu, todayISO } from "../../_lib/clinical.js";
import { resolveTenantDesaId } from "../../_lib/db.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa"]);
  if (err) return err;

  const url = new URL(request.url);
  const tahun = parseInt(url.searchParams.get("tahun") || todayISO().slice(0, 4), 10);
  const startDate = `${tahun}-01-01`;
  const endDate = `${tahun}-12-31`;
  const desaId = resolveTenantDesaId(data.session, url.searchParams.get("desa_id"));
  const today = todayISO();

  const whereDesaIbu = desaId ? "AND i.desa_id = ?" : "";
  const whereDesaOnly = desaId ? "AND desa_id = ?" : "";
  const pDesa = desaId ? [desaId] : [];

  const desaInfo = desaId
    ? await env.DB.prepare("SELECT id, nama_desa, nama_bidan_pj FROM desa WHERE id = ?").bind(desaId).first()
    : { id: null, nama_desa: "Semua_Desa", nama_bidan_pj: "Super Admin" };

  // 1. Ibu & Kehamilan pada tahun tersebut
  const ibuRes = await env.DB.prepare(`
    SELECT i.kode_qr, i.nik, i.nama_lengkap, i.tgl_lahir, i.nama_suami, d.nama_desa, p.nama_posyandu,
           i.dusun, i.rt, i.rw, i.gol_darah, i.tipe_kontak, i.no_wa, i.status_verifikasi, i.status_kia,
           i.status_meninggal, i.tgl_meninggal, i.alasan_meninggal,
           k.kehamilan_ke, k.hpht, k.hpl, k.is_risti, k.faktor_risti
    FROM ibu i
    JOIN desa d ON d.id = i.desa_id
    LEFT JOIN posyandu p ON p.id = i.posyandu_id
    LEFT JOIN kehamilan k ON k.ibu_id = i.id AND k.status_aktif = 1
    WHERE i.status_aktif = 1 ${whereDesaIbu}
      AND (substr(i.created_at, 1, 10) BETWEEN ? AND ? OR substr(COALESCE(k.hpht, ''), 1, 4) = ? OR substr(COALESCE(k.hpl, ''), 1, 4) = ?)
    ORDER BY d.nama_desa ASC, i.nama_lengkap ASC
  `).bind(...pDesa, startDate, endDate, String(tahun), String(tahun)).all();

  // 2. Pemeriksaan ANC dalam tahun arsip (1 Jan - 31 Des)
  const ancRes = await env.DB.prepare(`
    SELECT a.tgl_periksa, d.nama_desa, p.nama_posyandu, i.kode_qr, i.nik, i.nama_lengkap,
           a.usia_kehamilan_minggu, a.tensi_sistolik, a.tensi_diastolik, a.bb_kg, a.lila_cm,
           a.tfu_cm, a.djj_bpm, a.hb_gdl, a.tablet_fe, a.is_risti, a.alasan_risti, a.tindakan
    FROM anc a
    JOIN ibu i ON i.id = a.ibu_id
    JOIN desa d ON d.id = a.desa_id
    LEFT JOIN posyandu p ON p.id = i.posyandu_id
    WHERE a.tgl_periksa BETWEEN ? AND ? ${whereDesaIbu}
    ORDER BY a.tgl_periksa ASC
  `).bind(startDate, endDate, ...pDesa).all();

  // 3. Persalinan & Nifas dalam tahun arsip
  const persRes = await env.DB.prepare(`
    SELECT ps.tgl_persalinan, d.nama_desa, p.nama_posyandu, i.kode_qr, i.nik, i.nama_lengkap, i.no_wa,
           ps.cara_persalinan, ps.penolong, ps.tempat_persalinan, ps.keadaan_ibu, ps.komplikasi,
           (SELECT status_kunjungan FROM nifas n WHERE n.persalinan_id = ps.id AND n.jenis_kf = 'KF1' LIMIT 1) AS KF1,
           (SELECT status_kunjungan FROM nifas n WHERE n.persalinan_id = ps.id AND n.jenis_kf = 'KF2' LIMIT 1) AS KF2,
           (SELECT status_kunjungan FROM nifas n WHERE n.persalinan_id = ps.id AND n.jenis_kf = 'KF3' LIMIT 1) AS KF3,
           (SELECT status_kunjungan FROM nifas n WHERE n.persalinan_id = ps.id AND n.jenis_kf = 'KF4' LIMIT 1) AS KF4
    FROM persalinan ps
    JOIN ibu i ON i.id = ps.ibu_id
    JOIN desa d ON d.id = ps.desa_id
    LEFT JOIN posyandu p ON p.id = i.posyandu_id
    WHERE ps.tgl_persalinan BETWEEN ? AND ? ${whereDesaIbu}
    ORDER BY ps.tgl_persalinan ASC
  `).bind(startDate, endDate, ...pDesa).all();

  // 4. Data Bayi & Balita
  const anakRes = await env.DB.prepare(`
    SELECT d.nama_desa, p.nama_posyandu, i.kode_qr, i.nik AS nik_ibu, i.nama_lengkap AS nama_ibu, i.no_wa,
           a.nama_anak, a.jenis_kelamin, a.tgl_lahir, a.bb_lahir_kg, a.pb_lahir_cm,
           a.status_meninggal, a.tgl_meninggal, a.alasan_meninggal
    FROM anak a
    JOIN ibu i ON i.id = a.ibu_id
    JOIN desa d ON d.id = a.desa_id
    LEFT JOIN posyandu p ON p.id = a.posyandu_id
    WHERE a.status_aktif = 1 ${whereDesaIbu}
    ORDER BY d.nama_desa ASC, a.tgl_lahir DESC
  `).bind(...pDesa).all();

  // 5. Laporan Bulanan Posyandu 1 Tahun (Imunisasi, Kemandirian, Penimbangan)
  const lapPosRes = await env.DB.prepare(`
    SELECT lp.bulan, lp.tahun, lp.jenis, lp.data_json, d.nama_desa, p.nama_posyandu
    FROM laporan_posyandu lp
    JOIN desa d ON d.id = lp.desa_id
    JOIN posyandu p ON p.id = lp.posyandu_id
    WHERE lp.tahun = ? ${desaId ? "AND lp.desa_id = ?" : ""}
    ORDER BY lp.bulan ASC, d.nama_desa ASC, p.nama_posyandu ASC
  `).bind(tahun, ...pDesa).all();

  const imunisasiRows = [];
  const kemandirianRows = [];
  const penimbanganRows = [];
  const NAMA_BULAN = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];

  for (const r of lapPosRes.results || []) {
    let obj = {};
    try { obj = JSON.parse(r.data_json || "{}"); } catch {}
    const base = { Bulan: NAMA_BULAN[r.bulan - 1] || r.bulan, Tahun: r.tahun, Desa: r.nama_desa, Posyandu: r.nama_posyandu };
    if (r.jenis === "imunisasi") imunisasiRows.push({ ...base, ...obj });
    else if (r.jenis === "kemandirian") {
      const pct = (a, b) => (Number(b) > 0 ? Number(((Number(a) / Number(b)) * 100).toFixed(1)) : 0);
      kemandirianRows.push({
        ...base,
        ...obj,
        ds_persen: pct(obj.ds_ditimbang, obj.ds_sasaran),
        kia_persen: pct(obj.kia_pelayanan, obj.kia_sasaran),
        kb_persen: pct(obj.kb_pelayanan, obj.kb_sasaran),
        imun_persen: pct(obj.imun_pelaksanaan, obj.imun_sasaran),
      });
    } else if (r.jenis === "penimbangan") {
      penimbanganRows.push({ ...base, ...obj });
    }
  }

  const ibuMapped = (ibuRes.results || []).map((r) => ({
    ...r,
    usia_kehamilan_minggu: r.hpht ? calcUsiaKehamilanMinggu(r.hpht, today) : "",
    status_risti: r.is_risti ? "RISTI" : "Normal",
    status_meninggal: r.status_meninggal ? "Meninggal" : "Hidup",
  }));

  const anakMapped = (anakRes.results || []).map((r) => ({
    ...r,
    usia_bulan: calcUsiaBulan(r.tgl_lahir, today),
    status_meninggal: r.status_meninggal ? "Meninggal" : "Hidup",
  }));

  const ringkasan = [
    { Indikator: "Wilayah Arsip", Nilai: desaInfo?.nama_desa || "Semua Desa" },
    { Indikator: "Periode Arsip", Nilai: `1 Januari ${tahun} s/d 31 Desember ${tahun}` },
    { Indikator: "Total Ibu Tercatat", Nilai: ibuMapped.length },
    { Indikator: "Total Pemeriksaan ANC", Nilai: (ancRes.results || []).length },
    { Indikator: "Total Persalinan", Nilai: (persRes.results || []).length },
    { Indikator: "Total Data Bayi & Balita", Nilai: anakMapped.length },
    { Indikator: "Entri Laporan Imunisasi Posyandu", Nilai: imunisasiRows.length },
    { Indikator: "Entri Laporan Indikator Kemandirian", Nilai: kemandirianRows.length },
    { Indikator: "Entri Laporan Penimbangan Posyandu", Nilai: penimbanganRows.length },
  ];

  return jsonResponse({
    tahun,
    wilayah: (desaInfo?.nama_desa || "Semua_Desa").replace(/\s+/g, "_"),
    ringkasan,
    ibu_hamil_kehamilan: ibuMapped,
    pemeriksaan_anc: ancRes.results || [],
    persalinan_nifas: persRes.results || [],
    data_bayi_balita: anakMapped,
    rekap_imunisasi: imunisasiRows,
    rekap_kemandirian: kemandirianRows,
    rekap_penimbangan: penimbanganRows,
  });
}
