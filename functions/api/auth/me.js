import { jsonResponse } from "../../_lib/auth.js";

export async function onRequestGet({ data, env }) {
  const session = data.session;
  if (!session) {
    return jsonResponse({ authenticated: false, user: null }, 200);
  }

  // Validasi ulang status terbaru di D1 agar perubahan role / verifikasi langsung sinkron
  if (session.type === "warga") {
    const ibu = await env.DB.prepare(`
      SELECT i.id, i.kode_qr, i.nik, i.nama_lengkap, i.desa_id, d.nama_desa,
             i.posyandu_id, p.nama_posyandu, i.status_verifikasi, i.status_kia, i.status_aktif
      FROM ibu i
      JOIN desa d ON d.id = i.desa_id
      LEFT JOIN posyandu p ON p.id = i.posyandu_id
      WHERE i.id = ? AND i.status_aktif = 1
    `).bind(session.ibu_id).first();
    if (!ibu) return jsonResponse({ authenticated: false, user: null }, 200);
    return jsonResponse({
      authenticated: true,
      user: { ...session, ...ibu, ibu_id: ibu.id, role: "warga", type: "warga" },
    });
  } else {
    const u = await env.DB.prepare(`
      SELECT u.id, u.username, u.no_hp, u.nama_lengkap, u.role, u.desa_id, d.nama_desa,
             u.posyandu_id, p.nama_posyandu, p.dusun, u.status_aktif
      FROM users u
      LEFT JOIN desa d ON d.id = u.desa_id
      LEFT JOIN posyandu p ON p.id = u.posyandu_id
      WHERE u.id = ? AND u.status_aktif = 1
    `).bind(session.id).first();
    if (!u) return jsonResponse({ authenticated: false, user: null }, 200);
    return jsonResponse({
      authenticated: true,
      user: { ...session, ...u, type: "petugas" },
    });
  }
}
