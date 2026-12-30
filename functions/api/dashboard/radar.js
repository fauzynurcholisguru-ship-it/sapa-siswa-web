import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { addDays, calcUsiaBulan, calcUsiaKehamilanMinggu, getKategoriK, parseKMonitor, todayISO } from "../../_lib/clinical.js";
import { resolveTenantDesaId } from "../../_lib/db.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const url = new URL(request.url);
  const desaId = resolveTenantDesaId(data.session, url.searchParams.get("desa_id"));
  const posyanduId = data.session.role === "kader_posyandu"
    ? Number(data.session.posyandu_id || 0)
    : Number(url.searchParams.get("posyandu_id") || 0);
  const kategoriKFilter = (url.searchParams.get("kategori_k") || "").toUpperCase();
  const statusFilter = (url.searchParams.get("status_filter") || "all").toLowerCase();

  const today = todayISO();
  const plus7 = addDays(today, 7);
  const plus14 = addDays(today, 14);

  const filters = ["i.status_meninggal = 0"];
  const scopeParams = [];
  if (desaId) { filters.push("i.desa_id = ?"); scopeParams.push(desaId); }
  if (posyanduId) { filters.push("i.posyandu_id = ?"); scopeParams.push(posyanduId); }
  const scopeSql = `AND ${filters.join(" AND ")}`;

  const balitaFilters = [];
  const balitaParams = [];
  if (desaId) { balitaFilters.push("a.desa_id = ?"); balitaParams.push(desaId); }
  if (posyanduId) { balitaFilters.push("a.posyandu_id = ?"); balitaParams.push(posyanduId); }
  const balitaScopeSql = balitaFilters.length ? `AND ${balitaFilters.join(" AND ")}` : "";

  const allBumilRes = await env.DB.prepare(`
    SELECT i.id AS ibu_id, i.kode_qr, i.nama_lengkap, i.dusun, i.rt, i.posyandu_id, i.status_verifikasi,
           i.tipe_kontak, i.no_wa, i.nama_pemilik_wa,
           p.nama_posyandu, p.nama_kader_pj, p.no_wa_kader,
           k.id AS kehamilan_id, k.hpht, k.hpl, k.is_risti, k.faktor_risti, k.k_monitor_json, k.jadwal_kontrol_berikutnya
    FROM kehamilan k
    JOIN ibu i ON i.id = k.ibu_id
    LEFT JOIN posyandu p ON p.id = i.posyandu_id
    WHERE k.status_aktif = 1 AND i.status_aktif = 1 ${scopeSql}
    ORDER BY k.hpl ASC
  `).bind(...scopeParams).all();

  const allBumil = (allBumilRes.results || []).map((r) => {
    const uk = calcUsiaKehamilanMinggu(r.hpht, today);
    const katK = getKategoriK(uk);
    const km = parseKMonitor(r.k_monitor_json);
    const isResti = Number(r.is_risti) === 1 || (r.hpl && r.hpl <= plus14);
    return { ...r, usia_kehamilan_minggu: uk, kategori_k: katK, k_monitor: km, is_resti_efektif: isResti ? 1 : 0 };
  });

  const chart_k = { K1: 0, K2: 0, K3: 0, K4: 0, K5: 0, K6: 0 };
  let restiCount = 0, amanCount = 0;
  let k1Total = 0, k1Lengkap = 0, k5Total = 0, k5Lengkap = 0;

  for (const b of allBumil) {
    if (chart_k[b.kategori_k] !== undefined) chart_k[b.kategori_k]++;
    if (b.is_resti_efektif) restiCount++; else amanCount++;
    if (b.kategori_k === "K1") { k1Total++; if (b.k_monitor.K1.puskes && b.k_monitor.K1.lab && b.k_monitor.K1.usg) k1Lengkap++; }
    if (b.kategori_k === "K5") { k5Total++; if (b.k_monitor.K5.puskes && b.k_monitor.K5.lab && b.k_monitor.K5.usg) k5Lengkap++; }
  }

  let filteredBumil = allBumil;
  if (kategoriKFilter) filteredBumil = filteredBumil.filter((b) => b.kategori_k === kategoriKFilter);
  if (statusFilter === "resti") filteredBumil = filteredBumil.filter((b) => b.is_resti_efektif === 1);
  else if (statusFilter === "menunggu") filteredBumil = filteredBumil.filter((b) => b.status_verifikasi === "menunggu");

  const currentYM = today.slice(0, 7);
  const kpiVerif = await env.DB.prepare(`SELECT COUNT(*) AS c FROM ibu i WHERE i.status_aktif = 1 AND i.status_verifikasi = 'menunggu' ${scopeSql}`).bind(...scopeParams).first();
  const kpiBalita = await env.DB.prepare(`SELECT COUNT(*) AS c, SUM(CASE WHEN a.status_meninggal = 1 THEN 1 ELSE 0 END) AS meninggal FROM anak a WHERE a.status_aktif = 1 ${balitaScopeSql}`).bind(...balitaParams).first();
  const kpiLahir = await env.DB.prepare(`SELECT COUNT(*) AS c FROM anak a WHERE a.status_aktif = 1 AND substr(a.tgl_lahir, 1, 7) = ? ${balitaScopeSql}`).bind(currentYM, ...balitaParams).first();

  const balitaChartRes = await env.DB.prepare(`
    SELECT a.tgl_lahir, a.jenis_kelamin, a.is_stunting_alert
    FROM anak a
    WHERE a.status_aktif = 1 AND a.status_meninggal = 0 ${balitaScopeSql}
  `).bind(...balitaParams).all();
  const chartBalitaUmur = { u0_5: 0, u6_11: 0, u12_23: 0, u24_59: 0, u60_plus: 0 };
  const chartBalitaJk = { L: 0, P: 0 };
  const chartBalitaGizi = { normal: 0, pantauan: 0 };
  for (const b of balitaChartRes.results || []) {
    const u = calcUsiaBulan(b.tgl_lahir, today);
    if (u <= 5) chartBalitaUmur.u0_5++;
    else if (u <= 11) chartBalitaUmur.u6_11++;
    else if (u <= 23) chartBalitaUmur.u12_23++;
    else if (u <= 59) chartBalitaUmur.u24_59++;
    else chartBalitaUmur.u60_plus++;
    if (b.jenis_kelamin === "P") chartBalitaJk.P++;
    else chartBalitaJk.L++;
    if (Number(b.is_stunting_alert) === 1) chartBalitaGizi.pantauan++;
    else chartBalitaGizi.normal++;
  }

  const keluhanRows = await env.DB.prepare(`
    SELECT kw.*, i.nama_lengkap, i.kode_qr, i.dusun, i.tipe_kontak, i.no_wa, i.nama_pemilik_wa, p.nama_kader_pj, p.no_wa_kader
    FROM keluhan_warga kw JOIN ibu i ON i.id = kw.ibu_id LEFT JOIN posyandu p ON p.id = i.posyandu_id
    WHERE kw.status != 'selesai' ${scopeSql}
    ORDER BY CASE kw.tingkat WHEN 'bahaya' THEN 1 WHEN 'sedang' THEN 2 ELSE 3 END, kw.created_at DESC LIMIT 30
  `).bind(...scopeParams).all();

  const nifasRows = await env.DB.prepare(`
    SELECT i.id AS ibu_id, i.kode_qr, i.nama_lengkap, i.dusun, i.posyandu_id, i.tipe_kontak, i.no_wa, i.nama_pemilik_wa,
           p.nama_posyandu, p.nama_kader_pj, p.no_wa_kader,
           n.id AS nifas_id, n.tgl_jadwal AS tgl_jatuh_tempo, ('Nifas ' || n.jenis_kf) AS jenis_jadwal
    FROM nifas n JOIN ibu i ON i.id = n.ibu_id LEFT JOIN posyandu p ON p.id = i.posyandu_id
    WHERE n.status_kunjungan = 'terjadwal' AND n.tgl_jadwal <= ? ${scopeSql}
    ORDER BY n.tgl_jadwal ASC LIMIT 50
  `).bind(plus7, ...scopeParams).all();

  const imunRows = await env.DB.prepare(`
    SELECT im.id AS imunisasi_id, im.jenis_vaksin, im.fungsi, im.usia_bulan, im.tgl_jadwal AS tgl_jatuh_tempo,
           a.id AS anak_id, a.nama_anak,
           i.id AS ibu_id, i.kode_qr, i.nama_lengkap, i.dusun, i.posyandu_id, i.tipe_kontak, i.no_wa, i.nama_pemilik_wa,
           p.nama_posyandu, p.nama_kader_pj, p.no_wa_kader
    FROM imunisasi im JOIN anak a ON a.id = im.anak_id JOIN ibu i ON i.id = a.ibu_id LEFT JOIN posyandu p ON p.id = i.posyandu_id
    WHERE im.status = 'belum' AND a.status_aktif = 1 AND a.status_meninggal = 0 AND im.tgl_jadwal <= ? ${scopeSql}
    ORDER BY im.tgl_jadwal ASC LIMIT 30
  `).bind(plus7, ...scopeParams).all();

  const kontrolRows = filteredBumil
    .filter((b) => b.jadwal_kontrol_berikutnya && b.jadwal_kontrol_berikutnya <= plus7)
    .map((b) => ({
      ibu_id: b.ibu_id, kode_qr: b.kode_qr, nama_lengkap: b.nama_lengkap, dusun: b.dusun,
      posyandu_id: b.posyandu_id, tipe_kontak: b.tipe_kontak, no_wa: b.no_wa, nama_pemilik_wa: b.nama_pemilik_wa,
      nama_posyandu: b.nama_posyandu, nama_kader_pj: b.nama_kader_pj, no_wa_kader: b.no_wa_kader,
      tgl_jatuh_tempo: b.jadwal_kontrol_berikutnya, jenis_jadwal: `Kontrol ANC (${b.kategori_k})`,
    }));

  const zonaKuning = [...kontrolRows, ...(nifasRows.results || [])].sort((a, b) => (a.tgl_jatuh_tempo || "").localeCompare(b.tgl_jatuh_tempo || ""));

  const titipMap = new Map();
  for (const item of zonaKuning) {
    if (item.tipe_kontak === "kader") {
      const key = item.posyandu_id || `dusun:${item.dusun || "Umum"}`;
      if (!titipMap.has(key)) {
        titipMap.set(key, {
          posyandu_id: item.posyandu_id, nama_posyandu: item.nama_posyandu || item.dusun || "Wilayah Umum",
          dusun: item.dusun || "-", nama_kader_pj: item.nama_kader_pj || "Kader Posyandu", no_wa_kader: item.no_wa_kader || "",
          daftar_warga: [],
        });
      }
      titipMap.get(key).daftar_warga.push({ nama_lengkap: item.nama_lengkap, kode_qr: item.kode_qr, jenis_jadwal: item.jenis_jadwal, tgl_jatuh_tempo: item.tgl_jatuh_tempo });
    }
  }

  return jsonResponse({
    today,
    kpi: {
      ibu_hamil_aktif: allBumil.length, ibu_resti: restiCount, ibu_risti: restiCount,
      menunggu_verifikasi: Number(kpiVerif?.c || 0), balita_aktif: Number(kpiBalita?.c || 0), balita_meninggal: Number(kpiBalita?.meninggal || 0),
      lahir_bulan_ini: Number(kpiLahir?.c || 0), bulan_ini: currentYM,
    },
    charts: {
      kategori_k: chart_k,
      kondisi: { aman: amanCount, resti: restiCount },
      k1_k5: { k1_total: k1Total, k1_lengkap: k1Lengkap, k5_total: k5Total, k5_lengkap: k5Lengkap },
      balita: {
        kelompok_umur: chartBalitaUmur,
        jk: chartBalitaJk,
        gizi: chartBalitaGizi,
        total: (balitaChartRes.results || []).length,
      },
    },
    filtered_bumil: filteredBumil.slice(0, 50),
    zona_merah: { risti_hpl: filteredBumil.filter((b) => b.is_resti_efektif === 1).slice(0, 50), keluhan: keluhanRows.results || [] },
    zona_kuning: zonaKuning,
    imunisasi_jatuh_tempo: imunRows.results || [],
    titip_pesan_kader: Array.from(titipMap.values()),
  });
}
