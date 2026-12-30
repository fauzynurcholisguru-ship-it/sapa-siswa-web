import {
  verifyPassword,
  hashPassword,
  signSessionToken,
  buildSessionCookie,
  jsonResponse,
} from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => null);
  const identifier = (body?.username || "").trim();
  const password = body?.password || "";

  if (!identifier || !password) {
    return jsonResponse({ error: "Username/No. HP dan Password wajib diisi." }, 400);
  }

  const user = await env.DB.prepare(`
    SELECT u.*, d.nama_desa, d.aktif AS desa_aktif, p.nama_posyandu, p.dusun
    FROM users u
    LEFT JOIN desa d ON d.id = u.desa_id
    LEFT JOIN posyandu p ON p.id = u.posyandu_id
    WHERE (LOWER(u.username) = LOWER(?) OR u.no_hp = ?) AND u.status_aktif = 1
    LIMIT 1
  `).bind(identifier, identifier).first();

  if (!user) {
    return jsonResponse({ error: "Akun tidak ditemukan atau tidak aktif." }, 401);
  }

  const check = await verifyPassword(password, user.password_hash);
  if (!check.valid) {
    return jsonResponse({ error: "Password salah." }, 401);
  }

  // Auto-upgrade seed plain password menjadi PBKDF2-SHA256 secara otomatis
  if (check.needsUpgrade) {
    const newHash = await hashPassword(password);
    await env.DB.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?")
      .bind(newHash, user.id)
      .run();
  }

  if ((user.role === "bidan_desa" || user.role === "kader_posyandu") && Number(user.desa_aktif) !== 1) {
    return jsonResponse({ error: `Desa ${user.nama_desa || ""} belum diaktifkan oleh Super Admin.` }, 403);
  }

  const sessionPayload = {
    type: "petugas",
    id: user.id,
    username: user.username,
    no_hp: user.no_hp || "",
    nama_lengkap: user.nama_lengkap,
    role: user.role,
    desa_id: user.desa_id,
    nama_desa: user.nama_desa,
    posyandu_id: user.posyandu_id,
    nama_posyandu: user.nama_posyandu,
    dusun: user.dusun,
  };

  const token = await signSessionToken(sessionPayload, env);
  return jsonResponse(
    { ok: true, user: sessionPayload },
    200,
    { "Set-Cookie": buildSessionCookie(token, env, request) }
  );
}
