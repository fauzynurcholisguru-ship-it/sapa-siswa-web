import {
  buildSessionCookie,
  hashPassword,
  jsonResponse,
  requireRoles,
  signSessionToken,
  verifyPassword,
} from "../../_lib/auth.js";

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const nama_lengkap = String(body?.nama_lengkap || "").trim();
  const no_hp = body?.no_hp !== undefined ? (String(body.no_hp).trim() || null) : undefined;
  const old_password = String(body?.old_password || "");
  const new_password = String(body?.new_password || "");

  if (!nama_lengkap) {
    return jsonResponse({ error: "Nama lengkap wajib diisi." }, 400);
  }

  const user = await env.DB.prepare(`
    SELECT u.*, d.nama_desa, p.nama_posyandu, p.dusun
    FROM users u
    LEFT JOIN desa d ON d.id = u.desa_id
    LEFT JOIN posyandu p ON p.id = u.posyandu_id
    WHERE u.id = ?
  `).bind(Number(data.session.id)).first();

  if (!user) return jsonResponse({ error: "Akun tidak ditemukan." }, 404);

  let nextHash = user.password_hash;
  if (new_password) {
    if (new_password.length < 6) {
      return jsonResponse({ error: "Password baru minimal 6 karakter." }, 400);
    }
    if (old_password) {
      const check = await verifyPassword(old_password, user.password_hash);
      if (!check.valid) {
        return jsonResponse({ error: "Password lama tidak sesuai." }, 400);
      }
    }
    nextHash = await hashPassword(new_password);
  }

  const nextNoHp = no_hp !== undefined ? no_hp : user.no_hp;
  await env.DB.prepare(`
    UPDATE users
    SET nama_lengkap = ?, no_hp = ?, password_hash = ?, updated_at = datetime('now')
    WHERE id = ?
  `).bind(nama_lengkap, nextNoHp, nextHash, user.id).run();

  const sessionPayload = {
    type: "petugas",
    id: user.id,
    username: user.username,
    nama_lengkap,
    role: user.role,
    desa_id: user.desa_id,
    nama_desa: user.nama_desa,
    posyandu_id: user.posyandu_id,
    nama_posyandu: user.nama_posyandu,
    dusun: user.dusun,
  };

  const token = await signSessionToken(sessionPayload, env);
  return jsonResponse(
    {
      ok: true,
      user: sessionPayload,
      message: new_password
        ? "Profil & password Anda berhasil diperbarui."
        : "Nama profil berhasil diperbarui.",
    },
    200,
    { "Set-Cookie": buildSessionCookie(token, env, request) }
  );
}
