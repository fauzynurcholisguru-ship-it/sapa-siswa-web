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
  "cbt_bank_soal", "cbt_paket_ujian", "cbt_peserta_status", "cbt_hasil_ujian", "berita", "perpustakaan_ebook"
]);

const JSON_COLS = new Set([
  "logo_sekolah_list", "target_roles", "kelas_list", "ringkasan",
  "data_snapshot", "soal_json", "jawaban_json", "foto_urls", "rilis_json"
]);

const BOOL_COLS = new Set([
  "status_aktif", "kunci_absensi", "kunci_administrasi", "aktif",
  "semua_kelas", "tampil_ke_ortu", "mode_arab", "bagikan_ke_sekolah",
  "acak_soal", "acak_opsi", "tampilkan_nilai", "nilai_dirilis", "mode_offline_valid", "izinkan_pwa", "is_hot"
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


// --- v3.5: AES-GCM ENCRYPTION UNTUK GOOGLE DRIVE REFRESH TOKEN PERMANEN ---
async function deriveAesKey(secret) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(secret || "SAPA_SISWA_SECRET") + "|gdrive_aes_v35"));
  return await crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encryptText(plain, secret) {
  if (!plain) return "";
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(secret);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(String(plain)));
  return "v1:" + toHex(iv) + ":" + toHex(ct);
}
async function decryptText(enc, secret) {
  if (!enc || !String(enc).startsWith("v1:")) return "";
  const parts = String(enc).split(":");
  if (parts.length !== 3) return "";
  const iv = fromHex(parts[1]);
  const ct = fromHex(parts[2]);
  const key = await deriveAesKey(secret);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
  return new TextDecoder().decode(pt);
}
function getEffectiveRole(row) {
  if (!row) return "pendidik";
  const r = String(row.role || "pendidik").toLowerCase();
  const p = String(row.peran_guru || "").toLowerCase();
  if (r === "humas" || p === "pembuat berita" || p === "humas") return "humas";
  if (r === "pengawas" || p === "pengawas kecamatan" || p === "pengawas") return "pengawas";
  return r;
}
function normKecName(s) {
  return String(s || "").trim().toLowerCase().replace(/^kec(\.|amatan)?\s+/i, "").replace(/\s+/g, " ");
}

function nowWibDateTime() {
  const now = new Date(Date.now() + 7 * 3600 * 1000);
  return {
    tanggal: now.toISOString().slice(0, 10),
    waktu: now.toISOString().slice(11, 19),
    iso: now.toISOString()
  };
}


// --- v3.2: NORMALISASI DATA WRITE AGAR INDEX D1 TERPAKAI 100% (ZERO FULL TABLE SCAN) ---
function normalizeRecordForIndex(table, item) {
  if (!item || typeof item !== "object") return item;
  const out = { ...item };
  if (table === "siswa") {
    if (out.nisn !== undefined && out.nisn !== null) out.nisn = String(out.nisn).trim().toUpperCase();
    if (out.nipd !== undefined && out.nipd !== null) out.nipd = String(out.nipd).trim().toUpperCase();
    if (out.nik !== undefined && out.nik !== null) out.nik = String(out.nik).trim();
    if (out.rt !== undefined && out.rt !== null) out.rt = String(out.rt).trim();
    if (out.rw !== undefined && out.rw !== null) out.rw = String(out.rw).trim();
    if (out.kode_pos !== undefined && out.kode_pos !== null) out.kode_pos = String(out.kode_pos).trim();
    if (out.jk !== undefined && out.jk !== null) {
      const j = String(out.jk).trim().toUpperCase();
      out.jk = (j === "P" || j.startsWith("PEREMPUAN") || j === "W") ? "P" : "L";
    }
    if (out.status !== undefined && out.status !== null) {
      const st = String(out.status).trim().toUpperCase();
      out.status = ["AKTIF", "NONAKTIF", "LULUS", "PINDAH"].includes(st) ? st : "AKTIF";
    }
    if (out.tinggi_badan !== undefined) {
      const rawT = String(out.tinggi_badan ?? "").trim().replace(",", ".").replace(/[^0-9.]/g, "");
      const numT = rawT ? parseFloat(rawT) : NaN;
      out.tinggi_badan = Number.isFinite(numT) ? numT : null;
    }
    if (out.berat_badan !== undefined) {
      const rawB = String(out.berat_badan ?? "").trim().replace(",", ".").replace(/[^0-9.]/g, "");
      const numB = rawB ? parseFloat(rawB) : NaN;
      out.berat_badan = Number.isFinite(numB) ? numB : null;
    }
    if (out.uid_rfid !== undefined) {
      const u = String(out.uid_rfid || "").replace(/[:\s-]/g, "").trim().toUpperCase();
      out.uid_rfid = u || null;
    }
    if (out.pin_ortu !== undefined) {
      const p = String(out.pin_ortu || "").trim();
      out.pin_ortu = p || "123456";
    }
    if (out.kelas !== undefined && out.kelas !== null) out.kelas = String(out.kelas).trim().toUpperCase();
    if (out.fase !== undefined && out.fase !== null) out.fase = String(out.fase).replace(/^fase\s*/i, "").trim().toUpperCase();
  } else if (table === "profil_pengguna") {
    if (out.email !== undefined && out.email !== null) out.email = String(out.email).trim().toLowerCase();
    if (out.wali_kelas_rombel !== undefined && out.wali_kelas_rombel !== null) {
      out.wali_kelas_rombel = String(out.wali_kelas_rombel).trim().toUpperCase();
    }
  } else if (table === "sekolah") {
    if (out.npsn !== undefined && out.npsn !== null) out.npsn = String(out.npsn).trim();
    if (out.daftar_rombel !== undefined && out.daftar_rombel !== null) {
      const uniq = [];
      String(out.daftar_rombel).split(/[,;]+/).map(x => x.trim().toUpperCase()).filter(Boolean).forEach(r => {
        if (!uniq.includes(r)) uniq.push(r);
      });
      out.daftar_rombel = uniq.join(", ");
    }
  } else if (table === "cbt_paket_ujian") {
    if (out.kode_ujian !== undefined && out.kode_ujian !== null) out.kode_ujian = String(out.kode_ujian).trim().toUpperCase();
    if (out.soal_json !== undefined) {
      const arr = Array.isArray(out.soal_json) ? out.soal_json : (() => { try { return JSON.parse(out.soal_json || "[]"); } catch { return []; } })();
      out.jumlah_soal = Array.isArray(arr) ? arr.length : 0;
    }
  } else if (table === "cbt_bank_soal") {
    if (out.soal_json !== undefined) {
      const arr = Array.isArray(out.soal_json) ? out.soal_json : (() => { try { return JSON.parse(out.soal_json || "[]"); } catch { return []; } })();
      out.jumlah_soal = Array.isArray(arr) ? arr.length : 0;
    }
  } else if (table === "cbt_hasil_ujian" || table === "cbt_peserta_status") {
    if (out.nisn !== undefined && out.nisn !== null) out.nisn = String(out.nisn).trim().toUpperCase();
  }
  return out;
}

// --- v3.2: COLUMN PROJECTION UNTUK handleDb (HEMAT BANDWIDTH & MEMORI WORKER) ---
function parseSelectColumns(selStr, table = "") {
  const s = String(selStr || "*").trim();
  if (!s || s === "*") return "*";
  // Hapus relasi bersarang seperti "sekolah(nama_sekolah)" untuk ambil kolom tabel utama saja
  const stripped = s.replace(/[a-zA-Z0-9_]+\s*\([^)]*\)/g, "");
  const parts = stripped.split(",").map(x => x.trim()).filter(Boolean);
  if (!parts.length || parts.includes("*")) return "*";
  const cols = new Set();
  for (const p of parts) {
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(p)) cols.add(p);
  }
  // Pastikan FK untuk hydrateRelations ikut terambil jika diminta relasinya
  if (/\bsekolah\s*\(/.test(s)) cols.add("sekolah_id");
  if (/\bsiswa\s*\(/.test(s)) cols.add("siswa_id");
  if (/\bprofil_pengguna\s*\(/.test(s)) cols.add("guru_id");
  if (table === "profil_pengguna" && cols.has("role")) cols.add("peran_guru");
  return cols.size ? Array.from(cols).join(", ") : "*";
}

// --- v3.2: INDEXED LOOKUP SISWA (CEK NISN DULU VIA idx_siswa_nisn, FALLBACK NIPD VIA idx_siswa_nipd) ---
async function findActiveSiswaByKey(env, keyUpper, pinTrim, withSekolah = false) {
  const k = String(keyUpper || "").trim().toUpperCase();
  if (!k) return null;
  const selectSql = withSekolah
    ? "SELECT s.*, sk.nama_sekolah, sk.jenjang FROM siswa s JOIN sekolah sk ON sk.id = s.sekolah_id"
    : "SELECT * FROM siswa s";
  let row = await env.DB.prepare(`${selectSql} WHERE s.nisn = ? AND s.status = 'AKTIF' LIMIT 1`).bind(k).first();
  if (!row) {
    row = await env.DB.prepare(`${selectSql} WHERE s.nipd = ? AND s.status = 'AKTIF' LIMIT 1`).bind(k).first();
  }
  if (!row) return null;
  if (pinTrim !== null && pinTrim !== undefined) {
    const storedPin = String(row.pin_ortu || "123456").trim();
    if (storedPin !== String(pinTrim).trim()) return null;
  }
  return row;
}

function sanitizeIdent(name) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) throw new Error("Identifier tidak valid: " + name);
  return name;
}

function normalizeDriveImageUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/drive\.google\.com\/thumbnail\?/i.test(s)) return s;
  const m1 = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{15,})/i);
  const m2 = s.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{15,})/i);
  const m3 = s.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{15,})/i);
  const fid = m1 ? m1[1] : (m2 ? m2[1] : (m3 ? m3[1] : (/^[a-zA-Z0-9_-]{24,}$/.test(s) ? s : "")));
  if (fid) return `https://drive.google.com/thumbnail?id=${fid}&sz=w1200`;
  return s;
}

function isBeritaAktifTayang(row, todayIso) {
  if (!row) return false;
  const ts = String(row.tayang_sampai || "").trim();
  if (!ts) return true;
  return ts.slice(0, 10) >= String(todayIso || "").slice(0, 10);
}

function normRowOut(row, table) {
  if (!row) return row;
  const out = { ...row };
  delete out.password_hash;
  if (table === "profil_pengguna" || "gdrive_refresh_token_enc" in out) {
    out.gdrive_connected = !!(out.gdrive_refresh_token_enc && String(out.gdrive_refresh_token_enc).length > 5);
    delete out.gdrive_refresh_token_enc;
    if ("role" in out && "peran_guru" in out) {
      out.role = getEffectiveRole(out);
    }
  }
  for (const k of Object.keys(out)) {
    if (JSON_COLS.has(k) && typeof out[k] === "string") {
      try { out[k] = JSON.parse(out[k]); } catch {}
    }
    if (BOOL_COLS.has(k) && (out[k] === 0 || out[k] === 1)) {
      out[k] = out[k] === 1;
    }
  }
  if (table === "berita") {
    let arr = [];
    if (Array.isArray(out.foto_urls)) arr = out.foto_urls.map(u => String(u || "").trim()).filter(Boolean);
    else if (typeof out.foto_urls === "string" && out.foto_urls.trim().startsWith("[")) {
      try { const parsed = JSON.parse(out.foto_urls); if (Array.isArray(parsed)) arr = parsed.map(u => String(u || "").trim()).filter(Boolean); } catch {}
    }
    if (!arr.length && out.foto_url && String(out.foto_url).trim()) arr = [String(out.foto_url).trim()];
    out.foto_urls = arr.slice(0, 3).map(normalizeDriveImageUrl).filter(Boolean);
    out.foto_url = normalizeDriveImageUrl(out.foto_url || out.foto_urls[0] || "");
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
      const emailClean = String(email || "").trim().toLowerCase();
      const row = await env.DB.prepare("SELECT * FROM profil_pengguna WHERE email = ? LIMIT 1").bind(emailClean).first();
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

      const exists = await env.DB.prepare("SELECT id FROM profil_pengguna WHERE email = ? LIMIT 1").bind(email).first();
      if (exists) return jsonRes({ error: { message: "Email sudah terdaftar." } }, 400);

      const caller = await getAuthUser(request, env);
      if (!caller || !["superadmin", "admin"].includes(caller.role)) {
        return jsonRes({ error: { message: "Pendaftaran mandiri dinonaktifkan. Pembuatan akun hanya dapat dilakukan oleh Admin Sekolah atau Super Admin." } }, 403);
      }
      let role = String(meta.role || "pendidik").toLowerCase();
      if (role === "superadmin") role = "pendidik";
      if (["admin", "pengawas", "humas"].includes(role) && caller.role !== "superadmin") {
        return jsonRes({ error: { message: "Hanya Super Admin yang dapat membuat akun Admin Sekolah, Pengawas Kecamatan, atau Pembuat Berita." } }, 403);
      }
      const sekolahId = (role === "pengawas" || role === "humas") ? null : (meta.sekolah_id !== undefined ? (meta.sekolah_id || null) : (caller ? caller.sekolah_id : null));
      const id = crypto.randomUUID();
      const hash = await hashPassword(password);
      const isNonGuru = ["admin", "kepsek", "superadmin", "humas", "pengawas"].includes(role);
      const defaultPeran = role === "kepsek" ? "Kepala Sekolah"
        : (role === "admin" ? "Operator Admin"
        : (role === "humas" ? "Pembuat Berita"
        : (role === "pengawas" ? "Pengawas Kecamatan" : "Guru Kelas")));
      const peranVal = String(meta.peran_guru || defaultPeran);
      const wilayahVal = role === "pengawas" ? String(meta.wilayah_kecamatan || "").trim() : "";

      const doInsertUser = async (dbRole) => {
        await env.DB.prepare(`
          INSERT INTO profil_pengguna (id, sekolah_id, email, password_hash, nama_lengkap, nip, role, peran_guru, kelas_pengampu, mapel_pengampu, wali_kelas_rombel, wilayah_kecamatan, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif')
        `).bind(
          id, sekolahId, email, hash,
          String(meta.nama_lengkap || "Pendidik").trim(),
          String(meta.nip || "").trim(),
          dbRole, peranVal,
          isNonGuru ? "" : String(meta.kelas_pengampu || ""),
          isNonGuru ? "" : String(meta.mapel_pengampu || ""),
          isNonGuru ? "" : String(meta.wali_kelas_rombel || "").trim().toUpperCase(),
          wilayahVal
        ).run();
      };
      try {
        await doInsertUser(role);
      } catch (insErr) {
        if (["humas", "pengawas"].includes(role) && /CHECK constraint/i.test(String(insErr?.message || insErr))) {
          await doInsertUser("pendidik");
        } else {
          throw insErr;
        }
      }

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
    
    // ------------------------------------------------------------------------
    // 1B. GOOGLE DRIVE OAUTH 2.0 PERMANEN PER AKUN (/api/gdrive/*)
    // ------------------------------------------------------------------------
    if (route === "gdrive/status") {
      const user = await getAuthUser(request, env);
      if (!user) return jsonRes({ connected: false, email: "", persistent_ready: false }, 401);
      const row = await env.DB.prepare("SELECT gdrive_refresh_token_enc, gdrive_email, gdrive_connected_at FROM profil_pengguna WHERE id = ?").bind(user.id).first();
      const sys = await env.DB.prepare("SELECT google_oauth_client_id FROM pengaturan_sistem WHERE id = 1").first();
      const clientId = String(sys?.google_oauth_client_id || env.GOOGLE_OAUTH_CLIENT_ID || "").trim();
      const hasSecret = !!String(env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim();
      const connected = !!(row && row.gdrive_refresh_token_enc && row.gdrive_refresh_token_enc.length > 5);
      return jsonRes({
        connected,
        email: connected ? (row.gdrive_email || "Google Drive Terhubung") : "",
        connected_at: connected ? (row.gdrive_connected_at || "") : "",
        has_client_id: !!clientId,
        persistent_ready: !!clientId && hasSecret
      });
    }

    if (route === "gdrive/start") {
      const user = await getAuthUser(request, env);
      if (!user) return jsonRes({ ok: false, error: "Harus login terlebih dahulu." }, 401);
      const sys = await env.DB.prepare("SELECT google_oauth_client_id FROM pengaturan_sistem WHERE id = 1").first();
      const clientId = String(sys?.google_oauth_client_id || env.GOOGLE_OAUTH_CLIENT_ID || "").trim();
      const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim();
      if (!clientId) return jsonRes({ ok: false, error: "Google OAuth Client ID belum diatur oleh Super Admin." }, 400);
      if (!clientSecret) {
        return jsonRes({ ok: false, fallback_gis: true, error: "GOOGLE_OAUTH_CLIENT_SECRET belum diset di Cloudflare Pages Secrets." }, 200);
      }
      const reqUrl = new URL(request.url);
      const origin = reqUrl.origin;
      const redirectUri = `${origin}/api/gdrive/callback`;
      const stateJwt = await signJwt({ sub: user.id, origin, purpose: "gdrive_oauth", nonce: crypto.randomUUID() }, jwtSecret);
      const authUrl = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email",
        access_type: "offline",
        include_granted_scopes: "true",
        prompt: "consent select_account",
        state: stateJwt
      }).toString();
      return jsonRes({ ok: true, auth_url: authUrl, redirect_uri: redirectUri });
    }

    if (route === "gdrive/callback") {
      const url = new URL(request.url);
      const code = url.searchParams.get("code") || "";
      const state = url.searchParams.get("state") || "";
      const errParam = url.searchParams.get("error") || "";

      const htmlResp = (ok, payload) => new Response(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Google Drive — SAPA SISWA</title><style>body{font-family:Segoe UI,Arial,sans-serif;background:#09090b;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;text-align:center;}.card{background:#18181b;border:2px solid #facc15;border-radius:16px;padding:24px;max-width:420px;}h2{color:#facc15;margin-top:0;}</style></head><body><div class="card"><h2>${ok ? "Google Drive Terhubung!" : "Koneksi Dibatalkan"}</h2><p>${String(payload.message || "")}</p><p style="font-size:12px;color:#a1a1aa;">Jendela ini akan tertutup otomatis...</p></div><script>try{if(window.opener){window.opener.postMessage(${JSON.stringify({ type: "SAPA_GDRIVE_OAUTH_RESULT", ok, ...payload })}, "*");}setTimeout(function(){window.close();}, 900);}catch(e){}</script></body></html>`, {
        headers: { "Content-Type": "text/html; charset=utf-8" }
      });

      if (errParam || !code || !state) {
        return htmlResp(false, { message: "Otorisasi dibatalkan atau kode tidak valid: " + (errParam || "missing code") });
      }
      const stData = await verifyJwt(state, jwtSecret);
      if (!stData || stData.purpose !== "gdrive_oauth" || !stData.sub) {
        return htmlResp(false, { message: "State keamanan kedaluwarsa. Silakan ulangi klik Hubungkan Drive." });
      }

      const sys = await env.DB.prepare("SELECT google_oauth_client_id FROM pengaturan_sistem WHERE id = 1").first();
      const clientId = String(sys?.google_oauth_client_id || env.GOOGLE_OAUTH_CLIENT_ID || "").trim();
      const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim();
      const redirectUri = `${url.origin}/api/gdrive/callback`;

      const tkRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code, client_id: clientId, client_secret: clientSecret,
          redirect_uri: redirectUri, grant_type: "authorization_code"
        }).toString()
      });
      const tkJson = await tkRes.json();
      if (!tkRes.ok || !tkJson.access_token) {
        return htmlResp(false, { message: "Gagal menukar kode OAuth Google: " + (tkJson.error_description || tkJson.error || tkRes.status) });
      }

      let gEmail = "Google Drive Terhubung";
      try {
        const uRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: "Bearer " + tkJson.access_token }
        });
        if (uRes.ok) {
          const uJson = await uRes.json();
          if (uJson.email) gEmail = uJson.email;
        }
      } catch {}

      if (tkJson.refresh_token) {
        const encRt = await encryptText(tkJson.refresh_token, jwtSecret);
        await env.DB.prepare("UPDATE profil_pengguna SET gdrive_refresh_token_enc = ?, gdrive_email = ?, gdrive_connected_at = ? WHERE id = ?")
          .bind(encRt, gEmail, nowWibDateTime().iso, stData.sub).run();
      } else {
        await env.DB.prepare("UPDATE profil_pengguna SET gdrive_email = ?, gdrive_connected_at = ? WHERE id = ?")
          .bind(gEmail, nowWibDateTime().iso, stData.sub).run();
      }

      return htmlResp(true, {
        email: gEmail,
        access_token: tkJson.access_token,
        expires_in: tkJson.expires_in || 3500,
        message: `Akun ${gEmail} tersambung permanen ke akun SAPA SISWA Anda.`
      });
    }

    if (route === "gdrive/token") {
      const user = await getAuthUser(request, env);
      if (!user) return jsonRes({ ok: false, error: "Harus login." }, 401);
      const row = await env.DB.prepare("SELECT gdrive_refresh_token_enc, gdrive_email FROM profil_pengguna WHERE id = ?").bind(user.id).first();
      if (!row || !row.gdrive_refresh_token_enc) {
        return jsonRes({ ok: false, connected: false, error: "Google Drive belum terhubung." });
      }
      const sys = await env.DB.prepare("SELECT google_oauth_client_id FROM pengaturan_sistem WHERE id = 1").first();
      const clientId = String(sys?.google_oauth_client_id || env.GOOGLE_OAUTH_CLIENT_ID || "").trim();
      const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim();
      if (!clientId || !clientSecret) {
        return jsonRes({ ok: false, error: "Konfigurasi OAuth server belum lengkap." }, 500);
      }
      const refreshToken = await decryptText(row.gdrive_refresh_token_enc, jwtSecret);
      if (!refreshToken) return jsonRes({ ok: false, connected: false, error: "Token tersimpan tidak valid." });

      const tkRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId, client_secret: clientSecret,
          refresh_token: refreshToken, grant_type: "refresh_token"
        }).toString()
      });
      const tkJson = await tkRes.json();
      if (!tkRes.ok || !tkJson.access_token) {
        if (tkJson.error === "invalid_grant") {
          await env.DB.prepare("UPDATE profil_pengguna SET gdrive_refresh_token_enc = '', gdrive_email = '', gdrive_connected_at = '' WHERE id = ?").bind(user.id).run();
          return jsonRes({ ok: false, connected: false, revoked: true, error: "Izin Google Drive dicabut atau kedaluwarsa. Silakan hubungkan kembali." });
        }
        return jsonRes({ ok: false, error: "Gagal menyegarkan token Drive: " + (tkJson.error_description || tkJson.error) }, 502);
      }
      return jsonRes({
        ok: true, connected: true,
        access_token: tkJson.access_token,
        expires_in: tkJson.expires_in || 3500,
        email: row.gdrive_email || "Google Drive Aktif"
      });
    }

    if (route === "gdrive/disconnect") {
      const user = await getAuthUser(request, env);
      if (!user) return jsonRes({ ok: false, error: "Harus login." }, 401);
      const row = await env.DB.prepare("SELECT gdrive_refresh_token_enc FROM profil_pengguna WHERE id = ?").bind(user.id).first();
      if (row && row.gdrive_refresh_token_enc) {
        try {
          const rt = await decryptText(row.gdrive_refresh_token_enc, jwtSecret);
          if (rt) await fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(rt), { method: "POST" });
        } catch {}
      }
      await env.DB.prepare("UPDATE profil_pengguna SET gdrive_refresh_token_enc = '', gdrive_email = '', gdrive_connected_at = '' WHERE id = ?").bind(user.id).run();
      return jsonRes({ ok: true, message: "Sambungan Google Drive telah dilepas dari akun Anda." });
    }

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
  if (table === "perpustakaan_ebook" && action !== "select" && (!user || user.role !== "superadmin")) {
    return { data: null, error: { message: "Hanya Super Admin yang dapat mengatur koleksi Perpustakaan Digital." } };
  }
  if (!user) return { data: null, error: { message: "Autentikasi diperlukan." } };

  const action = q.action || "select";
  const filters = Array.isArray(q.filters) ? q.filters : [];

  // Enforce school lock on write operations
  if (action !== "select" && user.role !== "superadmin") {
    if (["pengaturan_sistem", "struktur_mapel"].includes(table)) {
      return { data: null, error: { message: "Hanya Super Admin yang dapat mengubah data ini." } };
    }
    if (table === "sekolah" && user.role !== "admin") {
      return { data: null, error: { message: "Hanya Admin Sekolah atau Super Admin yang dapat mengubah identitas sekolah." } };
    }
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
      } else if (table === "profil_pengguna") {
        if (["admin", "kepsek"].includes(user.role)) {
          whereParts.push("(id = ? OR sekolah_id = ?)");
          binds.push(user.id, user.sekolah_id || "");
        } else {
          whereParts.push("id = ?");
          binds.push(user.id);
        }
      }
    }

    buildWhere(filters, whereParts, binds);

    if (q.countOnly) {
      const sql = `SELECT COUNT(*) AS cnt FROM ${table}` + (whereParts.length ? " WHERE " + whereParts.join(" AND ") : "");
      const row = await env.DB.prepare(sql).bind(...binds).first();
      return { data: null, count: row ? row.cnt : 0, error: null };
    }

    const selCols = parseSelectColumns(q.select, table);
    let sql = `SELECT ${selCols} FROM ${table}`;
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
      const item = normalizeRecordForIndex(table, rawItem);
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
    for (let bi = 0; bi < stmts.length; bi += 50) {
      await env.DB.batch(stmts.slice(bi, bi + 50));
    }
    return { data: items, error: null };
  }

  if (action === "update") {
    const item = normalizeRecordForIndex(table, q.payload || {});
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
    if (user.role !== "superadmin" && (scopedTables.has(table) || table === "kalender_pendidikan") && user.sekolah_id) {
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
    if (user.role !== "superadmin" && (scopedTables.has(table) || table === "kalender_pendidikan") && user.sekolah_id) {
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
    if (f.op === "eq") {
      if (col === "role" && f.val === "humas") {
        whereParts.push("(role = 'humas' OR peran_guru = 'Pembuat Berita')");
      } else if (col === "role" && f.val === "pengawas") {
        whereParts.push("(role = 'pengawas' OR peran_guru = 'Pengawas Kecamatan')");
      } else {
        whereParts.push(`${col} = ?`); binds.push(normValIn(col, f.val));
      }
    }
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
    const sys = await env.DB.prepare("SELECT * FROM pengaturan_sistem WHERE id = 1").first();
    const safeOut = {
      footer_text: sys?.footer_text || "© 2026 SAPA SISWA — Sistem Administrasi, Presensi & Asesmen Siswa",
      logo_sekolah_list: sys?.logo_sekolah_list || "[]",
      google_oauth_client_id: sys?.google_oauth_client_id || "",
      gemini_model: String(sys?.gemini_model || "").trim() || "gemini-3.5-flash-lite"
    };
    return { data: normRowOut(safeOut, "pengaturan_sistem"), error: null };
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

    const siswa = await env.DB.prepare("SELECT id, sekolah_id, nama_siswa, kelas FROM siswa WHERE uid_rfid = ? AND status = 'AKTIF' LIMIT 1").bind(uid).first();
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
    const siswa = await findActiveSiswaByKey(env, key, pin, false);
    if (!siswa) return { data: { sukses: false, pesan: "NISN atau PIN tidak cocok. Silakan hubungi wali kelas." }, error: null };

    const sek = normRowOut(await env.DB.prepare("SELECT * FROM sekolah WHERE id = ?").bind(siswa.sekolah_id).first(), "sekolah");
    const today = nowWibDateTime().tanggal;
    const bulanNow = today.slice(0, 7);
    const reqBulanRaw = String(p.p_bulan || bulanNow).trim().toUpperCase();
    const isAllMonths = reqBulanRaw === "ALL" || reqBulanRaw === "SEMUA";
    const bulanFilter = (!isAllMonths && /^\d{4}-\d{2}$/.test(reqBulanRaw)) ? reqBulanRaw : bulanNow;

    const libToday = await isAbsensiLibur(env, siswa.sekolah_id, today, siswa.kelas);

    // Hemat Row Reads (Cloudflare Free): default hanya baca presensi bulan berjalan (maks 65 baris), atau maks 150 jika pilih Semua Bulan
    const pres = isAllMonths
      ? ((await env.DB.prepare("SELECT tanggal, mapel, status, waktu_masuk, keterangan, sumber_input, created_at FROM presensi WHERE siswa_id = ? ORDER BY tanggal DESC, created_at DESC LIMIT 150").bind(siswa.id).all()).results || [])
      : ((await env.DB.prepare("SELECT tanggal, mapel, status, waktu_masuk, keterangan, sumber_input, created_at FROM presensi WHERE siswa_id = ? AND tanggal LIKE ? ORDER BY tanggal DESC, created_at DESC LIMIT 65").bind(siswa.id, bulanFilter + "%").all()).results || []);

    const [nilaiRawRes, cfgNilRes, eskulRes, catRes, pgRes, kalRes] = await Promise.all([
      env.DB.prepare("SELECT mapel, uh_1, uh_2, uh_3, uh_4, uh_5, uh_6, uh_7, uh_8, uh_9, uh_10, uts_1, uas_1, uts_2, uas_2, nilai_raport_1, nilai_raport_2 FROM nilai_rapor WHERE siswa_id = ? AND kelas = ? ORDER BY mapel ASC").bind(siswa.id, siswa.kelas).all(),
      env.DB.prepare("SELECT * FROM konfigurasi_nilai WHERE sekolah_id = ? AND kelas = ?").bind(siswa.sekolah_id, siswa.kelas).all(),
      env.DB.prepare("SELECT m.jenis, m.nama_kegiatan, ne.semester, ne.nilai, ne.predikat, ne.keterangan FROM nilai_eskul_kokurikuler ne JOIN master_eskul_kokurikuler m ON m.id = ne.kegiatan_id WHERE ne.siswa_id = ? AND ne.kelas = ?").bind(siswa.id, siswa.kelas).all(),
      env.DB.prepare("SELECT tanggal, kategori, bidang_bk, catatan FROM catatan_siswa WHERE siswa_id = ? AND tampil_ke_ortu = 1 ORDER BY tanggal DESC LIMIT 25").bind(siswa.id).all(),
      env.DB.prepare("SELECT * FROM pengumuman WHERE aktif = 1 AND target_roles LIKE '%\"ortu\"%' AND (sekolah_id IS NULL OR sekolah_id = ?) ORDER BY created_at DESC LIMIT 10").bind(siswa.sekolah_id).all(),
      env.DB.prepare("SELECT * FROM kalender_pendidikan WHERE (sekolah_id IS NULL OR sekolah_id = ?) ORDER BY tanggal_mulai ASC LIMIT 100").bind(siswa.sekolah_id).all()
    ]);

    // Peta konfigurasi & status rilis per mapel (nilai yang belum dirilis guru disembunyikan total dari orang tua)
    const cfgMap = {};
    (cfgNilRes.results || []).forEach(rawC => {
      const c = normRowOut(rawC, "konfigurasi_nilai");
      let rilisObj = {};
      if (c.rilis_json && typeof c.rilis_json === "object") rilisObj = c.rilis_json;
      else if (typeof c.rilis_json === "string" && c.rilis_json.trim().startsWith("{")) {
        try { rilisObj = JSON.parse(c.rilis_json); } catch {}
      }
      cfgMap[String(c.mapel || "").trim().toLowerCase()] = {
        kkm: Number(c.kkm) || 75,
        bobot_uh: Number(c.bobot_uh) || 50,
        bobot_uts: Number(c.bobot_uts) || 25,
        bobot_uas: Number(c.bobot_uas) || 25,
        rilis: rilisObj
      };
    });

    const GRADE_FIELDS = ["uh_1","uh_2","uh_3","uh_4","uh_5","uts_1","uas_1","uh_6","uh_7","uh_8","uh_9","uh_10","uts_2","uas_2"];
    const nilaiMasked = (nilaiRawRes.results || []).map(row => {
      const cfg = cfgMap[String(row.mapel || "").trim().toLowerCase()] || { kkm: 75, bobot_uh: 50, bobot_uts: 25, bobot_uas: 25, rilis: {} };
      const rel = cfg.rilis || {};
      const out = {
        mapel: row.mapel,
        kkm: cfg.kkm,
        bobot_uh: cfg.bobot_uh,
        bobot_uts: cfg.bobot_uts,
        bobot_uas: cfg.bobot_uas,
        rilis: rel
      };
      GRADE_FIELDS.forEach(f => {
        out[f] = rel[f] ? (row[f] !== null && row[f] !== undefined ? Number(row[f]) : null) : null;
      });
      const calcPrakiraan = (uhKeys, utsKey, uasKey) => {
        const uhVals = uhKeys.map(k => out[k]).filter(v => v !== null && Number.isFinite(v));
        const utsV = out[utsKey];
        const uasV = out[uasKey];
        if (!uhVals.length && utsV === null && uasV === null) return null;
        const avgUh = uhVals.length ? (uhVals.reduce((a, b) => a + b, 0) / uhVals.length) : 0;
        return Math.round((avgUh * (cfg.bobot_uh / 100)) + ((utsV || 0) * (cfg.bobot_uts / 100)) + ((uasV || 0) * (cfg.bobot_uas / 100)));
      };
      out.nilai_raport_1 = calcPrakiraan(["uh_1","uh_2","uh_3","uh_4","uh_5"], "uts_1", "uas_1");
      out.nilai_raport_2 = calcPrakiraan(["uh_6","uh_7","uh_8","uh_9","uh_10"], "uts_2", "uas_2");
      return out;
    });

    const skipMedia = !!p.p_ringan;
    const beritaList = skipMedia ? null : (((await env.DB.prepare(`
      SELECT b.*, sk.nama_sekolah
      FROM berita b
      LEFT JOIN sekolah sk ON sk.id = b.sekolah_id
      WHERE b.status = 'tayang'
        AND ((b.sekolah_id = ? AND b.visibilitas = 'internal') OR (b.sekolah_id IS NULL AND b.visibilitas = 'publik'))
      ORDER BY b.is_hot DESC, b.created_at DESC
      LIMIT 12
    `).bind(siswa.sekolah_id).all()).results || []).filter(r => isBeritaAktifTayang(r, today)).slice(0, 6).map(r => normRowOut(r, "berita")));

    const ebookList = skipMedia ? null : await (async () => {
      try {
        const allEb = (await env.DB.prepare("SELECT * FROM perpustakaan_ebook WHERE aktif = 1 ORDER BY created_at DESC LIMIT 80").all()).results || [];
        const swGrades = extractGradesFromRombelStr(siswa.kelas);
        const swJenj = String(sek?.jenjang || "").toUpperCase();
        return allEb
          .map(x => normRowOut(x, "perpustakaan_ebook"))
          .filter(b => matchEbookForViewer(b, { role: "ortu", jenjang: swJenj, allowedGrades: swGrades, isSuperAdmin: false }));
      } catch { return []; }
    })();

    return {
      data: {
        sukses: true,
        sekolah: sek,
        libur_hari_ini: libToday,
        bulan_presensi: isAllMonths ? "ALL" : bulanFilter,
        siswa: { nisn: siswa.nisn, nipd: siswa.nipd || "", nama_siswa: siswa.nama_siswa, kelas: siswa.kelas, fase: siswa.fase, jk: siswa.jk, uid_rfid: siswa.uid_rfid || "-" },
        presensi: pres,
        nilai: nilaiMasked,
        eskul: eskulRes.results || [],
        catatan: catRes.results || [],
        pengumuman: (pgRes.results || []).map(x => normRowOut(x, "pengumuman")),
        kalender: kalRes.results || [],
        ...(skipMedia ? {} : { berita: beritaList, ebooks: ebookList })
      },
      error: null
    };
  }

  if (name === "ajukan_izin_ortu") {
    const key = String(p.p_nisn || p.p_nipd || "").trim().toUpperCase();
    const pin = String(p.p_pin || "").trim();
    const st = String(p.p_status || "").trim().toUpperCase();
    if (!["S", "I"].includes(st)) return { data: { sukses: false, pesan: "Status hanya boleh S atau I." }, error: null };
    const siswa = await findActiveSiswaByKey(env, key, pin, false);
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
    const siswa = await findActiveSiswaByKey(env, key, pinLama, false);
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

  // 5. CBT SISWA: LOGIN (CEK IZIN PWA VS WAJIB APK + NILAI DIRILIS), UNDUH, KIRIM
  if (name === "cbt_login_siswa") {
    const nisn = String(p.p_nisn || "").trim().toUpperCase();
    const pin = String(p.p_pin || "").trim();
    const isApk = !!p.p_is_apk;
    const siswa = await findActiveSiswaByKey(env, nisn, pin, true);
    if (!siswa) return { data: { ok: false, error: "NISN atau PIN tidak cocok." }, error: null };
    if (siswa.jenjang === "SD") return { data: { ok: false, error: "Fitur CBT Offline hanya diaktifkan untuk jenjang SMP / MTs." }, error: null };

    // Cek aturan perangkat: Default WAJIB APK Android, kecuali Admin Sekolah mengizinkan PWA untuk siswa ini
    const bolehPwa = siswa.izinkan_pwa === 1;
    if (!isApk && !bolehPwa) {
      return {
        data: {
          ok: false,
          require_apk: true,
          error: "Akun Anda diatur WAJIB menggunakan Aplikasi APK CBT SAPA SISWA (Android). Jika memakai iPhone atau Laptop, hubungi Admin Sekolah untuk mengaktifkan izin PWA."
        },
        error: null
      };
    }

    // v3.2: Ambil metadata ringan TANPA soal_json + direct index pada nisn!
    const pakets = (await env.DB.prepare("SELECT id, judul_ujian, mata_pelajaran, kategori, kelas, durasi_menit, status, versi_paket, mode_arab, tampilkan_nilai, nilai_dirilis, jumlah_soal FROM cbt_paket_ujian WHERE sekolah_id = ? AND status IN ('aktif', 'selesai') ORDER BY created_at DESC").bind(siswa.sekolah_id).all()).results || [];
    const hasils = (await env.DB.prepare("SELECT paket_id, skor, jumlah_benar, total_soal, catatan_guru, waktu_selesai FROM cbt_hasil_ujian WHERE nisn = ?").bind(siswa.nisn).all()).results || [];
    const hMap = {}; hasils.forEach(h => hMap[h.paket_id] = h);

    const list = pakets.filter(pk => (pk.status === "aktif" && cbtKelasCocok(pk.kelas, siswa.kelas)) || !!hMap[pk.id]).map(pk => {
      const h = hMap[pk.id];
      const dirilis = pk.nilai_dirilis === 1;
      const jml = Number(pk.jumlah_soal) || 0;
      return {
        id: pk.id, judul_ujian: pk.judul_ujian, mata_pelajaran: pk.mata_pelajaran,
        kategori: pk.kategori || "UH", kelas: pk.kelas, durasi_menit: pk.durasi_menit,
        status_sesi: pk.status,
        jumlah_soal: jml, versi_paket: pk.versi_paket || 1,
        mode_arab: pk.mode_arab === 1,
        sudah_kirim: !!h,
        nilai_dirilis: dirilis,
        skor: (h && dirilis) ? h.skor : null,
        jumlah_benar: (h && dirilis) ? h.jumlah_benar : null,
        total_soal: (h && dirilis) ? h.total_soal : jml,
        catatan_guru: (h && dirilis) ? (h.catatan_guru || "") : ""
      };
    });

    return {
      data: {
        ok: true,
        siswa: { nisn: siswa.nisn, nama_siswa: siswa.nama_siswa, kelas: siswa.kelas, nama_sekolah: siswa.nama_sekolah, jenjang: siswa.jenjang, izinkan_pwa: bolehPwa },
        paket_list: list
      },
      error: null
    };
  }

  if (name === "cbt_unduh_paket_by_id") {
    const nisn = String(p.p_nisn || "").trim().toUpperCase();
    const pin = String(p.p_pin || "").trim();
    const isApk = !!p.p_is_apk;
    const siswa = await findActiveSiswaByKey(env, nisn, pin, true);
    if (!siswa) return { data: { ok: false, error: "Autentikasi siswa tidak valid." }, error: null };
    if (siswa.jenjang === "SD") return { data: { ok: false, error: "CBT khusus jenjang SMP / MTs." }, error: null };
    if (!isApk && siswa.izinkan_pwa !== 1) return { data: { ok: false, error: "Akun Anda wajib menggunakan APK CBT SAPA SISWA." }, error: null };

    const pk = await env.DB.prepare("SELECT * FROM cbt_paket_ujian WHERE id = ? AND sekolah_id = ?").bind(p.p_paket_id, siswa.sekolah_id).first();
    if (!pk || pk.status !== "aktif") return { data: { ok: false, error: "Paket ujian tidak ditemukan atau sudah ditutup." }, error: null };
    if (!cbtKelasCocok(pk.kelas, siswa.kelas)) return { data: { ok: false, error: `Ujian khusus kelas ${pk.kelas}.` }, error: null };

    const sudah = await env.DB.prepare("SELECT id, skor FROM cbt_hasil_ujian WHERE paket_id = ? AND nisn = ? LIMIT 1").bind(pk.id, siswa.nisn).first();
    if (sudah) return { data: { ok: false, error: "Anda sudah mengirim ujian ini sebelumnya." }, error: null };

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
          tampilkan_nilai: pk.tampilkan_nilai === 1, nilai_dirilis: pk.nilai_dirilis === 1,
          mode_arab: pk.mode_arab === 1, versi_paket: pk.versi_paket || 1, soal: soalBersih
        }
      },
      error: null
    };
  }

  if (name === "cbt_kirim_hasil_siswa") {
    const nisn = String(p.p_nisn || "").trim().toUpperCase();
    const siswa = await env.DB.prepare("SELECT id, sekolah_id, nisn, nama_siswa, kelas FROM siswa WHERE nisn = ? LIMIT 1").bind(nisn).first();
    if (!siswa) return { data: { ok: false, error: "NISN tidak valid." }, error: null };
    const pk = await env.DB.prepare("SELECT id, soal_json, nilai_dirilis FROM cbt_paket_ujian WHERE sekolah_id = ? AND kode_ujian = ? LIMIT 1").bind(siswa.sekolah_id, String(p.p_kode_ujian || "").trim().toUpperCase()).first();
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

    await env.DB.prepare("UPDATE cbt_peserta_status SET status_peserta = 'selesai' WHERE paket_id = ? AND nisn = ?")
      .bind(pk.id, siswa.nisn).run();

    const dirilis = pk.nilai_dirilis === 1;
    return {
      data: {
        ok: true,
        nilai_dirilis: dirilis,
        tampilkan_nilai: dirilis,
        skor: dirilis ? calc.skor : null,
        jumlah_benar: dirilis ? calc.benar : null,
        total_soal: calc.total,
        pelanggaran: pel
      },
      error: null
    };
  }


  // 5B. v3.8: BERITA BERANDA (KHUSUS GLOBAL), BERITA PUBLIK (GLOBAL + KATEGORI), & BERITA PINTAR (GLOBAL + INTERNAL SAAT LOGIN)
  if (name === "get_berita_beranda") {
    const limit = Math.min(8, Math.max(1, Number(p.p_limit) || 5));
    const rows = (await env.DB.prepare(`
      SELECT b.*, 'Berita Global' AS nama_sekolah
      FROM berita b
      WHERE b.visibilitas = 'publik' AND b.sekolah_id IS NULL AND b.status = 'tayang' AND b.is_hot = 1
      ORDER BY b.created_at DESC
      LIMIT 40
    `).all()).results || [];
    const todayWib = nowWibDateTime().tanggal;
    const activeRows = rows.filter(r => isBeritaAktifTayang(r, todayWib)).slice(0, limit);
    return { data: activeRows.map(r => normRowOut(r, "berita")), error: null };
  }

  if (name === "get_berita_publik") {
    if (p.p_id) {
      const detail = await env.DB.prepare(`
        SELECT b.*, 'Berita Global' AS nama_sekolah
        FROM berita b
        WHERE b.id = ? AND b.visibilitas = 'publik' AND b.sekolah_id IS NULL AND b.status = 'tayang'
        LIMIT 1
      `).bind(String(p.p_id)).first();
      if (!detail || !isBeritaAktifTayang(detail, nowWibDateTime().tanggal)) return { data: null, error: { message: "Berita tidak ditemukan, sudah berakhir masa tayangnya, atau bersifat internal sekolah." } };
      await env.DB.prepare("UPDATE berita SET views = COALESCE(views, 0) + 1 WHERE id = ?").bind(detail.id).run();
      return { data: normRowOut(detail, "berita"), error: null };
    }
    const where = ["b.visibilitas = 'publik'", "b.sekolah_id IS NULL", "b.status = 'tayang'"];
    const binds = [];
    if (p.p_kategori) { where.push("b.kategori = ?"); binds.push(String(p.p_kategori)); }
    if (p.p_q && String(p.p_q).trim()) {
      const like = "%" + String(p.p_q).trim() + "%";
      where.push("(b.judul LIKE ? OR b.ringkasan LIKE ? OR b.nama_siswa_prestasi LIKE ? OR b.nama_lomba LIKE ?)");
      binds.push(like, like, like, like);
    }
    const lim = Math.min(60, Math.max(1, Number(p.p_limit) || 24));
    const rows = (await env.DB.prepare(`
      SELECT b.*, 'Berita Global' AS nama_sekolah
      FROM berita b
      WHERE ${where.join(" AND ")}
      ORDER BY b.is_hot DESC, b.created_at DESC
      LIMIT ?
    `).bind(...binds, Math.min(80, lim + 20)).all()).results || [];
    const todayWibPub = nowWibDateTime().tanggal;
    return { data: rows.filter(r => isBeritaAktifTayang(r, todayWibPub)).slice(0, lim).map(r => normRowOut(r, "berita")), error: null };
  }

  if (name === "get_berita_pintar") {
    let viewerMode = "publik";
    let viewerRole = "publik";
    let viewerSekolahId = null;
    let viewerNamaSekolah = "";
    let viewerNama = "";

    if (user) {
      viewerRole = user.role;
      viewerNama = user.nama_lengkap || "";
      if (user.role === "superadmin") {
        viewerMode = "superadmin";
        viewerNamaSekolah = "Super Admin (Semua Cakupan)";
      } else if (user.sekolah_id) {
        viewerMode = "warga_sekolah";
        viewerSekolahId = user.sekolah_id;
        const sk = await env.DB.prepare("SELECT nama_sekolah FROM sekolah WHERE id = ?").bind(user.sekolah_id).first();
        viewerNamaSekolah = sk?.nama_sekolah || "Sekolah Anda";
      } else {
        viewerMode = "logged_global";
        viewerNamaSekolah = user.role === "pengawas" ? ("Pengawas " + (user.wilayah_kecamatan || "")) : "Redaksi Global";
      }
    } else if (p.p_ortu_nisn && p.p_ortu_pin) {
      const sw = await env.DB.prepare("SELECT s.id, s.sekolah_id, s.nama_siswa, sk.nama_sekolah FROM siswa s JOIN sekolah sk ON sk.id = s.sekolah_id WHERE s.nisn = ? AND s.pin_ortu = ? LIMIT 1")
        .bind(String(p.p_ortu_nisn).trim(), String(p.p_ortu_pin).trim()).first();
      if (sw && sw.sekolah_id) {
        viewerMode = "warga_sekolah";
        viewerRole = "ortu";
        viewerSekolahId = sw.sekolah_id;
        viewerNamaSekolah = sw.nama_sekolah || "Sekolah Anak";
        viewerNama = "Orang Tua " + (sw.nama_siswa || "");
      }
    }

    if (p.p_id) {
      const detail = await env.DB.prepare(`
        SELECT b.*, sk.nama_sekolah, sk.kecamatan
        FROM berita b
        LEFT JOIN sekolah sk ON sk.id = b.sekolah_id
        WHERE b.id = ? AND b.status = 'tayang'
        LIMIT 1
      `).bind(String(p.p_id)).first();
      if (!detail) return { data: null, error: { message: "Berita tidak ditemukan." } };

      const isGlobalPub = (detail.visibilitas === "publik" && !detail.sekolah_id);
      const canReadInternal = (viewerMode === "superadmin") || (viewerSekolahId && detail.sekolah_id === viewerSekolahId);
      if (!isGlobalPub && !canReadInternal) {
        return { data: null, error: { message: "Berita ini bersifat Internal Sekolah. Silakan login terlebih dahulu sebagai warga sekolah terkait." } };
      }
      if (viewerMode !== "superadmin" && !isBeritaAktifTayang(detail, nowWibDateTime().tanggal)) {
        return { data: null, error: { message: "Masa tayang berita ini telah berakhir." } };
      }
      await env.DB.prepare("UPDATE berita SET views = COALESCE(views, 0) + 1 WHERE id = ?").bind(detail.id).run();
      const outDet = normRowOut(detail, "berita");
      if (!outDet.font_size) outDet.font_size = 16;
      return {
        data: { mode: viewerMode, role: viewerRole, nama_sekolah: viewerNamaSekolah, nama_user: viewerNama, detail: outDet },
        error: null
      };
    }

    const where = ["b.status = 'tayang'"];
    const binds = [];
    const scope = String(p.p_scope || "semua").toLowerCase();

    if (viewerMode === "superadmin") {
      if (scope === "global") where.push("(b.visibilitas = 'publik' AND b.sekolah_id IS NULL)");
      else if (scope === "internal") where.push("b.visibilitas = 'internal'");
    } else if (viewerMode === "warga_sekolah" && viewerSekolahId) {
      if (scope === "global") {
        where.push("(b.visibilitas = 'publik' AND b.sekolah_id IS NULL)");
      } else if (scope === "internal") {
        where.push("(b.sekolah_id = ? AND b.visibilitas = 'internal')");
        binds.push(viewerSekolahId);
      } else {
        where.push("((b.visibilitas = 'publik' AND b.sekolah_id IS NULL) OR (b.sekolah_id = ? AND b.visibilitas = 'internal'))");
        binds.push(viewerSekolahId);
      }
    } else {
      where.push("(b.visibilitas = 'publik' AND b.sekolah_id IS NULL)");
    }

    if (p.p_kategori) { where.push("b.kategori = ?"); binds.push(String(p.p_kategori)); }
    if (p.p_q && String(p.p_q).trim()) {
      const like = "%" + String(p.p_q).trim() + "%";
      where.push("(b.judul LIKE ? OR b.ringkasan LIKE ? OR b.nama_siswa_prestasi LIKE ? OR b.nama_lomba LIKE ?)");
      binds.push(like, like, like, like);
    }

    const lim = Math.min(60, Math.max(1, Number(p.p_limit) || 30));
    const rows = (await env.DB.prepare(`
      SELECT b.*, sk.nama_sekolah
      FROM berita b
      LEFT JOIN sekolah sk ON sk.id = b.sekolah_id
      WHERE ${where.join(" AND ")}
      ORDER BY b.is_hot DESC, b.created_at DESC
      LIMIT ?
    `).bind(...binds, Math.min(80, lim + 20)).all()).results || [];
    const todayWibPin = nowWibDateTime().tanggal;
    const visibleRows = (viewerMode === "superadmin" ? rows : rows.filter(r => isBeritaAktifTayang(r, todayWibPin))).slice(0, lim);

    return {
      data: {
        mode: viewerMode,
        role: viewerRole,
        nama_sekolah: viewerNamaSekolah,
        nama_user: viewerNama,
        list: visibleRows.map(r => normRowOut(r, "berita"))
      },
      error: null
    };
  }


  // 5C. v3.9: METADATA NOTIFIKASI BERITA BARU (TITIK MERAH / BALON — SEBELUM & SESUDAH LOGIN)
  if (name === "get_berita_notif_meta") {
    let scopeKey = "publik";
    let whereSql = "status = 'tayang' AND visibilitas = 'publik' AND sekolah_id IS NULL";
    let binds = [];

    if (user) {
      if (user.role === "superadmin") {
        scopeKey = "superadmin";
        whereSql = "status = 'tayang'";
      } else if (user.sekolah_id) {
        scopeKey = "sek_" + user.sekolah_id;
        whereSql = "status = 'tayang' AND ((visibilitas = 'publik' AND sekolah_id IS NULL) OR (sekolah_id = ? AND visibilitas = 'internal'))";
        binds = [user.sekolah_id];
      }
    } else if (p.p_ortu_nisn && p.p_ortu_pin) {
      const sw = await env.DB.prepare("SELECT sekolah_id FROM siswa WHERE nisn = ? AND pin_ortu = ? LIMIT 1")
        .bind(String(p.p_ortu_nisn).trim(), String(p.p_ortu_pin).trim()).first();
      if (sw && sw.sekolah_id) {
        scopeKey = "sek_" + sw.sekolah_id;
        whereSql = "status = 'tayang' AND ((visibilitas = 'publik' AND sekolah_id IS NULL) OR (sekolah_id = ? AND visibilitas = 'internal'))";
        binds = [sw.sekolah_id];
      }
    }

    const allCand = (await env.DB.prepare(`SELECT * FROM berita WHERE ${whereSql} ORDER BY created_at DESC LIMIT 120`).bind(...binds).all()).results || [];
    const todayNotif = nowWibDateTime().tanggal;
    const activeCand = scopeKey === "superadmin" ? allCand : allCand.filter(r => isBeritaAktifTayang(r, todayNotif));
    const latestRow = activeCand[0] || null;
    const totalCount = activeCand.length;

    const lastSeen = String(p.p_last_seen || "").trim();
    let unreadCount = 0;
    if (totalCount > 0) {
      if (!lastSeen) {
        unreadCount = totalCount;
      } else {
        unreadCount = activeCand.filter(r => String(r.created_at || "") > lastSeen).length;
      }
    }

    return {
      data: {
        scope_key: scopeKey,
        total_count: totalCount,
        unread_count: unreadCount,
        latest_at: latestRow?.created_at || "",
        latest_id: latestRow?.id || "",
        latest_judul: latestRow?.judul || ""
      },
      error: null
    };
  }


  // 5D. v3.10: PERPUSTAKAAN DIGITAL E-BOOK PDF (FILTER OTOMATIS PERAN, JENJANG & KELAS)
  function extractGradesFromRombelStr(str) {
    const out = [];
    String(str || "").split(/[,;]+/).forEach(tok => {
      const m = tok.trim().match(/\d+/);
      if (m && !out.includes(m[0])) out.push(m[0]);
    });
    return out;
  }

  function matchEbookForViewer(book, { role, jenjang, allowedGrades, isSuperAdmin }) {
    if (!book) return false;
    if (isSuperAdmin) return true;
    if (!book.aktif) return false;

    const bJenj = String(book.jenjang || "SEMUA").toUpperCase();
    const bAud = String(book.audiens || "semua").toLowerCase();
    const rawKls = String(book.kelas_target || "SEMUA").trim().toUpperCase();
    const bGrades = (rawKls === "" || rawKls === "SEMUA" || rawKls === "ALL")
      ? ["SEMUA"]
      : rawKls.split(/[,;]+/).map(x => { const m = x.trim().match(/\d+/); return m ? m[0] : x.trim(); }).filter(Boolean);

    // Filter Jenjang (jika viewer terikat sekolah SD/SMP)
    if (jenjang && bJenj !== "SEMUA" && bJenj !== String(jenjang).toUpperCase()) {
      return false;
    }

    // Filter Audiens & Kelas berdasarkan peran
    if (role === "ortu") {
      if (bAud === "guru") return false;
      if (!bGrades.includes("SEMUA")) {
        if (!allowedGrades.length) return false;
        if (!allowedGrades.some(g => bGrades.includes(g))) return false;
      }
      return true;
    }

    if (role === "pendidik") {
      if (bAud === "ortu") return false;
      if (!bGrades.includes("SEMUA")) {
        if (!allowedGrades.length) return false;
        if (!allowedGrades.some(g => bGrades.includes(g))) return false;
      }
      return true;
    }

    // Kepsek / Admin Sekolah / Pengawas / Humas -> dapat melihat seluruh koleksi aktif (sesuai jenjang jika terikat sekolah)
    return true;
  }

  if (name === "get_perpustakaan_pintar") {
    let viewerRole = "tamu";
    let viewerLabel = "Silakan login untuk mengakses Perpustakaan Digital";
    let viewerJenjang = "";
    let allowedGrades = [];
    let isSuperAdmin = false;
    let isLoggedIn = false;

    if (user) {
      isLoggedIn = true;
      viewerRole = user.role;
      if (user.role === "superadmin") {
        isSuperAdmin = true;
        viewerLabel = "Super Admin — Semua Koleksi E-Book";
      } else {
        let sk = null;
        if (user.sekolah_id) {
          sk = await env.DB.prepare("SELECT nama_sekolah, jenjang FROM sekolah WHERE id = ?").bind(user.sekolah_id).first();
          viewerJenjang = sk?.jenjang || "";
        }
        if (user.role === "pendidik") {
          const rawKls = (user.peran_guru === "Guru Kelas" && user.wali_kelas_rombel)
            ? user.wali_kelas_rombel
            : [user.wali_kelas_rombel || "", user.kelas_pengampu || ""].filter(Boolean).join(",");
          allowedGrades = extractGradesFromRombelStr(rawKls);
          const klsTxt = allowedGrades.length ? ("Kelas " + allowedGrades.join(", ")) : "Semua Kelas";
          viewerLabel = `${user.peran_guru === "Guru Mapel" ? "Guru Mapel" : "Guru Kelas"} (${klsTxt}${viewerJenjang ? " • " + viewerJenjang : ""})`;
        } else if (user.role === "kepsek" || user.role === "admin") {
          viewerLabel = `${user.role === "kepsek" ? "Kepala Sekolah" : "Admin Sekolah"} — Semua Koleksi ${viewerJenjang || "Sekolah"}`;
        } else if (user.role === "pengawas") {
          viewerLabel = "Pengawas Kecamatan — Semua Koleksi E-Book";
        } else {
          viewerLabel = "Redaksi — Semua Koleksi E-Book";
        }
      }
    } else if (p.p_ortu_nisn && p.p_ortu_pin) {
      const sw = await env.DB.prepare("SELECT s.nama_siswa, s.kelas, sk.nama_sekolah, sk.jenjang FROM siswa s JOIN sekolah sk ON sk.id = s.sekolah_id WHERE s.nisn = ? AND s.pin_ortu = ? LIMIT 1")
        .bind(String(p.p_ortu_nisn).trim(), String(p.p_ortu_pin).trim()).first();
      if (sw) {
        isLoggedIn = true;
        viewerRole = "ortu";
        viewerJenjang = sw.jenjang || "";
        allowedGrades = extractGradesFromRombelStr(sw.kelas);
        viewerLabel = `Orang Tua (${sw.nama_siswa} • Kelas ${sw.kelas})`;
      }
    }

    if (!isLoggedIn) {
      return { data: { logged_in: false, role: "tamu", label: viewerLabel, list: [] }, error: null };
    }

    let rows = [];
    try {
      const sqlAll = (isSuperAdmin && p.p_include_inactive)
        ? "SELECT * FROM perpustakaan_ebook ORDER BY created_at DESC LIMIT 300"
        : "SELECT * FROM perpustakaan_ebook WHERE aktif = 1 ORDER BY created_at DESC LIMIT 300";
      rows = (await env.DB.prepare(sqlAll).all()).results || [];
    } catch (tblErr) {
      if (/no such table:\s*perpustakaan_ebook/i.test(String(tblErr?.message || tblErr))) {
        return { data: { logged_in: true, role: viewerRole, jenjang: viewerJenjang, grades: allowedGrades, label: viewerLabel, list: [], needs_patch: true }, error: null };
      }
      throw tblErr;
    }

    const katFlt = String(p.p_kategori || "").trim();
    const qFlt = String(p.p_q || "").trim().toLowerCase();

    const filtered = rows
      .map(r => normRowOut(r, "perpustakaan_ebook"))
      .filter(b => matchEbookForViewer(b, { role: viewerRole, jenjang: viewerJenjang, allowedGrades, isSuperAdmin }))
      .filter(b => !katFlt || b.kategori === katFlt)
      .filter(b => !qFlt || `${b.judul} ${b.penulis} ${b.deskripsi} ${b.kategori} ${b.kelas_target}`.toLowerCase().includes(qFlt));

    return {
      data: {
        logged_in: true,
        role: viewerRole,
        jenjang: viewerJenjang,
        grades: allowedGrades,
        label: viewerLabel,
        list: filtered
      },
      error: null
    };
  }

  if (name === "catat_baca_ebook") {
    const id = String(p.p_id || "").trim();
    if (!id) return { data: { sukses: false }, error: null };
    try {
      await env.DB.prepare("UPDATE perpustakaan_ebook SET views = COALESCE(views, 0) + 1 WHERE id = ?").bind(id).run();
    } catch {}
    return { data: { sukses: true }, error: null };
  }

  // --- AUTH REQUIRED RPCs BELOW ---
  if (!user) return { data: null, error: { message: "Harus login." } };

  // 6. CBT DASHBOARD PENGAWAS (Pantau progres per sesi: Belum Unduh, Sedang Ujian/Unduh, Selesai, Pelanggaran)
  if (name === "cbt_pengawas_monitor") {
    // v3.2: Ambil metadata ringan tanpa soal_json & jawaban_json + filter kelas langsung di SQL
    const pk = await env.DB.prepare("SELECT id, sekolah_id, judul_ujian, kode_ujian, pin_pengawas, mata_pelajaran, kelas, durasi_menit, status FROM cbt_paket_ujian WHERE id = ?").bind(p.p_paket_id).first();
    if (!pk) return { data: { ok: false, error: "Sesi ujian tidak ditemukan." }, error: null };
    if (user.role !== "superadmin" && pk.sekolah_id !== user.sekolah_id) return { data: { ok: false, error: "Akses ditolak." }, error: null };

    const kelasTokens = String(pk.kelas || "").trim().toUpperCase().split(/[,;]+/).map(x => x.trim()).filter(Boolean);
    const isExactRombelList = kelasTokens.length > 0 && kelasTokens.every(t => t !== "SEMUA" && t !== "ALL" && !/^\d+$/.test(t));
    let targetSiswa = [];
    if (isExactRombelList) {
      const ph = kelasTokens.map(() => "?").join(",");
      targetSiswa = (await env.DB.prepare(`SELECT id, nisn, nama_siswa, kelas FROM siswa WHERE sekolah_id = ? AND status = 'AKTIF' AND kelas IN (${ph}) ORDER BY kelas, nama_siswa`).bind(pk.sekolah_id, ...kelasTokens).all()).results || [];
    } else {
      const allSiswa = (await env.DB.prepare("SELECT id, nisn, nama_siswa, kelas FROM siswa WHERE sekolah_id = ? AND status = 'AKTIF' ORDER BY kelas, nama_siswa").bind(pk.sekolah_id).all()).results || [];
      targetSiswa = allSiswa.filter(s => cbtKelasCocok(pk.kelas, s.kelas));
    }
    const statuses = (await env.DB.prepare("SELECT nisn, status_peserta, waktu_unduh FROM cbt_peserta_status WHERE paket_id = ?").bind(pk.id).all()).results || [];
    const hasils = (await env.DB.prepare("SELECT id, nisn, skor, pelanggaran_keluar, mode_offline_valid, waktu_selesai FROM cbt_hasil_ujian WHERE paket_id = ?").bind(pk.id).all()).results || [];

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
    const pk = await env.DB.prepare("SELECT id, guru_id, judul_ujian, soal_json FROM cbt_paket_ujian WHERE id = ?").bind(p.p_paket_id).first();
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

  
  // 7B. Guru Rilis / Tarik Rilis Nilai CBT ke Siswa
  if (name === "cbt_rilis_nilai_paket") {
    const pk = await env.DB.prepare("SELECT * FROM cbt_paket_ujian WHERE id = ?").bind(p.p_paket_id).first();
    if (!pk) return { data: { ok: false, error: "Paket ujian tidak ditemukan." }, error: null };
    if (!["superadmin", "admin"].includes(user.role) && pk.guru_id !== user.id) return { data: { ok: false, error: "Tidak diizinkan." }, error: null };
    const nextVal = p.p_rilis ? 1 : 0;
    await env.DB.prepare("UPDATE cbt_paket_ujian SET nilai_dirilis = ?, updated_at = ? WHERE id = ?")
      .bind(nextVal, nowWibDateTime().iso, pk.id).run();
    return {
      data: {
        ok: true,
        nilai_dirilis: nextVal === 1,
        pesan: nextVal === 1
          ? `Nilai ujian "${pk.judul_ujian}" BERHASIL DIRILIS! Siswa kini dapat melihat nilainya di aplikasi CBT.`
          : `Rilis nilai "${pk.judul_ujian}" ditarik kembali (disembunyikan dari siswa).`
      },
      error: null
    };
  }

  // 8. Kredensial Sendiri & Reset Akun oleh Admin/Superadmin (abc12345)
  if (name === "ubah_kredensial_sendiri") {
    const emailBaru = String(p.p_email_baru || "").trim().toLowerCase();
    const passBaru = String(p.p_password_baru || "");
    if (!emailBaru && !passBaru) return { data: { sukses: false, pesan: "Isi email baru atau password baru." }, error: null };
    if (emailBaru) {
      const dup = await env.DB.prepare("SELECT id FROM profil_pengguna WHERE email = ? AND id != ? LIMIT 1").bind(emailBaru, user.id).first();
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
      const dup = await env.DB.prepare("SELECT id FROM profil_pengguna WHERE email = ? AND id != ? LIMIT 1").bind(emailBaru, target.id).first();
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
      const dup = await env.DB.prepare("SELECT id FROM profil_pengguna WHERE email = ? LIMIT 1").bind(email).first();
      if (dup) { gagal++; detail.push({ baris: i + 1, email, alasan: "Email sudah ada" }); continue; }
      const sekInfo = sekId ? await env.DB.prepare("SELECT jenjang FROM sekolah WHERE id = ?").bind(sekId).first() : null;
      const isSmp = (sekInfo?.jenjang || "SMP") === "SMP";
      const role = rawRole.includes("kepsek") || rawRole.includes("kepala") ? "kepsek" : "pendidik";
      const peran = role === "kepsek"
        ? "Kepala Sekolah"
        : (isSmp ? "Guru Mapel" : (rawRole.includes("mapel") ? "Guru Mapel" : "Guru Kelas"));
      const klsClean = role === "kepsek" ? "" : String(r.kelas || "").split(/[,;]+/).map(x => x.trim().toUpperCase()).filter(Boolean).join(", ");
      const mapelClean = (role === "kepsek" || peran !== "Guru Mapel") ? "" : String(r.mapel || "").trim();
      let waliClean = role === "kepsek" ? "" : String(r.wali_kelas || "").trim().toUpperCase();
      if (!isSmp && peran === "Guru Kelas" && !waliClean && klsClean) {
        waliClean = klsClean.split(",")[0].trim();
      }
      const hash = await hashPassword(pass);
      await env.DB.prepare("INSERT INTO profil_pengguna (id, sekolah_id, email, password_hash, nama_lengkap, role, peran_guru, kelas_pengampu, mapel_pengampu, wali_kelas_rombel, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif')")
        .bind(crypto.randomUUID(), sekId, email, hash, nama, role, peran, klsClean, mapelClean, waliClean).run();
      ok++;
    }
    return { data: { sukses: true, berhasil: ok, gagal, detail_gagal: detail, pesan: `Impor selesai: ${ok} berhasil, ${gagal} dilewati.` }, error: null };
  }

  // 9. Master Materi Hibrid, Mapel Guru Mapel, Mutasi, Arsip & Reset TA
  if (name === "get_mapel_guru_mapel_sekolah") {
    const klsClean = String(p.p_kelas || "").trim().toUpperCase();
    const gList = (await env.DB.prepare("SELECT kelas_pengampu, mapel_pengampu FROM profil_pengguna WHERE role = 'pendidik' AND sekolah_id = ? AND peran_guru = 'Guru Mapel' AND status = 'Aktif' AND mapel_pengampu != ''").bind(user.sekolah_id).all()).results || [];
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
    const targetSek = await env.DB.prepare("SELECT id, nama_sekolah FROM sekolah WHERE npsn = ? LIMIT 1").bind(npsn).first();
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

  
  // 10. v3.2: AGREGASI RINGKAS DASHBOARD SUPER ADMIN (SQL GROUP BY — HEMAT QUOTA D1 UNTUK 5.000+ SISWA)
  if (name === "superadmin_dashboard_ringkas") {
    if (user.role !== "superadmin") return { data: null, error: { message: "Hanya Super Admin." } };
    const tgl = (p.p_tanggal && /^\d{4}-\d{2}-\d{2}$/.test(p.p_tanggal)) ? p.p_tanggal : nowWibDateTime().tanggal;
    const bulan = (p.p_bulan && /^\d{4}-\d{2}$/.test(p.p_bulan)) ? p.p_bulan : tgl.slice(0, 7);
    const blnAwal = bulan + "-01";
    const blnAkhir = bulan + "-31";

    const [siswaAgg, presAgg, jurAgg] = await Promise.all([
      env.DB.prepare("SELECT sekolah_id, COUNT(*) AS total FROM siswa WHERE status = 'AKTIF' GROUP BY sekolah_id").all(),
      env.DB.prepare("SELECT sekolah_id, status, COUNT(*) AS total FROM presensi WHERE tanggal = ? AND mapel = 'Tematik' GROUP BY sekolah_id, status").bind(tgl).all(),
      env.DB.prepare("SELECT sekolah_id, COUNT(*) AS total FROM jurnal_mengajar WHERE tanggal >= ? AND tanggal <= ? GROUP BY sekolah_id").bind(blnAwal, blnAkhir).all()
    ]);

    const perSekolah = {};
    const ensure = (sid) => {
      if (!perSekolah[sid]) perSekolah[sid] = { siswa: 0, H: 0, S: 0, I: 0, A: 0, pres_total: 0, jurnal: 0 };
      return perSekolah[sid];
    };
    let totSiswa = 0, totH = 0, totS = 0, totI = 0, totA = 0, totPres = 0;

    (siswaAgg.results || []).forEach(r => {
      const c = Number(r.total) || 0;
      ensure(r.sekolah_id).siswa = c;
      totSiswa += c;
    });
    (presAgg.results || []).forEach(r => {
      const c = Number(r.total) || 0;
      const obj = ensure(r.sekolah_id);
      if (["H", "S", "I", "A"].includes(r.status)) obj[r.status] += c;
      obj.pres_total += c;
      totPres += c;
      if (r.status === "H") totH += c;
      if (r.status === "S") totS += c;
      if (r.status === "I") totI += c;
      if (r.status === "A") totA += c;
    });
    (jurAgg.results || []).forEach(r => {
      ensure(r.sekolah_id).jurnal = Number(r.total) || 0;
    });

    return {
      data: {
        ok: true, tanggal: tgl, bulan,
        totals: { siswa: totSiswa, H: totH, S: totS, I: totI, A: totA, pres_total: totPres },
        per_sekolah: perSekolah
      },
      error: null
    };
  }


  // 11. v3.3: IMPOR EXCEL KALENDER PENDIDIKAN + SINKRON OTOMATIS HARI LIBUR ABSENSI
  if (name === "kalender_impor_excel") {
    if (!["superadmin", "admin", "kepsek"].includes(user.role)) {
      return { data: { sukses: false, pesan: "Hanya Super Admin, Admin Sekolah, atau Kepala Sekolah yang dapat mengimpor kalender." }, error: null };
    }
    const rawRows = Array.isArray(p.p_rows) ? p.p_rows : [];
    const sinkronLibur = p.p_sinkron_libur !== false;
    const gantiLama = !!p.p_ganti_lama;
    const isGlobal = user.role === "superadmin";
    const sekId = isGlobal ? null : user.sekolah_id;

    if (!isGlobal && !sekId) {
      return { data: { sukses: false, pesan: "Akun tidak terhubung ke sekolah." }, error: null };
    }

    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    const validRows = [];
    for (const r of rawRows) {
      const mulai = String(r?.tanggal_mulai || "").trim().slice(0, 10);
      let selesai = String(r?.tanggal_selesai || mulai).trim().slice(0, 10);
      const judul = String(r?.judul || "").trim();
      const kategori = String(r?.kategori || "Kegiatan Sekolah").trim() || "Kegiatan Sekolah";
      const keterangan = String(r?.keterangan || "").trim();
      if (!isoRe.test(mulai) || !judul) continue;
      if (!isoRe.test(selesai) || selesai < mulai) selesai = mulai;
      validRows.push({ tanggal_mulai: mulai, tanggal_selesai: selesai, kategori, judul, keterangan });
    }
    if (!validRows.length) {
      return { data: { sukses: false, pesan: "Tidak ada baris agenda kalender valid pada file Excel." }, error: null };
    }

    if (gantiLama) {
      if (isGlobal) {
        await env.DB.prepare("DELETE FROM kalender_pendidikan WHERE sekolah_id IS NULL").run();
      } else {
        await env.DB.prepare("DELETE FROM kalender_pendidikan WHERE sekolah_id = ?").bind(sekId).run();
      }
    }

    const stmts = validRows.map(r =>
      env.DB.prepare("INSERT INTO kalender_pendidikan (id, sekolah_id, tanggal_mulai, tanggal_selesai, judul, kategori, keterangan, dibuat_oleh, pembuat_role) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), sekId, r.tanggal_mulai, r.tanggal_selesai, r.judul, r.kategori, r.keterangan, user.id, user.role)
    );
    for (let bi = 0; bi < stmts.length; bi += 50) {
      await env.DB.batch(stmts.slice(bi, bi + 50));
    }

    let syncedDays = 0;
    let syncedSchools = 0;
    if (sinkronLibur) {
      const liburDatesMap = new Map();
      for (const r of validRows) {
        if (!/libur/i.test(r.kategori)) continue;
        const dStart = new Date(r.tanggal_mulai + "T00:00:00Z");
        const dEnd = new Date(r.tanggal_selesai + "T00:00:00Z");
        let guard = 0;
        for (let cur = new Date(dStart); cur <= dEnd && guard < 62; cur.setUTCDate(cur.getUTCDate() + 1), guard++) {
          const iso = cur.toISOString().slice(0, 10);
          const ket = r.judul + (r.keterangan ? " (" + r.keterangan + ")" : "");
          liburDatesMap.set(iso, ket.slice(0, 180));
        }
      }

      if (liburDatesMap.size > 0) {
        const targetSekIds = isGlobal
          ? ((await env.DB.prepare("SELECT id FROM sekolah WHERE status_aktif = 1").all()).results || []).map(x => x.id)
          : [sekId];
        syncedSchools = targetSekIds.length;
        syncedDays = liburDatesMap.size;

        const libStmts = [];
        for (const sid of targetSekIds) {
          for (const [tglIso, ket] of liburDatesMap.entries()) {
            libStmts.push(
              env.DB.prepare("INSERT INTO hari_libur_absensi (id, sekolah_id, tanggal, keterangan, semua_kelas, kelas_list, dibuat_oleh) VALUES (?, ?, ?, ?, 1, '[]', ?) ON CONFLICT(sekolah_id, tanggal) DO UPDATE SET keterangan = excluded.keterangan, semua_kelas = 1, kelas_list = '[]'")
                .bind(crypto.randomUUID(), sid, tglIso, ket, user.id)
            );
          }
        }
        for (let bi = 0; bi < libStmts.length; bi += 50) {
          await env.DB.batch(libStmts.slice(bi, bi + 50));
        }
      }
    }

    const msgSinkron = sinkronLibur
      ? (syncedDays > 0
        ? ` & ${syncedDays} tanggal Libur otomatis disinkronkan ke Hari Libur Absensi` + (isGlobal ? ` (${syncedSchools} sekolah aktif)` : "") + "!"
        : " (Tidak ada agenda berkategori Libur untuk disinkronkan).")
      : ".";

    return {
      data: {
        sukses: true,
        total_agenda: validRows.length,
        total_hari_libur: syncedDays,
        sekolah_tersinkron: syncedSchools,
        pesan: `Berhasil mengimpor ${validRows.length} agenda ke Kalender Pendidikan${msgSinkron}`
      },
      error: null
    };
  }

  // 12. v3.3: SINKRONISASI AGENDA LIBUR YANG SUDAH ADA DI KALENDER -> HARI LIBUR ABSENSI
  if (name === "kalender_sinkron_libur_existing") {
    if (!["superadmin", "admin", "kepsek"].includes(user.role)) {
      return { data: { sukses: false, pesan: "Akses ditolak." }, error: null };
    }
    const isGlobal = user.role === "superadmin";
    const events = isGlobal
      ? ((await env.DB.prepare("SELECT tanggal_mulai, tanggal_selesai, kategori, judul, keterangan FROM kalender_pendidikan WHERE sekolah_id IS NULL").all()).results || [])
      : ((await env.DB.prepare("SELECT tanggal_mulai, tanggal_selesai, kategori, judul, keterangan FROM kalender_pendidikan WHERE sekolah_id IS NULL OR sekolah_id = ?").bind(user.sekolah_id).all()).results || []);

    const liburDatesMap = new Map();
    for (const r of events) {
      if (!/libur/i.test(String(r.kategori || ""))) continue;
      const mulai = String(r.tanggal_mulai || "").slice(0, 10);
      const selesai = String(r.tanggal_selesai || mulai).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(mulai)) continue;
      const dStart = new Date(mulai + "T00:00:00Z");
      const dEnd = new Date((/^\d{4}-\d{2}-\d{2}$/.test(selesai) && selesai >= mulai ? selesai : mulai) + "T00:00:00Z");
      let guard = 0;
      for (let cur = new Date(dStart); cur <= dEnd && guard < 62; cur.setUTCDate(cur.getUTCDate() + 1), guard++) {
        const iso = cur.toISOString().slice(0, 10);
        const ket = String(r.judul || "Libur") + (r.keterangan ? " (" + r.keterangan + ")" : "");
        liburDatesMap.set(iso, ket.slice(0, 180));
      }
    }

    if (liburDatesMap.size === 0) {
      return { data: { sukses: true, total_hari_libur: 0, pesan: "Belum ada agenda berkategori Libur di Kalender Pendidikan." }, error: null };
    }

    const targetSekIds = isGlobal
      ? ((await env.DB.prepare("SELECT id FROM sekolah WHERE status_aktif = 1").all()).results || []).map(x => x.id)
      : [user.sekolah_id];

    const libStmts = [];
    for (const sid of targetSekIds) {
      for (const [tglIso, ket] of liburDatesMap.entries()) {
        libStmts.push(
          env.DB.prepare("INSERT INTO hari_libur_absensi (id, sekolah_id, tanggal, keterangan, semua_kelas, kelas_list, dibuat_oleh) VALUES (?, ?, ?, ?, 1, '[]', ?) ON CONFLICT(sekolah_id, tanggal) DO UPDATE SET keterangan = excluded.keterangan, semua_kelas = 1, kelas_list = '[]'")
            .bind(crypto.randomUUID(), sid, tglIso, ket, user.id)
        );
      }
    }
    for (let bi = 0; bi < libStmts.length; bi += 50) {
      await env.DB.batch(libStmts.slice(bi, bi + 50));
    }
    return {
      data: {
        sukses: true,
        total_hari_libur: liburDatesMap.size,
        sekolah_tersinkron: targetSekIds.length,
        pesan: `Berhasil menyinkronkan ${liburDatesMap.size} tanggal Libur ke Hari Libur Absensi` + (isGlobal ? ` untuk ${targetSekIds.length} sekolah aktif!` : "!")
      },
      error: null
    };
  }


  // 13. v3.5: KELOLA BERITA (HUMAS PUBLIK LANGSUNG TAYANG, ADMIN SEKOLAH INTERNAL, SUPERADMIN GLOBAL)
  if (name === "get_berita_kelola") {
    if (!["superadmin", "admin", "humas"].includes(user.role)) return { data: [], error: { message: "Akses ditolak." } };
    let rows = [];
    if (user.role === "superadmin") {
      rows = (await env.DB.prepare("SELECT b.*, sk.nama_sekolah FROM berita b LEFT JOIN sekolah sk ON sk.id = b.sekolah_id ORDER BY b.created_at DESC LIMIT 100").all()).results || [];
    } else if (user.role === "admin") {
      rows = (await env.DB.prepare("SELECT b.*, sk.nama_sekolah FROM berita b LEFT JOIN sekolah sk ON sk.id = b.sekolah_id WHERE b.sekolah_id = ? AND b.visibilitas = 'internal' ORDER BY b.created_at DESC LIMIT 80").bind(user.sekolah_id).all()).results || [];
    } else {
      rows = (await env.DB.prepare("SELECT b.*, sk.nama_sekolah FROM berita b LEFT JOIN sekolah sk ON sk.id = b.sekolah_id WHERE b.visibilitas = 'publik' AND b.sekolah_id IS NULL ORDER BY b.created_at DESC LIMIT 80").all()).results || [];
    }
    return { data: rows.map(r => normRowOut(r, "berita")), error: null };
  }

  if (name === "get_berita_warga_sekolah") {
    const sekId = user.sekolah_id || "";
    const rows = (await env.DB.prepare(`
      SELECT b.id, b.sekolah_id, b.judul, b.ringkasan, b.isi, b.kategori, b.foto_url,
             b.nama_siswa_prestasi, b.nama_lomba, b.tingkat_prestasi, b.visibilitas, b.is_hot,
             b.penulis_nama, b.created_at, sk.nama_sekolah
      FROM berita b
      LEFT JOIN sekolah sk ON sk.id = b.sekolah_id
      WHERE b.status = 'tayang'
        AND (b.sekolah_id = ? OR (b.sekolah_id IS NULL AND b.visibilitas = 'publik'))
      ORDER BY b.is_hot DESC, b.created_at DESC
      LIMIT 20
    `).bind(sekId).all()).results || [];
    return { data: rows.map(r => normRowOut(r, "berita")), error: null };
  }

  if (name === "simpan_berita") {
    if (!["superadmin", "admin", "humas"].includes(user.role)) return { data: { sukses: false, pesan: "Anda tidak memiliki izin membuat berita." }, error: null };
    const judul = String(p.p_judul || "").trim();
    const isi = String(p.p_isi || "").trim();
    if (!judul || !isi) return { data: { sukses: false, pesan: "Judul dan isi berita wajib diisi." }, error: null };

    const kategori = String(p.p_kategori || "Kegiatan Sekolah").trim();
    const ringkasan = String(p.p_ringkasan || "").trim() || isi.replace(/\s+/g, " ").slice(0, 175);
    let fotoArr = [];
    if (Array.isArray(p.p_foto_urls)) {
      fotoArr = p.p_foto_urls.map(normalizeDriveImageUrl).filter(Boolean).slice(0, 3);
    }
    const rawSingleFoto = normalizeDriveImageUrl(p.p_foto_url || "");
    if (!fotoArr.length && rawSingleFoto) fotoArr = [rawSingleFoto];
    const fotoUrl = fotoArr[0] || "";
    const fotoUrlsJson = JSON.stringify(fotoArr);
    const rawTayang = String(p.p_tayang_sampai || "").trim();
    const tayangSampai = /^\d{4}-\d{2}-\d{2}$/.test(rawTayang) ? rawTayang : "";
    const namaSiswa = String(p.p_nama_siswa_prestasi || "").trim();
    const namaLomba = String(p.p_nama_lomba || "").trim();
    const tingkat = String(p.p_tingkat_prestasi || "").trim();
    const statusVal = p.p_status === "arsip" ? "arsip" : "tayang";
    const fontSize = Math.min(24, Math.max(13, Math.round(Number(p.p_font_size) || 16)));

    let visibilitas = "publik";
    let isHot = p.p_is_hot ? 1 : 0;
    let sekolahId = null;

    if (user.role === "admin") {
      visibilitas = "internal"; isHot = 0; sekolahId = user.sekolah_id;
    } else if (user.role === "humas") {
      visibilitas = "publik"; sekolahId = null;
    } else if (user.role === "superadmin") {
      visibilitas = p.p_visibilitas === "internal" ? "internal" : "publik";
      sekolahId = visibilitas === "internal" ? (p.p_sekolah_id || null) : null;
    }

    const nowIso = nowWibDateTime().iso;
    if (p.p_id) {
      const existing = await env.DB.prepare("SELECT * FROM berita WHERE id = ?").bind(p.p_id).first();
      if (!existing) return { data: { sukses: false, pesan: "Berita tidak ditemukan." }, error: null };
      if (user.role === "admin" && (existing.sekolah_id !== user.sekolah_id || existing.visibilitas !== "internal")) {
        return { data: { sukses: false, pesan: "Admin Sekolah hanya dapat mengedit berita internal sekolah sendiri." }, error: null };
      }
      if (user.role === "humas" && existing.visibilitas !== "publik") {
        return { data: { sukses: false, pesan: "Pembuat Berita hanya dapat mengedit berita global." }, error: null };
      }
      try {
        await env.DB.prepare(`
          UPDATE berita SET judul = ?, ringkasan = ?, isi = ?, kategori = ?, foto_url = ?, foto_urls = ?,
            nama_siswa_prestasi = ?, nama_lomba = ?, tingkat_prestasi = ?,
            visibilitas = ?, is_hot = ?, status = ?, font_size = ?, tayang_sampai = ?, updated_at = ?
          WHERE id = ?
        `).bind(judul, ringkasan, isi, kategori, fotoUrl, fotoUrlsJson, namaSiswa, namaLomba, tingkat, visibilitas, isHot, statusVal, fontSize, tayangSampai, nowIso, p.p_id).run();
      } catch (colErr) {
        if (/no such column:\s*(font_size|foto_urls|tayang_sampai)/i.test(String(colErr?.message || colErr))) {
          await env.DB.prepare(`
            UPDATE berita SET judul = ?, ringkasan = ?, isi = ?, kategori = ?, foto_url = ?,
              nama_siswa_prestasi = ?, nama_lomba = ?, tingkat_prestasi = ?,
              visibilitas = ?, is_hot = ?, status = ?, updated_at = ?
            WHERE id = ?
          `).bind(judul, ringkasan, isi, kategori, fotoUrl, namaSiswa, namaLomba, tingkat, visibilitas, isHot, statusVal, nowIso, p.p_id).run();
        } else throw colErr;
      }
      return { data: { sukses: true, id: p.p_id, pesan: "Berita berhasil diperbarui!" }, error: null };
    }

    const newId = crypto.randomUUID();
    try {
      await env.DB.prepare(`
        INSERT INTO berita (id, sekolah_id, penulis_id, penulis_nama, penulis_role, judul, ringkasan, isi, kategori, foto_url, foto_urls, nama_siswa_prestasi, nama_lomba, tingkat_prestasi, visibilitas, is_hot, status, font_size, tayang_sampai, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        newId, sekolahId, user.id, user.nama_lengkap || "Redaksi", user.role,
        judul, ringkasan, isi, kategori, fotoUrl, fotoUrlsJson, namaSiswa, namaLomba, tingkat,
        visibilitas, isHot, statusVal, fontSize, tayangSampai, nowIso, nowIso
      ).run();
    } catch (colErr) {
      if (/no such column:\s*(font_size|foto_urls|tayang_sampai)/i.test(String(colErr?.message || colErr))) {
        await env.DB.prepare(`
          INSERT INTO berita (id, sekolah_id, penulis_id, penulis_nama, penulis_role, judul, ringkasan, isi, kategori, foto_url, nama_siswa_prestasi, nama_lomba, tingkat_prestasi, visibilitas, is_hot, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          newId, sekolahId, user.id, user.nama_lengkap || "Redaksi", user.role,
          judul, ringkasan, isi, kategori, fotoUrl, namaSiswa, namaLomba, tingkat,
          visibilitas, isHot, statusVal, nowIso, nowIso
        ).run();
      } else throw colErr;
    }

    const ketTayang = visibilitas === "internal"
      ? "Berita Internal Sekolah berhasil ditayangkan (khusus Guru, Kepsek & Orang Tua sekolah Anda)!"
      : "Berita Global berhasil langsung ditayangkan ke Beranda & Portal Berita!";
    return { data: { sukses: true, id: newId, pesan: ketTayang }, error: null };
  }

  if (name === "hapus_berita") {
    if (!["superadmin", "admin", "humas"].includes(user.role)) return { data: { sukses: false, pesan: "Akses ditolak." }, error: null };
    const existing = await env.DB.prepare("SELECT * FROM berita WHERE id = ?").bind(p.p_id).first();
    if (!existing) return { data: { sukses: false, pesan: "Berita tidak ditemukan." }, error: null };
    if (user.role === "admin" && existing.sekolah_id !== user.sekolah_id) return { data: { sukses: false, pesan: "Hanya dapat menghapus berita sekolah sendiri." }, error: null };
    if (user.role === "humas" && user.sekolah_id && existing.sekolah_id !== user.sekolah_id) return { data: { sukses: false, pesan: "Hanya dapat menghapus berita sekolah sendiri." }, error: null };
    await env.DB.prepare("DELETE FROM berita WHERE id = ?").bind(p.p_id).run();
    return { data: { sukses: true, pesan: "Berita berhasil dihapus." }, error: null };
  }

  if (name === "toggle_hot_berita") {
    if (!["superadmin", "humas"].includes(user.role)) {
      return { data: { sukses: false, pesan: "Hanya Super Admin atau Pembuat Berita (Humas) yang dapat mengatur sorotan Beranda." }, error: null };
    }
    const existing = await env.DB.prepare("SELECT * FROM berita WHERE id = ?").bind(String(p.p_id || "")).first();
    if (!existing) return { data: { sukses: false, pesan: "Berita tidak ditemukan." }, error: null };
    if (existing.visibilitas !== "publik") {
      return { data: { sukses: false, pesan: "Berita internal sekolah tidak dapat dipasang di Beranda publik." }, error: null };
    }
    const nextHot = p.p_is_hot ? 1 : 0;
    await env.DB.prepare("UPDATE berita SET is_hot = ?, updated_at = ? WHERE id = ?")
      .bind(nextHot, nowWibDateTime().iso, existing.id).run();
    return {
      data: {
        sukses: true,
        is_hot: !!nextHot,
        pesan: nextHot ? "Berita dipasang kembali ke sorotan Beranda (Hot)." : "Berita dilepas dari sorotan Beranda (tetap tersedia di daftar berita)."
      },
      error: null
    };
  }


  // 14. v3.5: DASHBOARD PENGAWAS KECAMATAN (MONITORING GLOBAL READ-ONLY PER KECAMATAN)
  if (name === "pengawas_dashboard_kecamatan") {
    if (!["pengawas", "superadmin"].includes(user.role)) return { data: { ok: false, error: "Hanya akun Pengawas Kecamatan atau Super Admin." }, error: null };
    const tgl = (p.p_tanggal && /^\d{4}-\d{2}-\d{2}$/.test(p.p_tanggal)) ? p.p_tanggal : nowWibDateTime().tanggal;
    const bulan = (p.p_bulan && /^\d{4}-\d{2}$/.test(p.p_bulan)) ? p.p_bulan : tgl.slice(0, 7);
    const blnAwal = bulan + "-01";
    const blnAkhir = bulan + "-31";

    const kecUser = String(p.p_kecamatan || user.wilayah_kecamatan || "").trim();
    const kecKey = normKecName(kecUser);
    const allSek = (await env.DB.prepare("SELECT id, npsn, nama_sekolah, jenjang, kecamatan, kabupaten, nama_kepala_sekolah, tahun_ajaran, semester, status_aktif FROM sekolah WHERE status_aktif = 1 ORDER BY nama_sekolah ASC").all()).results || [];

    const binaan = (!kecKey || kecKey === "semua" || kecKey === "all")
      ? allSek
      : allSek.filter(sk => {
          const skK = normKecName(sk.kecamatan);
          return skK === kecKey || (skK && kecKey && (skK.includes(kecKey) || kecKey.includes(skK)));
        });

    const sekIds = binaan.map(x => x.id);
    let perSek = {};
    let totSiswa = 0, totH = 0, totS = 0, totI = 0, totA = 0, totJur = 0;
    let liburIds = new Set();
    let pendidikList = [];

    if (sekIds.length > 0) {
      const ph = sekIds.map(() => "?").join(",");
      const [sAgg, pAgg, jAgg, libRows, ptkRows] = await Promise.all([
        env.DB.prepare(`SELECT sekolah_id, COUNT(*) AS total FROM siswa WHERE status = 'AKTIF' AND sekolah_id IN (${ph}) GROUP BY sekolah_id`).bind(...sekIds).all(),
        env.DB.prepare(`SELECT sekolah_id, status, COUNT(*) AS total FROM presensi WHERE tanggal = ? AND mapel = 'Tematik' AND sekolah_id IN (${ph}) GROUP BY sekolah_id, status`).bind(tgl, ...sekIds).all(),
        env.DB.prepare(`SELECT sekolah_id, COUNT(*) AS total FROM jurnal_mengajar WHERE tanggal >= ? AND tanggal <= ? AND sekolah_id IN (${ph}) GROUP BY sekolah_id`).bind(blnAwal, blnAkhir, ...sekIds).all(),
        env.DB.prepare(`SELECT sekolah_id, semua_kelas FROM hari_libur_absensi WHERE tanggal = ? AND sekolah_id IN (${ph})`).bind(tgl, ...sekIds).all(),
        env.DB.prepare(`SELECT p.id, p.sekolah_id, p.nama_lengkap, p.nip, p.peran_guru, p.kelas_pengampu, p.mapel_pengampu, p.wali_kelas_rombel, sk.nama_sekolah FROM profil_pengguna p JOIN sekolah sk ON sk.id = p.sekolah_id WHERE p.role = 'pendidik' AND p.status = 'Aktif' AND p.peran_guru NOT IN ('Pembuat Berita','Pengawas Kecamatan') AND p.sekolah_id IN (${ph}) ORDER BY sk.nama_sekolah, p.nama_lengkap`).bind(...sekIds).all()
      ]);

      (libRows.results || []).forEach(l => { if (l.semua_kelas === 1) liburIds.add(l.sekolah_id); });
      const ensure = (sid) => {
        if (!perSek[sid]) perSek[sid] = { siswa: 0, H: 0, S: 0, I: 0, A: 0, jurnal: 0 };
        return perSek[sid];
      };
      (sAgg.results || []).forEach(r => { const c = Number(r.total) || 0; ensure(r.sekolah_id).siswa = c; totSiswa += c; });
      (pAgg.results || []).forEach(r => {
        const c = Number(r.total) || 0;
        const o = ensure(r.sekolah_id);
        if (["H", "S", "I", "A"].includes(r.status)) o[r.status] += c;
        if (r.status === "H") totH += c;
        if (r.status === "S") totS += c;
        if (r.status === "I") totI += c;
        if (r.status === "A") totA += c;
      });
      (jAgg.results || []).forEach(r => { const c = Number(r.total) || 0; ensure(r.sekolah_id).jurnal = c; totJur += c; });
      pendidikList = ptkRows.results || [];
    }

    const kal = (await env.DB.prepare("SELECT * FROM kalender_pendidikan WHERE sekolah_id IS NULL ORDER BY tanggal_mulai ASC LIMIT 80").all()).results || [];
    const sekolahRows = binaan.map(sk => {
      const a = perSek[sk.id] || { siswa: 0, H: 0, S: 0, I: 0, A: 0, jurnal: 0 };
      const pct = a.siswa ? Math.round((a.H / a.siswa) * 100) : 0;
      return { ...sk, ...a, pct_hadir: pct, libur_hari_ini: liburIds.has(sk.id) };
    });

    return {
      data: {
        ok: true,
        wilayah_kecamatan: kecUser || "Semua Kecamatan",
        tanggal: tgl, bulan,
        ringkasan: {
          total_sekolah: binaan.length,
          total_sd: binaan.filter(x => x.jenjang === "SD").length,
          total_smp: binaan.filter(x => x.jenjang === "SMP").length,
          total_siswa: totSiswa,
          hadir: totH, sakit: totS, izin: totI, alpa: totA,
          pct_hadir: totSiswa ? Math.round((totH / totSiswa) * 100) : 0,
          total_jurnal_bulan: totJur
        },
        sekolah_list: sekolahRows,
        pendidik_list: pendidikList,
        kalender_global: kal
      },
      error: null
    };
  }


  // 15. v3.10: KELOLA E-BOOK PERPUSTAKAAN DIGITAL (KHUSUS SUPER ADMIN ONLY)
  if (name === "simpan_ebook") {
    if (user.role !== "superadmin") {
      return { data: { sukses: false, pesan: "Hanya Super Admin yang berwenang mengatur link PDF E-Book Perpustakaan." }, error: null };
    }
    const judul = String(p.p_judul || "").trim();
    const pdfUrl = String(p.p_pdf_url || "").trim();
    if (!judul || !pdfUrl) return { data: { sukses: false, pesan: "Judul E-Book dan Link PDF wajib diisi." }, error: null };

    const penulis = String(p.p_penulis || "").trim();
    const deskripsi = String(p.p_deskripsi || "").trim();
    const kategori = String(p.p_kategori || "Buku Pelajaran").trim();
    const jenjang = ["SD", "SMP", "SEMUA"].includes(String(p.p_jenjang || "").toUpperCase()) ? String(p.p_jenjang).toUpperCase() : "SEMUA";
    const kelasTargetRaw = String(p.p_kelas_target || "SEMUA").trim().toUpperCase();
    const kelasTarget = kelasTargetRaw || "SEMUA";
    const audiens = ["semua", "guru", "ortu"].includes(String(p.p_audiens || "").toLowerCase()) ? String(p.p_audiens).toLowerCase() : "semua";
    const coverUrl = String(p.p_cover_url || "").trim();
    const aktif = p.p_aktif === false || p.p_aktif === 0 ? 0 : 1;
    const nowIso = nowWibDateTime().iso;

    if (p.p_id) {
      await env.DB.prepare(`
        UPDATE perpustakaan_ebook
        SET judul = ?, penulis = ?, deskripsi = ?, kategori = ?, jenjang = ?, kelas_target = ?, audiens = ?, pdf_url = ?, cover_url = ?, aktif = ?, updated_at = ?
        WHERE id = ?
      `).bind(judul, penulis, deskripsi, kategori, jenjang, kelasTarget, audiens, pdfUrl, coverUrl, aktif, nowIso, p.p_id).run();
      return { data: { sukses: true, id: p.p_id, pesan: "Data E-Book berhasil diperbarui!" }, error: null };
    }

    const newId = crypto.randomUUID();
    await env.DB.prepare(`
      INSERT INTO perpustakaan_ebook (id, judul, penulis, deskripsi, kategori, jenjang, kelas_target, audiens, pdf_url, cover_url, aktif, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(newId, judul, penulis, deskripsi, kategori, jenjang, kelasTarget, audiens, pdfUrl, coverUrl, aktif, nowIso, nowIso).run();
    return { data: { sukses: true, id: newId, pesan: "E-Book PDF berhasil ditambahkan ke Perpustakaan Digital!" }, error: null };
  }

  if (name === "hapus_ebook") {
    if (user.role !== "superadmin") {
      return { data: { sukses: false, pesan: "Hanya Super Admin yang dapat menghapus E-Book." }, error: null };
    }
    await env.DB.prepare("DELETE FROM perpustakaan_ebook WHERE id = ?").bind(String(p.p_id || "")).run();
    return { data: { sukses: true, pesan: "E-Book berhasil dihapus." }, error: null };
  }


  // 16. v3.13: SIMPAN STATUS RILIS / TARIK NILAI PER ULANGAN (PORTAL GURU)
  if (name === "simpan_rilis_nilai") {
    if (!["pendidik", "admin", "superadmin"].includes(user.role)) {
      return { data: { sukses: false, pesan: "Akses ditolak." }, error: null };
    }
    const sekId = user.sekolah_id || p.p_sekolah_id;
    const kelas = String(p.p_kelas || "").trim().toUpperCase();
    const mapel = String(p.p_mapel || "").trim();
    if (!sekId || !kelas || !mapel) return { data: { sukses: false, pesan: "Parameter kelas & mapel tidak lengkap." }, error: null };

    const rilisObj = (p.p_rilis && typeof p.p_rilis === "object") ? p.p_rilis : {};
    const rilisJson = JSON.stringify(rilisObj);
    const kkm = Number(p.p_kkm) || 75;
    const bUh = Number(p.p_bobot_uh) || 50;
    const bUts = Number(p.p_bobot_uts) || 25;
    const bUas = Number(p.p_bobot_uas) || 25;

    try {
      await env.DB.prepare(`
        INSERT INTO konfigurasi_nilai (id, sekolah_id, kelas, mapel, kkm, bobot_uh, bobot_uts, bobot_uas, rilis_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(sekolah_id, kelas, mapel) DO UPDATE SET
          kkm = excluded.kkm, bobot_uh = excluded.bobot_uh, bobot_uts = excluded.bobot_uts, bobot_uas = excluded.bobot_uas,
          rilis_json = excluded.rilis_json
      `).bind(crypto.randomUUID(), sekId, kelas, mapel, kkm, bUh, bUts, bUas, rilisJson).run();
      return { data: { sukses: true, rilis: rilisObj, pesan: "Status rilis nilai berhasil disimpan!" }, error: null };
    } catch (colErr) {
      if (/no such column:\s*rilis_json/i.test(String(colErr?.message || colErr))) {
        return { data: { sukses: false, pesan: "Kolom rilis_json belum ada di D1. Jalankan dulu file patch 03_patch_update_v3_12_ke_v3_13_d1.sql di Cloudflare D1 Console." }, error: null };
      }
      throw colErr;
    }
  }

  return { data: null, error: { message: "RPC tidak ditemukan: " + name } };
}
