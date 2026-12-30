export function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addMonths(dateStr, months) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCMonth(d.getUTCMonth() + Number(months || 0));
  return d.toISOString().slice(0, 10);
}

export function todayISO() {
  const now = new Date(Date.now() + 7 * 3600 * 1000);
  return now.toISOString().slice(0, 10);
}

export function calcHPL(hpht) {
  if (!hpht) return null;
  return addDays(hpht, 280);
}

export function calcUsiaKehamilanMinggu(hpht, refDate = todayISO()) {
  if (!hpht) return 0;
  const start = new Date(`${hpht}T00:00:00Z`).getTime();
  const end = new Date(`${refDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return Math.floor((end - start) / (7 * 86400 * 1000));
}

export function getKategoriK(usiaMinggu) {
  const w = Number(usiaMinggu || 0);
  if (w <= 12) return "K1";
  if (w <= 24) return "K2";
  if (w <= 28) return "K3";
  if (w <= 32) return "K4";
  if (w <= 36) return "K5";
  return "K6";
}

export function parseKMonitor(raw) {
  let obj = {};
  if (raw && typeof raw === "string") {
    try { obj = JSON.parse(raw); } catch { obj = {}; }
  } else if (raw && typeof raw === "object") {
    obj = raw;
  }
  return {
    K1: { done: Boolean(obj?.K1?.done), puskes: Boolean(obj?.K1?.puskes), lab: Boolean(obj?.K1?.lab), usg: Boolean(obj?.K1?.usg), tgl: obj?.K1?.tgl || "" },
    K2: { done: Boolean(obj?.K2?.done), tgl: obj?.K2?.tgl || "" },
    K3: { done: Boolean(obj?.K3?.done), tgl: obj?.K3?.tgl || "" },
    K4: { done: Boolean(obj?.K4?.done), tgl: obj?.K4?.tgl || "" },
    K5: { done: Boolean(obj?.K5?.done), puskes: Boolean(obj?.K5?.puskes), lab: Boolean(obj?.K5?.lab), usg: Boolean(obj?.K5?.usg), tgl: obj?.K5?.tgl || "" },
    K6: { done: Boolean(obj?.K6?.done), tgl: obj?.K6?.tgl || "" },
  };
}

export function calcUsiaBulan(tglLahir, refDate = todayISO()) {
  if (!tglLahir) return 0;
  const d1 = new Date(`${tglLahir}T00:00:00Z`);
  const d2 = new Date(`${refDate}T00:00:00Z`);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime()) || d2 < d1) return 0;
  let months = (d2.getUTCFullYear() - d1.getUTCFullYear()) * 12 + (d2.getUTCMonth() - d1.getUTCMonth());
  if (d2.getUTCDate() < d1.getUTCDate()) months -= 1;
  return Math.max(0, months);
}

export function detectRistiANC({ tensi_sistolik, tensi_diastolik, lila_cm, hb_gdl, hpl, refDate = todayISO() }) {
  const reasons = [];
  if ((Number(tensi_sistolik) >= 140) || (Number(tensi_diastolik) >= 90)) {
    reasons.push(`Hipertensi (${tensi_sistolik}/${tensi_diastolik})`);
  }
  if (lila_cm !== null && lila_cm !== undefined && lila_cm !== "" && Number(lila_cm) > 0 && Number(lila_cm) < 23.5) {
    reasons.push(`KEK (LILA ${lila_cm} cm < 23.5)`);
  }
  if (hb_gdl !== null && hb_gdl !== undefined && hb_gdl !== "" && Number(hb_gdl) > 0 && Number(hb_gdl) < 11) {
    reasons.push(`Anemia (Hb ${hb_gdl} g/dL < 11)`);
  }
  if (hpl && refDate > hpl) {
    reasons.push(`Lewat HPL (${hpl})`);
  }
  return {
    is_risti: reasons.length > 0 ? 1 : 0,
    alasan_risti: reasons.join("; "),
  };
}

export function generateJadwalKF(tglPersalinan) {
  return [
    { jenis_kf: "KF1", tgl_jadwal: addDays(tglPersalinan, 1) },
    { jenis_kf: "KF2", tgl_jadwal: addDays(tglPersalinan, 7) },
    { jenis_kf: "KF3", tgl_jadwal: addDays(tglPersalinan, 21) },
    { jenis_kf: "KF4", tgl_jadwal: addDays(tglPersalinan, 40) },
  ];
}

export const DEFAULT_MASTER_IMUNISASI = [
  { nama_vaksin: "HB0", fungsi: "Mencegah penularan Hepatitis B sejak bayi baru lahir (<24 jam)", usia_bulan: 0, urutan: 1 },
  { nama_vaksin: "BCG", fungsi: "Melindungi bayi dari penyakit Tuberkulosis (TBC) berat", usia_bulan: 1, urutan: 2 },
  { nama_vaksin: "Polio 1", fungsi: "Mencegah penyakit lumpuh layuh (Polio) dosis ke-1", usia_bulan: 1, urutan: 3 },
  { nama_vaksin: "DPT-HB-Hib 1", fungsi: "Mencegah Difteri, Pertusis, Tetanus, Hepatitis B & Hib dosis ke-1", usia_bulan: 2, urutan: 4 },
  { nama_vaksin: "Polio 2", fungsi: "Mencegah penyakit Polio dosis ke-2", usia_bulan: 2, urutan: 5 },
  { nama_vaksin: "PCV 1", fungsi: "Melindungi bayi dari infeksi paru-paru (Pneumonia) dosis ke-1", usia_bulan: 2, urutan: 6 },
  { nama_vaksin: "RV 1", fungsi: "Mencegah diare berat akibat Rotavirus dosis ke-1", usia_bulan: 2, urutan: 7 },
  { nama_vaksin: "DPT-HB-Hib 2", fungsi: "Mencegah Difteri, Pertusis, Tetanus, Hepatitis B & Hib dosis ke-2", usia_bulan: 3, urutan: 8 },
  { nama_vaksin: "Polio 3", fungsi: "Mencegah penyakit Polio dosis ke-3", usia_bulan: 3, urutan: 9 },
  { nama_vaksin: "PCV 2", fungsi: "Melindungi bayi dari Pneumonia dosis ke-2", usia_bulan: 3, urutan: 10 },
  { nama_vaksin: "RV 2", fungsi: "Mencegah diare berat akibat Rotavirus dosis ke-2", usia_bulan: 3, urutan: 11 },
  { nama_vaksin: "DPT-HB-Hib 3", fungsi: "Mencegah Difteri, Pertusis, Tetanus, Hepatitis B & Hib dosis ke-3", usia_bulan: 4, urutan: 12 },
  { nama_vaksin: "Polio 4", fungsi: "Mencegah penyakit Polio dosis ke-4", usia_bulan: 4, urutan: 13 },
  { nama_vaksin: "IPV", fungsi: "Imunisasi Polio suntik untuk kekebalan optimal", usia_bulan: 4, urutan: 14 },
  { nama_vaksin: "RV 3", fungsi: "Mencegah diare berat akibat Rotavirus dosis ke-3", usia_bulan: 4, urutan: 15 },
  { nama_vaksin: "Campak / MR", fungsi: "Mencegah penyakit Campak dan Rubella", usia_bulan: 9, urutan: 16 },
  { nama_vaksin: "PCV 3", fungsi: "Booster perlindungan Pneumonia pada usia 12 bulan", usia_bulan: 12, urutan: 17 },
  { nama_vaksin: "Boster DPT-HB-Hib", fungsi: "Imunisasi lanjutan penguat kekebalan DPT-HB-Hib", usia_bulan: 18, urutan: 18 },
  { nama_vaksin: "Boster Campak / MR", fungsi: "Imunisasi lanjutan penguat kekebalan Campak & Rubella", usia_bulan: 18, urutan: 19 },
];

export async function getMasterImunisasiForDesa(db, desaId) {
  try {
    if (desaId) {
      const own = await db.prepare(
        "SELECT id, desa_id, nama_vaksin, fungsi, usia_bulan, urutan FROM master_imunisasi WHERE desa_id = ? AND status_aktif = 1 ORDER BY usia_bulan ASC, urutan ASC, id ASC"
      ).bind(Number(desaId)).all();
      if (own.results && own.results.length > 0) return { is_custom: true, items: own.results };
    }
    const tpl = await db.prepare(
      "SELECT id, desa_id, nama_vaksin, fungsi, usia_bulan, urutan FROM master_imunisasi WHERE desa_id = 0 AND status_aktif = 1 ORDER BY usia_bulan ASC, urutan ASC, id ASC"
    ).all();
    if (tpl.results && tpl.results.length > 0) return { is_custom: false, items: tpl.results };
  } catch {}
  return { is_custom: false, items: DEFAULT_MASTER_IMUNISASI };
}

export async function buildJadwalImunisasiForAnak(db, desaId, tglLahir) {
  const { items } = await getMasterImunisasiForDesa(db, desaId);
  return items.map((m) => ({
    jenis_vaksin: m.nama_vaksin,
    fungsi: m.fungsi || "",
    usia_bulan: Number(m.usia_bulan || 0),
    tgl_jadwal: Number(m.usia_bulan || 0) === 0 ? tglLahir : addMonths(tglLahir, Number(m.usia_bulan || 0)),
  }));
}

export function generateJadwalImunisasi(tglLahir) {
  return DEFAULT_MASTER_IMUNISASI.map((m) => ({
    jenis_vaksin: m.nama_vaksin,
    fungsi: m.fungsi,
    usia_bulan: m.usia_bulan,
    tgl_jadwal: m.usia_bulan === 0 ? tglLahir : addMonths(tglLahir, m.usia_bulan),
  }));
}

export function evaluateGiziBalita({ usia_bulan, bb_kg, tb_cm, prev_bb_kg }) {
  let tren_bb = "Baru";
  if (prev_bb_kg !== null && prev_bb_kg !== undefined) {
    if (bb_kg > prev_bb_kg + 0.05) tren_bb = "Naik";
    else if (bb_kg < prev_bb_kg - 0.05) tren_bb = "Turun";
    else tren_bb = "Tetap";
  }
  const minBB = usia_bulan <= 12 ? 2.5 + usia_bulan * 0.42 : 7.5 + (usia_bulan - 12) * 0.14;
  const minTB = usia_bulan <= 12 ? 46.0 + usia_bulan * 2.0 : 70.0 + (usia_bulan - 12) * 0.62;
  let status_gizi = "Normal";
  let is_alert = 0;
  if (tb_cm < minTB && bb_kg < minBB) { status_gizi = "Gizi Kurang & Risiko Stunting"; is_alert = 1; }
  else if (tb_cm < minTB) { status_gizi = "Risiko Stunting (Pendek)"; is_alert = 1; }
  else if (bb_kg < minBB) { status_gizi = "Gizi Kurang (BB Kurang)"; is_alert = 1; }
  else if (tren_bb === "Turun") { status_gizi = "Waspada (BB Turun)"; is_alert = 1; }
  return { tren_bb, status_gizi, is_alert };
}

export async function generateNextKodeQR(db) {
  const row = await db.prepare("SELECT MAX(id) AS max_id FROM ibu").first();
  const nextNum = (Number(row?.max_id || 0) + 1);
  return `KIA-${String(nextNum).padStart(5, "0")}`;
}

export const detectRestiANC = detectRistiANC;
