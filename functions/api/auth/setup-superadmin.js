import {
  buildSessionCookie,
  hashPassword,
  jsonResponse,
  signSessionToken,
} from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  const existing = await env.DB.prepare(
    "SELECT COUNT(*) AS c FROM users WHERE role = 'super_admin' AND status_aktif = 1"
  ).first();

  if (Number(existing?.c || 0) > 0) {
    return jsonResponse(
      { error: "Akun Super Admin sudah ada. Setup awal telah dikunci demi keamanan." },
      403
    );
  }

  const body = await request.json().catch(() => null);
  const username = String(body?.username || "").trim().toLowerCase();
  const nama_lengkap = String(body?.nama_lengkap || "").trim();
  const no_hp = String(body?.no_hp || "").trim() || null;
  const password = String(body?.password || "");

  if (!username || !nama_lengkap || password.length < 6) {
    return jsonResponse(
      { error: "Username, Nama Lengkap, dan Password (minimal 6 karakter) wajib diisi." },
      400
    );
  }

  const passwordHash = await hashPassword(password);
  const res = await env.DB.prepare(`
    INSERT INTO users (username, no_hp, nama_lengkap, password_hash, role, desa_id, posyandu_id, status_aktif)
    VALUES (?, ?, ?, ?, 'super_admin', NULL, NULL, 1)
  `).bind(username, no_hp, nama_lengkap, passwordHash).run();

  const sessionPayload = {
    type: "petugas",
    id: res.meta.last_row_id,
    username,
    nama_lengkap,
    role: "super_admin",
    desa_id: null,
    nama_desa: null,
    posyandu_id: null,
    nama_posyandu: null,
    dusun: null,
  };

  const token = await signSessionToken(sessionPayload, env);
  return jsonResponse(
    { ok: true, user: sessionPayload, message: "Akun Super Admin berhasil dibuat & langsung masuk!" },
    201,
    { "Set-Cookie": buildSessionCookie(token, env, request) }
  );
}
