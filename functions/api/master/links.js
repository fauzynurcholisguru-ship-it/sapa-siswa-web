import { jsonResponse, requireRoles } from "../../_lib/auth.js";

const ALLOWED_ROLES = new Set([
  "kader_posyandu",
  "bidan_desa",
  "bidan_koordinator",
  "warga",
  "super_admin",
]);

function normalizeUrl(raw) {
  const s = String(raw || "").trim();
  if (!/^https?:\/\//i.test(s)) return null;
  return s;
}

function normalizeTargetRoles(input) {
  const arr = Array.isArray(input)
    ? input
    : String(input || "").split(",");
  const clean = [];
  for (const item of arr) {
    const r = String(item || "").trim();
    if (ALLOWED_ROLES.has(r) && !clean.includes(r)) clean.push(r);
  }
  return clean;
}

function parseRolesFromRow(row) {
  const raw = row?.target_roles || "kader_posyandu";
  return normalizeTargetRoles(raw);
}

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, [
    "super_admin",
    "bidan_koordinator",
    "bidan_desa",
    "kader_posyandu",
    "warga",
  ]);
  if (err) return err;

  const url = new URL(request.url);
  const showAll = url.searchParams.get("all") === "1" && data.session.role === "super_admin";

  if (showAll) {
    const res = await env.DB.prepare(
      "SELECT * FROM app_links ORDER BY urutan ASC, id ASC"
    ).all();
    const mapped = (res.results || []).map((r) => ({
      ...r,
      target_roles: r.target_roles || "kader_posyandu",
      roles_list: parseRolesFromRow(r),
    }));
    return jsonResponse({ data: mapped });
  }

  const res = await env.DB.prepare(
    "SELECT id, kategori, judul, deskripsi, url, target_roles, urutan, updated_at FROM app_links WHERE aktif = 1 ORDER BY urutan ASC, id ASC"
  ).all();

  const myRole = data.session.role;
  const filtered = (res.results || [])
    .map((r) => ({
      ...r,
      target_roles: r.target_roles || "kader_posyandu",
      roles_list: parseRolesFromRow(r),
    }))
    .filter((r) => r.roles_list.includes(myRole));

  return jsonResponse({ data: filtered });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const judul = String(body?.judul || "").trim();
  const deskripsi = String(body?.deskripsi || "").trim() || null;
  const linkUrl = normalizeUrl(body?.url);
  const kategori = String(body?.kategori || "siklus_hidup").trim();
  const roles = normalizeTargetRoles(body?.target_roles);
  const urutan = Number(body?.urutan || 1) || 1;
  const aktif = body?.aktif === false || body?.aktif === 0 ? 0 : 1;

  if (!judul || !linkUrl) {
    return jsonResponse({ error: "Nama Tab / Judul dan URL valid (diawali http:// atau https://) wajib diisi." }, 400);
  }
  if (roles.length === 0) {
    return jsonResponse({ error: "Pilih minimal 1 target user/peran." }, 400);
  }

  const res = await env.DB.prepare(`
    INSERT INTO app_links (kategori, judul, deskripsi, url, target_roles, urutan, aktif, updated_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(kategori, judul, deskripsi, linkUrl, roles.join(","), urutan, aktif, data.session.id).run();

  return jsonResponse({
    ok: true,
    id: res.meta.last_row_id,
    message: `Tab link "${judul}" berhasil ditambahkan.`,
  }, 201);
}

export async function onRequestPut({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const id = Number(body?.id);
  if (!id) return jsonResponse({ error: "ID link wajib diisi." }, 400);

  const existing = await env.DB.prepare("SELECT * FROM app_links WHERE id = ?").bind(id).first();
  if (!existing) return jsonResponse({ error: "Link tidak ditemukan." }, 404);

  const judul = body.judul !== undefined ? String(body.judul).trim() : existing.judul;
  const deskripsi = body.deskripsi !== undefined ? (String(body.deskripsi).trim() || null) : existing.deskripsi;
  const linkUrl = body.url !== undefined ? normalizeUrl(body.url) : existing.url;
  const roles = body.target_roles !== undefined
    ? normalizeTargetRoles(body.target_roles)
    : parseRolesFromRow(existing);
  const urutan = body.urutan !== undefined ? (Number(body.urutan) || 1) : existing.urutan;
  const aktif = body.aktif !== undefined ? (body.aktif ? 1 : 0) : existing.aktif;

  if (!judul || !linkUrl) {
    return jsonResponse({ error: "Nama Tab / Judul dan URL valid (diawali http:// atau https://) wajib diisi." }, 400);
  }
  if (roles.length === 0) {
    return jsonResponse({ error: "Pilih minimal 1 target user/peran." }, 400);
  }

  await env.DB.prepare(`
    UPDATE app_links
    SET judul = ?, deskripsi = ?, url = ?, target_roles = ?, urutan = ?, aktif = ?, updated_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).bind(judul, deskripsi, linkUrl, roles.join(","), urutan, aktif, data.session.id, id).run();

  return jsonResponse({ ok: true, message: `Tab link "${judul}" berhasil diperbarui.` });
}

export async function onRequestDelete({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin"]);
  if (err) return err;

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!id) return jsonResponse({ error: "Parameter id link wajib diisi." }, 400);

  const existing = await env.DB.prepare("SELECT id, judul FROM app_links WHERE id = ?").bind(id).first();
  if (!existing) return jsonResponse({ error: "Link tidak ditemukan." }, 404);

  await env.DB.prepare("DELETE FROM app_links WHERE id = ?").bind(id).run();
  return jsonResponse({ ok: true, message: `Tab link "${existing.judul}" berhasil dihapus.` });
}
