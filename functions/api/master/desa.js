import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { generateDummyForDesa } from "../../_lib/dummy_generator.js";
import { todayISO } from "../../_lib/clinical.js";

export async function onRequestGet({ request, data, env }) {
  const url = new URL(request.url);
  const onlyActive = url.searchParams.get("aktif") === "1";
  const session = data.session;

  if (onlyActive || !session || !["super_admin", "bidan_koordinator"].includes(session.role)) {
    const res = await env.DB.prepare(
      "SELECT id, kode_desa, nama_desa, aktif, nama_bidan_pj, no_wa_bidan FROM desa WHERE aktif = 1 ORDER BY nama_desa ASC"
    ).all();
    return jsonResponse({ data: res.results || [] });
  }

  const res = await env.DB.prepare(
    "SELECT id, kode_desa, nama_desa, aktif, nama_bidan_pj, no_wa_bidan, updated_at FROM desa ORDER BY aktif DESC, nama_desa ASC"
  ).all();
  return jsonResponse({ data: res.results || [] });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const nama_desa = String(body?.nama_desa || "").trim();
  const kode_desa = String(body?.kode_desa || "").trim() || `DS-${Date.now().toString().slice(-6)}`;
  const aktif = body?.aktif ? 1 : 0;

  if (!nama_desa) return jsonResponse({ error: "Nama desa wajib diisi." }, 400);

  const dup = await env.DB.prepare(
    "SELECT id FROM desa WHERE LOWER(nama_desa) = LOWER(?) OR kode_desa = ?"
  ).bind(nama_desa, kode_desa).first();
  if (dup) return jsonResponse({ error: "Nama desa atau kode desa sudah terdaftar." }, 409);

  const res = await env.DB.prepare(`
    INSERT INTO desa (kode_desa, nama_desa, aktif, nama_bidan_pj, no_wa_bidan)
    VALUES (?, ?, ?, ?, ?)
  `).bind(
    kode_desa, nama_desa, aktif,
    body?.nama_bidan_pj ? String(body.nama_bidan_pj).trim() : null,
    body?.no_wa_bidan ? String(body.no_wa_bidan).trim() : null
  ).run();

  const newDesaId = res.meta.last_row_id;
  let generated = 0;
  if (aktif === 1 && body?.generate_dummy) {
    generated = await generateDummyForDesa(env.DB, newDesaId, todayISO(), data.session.id);
  }

  return jsonResponse({
    ok: true, id: newDesaId, generated_dummy: generated,
    message: generated > 0
      ? `Desa ${nama_desa} berhasil ditambahkan & ${generated} data dummy latihan digenerate.`
      : `Desa ${nama_desa} berhasil ditambahkan.`,
  }, 201);
}

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!id) return jsonResponse({ error: "ID desa wajib diisi." }, 400);

  const existing = await env.DB.prepare("SELECT * FROM desa WHERE id = ?").bind(id).first();
  if (!existing) return jsonResponse({ error: "Desa tidak ditemukan." }, 404);

  const aktif = body.aktif !== undefined ? (body.aktif ? 1 : 0) : existing.aktif;
  const namaDesa = body.nama_desa ? String(body.nama_desa).trim() : existing.nama_desa;
  const kodeDesa = body.kode_desa ? String(body.kode_desa).trim() : existing.kode_desa;

  await env.DB.prepare(`
    UPDATE desa
    SET kode_desa = ?, nama_desa = ?, aktif = ?, nama_bidan_pj = ?, no_wa_bidan = ?, updated_at = datetime('now')
    WHERE id = ?
  `).bind(
    kodeDesa, namaDesa, aktif,
    body.nama_bidan_pj !== undefined ? (String(body.nama_bidan_pj).trim() || null) : existing.nama_bidan_pj,
    body.no_wa_bidan !== undefined ? (String(body.no_wa_bidan).trim() || null) : existing.no_wa_bidan,
    id
  ).run();

  let generated = 0;
  if (aktif === 1 && body.generate_dummy === true) {
    const existingDummy = await env.DB.prepare("SELECT COUNT(*) AS c FROM ibu WHERE desa_id = ? AND is_dummy = 1").bind(id).first();
    if (Number(existingDummy?.c || 0) === 0) {
      generated = await generateDummyForDesa(env.DB, id, todayISO(), data.session.id);
    }
  }

  return jsonResponse({
    ok: true, generated_dummy: generated,
    message: generated > 0
      ? `Desa ${namaDesa} diaktifkan & ${generated} data dummy latihan (termasuk 80 ibu hamil) berhasil digenerate!`
      : `Data desa ${namaDesa} berhasil diperbarui.`,
  });
}

export async function onRequestDelete({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin"]);
  if (err) return err;

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!id) return jsonResponse({ error: "Parameter id desa wajib diisi." }, 400);

  const existing = await env.DB.prepare("SELECT id, nama_desa FROM desa WHERE id = ?").bind(id).first();
  if (!existing) return jsonResponse({ error: "Desa tidak ditemukan." }, 404);

  await env.DB.batch([
    env.DB.prepare("DELETE FROM laporan_posyandu WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM keluhan_warga WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM imunisasi WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM penimbangan WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM anak WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM nifas WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM persalinan WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM anc WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM kehamilan WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM riwayat_pindah_desa WHERE desa_asal_id = ? OR desa_tujuan_id = ?").bind(id, id),
    env.DB.prepare("DELETE FROM ibu WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM users WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM posyandu WHERE desa_id = ?").bind(id),
    env.DB.prepare("DELETE FROM desa WHERE id = ?").bind(id),
  ]);

  return jsonResponse({ ok: true, message: `Desa ${existing.nama_desa} beserta seluruh data terkait berhasil dihapus.` });
}
