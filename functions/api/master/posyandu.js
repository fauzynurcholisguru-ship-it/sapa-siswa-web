import { jsonResponse, requireRoles } from "../../_lib/auth.js";

export async function onRequestGet({ request, data, env }) {
  const url = new URL(request.url);
  let desaId = url.searchParams.get("desa_id");
  const session = data.session;

  if (session && (session.role === "bidan_desa" || session.role === "kader_posyandu")) {
    desaId = String(session.desa_id);
  }

  const baseSelect = `
    SELECT p.*, d.nama_desa,
      (SELECT COUNT(*) FROM ibu i WHERE i.posyandu_id = p.id AND i.status_aktif = 1 AND i.status_kia = 'hamil') AS jml_ibu_hamil,
      (SELECT COUNT(*) FROM ibu i WHERE i.posyandu_id = p.id AND i.status_aktif = 1 AND i.status_kia = 'nifas') AS jml_ibu_nifas,
      (SELECT COUNT(*) FROM anak a WHERE a.posyandu_id = p.id AND a.status_aktif = 1) AS jml_balita
    FROM posyandu p
    JOIN desa d ON d.id = p.desa_id
  `;

  let stmt;
  if (desaId) {
    stmt = env.DB.prepare(`${baseSelect} WHERE p.desa_id = ? AND p.status_aktif = 1 ORDER BY p.nama_posyandu ASC`)
      .bind(Number(desaId));
  } else {
    stmt = env.DB.prepare(`${baseSelect} WHERE p.status_aktif = 1 ORDER BY d.nama_desa ASC, p.nama_posyandu ASC`);
  }

  const res = await stmt.all();
  return jsonResponse({ data: res.results || [] });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const desaId = data.session.role === "bidan_desa" ? Number(data.session.desa_id) : Number(body?.desa_id);
  if (!desaId || !body?.nama_posyandu || !body?.dusun) {
    return jsonResponse({ error: "Desa, Nama Posyandu, dan Dusun wajib diisi." }, 400);
  }

  const res = await env.DB.prepare(`
    INSERT INTO posyandu (desa_id, nama_posyandu, dusun, jadwal_rutin, nama_kader_pj, no_wa_kader, status_aktif)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).bind(
    desaId,
    body.nama_posyandu.trim(),
    body.dusun.trim(),
    body.jadwal_rutin || null,
    body.nama_kader_pj || null,
    body.no_wa_kader || null
  ).run();

  return jsonResponse({ ok: true, id: res.meta.last_row_id, message: "Posyandu berhasil ditambahkan." }, 201);
}

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!id) return jsonResponse({ error: "ID posyandu wajib diisi." }, 400);

  if (data.session.role === "bidan_desa") {
    const owned = await env.DB.prepare("SELECT desa_id FROM posyandu WHERE id = ?").bind(id).first();
    if (!owned || Number(owned.desa_id) !== Number(data.session.desa_id)) {
      return jsonResponse({ error: "Anda hanya dapat mengubah Posyandu di desa Anda sendiri." }, 403);
    }
  }

  await env.DB.prepare(`
    UPDATE posyandu
    SET nama_posyandu = COALESCE(?, nama_posyandu),
        dusun = COALESCE(?, dusun),
        jadwal_rutin = COALESCE(?, jadwal_rutin),
        nama_kader_pj = COALESCE(?, nama_kader_pj),
        no_wa_kader = COALESCE(?, no_wa_kader),
        status_aktif = COALESCE(?, status_aktif)
    WHERE id = ?
  `).bind(
    body.nama_posyandu ?? null,
    body.dusun ?? null,
    body.jadwal_rutin ?? null,
    body.nama_kader_pj ?? null,
    body.no_wa_kader ?? null,
    body.status_aktif !== undefined ? (body.status_aktif ? 1 : 0) : null,
    id
  ).run();

  return jsonResponse({ ok: true, message: "Data posyandu berhasil diperbarui." });
}


export async function onRequestDelete({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!id) return jsonResponse({ error: "Parameter id posyandu wajib diisi." }, 400);

  const pos = await env.DB.prepare("SELECT id, desa_id, nama_posyandu FROM posyandu WHERE id = ?").bind(id).first();
  if (!pos) return jsonResponse({ error: "Posyandu tidak ditemukan." }, 404);

  if (data.session.role === "bidan_desa" && Number(pos.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: "Anda hanya dapat menghapus Posyandu di desa Anda sendiri." }, 403);
  }

  await env.DB.batch([
    env.DB.prepare("DELETE FROM laporan_posyandu WHERE posyandu_id = ?").bind(id),
    env.DB.prepare("UPDATE users SET posyandu_id = NULL WHERE posyandu_id = ?").bind(id),
    env.DB.prepare("UPDATE ibu SET posyandu_id = NULL WHERE posyandu_id = ?").bind(id),
    env.DB.prepare("UPDATE anak SET posyandu_id = NULL WHERE posyandu_id = ?").bind(id),
    env.DB.prepare("UPDATE penimbangan SET posyandu_id = NULL WHERE posyandu_id = ?").bind(id),
    env.DB.prepare("DELETE FROM posyandu WHERE id = ?").bind(id),
  ]);

  return jsonResponse({
    ok: true,
    message: `Posyandu ${pos.nama_posyandu} berhasil dihapus.`,
  });
}
