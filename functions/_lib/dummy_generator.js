import { calcHPL } from "./clinical.js";

const NAMA_DEPAN = [
  "Siti", "Rina", "Nuraeni", "Wulan", "Dewi", "Ani", "Yanti", "Euis", "Tati", "Lilis",
  "Imas", "Ai", "Neng", "Fitri", "Ratna", "Indah", "Lestari", "Sri", "Mulyani", "Kartika",
  "Novi", "Riska", "Putri", "Dian", "Mega", "Sari", "Ayu", "Desi", "Eka", "Fajar",
  "Gita", "Hani", "Ika", "Juwita", "Kurnia", "Lina", "Maya", "Nadia", "Oktavia", "Pipit"
];
const NAMA_BELAKANG = [
  "Aminah", "Marlina", "Sari", "Lestari", "Rahayu", "Wahyuni", "Puspita", "Handayani",
  "Kusuma", "Mulyati", "Sulastri", "Ningsih", "Wati", "Yuliana", "Permata", "Anggraini",
  "Susanti", "Kurniasih", "Hidayah", "Safitri", "Rohmah", "Fauziah", "Hasan", "Azzahra"
];
const NAMA_SUAMI = [
  "Ahmad Fauzi", "Dedi Supriadi", "Ujang Hidayat", "Rizki Pratama", "Asep Sunandar",
  "Dadan Ramdani", "Cecep Mulyana", "Agus Salim", "Budi Santoso", "Hendra Wijaya"
];
const NAMA_BAYI_L = ["Muhammad Arkan", "Alfarizi", "Rayyan Malik", "Kenzie Pratama", "Bima Sakti", "Rafka Ramadhan"];
const NAMA_BAYI_P = ["Aisyah Putri", "Ziya Khairunnisa", "Feren Azzahra", "Mikayla Nabila", "Salsaabila", "Naura Ramadhani"];
const DUSUN_LIST = ["Dusun Manis", "Dusun Pahing", "Dusun Pon", "Dusun Wage"];

function shiftDays(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Generate 200 data dummy warga untuk 1 desa (80 Ibu Hamil berbagai kondisi + 30 Nifas + 90 Balita/Anak termasuk usia >= 60 bln & kasus meninggal)
export async function generateDummyForDesa(db, desaId, todayStr = "2026-12-21", userId = null) {
  const posRes = await db.prepare("SELECT id, dusun FROM posyandu WHERE desa_id = ? AND status_aktif = 1 ORDER BY id ASC").bind(desaId).all();
  const posList = posRes.results || [];
  const maxIbuRow = await db.prepare("SELECT MAX(id) AS m FROM ibu").first();
  let seq = Number(maxIbuRow?.m || 0);

  let insertedIbu = 0;

  for (let i = 1; i <= 200; i++) {
    seq += 1;
    const kodeQr = `KIA-${String(seq).padStart(5, "0")}`;
    const pos = posList.length > 0 ? posList[(i - 1) % posList.length] : null;
    const posId = pos ? pos.id : null;
    const dusun = pos ? pos.dusun : DUSUN_LIST[(i - 1) % DUSUN_LIST.length];
    const rt = String(((i - 1) % 5) + 1).padStart(3, "0");
    const rw = String(((i - 1) % 3) + 1).padStart(3, "0");

    const tglLahirIbu = `${1990 + (i % 14)}-${String(((i * 3) % 12) + 1).padStart(2, "0")}-${String(((i * 7) % 27) + 1).padStart(2, "0")}`;
    const nik = `3209${String(desaId).padStart(2, "0")}${String(seq).padStart(10, "0")}`;
    const namaIbu = `${NAMA_DEPAN[(i - 1) % NAMA_DEPAN.length]} ${NAMA_BELAKANG[(i * 5) % NAMA_BELAKANG.length]}`;
    const suami = NAMA_SUAMI[(i - 1) % NAMA_SUAMI.length];
    const tipeKontak = i % 7 === 0 ? "kader" : (i % 5 === 0 ? "keluarga" : "pribadi");
    const noWa = tipeKontak === "kader" ? null : `0852${String(seq).padStart(8, "0")}`;
    const pemilikWa = tipeKontak === "keluarga" ? `${suami.split(" ")[0]} (Suami)` : null;

    let statusKia = "hamil";
    let statusVerif = "terverifikasi";
    let statusMeninggal = 0;
    let tglMeninggal = null;
    let alasanMeninggal = null;

    if (i <= 80) {
      statusKia = "hamil";
      if (i > 72) statusVerif = "menunggu";
    } else if (i <= 110) {
      statusKia = "nifas";
    } else {
      statusKia = "pasca_nifas";
    }

    // 2 kasus ibu meninggal untuk latihan pencatatan data kematian
    if (i === 78 || i === 108) {
      statusKia = "meninggal";
      statusMeninggal = 1;
      tglMeninggal = shiftDays(todayStr, -12);
      alasanMeninggal = "Komplikasi persalinan / rujukan terlambat (dummy)";
    }

    const resIbu = await db.prepare(`
      INSERT INTO ibu (
        kode_qr, nik, nama_lengkap, tgl_lahir, nama_suami, desa_id, posyandu_id,
        dusun, rt, rw, gol_darah, tipe_kontak, no_wa, nama_pemilik_wa,
        status_verifikasi, status_kia, status_meninggal, tgl_meninggal, alasan_meninggal,
        status_aktif, is_dummy, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)
    `).bind(
      kodeQr, nik, namaIbu, tglLahirIbu, suami, desaId, posId,
      dusun, rt, rw, ["A", "B", "AB", "O"][i % 4], tipeKontak, noWa, pemilikWa,
      statusVerif, statusKia, statusMeninggal, tglMeninggal, alasanMeninggal, userId
    ).run();

    const ibuId = resIbu.meta.last_row_id;
    insertedIbu++;

    if (i <= 80) {
      // 80 Ibu Hamil berbagai kondisi:
      // 1-10: HPL <= 14 hari
      // 11-25: Hipertensi (Tensi >= 140/90)
      // 26-40: KEK (LILA < 23.5)
      // 41-50: Anemia (Hb < 11)
      // 51-80: Normal berbagai usia kehamilan
      const ukDays = i <= 10 ? 268 + (i % 10) : 65 + ((i * 5) % 195);
      const hpht = shiftDays(todayStr, -ukDays);
      const hpl = calcHPL(hpht);

      let isRisti = 0;
      let faktor = null;
      let sistol = 118, diastol = 78, lila = 25.2, hb = 12.0;

      if (i <= 10) { isRisti = 1; faktor = "HPL <= 14 hari"; }
      else if (i <= 25) { isRisti = 1; faktor = "Hipertensi (148/94)"; sistol = 148; diastol = 94; }
      else if (i <= 40) { isRisti = 1; faktor = "KEK (LILA 21.8 cm < 23.5)"; lila = 21.8; }
      else if (i <= 50) { isRisti = 1; faktor = "Anemia (Hb 9.8 g/dL < 11)"; hb = 9.8; }

      const isActiveHamil = statusMeninggal ? 0 : 1;
      const resH = await db.prepare(`
        INSERT INTO kehamilan (ibu_id, desa_id, kehamilan_ke, hpht, hpl, faktor_risti, is_risti, jadwal_kontrol_berikutnya, status_aktif)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(ibuId, desaId, (i % 3) + 1, hpht, hpl, faktor, isRisti, shiftDays(todayStr, (i % 12) - 2), isActiveHamil).run();

      await db.prepare(`
        INSERT INTO anc (kehamilan_id, ibu_id, desa_id, tgl_periksa, usia_kehamilan_minggu, tensi_sistolik, tensi_diastolik, bb_kg, lila_cm, hb_gdl, tablet_fe, is_risti, alasan_risti, petugas_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 30, ?, ?, ?)
      `).bind(resH.meta.last_row_id, ibuId, desaId, shiftDays(todayStr, -10), Math.floor(ukDays / 7), sistol, diastol, 56 + (i % 14), lila, hb, isRisti, faktor, userId).run();
    } else if (i <= 110) {
      const tglSalin = shiftDays(todayStr, -(3 + (i - 81)));
      const hpht = shiftDays(tglSalin, -278);
      const hpl = calcHPL(hpht);
      const resH = await db.prepare(
        "INSERT INTO kehamilan (ibu_id, desa_id, kehamilan_ke, hpht, hpl, status_aktif) VALUES (?, ?, ?, ?, ?, 0)"
      ).bind(ibuId, desaId, (i % 3) + 1, hpht, hpl).run();
      const resP = await db.prepare(`
        INSERT INTO persalinan (kehamilan_id, ibu_id, desa_id, tgl_persalinan, cara_persalinan, penolong, tempat_persalinan, keadaan_ibu, petugas_id)
        VALUES (?, ?, ?, ?, ?, 'Bidan', 'PMB/Puskesmas', ?, ?)
      `).bind(resH.meta.last_row_id, ibuId, desaId, tglSalin, i % 4 === 0 ? "SC (Caesar)" : "Normal", statusMeninggal ? "Meninggal" : "Sehat", userId).run();

      const jk = i % 2 === 0 ? "L" : "P";
      const namaBayi = jk === "L" ? NAMA_BAYI_L[i % NAMA_BAYI_L.length] : NAMA_BAYI_P[i % NAMA_BAYI_P.length];
      await db.prepare(`
        INSERT INTO anak (ibu_id, kehamilan_id, persalinan_id, desa_id, posyandu_id, nama_anak, jenis_kelamin, tgl_lahir, bb_lahir_kg, status_aktif)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 3.1, 1)
      `).bind(ibuId, resH.meta.last_row_id, resP.meta.last_row_id, desaId, posId, namaBayi, jk, tglSalin).run();
    } else {
      // 111..200: Balita/Anak (termasuk beberapa usia >= 60 bulan / 5 tahun untuk uji tombol hapus & 2 kasus anak meninggal)
      const jk = i % 2 === 0 ? "L" : "P";
      const namaBayi = jk === "L" ? NAMA_BAYI_L[i % NAMA_BAYI_L.length] : NAMA_BAYI_P[i % NAMA_BAYI_P.length];
      const usiaBulan = i >= 190 ? 61 + (i - 190) : 4 + ((i * 3) % 54);
      const tglLahirAnak = shiftDays(todayStr, -(usiaBulan * 30));
      const anakMeninggal = (i === 185 || i === 186) ? 1 : 0;

      await db.prepare(`
        INSERT INTO anak (ibu_id, desa_id, posyandu_id, nama_anak, jenis_kelamin, tgl_lahir, bb_lahir_kg, status_meninggal, tgl_meninggal, alasan_meninggal, status_aktif)
        VALUES (?, ?, ?, ?, ?, ?, 3.1, ?, ?, ?, 1)
      `).bind(
        ibuId, desaId, posId, namaBayi, jk, tglLahirAnak,
        anakMeninggal,
        anakMeninggal ? shiftDays(todayStr, -20) : null,
        anakMeninggal ? "Infeksi / rujukan (dummy)" : null
      ).run();
    }
  }

  return insertedIbu;
}
