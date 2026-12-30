import { jsonResponse, requireRoles } from "../../_lib/auth.js";

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const url = new URL(request.url);
  const kode = (url.searchParams.get("kode") || "").trim().toUpperCase();
  if (!kode) return jsonResponse({ error: "Kode QR wajib diisi." }, 400);

  const ibu = await env.DB.prepare(`
    SELECT i.id, i.kode_qr, i.nama_lengkap, i.desa_id, d.nama_desa, i.status_kia
    FROM ibu i
    JOIN desa d ON d.id = i.desa_id
    WHERE UPPER(i.kode_qr) = ? AND i.status_aktif = 1
    LIMIT 1
  `).bind(kode).first();

  if (!ibu) return jsonResponse({ error: `Kode QR ${kode} tidak ditemukan.` }, 404);

  if ((data.session.role === "bidan_desa" || data.session.role === "kader_posyandu") && Number(ibu.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: `Pasien ${ibu.nama_lengkap} terdaftar di Desa ${ibu.nama_desa}. Gunakan fitur Pindah Domisili jika telah pindah.` }, 403);
  }

  return jsonResponse({ ok: true, ibu });
}
