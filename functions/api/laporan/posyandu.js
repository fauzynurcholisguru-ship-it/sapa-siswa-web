import { jsonResponse, requireRoles } from "../../_lib/auth.js";
import { resolveTenantDesaId } from "../../_lib/db.js";

const VALID_JENIS = new Set(["imunisasi", "kemandirian", "penimbangan"]);

export async function onRequestGet({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_koordinator", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const url = new URL(request.url);
  const tahun = parseInt(url.searchParams.get("tahun") || String(new Date().getFullYear()), 10);
  const bulan = parseInt(url.searchParams.get("bulan") || String(new Date().getMonth() + 1), 10);
  const jenis = (url.searchParams.get("jenis") || "imunisasi").toLowerCase();

  if (!VALID_JENIS.has(jenis)) {
    return jsonResponse({ error: "Jenis laporan tidak valid (imunisasi / kemandirian / penimbangan)." }, 400);
  }

  const desaId = resolveTenantDesaId(data.session, url.searchParams.get("desa_id"));
  const posyanduIdParam = url.searchParams.get("posyandu_id");
  const posyanduId = data.session.role === "kader_posyandu"
    ? Number(data.session.posyandu_id || 0)
    : (posyanduIdParam ? Number(posyanduIdParam) : 0);

  if (!desaId) {
    return jsonResponse({ error: "Desa wajib dipilih." }, 400);
  }

  const desaInfo = await env.DB.prepare(
    "SELECT id, kode_desa, nama_desa, nama_bidan_pj, no_wa_bidan FROM desa WHERE id = ?"
  ).bind(desaId).first();

  let posStmt;
  if (posyanduId) {
    posStmt = env.DB.prepare(
      "SELECT id, nama_posyandu, dusun, nama_kader_pj FROM posyandu WHERE id = ? AND desa_id = ? AND status_aktif = 1"
    ).bind(posyanduId, desaId);
  } else {
    posStmt = env.DB.prepare(
      "SELECT id, nama_posyandu, dusun, nama_kader_pj FROM posyandu WHERE desa_id = ? AND status_aktif = 1 ORDER BY nama_posyandu ASC"
    ).bind(desaId);
  }
  const posyanduList = (await posStmt.all()).results || [];

  const lapStmt = posyanduId
    ? env.DB.prepare(
        "SELECT * FROM laporan_posyandu WHERE desa_id = ? AND posyandu_id = ? AND tahun = ? AND bulan = ? AND jenis = ?"
      ).bind(desaId, posyanduId, tahun, bulan, jenis)
    : env.DB.prepare(
        "SELECT * FROM laporan_posyandu WHERE desa_id = ? AND tahun = ? AND bulan = ? AND jenis = ?"
      ).bind(desaId, tahun, bulan, jenis);

  const lapRows = (await lapStmt.all()).results || [];
  const lapByPos = new Map();
  for (const r of lapRows) {
    let parsed = {};
    try { parsed = JSON.parse(r.data_json || "{}"); } catch {}
    lapByPos.set(Number(r.posyandu_id), {
      id: r.id,
      posyandu_id: r.posyandu_id,
      data: parsed,
      updated_at: r.updated_at,
    });
  }

  const items = posyanduList.map((p) => {
    const found = lapByPos.get(Number(p.id));
    return {
      posyandu_id: p.id,
      nama_posyandu: p.nama_posyandu,
      dusun: p.dusun,
      sudah_isi: Boolean(found),
      updated_at: found?.updated_at || null,
      data: found?.data || {},
    };
  });

  return jsonResponse({
    desa: desaInfo || { id: desaId, nama_desa: "Desa", nama_bidan_pj: "Bidan Desa" },
    tahun,
    bulan,
    jenis,
    items,
  });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin", "bidan_desa", "kader_posyandu"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  const tahun = parseInt(body?.tahun, 10);
  const bulan = parseInt(body?.bulan, 10);
  const jenis = String(body?.jenis || "").toLowerCase();
  const payloadData = body?.data && typeof body.data === "object" ? body.data : null;

  if (!tahun || !bulan || bulan < 1 || bulan > 12 || !VALID_JENIS.has(jenis) || !payloadData) {
    return jsonResponse({ error: "Tahun, bulan (1-12), jenis laporan, dan data isian wajib valid." }, 400);
  }

  const posyanduId = data.session.role === "kader_posyandu"
    ? Number(data.session.posyandu_id || 0)
    : Number(body?.posyandu_id || 0);

  if (!posyanduId) {
    return jsonResponse({ error: "Posyandu wajib dipilih." }, 400);
  }

  const pos = await env.DB.prepare("SELECT id, desa_id, nama_posyandu FROM posyandu WHERE id = ?").bind(posyanduId).first();
  if (!pos) return jsonResponse({ error: "Posyandu tidak ditemukan." }, 404);

  if (["bidan_desa", "kader_posyandu"].includes(data.session.role) && Number(pos.desa_id) !== Number(data.session.desa_id)) {
    return jsonResponse({ error: "Akses ditolak: Posyandu bukan milik desa Anda." }, 403);
  }

  // Sanitasi angka agar tersimpan bersih
  const cleanData = {};
  for (const [k, v] of Object.entries(payloadData)) {
    const num = Number(v);
    cleanData[k] = Number.isFinite(num) && num >= 0 ? num : 0;
  }

  await env.DB.prepare(`
    INSERT INTO laporan_posyandu (desa_id, posyandu_id, tahun, bulan, jenis, data_json, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(posyandu_id, tahun, bulan, jenis)
    DO UPDATE SET data_json = excluded.data_json, updated_by = excluded.updated_by, updated_at = datetime('now')
  `).bind(pos.desa_id, posyanduId, tahun, bulan, jenis, JSON.stringify(cleanData), data.session.id).run();

  return jsonResponse({
    ok: true,
    message: `Laporan ${jenis.toUpperCase()} Posyandu ${pos.nama_posyandu} (${bulan}/${tahun}) berhasil disimpan.`,
  });
}
