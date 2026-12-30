import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { calcHPL } from "../../_lib/clinical.js";

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const rows = Array.isArray(body?.rows) ? body.rows : [];
  if (rows.length === 0) return jsonResponse({ error: "Tidak ada baris data untuk diimpor." }, 400);
  if (rows.length > 300) return jsonResponse({ error: "Maksimal 300 baris per sekali unggah agar optimal pada kuota gratis." }, 400);

  const desaId = data.session.role === "bidan_desa" ? Number(data.session.desa_id) : Number(body.desa_id || 2);
  const maxRow = await env.DB.prepare("SELECT MAX(id) AS max_id FROM ibu").first();
  let seq = Number(maxRow?.max_id || 0);

  let inserted = 0;
  let skipped = 0;
  const errors = [];

  for (let idx = 0; idx < rows.length; idx++) {
    const r = rows[idx];
    const nama = String(r.nama_lengkap || "").trim();
    const tglLahir = String(r.tgl_lahir || "").trim();
    const nik = r.nik ? String(r.nik).replace(/\D/g, "") : null;

    if (!nama || !tglLahir) {
      skipped++;
      errors.push(`Baris ${idx + 2}: Nama atau Tgl Lahir kosong.`);
      continue;
    }

    if (nik) {
      const dup = await env.DB.prepare("SELECT id FROM ibu WHERE nik = ? AND status_aktif = 1").bind(nik).first();
      if (dup) {
        skipped++;
        errors.push(`Baris ${idx + 2}: NIK ${nik} sudah terdaftar.`);
        continue;
      }
    }

    seq += 1;
    const kodeQr = `KIA-${String(seq).padStart(5, "0")}`;
    const tipeKontak = ["pribadi", "keluarga", "kader"].includes(String(r.tipe_kontak || "").toLowerCase())
      ? String(r.tipe_kontak).toLowerCase()
      : "pribadi";
    const hpht = r.hpht ? String(r.hpht).trim() : null;

    const resIbu = await env.DB.prepare(`
      INSERT INTO ibu (
        kode_qr, nik, nama_lengkap, tgl_lahir, nama_suami, desa_id, dusun, rt, rw,
        gol_darah, tipe_kontak, no_wa, nama_pemilik_wa, status_verifikasi, status_kia, status_aktif, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'terverifikasi', ?, 1, ?)
    `).bind(
      kodeQr,
      nik,
      nama,
      tglLahir,
      r.nama_suami || null,
      desaId,
      r.dusun || null,
      r.rt ? String(r.rt) : null,
      r.rw ? String(r.rw) : null,
      r.gol_darah || "Belum Tahu",
      tipeKontak,
      r.no_wa ? String(r.no_wa).trim() : null,
      r.nama_pemilik_wa || null,
      hpht ? "hamil" : "pasca_nifas",
      data.session.id
    ).run();

    if (hpht) {
      const hpl = calcHPL(hpht);
      await env.DB.prepare(
        "INSERT INTO kehamilan (ibu_id, desa_id, kehamilan_ke, hpht, hpl, status_aktif) VALUES (?, ?, ?, ?, ?, 1)"
      ).bind(resIbu.meta.last_row_id, desaId, Number(r.kehamilan_ke || 1), hpht, hpl).run();
    }
    inserted++;
  }

  return jsonResponse({
    ok: true,
    inserted,
    skipped,
    errors: errors.slice(0, 20),
    message: `Impor selesai: ${inserted} berhasil masuk, ${skipped} dilewati.`,
  });
}
