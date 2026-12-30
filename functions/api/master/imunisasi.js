import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { DEFAULT_MASTER_IMUNISASI, getMasterImunisasiForDesa } from "../../_lib/clinical.js";
import { resolveTenantDesaId } from "../../_lib/db.js";

async function ensureDesaCustomMaster(db, desaId) {
  const existing = await db.prepare(
    "SELECT COUNT(*) AS c FROM master_imunisasi WHERE desa_id = ? AND status_aktif = 1"
  ).bind(desaId).first();
  if (Number(existing?.c || 0) > 0) return;

  const tpl = await db.prepare(
    "SELECT nama_vaksin, fungsi, usia_bulan, urutan FROM master_imunisasi WHERE desa_id = 0 AND status_aktif = 1 ORDER BY usia_bulan ASC, urutan ASC"
  ).all();
  const seedList = (tpl.results && tpl.results.length > 0) ? tpl.results : DEFAULT_MASTER_IMUNISASI;

  const stmts = seedList.map((m, idx) =>
    db.prepare(
      "INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif) VALUES (?, ?, ?, ?, ?, 1)"
    ).bind(desaId, m.nama_vaksin, m.fungsi, Number(m.usia_bulan || 0), Number(m.urutan || idx + 1))
  );
  if (stmts.length > 0) await db.batch(stmts);
}

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu", "warga"]);
  if (err) return err;

  const url = new URL(request.url);
  const desaId = data.session.role === "warga"
    ? Number(data.session.desa_id)
    : (resolveTenantDesaId(data.session, url.searchParams.get("desa_id")) || 0);

  const res = await getMasterImunisasiForDesa(env.DB, desaId);
  return jsonResponse({ data: res.items, is_custom: res.is_custom, desa_id: desaId });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const nama_vaksin = String(body?.nama_vaksin || "").trim();
  const fungsi = String(body?.fungsi || "").trim();
  const usia_bulan = Math.max(0, parseInt(body?.usia_bulan ?? "0", 10) || 0);
  const desaId = data.session.role === "bidan_desa"
    ? Number(data.session.desa_id)
    : Number(body?.desa_id || 0);

  if (!nama_vaksin || !fungsi) {
    return jsonResponse({ error: "Nama imunisasi dan fungsi/manfaatnya wajib diisi." }, 400);
  }

  if (desaId > 0) {
    await ensureDesaCustomMaster(env.DB, desaId);
  }

  const maxRow = await env.DB.prepare(
    "SELECT MAX(urutan) AS m FROM master_imunisasi WHERE desa_id = ?"
  ).bind(desaId).first();
  const nextUrutan = Number(maxRow?.m || 0) + 1;

  const res = await env.DB.prepare(`
    INSERT INTO master_imunisasi (desa_id, nama_vaksin, fungsi, usia_bulan, urutan, status_aktif)
    VALUES (?, ?, ?, ?, ?, 1)
  `).bind(desaId, nama_vaksin, fungsi, usia_bulan, nextUrutan).run();

  return jsonResponse({
    ok: true,
    id: res.meta.last_row_id,
    message: `Imunisasi "${nama_vaksin}" (usia ${usia_bulan} bln) berhasil ditambahkan.`,
  }, 201);
}

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  const nama_vaksin = String(body?.nama_vaksin || "").trim();
  const fungsi = String(body?.fungsi || "").trim();
  const usia_bulan = Math.max(0, parseInt(body?.usia_bulan ?? "0", 10) || 0);
  if (!id || !nama_vaksin || !fungsi) {
    return jsonResponse({ error: "ID, nama vaksin, dan fungsi wajib diisi." }, 400);
  }

  const row = await env.DB.prepare("SELECT * FROM master_imunisasi WHERE id = ?").bind(id).first();
  if (!row) return jsonResponse({ error: "Item master imunisasi tidak ditemukan." }, 404);

  // Jika Bidan Desa mengedit item template (desa_id=0), clone dulu ke desa sendiri lalu update item yang sesuai
  if (data.session.role === "bidan_desa" && Number(row.desa_id) === 0) {
    const desaId = Number(data.session.desa_id);
    await ensureDesaCustomMaster(env.DB, desaId);
    await env.DB.prepare(`
      UPDATE master_imunisasi
      SET nama_vaksin = ?, fungsi = ?, usia_bulan = ?, updated_at = datetime('now')
      WHERE desa_id = ? AND nama_vaksin = ?
    `).bind(nama_vaksin, fungsi, usia_bulan, desaId, row.nama_vaksin).run();
    return jsonResponse({ ok: true, message: `Imunisasi "${nama_vaksin}" berhasil diperbarui untuk desa Anda.` });
  }

  if (data.session.role === "bidan_desa" && Number(row.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: "Akses ditolak untuk desa lain." }, 403);
  }

  await env.DB.prepare(`
    UPDATE master_imunisasi
    SET nama_vaksin = ?, fungsi = ?, usia_bulan = ?, updated_at = datetime('now')
    WHERE id = ?
  `).bind(nama_vaksin, fungsi, usia_bulan, id).run();

  return jsonResponse({ ok: true, message: `Imunisasi "${nama_vaksin}" berhasil diperbarui.` });
}

export async function onRequestDelete({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa"]);
  if (err) return err;

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!id) return jsonResponse({ error: "ID item imunisasi wajib diisi." }, 400);

  const row = await env.DB.prepare("SELECT * FROM master_imunisasi WHERE id = ?").bind(id).first();
  if (!row) return jsonResponse({ error: "Item tidak ditemukan." }, 404);

  if (data.session.role === "bidan_desa" && Number(row.desa_id) === 0) {
    const desaId = Number(data.session.desa_id);
    await ensureDesaCustomMaster(env.DB, desaId);
    await env.DB.prepare(
      "DELETE FROM master_imunisasi WHERE desa_id = ? AND nama_vaksin = ?"
    ).bind(desaId, row.nama_vaksin).run();
    return jsonResponse({ ok: true, message: `Imunisasi "${row.nama_vaksin}" dihapus dari daftar desa Anda.` });
  }

  if (data.session.role === "bidan_desa" && Number(row.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: "Akses ditolak." }, 403);
  }

  await env.DB.prepare("DELETE FROM master_imunisasi WHERE id = ?").bind(id).run();
  return jsonResponse({ ok: true, message: `Imunisasi "${row.nama_vaksin}" berhasil dihapus.` });
}
