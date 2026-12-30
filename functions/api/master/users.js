import { jsonResponse, requireRoles, hashPassword } from "../../_lib/auth.js";

const DEFAULT_RESET_PASSWORD = "abc12345";

export async function onRequestGet({ data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  if (data.session.role === "bidan_desa") {
    const res = await env.DB.prepare(`
      SELECT u.id, u.username, u.no_hp, u.nama_lengkap, u.role, u.desa_id, d.nama_desa,
             u.posyandu_id, p.nama_posyandu, u.status_aktif, u.created_at
      FROM users u
      LEFT JOIN desa d ON d.id = u.desa_id
      LEFT JOIN posyandu p ON p.id = u.posyandu_id
      WHERE u.role = 'kader_posyandu' AND u.desa_id = ?
      ORDER BY p.nama_posyandu ASC, u.nama_lengkap ASC
    `).bind(Number(data.session.desa_id)).all();
    return jsonResponse({ data: res.results || [] });
  }

  const res = await env.DB.prepare(`
    SELECT u.id, u.username, u.no_hp, u.nama_lengkap, u.role, u.desa_id, d.nama_desa,
           u.posyandu_id, p.nama_posyandu, u.status_aktif, u.created_at
    FROM users u
    LEFT JOIN desa d ON d.id = u.desa_id
    LEFT JOIN posyandu p ON p.id = u.posyandu_id
    ORDER BY u.role ASC, u.nama_lengkap ASC
  `).all();
  return jsonResponse({ data: res.results || [] });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const username = String(body?.username || "").trim().toLowerCase();
  const password = String(body?.password || DEFAULT_RESET_PASSWORD);
  const nama_lengkap = String(body?.nama_lengkap || "").trim();

  const role = data.session.role === "bidan_desa" ? "kader_posyandu" : body?.role;
  const desaId = data.session.role === "bidan_desa"
    ? Number(data.session.desa_id)
    : (body?.desa_id ? Number(body.desa_id) : null);
  const posyanduId = body?.posyandu_id ? Number(body.posyandu_id) : null;

  if (!username || !password || !nama_lengkap || !["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu"].includes(role)) {
    return jsonResponse({ error: "Username, password, nama lengkap, dan peran valid wajib diisi." }, 400);
  }
  if ((role === "bidan_desa" || role === "kader_posyandu") && !desaId) {
    return jsonResponse({ error: "Desa wajib dipilih untuk akun Bidan Desa / Kader Posyandu." }, 400);
  }
  if (role === "kader_posyandu" && !posyanduId) {
    return jsonResponse({ error: "Posyandu wajib dipilih untuk akun Kader Posyandu." }, 400);
  }

  const dup = await env.DB.prepare("SELECT id FROM users WHERE LOWER(username) = ?").bind(username).first();
  if (dup) return jsonResponse({ error: "Username sudah digunakan." }, 409);

  const passwordHash = await hashPassword(password);
  const res = await env.DB.prepare(`
    INSERT INTO users (username, no_hp, nama_lengkap, password_hash, role, desa_id, posyandu_id, status_aktif)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `).bind(username, body?.no_hp ? String(body.no_hp).trim() : null, nama_lengkap, passwordHash, role, desaId, posyanduId).run();

  return jsonResponse({ ok: true, id: res.meta.last_row_id, message: `Akun ${nama_lengkap} berhasil dibuat.` }, 201);
}

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!id) return jsonResponse({ error: "ID user wajib diisi." }, 400);

  const target = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
  if (!target) return jsonResponse({ error: "Akun user tidak ditemukan." }, 404);

  if (data.session.role === "bidan_desa") {
    if (target.role !== "kader_posyandu" || Number(target.desa_id) !== Number(data.session.desa_id)) {
      return jsonResponse({ error: "Bidan Desa hanya dapat mengelola akun Kader Posyandu di desanya sendiri." }, 403);
    }
  }

  if (body.action === "reset_password") {
    const newPass = String(body.new_password || DEFAULT_RESET_PASSWORD).trim() || DEFAULT_RESET_PASSWORD;
    const newHash = await hashPassword(newPass);
    await env.DB.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").bind(newHash, id).run();
    return jsonResponse({ ok: true, message: `Password akun ${target.username} berhasil direset menjadi: ${newPass}` });
  }

  if (body.password) {
    const newHash = await hashPassword(String(body.password));
    await env.DB.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").bind(newHash, id).run();
  }

  const nextRole = data.session.role === "bidan_desa" ? "kader_posyandu" : (body.role || target.role);
  const nextDesaId = data.session.role === "bidan_desa"
    ? Number(data.session.desa_id)
    : (body.desa_id !== undefined ? (body.desa_id ? Number(body.desa_id) : null) : target.desa_id);
  const nextPosId = body.posyandu_id !== undefined ? (body.posyandu_id ? Number(body.posyandu_id) : null) : target.posyandu_id;

  await env.DB.prepare(`
    UPDATE users
    SET nama_lengkap = COALESCE(?, nama_lengkap), no_hp = ?, role = ?, desa_id = ?, posyandu_id = ?,
        status_aktif = COALESCE(?, status_aktif), updated_at = datetime('now')
    WHERE id = ?
  `).bind(
    body.nama_lengkap ?? null,
    body.no_hp !== undefined ? (String(body.no_hp).trim() || null) : target.no_hp,
    nextRole, nextDesaId, nextPosId,
    body.status_aktif !== undefined ? (body.status_aktif ? 1 : 0) : null,
    id
  ).run();

  return jsonResponse({ ok: true, message: `Akun ${target.username} berhasil diperbarui.` });
}


export async function onRequestDelete({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!id) return jsonResponse({ error: "Parameter id user wajib diisi." }, 400);

  if (Number(id) === Number(data.session.id)) {
    return jsonResponse({ error: "Anda tidak dapat menghapus akun Anda sendiri." }, 400);
  }

  const target = await env.DB.prepare("SELECT id, username, nama_lengkap, role, desa_id FROM users WHERE id = ?").bind(id).first();
  if (!target) return jsonResponse({ error: "Akun user tidak ditemukan." }, 404);

  if (data.session.role === "bidan_desa") {
    if (target.role !== "kader_posyandu" || Number(target.desa_id) !== Number(data.session.desa_id)) {
      return jsonResponse({ error: "Bidan Desa hanya dapat menghapus akun Kader Posyandu di desanya sendiri." }, 403);
    }
  }

  await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id).run();

  return jsonResponse({
    ok: true,
    message: `Akun ${target.nama_lengkap} (@${target.username}) berhasil dihapus.`,
  });
}
