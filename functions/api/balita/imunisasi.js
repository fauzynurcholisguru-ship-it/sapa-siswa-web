import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { buildJadwalImunisasiForAnak, calcUsiaBulan, todayISO } from "../../_lib/clinical.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu", "warga"]);
  if (err) return err;

  const url = new URL(request.url);
  const anakId = Number(url.searchParams.get("anak_id"));
  if (!anakId) return jsonResponse({ error: "anak_id wajib diisi." }, 400);

  const anakInfo = await env.DB.prepare(`
    SELECT a.id, a.nama_anak, a.tgl_lahir, a.jenis_kelamin, a.desa_id,
           i.id AS ibu_id, i.nama_lengkap AS nama_ibu, i.kode_qr, i.tipe_kontak, i.no_wa, i.nama_pemilik_wa,
           p.nama_kader_pj, p.no_wa_kader
    FROM anak a JOIN ibu i ON i.id = a.ibu_id LEFT JOIN posyandu p ON p.id = i.posyandu_id
    WHERE a.id = ?
  `).bind(anakId).first();

  if (!anakInfo) return jsonResponse({ error: "Data anak tidak ditemukan." }, 404);
  if (data.session.role === "warga" && Number(anakInfo.ibu_id) !== Number(data.session.ibu_id)) {
    return jsonResponse({ error: "Akses ditolak." }, 403);
  }

  let res = await env.DB.prepare(
    "SELECT * FROM imunisasi WHERE anak_id = ? ORDER BY COALESCE(usia_bulan, 0) ASC, tgl_jadwal ASC, id ASC"
  ).bind(anakId).all();

  if (!res.results || res.results.length === 0) {
    const jadwal = await buildJadwalImunisasiForAnak(env.DB, anakInfo.desa_id, anakInfo.tgl_lahir);
    if (jadwal.length > 0) {
      await env.DB.batch(
        jadwal.map((im) =>
          env.DB.prepare("INSERT INTO imunisasi (anak_id, desa_id, jenis_vaksin, fungsi, usia_bulan, tgl_jadwal, status) VALUES (?, ?, ?, ?, ?, ?, 'belum')")
            .bind(anakId, anakInfo.desa_id, im.jenis_vaksin, im.fungsi, im.usia_bulan, im.tgl_jadwal)
        )
      );
      res = await env.DB.prepare(
        "SELECT * FROM imunisasi WHERE anak_id = ? ORDER BY COALESCE(usia_bulan, 0) ASC, tgl_jadwal ASC, id ASC"
      ).bind(anakId).all();
    }
  }

  return jsonResponse({ anak: { ...anakInfo, usia_bulan: calcUsiaBulan(anakInfo.tgl_lahir) }, data: res.results || [] });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const anakId = Number(body?.anak_id);
  if (!anakId) return jsonResponse({ error: "anak_id wajib diisi." }, 400);

  const anak = await env.DB.prepare("SELECT id, desa_id, tgl_lahir FROM anak WHERE id = ?").bind(anakId).first();
  if (!anak) return jsonResponse({ error: "Anak tidak ditemukan." }, 404);

  const existing = await env.DB.prepare("SELECT LOWER(jenis_vaksin) AS v FROM imunisasi WHERE anak_id = ?").bind(anakId).all();
  const haveSet = new Set((existing.results || []).map((r) => r.v));
  const jadwal = await buildJadwalImunisasiForAnak(env.DB, anak.desa_id, anak.tgl_lahir);
  const toAdd = jadwal.filter((im) => !haveSet.has(im.jenis_vaksin.toLowerCase()));

  if (toAdd.length > 0) {
    await env.DB.batch(
      toAdd.map((im) =>
        env.DB.prepare("INSERT INTO imunisasi (anak_id, desa_id, jenis_vaksin, fungsi, usia_bulan, tgl_jadwal, status) VALUES (?, ?, ?, ?, ?, ?, 'belum')")
          .bind(anakId, anak.desa_id, im.jenis_vaksin, im.fungsi, im.usia_bulan, im.tgl_jadwal)
      )
    );
  }
  return jsonResponse({ ok: true, added: toAdd.length, message: `${toAdd.length} jadwal imunisasi baru disinkronkan dari Master Desa.` });
}

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!id) return jsonResponse({ error: "ID imunisasi wajib diisi." }, 400);

  const status = body.status === "sudah" ? "sudah" : "belum";
  const tglPemberian = status === "sudah" ? (body.tgl_pemberian || todayISO()) : null;

  await env.DB.prepare("UPDATE imunisasi SET status = ?, tgl_pemberian = ?, catatan = COALESCE(?, catatan), petugas_id = ? WHERE id = ?")
    .bind(status, tglPemberian, body.catatan || null, data.session.id, id).run();

  return jsonResponse({
    ok: true,
    message: status === "sudah" ? "Imunisasi berhasil diklaim (Sudah diberikan)." : "Status imunisasi dikembalikan ke Belum.",
  });
}
