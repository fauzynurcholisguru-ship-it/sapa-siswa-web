import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { calcUsiaBulan, calcUsiaKehamilanMinggu, todayISO } from "../../_lib/clinical.js";
import { resolveTenantDesaId } from "../../_lib/db.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa"]);
  if (err) return err;

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") || "bidan_pws"; // bidan_pws | koordinator | full_backup
  const bulan = url.searchParams.get("bulan") || todayISO().slice(5, 7);
  const tahun = url.searchParams.get("tahun") || todayISO().slice(0, 4);
  const ym = `${tahun}-${String(bulan).padStart(2, "0")}`;
  const desaId = resolveTenantDesaId(data.session, url.searchParams.get("desa_id"));
  const today = todayISO();

  if (mode === "koordinator") {
    const errK = requireRoles(data.session, ["super_admin", "bidan_koordinator"]);
    if (errK) return errK;

    const rekap10 = await env.DB.prepare(`
      SELECT d.kode_desa, d.nama_desa, CASE WHEN d.aktif = 1 THEN 'Aktif' ELSE 'Belum Aktif' END AS status_desa,
             d.nama_bidan_pj, d.no_wa_bidan,
             (SELECT COUNT(*) FROM kehamilan k WHERE k.desa_id = d.id AND k.status_aktif = 1) AS ibu_hamil_aktif,
             (SELECT COUNT(*) FROM kehamilan k WHERE k.desa_id = d.id AND k.status_aktif = 1 AND k.is_risti = 1) AS ibu_risti,
             (SELECT COUNT(*) FROM anc a WHERE a.desa_id = d.id AND substr(a.tgl_periksa, 1, 7) = ?) AS kunjungan_anc_bulan_ini,
             (SELECT COUNT(*) FROM persalinan p WHERE p.desa_id = d.id AND substr(p.tgl_persalinan, 1, 7) = ?) AS persalinan_bulan_ini,
             (SELECT COUNT(*) FROM anak an WHERE an.desa_id = d.id AND an.status_aktif = 1) AS total_balita,
             (SELECT COUNT(*) FROM anak an WHERE an.desa_id = d.id AND an.status_aktif = 1 AND an.is_stunting_alert = 1) AS balita_alert_gizi
      FROM desa d ORDER BY d.nama_desa ASC
    `).bind(ym, ym).all();

    const ristiKec = await env.DB.prepare(`
      SELECT d.nama_desa, i.kode_qr, i.nik, i.nama_lengkap, i.dusun, i.rt, i.rw,
             i.tipe_kontak, i.no_wa, i.nama_pemilik_wa, k.hpht, k.hpl, k.faktor_risti
      FROM kehamilan k
      JOIN ibu i ON i.id = k.ibu_id
      JOIN desa d ON d.id = k.desa_id
      WHERE k.status_aktif = 1 AND i.status_aktif = 1 AND k.is_risti = 1
      ORDER BY d.nama_desa ASC, k.hpl ASC
    `).all();

    return jsonResponse({
      wilayah: "Kecamatan_Beber",
      periode: ym,
      rekap_10_desa: rekap10.results || [],
      daftar_risti_kecamatan: ristiKec.results || [],
    });
  }

  // Mode bidan_pws atau full_backup (terkunci 1 desa jika bidan_desa)
  const whereDesa = desaId ? "AND i.desa_id = ?" : "";
  const whereDesaA = desaId ? "AND a.desa_id = ?" : "";
  const params = desaId ? [desaId] : [];

  const desaInfo = desaId
    ? await env.DB.prepare("SELECT nama_desa FROM desa WHERE id = ?").bind(desaId).first()
    : { nama_desa: "Kecamatan_Beber" };

  const ibuHamil = await env.DB.prepare(`
    SELECT i.kode_qr, i.nik, i.nama_lengkap, i.tgl_lahir, i.nama_suami, d.nama_desa, p.nama_posyandu,
           i.dusun, i.rt, i.rw, i.gol_darah, i.tipe_kontak, i.no_wa, i.nama_pemilik_wa,
           k.kehamilan_ke, k.hpht, k.hpl, k.is_risti, k.faktor_risti, k.jadwal_kontrol_berikutnya,
           (SELECT tensi_sistolik || '/' || tensi_diastolik FROM anc a WHERE a.kehamilan_id = k.id ORDER BY a.tgl_periksa DESC LIMIT 1) AS tensi_terakhir,
           (SELECT lila_cm FROM anc a WHERE a.kehamilan_id = k.id ORDER BY a.tgl_periksa DESC LIMIT 1) AS lila_terakhir,
           (SELECT hb_gdl FROM anc a WHERE a.kehamilan_id = k.id ORDER BY a.tgl_periksa DESC LIMIT 1) AS hb_terakhir
    FROM kehamilan k
    JOIN ibu i ON i.id = k.ibu_id
    JOIN desa d ON d.id = i.desa_id
    LEFT JOIN posyandu p ON p.id = i.posyandu_id
    WHERE k.status_aktif = 1 AND i.status_aktif = 1 ${whereDesa}
    ORDER BY k.is_risti DESC, k.hpl ASC
  `).bind(...params).all();

  const persalinanNifas = await env.DB.prepare(`
    SELECT i.kode_qr, i.nik, i.nama_lengkap, d.nama_desa, i.dusun, i.no_wa,
           ps.tgl_persalinan, ps.cara_persalinan, ps.penolong, ps.tempat_persalinan, ps.keadaan_ibu,
           (SELECT status_kunjungan FROM nifas n WHERE n.persalinan_id = ps.id AND n.jenis_kf = 'KF1' LIMIT 1) AS KF1,
           (SELECT status_kunjungan FROM nifas n WHERE n.persalinan_id = ps.id AND n.jenis_kf = 'KF2' LIMIT 1) AS KF2,
           (SELECT status_kunjungan FROM nifas n WHERE n.persalinan_id = ps.id AND n.jenis_kf = 'KF3' LIMIT 1) AS KF3,
           (SELECT status_kunjungan FROM nifas n WHERE n.persalinan_id = ps.id AND n.jenis_kf = 'KF4' LIMIT 1) AS KF4
    FROM persalinan ps
    JOIN ibu i ON i.id = ps.ibu_id
    JOIN desa d ON d.id = ps.desa_id
    WHERE 1=1 ${whereDesa}
    ORDER BY ps.tgl_persalinan DESC
  `).bind(...params).all();

  const balitaGizi = await env.DB.prepare(`
    SELECT i.kode_qr, i.nik AS nik_ibu, i.nama_lengkap AS nama_ibu, i.no_wa, d.nama_desa, p.nama_posyandu,
           a.nama_anak, a.jenis_kelamin, a.tgl_lahir, a.bb_lahir_kg, a.pb_lahir_cm,
           a.status_gizi_terakhir, a.tren_terakhir,
           (SELECT bb_kg FROM penimbangan pb WHERE pb.anak_id = a.id ORDER BY pb.tgl_timbang DESC LIMIT 1) AS bb_terakhir,
           (SELECT tb_cm FROM penimbangan pb WHERE pb.anak_id = a.id ORDER BY pb.tgl_timbang DESC LIMIT 1) AS tb_terakhir,
           (SELECT lk_cm FROM penimbangan pb WHERE pb.anak_id = a.id ORDER BY pb.tgl_timbang DESC LIMIT 1) AS lk_terakhir,
           (SELECT tgl_timbang FROM penimbangan pb WHERE pb.anak_id = a.id ORDER BY pb.tgl_timbang DESC LIMIT 1) AS tgl_timbang_terakhir,
           (SELECT COUNT(*) FROM imunisasi im WHERE im.anak_id = a.id AND im.status = 'sudah') AS imunisasi_selesai
    FROM anak a
    JOIN ibu i ON i.id = a.ibu_id
    JOIN desa d ON d.id = a.desa_id
    LEFT JOIN posyandu p ON p.id = a.posyandu_id
    WHERE a.status_aktif = 1 ${whereDesaA}
    ORDER BY a.is_stunting_alert DESC, a.tgl_lahir DESC
  `).bind(...params).all();

  const ibuHamilMapped = (ibuHamil.results || []).map((r) => ({
    ...r,
    usia_kehamilan_minggu: calcUsiaKehamilanMinggu(r.hpht, today),
    status_risti: r.is_risti ? "RESTI" : "Normal",
  }));

  const balitaMapped = (balitaGizi.results || []).map((r) => ({
    ...r,
    usia_bulan: calcUsiaBulan(r.tgl_lahir, today),
  }));

  const ringkasan = [
    { Indikator: "Wilayah", Nilai: desaInfo?.nama_desa || "Kecamatan Beber" },
    { Indikator: "Periode Laporan", Nilai: ym },
    { Indikator: "Total Ibu Hamil Aktif", Nilai: ibuHamilMapped.length },
    { Indikator: "Ibu Hamil Risiko Tinggi (Resti)", Nilai: ibuHamilMapped.filter((x) => x.is_risti).length },
    { Indikator: "Total Persalinan Tercatat", Nilai: (persalinanNifas.results || []).length },
    { Indikator: "Total Balita Aktif (0-5 Thn)", Nilai: balitaMapped.length },
    { Indikator: "Balita Peringatan Dini Gizi/Stunting", Nilai: balitaMapped.filter((x) => x.status_gizi_terakhir !== "Normal").length },
  ];

  const payload = {
    wilayah: (desaInfo?.nama_desa || "Kecamatan_Beber").replace(/\s+/g, "_"),
    periode: ym,
    ringkasan_pws: ringkasan,
    ibu_hamil_aktif: ibuHamilMapped,
    persalinan_nifas: persalinanNifas.results || [],
    balita_gizi_imunisasi: balitaMapped,
  };

  if (mode === "full_backup") {
    const semuaIbu = await env.DB.prepare(
      `SELECT i.* FROM ibu i WHERE i.status_aktif = 1 ${whereDesa} ORDER BY i.id ASC`
    ).bind(...params).all();
    payload.semua_ibu = semuaIbu.results || [];
  }

  return jsonResponse(payload);
}
