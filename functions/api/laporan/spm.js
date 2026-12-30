import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { calcUsiaBulan, calcUsiaKehamilanMinggu, getKategoriK, todayISO } from "../../_lib/clinical.js";
import { resolveTenantDesaId } from "../../_lib/db.js";

function calcUmurTahun(tglLahir, refDate) {
  if (!tglLahir) return "";
  const d1 = new Date(`${tglLahir}T00:00:00Z`);
  const d2 = new Date(`${refDate}T00:00:00Z`);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return "";
  let age = d2.getUTCFullYear() - d1.getUTCFullYear();
  const m = d2.getUTCMonth() - d1.getUTCMonth();
  if (m < 0 || (m === 0 && d2.getUTCDate() < d1.getUTCDate())) age--;
  return Math.max(0, age);
}

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa"]);
  if (err) return err;

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") || "bulanan";
  const tahun = parseInt(url.searchParams.get("tahun") || todayISO().slice(0, 4), 10);
  const bulan = parseInt(url.searchParams.get("bulan") || todayISO().slice(5, 7), 10);
  const triwulan = parseInt(url.searchParams.get("triwulan") || String(Math.ceil(bulan / 3)), 10);
  const desaId = resolveTenantDesaId(data.session, url.searchParams.get("desa_id"));
  const today = todayISO();

  let startDate, endDate, periodeLabel;
  const lastDayOfMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (mode === "bulanan") {
    const mm = String(bulan).padStart(2, "0");
    startDate = `${tahun}-${mm}-01`;
    endDate = `${tahun}-${mm}-${String(lastDayOfMonth(tahun, bulan)).padStart(2, "0")}`;
    periodeLabel = `${tahun}-${mm}`;
  } else {
    const startM = (triwulan - 1) * 3 + 1;
    const endM = startM + 2;
    startDate = `${tahun}-${String(startM).padStart(2, "0")}-01`;
    endDate = `${tahun}-${String(endM).padStart(2, "0")}-${String(lastDayOfMonth(tahun, endM)).padStart(2, "0")}`;
    periodeLabel = `TW${triwulan}_${tahun}`;
  }

  const desaInfo = desaId
    ? await env.DB.prepare("SELECT id, nama_desa, nama_bidan_pj FROM desa WHERE id = ?").bind(desaId).first()
    : { id: null, nama_desa: "Semua_Desa", nama_bidan_pj: "Bidan Koordinator" };

  const wDesaI = desaId ? "AND i.desa_id = ?" : "";
  const pDesa = desaId ? [desaId] : [];

  const bulinRes = await env.DB.prepare(`
    SELECT ps.tgl_persalinan, ps.cara_persalinan, ps.umur_kehamilan_lahir_mg, ps.tempat_shk, ps.tgl_kunjungan_kn_lengkap,
           a.nama_anak, a.jenis_kelamin, a.bb_lahir_kg, a.pb_lahir_cm, a.tgl_lahir,
           i.nama_lengkap AS nama_ibu, i.nama_suami, i.nik, i.no_kk, i.dusun, i.rt, i.rw, d.nama_desa,
           k.hpht
    FROM persalinan ps
    JOIN ibu i ON i.id = ps.ibu_id
    JOIN desa d ON d.id = ps.desa_id
    LEFT JOIN anak a ON a.persalinan_id = ps.id
    LEFT JOIN kehamilan k ON k.id = ps.kehamilan_id
    WHERE ps.tgl_persalinan BETWEEN ? AND ? ${wDesaI}
    ORDER BY LOWER(i.nama_lengkap) ASC
  `).bind(startDate, endDate, ...pDesa).all();

  const spm_bulin = (bulinRes.results || []).map((r, idx) => ({
    NO: idx + 1,
    NAMA_BAYI: r.nama_anak || `Bayi Ibu ${r.nama_ibu}`,
    LP: r.jenis_kelamin || "",
    NAMA_ORANG_TUA: r.nama_suami ? `${r.nama_ibu} / ${r.nama_suami}` : r.nama_ibu,
    NIK: r.nik || "",
    ALAMAT_LENGKAP: `${r.nama_desa}${r.dusun ? " " + r.dusun : ""}${r.rt ? " RT " + r.rt : ""}${r.rw ? "/RW " + r.rw : ""}`,
    TANGGAL_LAHIR: r.tgl_lahir || r.tgl_persalinan || "",
    UMUR_KEHAMILAN_MG: r.umur_kehamilan_lahir_mg || (r.hpht ? calcUsiaKehamilanMinggu(r.hpht, r.tgl_persalinan) : ""),
    BB: r.bb_lahir_kg ? Math.round(Number(r.bb_lahir_kg) * 1000) : "",
    PB: r.pb_lahir_cm || "",
    NORMAL_RUJUK: String(r.cara_persalinan || "Normal").toLowerCase().includes("normal") ? "Normal" : "Rujuk",
    TEMPAT_DI_SHK: r.tempat_shk || "",
  }));

  const spm_kn_lengkap = (bulinRes.results || []).map((r, idx) => ({
    NO: idx + 1,
    NAMA_BAYI: r.nama_anak || `Bayi Ibu ${r.nama_ibu}`,
    LP: r.jenis_kelamin || "",
    NAMA_ORANG_TUA: r.nama_suami ? `${r.nama_ibu} / ${r.nama_suami}` : r.nama_ibu,
    NO_KK: r.no_kk || "",
    ALAMAT_LENGKAP: `${r.nama_desa}${r.dusun ? " " + r.dusun : ""}`,
    TANGGAL_LAHIR: r.tgl_lahir || r.tgl_persalinan || "",
    TANGGAL_KUNJUNGAN_KN_LENGKAP: r.tgl_kunjungan_kn_lengkap || r.tgl_persalinan || "",
    UMUR_KEHAMILAN_MG: r.umur_kehamilan_lahir_mg || (r.hpht ? calcUsiaKehamilanMinggu(r.hpht, r.tgl_persalinan) : ""),
    BB: r.bb_lahir_kg ? Math.round(Number(r.bb_lahir_kg) * 1000) : "",
    PB: r.pb_lahir_cm || "",
    KET: String(r.cara_persalinan || "Normal").toLowerCase().includes("normal") ? "Normal" : "Rujuk",
  }));

  const k6Res = await env.DB.prepare(`
    SELECT i.id, i.nama_lengkap, i.tgl_lahir, i.nama_suami, i.nik, i.no_wa, i.dusun, i.rt, i.rw, d.nama_desa,
           k.kehamilan_ke, k.paritas, k.abortus, k.hpht, k.hpl, k.is_risti, k.faktor_risti, k.k_monitor_json
    FROM kehamilan k
    JOIN ibu i ON i.id = k.ibu_id
    JOIN desa d ON d.id = i.desa_id
    WHERE i.status_aktif = 1 ${wDesaI}
      AND (k.status_aktif = 1 OR k.hpl BETWEEN ? AND ?)
    ORDER BY LOWER(i.nama_lengkap) ASC
  `).bind(...pDesa, startDate, endDate).all();

  const allBumilK6Pool = (k6Res.results || []).map((r) => {
    const uk = r.hpht ? calcUsiaKehamilanMinggu(r.hpht, today) : 0;
    return { ...r, uk, kategori_k: getKategoriK(uk) };
  });
  const onlyK6 = allBumilK6Pool.filter((r) => r.kategori_k === "K6");
  const spm_k6_meta = {
    total_bumil: allBumilK6Pool.length,
    total_k6: onlyK6.length,
    non_k6_excluded: Math.max(0, allBumilK6Pool.length - onlyK6.length),
  };

  const spm_k6 = onlyK6.map((r, idx) => {
    const uk = r.uk;
    const g = Number(r.kehamilan_ke || 1);
    const p = Number(r.paritas ?? Math.max(0, g - 1));
    const a = Number(r.abortus ?? 0);
    const kondisi = r.is_risti ? (r.faktor_risti || "dengan risiko tinggi") : "dengan keadaan umum ibu dan janin baik";
    return {
      NO: idx + 1,
      NAMA_IBU: r.nama_lengkap,
      UMUR: calcUmurTahun(r.tgl_lahir, today),
      NAMA_SUAMI: r.nama_suami || "",
      G: g,
      P: p,
      A: a,
      HPHT: r.hpht || "",
      HTP: r.hpl || "",
      ANALISA: `G${g}P${p}A${a} Gravida ${uk} Minggu ${kondisi}`,
      NO_NIK: r.nik || "",
      NO_HP: r.no_wa || "",
      ALAMAT: `${r.nama_desa}${r.dusun ? " " + r.dusun : ""}${r.rt ? " RT " + r.rt : ""}${r.rw ? "/" + r.rw : ""}`,
    };
  });

  const balitaRes = await env.DB.prepare(`
    SELECT a.nama_anak, a.jenis_kelamin, a.tgl_lahir, a.nik_anak, a.status_gizi_terakhir,
           i.nama_lengkap AS nama_ibu, i.nama_suami, i.nik AS nik_ibu, i.rt, i.rw, d.nama_desa, p.nama_posyandu
    FROM anak a
    JOIN ibu i ON i.id = a.ibu_id
    JOIN desa d ON d.id = a.desa_id
    LEFT JOIN posyandu p ON p.id = a.posyandu_id
    WHERE a.status_aktif = 1 AND a.status_meninggal = 0 ${wDesaI}
    ORDER BY LOWER(a.nama_anak) ASC
  `).bind(...pDesa).all();

  const spm_balita = (balitaRes.results || []).map((r, idx) => ({
    NO: idx + 1,
    NIK: r.nik_anak || r.nik_ibu || "",
    NAMA: r.nama_anak,
    JK: r.jenis_kelamin || "",
    NAMA_ORANG_TUA: r.nama_suami ? `${r.nama_ibu} / ${r.nama_suami}` : r.nama_ibu,
    DESA: r.nama_desa,
    POSYANDU: r.nama_posyandu || "",
    RT: r.rt || "",
    RW: r.rw || "",
    UMUR_BLN: calcUsiaBulan(r.tgl_lahir, today),
    ANALISA: r.status_gizi_terakhir && r.status_gizi_terakhir !== "Normal"
      ? `PERLU PEMANTAUAN: ${r.status_gizi_terakhir}`
      : "PEMERIKSAAN TUMBUH KEMBANG ANAK SESUAI",
  }));

  const deadIbu = await env.DB.prepare(`
    SELECT i.nik, i.nama_lengkap AS nama, i.tgl_lahir, i.dusun, i.rt, i.rw, d.nama_desa,
           'P' AS jk, i.tgl_meninggal, i.tempat_meninggal, i.alasan_meninggal
    FROM ibu i JOIN desa d ON d.id = i.desa_id
    WHERE i.status_meninggal = 1 AND i.tgl_meninggal BETWEEN ? AND ? ${wDesaI}
  `).bind(startDate, endDate, ...pDesa).all();

  const deadAnak = await env.DB.prepare(`
    SELECT COALESCE(a.nik_anak, i.nik) AS nik, a.nama_anak AS nama, a.tgl_lahir, i.dusun, i.rt, i.rw, d.nama_desa,
           a.jenis_kelamin AS jk, a.tgl_meninggal, a.tempat_meninggal, a.alasan_meninggal
    FROM anak a JOIN ibu i ON i.id = a.ibu_id JOIN desa d ON d.id = a.desa_id
    WHERE a.status_meninggal = 1 AND a.tgl_meninggal BETWEEN ? AND ? ${wDesaI}
  `).bind(startDate, endDate, ...pDesa).all();

  const data_kematian = [...(deadIbu.results || []), ...(deadAnak.results || [])].map((r, idx) => ({
    NO: idx + 1,
    NIK: r.nik || "",
    NAMA: r.nama || "",
    ALAMAT_LENGKAP: `${r.nama_desa}${r.dusun ? " " + r.dusun : ""}${r.rt ? " RT " + r.rt : ""}${r.rw ? "/" + r.rw : ""}`,
    UMUR: calcUmurTahun(r.tgl_lahir, r.tgl_meninggal || today),
    LP: r.jk || "",
    TANGGAL_MENINGGAL: r.tgl_meninggal || "",
    TEMPAT_MENINGGAL: r.tempat_meninggal || "",
    SEBAB_DASAR_KEMATIAN: r.alasan_meninggal || "",
  }));

  const ancRes = await env.DB.prepare(`
    SELECT a.*, i.id AS ibu_id, i.kode_qr, i.nama_lengkap, i.tgl_lahir, i.nik, i.gol_darah,
           k.hpl, k.tb_cm, k.status_tt AS k_status_tt, d.nama_desa,
           (SELECT ps.tgl_persalinan FROM persalinan ps WHERE ps.kehamilan_id = k.id LIMIT 1) AS tgl_partus
    FROM anc a
    JOIN ibu i ON i.id = a.ibu_id
    JOIN kehamilan k ON k.id = a.kehamilan_id
    JOIN desa d ON d.id = a.desa_id
    WHERE a.tgl_periksa BETWEEN ? AND ? ${wDesaI}
    ORDER BY LOWER(i.nama_lengkap) ASC, a.tgl_periksa ASC
  `).bind(startDate, endDate, ...pDesa).all();

  return jsonResponse({
    desa: desaInfo,
    periode: periodeLabel,
    start_date: startDate,
    end_date: endDate,
    spm_bulin,
    spm_kn_lengkap,
    spm_k6,
    spm_k6_meta,
    spm_balita,
    data_kematian,
    anc_12t: ancRes.results || [],
  });
}
