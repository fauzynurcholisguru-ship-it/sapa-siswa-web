import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { buildJadwalImunisasiForAnak, calcHPL, calcUsiaKehamilanMinggu, generateNextKodeQR, getKategoriK, parseKMonitor } from "../../_lib/clinical.js";
import { getPagination, resolveTenantDesaId } from "../../_lib/db.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const url = new URL(request.url);
  const { page, limit, offset } = getPagination(url, 30, 50);
  const q = (url.searchParams.get("q") || "").trim();
  const statusVerif = url.searchParams.get("status_verifikasi") || "";
  const statusKia = url.searchParams.get("status_kia") || "";
  const restiOnly = url.searchParams.get("risti") === "1" || url.searchParams.get("resti") === "1";
  const kategoriKFilter = (url.searchParams.get("kategori_k") || "").toUpperCase();
  const cacheMode = url.searchParams.get("cache_mode") === "1";

  const desaId = resolveTenantDesaId(data.session, url.searchParams.get("desa_id"));
  const posyanduId = data.session.role === "kader_posyandu"
    ? Number(data.session.posyandu_id)
    : (url.searchParams.get("posyandu_id") ? Number(url.searchParams.get("posyandu_id")) : null);

  const where = ["i.status_aktif = 1"];
  const params = [];
  if (desaId) { where.push("i.desa_id = ?"); params.push(desaId); }
  if (posyanduId) { where.push("i.posyandu_id = ?"); params.push(posyanduId); }
  if (statusVerif) { where.push("i.status_verifikasi = ?"); params.push(statusVerif); }
  if (statusKia) { where.push("i.status_kia = ?"); params.push(statusKia); }
  if (restiOnly) { where.push("k.is_risti = 1"); }
  if (kategoriKFilter) { where.push("k.id IS NOT NULL"); }
  if (q) {
    where.push("(i.nama_lengkap LIKE ? OR i.nik LIKE ? OR i.kode_qr LIKE ? OR i.dusun LIKE ?)");
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const whereSql = where.join(" AND ");
  const effectiveLimit = (cacheMode || kategoriKFilter) ? 500 : limit;
  const effectiveOffset = (cacheMode || kategoriKFilter) ? 0 : offset;

  const countRow = await env.DB.prepare(`
    SELECT COUNT(DISTINCT i.id) AS total FROM ibu i LEFT JOIN kehamilan k ON k.ibu_id = i.id AND k.status_aktif = 1 WHERE ${whereSql}
  `).bind(...params).first();

  const rows = await env.DB.prepare(`
    SELECT i.*, d.nama_desa, p.nama_posyandu, p.nama_kader_pj, p.no_wa_kader,
           k.id AS kehamilan_id, k.kehamilan_ke, k.hpht, k.hpl, k.is_risti, k.faktor_risti,
           k.jadwal_kontrol_berikutnya, k.k_monitor_json
    FROM ibu i
    JOIN desa d ON d.id = i.desa_id
    LEFT JOIN posyandu p ON p.id = i.posyandu_id
    LEFT JOIN kehamilan k ON k.ibu_id = i.id AND k.status_aktif = 1
    WHERE ${whereSql}
    ORDER BY LOWER(i.nama_lengkap) ASC
    LIMIT ? OFFSET ?
  `).bind(...params, effectiveLimit, effectiveOffset).all();

  let items = (rows.results || []).map((r) => {
    const uk = r.hpht ? calcUsiaKehamilanMinggu(r.hpht) : null;
    return {
      ...r,
      usia_kehamilan_minggu: uk,
      kategori_k: uk !== null ? getKategoriK(uk) : null,
      k_monitor: r.kehamilan_id ? parseKMonitor(r.k_monitor_json) : null,
    };
  });

  let total = Number(countRow?.total || 0);
  if (kategoriKFilter) {
    items = items.filter((it) => it.kategori_k === kategoriKFilter);
    total = items.length;
    items = items.slice(offset, offset + limit);
  }

  return jsonResponse({
    data: items,
    pagination: {
      page,
      limit: cacheMode ? effectiveLimit : limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / (cacheMode ? effectiveLimit : limit))),
    },
  });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  if (!body?.nama_lengkap || !body?.tgl_lahir) {
    return jsonResponse({ error: "Nama lengkap ibu dan tanggal lahir ibu wajib diisi." }, 400);
  }

  const desaId = data.session.role === "super_admin" ? Number(body.desa_id) : Number(data.session.desa_id);
  const posyanduId = data.session.role === "kader_posyandu"
    ? Number(data.session.posyandu_id)
    : (body.posyandu_id ? Number(body.posyandu_id) : null);
  if (!desaId) return jsonResponse({ error: "Desa wajib dipilih." }, 400);

  const isBalitaMode = body.tipe_daftar === "balita" || (body.nama_anak && body.tgl_lahir_anak);
  const nik = body.nik ? String(body.nik).replace(/\D/g, "") : null;
  if (isBalitaMode && (!nik || nik.length !== 16)) {
    return jsonResponse({ error: "NIK Ibu / Orang Tua (16 digit) wajib diisi saat mendaftarkan balita agar orang tua bisa login memantau balita." }, 400);
  }
  if (nik && nik.length !== 16) {
    return jsonResponse({ error: "NIK Ibu harus terdiri dari 16 digit angka." }, 400);
  }
  if (nik) {
    const dup = await env.DB.prepare("SELECT id FROM ibu WHERE nik = ? AND status_aktif = 1").bind(nik).first();
    if (dup) return jsonResponse({ error: "NIK sudah terdaftar di database." }, 409);
  }

  const kode_qr = await generateNextKodeQR(env.DB);
  const tipe_kontak = ["pribadi", "keluarga", "kader"].includes(body.tipe_kontak) ? body.tipe_kontak : "pribadi";
  const status_kia = (!isBalitaMode && body.hpht) ? "hamil" : (body.status_kia || "pasca_nifas");

  const resIbu = await env.DB.prepare(`
    INSERT INTO ibu (
      kode_qr, nik, nama_lengkap, tgl_lahir, nama_suami, desa_id, posyandu_id,
      dusun, rt, rw, gol_darah, riwayat_alergi, riwayat_penyakit,
      tipe_kontak, no_wa, nama_pemilik_wa, status_verifikasi, status_kia, status_aktif, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).bind(
    kode_qr, nik, body.nama_lengkap.trim(), body.tgl_lahir, body.nama_suami || null,
    desaId, posyanduId, body.dusun || null, body.rt || null, body.rw || null,
    body.gol_darah || "Belum Tahu", body.riwayat_alergi || null, body.riwayat_penyakit || null,
    tipe_kontak, body.no_wa ? String(body.no_wa).trim() : null, body.nama_pemilik_wa || null,
    data.session.role === "kader_posyandu" ? "menunggu" : "terverifikasi",
    status_kia, data.session.id
  ).run();

  const ibuId = resIbu.meta.last_row_id;

  if (!isBalitaMode && body.hpht) {
    const hpl = calcHPL(body.hpht);
    await env.DB.prepare("INSERT INTO kehamilan (ibu_id, desa_id, kehamilan_ke, hpht, hpl, status_aktif) VALUES (?, ?, ?, ?, ?, 1)")
      .bind(ibuId, desaId, Number(body.kehamilan_ke || 1), body.hpht, hpl).run();
  }

  if (body.nama_anak && body.tgl_lahir_anak) {
    const resAnak = await env.DB.prepare(`
      INSERT INTO anak (ibu_id, desa_id, posyandu_id, nama_anak, jenis_kelamin, tgl_lahir, bb_lahir_kg, status_aktif)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).bind(
      ibuId, desaId, posyanduId, String(body.nama_anak).trim(),
      body.jenis_kelamin_anak === "P" ? "P" : "L",
      String(body.tgl_lahir_anak).trim(),
      body.bb_lahir_kg ? Number(body.bb_lahir_kg) : null
    ).run();
    const anakId = resAnak.meta.last_row_id;
    const jadwal = await buildJadwalImunisasiForAnak(env.DB, desaId, String(body.tgl_lahir_anak).trim());
    if (jadwal.length > 0) {
      await env.DB.batch(
        jadwal.map((im) =>
          env.DB.prepare("INSERT INTO imunisasi (anak_id, desa_id, jenis_vaksin, fungsi, usia_bulan, tgl_jadwal, status) VALUES (?, ?, ?, ?, ?, ?, 'belum')")
            .bind(anakId, desaId, im.jenis_vaksin, im.fungsi, im.usia_bulan, im.tgl_jadwal)
        )
      );
    }
  }

  return jsonResponse({
    ok: true, id: ibuId, kode_qr,
    message: data.session.role === "kader_posyandu"
      ? `Pengajuan Ibu ${body.nama_lengkap} (${kode_qr}) berhasil dikirim dan menunggu persetujuan Bidan Desa.`
      : `Data Ibu ${body.nama_lengkap} berhasil disimpan (${kode_qr}).`,
  }, 201);
}
