// ============================================================================
// SAPA SISWA v3.0 — CLOUDFLARE PAGES FUNCTIONS + D1 BACKEND API
// Zero external dependencies (Pure Web Crypto API + Cloudflare D1)
// ============================================================================

const ALLOWED_TABLES = new Set([
  "pengaturan_sistem", "sekolah", "profil_pengguna", "siswa", "master_atp",
  "struktur_mapel", "pengumuman", "presensi", "scan_rfid_terakhir",
  "hari_libur_absensi", "kalender_pendidikan", "jurnal_mengajar",
  "catatan_siswa", "nilai_rapor", "konfigurasi_nilai",
  "master_eskul_kokurikuler", "nilai_eskul_kokurikuler",
  "arsip_administrasi_guru", "arsip_tahunan",
  "cbt_bank_soal", "cbt_paket_ujian", "cbt_peserta_status", "cbt_hasil_ujian"
]);

const JSON_COLS = new Set([
  "logo_sekolah_list", "target_roles", "kelas_list", "ringkasan",
  "data_snapshot", "soal_json", "jawaban_json"
]);

const BOOL_COLS = new Set([
  "status_aktif", "kunci_absensi", "kunci_administrasi", "aktif",
  "semua_kelas", "tampil_ke_ortu", "mode_arab", "bagikan_ke_sekolah",
  "acak_soal", "acak_opsi", "tampilkan_nilai", "mode_offline_valid", "boleh_pwa", "wajib_apk", "nilai_dirilis"
]);

// --- UTILS ---
function jsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Device-Key"
    }
  });
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}
function fromHex(hex) {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) arr[i] = parseInt(hex.substr(i * 2, 2), 16);
  return arr;
}
function b64uEncode(str) {
  const bytes = typeof str === "string" ? new TextEncoder().encode(str) : new Uint8Array(str);
  let bin = "";
  bytes.forEach(b => bin += String.fromCharCode(b));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64uDecode(str) {
  const pad = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(str || "")));
  return toHex(buf);
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256);
  return `pbkdf2$100000$${toHex(salt)}$${toHex(bits)}`;
}

async function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith("pbkdf2$")) return false;
  const parts = stored.split("$");
  if (parts.length !== 4) return false;
  const iters = parseInt(parts[1], 10);
  const salt = fromHex(parts[2]);
  const expected = parts[3];
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: iters, hash: "SHA-256" }, key, 256);
  return toHex(bits) === expected;
}

async function signJwt(payload, secret) {
  const header = b64uEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64uEncode(JSON.stringify({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30 }));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${header}.${body}`));
  return `${header}.${body}.${b64uEncode(sig)}`;
}

async function verifyJwt(token, secret) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return null;
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const pad = parts[2].replace(/-/g, "+").replace(/_/g, "/") + "===".slice((parts[2].length + 3) % 4);
    const sigBin = atob(pad);
    const sigBytes = new Uint8Array(sigBin.length);
    for (let i = 0; i < sigBin.length; i++) sigBytes[i] = sigBin.charCodeAt(i);
    const ok = await crypto.subtle.verify("HMAC", key, sigBytes, new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;
    const payload = JSON.parse(b64uDecode(parts[1]));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}

function nowWibDateTime() {
  const now = new Date(Date.now() + 7 * 3600 * 1000);
  return {
    tanggal: now.toISOString().slice(0, 10),
    waktu: now.toISOString().slice(11, 19),
    iso: now.toISOString()
  };
}

function sanitizeIdent(name) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) throw new Error("Identifier tidak valid: " + name);
  return name;
}

function normRowOut(row, table) {
  if (!row) return row;
  const out = { ...row };
  delete out.password_hash;
  for (const k of Object.keys(out)) {
    if (JSON_COLS.has(k) && typeof out[k] === "string") {
      try { out[k] = JSON.parse(out[k]); } catch {}
    }
    if (BOOL_COLS.has(k) && (out[k] === 0 || out[k] === 1)) {
      out[k] = out[k] === 1;
    }
  }
  return out;
}

function normValIn(col, val) {
  if (val === undefined) return null;
  if (val === null) return null;
  if (JSON_COLS.has(col)) return typeof val === "string" ? val : JSON.stringify(val);
  if (BOOL_COLS.has(col)) return val ? 1 : 0;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "object") return JSON.stringify(val);
  return val;
}

function normMapelKey(m) {
  const s = String(m || "").trim().toLowerCase().replace(/\s+/g, " ");
  const map = {
    "pai": "pendidikan agama islam", "agama islam": "pendidikan agama islam", "pendidikan agama islam": "pendidikan agama islam",
    "pjok": "pjok", "penjasorkes": "pjok", "olahraga": "pjok",
    "b. inggris": "bahasa inggris", "bahasa inggris": "bahasa inggris",
    "b. indonesia": "bahasa indonesia", "bahasa indonesia": "bahasa indonesia",
    "ppkn": "pendidikan pancasila", "pancasila": "pendidikan pancasila", "pendidikan pancasila": "pendidikan pancasila",
    "kka": "koding dan ka", "koding dan ka": "koding dan ka"
  };
  return map[s] || s;
}

function cbtKelasCocok(targetKelas, siswaKelas) {
  const t = String(targetKelas || "").trim().toUpperCase();
  const s = String(siswaKelas || "").trim().toUpperCase();
  const sGrade = (s.match(/\d+/) || [""])[0];
  if (!t || t === "SEMUA" || t === "ALL") return true;
  const toks = t.split(/[,;]+/).map(x => x.trim()).filter(Boolean);
  return toks.some(tok => tok === s || (sGrade && tok === sGrade));
}

function hitungSkorCbt(soalList, jawaban) {
  const list = Array.isArray(soalList) ? soalList : [];
  const jwb = jawaban && typeof jawaban === "object" ? jawaban : {};
  let totalBobot = 0, skorBobot = 0, benar = 0, salah = 0, total = 0;

  for (let i = 0; i < list.length; i++) {
    const q = list[i] || {};
    total++;
    const id = String(q.id || ("q" + total));
    const tipe = String(q.tipe || "pg").toLowerCase();
    const bobot = Math.max(0, Number(q.bobot ?? 1) || 1);
    totalBobot += bobot;

    if (q.anulir) {
      benar++; skorBobot += bobot;
      continue;
    }

    const kunci = String(q.kunci || "").trim().toUpperCase();
    const jawab = String(jwb[id] || "").trim().toUpperCase();

    if (tipe === "pgk") {
      const kNorm = [...new Set(kunci.split(",").map(x => x.trim()).filter(Boolean))].sort().join(",");
      const jNorm = [...new Set(jawab.split(",").map(x => x.trim()).filter(Boolean))].sort().join(",");
      if (kNorm && kNorm === jNorm) { benar++; skorBobot += bobot; } else { salah++; }
    } else {
      if (kunci && jawab === kunci) { benar++; skorBobot += bobot; } else { salah++; }
    }
  }
  const skor = totalBobot > 0 ? Math.round((skorBobot / totalBobot) * 10000) / 100 : 0;
  return { skor, benar, salah, total };
}

async function getAuthUser(request, env) {
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  const secret = env.JWT_SECRET || "SAPA_SISWA_DEFAULT_SECRET_CHANGE_ME_2026";
  const payload = await verifyJwt(auth.slice(7).trim(), secret);
  if (!payload || !payload.sub) return null;
  const user = await env.DB.prepare("SELECT * FROM profil_pengguna WHERE id = ?").bind(payload.sub).first();
  if (!user) return null;
  return normRowOut(user, "profil_pengguna");
}

async function isAbsensiLibur(env, sekolahId, tanggal, kelas = "") {
  if (!tanggal) return { libur: false, jenis: "", alasan: "" };
  const parts = String(tanggal).slice(0, 10).split("-");
  const d = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
  if (d.getUTCDay() === 0) return { libur: true, jenis: "minggu", alasan: "Hari Minggu (Absensi tidak dihitung)" };
  const row = await env.DB.prepare("SELECT * FROM hari_libur_absensi WHERE sekolah_id = ? AND tanggal = ?").bind(sekolahId, String(tanggal).slice(0, 10)).first();
  if (row) {
    if (row.semua_kelas === 1) return { libur: true, jenis: "libur", alasan: row.keterangan || "Absensi dimatikan Admin Sekolah" };
    const klsClean = String(kelas || "").trim().toUpperCase();
    let list = [];
    try { list = JSON.parse(row.kelas_list || "[]"); } catch {}
    if (klsClean && list.map(x => String(x).trim().toUpperCase()).includes(klsClean)) {
      return { libur: true, jenis: "libur", alasan: row.keterangan || "Absensi dimatikan Admin Sekolah" };
    }
  }
  return { libur: false, jenis: "", alasan: "" };
}

async function isLocked(env, user, type) {
  if (!user || user.role === "superadmin") return false;
  if (type === "absensi" && user.kunci_absensi) return true;
  if (type === "admin" && user.kunci_administrasi) return true;
  if (user.sekolah_id) {
    const sek = await env.DB.prepare("SELECT kunci_absensi, kunci_administrasi FROM sekolah WHERE id = ?").bind(user.sekolah_id).first();
    if (sek) {
      if (type === "absensi" && sek.kunci_absensi === 1) return true;
      if (type === "admin" && sek.kunci_administrasi === 1) return true;
    }
  }
  return false;
}

// ============================================================================
// MAIN ROUTER
// ============================================================================
export async function onRequest(context) {
  const { request, env, params } = context;
  if (request.method === "OPTIONS") return jsonRes({ ok: true });

  const pathArr = Array.isArray(params.path) ? params.path : (params.path ? [params.path] : []);
  const route = pathArr.join("/");
  const jwtSecret = env.JWT_SECRET || "SAPA_SISWA_DEFAULT_SECRET_CHANGE_ME_2026";

  try {
    if (!env.DB) return jsonRes({ error: { message: "Binding Database D1 (DB) belum dikonfigurasi di Cloudflare Pages." } }, 500);

    // ------------------------------------------------------------------------
    // 1. AUTH ENDPOINTS (/api/auth/*)
    // ------------------------------------------------------------------------
    if (route === "auth/signin") {
      const { email, password } = await request.json();
      const row = await env.DB.prepare("SELECT * FROM profil_pengguna WHERE LOWER(email) = LOWER(?)").bind(String(email || "").trim()).first();
      if (!row) return jsonRes({ error: { message: "Email atau password salah." } }, 401);
      const valid = await verifyPassword(String(password || ""), row.password_hash);
      if (!valid) return jsonRes({ error: { message: "Email atau password salah." } }, 401);
      if (row.status !== "Aktif") return jsonRes({ error: { message: "Akun sedang berstatus NONAKTIF." } }, 403);
      const token = await signJwt({ sub: row.id, role: row.role, email: row.email }, jwtSecret);
      const user = normRowOut(row, "profil_pengguna");
      return jsonRes({ data: { session: { access_token: token, user }, user }, error: null });
    }

    if (route === "auth/signup") {
      const body = await request.json();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const meta = body.options?.data || {};
      if (!email || password.length < 6) return jsonRes({ error: { message: "Email wajib diisi & password minimal 6 karakter." } }, 400);

      const exists = await env.DB.prepare("SELECT id FROM profil_pengguna WHERE LOWER(email) = ?").bind(email).first();
      if (exists) return jsonRes({ error: { message: "Email sudah terdaftar." } }, 400);

      const caller = await getAuthUser(request, env);
      let role = String(meta.role || "pendidik");
      // Hanya superadmin/admin yg bisa membuat role admin/kepsek
      if (!caller || !["superadmin", "admin"].includes(caller.role)) {
        return jsonRes({ error: { message: "Pendaftaran mandiri dinonaktifkan. Pembuatan akun guru dilakukan oleh Admin Sekolah." } }, 403);
      }
      if ((role === "admin" || role === "kepsek") && (!caller || !["superadmin", "admin"].includes(caller.role))) {
        return jsonRes({ error: { message: "Tidak diizinkan membuat akun dengan role tersebut." } }, 403);
      }
      const sekolahId = meta.sekolah_id || (caller ? caller.sekolah_id : null) || null;
      const id = crypto.randomUUID();
      const hash = await hashPassword(password);
      const isMgmt = ["admin", "kepsek", "superadmin"].includes(role);

      await env.DB.prepare(`
        INSERT INTO profil_pengguna (id, sekolah_id, email, password_hash, nama_lengkap, nip, role, peran_guru, kelas_pengampu, mapel_pengampu, wali_kelas_rombel, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif')
      `).bind(
        id, sekolahId, email, hash,
        String(meta.nama_lengkap || "Pendidik").trim(),
        String(meta.nip || "").trim(),
        role,
        String(meta.peran_guru || (role === "kepsek" ? "Kepala Sekolah" : (role === "admin" ? "Operator Admin" : "Guru Kelas"))),
        isMgmt ? "" : String(meta.kelas_pengampu || ""),
        isMgmt ? "" : String(meta.mapel_pengampu || ""),
        isMgmt ? "" : String(meta.wali_kelas_rombel || "").trim().toUpperCase()
      ).run();

      const token = await signJwt({ sub: id, role, email }, jwtSecret);
      const created = normRowOut(await env.DB.prepare("SELECT * FROM profil_pengguna WHERE id = ?").bind(id).first(), "profil_pengguna");
      return jsonRes({ data: { session: { access_token: token, user: created }, user: created }, error: null });
    }

    if (route === "auth/session") {
      const user = await getAuthUser(request, env);
      if (!user) return jsonRes({ data: { session: null }, error: null });
      const token = (request.headers.get("Authorization") || "").slice(7).trim();
      return jsonRes({ data: { session: { access_token: token, user } }, error: null });
    }

    // ------------------------------------------------------------------------
    // 2. SHORTCUT ENDPOINT KHUSUS ESP8266 / ESP32 RFID OFFLINE
    //    POST /api/rfid/tap  { uid, tanggal?, waktu? }
    // ------------------------------------------------------------------------
    if (route === "rfid/tap") {
      const body = await request.json();
      const res = await handleRpc(env, null, "catat_tap_rfid", {
        p_uid: body.uid || body.p_uid || "",
        p_tanggal: body.tanggal || body.p_tanggal || null,
        p_waktu: body.waktu || body.p_waktu || null
      });
      return jsonRes(res.data || res);
    }

    // ------------------------------------------------------------------------
    
    // 1b. GOOGLE DRIVE OAUTH PER USER / SEKOLAH / SUPERADMIN
    if (route === "gdrive/oauth-url") {
      const user = await getAuthUser(request, env);
      if (!user) return jsonRes({ error: { message: "Harus login." } }, 401);
      const sys = await env.DB.prepare("SELECT gdrive_client_id FROM pengaturan_sistem WHERE id = 1").first();
      const clientId = sys?.gdrive_client_id || env.GOOGLE_CLIENT_ID || "";
      if (!clientId) return jsonRes({ error: { message: "Google OAuth Client ID belum diatur oleh Super Admin." } }, 400);
      const origin = new URL(request.url).origin;
      const redirectUri = `${origin}/api/gdrive/callback`;
      const state = b64uEncode(JSON.stringify({ uid: user.id, role: user.role, sekolah_id: user.sekolah_id, origin }));
      const scope = encodeURIComponent("https://www.googleapis.com/auth/drive.file email");
      const url = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&access_type=offline&prompt=consent&scope=${scope}&state=${encodeURIComponent(state)}`;
      return jsonRes({ data: { url }, error: null });
    }

    if (request.method === "GET" && route === "gdrive/callback") {
      const u = new URL(request.url);
      const code = u.searchParams.get("code") || "";
      const stateRaw = u.searchParams.get("state") || "";
      let st = {};
      try { st = JSON.parse(b64uDecode(stateRaw)); } catch {}
      const origin = st.origin || u.origin;

      if (!code || !st.uid) {
        return new Response(`<html><body><script>window.opener?.postMessage({type:'GDRIVE_OAUTH_DONE',ok:false,error:'Kode OAuth tidak valid'},'*');window.close();</script>Gagal OAuth.</body></html>`, { headers: { "Content-Type": "text/html;charset=utf-8" } });
      }
      const sys = await env.DB.prepare("SELECT gdrive_client_id, gdrive_client_secret FROM pengaturan_sistem WHERE id = 1").first();
      const clientId = sys?.gdrive_client_id || env.GOOGLE_CLIENT_ID || "";
      const clientSecret = sys?.gdrive_client_secret || env.GOOGLE_CLIENT_SECRET || "";
      const redirectUri = `${u.origin}/api/gdrive/callback`;

      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code, client_id: clientId, client_secret: clientSecret,
          redirect_uri: redirectUri, grant_type: "authorization_code"
        })
      });
      const tokenJson = await tokenRes.json().catch(() => ({}));
      if (!tokenJson.access_token) {
        return new Response(`<html><body><script>window.opener?.postMessage({type:'GDRIVE_OAUTH_DONE',ok:false,error:'Gagal tukar token Google Drive'},'*');window.close();</script>Gagal tukar token.</body></html>`, { headers: { "Content-Type": "text/html;charset=utf-8" } });
      }

      let emailGoogle = "";
      try {
        const infoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", { headers: { Authorization: "Bearer " + tokenJson.access_token } });
        const infoJson = await infoRes.json().catch(() => ({}));
        emailGoogle = infoJson.email || "";
      } catch {}

      if (tokenJson.refresh_token) {
        await env.DB.prepare("UPDATE profil_pengguna SET gdrive_refresh_token = ?, gdrive_email = ? WHERE id = ?")
          .bind(tokenJson.refresh_token, emailGoogle, st.uid).run();
        if (st.role === "admin" && st.sekolah_id) {
          await env.DB.prepare("UPDATE sekolah SET gdrive_refresh_token = ?, gdrive_email = ? WHERE id = ?")
            .bind(tokenJson.refresh_token, emailGoogle, st.sekolah_id).run();
        }
        if (st.role === "superadmin") {
          await env.DB.prepare("UPDATE pengaturan_sistem SET gdrive_refresh_token = ?, gdrive_email = ? WHERE id = 1")
            .bind(tokenJson.refresh_token, emailGoogle).run();
        }
      }

      return new Response(`<html><body style="font-family:sans-serif;background:#09090b;color:#facc15;padding:24px;"><h3>Google Drive Terhubung!</h3><p style="color:#fff;">Akun: ${emailGoogle || "Google Drive"}</p><script>window.opener?.postMessage({type:'GDRIVE_OAUTH_DONE',ok:true,email:${JSON.stringify(emailGoogle)}},'*');setTimeout(()=>window.close(),1200);</script></body></html>`, { headers: { "Content-Type": "text/html;charset=utf-8" } });
    }

    if (route === "gdrive/disconnect") {
      const user = await getAuthUser(request, env);
      if (!user) return jsonRes({ error: { message: "Harus login." } }, 401);
      await env.DB.prepare("UPDATE profil_pengguna SET gdrive_refresh_token = '', gdrive_email = '' WHERE id = ?").bind(user.id).run();
      if (user.role === "admin" && user.sekolah_id) {
        await env.DB.prepare("UPDATE sekolah SET gdrive_refresh_token = '', gdrive_email = '' WHERE id = ?").bind(user.sekolah_id).run();
      }
      if (user.role === "superadmin") {
        await env.DB.prepare("UPDATE pengaturan_sistem SET gdrive_refresh_token = '', gdrive_email = '' WHERE id = 1").run();
      }
      return jsonRes({ data: { ok: true }, error: null });
    }

    if (route === "gdrive/upload") {
      const user = await getAuthUser(request, env);
      if (!user) return jsonRes({ error: { message: "Harus login." } }, 401);
      const body = await request.json();
      const sys = await env.DB.prepare("SELECT * FROM pengaturan_sistem WHERE id = 1").first();
      const clientId = sys?.gdrive_client_id || env.GOOGLE_CLIENT_ID || "";
      const clientSecret = sys?.gdrive_client_secret || env.GOOGLE_CLIENT_SECRET || "";

      let refreshToken = "";
      let parentFolderId = "";
      if (body.scope === "superadmin" && user.role === "superadmin") {
        refreshToken = sys?.gdrive_refresh_token || "";
        parentFolderId = sys?.gdrive_root_folder_id || sys?.gdrive_folder_id || "";
      } else if (body.scope === "admin" && ["admin", "superadmin"].includes(user.role)) {
        const sek = await env.DB.prepare("SELECT gdrive_refresh_token, gdrive_folder_id FROM sekolah WHERE id = ?").bind(user.sekolah_id).first();
        refreshToken = sek?.gdrive_refresh_token || "";
        parentFolderId = sek?.gdrive_folder_id || "";
      } else {
        const prof = await env.DB.prepare("SELECT gdrive_refresh_token, gdrive_folder_id FROM profil_pengguna WHERE id = ?").bind(user.id).first();
        refreshToken = prof?.gdrive_refresh_token || "";
        parentFolderId = prof?.gdrive_folder_id || "";
      }

      if (!refreshToken || !clientId || !clientSecret) {
        return jsonRes({ error: { message: "Google Drive OAuth belum terhubung untuk akun ini. Hubungkan OAuth di menu Pengaturan terlebih dahulu." } }, 400);
      }

      const refRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId, client_secret: clientSecret,
          refresh_token: refreshToken, grant_type: "refresh_token"
        })
      });
      const refJson = await refRes.json().catch(() => ({}));
      if (!refJson.access_token) return jsonRes({ error: { message: "Token OAuth Google Drive kedaluwarsa. Hubungkan ulang OAuth." } }, 401);

      const accessToken = refJson.access_token;
      const folderName = String(body.folderName || "SAPA_SISWA").replace(/[\\/:*?"<>|]/g, "_");
      let targetFolderId = parentFolderId;

      if (!targetFolderId) {
        const q = encodeURIComponent(`name='${folderName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
        const findRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`, { headers: { Authorization: "Bearer " + accessToken } });
        const findJson = await findRes.json().catch(() => ({}));
        if (findJson.files && findJson.files.length) {
          targetFolderId = findJson.files[0].id;
        } else {
          const mkRes = await fetch("https://www.googleapis.com/drive/v3/files", {
            method: "POST",
            headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
            body: JSON.stringify({ name: folderName, mimeType: "application/vnd.google-apps.folder" })
          });
          const mkJson = await mkRes.json().catch(() => ({}));
          targetFolderId = mkJson.id || "";
        }
      }

      const boundary = "SAPA_BOUNDARY_" + crypto.randomUUID().replace(/-/g, "");
      const meta = { name: body.fileName || ("arsip_" + Date.now() + ".html"), ...(targetFolderId ? { parents: [targetFolderId] } : {}) };
      const mime = body.mimeType || "text/html";
      const multipart =
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
        `--${boundary}\r\nContent-Type: ${mime}\r\nContent-Transfer-Encoding: base64\r\n\r\n${body.base64Data || ""}\r\n` +
        `--${boundary}--`;

      const upRes = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink", {
        method: "POST",
        headers: { Authorization: "Bearer " + accessToken, "Content-Type": `multipart/related; boundary=${boundary}` },
        body: multipart
      });
      const upJson = await upRes.json().catch(() => ({}));
      if (!upJson.id) return jsonRes({ error: { message: "Gagal mengunggah file ke Google Drive." } }, 500);
      return jsonRes({ data: { ok: true, fileId: upJson.id, webUrl: upJson.webViewLink || `https://drive.google.com/file/d/${upJson.id}/view`, directUrl: `https://lh3.googleusercontent.com/d/${upJson.id}` }, error: null });
    }

    // 3. RPC ENDPOINTS (/api/rpc/:name)
    // ------------------------------------------------------------------------
    if (route.startsWith("rpc/")) {
      const rpcName = route.slice(4);
      const args = await request.json().catch(() => ({}));
      const user = await getAuthUser(request, env);
      const result = await handleRpc(env, user, rpcName, args);
      return jsonRes(result);
    }

    // ------------------------------------------------------------------------
    // 4. GENERIC DB ENDPOINT (/api/db)
    // ------------------------------------------------------------------------
    if (route === "db") {
      const reqBody = await request.json();
      const user = await getAuthUser(request, env);
      const result = await handleDb(env, user, reqBody);
      return jsonRes(result);
    }

    return jsonRes({ error: { message: "Endpoint tidak ditemukan: " + route } }, 404);
  } catch (err) {
    return jsonRes({ data: null, error: { message: err?.message || String(err) } }, 500);
  }
}

// ============================================================================
// GENERIC DB QUERY ENGINE WITH RBAC & JOINS
// ============================================================================
async function handleDb(env, user, q) {
  const table = sanitizeIdent(q.table);
  if (!ALLOWED_TABLES.has(table)) return { data: null, error: { message: "Tabel tidak diizinkan: " + table } };
  if (!user) return { data: null, error: { message: "Autentikasi diperlukan." } };

  const action = q.action || "select";
  const filters = Array.isArray(q.filters) ? q.filters : [];

  // Enforce school lock on write operations
  if (action !== "select" && user.role !== "superadmin") {
    if (table === "presensi" && await isLocked(env, user, "absensi")) {
      return { data: null, error: { message: "Fitur Absensi sedang dikunci oleh Super Admin." } };
    }
    if (["jurnal_mengajar", "catatan_siswa", "nilai_rapor", "konfigurasi_nilai", "nilai_eskul_kokurikuler", "arsip_administrasi_guru", "cbt_paket_ujian"].includes(table) && await isLocked(env, user, "admin")) {
      return { data: null, error: { message: "Fitur Administrasi sedang dikunci oleh Super Admin." } };
    }
  }

  // Enforce tenant scoping on reads/writes for non-superadmin
  const scopedTables = new Set([
    "siswa", "presensi", "jurnal_mengajar", "catatan_siswa", "nilai_rapor",
    "konfigurasi_nilai", "master_eskul_kokurikuler", "nilai_eskul_kokurikuler",
    "hari_libur_absensi", "arsip_administrasi_guru", "arsip_tahunan",
    "cbt_paket_ujian", "cbt_peserta_status", "cbt_hasil_ujian"
  ]);

  if (action === "select") {
    const whereParts = [];
    const binds = [];

    if (user.role !== "superadmin") {
      if (scopedTables.has(table) && user.sekolah_id) {
        whereParts.push("sekolah_id = ?");
        binds.push(user.sekolah_id);
      } else if (table === "cbt_bank_soal") {
        whereParts.push("(guru_id = ? OR (sekolah_id = ? AND (bagikan_ke_sekolah = 1 OR ? IN ('admin','kepsek'))))");
        binds.push(user.id, user.sekolah_id || "", user.role);
      }
    }

    buildWhere(filters, whereParts, binds);

    if (q.countOnly) {
      const sql = `SELECT COUNT(*) AS cnt FROM ${table}` + (whereParts.length ? " WHERE " + whereParts.join(" AND ") : "");
      const row = await env.DB.prepare(sql).bind(...binds).first();
      return { data: null, count: row ? row.cnt : 0, error: null };
    }

    let sql = `SELECT * FROM ${table}`;
    if (whereParts.length) sql += " WHERE " + whereParts.join(" AND ");
    if (Array.isArray(q.orders) && q.orders.length) {
      sql += " ORDER BY " + q.orders.map(o => `${sanitizeIdent(o.col)} ${o.ascending === false ? "DESC" : "ASC"}`).join(", ");
    }
    if (q.range && Number.isInteger(q.range.from) && Number.isInteger(q.range.to)) {
      const lim = Math.max(0, q.range.to - q.range.from + 1);
      sql += ` LIMIT ${lim} OFFSET ${Math.max(0, q.range.from)}`;
    } else if (Number.isInteger(q.limit)) {
      sql += ` LIMIT ${Math.max(1, q.limit)}`;
    }

    const res = await env.DB.prepare(sql).bind(...binds).all();
    let rows = (res.results || []).map(r => normRowOut(r, table));

    // Handle embedded relational joins like "*, sekolah(nama_sekolah)", "*, siswa(nama_siswa, nisn, nipd)", "*, profil_pengguna(nama_lengkap)"
    const selStr = String(q.select || "*");
    if (rows.length && selStr.includes("(")) {
      rows = await hydrateRelations(env, rows, selStr);
    }

    if (q.single) {
      if (!rows.length) return { data: null, error: { message: "Data tidak ditemukan." } };
      return { data: rows[0], error: null };
    }
    if (q.maybeSingle) {
      return { data: rows[0] || null, error: null };
    }
    return { data: rows, error: null };
  }

  if (action === "insert" || action === "upsert") {
    const items = Array.isArray(q.payload) ? q.payload : [q.payload];
    if (!items.length) return { data: [], error: null };

    const stmts = [];
    for (const rawItem of items) {
      const item = { ...rawItem };
      if (!item.id && table !== "pengaturan_sistem" && table !== "scan_rfid_terakhir") {
        item.id = crypto.randomUUID();
      }
      if (user.role !== "superadmin" && scopedTables.has(table) && !item.sekolah_id) {
        item.sekolah_id = user.sekolah_id;
      }
      const cols = Object.keys(item).map(sanitizeIdent);
      const vals = cols.map(c => normValIn(c, item[c]));
      const placeholders = cols.map(() => "?").join(", ");

      let sql = `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${placeholders})`;
      if (action === "upsert" && q.onConflict) {
        const conflictCols = String(q.onConflict).split(",").map(c => sanitizeIdent(c.trim()));
        const updateCols = cols.filter(c => c !== "id" && !conflictCols.includes(c));
        if (updateCols.length) {
          sql += ` ON CONFLICT(${conflictCols.join(", ")}) DO UPDATE SET ` + updateCols.map(c => `${c} = excluded.${c}`).join(", ");
        } else {
          sql += ` ON CONFLICT(${conflictCols.join(", ")}) DO NOTHING`;
        }
      }
      stmts.push(env.DB.prepare(sql).bind(...vals));
    }
    await env.DB.batch(stmts);
    return { data: items, error: null };
  }

  if (action === "update") {
    const item = { ...(q.payload || {}) };
    // Kunci peran & role guru jika yg update bukan admin/superadmin
    if (table === "profil_pengguna" && !["admin", "superadmin"].includes(user.role)) {
      delete item.peran_guru;
      delete item.role;
      delete item.sekolah_id;
      delete item.status;
      delete item.wali_kelas_rombel;
      delete item.kelas_pengampu;
      delete item.mapel_pengampu;
    }
    const cols = Object.keys(item).map(sanitizeIdent);
    if (!cols.length) return { data: [], error: null };
    const setSql = cols.map(c => `${c} = ?`).join(", ");
    const binds = cols.map(c => normValIn(c, item[c]));

    const whereParts = [];
    if (user.role !== "superadmin" && scopedTables.has(table) && user.sekolah_id) {
      whereParts.push("sekolah_id = ?");
      binds.push(user.sekolah_id);
    }
    buildWhere(filters, whereParts, binds);
    if (!whereParts.length) return { data: null, error: { message: "Update tanpa filter ditolak." } };

    const sql = `UPDATE ${table} SET ${setSql} WHERE ${whereParts.join(" AND ")}`;
    await env.DB.prepare(sql).bind(...binds).run();
    return { data: [item], error: null };
  }

  if (action === "delete") {
    const whereParts = [];
    const binds = [];
    if (user.role !== "superadmin" && scopedTables.has(table) && user.sekolah_id) {
      whereParts.push("sekolah_id = ?");
      binds.push(user.sekolah_id);
    }
    buildWhere(filters, whereParts, binds);
    if (!whereParts.length && user.role !== "superadmin") {
      return { data: null, error: { message: "Delete tanpa filter ditolak." } };
    }
    const sql = `DELETE FROM ${table}` + (whereParts.length ? " WHERE " + whereParts.join(" AND ") : "");
    await env.DB.prepare(sql).bind(...binds).run();
    return { data: [], error: null };
  }

  return { data: null, error: { message: "Aksi DB tidak dikenal: " + action } };
}

function buildWhere(filters, whereParts, binds) {
  for (const f of filters) {
    if (f.op === "or") {
      // Parse simple Supabase .or("sekolah_id.is.null,sekolah_id.eq.xxx")
      const clauses = String(f.val || "").split(",").map(part => {
        const m = part.trim().match(/^([a-zA-Z0-9_]+)\.(eq|is)\.(.*)$/);
        if (!m) return null;
        const c = sanitizeIdent(m[1]);
        if (m[2] === "is" && m[3].toLowerCase() === "null") return `${c} IS NULL`;
        binds.push(m[3]);
        return `${c} = ?`;
      }).filter(Boolean);
      if (clauses.length) whereParts.push(`(${clauses.join(" OR ")})`);
      continue;
    }
    const col = sanitizeIdent(f.col);
    if (f.op === "eq") { whereParts.push(`${col} = ?`); binds.push(normValIn(col, f.val)); }
    else if (f.op === "neq") { whereParts.push(`${col} != ?`); binds.push(normValIn(col, f.val)); }
    else if (f.op === "gte") { whereParts.push(`${col} >= ?`); binds.push(f.val); }
    else if (f.op === "lte") { whereParts.push(`${col} <= ?`); binds.push(f.val); }
    else if (f.op === "is") {
      if (f.val === null) whereParts.push(`${col} IS NULL`);
      else { whereParts.push(`${col} = ?`); binds.push(normValIn(col, f.val)); }
    }
    else if (f.op === "in" && Array.isArray(f.val) && f.val.length) {
      whereParts.push(`${col} IN (${f.val.map(() => "?").join(",")})`);
      f.val.forEach(v => binds.push(v));
    }
    else if (f.op === "contains" && Array.isArray(f.val)) {
      for (const v of f.val) {
        whereParts.push(`${col} LIKE ?`);
        binds.push(`%"${String(v)}"%`);
      }
    }
  }
}

async function hydrateRelations(env, rows, selStr) {
  const rels = [
    { name: "sekolah", fk: "sekolah_id" },
    { name: "siswa", fk: "siswa_id" },
    { name: "profil_pengguna", fk: "guru_id" }
  ];
  for (const rel of rels) {
    if (!new RegExp(`\\b${rel.name}\\s*\\(`).test(selStr)) continue;
    const ids = [...new Set(rows.map(r => r[rel.fk]).filter(Boolean))];
    if (!ids.length) continue;
    const placeholders = ids.map(() => "?").join(",");
    const res = await env.DB.prepare(`SELECT * FROM ${rel.name} WHERE id IN (${placeholders})`).bind(...ids).all();
    const map = {};
    (res.results || []).forEach(x => { map[x.id] = normRowOut(x, rel.name); });
    rows.forEach(r => { r[rel.name] = map[r[rel.fk]] || null; });
  }
  return rows;
}

// ============================================================================
// RPC IMPLEMENTATIONS (100% COMPATIBLE WITH SAPA FRONTEND + NEW v3.0 FEATURES)
// ============================================================================
async function handleRpc(env, user, name, p) {
  // 1. Publik: pengaturan login & daftar sekolah aktif
  if (name === "get_pengaturan_publik") {
    const sys = await env.DB.prepare("SELECT footer_text, logo_sekolah_list FROM pengaturan_sistem WHERE id = 1").first();
    return { data: normRowOut(sys || { footer_text: "© 2026 SAPA SISWA", logo_sekolah_list: "[]" }, "pengaturan_sistem"), error: null };
  }
  if (name === "get_sekolah_aktif") {
    const res = await env.DB.prepare("SELECT id, npsn, nama_sekolah, jenjang FROM sekolah WHERE status_aktif = 1 ORDER BY nama_sekolah ASC").all();
    return { data: res.results || [], error: null };
  }

  // 2. ESP8266 / ESP32 / HP NFC Tap (Mendukung p_tanggal & p_waktu dari antrean offline ESP8266!)
  if (name === "catat_tap_rfid") {
    const uid = String(p.p_uid || "").trim().toUpperCase();
    const nowWib = nowWibDateTime();
    const tgl = (p.p_tanggal && /^\d{4}-\d{2}-\d{2}$/.test(p.p_tanggal)) ? p.p_tanggal : nowWib.tanggal;
    const jam = (p.p_waktu && /^\d{2}:\d{2}(:\d{2})?$/.test(p.p_waktu)) ? (p.p_waktu.length === 5 ? p.p_waktu + ":00" : p.p_waktu) : nowWib.waktu;

    await env.DB.prepare("INSERT INTO scan_rfid_terakhir (id, uid, scanned_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET uid = excluded.uid, scanned_at = excluded.scanned_at")
      .bind(uid, nowWib.iso).run();

    const siswa = await env.DB.prepare("SELECT * FROM siswa WHERE UPPER(TRIM(uid_rfid)) = ? AND status = 'AKTIF' LIMIT 1").bind(uid).first();
    if (!siswa) return { data: { sukses: false, judul: "Kartu Tidak Dikenal", pesan: "Kartu belum terdaftar", uid }, error: null };

    const sek = await env.DB.prepare("SELECT * FROM sekolah WHERE id = ?").bind(siswa.sekolah_id).first();
    if (sek && sek.kunci_absensi === 1) return { data: { sukses: false, judul: "Absensi Terkunci", pesan: "Fitur absensi sekolah sedang dikunci Super Admin.", uid }, error: null };

    const lib = await isAbsensiLibur(env, siswa.sekolah_id, tgl, siswa.kelas);
    if (lib.libur) return { data: { sukses: false, judul: "Absensi Libur / Nonaktif", pesan: lib.alasan, uid }, error: null };

    const existing = await env.DB.prepare("SELECT * FROM presensi WHERE siswa_id = ? AND tanggal = ? AND mapel = 'Tematik'").bind(siswa.id, tgl).first();
    const batas = (sek?.jam_masuk_batas || "07:15:00").slice(0, 8);
    const ket = jam > batas ? "Terlambat" : "Tepat Waktu";
    const sumber = (p.p_tanggal || p.p_waktu) ? "Mesin Kartu (Sync Offline)" : "Mesin Kartu";

    if (!existing) {
      await env.DB.prepare("INSERT INTO presensi (id, sekolah_id, siswa_id, tanggal, kelas, mapel, status, waktu_masuk, sumber_input, keterangan) VALUES (?, ?, ?, ?, ?, 'Tematik', 'H', ?, ?, ?)")
        .bind(crypto.randomUUID(), siswa.sekolah_id, siswa.id, tgl, siswa.kelas, jam, sumber, ket).run();
      return { data: { sukses: true, sudah_absen: false, judul: "Presensi Berhasil", nama: siswa.nama_siswa, kelas: siswa.kelas, status: "Hadir", waktu: jam, keterangan: ket }, error: null };
    } else {
      let finalJam = existing.waktu_masuk || jam;
      if (!existing.waktu_masuk || jam < existing.waktu_masuk) {
        finalJam = jam;
        const newKet = jam > batas ? "Terlambat" : "Tepat Waktu";
        await env.DB.prepare("UPDATE presensi SET waktu_masuk = ?, status = 'H', sumber_input = ?, keterangan = ? WHERE id = ?")
          .bind(jam, sumber, newKet, existing.id).run();
      }
      return { data: { sukses: true, sudah_absen: true, judul: "Presensi Sudah Dilakukan", nama: siswa.nama_siswa, kelas: siswa.kelas, status: "Hadir", waktu: finalJam, keterangan: existing.keterangan || ket }, error: null };
    }
  }

  // 3. Portal Orang Tua
  if (name === "cek_data_anak") {
    const key = String(p.p_nisn || p.p_nipd || "").trim().toUpperCase();
    const pin = String(p.p_pin || "").trim();
    const siswa = await env.DB.prepare("SELECT * FROM siswa WHERE (UPPER(TRIM(nisn)) = ? OR (TRIM(nipd) != '' AND UPPER(TRIM(nipd)) = ?)) AND TRIM(pin_ortu) = ? AND status = 'AKTIF' LIMIT 1").bind(key, key, pin).first();
    if (!siswa) return { data: { sukses: false, pesan: "NISN atau PIN tidak cocok. Silakan hubungi wali kelas." }, error: null };

    const sek = normRowOut(await env.DB.prepare("SELECT * FROM sekolah WHERE id = ?").bind(siswa.sekolah_id).first(), "sekolah");
    const today = nowWibDateTime().tanggal;
    const libToday = await isAbsensiLibur(env, siswa.sekolah_id, today, siswa.kelas);
    const pres = (await env.DB.prepare("SELECT tanggal, mapel, status, waktu_masuk, keterangan, sumber_input, created_at FROM presensi WHERE siswa_id = ? ORDER BY tanggal DESC, created_at DESC LIMIT 365").bind(siswa.id).all()).results || [];
    const nilai = (await env.DB.prepare("SELECT mapel, nilai_raport_1, nilai_raport_2, uts_1, uas_1, uts_2, uas_2 FROM nilai_rapor WHERE siswa_id = ? AND kelas = ? ORDER BY mapel ASC").bind(siswa.id, siswa.kelas).all()).results || [];
    const eskul = (await env.DB.prepare("SELECT m.jenis, m.nama_kegiatan, ne.semester, ne.nilai, ne.predikat, ne.keterangan FROM nilai_eskul_kokurikuler ne JOIN master_eskul_kokurikuler m ON m.id = ne.kegiatan_id WHERE ne.siswa_id = ? AND ne.kelas = ?").bind(siswa.id, siswa.kelas).all()).results || [];
    const cat = (await env.DB.prepare("SELECT tanggal, kategori, bidang_bk, catatan FROM catatan_siswa WHERE siswa_id = ? AND tampil_ke_ortu = 1 ORDER BY tanggal DESC LIMIT 50").bind(siswa.id).all()).results || [];
    const pgRaw = (await env.DB.prepare("SELECT * FROM pengumuman WHERE aktif = 1 AND target_roles LIKE '%\"ortu\"%' AND (sekolah_id IS NULL OR sekolah_id = ?) ORDER BY created_at DESC LIMIT 15").bind(siswa.sekolah_id).all()).results || [];
    const kal = (await env.DB.prepare("SELECT * FROM kalender_pendidikan WHERE (sekolah_id IS NULL OR sekolah_id = ?) ORDER BY tanggal_mulai ASC LIMIT 60").bind(siswa.sekolah_id).all()).results || [];

    return {
      data: {
        sukses: true, sekolah: sek, libur_hari_ini: libToday,
        siswa: { nisn: siswa.nisn, nipd: siswa.nipd || "", nama_siswa: siswa.nama_siswa, kelas: siswa.kelas, fase: siswa.fase, jk: siswa.jk, uid_rfid: siswa.uid_rfid || "-" },
        presensi: pres, nilai, eskul, catatan: cat,
        pengumuman: pgRaw.map(x => normRowOut(x, "pengumuman")),
        kalender: kal
      },
      error: null
    };
  }

  if (name === "ajukan_izin_ortu") {
    const key = String(p.p_nisn || p.p_nipd || "").trim().toUpperCase();
    const pin = String(p.p_pin || "").trim();
    const st = String(p.p_status || "").trim().toUpperCase();
    if (!["S", "I"].includes(st)) return { data: { sukses: false, pesan: "Status hanya boleh S atau I." }, error: null };
    const siswa = await env.DB.prepare("SELECT * FROM siswa WHERE (UPPER(TRIM(nisn)) = ? OR (TRIM(nipd) != '' AND UPPER(TRIM(nipd)) = ?)) AND TRIM(pin_ortu) = ? AND status = 'AKTIF' LIMIT 1").bind(key, key, pin).first();
    if (!siswa) return { data: { sukses: false, pesan: "Autentikasi orang tua tidak valid." }, error: null };
    const sek = await env.DB.prepare("SELECT kunci_absensi FROM sekolah WHERE id = ?").bind(siswa.sekolah_id).first();
    if (sek && sek.kunci_absensi === 1) return { data: { sukses: false, pesan: "Fitur absensi sekolah sedang dikunci Super Admin." }, error: null };
    const lib = await isAbsensiLibur(env, siswa.sekolah_id, p.p_tanggal, siswa.kelas);
    if (lib.libur) return { data: { sukses: false, pesan: "Tidak perlu izin pada tanggal libur: " + lib.alasan }, error: null };

    await env.DB.prepare(`
      INSERT INTO presensi (id, sekolah_id, siswa_id, tanggal, kelas, mapel, status, sumber_input, keterangan)
      VALUES (?, ?, ?, ?, ?, 'Tematik', ?, 'Pengajuan Ortu', ?)
      ON CONFLICT(siswa_id, tanggal, mapel) DO UPDATE SET status = excluded.status, sumber_input = 'Pengajuan Ortu', keterangan = excluded.keterangan
    `).bind(crypto.randomUUID(), siswa.sekolah_id, siswa.id, p.p_tanggal, siswa.kelas, st, String(p.p_keterangan || "").trim()).run();
    return { data: { sukses: true, pesan: `Pengajuan ${st === "S" ? "Sakit" : "Izin"} berhasil dikirim ke wali kelas.` }, error: null };
  }

  if (name === "ganti_pin_ortu") {
    const key = String(p.p_nisn || p.p_nipd || "").trim().toUpperCase();
    const pinLama = String(p.p_pin_lama || "").trim();
    const pinBaru = String(p.p_pin_baru || "").trim();
    if (pinBaru.length < 4 || pinBaru.length > 10 || /\s/.test(pinBaru)) return { data: { sukses: false, pesan: "PIN baru harus 4–10 karakter tanpa spasi." }, error: null };
    const siswa = await env.DB.prepare("SELECT id FROM siswa WHERE (UPPER(TRIM(nisn)) = ? OR UPPER(TRIM(nipd)) = ?) AND TRIM(pin_ortu) = ? AND status = 'AKTIF' LIMIT 1").bind(key, key, pinLama).first();
    if (!siswa) return { data: { sukses: false, pesan: "PIN lama tidak sesuai." }, error: null };
    await env.DB.prepare("UPDATE siswa SET pin_ortu = ? WHERE id = ?").bind(pinBaru, siswa.id).run();
    return { data: { sukses: true, pesan: "PIN Portal Wali Siswa berhasil diperbarui!", pin_baru: pinBaru }, error: null };
  }

  // 4. Meja Supervisi Digital (QR Publik)
  if (name === "get_meja_supervisi_guru") {
    const prof = await env.DB.prepare("SELECT * FROM profil_pengguna WHERE id = ? AND role = 'pendidik'").bind(p.p_guru_id).first();
    if (!prof) return { data: { sukses: false, pesan: "Data pendidik tidak ditemukan." }, error: null };
    const sek = await env.DB.prepare("SELECT * FROM sekolah WHERE id = ?").bind(prof.sekolah_id).first();
    const jurnal = (await env.DB.prepare("SELECT COUNT(*) c FROM jurnal_mengajar WHERE guru_id = ?").bind(prof.id).first())?.c || 0;
    const presensi = (await env.DB.prepare("SELECT COUNT(*) c FROM presensi WHERE sekolah_id = ?").bind(prof.sekolah_id).first())?.c || 0;
    const nilai = (await env.DB.prepare("SELECT COUNT(*) c FROM nilai_rapor WHERE sekolah_id = ?").bind(prof.sekolah_id).first())?.c || 0;
    const bk = (await env.DB.prepare("SELECT COUNT(*) c FROM catatan_siswa WHERE sekolah_id = ?").bind(prof.sekolah_id).first())?.c || 0;
    const eskul = (await env.DB.prepare("SELECT COUNT(*) c FROM nilai_eskul_kokurikuler WHERE sekolah_id = ?").bind(prof.sekolah_id).first())?.c || 0;
    const arsip = (await env.DB.prepare("SELECT id, kelompok, judul, kelas, mapel, materi, drive_web_url, created_at FROM arsip_administrasi_guru WHERE guru_id = ? ORDER BY kelompok ASC, created_at DESC").bind(prof.id).all()).results || [];
    return { data: { sukses: true, sekolah: normRowOut(sek, "sekolah"), guru: normRowOut(prof, "profil_pengguna"), statistik: { jurnal, presensi, nilai, bk, eskul }, arsip }, error: null };
  }

  // 5. CBT SISWA: LOGIN, UNDUH (CATAT STATUS PENGAWAS), KIRIM JAWABAN
  if (name === "cbt_login_siswa") {
    const nisn = String(p.p_nisn || "").trim().toUpperCase();
    const pin = String(p.p_pin || "").trim();
    const siswa = await env.DB.prepare("SELECT s.*, sk.nama_sekolah, sk.jenjang FROM siswa s JOIN sekolah sk ON sk.id = s.sekolah_id WHERE (UPPER(TRIM(s.nisn)) = ? OR (TRIM(s.nipd) != '' AND UPPER(TRIM(s.nipd)) = ?)) AND COALESCE(TRIM(s.pin_ortu), '123456') = ? AND s.status = 'AKTIF' LIMIT 1").bind(nisn, nisn, pin).first();
    if (!siswa) return { data: { ok: false, error: "NISN atau PIN tidak cocok." }, error: null };
    if (siswa.jenjang === "SD") return { data: { ok: false, error: "Fitur CBT Offline hanya diaktifkan untuk jenjang SMP / MTs." }, error: null };

    const pakets = (await env.DB.prepare("SELECT * FROM cbt_paket_ujian WHERE sekolah_id = ? AND status = 'aktif' ORDER BY created_at DESC").bind(siswa.sekolah_id).all()).results || [];
    const hasils = (await env.DB.prepare("SELECT paket_id, skor FROM cbt_hasil_ujian WHERE UPPER(TRIM(nisn)) = ?").bind(siswa.nisn.toUpperCase()).all()).results || [];
    const hMap = {}; hasils.forEach(h => hMap[h.paket_id] = h);

    const list = pakets.filter(pk => cbtKelasCocok(pk.kelas, siswa.kelas)).map(pk => {
      let soalArr = []; try { soalArr = JSON.parse(pk.soal_json || "[]"); } catch {}
      const h = hMap[pk.id];
      return {
        id: pk.id, judul_ujian: pk.judul_ujian, mata_pelajaran: pk.mata_pelajaran,
        kategori: pk.kategori || "UH", kelas: pk.kelas, durasi_menit: pk.durasi_menit,
        jumlah_soal: soalArr.length, versi_paket: pk.versi_paket || 1,
        mode_arab: pk.mode_arab === 1, sudah_kirim: !!h, wajib_apk: pk.wajib_apk !== 0, nilai_dirilis: pk.nilai_dirilis === 1,
        skor: (h && pk.nilai_dirilis === 1) ? h.skor : null
      };
    });

    return {
      data: {
        ok: true,
        siswa: { nisn: siswa.nisn, nama_siswa: siswa.nama_siswa, kelas: siswa.kelas, nama_sekolah: siswa.nama_sekolah, jenjang: siswa.jenjang, boleh_pwa: siswa.boleh_pwa === 1 },
        paket_list: list
      },
      error: null
    };
  }

  if (name === "cbt_unduh_paket_by_id") {
    const nisn = String(p.p_nisn || "").trim().toUpperCase();
    const pin = String(p.p_pin || "").trim();
    const siswa = await env.DB.prepare("SELECT s.*, sk.nama_sekolah, sk.jenjang FROM siswa s JOIN sekolah sk ON sk.id = s.sekolah_id WHERE (UPPER(TRIM(s.nisn)) = ? OR UPPER(TRIM(s.nipd)) = ?) AND COALESCE(TRIM(s.pin_ortu), '123456') = ? AND s.status = 'AKTIF' LIMIT 1").bind(nisn, nisn, pin).first();
    if (!siswa) return { data: { ok: false, error: "Autentikasi siswa tidak valid." }, error: null };
    if (siswa.jenjang === "SD") return { data: { ok: false, error: "CBT khusus jenjang SMP / MTs." }, error: null };

    const pk = await env.DB.prepare("SELECT * FROM cbt_paket_ujian WHERE id = ? AND sekolah_id = ?").bind(p.p_paket_id, siswa.sekolah_id).first();
    if (!pk || pk.status !== "aktif") return { data: { ok: false, error: "Paket ujian tidak ditemukan atau tidak aktif." }, error: null };
    if (!cbtKelasCocok(pk.kelas, siswa.kelas)) return { data: { ok: false, error: `Ujian khusus kelas ${pk.kelas}.` }, error: null };

    const sudah = await env.DB.prepare("SELECT id, skor FROM cbt_hasil_ujian WHERE paket_id = ? AND UPPER(TRIM(nisn)) = ?").bind(pk.id, siswa.nisn.toUpperCase()).first();
    if (sudah) return { data: { ok: false, error: `Anda sudah mengirim ujian ini (Skor: ${sudah.skor}).` }, error: null };

    // Catat status "unduh" untuk Dashboard Pengawas CBT
    await env.DB.prepare(`
      INSERT INTO cbt_peserta_status (id, paket_id, sekolah_id, nisn, nama_siswa, kelas, status_peserta, waktu_unduh, perangkat_info)
      VALUES (?, ?, ?, ?, ?, ?, 'unduh', ?, ?)
      ON CONFLICT(paket_id, nisn) DO UPDATE SET status_peserta = 'unduh', waktu_unduh = excluded.waktu_unduh
    `).bind(crypto.randomUUID(), pk.id, siswa.sekolah_id, siswa.nisn, siswa.nama_siswa, siswa.kelas, nowWibDateTime().iso, String(p.p_perangkat_info || "").slice(0, 180)).run();

    let rawSoal = []; try { rawSoal = JSON.parse(pk.soal_json || "[]"); } catch {}
    const soalBersih = rawSoal.map((s, i) => ({
      id: s.id || ("q" + (i + 1)), nomor: s.nomor || (i + 1), tipe: s.tipe || "pg",
      pertanyaan: s.pertanyaan || "", gambar: s.gambar || "",
      opsi: s.opsi || {}, opsi_gambar: s.opsi_gambar || {},
      bobot: Number(s.bobot) || 1, arab: !!s.arab
    }));
    const kodeHash = await sha256Hex(String(pk.kode_ujian || "").trim().toUpperCase());

    return {
      data: {
        ok: true,
        siswa: { nisn: siswa.nisn, nama_siswa: siswa.nama_siswa, kelas: siswa.kelas, nama_sekolah: siswa.nama_sekolah },
        paket: {
          id: pk.id, kode_ujian: pk.kode_ujian, kode_hash: kodeHash,
          judul_ujian: pk.judul_ujian, mata_pelajaran: pk.mata_pelajaran, kategori: pk.kategori || "UH",
          kelas: pk.kelas, durasi_menit: pk.durasi_menit, pin_pengawas: pk.pin_pengawas,
          acak_soal: pk.acak_soal === 1, acak_opsi: pk.acak_opsi === 1,
          tampilkan_nilai: pk.tampilkan_nilai === 1, wajib_apk: pk.wajib_apk !== 0, nilai_dirilis: pk.nilai_dirilis === 1, mode_arab: pk.mode_arab === 1,
          versi_paket: pk.versi_paket || 1, soal: soalBersih
        }
      },
      error: null
    };
  }

  if (name === "cbt_kirim_hasil_siswa") {
    const nisn = String(p.p_nisn || "").trim().toUpperCase();
    const siswa = await env.DB.prepare("SELECT * FROM siswa WHERE UPPER(TRIM(nisn)) = ? LIMIT 1").bind(nisn).first();
    if (!siswa) return { data: { ok: false, error: "NISN tidak valid." }, error: null };
    const pk = await env.DB.prepare("SELECT * FROM cbt_paket_ujian WHERE sekolah_id = ? AND UPPER(TRIM(kode_ujian)) = ? LIMIT 1").bind(siswa.sekolah_id, String(p.p_kode_ujian || "").trim().toUpperCase()).first();
    if (!pk) return { data: { ok: false, error: "Paket ujian tidak ditemukan." }, error: null };

    let soalArr = []; try { soalArr = JSON.parse(pk.soal_json || "[]"); } catch {}
    const calc = hitungSkorCbt(soalArr, p.p_jawaban || {});
    const pel = Math.max(0, Number(p.p_pelanggaran) || 0);

    await env.DB.prepare(`
      INSERT INTO cbt_hasil_ujian (id, paket_id, sekolah_id, nisn, nama_siswa, kelas, jawaban_json, skor, jumlah_benar, jumlah_salah, total_soal, pelanggaran_keluar, mode_offline_valid, perangkat_info, waktu_mulai, waktu_selesai)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(paket_id, nisn) DO NOTHING
    `).bind(
      crypto.randomUUID(), pk.id, siswa.sekolah_id, siswa.nisn, siswa.nama_siswa, siswa.kelas,
      JSON.stringify(p.p_jawaban || {}), calc.skor, calc.benar, calc.salah, calc.total,
      pel, p.p_mode_offline_valid === false ? 0 : 1, String(p.p_perangkat_info || "").slice(0, 200),
      p.p_waktu_mulai || nowWibDateTime().iso, p.p_waktu_selesai || nowWibDateTime().iso
    ).run();

    await env.DB.prepare("UPDATE cbt_peserta_status SET status_peserta = 'selesai' WHERE paket_id = ? AND UPPER(TRIM(nisn)) = ?")
      .bind(pk.id, siswa.nisn.toUpperCase()).run();

    return {
      data: {
        ok: true, tampilkan_nilai: pk.tampilkan_nilai === 1, nilai_dirilis: pk.nilai_dirilis === 1,
        skor: (pk.tampilkan_nilai === 1 && pk.nilai_dirilis === 1) ? calc.skor : null,
        jumlah_benar: pk.tampilkan_nilai === 1 ? calc.benar : null,
        total_soal: calc.total, pelanggaran: pel
      },
      error: null
    };
  }

  // --- AUTH REQUIRED RPCs BELOW ---
  if (!user) return { data: null, error: { message: "Harus login." } };

  // 6. CBT DASHBOARD PENGAWAS (Pantau progres per sesi: Belum Unduh, Sedang Ujian/Unduh, Selesai, Pelanggaran)
  if (name === "cbt_pengawas_monitor") {
    const pk = await env.DB.prepare("SELECT * FROM cbt_paket_ujian WHERE id = ?").bind(p.p_paket_id).first();
    if (!pk) return { data: { ok: false, error: "Sesi ujian tidak ditemukan." }, error: null };
    if (user.role !== "superadmin" && pk.sekolah_id !== user.sekolah_id) return { data: { ok: false, error: "Akses ditolak." }, error: null };

    const allSiswa = (await env.DB.prepare("SELECT id, nisn, nama_siswa, kelas FROM siswa WHERE sekolah_id = ? AND status = 'AKTIF' ORDER BY kelas, nama_siswa").bind(pk.sekolah_id).all()).results || [];
    const targetSiswa = allSiswa.filter(s => cbtKelasCocok(pk.kelas, s.kelas));
    const statuses = (await env.DB.prepare("SELECT * FROM cbt_peserta_status WHERE paket_id = ?").bind(pk.id).all()).results || [];
    const hasils = (await env.DB.prepare("SELECT * FROM cbt_hasil_ujian WHERE paket_id = ?").bind(pk.id).all()).results || [];

    const stMap = {}; statuses.forEach(x => stMap[x.nisn.toUpperCase()] = x);
    const hMap = {}; hasils.forEach(x => hMap[x.nisn.toUpperCase()] = x);

    const peserta = targetSiswa.map(s => {
      const k = s.nisn.toUpperCase();
      const st = stMap[k];
      const h = hMap[k];
      let statusLabel = "BELUM_UNDUH";
      if (h) statusLabel = "SELESAI";
      else if (st) statusLabel = "SEDANG_UJIAN";
      return {
        nisn: s.nisn, nama_siswa: s.nama_siswa, kelas: s.kelas,
        status: statusLabel,
        waktu_unduh: st ? st.waktu_unduh : null,
        hasil_id: h ? h.id : null,
        skor: h ? h.skor : null,
        pelanggaran: h ? (h.pelanggaran_keluar || 0) : 0,
        offline_valid: h ? (h.mode_offline_valid === 1) : true,
        waktu_selesai: h ? h.waktu_selesai : null
      };
    });

    const ringkas = {
      total_target: peserta.length,
      belum_unduh: peserta.filter(x => x.status === "BELUM_UNDUH").length,
      sedang_ujian: peserta.filter(x => x.status === "SEDANG_UJIAN").length,
      selesai: peserta.filter(x => x.status === "SELESAI").length,
      ada_pelanggaran: peserta.filter(x => x.pelanggaran > 0 || !x.offline_valid).length
    };
    return {
      data: {
        ok: true,
        paket: { id: pk.id, judul_ujian: pk.judul_ujian, kode_ujian: pk.kode_ujian, pin_pengawas: pk.pin_pengawas, mata_pelajaran: pk.mata_pelajaran, kelas: pk.kelas, durasi_menit: pk.durasi_menit, status: pk.status },
        ringkas, peserta
      },
      error: null
    };
  }

  // 7. Re-grade Paket CBT
  if (name === "cbt_regrade_paket") {
    const pk = await env.DB.prepare("SELECT * FROM cbt_paket_ujian WHERE id = ?").bind(p.p_paket_id).first();
    if (!pk) return { data: { ok: false, error: "Paket tidak ditemukan." }, error: null };
    if (!["superadmin", "admin"].includes(user.role) && pk.guru_id !== user.id) return { data: { ok: false, error: "Tidak diizinkan." }, error: null };

    let soalArr = []; try { soalArr = JSON.parse(pk.soal_json || "[]"); } catch {}
    const rows = (await env.DB.prepare("SELECT id, jawaban_json FROM cbt_hasil_ujian WHERE paket_id = ?").bind(pk.id).all()).results || [];
    const stmts = [];
    for (const r of rows) {
      let jwb = {}; try { jwb = JSON.parse(r.jawaban_json || "{}"); } catch {}
      const calc = hitungSkorCbt(soalArr, jwb);
      stmts.push(env.DB.prepare("UPDATE cbt_hasil_ujian SET skor = ?, jumlah_benar = ?, jumlah_salah = ?, total_soal = ? WHERE id = ?").bind(calc.skor, calc.benar, calc.salah, calc.total, r.id));
    }
    if (stmts.length) await env.DB.batch(stmts);
    return { data: { ok: true, updated: rows.length, pesan: `Berhasil menghitung ulang skor ${rows.length} siswa!` }, error: null };
  }

  // 8. Kredensial Sendiri & Reset Akun oleh Admin/Superadmin (abc12345)
  if (name === "ubah_kredensial_sendiri") {
    const emailBaru = String(p.p_email_baru || "").trim().toLowerCase();
    const passBaru = String(p.p_password_baru || "");
    if (!emailBaru && !passBaru) return { data: { sukses: false, pesan: "Isi email baru atau password baru." }, error: null };
    if (emailBaru) {
      const dup = await env.DB.prepare("SELECT id FROM profil_pengguna WHERE LOWER(email) = ? AND id != ?").bind(emailBaru, user.id).first();
      if (dup) return { data: { sukses: false, pesan: "Email sudah digunakan akun lain." }, error: null };
      await env.DB.prepare("UPDATE profil_pengguna SET email = ? WHERE id = ?").bind(emailBaru, user.id).run();
    }
    if (passBaru) {
      if (passBaru.length < 6) return { data: { sukses: false, pesan: "Password baru minimal 6 karakter." }, error: null };
      const hash = await hashPassword(passBaru);
      await env.DB.prepare("UPDATE profil_pengguna SET password_hash = ? WHERE id = ?").bind(hash, user.id).run();
    }
    return { data: { sukses: true, email: emailBaru || user.email, pesan: "Kredensial akun berhasil diperbarui!" }, error: null };
  }

  if (name === "admin_reset_akun_pengguna") {
    if (!["admin", "superadmin"].includes(user.role)) return { data: { sukses: false, pesan: "Akses ditolak." }, error: null };
    const target = await env.DB.prepare("SELECT * FROM profil_pengguna WHERE id = ?").bind(p.p_target_user_id).first();
    if (!target) return { data: { sukses: false, pesan: "Akun tidak ditemukan." }, error: null };
    if (user.role === "admin" && target.sekolah_id !== user.sekolah_id) return { data: { sukses: false, pesan: "Hanya boleh mengelola akun sekolah sendiri." }, error: null };

    const emailBaru = String(p.p_email_baru || "").trim().toLowerCase();
    if (emailBaru && emailBaru !== target.email.toLowerCase()) {
      const dup = await env.DB.prepare("SELECT id FROM profil_pengguna WHERE LOWER(email) = ? AND id != ?").bind(emailBaru, target.id).first();
      if (dup) return { data: { sukses: false, pesan: "Email sudah digunakan akun lain." }, error: null };
      await env.DB.prepare("UPDATE profil_pengguna SET email = ? WHERE id = ?").bind(emailBaru, target.id).run();
    }
    if (p.p_reset_password) {
      const hash = await hashPassword("abc12345");
      await env.DB.prepare("UPDATE profil_pengguna SET password_hash = ? WHERE id = ?").bind(hash, target.id).run();
    }
    return { data: { sukses: true, pesan: `Akun ${target.nama_lengkap} berhasil diperbarui${p.p_reset_password ? " (Password direset ke abc12345)" : ""}!` }, error: null };
  }

  if (name === "admin_tambah_guru_massal") {
    if (!["admin", "superadmin"].includes(user.role)) return { data: { sukses: false, pesan: "Akses ditolak." }, error: null };
    const sekId = user.role === "admin" ? user.sekolah_id : (p.p_sekolah_id || user.sekolah_id);
    const rows = Array.isArray(p.p_rows) ? p.p_rows : [];
    let ok = 0, gagal = 0; const detail = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const nama = String(r.nama || "").trim();
      const email = String(r.email || "").trim().toLowerCase();
      const pass = String(r.password || "").trim() || "abc12345";
      const rawRole = String(r.role || "").toLowerCase();
      if (!nama || !email) { gagal++; detail.push({ baris: i + 1, email, alasan: "Nama/email kosong" }); continue; }
      const dup = await env.DB.prepare("SELECT id FROM profil_pengguna WHERE LOWER(email) = ?").bind(email).first();
      if (dup) { gagal++; detail.push({ baris: i + 1, email, alasan: "Email sudah ada" }); continue; }
      const role = rawRole.includes("kepsek") || rawRole.includes("kepala") ? "kepsek" : "pendidik";
      const peran = role === "kepsek" ? "Kepala Sekolah" : (rawRole.includes("mapel") ? "Guru Mapel" : "Guru Kelas");
      const hash = await hashPassword(pass);
      await env.DB.prepare("INSERT INTO profil_pengguna (id, sekolah_id, email, password_hash, nama_lengkap, role, peran_guru, kelas_pengampu, mapel_pengampu, wali_kelas_rombel, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif')")
        .bind(crypto.randomUUID(), sekId, email, hash, nama, role, peran, String(r.kelas || ""), String(r.mapel || ""), String(r.wali_kelas || "").toUpperCase()).run();
      ok++;
    }
    return { data: { sukses: true, berhasil: ok, gagal, detail_gagal: detail, pesan: `Impor selesai: ${ok} berhasil, ${gagal} dilewati.` }, error: null };
  }

  // 9. Master Materi Hibrid, Mapel Guru Mapel, Mutasi, Arsip & Reset TA
  if (name === "get_mapel_guru_mapel_sekolah") {
    const klsClean = String(p.p_kelas || "").trim().toUpperCase();
    const gList = (await env.DB.prepare("SELECT kelas_pengampu, mapel_pengampu FROM profil_pengguna WHERE sekolah_id = ? AND role = 'pendidik' AND peran_guru = 'Guru Mapel' AND status = 'Aktif' AND TRIM(mapel_pengampu) != ''").bind(user.sekolah_id).all()).results || [];
    const res = [];
    for (const g of gList) {
      if (!klsClean || cbtKelasCocok(g.kelas_pengampu, klsClean)) {
        String(g.mapel_pengampu).split(/[,;]+/).map(x => x.trim()).filter(Boolean).forEach(m => { if (!res.includes(m)) res.push(m); });
      }
    }
    return { data: res, error: null };
  }

  if (name === "salin_global_ke_hibrid_guru") {
    if (await isLocked(env, user, "admin")) return { data: { sukses: false, pesan: "Administrasi dikunci Super Admin." }, error: null };
    const grades = [...new Set(String(user.kelas_pengampu || "7").split(/[,;]+/).map(x => (x.match(/\d+/) || [""])[0]).filter(Boolean))];
    const mapels = user.peran_guru === "Guru Mapel" ? String(user.mapel_pengampu || "").split(/[,;]+/).map(normMapelKey).filter(Boolean) : [];
    const globals = (await env.DB.prepare("SELECT * FROM master_atp WHERE guru_id IS NULL AND sumber_mode = 'global' ORDER BY urutan ASC, created_at ASC").all()).results || [];
    const filtered = globals.filter(m => {
      const g = (String(m.kelas).match(/\d+/) || [String(m.kelas)])[0];
      if (grades.length && !grades.includes(g)) return false;
      if (mapels.length && !mapels.includes(normMapelKey(m.mata_pelajaran))) return false;
      return true;
    });
    await env.DB.prepare("DELETE FROM master_atp WHERE guru_id = ? AND sumber_mode = 'hibrid'").bind(user.id).run();
    const stmts = filtered.map(m => env.DB.prepare("INSERT INTO master_atp (id, sekolah_id, guru_id, sumber_mode, jenjang, kelas, fase, mata_pelajaran, bab, topik, materi, kode_atp, tp, sub_topik, atp, urutan) VALUES (?, ?, ?, 'hibrid', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), user.sekolah_id, user.id, m.jenjang || "SMP", m.kelas, m.fase || "", m.mata_pelajaran, m.bab || "", m.topik || m.materi || "", m.materi || "", m.kode_atp || "", m.tp || "", m.sub_topik || m.atp || "", m.atp || "", m.urutan || 0));
    if (stmts.length) await env.DB.batch(stmts);
    await env.DB.prepare("UPDATE profil_pengguna SET mode_kurikulum = 'hibrid' WHERE id = ?").bind(user.id).run();
    return { data: { sukses: true, jumlah: filtered.length, pesan: `Mode Hibrid aktif! ${filtered.length} materi disalin.` }, error: null };
  }

  if (name === "mutasi_siswa_pindah_sekolah") {
    if (!["admin", "superadmin"].includes(user.role)) return { data: { sukses: false, pesan: "Hanya Admin." }, error: null };
    const npsn = String(p.p_npsn_tujuan || "").trim();
    if (!npsn) {
      await env.DB.prepare("UPDATE siswa SET status = 'PINDAH', keterangan_mutasi = ? WHERE id = ?").bind(p.p_keterangan || "Pindah keluar", p.p_siswa_id).run();
      return { data: { sukses: true, pesan: "Siswa ditandai PINDAH (Mutasi Keluar)." }, error: null };
    }
    const targetSek = await env.DB.prepare("SELECT id, nama_sekolah FROM sekolah WHERE TRIM(npsn) = ?").bind(npsn).first();
    if (!targetSek) return { data: { sukses: false, pesan: "NPSN tujuan tidak ditemukan." }, error: null };
    await env.DB.prepare("UPDATE siswa SET sekolah_id = ?, kelas = COALESCE(NULLIF(?, ''), kelas), status = 'AKTIF', keterangan_mutasi = ? WHERE id = ?")
      .bind(targetSek.id, String(p.p_kelas_tujuan || "").trim().toUpperCase(), "Pindah masuk. " + (p.p_keterangan || ""), p.p_siswa_id).run();
    return { data: { sukses: true, pesan: "Siswa dipindahkan ke " + targetSek.nama_sekolah }, error: null };
  }

  if (name === "arsipkan_sekolah_saya" || name === "superadmin_arsip_dan_reset_tahun") {
    const isReset = name === "superadmin_arsip_dan_reset_tahun";
    if (isReset && user.role !== "superadmin") return { data: { sukses: false, pesan: "Hanya Super Admin." }, error: null };
    if (!isReset && user.role !== "admin") return { data: { sukses: false, pesan: "Hanya Admin Sekolah." }, error: null };

    const sekolahs = isReset
      ? (await env.DB.prepare("SELECT * FROM sekolah").all()).results || []
      : [await env.DB.prepare("SELECT * FROM sekolah WHERE id = ?").bind(user.sekolah_id).first()].filter(Boolean);

    for (const sk of sekolahs) {
      const siswaCnt = (await env.DB.prepare("SELECT COUNT(*) c FROM siswa WHERE sekolah_id = ? AND status = 'AKTIF'").bind(sk.id).first())?.c || 0;
      const presCnt = (await env.DB.prepare("SELECT COUNT(*) c FROM presensi WHERE sekolah_id = ?").bind(sk.id).first())?.c || 0;
      const jurCnt = (await env.DB.prepare("SELECT COUNT(*) c FROM jurnal_mengajar WHERE sekolah_id = ?").bind(sk.id).first())?.c || 0;
      const nilCnt = (await env.DB.prepare("SELECT COUNT(*) c FROM nilai_rapor WHERE sekolah_id = ?").bind(sk.id).first())?.c || 0;
      const eskCnt = (await env.DB.prepare("SELECT COUNT(*) c FROM nilai_eskul_kokurikuler WHERE sekolah_id = ?").bind(sk.id).first())?.c || 0;
      const cbtCnt = (await env.DB.prepare("SELECT COUNT(*) c FROM cbt_hasil_ujian WHERE sekolah_id = ?").bind(sk.id).first())?.c || 0;
      const ringkas = { siswa_aktif: siswaCnt, total_presensi: presCnt, total_jurnal: jurCnt, total_nilai: nilCnt, total_eskul: eskCnt, total_cbt_hasil: cbtCnt };
      await env.DB.prepare("INSERT INTO arsip_tahunan (id, sekolah_id, tahun_ajaran, diarsipkan_oleh, tipe_arsip, ringkasan, data_snapshot) VALUES (?, ?, ?, ?, ?, ?, '{}')")
        .bind(crypto.randomUUID(), sk.id, isReset ? p.p_tahun_lama : (p.p_tahun_ajaran || sk.tahun_ajaran || "2026/2027"), user.id, isReset ? "Reset Super Admin" : "Admin Sekolah", JSON.stringify(ringkas)).run();
    }
    if (isReset) {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM presensi"),
        env.DB.prepare("DELETE FROM jurnal_mengajar"),
        env.DB.prepare("DELETE FROM catatan_siswa"),
        env.DB.prepare("DELETE FROM nilai_rapor"),
        env.DB.prepare("DELETE FROM nilai_eskul_kokurikuler"),
        env.DB.prepare("DELETE FROM cbt_peserta_status"),
        env.DB.prepare("DELETE FROM cbt_hasil_ujian"),
        env.DB.prepare("DELETE FROM cbt_paket_ujian"),
        env.DB.prepare("UPDATE sekolah SET tahun_ajaran = ?, semester = 'Ganjil'").bind(p.p_tahun_baru)
      ]);
      return { data: { sukses: true, pesan: `Berhasil arsipkan ${sekolahs.length} sekolah & reset ke TA ${p.p_tahun_baru} (Bank Soal CBT tetap aman!).` }, error: null };
    }
    return { data: { sukses: true, pesan: "Arsip sekolah berhasil disimpan!" }, error: null };
  }

  return { data: null, error: { message: "RPC tidak ditemukan: " + name } };
}
