import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { addDays, todayISO } from "../../_lib/clinical.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator"]);
  if (err) return err;

  const url = new URL(request.url);
  const today = todayISO();
  const plus14 = addDays(today, 14);
  const tahun = parseInt(url.searchParams.get("tahun") || today.slice(0, 4), 10);
  const bulan = parseInt(url.searchParams.get("bulan") || today.slice(5, 7), 10);
  const ym = `${tahun}-${String(bulan).padStart(2, "0")}`;

  const rekapDesa = await env.DB.prepare(`
    SELECT d.id, d.kode_desa, d.nama_desa, d.aktif, d.nama_bidan_pj, d.no_wa_bidan,
      (SELECT COUNT(*) FROM ibu i WHERE i.desa_id = d.id AND i.status_aktif = 1) AS total_ibu,
      (SELECT COUNT(*) FROM kehamilan k WHERE k.desa_id = d.id AND k.status_aktif = 1) AS ibu_hamil_aktif,
      (SELECT COUNT(*) FROM kehamilan k WHERE k.desa_id = d.id AND k.status_aktif = 1 AND (k.is_risti = 1 OR k.hpl <= ?)) AS ibu_risti,
      (SELECT COUNT(*) FROM persalinan p WHERE p.desa_id = d.id) AS total_persalinan,
      (SELECT COUNT(*) FROM anak a WHERE a.desa_id = d.id AND a.status_aktif = 1 AND substr(a.tgl_lahir, 1, 7) = ?) AS lahir_bulan_ini,
      (SELECT COUNT(*) FROM anak a WHERE a.desa_id = d.id AND a.status_aktif = 1) AS balita_aktif,
      (SELECT COUNT(*) FROM anak a WHERE a.desa_id = d.id AND a.status_aktif = 1 AND a.is_stunting_alert = 1) AS balita_alert_gizi,
      (SELECT COUNT(*) FROM keluhan_warga kw WHERE kw.desa_id = d.id AND kw.status != 'selesai' AND kw.tingkat = 'bahaya') AS keluhan_bahaya,
      (SELECT COUNT(*) FROM ibu i WHERE i.desa_id = d.id AND i.status_aktif = 1 AND i.status_meninggal = 1) AS ibu_meninggal,
      (SELECT COUNT(*) FROM anak a WHERE a.desa_id = d.id AND a.status_aktif = 1 AND a.status_meninggal = 1) AS balita_meninggal
    FROM desa d
    ORDER BY d.aktif DESC, d.nama_desa ASC
  `).bind(plus14, ym).all();

  const daftarRisti = await env.DB.prepare(`
    SELECT d.nama_desa, i.id AS ibu_id, i.kode_qr, i.nama_lengkap, i.dusun, i.tipe_kontak, i.no_wa,
           k.hpht, k.hpl, k.faktor_risti, k.is_risti
    FROM kehamilan k
    JOIN ibu i ON i.id = k.ibu_id
    JOIN desa d ON d.id = k.desa_id
    WHERE k.status_aktif = 1 AND i.status_aktif = 1 AND (k.is_risti = 1 OR k.hpl <= ?)
    ORDER BY d.nama_desa ASC, k.hpl ASC
    LIMIT 100
  `).bind(plus14).all();

  return jsonResponse({
    periode: ym,
    bulan,
    tahun,
    rekap_desa: rekapDesa.results || [],
    daftar_risti: daftarRisti.results || [],
  });
}
