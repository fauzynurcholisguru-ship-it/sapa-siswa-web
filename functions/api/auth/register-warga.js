import { jsonResponse } from "../../_lib/auth.js";
import { buildJadwalImunisasiForAnak, calcHPL, generateNextKodeQR } from "../../_lib/clinical.js";
import { verifyTurnstile } from "../../_lib/db.js";

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => null);
  if (!body) return jsonResponse({ error: "Payload tidak valid." }, 400);

  const ip = request.headers.get("CF-Connecting-IP");
  const ts = await verifyTurnstile(body.turnstile_token, env, ip);
  if (!ts.success) return jsonResponse({ error: ts.error }, 400);

  const tipe_daftar = body.tipe_daftar === "balita" ? "balita" : "hamil";
  const nik = String(body.nik || "").replace(/\D/g, "");
  const nama_lengkap = String(body.nama_lengkap || "").trim();
  const tgl_lahir = String(body.tgl_lahir || "").trim();
  const desa_id = Number(body.desa_id);

  if (nik.length !== 16) return jsonResponse({ error: "NIK Ibu harus terdiri dari 16 digit angka." }, 400);
  if (!nama_lengkap || !tgl_lahir || !desa_id) return jsonResponse({ error: "Nama lengkap ibu, tanggal lahir ibu, dan desa wajib diisi." }, 400);
  if (tipe_daftar === "balita" && (!body.nama_anak || !body.tgl_lahir_anak)) {
    return jsonResponse({ error: "Nama balita dan tanggal lahir balita wajib diisi." }, 400);
  }

  const desa = await env.DB.prepare("SELECT id, nama_desa, aktif FROM desa WHERE id = ? AND aktif = 1").bind(desa_id).first();
  if (!desa) return jsonResponse({ error: "Desa yang dipilih belum aktif pada sistem." }, 400);

  const existing = await env.DB.prepare("SELECT id FROM ibu WHERE nik = ? AND status_aktif = 1").bind(nik).first();
  if (existing) return jsonResponse({ error: "NIK Ibu sudah terdaftar. Silakan langsung masuk menggunakan Tab Warga / Ibu." }, 409);

  const kode_qr = await generateNextKodeQR(env.DB);
  const tipe_kontak = ["pribadi", "keluarga", "kader"].includes(body.tipe_kontak) ? body.tipe_kontak : "pribadi";
  const posyandu_id = body.posyandu_id ? Number(body.posyandu_id) : null;
  const status_kia = tipe_daftar === "hamil" && body.hpht ? "hamil" : "pasca_nifas";

  const resIbu = await env.DB.prepare(`
    INSERT INTO ibu (
      kode_qr, nik, nama_lengkap, tgl_lahir, nama_suami, desa_id, posyandu_id,
      dusun, rt, rw, gol_darah, riwayat_alergi, riwayat_penyakit,
      tipe_kontak, no_wa, nama_pemilik_wa, status_verifikasi, status_kia, status_aktif
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'menunggu', ?, 1)
  `).bind(
    kode_qr, nik, nama_lengkap, tgl_lahir, body.nama_suami || null, desa_id, posyandu_id,
    body.dusun || null, body.rt || null, body.rw || null, body.gol_darah || "Belum Tahu",
    body.riwayat_alergi || null, body.riwayat_penyakit || null, tipe_kontak,
    body.no_wa ? String(body.no_wa).trim() : null, body.nama_pemilik_wa || null, status_kia
  ).run();

  const ibuId = resIbu.meta.last_row_id;

  if (tipe_daftar === "hamil" && body.hpht) {
    const hpl = calcHPL(body.hpht);
    await env.DB.prepare("INSERT INTO kehamilan (ibu_id, desa_id, kehamilan_ke, hpht, hpl, status_aktif) VALUES (?, ?, ?, ?, ?, 1)")
      .bind(ibuId, desa_id, Number(body.kehamilan_ke || 1), body.hpht, hpl).run();
  }

  if (tipe_daftar === "balita" && body.nama_anak && body.tgl_lahir_anak) {
    const resAnak = await env.DB.prepare(`
      INSERT INTO anak (ibu_id, desa_id, posyandu_id, nama_anak, jenis_kelamin, tgl_lahir, bb_lahir_kg, status_aktif)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).bind(
      ibuId, desa_id, posyandu_id, String(body.nama_anak).trim(),
      body.jenis_kelamin_anak === "P" ? "P" : "L",
      String(body.tgl_lahir_anak).trim(),
      body.bb_lahir_kg ? Number(body.bb_lahir_kg) : null
    ).run();
    const anakId = resAnak.meta.last_row_id;
    const jadwal = await buildJadwalImunisasiForAnak(env.DB, desa_id, String(body.tgl_lahir_anak).trim());
    if (jadwal.length > 0) {
      await env.DB.batch(
        jadwal.map((im) =>
          env.DB.prepare("INSERT INTO imunisasi (anak_id, desa_id, jenis_vaksin, fungsi, usia_bulan, tgl_jadwal, status) VALUES (?, ?, ?, ?, ?, ?, 'belum')")
            .bind(anakId, desa_id, im.jenis_vaksin, im.fungsi, im.usia_bulan, im.tgl_jadwal)
        )
      );
    }
  }

  return jsonResponse({
    ok: true,
    message: tipe_daftar === "balita"
      ? "Pendaftaran Ibu & Balita berhasil! Jadwal imunisasi balita otomatis dibuat. Silakan login menggunakan NIK & Tanggal Lahir Ibu."
      : "Pendaftaran Ibu Hamil berhasil! Data masuk antrean persetujuan Bidan Desa. Anda sudah bisa login sekarang menggunakan NIK dan Tanggal Lahir.",
    kode_qr, ibu_id: ibuId,
  }, 201);
}
