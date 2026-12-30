import { jsonResponse, requireRoles } from "../../_lib/auth.js";

export async function onRequestGet({ data, env }) {
  const err = requireRoles(data.session, ["super_admin"]);
  if (err) return err;

  const ibuDummy = await env.DB.prepare("SELECT COUNT(*) AS c FROM ibu WHERE is_dummy = 1").first();
  const ibuAsli = await env.DB.prepare("SELECT COUNT(*) AS c FROM ibu WHERE is_dummy = 0").first();
  const anakDummy = await env.DB.prepare(
    "SELECT COUNT(*) AS c FROM anak WHERE ibu_id IN (SELECT id FROM ibu WHERE is_dummy = 1)"
  ).first();

  return jsonResponse({
    ibu_dummy: Number(ibuDummy?.c || 0),
    anak_dummy: Number(anakDummy?.c || 0),
    ibu_asli: Number(ibuAsli?.c || 0),
  });
}

export async function onRequestPost({ request, data, env }) {
  const err = requireRoles(data.session, ["super_admin"]);
  if (err) return err;

  const body = await request.json().catch(() => null);
  if (body?.action !== "clear") {
    return jsonResponse({ error: "Aksi tidak dikenali. Gunakan action: 'clear'." }, 400);
  }

  const countBefore = await env.DB.prepare("SELECT COUNT(*) AS c FROM ibu WHERE is_dummy = 1").first();
  const totalDummy = Number(countBefore?.c || 0);
  if (totalDummy === 0) {
    return jsonResponse({ ok: true, deleted: 0, message: "Tidak ada data dummy yang tersisa." });
  }

  // Hapus berurutan dari tabel anak -> induk agar bersih total di D1 tanpa menyentuh data asli (is_dummy = 0)
  await env.DB.batch([
    env.DB.prepare("DELETE FROM keluhan_warga WHERE ibu_id IN (SELECT id FROM ibu WHERE is_dummy = 1)"),
    env.DB.prepare("DELETE FROM imunisasi WHERE anak_id IN (SELECT id FROM anak WHERE ibu_id IN (SELECT id FROM ibu WHERE is_dummy = 1))"),
    env.DB.prepare("DELETE FROM penimbangan WHERE anak_id IN (SELECT id FROM anak WHERE ibu_id IN (SELECT id FROM ibu WHERE is_dummy = 1))"),
    env.DB.prepare("DELETE FROM anak WHERE ibu_id IN (SELECT id FROM ibu WHERE is_dummy = 1)"),
    env.DB.prepare("DELETE FROM nifas WHERE ibu_id IN (SELECT id FROM ibu WHERE is_dummy = 1)"),
    env.DB.prepare("DELETE FROM persalinan WHERE ibu_id IN (SELECT id FROM ibu WHERE is_dummy = 1)"),
    env.DB.prepare("DELETE FROM anc WHERE ibu_id IN (SELECT id FROM ibu WHERE is_dummy = 1)"),
    env.DB.prepare("DELETE FROM kehamilan WHERE ibu_id IN (SELECT id FROM ibu WHERE is_dummy = 1)"),
    env.DB.prepare("DELETE FROM riwayat_pindah_desa WHERE ibu_id IN (SELECT id FROM ibu WHERE is_dummy = 1)"),
    env.DB.prepare("DELETE FROM ibu WHERE is_dummy = 1"),
  ]);

  return jsonResponse({
    ok: true,
    deleted: totalDummy,
    message: `Berhasil membersihkan ${totalDummy} data dummy warga beserta seluruh riwayat ANC, persalinan, nifas, balita, penimbangan KMS, dan imunisasi. Data asli & master tetap aman!`,
  });
}
