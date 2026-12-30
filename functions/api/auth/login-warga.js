import { signSessionToken, buildSessionCookie, jsonResponse } from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => null);
  const nik = String(body?.nik || "").replace(/\s+/g, "");
  const tglLahir = String(body?.tgl_lahir || "").trim();

  if (!nik || !tglLahir) {
    return jsonResponse({ error: "NIK dan Tanggal Lahir wajib diisi." }, 400);
  }

  const ibu = await env.DB.prepare(`
    SELECT i.*, d.nama_desa, d.aktif AS desa_aktif, p.nama_posyandu
    FROM ibu i
    JOIN desa d ON d.id = i.desa_id
    LEFT JOIN posyandu p ON p.id = i.posyandu_id
    WHERE i.nik = ? AND i.tgl_lahir = ? AND i.status_aktif = 1
    LIMIT 1
  `).bind(nik, tglLahir).first();

  if (!ibu) {
    return jsonResponse({ error: "Data tidak ditemukan. Pastikan NIK dan Tanggal Lahir sesuai, atau silakan Daftar Mandiri." }, 401);
  }

  const sessionPayload = {
    type: "warga",
    id: ibu.id,
    ibu_id: ibu.id,
    kode_qr: ibu.kode_qr,
    nik: ibu.nik,
    nama_lengkap: ibu.nama_lengkap,
    role: "warga",
    desa_id: ibu.desa_id,
    nama_desa: ibu.nama_desa,
    posyandu_id: ibu.posyandu_id,
    nama_posyandu: ibu.nama_posyandu,
    status_verifikasi: ibu.status_verifikasi,
    status_kia: ibu.status_kia,
  };

  const token = await signSessionToken(sessionPayload, env);
  return jsonResponse(
    { ok: true, user: sessionPayload },
    200,
    { "Set-Cookie": buildSessionCookie(token, env, request) }
  );
}
