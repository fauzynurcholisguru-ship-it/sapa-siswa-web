import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { buildJadwalImunisasiForAnak, calcUsiaBulan } from "../../_lib/clinical.js";
import { getPagination, resolveTenantDesaId } from "../../_lib/db.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const url = new URL(request.url);
  const { page, limit, offset } = getPagination(url, 30, 50);
  const q = (url.searchParams.get("q") || "").trim();
  const alertOnly = url.searchParams.get("alert") === "1";
  const cacheMode = url.searchParams.get("cache_mode") === "1";

  const desaId = resolveTenantDesaId(data.session, url.searchParams.get("desa_id"));
  const posyanduId = data.session.role === "kader_posyandu"
    ? Number(data.session.posyandu_id)
    : (url.searchParams.get("posyandu_id") ? Number(url.searchParams.get("posyandu_id")) : null);

  const where = ["a.status_aktif = 1"];
  const params = [];
  if (desaId) { where.push("a.desa_id = ?"); params.push(desaId); }
  if (posyanduId) { where.push("a.posyandu_id = ?"); params.push(posyanduId); }
  if (alertOnly) { where.push("a.is_stunting_alert = 1"); }
  if (q) {
    where.push("(a.nama_anak LIKE ? OR i.nama_lengkap LIKE ? OR i.kode_qr LIKE ?)");
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  const whereSql = where.join(" AND ");
  const effLimit = cacheMode ? 500 : limit;
  const effOffset = cacheMode ? 0 : offset;

  const countRow = await env.DB.prepare(`
    SELECT COUNT(*) AS total FROM anak a JOIN ibu i ON i.id = a.ibu_id WHERE ${whereSql}
  `).bind(...params).first();

  const rows = await env.DB.prepare(`
    SELECT a.*, i.nama_lengkap AS nama_ibu, i.nik AS nik_ibu, i.kode_qr, i.dusun, i.tipe_kontak, i.no_wa, i.nama_pemilik_wa,
           d.nama_desa, p.nama_posyandu,
           (SELECT bb_kg FROM penimbangan pb WHERE pb.anak_id = a.id ORDER BY pb.tgl_timbang DESC LIMIT 1) AS bb_terakhir,
           (SELECT tb_cm FROM penimbangan pb WHERE pb.anak_id = a.id ORDER BY pb.tgl_timbang DESC LIMIT 1) AS tb_terakhir,
           (SELECT lk_cm FROM penimbangan pb WHERE pb.anak_id = a.id ORDER BY pb.tgl_timbang DESC LIMIT 1) AS lk_terakhir,
           (SELECT tgl_timbang FROM penimbangan pb WHERE pb.anak_id = a.id ORDER BY pb.tgl_timbang DESC LIMIT 1) AS tgl_timbang_terakhir,
           (SELECT COUNT(*) FROM imunisasi im WHERE im.anak_id = a.id AND im.status = 'sudah') AS imunisasi_selesai,
           (SELECT COUNT(*) FROM imunisasi im WHERE im.anak_id = a.id) AS imunisasi_total
    FROM anak a
    JOIN ibu i ON i.id = a.ibu_id
    JOIN desa d ON d.id = a.desa_id
    LEFT JOIN posyandu p ON p.id = a.posyandu_id
    WHERE ${whereSql}
    ORDER BY LOWER(a.nama_anak) ASC
    LIMIT ? OFFSET ?
  `).bind(...params, effLimit, effOffset).all();

  const items = (rows.results || []).map((r) => ({
    ...r,
    usia_bulan: calcUsiaBulan(r.tgl_lahir),
  }));

  return jsonResponse({
    data: items,
    pagination: {
      page,
      limit: effLimit,
      total: Number(countRow?.total || 0),
      total_pages: Math.max(1, Math.ceil(Number(countRow?.total || 0) / effLimit)),
    },
  });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  if (!body?.ibu_id || !body?.nama_anak || !body?.tgl_lahir) {
    return jsonResponse({ error: "Ibu, nama anak, dan tanggal lahir wajib diisi." }, 400);
  }

  const ibu = await env.DB.prepare("SELECT id, desa_id, posyandu_id, nik FROM ibu WHERE id = ?").bind(Number(body.ibu_id)).first();
  if (ibu) {
    const nikExisting = String(ibu.nik || "").replace(/\D/g, "");
    const nikInput = body.nik_ibu ? String(body.nik_ibu).replace(/\D/g, "") : "";
    if (nikExisting.length !== 16) {
      if (nikInput.length === 16) {
        await env.DB.prepare("UPDATE ibu SET nik = ?, updated_at = datetime('now') WHERE id = ?").bind(nikInput, ibu.id).run();
      } else {
        return jsonResponse({ error: "NIK Ibu / Orang Tua (16 digit) wajib dilengkapi terlebih dahulu agar orang tua bisa login memantau balita." }, 400);
      }
    }
  }
  if (!ibu) return jsonResponse({ error: "Data ibu tidak ditemukan." }, 404);
  if ((data.session.role === "bidan_desa" || data.session.role === "kader_posyandu") && Number(ibu.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: "Akses ditolak." }, 403);
  }

  const res = await env.DB.prepare(`
    INSERT INTO anak (ibu_id, desa_id, posyandu_id, nama_anak, jenis_kelamin, tgl_lahir, bb_lahir_kg, pb_lahir_cm, lk_lahir_cm, status_aktif)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).bind(
    ibu.id,
    ibu.desa_id,
    ibu.posyandu_id,
    body.nama_anak.trim(),
    body.jenis_kelamin === "P" ? "P" : "L",
    body.tgl_lahir,
    body.bb_lahir_kg ? Number(body.bb_lahir_kg) : null,
    body.pb_lahir_cm ? Number(body.pb_lahir_cm) : null,
    body.lk_lahir_cm ? Number(body.lk_lahir_cm) : null
  ).run();

  const anakId = res.meta.last_row_id;
  const jadwal = await buildJadwalImunisasiForAnak(env.DB, ibu.desa_id, body.tgl_lahir);
  const stmts = jadwal.map((im) =>
    env.DB.prepare("INSERT INTO imunisasi (anak_id, desa_id, jenis_vaksin, fungsi, usia_bulan, tgl_jadwal, status) VALUES (?, ?, ?, ?, ?, ?, 'belum')")
      .bind(anakId, ibu.desa_id, im.jenis_vaksin, im.fungsi, im.usia_bulan, im.tgl_jadwal)
  );
  await env.DB.batch(stmts);

  return jsonResponse({ ok: true, id: anakId, message: "Profil balita & jadwal imunisasi berhasil ditambahkan." }, 201);
}
