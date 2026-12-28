// ============================================================================
// SAPA SISWA v4 — Core Engine
// ============================================================================
(function () {
  if (!window.APP_CONFIG || !window.supabase) {
    console.error("APP_CONFIG atau library Supabase belum dimuat.");
    return;
  }

  window.sb = window.supabase.createClient(
    window.APP_CONFIG.SUPABASE_URL,
    window.APP_CONFIG.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: window.localStorage
      }
    }
  );

  window.createTempAuthClient = function () {
    return window.supabase.createClient(
      window.APP_CONFIG.SUPABASE_URL,
      window.APP_CONFIG.SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
  };

  // Mobile Drawer Toggle
  window.toggleMobileSidebar = function (forceClose) {
    const sb = document.querySelector(".sidebar");
    const ov = document.querySelector(".sidebar-overlay");
    if (!sb || !ov) return;
    if (forceClose === true) {
      sb.classList.remove("open");
      ov.classList.remove("open");
    } else {
      sb.classList.toggle("open");
      ov.classList.toggle("open");
    }
  };

  window.formatTanggalID = function (dateStr) {
    if (!dateStr) return "-";
    const bulan = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.getDate() + " " + bulan[d.getMonth()] + " " + d.getFullYear();
  };

  
  // Hitung tanggal akhir bulan yang valid (28/29/30/31) untuk query PostgreSQL DATE
  window.getEndOfMonthISO = function (ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
    const parts = ym.split("-");
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const lastDay = new Date(y, m, 0).getDate();
    return `${ym}-${String(lastDay).padStart(2, "0")}`;
  };

  window.todayISO = function () {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 10);
  };

  window.getFaseByKelas = function (kelasVal) {
    const m = String(kelasVal || "7").match(/\d+/);
    const n = m ? parseInt(m[0], 10) : 7;
    if (n >= 7 && n <= 9) return "D";
    if (n >= 10) return "E";
    if (n <= 2) return "A";
    if (n <= 4) return "B";
    return "C";
  };

  window.getDefaultRouteByRole = function (role) {
    if (role === "superadmin") return "superadmin.html";
    if (role === "admin") return "admin.html";
    if (role === "kepsek") return "kepsek.html";
    if (role === "humas") return "humas.html";
    if (role === "pengawas") return "pengawas.html";
    return "guru.html";
  };

  window.exportToXlsx = function (filename, sheetsObj) {
    if (!window.XLSX) return alert("Library Excel belum termuat.");
    const wb = window.XLSX.utils.book_new();
    Object.keys(sheetsObj).forEach(sheetName => {
      const ws = window.XLSX.utils.json_to_sheet(sheetsObj[sheetName]);
      window.XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    });
    window.XLSX.writeFile(wb, filename);
  };

  window.readXlsxFile = async function (file) {
    if (!window.XLSX) throw new Error("Library Excel belum termuat.");
    const buf = await file.arrayBuffer();
    const wb = window.XLSX.read(buf, { type: "array" });
    return window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
  };

  // Helper label & badge pembuat pengumuman
  function _labelPembuatPengumuman(role) {
    if (role === "superadmin") return { text: "Info Pusat", cls: "badge-yellow" };
    if (role === "kepsek") return { text: "Info Kepala Sekolah", cls: "badge-green" };
    return { text: "Info Sekolah", cls: "badge-blue" };
  }

  window._LONCENG_STATE = { list: [], roleKey: "default" };

  window.renderPengumumanTerpisah = function (bannerContainerId, allList, roleKey) {
    const list = Array.isArray(allList) ? allList : [];
    const banners = list.filter(p => (p.mode_tampil || "banner") === "banner");
    const bells = list.filter(p => p.mode_tampil === "lonceng");

    const el = document.getElementById(bannerContainerId);
    if (el) {
      if (!banners.length) {
        el.innerHTML = "";
      } else {
        el.innerHTML = `<div class="announce-wrap">` + banners.map(p => {
          const lb = _labelPembuatPengumuman(p.pembuat_role);
          return `
            <div class="announce-card ${p.pembuat_role === 'superadmin' ? 'pusat' : ''}">
              <div class="flex-between" style="margin-bottom:4px;">
                <strong style="color:#09090b;font-size:14px;">${p.judul}</strong>
                <span class="badge ${lb.cls}">${lb.text} • ${window.formatTanggalID(p.created_at)}</span>
              </div>
              <div style="font-size:13.5px;color:#334155;white-space:pre-wrap;">${p.isi}</div>
            </div>`;
        }).join("") + `</div>`;
      }
    }

    // Update Lonceng Notifikasi & Titik Merah
    window._LONCENG_STATE = { list: bells, roleKey: roleKey || "default" };
    const dot = document.getElementById("notifBellDot");
    const cntEl = document.getElementById("notifBellCount");
    const readKey = "sapa_notif_read_" + (roleKey || "default");
    const readIds = JSON.parse(localStorage.getItem(readKey) || "[]");
    const unreadCount = bells.filter(b => !readIds.includes(String(b.id || b.created_at))).length;
    if (dot) dot.classList.toggle("hidden", unreadCount === 0);
    if (cntEl) {
      cntEl.textContent = unreadCount > 9 ? "9+" : String(unreadCount);
      cntEl.classList.toggle("hidden", unreadCount === 0);
    }
  };

  window.bukaModalNotifikasiLonceng = function () {
    const st = window._LONCENG_STATE || { list: [], roleKey: "default" };
    let modal = document.getElementById("modalNotifLoncengGlobal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modalNotifLoncengGlobal";
      modal.className = "modal-backdrop hidden";
      modal.innerHTML = `
        <div class="modal-box" style="max-width:560px;">
          <div class="flex-between" style="margin-bottom:12px;">
            <h3 style="color:#09090b;">Notifikasi &amp; Pengumuman</h3>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('modalNotifLoncengGlobal').classList.add('hidden')">Tutup</button>
          </div>
          <div id="listNotifLoncengGlobal"></div>
        </div>`;
      document.body.appendChild(modal);
    }
    const body = document.getElementById("listNotifLoncengGlobal");
    if (!st.list.length) {
      body.innerHTML = `<div class="alert-box" style="margin:0;">Belum ada notifikasi pengumuman di lonceng saat ini.</div>`;
    } else {
      body.innerHTML = st.list.map(p => {
        const lb = _labelPembuatPengumuman(p.pembuat_role);
        return `
          <div class="announce-card ${p.pembuat_role === 'superadmin' ? 'pusat' : ''}" style="margin-bottom:10px;">
            <div class="flex-between" style="margin-bottom:4px;">
              <strong style="color:#09090b;font-size:14px;">${p.judul}</strong>
              <span class="badge ${lb.cls}">${lb.text} • ${window.formatTanggalID(p.created_at)}</span>
            </div>
            <div style="font-size:13.5px;color:#334155;white-space:pre-wrap;">${p.isi}</div>
          </div>`;
      }).join("");
      // Tandai semua sudah dibaca -> hilangkan titik merah
      const readKey = "sapa_notif_read_" + st.roleKey;
      const allIds = st.list.map(b => String(b.id || b.created_at));
      localStorage.setItem(readKey, JSON.stringify(allIds));
      const dot = document.getElementById("notifBellDot");
      const cntEl = document.getElementById("notifBellCount");
      if (dot) dot.classList.add("hidden");
      if (cntEl) cntEl.classList.add("hidden");
    }
    modal.classList.remove("hidden");
  };

  // Render Banner + Lonceng Pengumuman untuk Role Aktif
  window.muatPengumumanBanner = async function (containerId, roleTarget, sekolahId) {
    const { data } = await window.sb
      .from("pengumuman")
      .select("*")
      .eq("aktif", true)
      .contains("target_roles", [roleTarget])
      .order("created_at", { ascending: false })
      .limit(20);

    const list = (data || []).filter(p => p.sekolah_id === null || p.sekolah_id === sekolahId);
    window.renderPengumumanTerpisah(containerId, list, roleTarget + "_" + (sekolahId || "all"));
  };

  // Bangun HTML Dokumen Resmi (dipakai untuk Cetak F4 maupun Simpan PDF ke Google Drive)
  window.buildKopSuratHTML = function (sekolah) {
    const s = sekolah || {};
    const esc = (v) => String(v ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    const kab = String(s.kabupaten || "").trim();
    const kec = String(s.kecamatan || "").trim();
    const namaSek = String(s.nama_sekolah || "SATUAN PENDIDIKAN").trim();
    const alamat = String(s.alamat_sekolah || "").trim();

    const b1 = String(s.kop_baris1 || "").trim() || (kab ? ("PEMERINTAH " + kab.toUpperCase()) : "PEMERINTAH KABUPATEN");
    const b2 = String(s.kop_baris2 || "").trim() || "DINAS PENDIDIKAN";
    const b3 = String(s.kop_baris3 || "").trim() || namaSek.toUpperCase();
    const b4 = String(s.kop_baris4 || "").trim() || (kec ? (kec.toUpperCase().startsWith("KECAMATAN") ? kec.toUpperCase() : ("KECAMATAN " + kec.toUpperCase())) : "");
    const b5 = String(s.kop_baris5 || "").trim() || alamat || [kec, kab].filter(Boolean).join(" - ");

    const logoKiriUrl = String(s.logo_url || "").trim();
    const logoKananUrl = String(s.logo_kop_kanan_url || "").trim();

    const cellStyle = "border:none !important;background:transparent !important;vertical-align:middle;text-align:center;";
    const kiriCell = logoKiriUrl
      ? `<td class="kop-logo-cell" style="${cellStyle}width:76px;padding:0 14px 0 0;"><img src="${esc(logoKiriUrl)}" alt="Logo Kiri" class="kop-logo-img" style="width:66px;height:66px;object-fit:contain;display:block;margin:0 auto;" /></td>`
      : (logoKananUrl ? `<td class="kop-logo-cell" style="${cellStyle}width:76px;padding:0 14px 0 0;"></td>` : "");
    const kananCell = logoKananUrl
      ? `<td class="kop-logo-cell" style="${cellStyle}width:76px;padding:0 0 0 14px;"><img src="${esc(logoKananUrl)}" alt="Logo Kanan" class="kop-logo-img" style="width:66px;height:66px;object-fit:contain;display:block;margin:0 auto;" /></td>`
      : (logoKiriUrl ? `<td class="kop-logo-cell" style="${cellStyle}width:76px;padding:0 0 0 14px;"></td>` : "");

    return `
      <div class="kop-surat" style="width:100%;border-bottom:3px double #000;padding-bottom:8px;margin-bottom:14px;text-align:center;">
        <table class="kop-table" style="width:auto !important;max-width:100%;margin:0 auto !important;border-collapse:collapse;border:none !important;">
          <tr>
            ${kiriCell}
            <td class="kop-text-cell" style="${cellStyle}padding:0 8px;">
              ${b1 ? `<div class="kop-b1" style="font-size:12pt;font-weight:bold;line-height:1.22;letter-spacing:.3px;">${esc(b1)}</div>` : ""}
              ${b2 ? `<div class="kop-b2" style="font-size:12.5pt;font-weight:bold;line-height:1.22;letter-spacing:.3px;">${esc(b2)}</div>` : ""}
              ${b3 ? `<div class="kop-b3" style="font-size:15pt;font-weight:bold;line-height:1.25;margin:1px 0;">${esc(b3)}</div>` : ""}
              ${b4 ? `<div class="kop-b4" style="font-size:11.5pt;font-weight:bold;line-height:1.22;">${esc(b4)}</div>` : ""}
              ${b5 ? `<div class="kop-b5" style="font-size:9.5pt;font-weight:normal;line-height:1.3;margin-top:2px;">${esc(b5)}</div>` : ""}
            </td>
            ${kananCell}
          </tr>
        </table>
      </div>`;
  };

  window.buildDokumenResmiHTML = function ({ sekolah, profil, judul, subJudul, kontenHTML, jabatanKanan }) {
    const namaKs = (sekolah && sekolah.nama_kepala_sekolah) || "............................";
    const nipKs = (sekolah && sekolah.nip_kepala_sekolah) || "............................";
    const namaGuru = (profil && profil.nama_lengkap) || "............................";
    const nipGuru = (profil && profil.nip) || "............................";
    const tglCetak = window.formatTanggalID(window.todayISO());

    return `
      ${window.buildKopSuratHTML(sekolah)}
      <div class="print-title">${judul}${subJudul ? `<div style="font-size:10.5pt;font-weight:normal;margin-top:3px;">${subJudul}</div>` : ""}</div>
      <div>${kontenHTML}</div>
      <div class="ttd-grid">
        <div class="ttd-col">
          <div>Mengetahui,</div>
          <div>Kepala Sekolah</div>
          <div class="ttd-space"></div>
          <div style="font-weight:bold;text-decoration:underline;">${namaKs}</div>
          <div>NIP. ${nipKs}</div>
        </div>
        <div class="ttd-col">
          <div>${kab ? kab.replace(/Kabupaten\s+/i, "") : "Cirebon"}, ${tglCetak}</div>
          <div>${jabatanKanan || "Guru / Pendidik"}</div>
          <div class="ttd-space"></div>
          <div style="font-weight:bold;text-decoration:underline;">${namaGuru}</div>
          <div>NIP. ${nipGuru}</div>
        </div>
      </div>`;
  };

  window.cetakDokumenResmi = function (opts) {
    const printEl = document.getElementById("print-area");
    if (!printEl) return alert("Area cetak tidak ditemukan.");
    printEl.innerHTML = window.buildDokumenResmiHTML(opts);
    setTimeout(() => window.print(), 250);
  };

  // Simpan Fisik PDF Administrasi Guru ke Google Drive Super Admin + Catat di Supabase
  window.simpanAdministrasiKeDrive = async function ({ sekolah, profil, kelompok, judul, kelas, mapel, materi, htmlDoc }) {
    const { data: sys } = await window.sb.from("pengaturan_sistem").select("drive_bridge_url, drive_root_folder_id").eq("id", 1).single();
    let driveFileId = "";
    let driveWebUrl = "";

    if (sys && sys.drive_bridge_url && sys.drive_root_folder_id) {
      const res = await fetch(sys.drive_bridge_url, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" }, // Hindari preflight CORS Apps Script
        body: JSON.stringify({
          action: "save",
          rootFolderId: sys.drive_root_folder_id,
          namaSekolah: sekolah?.nama_sekolah || "Sekolah",
          namaGuru: profil?.nama_lengkap || "Pendidik",
          kelompok: kelompok,
          judulFile: judul,
          htmlContent: htmlDoc
        })
      });
      const json = await res.json();
      if (!json || !json.sukses) throw new Error(json?.pesan || "Gagal menyimpan ke Google Drive.");
      driveFileId = json.fileId || "";
      driveWebUrl = json.webUrl || "";
    }

    const { error } = await window.sb.from("arsip_administrasi_guru").insert({
      sekolah_id: sekolah.id,
      guru_id: profil.id,
      kelompok, judul, kelas: kelas || "", mapel: mapel || "", materi: materi || "",
      drive_file_id: driveFileId,
      drive_web_url: driveWebUrl,
      konten_cadangan: driveWebUrl ? "" : htmlDoc
    });
    if (error) throw error;
    return { driveFileId, driveWebUrl, pakaiDrive: !!driveWebUrl };
  };

  window.hapusAdministrasiDariDrive = async function (arsipRow) {
    if (arsipRow.drive_file_id) {
      const { data: sys } = await window.sb.from("pengaturan_sistem").select("drive_bridge_url").eq("id", 1).single();
      if (sys && sys.drive_bridge_url) {
        try {
          await fetch(sys.drive_bridge_url, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action: "delete", fileId: arsipRow.drive_file_id })
          });
        } catch (e) { console.warn("Skip hapus Drive:", e); }
      }
    }
    const { error } = await window.sb.from("arsip_administrasi_guru").delete().eq("id", arsipRow.id);
    if (error) throw error;
  };


  // ============================================================================
  // v3.7: MANAJER MODEL GEMINI API TERPUSAT (DIATUR SUPER ADMIN, DEFAULT 3.5 FLASH-LITE)
  // ============================================================================
  window.GEMINI_MODEL_CATALOG = [
    { group: "Direkomendasikan (Free Tier & Hemat Kuota)", items: [
      { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (Default • Free Tier, Sangat Cepat)" },
      { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (Terbaru Gen-4 • Free Tier)" },
      { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash (Cepat & Cerdas • Free Tier)" },
      { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash (Stabil • Free Tier)" },
      { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite (Ringan • Free Tier)" }
    ]},
    { group: "Seri Gemini 4 (Generasi Terbaru)", items: [
      { id: "gemini-4-helium", label: "Gemini 4 Helium (Penalaran Lanjut)" },
      { id: "gemini-4-argon", label: "Gemini 4 Argon (Pro / Kompleks)" }
    ]},
    { group: "Seri Gemini 3.5 – 3.7", items: [
      { id: "gemini-3.7-flash", label: "Gemini 3.7 Flash" },
      { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash (Seimbang & Akurat)" },
      { id: "gemini-3.5-pro", label: "Gemini 3.5 Pro (Analisis Mendalam)" }
    ]},
    { group: "Seri Gemini 3.0 – 3.1", items: [
      { id: "gemini-3-flash", label: "Gemini 3 Flash" },
      { id: "gemini-3.1-pro", label: "Gemini 3.1 Pro" },
      { id: "gemini-3-pro", label: "Gemini 3 Pro" }
    ]},
    { group: "Seri Gemini 2.5 (Stabil / Cadangan)", items: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" }
    ]}
  ];

  let _cachedGeminiModel = null;
  let _cachedGeminiModelAt = 0;

  window.setActiveGeminiModelCache = function (modelId) {
    const clean = String(modelId || "").trim() || "gemini-3.5-flash-lite";
    _cachedGeminiModel = clean;
    _cachedGeminiModelAt = Date.now();
    if (window.APP_CONFIG) window.APP_CONFIG.GEMINI_MODEL = clean;
    try { localStorage.setItem("sapa_active_gemini_model", clean); } catch {}
    document.querySelectorAll(".js-active-gemini-model").forEach(el => { el.textContent = clean; });
    return clean;
  };

  window.getActiveGeminiModel = async function (forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && _cachedGeminiModel && (now - _cachedGeminiModelAt) < 120000) {
      return _cachedGeminiModel;
    }
    try {
      if (window.sb) {
        const { data } = await window.sb.rpc("get_pengaturan_publik");
        const m = String(data?.gemini_model || "").trim();
        if (m) return window.setActiveGeminiModelCache(m);
      }
    } catch {}
    const fromLs = (() => { try { return localStorage.getItem("sapa_active_gemini_model") || ""; } catch { return ""; } })();
    const fallback = String(fromLs || window.APP_CONFIG?.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
    return window.setActiveGeminiModelCache(fallback);
  };

  window.callGeminiClient = async function (apiKey, systemInstruction, userPrompt) {
    const key = String(apiKey || "").trim();
    if (!key) throw new Error("Gemini API Key belum ditempelkan di menu Pengaturan.");
    const model = await window.getActiveGeminiModel();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: (systemInstruction ? systemInstruction + "\n\n" : "") + userPrompt }] }],
        generationConfig: { maxOutputTokens: 4096 }
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error("Gemini API gagal: " + (data?.error?.message || ("HTTP " + res.status)));
    return (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
  };

  window.requireAuthRole = async function (allowedRoles) {
    const { data: { session } } = await window.sb.auth.getSession();
    if (!session) { window.location.replace("index.html"); return null; }
    const { data: profil, error } = await window.sb.from("profil_pengguna").select("*, sekolah(*)").eq("id", session.user.id).single();
    if (error || !profil) {
      alert("Profil akun Anda belum terdaftar di SAPA SISWA. Hubungi Admin.");
      await window.sb.auth.signOut(); window.location.replace("index.html"); return null;
    }
    if (profil.status !== "Aktif") {
      alert("Akun Anda sedang berstatus NONAKTIF.");
      await window.sb.auth.signOut(); window.location.replace("index.html"); return null;
    }
    if (allowedRoles && !allowedRoles.includes(profil.role)) {
      window.location.href = window.getDefaultRouteByRole(profil.role); return null;
    }
    return { session, profil, sekolah: profil.sekolah || null };
  };

  // Proses Upload Logo hingga 5 MB:
  // - Jika PNG: tidak dibulatkan (dipertahankan transparan & proporsional)
  // - Jika JPG/JPEG/lainnya: otomatis dipotong bulat (lingkaran) agar rapi menyesuaikan background putih
  window.processLogoFileToCircle = function (file, maxMb = 5) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error("File tidak dipilih."));
      if (file.size > maxMb * 1024 * 1024) {
        return reject(new Error(`Ukuran file melebihi batas maksimal ${maxMb} MB.`));
      }
      const isPng = file.type === "image/png" || /\.png$/i.test(file.name || "");
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxSize = 280;
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");

          if (isPng) {
            // PNG: tanpa bulatan, pertahankan rasio asli & transparansi
            let w = img.width, h = img.height;
            if (w > maxSize || h > maxSize) {
              const ratio = Math.min(maxSize / w, maxSize / h);
              w = Math.round(w * ratio);
              h = Math.round(h * ratio);
            }
            canvas.width = w;
            canvas.height = h;
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL("image/png"));
          } else {
            // JPG/JPEG: potong bulat sempurna (lingkaran)
            canvas.width = maxSize;
            canvas.height = maxSize;
            ctx.beginPath();
            ctx.arc(maxSize / 2, maxSize / 2, maxSize / 2, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();

            const minDim = Math.min(img.width, img.height);
            const sx = (img.width - minDim) / 2;
            const sy = (img.height - minDim) / 2;
            ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, maxSize, maxSize);
            resolve(canvas.toDataURL("image/png"));
          }
        };
        img.onerror = () => reject(new Error("Gagal membaca file gambar."));
        img.src = ev.target.result;
      };
      reader.onerror = () => reject(new Error("Gagal memuat file."));
      reader.readAsDataURL(file);
    });
  };

  // Download Dokumen Versi Microsoft Word (.doc) dengan format rapi
  window.downloadAsDoc = function (filename, htmlContent) {
    const cleanName = String(filename || "Dokumen_SAPA_GREGED").replace(/[\\/:*?"<>|]/g, "_") + ".doc";
    const wordHtml = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head><meta charset='utf-8'><title>${cleanName}</title>
      <style>
        @page { size: 215mm 330mm; margin: 15mm 18mm; }
        body { font-family: 'Times New Roman', 'Traditional Arabic', 'Amiri', serif; font-size: 11pt; line-height: 1.45; color: #000; }
        table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 10.5pt; }
        th, td { border: 1px solid #000; padding: 5px 7px; vertical-align: top; }
        th { background-color: #e2e8f0; font-weight: bold; text-align: left; }
        .kop-surat { text-align: center; border-bottom: 3px double #000; padding-bottom: 8px; margin-bottom: 12px; }
        .kop-table, .kop-table td { border: none !important; background: transparent !important; }
        .kop-table { width: auto !important; margin: 0 auto !important; }
        .print-title { text-align: center; font-weight: bold; font-size: 13pt; margin: 10px 0 14px; text-transform: uppercase; }
        .doc-h2 { font-size: 11.5pt; font-weight: bold; text-transform: uppercase; background-color: #f1f5f9; border-left: 4px solid #09090b; padding: 5px 8px; margin: 14px 0 8px; }
        .doc-h3 { font-size: 11pt; font-weight: bold; margin: 10px 0 5px; color: #0f172a; }
        .doc-p { margin: 0 0 6px; text-align: justify; }
        .doc-list { margin: 4px 0 8px 22px; padding: 0; }
        .doc-list li { margin-bottom: 4px; text-align: justify; }
        .doc-hr { border: 0; border-top: 1px solid #94a3b8; margin: 10px 0; }
        .ttd-grid { width: 100%; margin-top: 24px; }
      </style></head><body>${htmlContent}</body></html>`;
    const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = cleanName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Override cetakDokumenResmi agar mendukung mode Landscape (untuk Rekap Presensi Bulanan 1-31)
  const origCetak = window.cetakDokumenResmi;
  window.cetakDokumenResmi = function (opts) {
    document.body.classList.toggle("print-landscape", !!opts.landscape);
    let styleTag = document.getElementById("dynamic-print-page-style");
    if (!styleTag) {
      styleTag = document.createElement("style");
      styleTag.id = "dynamic-print-page-style";
      document.head.appendChild(styleTag);
    }
    styleTag.textContent = opts.landscape
      ? "@page { size: 330mm 215mm; margin: 8mm 10mm; }"
      : "@page { size: 215mm 330mm; margin: 12mm; }";
    origCetak(opts);
  };


  // ==================== WEB NFC & USB READER HELPER (v6) ====================
  // Menyeragamkan format UID dari Web NFC (a1:b2:c3:d4), USB Reader, maupun ESP32 PN532 -> A1B2C3D4
  window.normalizeNfcUid = function (raw) {
    return String(raw || "")
      .trim()
      .replace(/[:\-\s]/g, "")
      .toUpperCase();
  };

  // Efek suara beep ringan via Web Audio API saat scan kartu berhasil / dobel / gagal
  window.playNfcBeep = function (type = "ok") {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const beep = (freq, dur, delay = 0) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type === "err" ? "sawtooth" : "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.18, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + dur);
      };
      if (type === "ok") {
        beep(1150, 0.14, 0);
      } else if (type === "warn") {
        beep(880, 0.1, 0);
        beep(880, 0.1, 0.15);
      } else {
        beep(320, 0.25, 0);
      }
    } catch (e) {}
  };

  // Menyalakan Web NFC Reader di HP Android (Chrome/Edge HTTPS)
  window.startWebNfcReader = async function (onUidCallback, onStatusCallback) {
    if (!("NDEFReader" in window)) {
      throw new Error("Browser ini belum mendukung Web NFC. Gunakan Google Chrome di HP Android (dengan NFC aktif) atau gunakan USB NFC Reader di PC.");
    }
    const ctrl = new AbortController();
    const ndef = new NDEFReader();
    await ndef.scan({ signal: ctrl.signal });
    if (onStatusCallback) onStatusCallback("NFC HP Aktif — Tempelkan kartu ke belakang HP...");

    let lastUid = "";
    let lastTime = 0;

    ndef.addEventListener("reading", (event) => {
      const uid = window.normalizeNfcUid(event.serialNumber || "");
      if (!uid) return;
      const now = Date.now();
      // Debounce 1.8 detik agar tidak terbaca berkali-kali dalam satu tempelan
      if (uid === lastUid && (now - lastTime) < 1800) return;
      lastUid = uid;
      lastTime = now;
      if (onUidCallback) onUidCallback(uid);
    }, { signal: ctrl.signal });

    ndef.addEventListener("readingerror", () => {
      if (onStatusCallback) onStatusCallback("Kartu kurang pas, coba tempelkan ulang...");
    }, { signal: ctrl.signal });

    return ctrl;
  };


  // ==================== BACKUP EXCEL (.XLSX) SEKOLAH KE GOOGLE DRIVE BRIDGE (v6.1) ====================
  window.kirimBackupXlsxKeDrive = async function ({ sekolah, sheetsObj, tahunAjaran }) {
    if (!window.XLSX) throw new Error("Library Excel (SheetJS) belum termuat.");
    const { data: sys } = await window.sb
      .from("pengaturan_sistem")
      .select("drive_bridge_url, drive_root_folder_id")
      .eq("id", 1)
      .single();

    if (!sys || !sys.drive_bridge_url || !sys.drive_root_folder_id) {
      throw new Error("URL Google Drive Bridge atau ID Folder Induk belum diatur di menu 'Tampilan, Logo & Google Drive'.");
    }

    const wb = window.XLSX.utils.book_new();
    Object.keys(sheetsObj).forEach(sheetName => {
      const rows = sheetsObj[sheetName] && sheetsObj[sheetName].length ? sheetsObj[sheetName] : [{ info: "Belum ada data" }];
      const ws = window.XLSX.utils.json_to_sheet(rows);
      window.XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    });

    const base64Data = window.XLSX.write(wb, { bookType: "xlsx", type: "base64" });
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
    const taClean = String(tahunAjaran || "TA").replace(/[\/\s]+/g, "-");
    const safeName = String(sekolah.nama_sekolah || sekolah.npsn || "Sekolah").replace(/[\\/:*?"<>|\s]+/g, "_");
    const fileName = `BACKUP_${safeName}_${taClean}_${stamp}.xlsx`;

    const res = await fetch(sys.drive_bridge_url, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "backup_xlsx",
        rootFolderId: sys.drive_root_folder_id,
        namaSekolah: sekolah.nama_sekolah || sekolah.npsn || "Sekolah",
        fileName: fileName,
        base64Data: base64Data
      })
    });

    const json = await res.json();
    if (!json || !json.sukses) {
      throw new Error(json?.pesan || "Gagal mengirim file backup ke Google Drive.");
    }
    return json;
  };



  // ==================== FETCH ALL ROWS (> 1000 / 3000+ BARIS) & BATCH INSERT (v7.5) ====================
  // Mengatasi batas bawaan PostgREST/Supabase (1000 baris per request) dengan pengambilan bertahap (.range)
  window.fetchAllRows = async function (buildQueryFn, batchSize = 1000, maxRows = 50000) {
    const all = [];
    let from = 0;
    while (from < maxRows) {
      const { data, error } = await buildQueryFn().range(from, from + batchSize - 1);
      if (error) throw error;
      if (!data || !data.length) break;
      all.push(...data);
      if (data.length < batchSize) break;
      from += batchSize;
    }
    return all;
  };

  // Insert massal bertahap (per 300 baris) agar upload Excel > 3000 baris tidak timeout / gagal payload
  window.insertInBatches = async function (tableName, rows, chunkSize = 300, onProgress = null) {
    let inserted = 0;
    const total = rows.length;
    for (let i = 0; i < total; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const { error } = await window.sb.from(tableName).insert(chunk);
      if (error) throw error;
      inserted += chunk.length;
      if (typeof onProgress === "function") onProgress(inserted, total);
    }
    return inserted;
  };

  // ==================== PAGINATION HELPER (10 BARIS PER HALAMAN — v7.2) ====================
  window.renderPaginationBar = function (containerId, totalItems, currentPage, pageSize, callbackName) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!totalItems || totalItems <= 0) {
      el.innerHTML = "";
      return;
    }
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const page = Math.min(Math.max(1, currentPage), totalPages);
    const startIdx = (page - 1) * pageSize + 1;
    const endIdx = Math.min(totalItems, page * pageSize);

    let btns = `<button type="button" class="page-btn" ${page <= 1 ? 'disabled' : ''} onclick="${callbackName}(${page - 1})">&laquo; Prev</button>`;

    const maxVisible = 5;
    let startP = Math.max(1, page - 2);
    let endP = Math.min(totalPages, startP + maxVisible - 1);
    if (endP - startP < maxVisible - 1) startP = Math.max(1, endP - maxVisible + 1);

    if (startP > 1) {
      btns += `<button type="button" class="page-btn" onclick="${callbackName}(1)">1</button>`;
      if (startP > 2) btns += `<span style="padding:0 4px;color:#64748b;">...</span>`;
    }
    for (let p = startP; p <= endP; p++) {
      btns += `<button type="button" class="page-btn ${p === page ? 'active' : ''}" onclick="${callbackName}(${p})">${p}</button>`;
    }
    if (endP < totalPages) {
      if (endP < totalPages - 1) btns += `<span style="padding:0 4px;color:#64748b;">...</span>`;
      btns += `<button type="button" class="page-btn" onclick="${callbackName}(${totalPages})">${totalPages}</button>`;
    }

    btns += `<button type="button" class="page-btn" ${page >= totalPages ? 'disabled' : ''} onclick="${callbackName}(${page + 1})">Next &raquo;</button>`;

    el.innerHTML = `
      <div class="pagination-bar">
        <div class="page-info">Menampilkan ${startIdx}–${endIdx} dari ${totalItems} data (Halaman ${page} / ${totalPages})</div>
        <div class="page-controls">${btns}</div>
      </div>`;
  };


  // ==================== SORTING NATURAL MASTER MATERI (SESUAI URUTAN EXCEL & BAB — v7.7) ====================
  window.parseBabOrder = function (babStr) {
    const s = String(babStr || "").trim();
    if (!s) return { num: 999999, raw: "" };
    const m = s.match(/\d+/);
    if (m) return { num: parseInt(m[0], 10), raw: s.toLowerCase() };
    // Dukungan angka Romawi sederhana (I - XX)
    const romanMatch = s.match(/\b(XX|XIX|XVIII|XVII|XVI|XV|XIV|XIII|XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\b/i);
    if (romanMatch) {
      const rMap = { I:1, II:2, III:3, IV:4, V:5, VI:6, VII:7, VIII:8, IX:9, X:10, XI:11, XII:12, XIII:13, XIV:14, XV:15, XVI:16, XVII:17, XVIII:18, XIX:19, XX:20 };
      const val = rMap[romanMatch[1].toUpperCase()];
      if (val) return { num: val, raw: s.toLowerCase() };
    }
    return { num: 999998, raw: s.toLowerCase() };
  };

  window.sortMasterMateri = function (list) {
    return (list || []).slice().sort((a, b) => {
      // 1. Kelas (numerik: 1, 2, 3, 4, 5, 6)
      const kA = parseInt(String(a.kelas || "").match(/\d+/)?.[0] || "99", 10);
      const kB = parseInt(String(b.kelas || "").match(/\d+/)?.[0] || "99", 10);
      if (kA !== kB) return kA - kB;

      // 2. Mata Pelajaran (alfabetis konsisten)
      const mCmp = String(a.mata_pelajaran || "").localeCompare(String(b.mata_pelajaran || ""), "id", { sensitivity: "base" });
      if (mCmp !== 0) return mCmp;

      // 3. Bab (natural numeric: Bab 1 kumpul dengan Bab 1, Bab 2 dengan Bab 2, dst.)
      const babA = window.parseBabOrder(a.bab);
      const babB = window.parseBabOrder(b.bab);
      if (babA.num !== babB.num) return babA.num - babB.num;
      if (babA.raw !== babB.raw) return babA.raw.localeCompare(babB.raw, "id", { numeric: true });

      // 4. Urutan baris persis dari Excel (kolom urutan)
      const uA = Number(a.urutan) > 0 ? Number(a.urutan) : 9999999;
      const uB = Number(b.urutan) > 0 ? Number(b.urutan) : 9999999;
      if (uA !== uB) return uA - uB;

      // 5. Waktu input (created_at ascending)
      const tA = String(a.created_at || "");
      const tB = String(b.created_at || "");
      if (tA !== tB) return tA.localeCompare(tB);

      return String(a.id || "").localeCompare(String(b.id || ""));
    });
  };

  // ==================== FORMATTER MARKDOWN AI -> HTML DOKUMEN RESMI RAPI (v7.7) ====================
  window.formatAiMarkdownToHtml = function (rawText) {
    if (!rawText) return "";
    const esc = (s) => String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    const inlineFmt = (s) => {
      let t = esc(s);
      // Bold **text** dan __text__
      t = t.replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>");
      t = t.replace(/__([^_]+?)__/g, "<strong>$1</strong>");
      // Italic *text*
      t = t.replace(/(^|[^\*])\*([^\*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");
      // Inline code
      t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
      return t;
    };

    const lines = String(rawText).replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let i = 0;

    const isTableSep = (line) => /^\s*\|?[\s:\-]+(\|[\s:\-]+)+\|?\s*$/.test(line);
    const parseTableRow = (line) => {
      let s = line.trim();
      if (s.startsWith("|")) s = s.slice(1);
      if (s.endsWith("|")) s = s.slice(0, -1);
      return s.split("|").map(c => c.trim());
    };

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) { i++; continue; }

      // Horizontal Rule
      if (/^([-*_]){3,}$/.test(trimmed)) {
        out.push(`<hr class="doc-hr" />`);
        i++; continue;
      }

      // Markdown Table
      if (trimmed.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const headers = parseTableRow(trimmed);
        i += 2;
        const bodyRows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
          if (!isTableSep(lines[i])) bodyRows.push(parseTableRow(lines[i]));
          i++;
        }
        const thead = `<thead><tr>${headers.map(h => `<th>${inlineFmt(h)}</th>`).join("")}</tr></thead>`;
        const tbody = `<tbody>${bodyRows.map(r => `<tr>${headers.map((_, ci) => `<td>${inlineFmt(r[ci] || "")}</td>`).join("")}</tr>`).join("")}</tbody>`;
        out.push(`<table class="doc-table">${thead}${tbody}</table>`);
        continue;
      }

      // Headings (#, ##, ###, ####)
      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const lvl = hMatch[1].length;
        const text = hMatch[2].replace(/#+\s*$/, "").trim();
        if (lvl <= 2) out.push(`<div class="doc-h2">${inlineFmt(text)}</div>`);
        else out.push(`<div class="doc-h3">${inlineFmt(text)}</div>`);
        i++; continue;
      }

      // Heading bergaya huruf besar penuh dengan awalan A. / B. / I. / II. (tanpa #)
      if (/^([A-Z]|I{1,3}|IV|V|VI{0,3}|IX|X)\.\s+[A-Z0-9\s,&/()-]{4,}$/.test(trimmed) && !trimmed.includes(":")) {
        out.push(`<div class="doc-h2">${inlineFmt(trimmed)}</div>`);
        i++; continue;
      }

      // Ordered List (1. ... atau 1) ...)
      if (/^\d+[.)]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+[.)]\s+/, "").trim());
          i++;
        }
        out.push(`<ol class="doc-list">${items.map(it => `<li>${inlineFmt(it)}</li>`).join("")}</ol>`);
        continue;
      }

      // Unordered List (- ... atau * ... atau • ...)
      if (/^[-*•]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*•]\s+/, "").trim());
          i++;
        }
        out.push(`<ul class="doc-list">${items.map(it => `<li>${inlineFmt(it)}</li>`).join("")}</ul>`);
        continue;
      }

      // Paragraf biasa
      out.push(`<p class="doc-p">${inlineFmt(trimmed)}</p>`);
      i++;
    }

    return `<div class="doc-formatted">${out.join("")}</div>`;
  };


  // ==================== HELPER HARI MINGGU, HARI LIBUR & MULTI-MAPEL (v7.8) ====================
  window.isHariMingguISO = function (dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}/.test(String(dateStr))) return false;
    const parts = String(dateStr).slice(0, 10).split("-");
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return d.getDay() === 0;
  };

  window.getStatusLiburTanggal = function (dateStr, kelasAktif, liburList) {
    const tgl = String(dateStr || "").slice(0, 10);
    if (!tgl) return { libur: false, jenis: "", alasan: "" };
    if (window.isHariMingguISO(tgl)) {
      return { libur: true, jenis: "minggu", alasan: "Hari Minggu (Absensi tidak dihitung)" };
    }
    const klsClean = String(kelasAktif || "").trim().toUpperCase();
    const rec = (liburList || []).find(l => String(l.tanggal || "").slice(0, 10) === tgl);
    if (rec) {
      if (rec.semua_kelas === true) {
        return { libur: true, jenis: "libur", alasan: rec.keterangan || "Absensi dimatikan Admin Sekolah" };
      }
      const listK = Array.isArray(rec.kelas_list) ? rec.kelas_list.map(x => String(x || "").trim().toUpperCase()) : [];
      if (!klsClean || listK.includes(klsClean)) {
        return { libur: true, jenis: "libur", alasan: rec.keterangan || "Absensi dimatikan Admin Sekolah" };
      }
    }
    return { libur: false, jenis: "", alasan: "" };
  };

  window.parseMultiMapel = function (rawStr) {
    const arr = String(rawStr || "").split(/[,;]+/).map(x => x.trim()).filter(Boolean);
    const seen = new Set();
    const out = [];
    arr.forEach(m => {
      const k = m.toLowerCase();
      if (!seen.has(k)) { seen.add(k); out.push(m); }
    });
    return out;
  };


  // ==================== GEMINI STRUCTURED JSON CLIENT & TEMPLATE BAKU SERAGAM (v7.9) ====================
  window.callGeminiJsonClient = async function (apiKey, systemInstruction, userPrompt) {
    const key = String(apiKey || "").trim();
    if (!key) throw new Error("Gemini API Key belum ditempelkan di menu Pengaturan.");
    const model = await window.getActiveGeminiModel();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: (systemInstruction ? systemInstruction + "\n\n" : "") + userPrompt }] }],
        generationConfig: {
          temperature: 0.25,
          maxOutputTokens: 8192,
          responseMimeType: "application/json"
        }
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error("Gemini API gagal: " + (data?.error?.message || ("HTTP " + res.status)));
    const raw = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
    if (!raw) throw new Error("Respons AI kosong. Silakan coba klik Generate kembali.");
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    try {
      return JSON.parse(cleaned);
    } catch (e) {
      // Fallback ekstrak blok JSON terluar jika ada teks tambahan
      const s = cleaned.indexOf("{"), eIdx = cleaned.lastIndexOf("}");
      if (s !== -1 && eIdx > s) {
        return JSON.parse(cleaned.slice(s, eIdx + 1));
      }
      throw new Error("Format JSON dari AI tidak terbaca sempurna. Silakan klik Generate sekali lagi.");
    }
  };

  function _escHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function _arr(v) {
    if (Array.isArray(v)) return v.filter(x => x !== null && x !== undefined && String(x).trim() !== "");
    if (typeof v === "string" && v.trim()) return [v.trim()];
    return [];
  }

  function _renderIdentitasTable(pairs) {
    const rows = pairs.map(([k, v]) => `<tr><th style="width:32%;">${_escHtml(k)}</th><td>${_escHtml(v || "-")}</td></tr>`).join("");
    return `<table class="doc-table"><tbody>${rows}</tbody></table>`;
  }

  function _renderListHtml(items, ordered = true) {
    const list = _arr(items);
    if (!list.length) return `<p class="doc-p">-</p>`;
    const tag = ordered ? "ol" : "ul";
    return `<${tag} class="doc-list">${list.map(x => `<li>${_escHtml(x)}</li>`).join("")}</${tag}>`;
  }

  // Render Template HTML Baku Terkunci (100% Seragam untuk seluruh 300+ guru)
  window.renderAiTemplateToHtml = function (jenis, d, ctx) {
    d = d || {};
    ctx = ctx || {};
    const sek = ctx.sekolah || {};
    const prof = ctx.profil || {};
    const penyusun = prof.nama_lengkap || "-";
    const instansi = sek.nama_sekolah || "-";
    const ta = ctx.ta || sek.tahun_ajaran || "2026/2027";
    const klsFase = `SD/SMP / Kelas ${ctx.kelas || "-"} / Fase ${ctx.fase || "D"}`;

    if (jenis === "RPM - Modul Ajar") {
      const kegs = Array.isArray(d.kegiatan_pembelajaran) ? d.kegiatan_pembelajaran : [];
      const rubs = Array.isArray(d.rubrik_penilaian) ? d.rubrik_penilaian : [];
      const lkpd = d.lkpd || {};
      const kegRows = kegs.map(k => {
        const langkah = _arr(k.aktivitas);
        const aktHtml = langkah.length > 1
          ? `<ol class="doc-list" style="margin:0 0 0 18px;">${langkah.map(a => `<li>${_escHtml(a)}</li>`).join("")}</ol>`
          : _escHtml(langkah[0] || k.aktivitas || "-");
        return `<tr><td style="width:18%;"><strong>${_escHtml(k.tahap || "-")}</strong></td><td>${aktHtml}</td><td style="width:14%;text-align:center;">${_escHtml(k.alokasi_waktu || "-")}</td></tr>`;
      }).join("") || `<tr><td colspan="3">-</td></tr>`;

      const rubRows = rubs.map(r => `<tr>
        <td><strong>${_escHtml(r.aspek || "-")}</strong></td>
        <td>${_escHtml(r.perlu_bimbingan || "-")}</td>
        <td>${_escHtml(r.cukup || "-")}</td>
        <td>${_escHtml(r.baik || "-")}</td>
        <td>${_escHtml(r.sangat_baik || "-")}</td>
      </tr>`).join("") || `<tr><td colspan="5">-</td></tr>`;

      return `<div class="doc-formatted">
        <div class="doc-h2">A. IDENTITAS MODUL</div>
        ${_renderIdentitasTable([
          ["Penyusun", penyusun],
          ["Instansi / Sekolah", instansi],
          ["Tahun Pelajaran", ta],
          ["Jenjang / Kelas / Fase", klsFase],
          ["Mata Pelajaran", ctx.mapel],
          ["Bab / Topik", ctx.topik],
          ["Sub Topik", ctx.subTopik || "-"],
          ["Model Pembelajaran", ctx.model || "-"],
          ["Alokasi Waktu", ctx.alokasi || "-"]
        ])}

        <div class="doc-h2">B. KOMPONEN INTI</div>
        <div class="doc-h3">1. Tujuan Pembelajaran (TP)</div>
        <p class="doc-p">${_escHtml(d.tujuan_pembelajaran || ctx.tp || "-")}</p>
        <div class="doc-h3">2. Kompetensi Awal</div>
        <p class="doc-p">${_escHtml(d.kompetensi_awal || "-")}</p>
        <div class="doc-h3">3. Dimensi Profil Lulusan</div>
        <p class="doc-p">${_escHtml(d.dimensi_profil || ctx.dimensi || "-")}</p>
        <div class="doc-h3">4. Sarana, Prasarana &amp; Sumber Belajar</div>
        ${_renderListHtml(d.sarana_prasarana, false)}
        <div class="doc-h3">5. Pemahaman Bermakna</div>
        <p class="doc-p">${_escHtml(d.pemahaman_bermakna || "-")}</p>
        <div class="doc-h3">6. Pertanyaan Pemantik</div>
        ${_renderListHtml(d.pertanyaan_pemantik, true)}

        <div class="doc-h2">C. KEGIATAN PEMBELAJARAN</div>
        <table class="doc-table">
          <thead><tr><th style="width:18%;">Tahap</th><th>Rincian Aktivitas Guru &amp; Peserta Didik</th><th style="width:14%;">Alokasi Waktu</th></tr></thead>
          <tbody>${kegRows}</tbody>
        </table>

        <div class="doc-h2">D. ASESMEN &amp; RUBRIK PENILAIAN</div>
        <p class="doc-p"><strong>Asesmen Diagnostik:</strong> ${_escHtml(d.asesmen_diagnostik || "-")}</p>
        <p class="doc-p"><strong>Asesmen Formatif:</strong> ${_escHtml(d.asesmen_formatif || "-")}</p>
        <p class="doc-p"><strong>Asesmen Sumatif:</strong> ${_escHtml(d.asesmen_sumatif || "-")}</p>
        <div class="doc-h3">Rubrik Penilaian</div>
        <table class="doc-table">
          <thead><tr><th>Kriteria / Aspek</th><th>Perlu Bimbingan (1)</th><th>Cukup (2)</th><th>Baik (3)</th><th>Sangat Baik (4)</th></tr></thead>
          <tbody>${rubRows}</tbody>
        </table>

        <div class="doc-h2">E. PENGAYAAN, REMEDIAL &amp; REFLEKSI</div>
        <div class="doc-h3">1. Pengayaan &amp; Remedial</div>
        <p class="doc-p"><strong>Pengayaan:</strong> ${_escHtml(d.pengayaan || "-")}</p>
        <p class="doc-p"><strong>Remedial:</strong> ${_escHtml(d.remedial || "-")}</p>
        <div class="doc-h3">2. Refleksi Guru &amp; Peserta Didik</div>
        <p class="doc-p"><strong>Refleksi Guru:</strong> ${_escHtml(d.refleksi_guru || "-")}</p>
        <p class="doc-p"><strong>Refleksi Peserta Didik:</strong> ${_escHtml(d.refleksi_siswa || "-")}</p>

        <div class="doc-h2">F. LAMPIRAN RINGKAS (LKPD &amp; BAHAN BACAAN)</div>
        <div class="doc-h3">${_escHtml(lkpd.judul || ("LKPD: " + (ctx.topik || "")))}</div>
        <p class="doc-p"><strong>Petunjuk Kerja:</strong> ${_escHtml(lkpd.petunjuk || "-")}</p>
        ${_renderListHtml(lkpd.aktivitas_soal, true)}
      </div>`;
    }

    if (jenis === "Prota & Promes") {
      const prota = Array.isArray(d.prota) ? d.prota : [];
      const promes = Array.isArray(d.promes) ? d.promes : [];
      let sumIntra = 0, sumKoku = 0, sumTot = 0;
      const protaRows = prota.map((r, i) => {
        const jI = Number(r.jp_intra) || 0;
        const jK = Number(r.jp_kokurikuler) || 0;
        const jT = Number(r.total_jp) || (jI + jK);
        sumIntra += jI; sumKoku += jK; sumTot += jT;
        return `<tr>
          <td style="text-align:center;">${i + 1}</td>
          <td><strong>${_escHtml(r.bab_topik || "-")}</strong></td>
          <td>${_escHtml(r.tp || "-")}</td>
          <td style="text-align:center;">${jI}</td>
          <td style="text-align:center;">${jK}</td>
          <td style="text-align:center;"><strong>${jT}</strong></td>
          <td style="text-align:center;">${_escHtml(r.semester || "-")}</td>
        </tr>`;
      }).join("") || `<tr><td colspan="7">-</td></tr>`;

      let sumPromesJp = 0;
      const promesRows = promes.map((r, i) => {
        const jp = Number(r.jp) || 0;
        sumPromesJp += jp;
        return `<tr>
          <td style="text-align:center;">${i + 1}</td>
          <td><strong>${_escHtml(r.bab_topik || "-")}</strong></td>
          <td>${_escHtml(r.sub_topik || "-")}</td>
          <td style="text-align:center;"><strong>${jp}</strong></td>
          <td style="text-align:center;">${_escHtml(r.semester || "-")}</td>
          <td>${_escHtml(r.waktu_pelaksanaan || "-")}</td>
        </tr>`;
      }).join("") || `<tr><td colspan="6">-</td></tr>`;

      const jpInfo = ctx.strInfo
        ? `${ctx.strInfo.jp_intrakurikuler} JP Intra + ${ctx.strInfo.jp_kokurikuler} JP Kokurikuler = ${ctx.strInfo.jp_intrakurikuler + ctx.strInfo.jp_kokurikuler} JP/Minggu`
        : "Menyesuaikan Struktur Kurikulum MTs / SMP (Fase D)";

      return `<div class="doc-formatted">
        <div class="doc-h2">A. IDENTITAS PROGRAM &amp; STRUKTUR JP BAKU</div>
        ${_renderIdentitasTable([
          ["Penyusun", penyusun],
          ["Instansi / Sekolah", instansi],
          ["Tahun Pelajaran", ta],
          ["Jenjang / Kelas / Fase", klsFase],
          ["Mata Pelajaran", ctx.mapel],
          ["Fokus Semester", ctx.smtPil || "-"],
          ["Struktur JP Baku", jpInfo],
          ["Minggu Efektif Baku", `Semester 1: ${ctx.m1 || 18} Minggu | Semester 2: ${ctx.m2 || 18} Minggu`]
        ])}

        <div class="doc-h2">B. PROGRAM TAHUNAN (PROTA)</div>
        <table class="doc-table">
          <thead><tr><th style="width:5%;">No</th><th style="width:22%;">Bab / Topik</th><th>Tujuan Pembelajaran (TP)</th><th style="width:9%;">JP Intra</th><th style="width:9%;">JP Koku</th><th style="width:9%;">Total JP</th><th style="width:11%;">Semester</th></tr></thead>
          <tbody>
            ${protaRows}
            <tr class="doc-total-row"><td colspan="3" style="text-align:right;"><strong>TOTAL ALOKASI JP PROTA</strong></td><td style="text-align:center;"><strong>${sumIntra}</strong></td><td style="text-align:center;"><strong>${sumKoku}</strong></td><td style="text-align:center;"><strong>${sumTot}</strong></td><td></td></tr>
          </tbody>
        </table>

        <div class="doc-h2">C. PROGRAM SEMESTER (PROMES)</div>
        <table class="doc-table">
          <thead><tr><th style="width:5%;">No</th><th style="width:22%;">Bab / Topik</th><th>Sub Topik</th><th style="width:8%;">JP</th><th style="width:11%;">Semester</th><th style="width:22%;">Bulan / Minggu Pelaksanaan</th></tr></thead>
          <tbody>
            ${promesRows}
            <tr class="doc-total-row"><td colspan="3" style="text-align:right;"><strong>TOTAL ALOKASI JP PROMES</strong></td><td style="text-align:center;"><strong>${sumPromesJp}</strong></td><td colspan="2"></td></tr>
          </tbody>
        </table>
      </div>`;
    }

    if (jenis === "LKPD & Asesmen") {
      const akts = Array.isArray(d.aktivitas_soal) ? d.aktivitas_soal : [];
      const rubs = Array.isArray(d.rubrik_penilaian) ? d.rubrik_penilaian : [];
      const aktRows = akts.map((a, i) => `<tr>
        <td style="width:6%;text-align:center;"><strong>${i + 1}</strong></td>
        <td><strong>${_escHtml(a.judul || ("Aktivitas " + (i + 1)))}</strong><div style="margin-top:4px;">${_escHtml(a.instruksi || a.soal || "-")}</div></td>
      </tr>`).join("") || `<tr><td colspan="2">-</td></tr>`;
      const rubRows = rubs.map(r => `<tr>
        <td><strong>${_escHtml(r.aspek || "-")}</strong></td>
        <td>${_escHtml(r.perlu_bimbingan || "-")}</td>
        <td>${_escHtml(r.cukup || "-")}</td>
        <td>${_escHtml(r.baik || "-")}</td>
        <td>${_escHtml(r.sangat_baik || "-")}</td>
      </tr>`).join("") || `<tr><td colspan="5">-</td></tr>`;

      return `<div class="doc-formatted">
        <div class="doc-h2">A. IDENTITAS LEMBAR KERJA PESERTA DIDIK (LKPD)</div>
        ${_renderIdentitasTable([
          ["Judul LKPD", d.judul_lkpd || ("LKPD " + (ctx.topik || ""))],
          ["Sekolah / Kelas / Fase", `${instansi} — ${klsFase}`],
          ["Mata Pelajaran", ctx.mapel],
          ["Topik / Sub Topik", `${ctx.topik || "-"} / ${ctx.subTopik || "-"}`],
          ["Bentuk LKPD", ctx.bentuk || "-"],
          ["Nama Siswa / Kelompok", "........................................................................  |  Tanggal: ........................"]
        ])}

        <div class="doc-h2">B. TUJUAN &amp; PETUNJUK PENGERJAAN</div>
        <p class="doc-p"><strong>Tujuan Pembelajaran:</strong> ${_escHtml(d.tujuan_pembelajaran || ctx.tp || "-")}</p>
        <div class="doc-h3">Petunjuk Pengerjaan</div>
        ${_renderListHtml(d.petunjuk_pengerjaan, true)}

        <div class="doc-h2">C. RINGKASAN MATERI &amp; AKTIVITAS / SOAL</div>
        <p class="doc-p">${_escHtml(d.ringkasan_materi || "-")}</p>
        <table class="doc-table">
          <thead><tr><th style="width:6%;">No</th><th>Uraian Aktivitas / Pertanyaan Peserta Didik</th></tr></thead>
          <tbody>${aktRows}</tbody>
        </table>

        <div class="doc-h2">D. RUBRIK PENILAIAN (${_escHtml(ctx.rubrik || "Skala 1-4")})</div>
        <table class="doc-table">
          <thead><tr><th>Kriteria / Aspek</th><th>Perlu Bimbingan (1)</th><th>Cukup (2)</th><th>Baik (3)</th><th>Sangat Baik (4)</th></tr></thead>
          <tbody>${rubRows}</tbody>
        </table>
      </div>`;
    }

    // Default: "Bank Soal & Kisi-Kisi"
    const kisi = Array.isArray(d.kisi_kisi) ? d.kisi_kisi : [];
    const pg = Array.isArray(d.soal_pg) ? d.soal_pg : [];
    const isian = Array.isArray(d.soal_isian) ? d.soal_isian : [];
    const uraian = Array.isArray(d.soal_uraian) ? d.soal_uraian : [];
    const kunci = Array.isArray(d.kunci_jawaban) ? d.kunci_jawaban : [];

    const kisiRows = kisi.map((k, i) => `<tr>
      <td style="text-align:center;">${i + 1}</td>
      <td>${_escHtml(k.materi_tp || "-")}</td>
      <td>${_escHtml(k.indikator_soal || "-")}</td>
      <td style="text-align:center;">${_escHtml(k.level_kognitif || "-")}</td>
      <td style="text-align:center;">${_escHtml(k.bentuk_soal || "-")}</td>
      <td style="text-align:center;">${_escHtml(k.nomor_soal || "-")}</td>
    </tr>`).join("") || `<tr><td colspan="6">-</td></tr>`;

    const pgHtml = pg.length ? `<div class="doc-h3">I. Pilihan Ganda</div><ol class="doc-list">${pg.map(s => `
      <li style="margin-bottom:8px;">
        <div>${_escHtml(s.pertanyaan || "-")}</div>
        <div class="doc-pg-opts">
          <div>A. ${_escHtml(s.opsi_a || "-")}</div>
          <div>B. ${_escHtml(s.opsi_b || "-")}</div>
          <div>C. ${_escHtml(s.opsi_c || "-")}</div>
          <div>D. ${_escHtml(s.opsi_d || "-")}</div>
        </div>
      </li>`).join("")}</ol>` : "";

    const isianHtml = isian.length ? `<div class="doc-h3">II. Isian Singkat</div>${_renderListHtml(isian.map(x => typeof x === "string" ? x : (x.pertanyaan || x.soal || "")), true)}` : "";
    const uraianHtml = uraian.length ? `<div class="doc-h3">III. Uraian</div>${_renderListHtml(uraian.map(x => typeof x === "string" ? x : (x.pertanyaan || x.soal || "")), true)}` : "";

    let totSkor = 0;
    const kunciRows = kunci.map((k, i) => {
      const sk = Number(k.skor) || 0;
      totSkor += sk;
      return `<tr>
        <td style="text-align:center;">${_escHtml(k.nomor || (i + 1))}</td>
        <td style="text-align:center;">${_escHtml(k.bentuk || "-")}</td>
        <td>${_escHtml(k.jawaban || "-")}</td>
        <td style="text-align:center;">${sk || "-"}</td>
      </tr>`;
    }).join("") || `<tr><td colspan="4">-</td></tr>`;

    return `<div class="doc-formatted">
      <div class="doc-h2">A. IDENTITAS ASESMEN</div>
      ${_renderIdentitasTable([
        ["Jenis Asesmen", ctx.ujian || "-"],
        ["Sekolah / Kelas / Fase", `${instansi} — ${klsFase}`],
        ["Mata Pelajaran", ctx.mapel],
        ["Topik / Sub Topik", `${ctx.topik || "-"} / ${ctx.subTopik || "-"}`],
        ["Komposisi Soal", ctx.komposisi || "-"],
        ["Proporsi Kognitif", ctx.kognitif || "-"]
      ])}

      <div class="doc-h2">B. KISI-KISI SOAL</div>
      <table class="doc-table">
        <thead><tr><th style="width:5%;">No</th><th style="width:24%;">TP / Materi</th><th>Indikator Soal</th><th style="width:11%;">Level</th><th style="width:13%;">Bentuk</th><th style="width:9%;">No. Soal</th></tr></thead>
        <tbody>${kisiRows}</tbody>
      </table>

      <div class="doc-h2">C. NASKAH SOAL</div>
      ${pgHtml}${isianHtml}${uraianHtml}

      <div class="doc-h2">D. KUNCI JAWABAN &amp; PEDOMAN PENSKORAN</div>
      <table class="doc-table">
        <thead><tr><th style="width:9%;">No</th><th style="width:18%;">Bentuk Soal</th><th>Kunci Jawaban / Kriteria</th><th style="width:11%;">Skor</th></tr></thead>
        <tbody>
          ${kunciRows}
          ${totSkor ? `<tr class="doc-total-row"><td colspan="3" style="text-align:right;"><strong>TOTAL SKOR MAKSIMAL</strong></td><td style="text-align:center;"><strong>${totSkor}</strong></td></tr>` : ""}
        </tbody>
      </table>
      <p class="doc-p"><strong>Rumus Nilai Akhir:</strong> ${_escHtml(d.pedoman_penskoran || "Nilai Akhir = (Skor Perolehan / Skor Maksimal) x 100")}</p>
    </div>`;
  };

  // Konversi JSON Baku ke Markdown Terstruktur agar mudah diedit guru di mode "Edit Teks"
  window.renderAiJsonToMarkdown = function (jenis, d, ctx) {
    d = d || {}; ctx = ctx || {};
    const sek = ctx.sekolah || {}, prof = ctx.profil || {};
    const ta = ctx.ta || sek.tahun_ajaran || "2026/2027";
    const klsFase = `SD/SMP / Kelas ${ctx.kelas || "-"} / Fase ${ctx.fase || "D"}`;
    const mdCell = (v) => String(v ?? "-").replace(/\|/g, "/").replace(/\r?\n/g, " ");

    if (jenis === "RPM - Modul Ajar") {
      const lines = [
        "## A. IDENTITAS MODUL",
        "| Komponen | Keterangan |",
        "| --- | --- |",
        `| Penyusun | ${mdCell(prof.nama_lengkap)} |`,
        `| Instansi / Sekolah | ${mdCell(sek.nama_sekolah)} |`,
        `| Tahun Pelajaran | ${mdCell(ta)} |`,
        `| Jenjang / Kelas / Fase | ${mdCell(klsFase)} |`,
        `| Mata Pelajaran | ${mdCell(ctx.mapel)} |`,
        `| Bab / Topik | ${mdCell(ctx.topik)} |`,
        `| Sub Topik | ${mdCell(ctx.subTopik)} |`,
        `| Model Pembelajaran | ${mdCell(ctx.model)} |`,
        `| Alokasi Waktu | ${mdCell(ctx.alokasi)} |`,
        "",
        "## B. KOMPONEN INTI",
        "### 1. Tujuan Pembelajaran (TP)",
        String(d.tujuan_pembelajaran || ctx.tp || "-"),
        "### 2. Kompetensi Awal",
        String(d.kompetensi_awal || "-"),
        "### 3. Dimensi Profil Lulusan",
        String(d.dimensi_profil || ctx.dimensi || "-"),
        "### 4. Sarana, Prasarana & Sumber Belajar",
        ..._arr(d.sarana_prasarana).map(x => `- ${x}`),
        "### 5. Pemahaman Bermakna",
        String(d.pemahaman_bermakna || "-"),
        "### 6. Pertanyaan Pemantik",
        ..._arr(d.pertanyaan_pemantik).map((x, i) => `${i + 1}. ${x}`),
        "",
        "## C. KEGIATAN PEMBELAJARAN",
        "| Tahap | Rincian Aktivitas Guru & Peserta Didik | Alokasi Waktu |",
        "| --- | --- | --- |",
        ...(Array.isArray(d.kegiatan_pembelajaran) ? d.kegiatan_pembelajaran : []).map(k => `| ${mdCell(k.tahap)} | ${mdCell(_arr(k.aktivitas).join("; "))} | ${mdCell(k.alokasi_waktu)} |`),
        "",
        "## D. ASESMEN & RUBRIK PENILAIAN",
        `**Asesmen Diagnostik:** ${d.asesmen_diagnostik || "-"}`,
        `**Asesmen Formatif:** ${d.asesmen_formatif || "-"}`,
        `**Asesmen Sumatif:** ${d.asesmen_sumatif || "-"}`,
        "",
        "| Kriteria / Aspek | Perlu Bimbingan (1) | Cukup (2) | Baik (3) | Sangat Baik (4) |",
        "| --- | --- | --- | --- | --- |",
        ...(Array.isArray(d.rubrik_penilaian) ? d.rubrik_penilaian : []).map(r => `| ${mdCell(r.aspek)} | ${mdCell(r.perlu_bimbingan)} | ${mdCell(r.cukup)} | ${mdCell(r.baik)} | ${mdCell(r.sangat_baik)} |`),
        "",
        "## E. PENGAYAAN, REMEDIAL & REFLEKSI",
        `**Pengayaan:** ${d.pengayaan || "-"}`,
        `**Remedial:** ${d.remedial || "-"}`,
        `**Refleksi Guru:** ${d.refleksi_guru || "-"}`,
        `**Refleksi Peserta Didik:** ${d.refleksi_siswa || "-"}`,
        "",
        "## F. LAMPIRAN RINGKAS (LKPD & BAHAN BACAAN)",
        `### ${(d.lkpd && d.lkpd.judul) || ("LKPD: " + (ctx.topik || ""))}`,
        `**Petunjuk Kerja:** ${(d.lkpd && d.lkpd.petunjuk) || "-"}`,
        ..._arr(d.lkpd && d.lkpd.aktivitas_soal).map((x, i) => `${i + 1}. ${x}`)
      ];
      return lines.join("\n");
    }

    if (jenis === "Prota & Promes") {
      const prota = Array.isArray(d.prota) ? d.prota : [];
      const promes = Array.isArray(d.promes) ? d.promes : [];
      const lines = [
        "## A. IDENTITAS PROGRAM & STRUKTUR JP BAKU",
        "| Komponen | Keterangan |",
        "| --- | --- |",
        `| Penyusun | ${mdCell(prof.nama_lengkap)} |`,
        `| Instansi / Sekolah | ${mdCell(sek.nama_sekolah)} |`,
        `| Tahun Pelajaran | ${mdCell(ta)} |`,
        `| Jenjang / Kelas / Fase | ${mdCell(klsFase)} |`,
        `| Mata Pelajaran | ${mdCell(ctx.mapel)} |`,
        `| Fokus Semester | ${mdCell(ctx.smtPil)} |`,
        `| Minggu Efektif Baku | Smt 1: ${ctx.m1 || 18} Minggu, Smt 2: ${ctx.m2 || 18} Minggu |`,
        "",
        "## B. PROGRAM TAHUNAN (PROTA)",
        "| No | Bab / Topik | Tujuan Pembelajaran (TP) | JP Intra | JP Kokurikuler | Total JP | Semester |",
        "| --- | --- | --- | --- | --- | --- | --- |",
        ...prota.map((r, i) => `| ${i + 1} | ${mdCell(r.bab_topik)} | ${mdCell(r.tp)} | ${Number(r.jp_intra)||0} | ${Number(r.jp_kokurikuler)||0} | ${Number(r.total_jp)||((Number(r.jp_intra)||0)+(Number(r.jp_kokurikuler)||0))} | ${mdCell(r.semester)} |`),
        "",
        "## C. PROGRAM SEMESTER (PROMES)",
        "| No | Bab / Topik | Sub Topik | JP | Semester | Bulan / Minggu Pelaksanaan |",
        "| --- | --- | --- | --- | --- | --- |",
        ...promes.map((r, i) => `| ${i + 1} | ${mdCell(r.bab_topik)} | ${mdCell(r.sub_topik)} | ${Number(r.jp)||0} | ${mdCell(r.semester)} | ${mdCell(r.waktu_pelaksanaan)} |`)
      ];
      return lines.join("\n");
    }

    if (jenis === "LKPD & Asesmen") {
      const akts = Array.isArray(d.aktivitas_soal) ? d.aktivitas_soal : [];
      const rubs = Array.isArray(d.rubrik_penilaian) ? d.rubrik_penilaian : [];
      const lines = [
        "## A. IDENTITAS LKPD",
        "| Komponen | Keterangan |",
        "| --- | --- |",
        `| Judul LKPD | ${mdCell(d.judul_lkpd || ("LKPD " + (ctx.topik || "")))} |`,
        `| Sekolah / Kelas / Fase | ${mdCell(sek.nama_sekolah + " — " + klsFase)} |`,
        `| Mata Pelajaran | ${mdCell(ctx.mapel)} |`,
        `| Topik / Sub Topik | ${mdCell((ctx.topik || "-") + " / " + (ctx.subTopik || "-"))} |`,
        `| Bentuk LKPD | ${mdCell(ctx.bentuk)} |`,
        "",
        "## B. TUJUAN & PETUNJUK PENGERJAAN",
        `**Tujuan Pembelajaran:** ${d.tujuan_pembelajaran || ctx.tp || "-"}`,
        ..._arr(d.petunjuk_pengerjaan).map((x, i) => `${i + 1}. ${x}`),
        "",
        "## C. RINGKASAN MATERI & AKTIVITAS / SOAL",
        String(d.ringkasan_materi || "-"),
        ...akts.map((a, i) => `${i + 1}. **${a.judul || ("Aktivitas " + (i + 1))}** — ${a.instruksi || a.soal || "-"}`),
        "",
        "## D. RUBRIK PENILAIAN",
        "| Kriteria / Aspek | Perlu Bimbingan (1) | Cukup (2) | Baik (3) | Sangat Baik (4) |",
        "| --- | --- | --- | --- | --- |",
        ...rubs.map(r => `| ${mdCell(r.aspek)} | ${mdCell(r.perlu_bimbingan)} | ${mdCell(r.cukup)} | ${mdCell(r.baik)} | ${mdCell(r.sangat_baik)} |`)
      ];
      return lines.join("\n");
    }

    const kisi = Array.isArray(d.kisi_kisi) ? d.kisi_kisi : [];
    const pg = Array.isArray(d.soal_pg) ? d.soal_pg : [];
    const isian = Array.isArray(d.soal_isian) ? d.soal_isian : [];
    const uraian = Array.isArray(d.soal_uraian) ? d.soal_uraian : [];
    const kunci = Array.isArray(d.kunci_jawaban) ? d.kunci_jawaban : [];
    const lines = [
      "## A. IDENTITAS ASESMEN",
      "| Komponen | Keterangan |",
      "| --- | --- |",
      `| Jenis Asesmen | ${mdCell(ctx.ujian)} |`,
      `| Sekolah / Kelas / Fase | ${mdCell(sek.nama_sekolah + " — " + klsFase)} |`,
      `| Mata Pelajaran | ${mdCell(ctx.mapel)} |`,
      `| Topik | ${mdCell(ctx.topik)} |`,
      "",
      "## B. KISI-KISI SOAL",
      "| No | TP / Materi | Indikator Soal | Level | Bentuk | No. Soal |",
      "| --- | --- | --- | --- | --- | --- |",
      ...kisi.map((k, i) => `| ${i + 1} | ${mdCell(k.materi_tp)} | ${mdCell(k.indikator_soal)} | ${mdCell(k.level_kognitif)} | ${mdCell(k.bentuk_soal)} | ${mdCell(k.nomor_soal)} |`),
      "",
      "## C. NASKAH SOAL",
      ...(pg.length ? ["### I. Pilihan Ganda", ...pg.map((s, i) => `${i + 1}. ${s.pertanyaan} (A. ${s.opsi_a} | B. ${s.opsi_b} | C. ${s.opsi_c} | D. ${s.opsi_d})`)] : []),
      ...(isian.length ? ["### II. Isian Singkat", ...isian.map((s, i) => `${i + 1}. ${typeof s === "string" ? s : (s.pertanyaan || s.soal || "")}`)] : []),
      ...(uraian.length ? ["### III. Uraian", ...uraian.map((s, i) => `${i + 1}. ${typeof s === "string" ? s : (s.pertanyaan || s.soal || "")}`)] : []),
      "",
      "## D. KUNCI JAWABAN & PEDOMAN PENSKORAN",
      "| No | Bentuk | Kunci Jawaban | Skor |",
      "| --- | --- | --- | --- |",
      ...kunci.map((k, i) => `| ${mdCell(k.nomor || (i + 1))} | ${mdCell(k.bentuk)} | ${mdCell(k.jawaban)} | ${Number(k.skor) || "-"} |`),
      "",
      `**Pedoman Penskoran:** ${d.pedoman_penskoran || "Nilai Akhir = (Skor Perolehan / Skor Maksimal) x 100"}`
    ];
    return lines.join("\n");
  };


  // ==================== KALENDER PENDIDIKAN RENDERER (MOBILE-FRIENDLY — v8.0) ====================
  window.renderKalenderPendidikan = function (containerId, events, ym, opts) {
    const el = document.getElementById(containerId);
    if (!el) return;
    opts = opts || {};
    const list = Array.isArray(events) ? events : [];
    const targetYm = ym || window.todayISO().slice(0, 7);
    const parts = targetYm.split("-");
    const year = parseInt(parts[0], 10), month = parseInt(parts[1], 10);
    const firstDay = new Date(year, month - 1, 1).getDay(); // 0=Min
    const daysInMonth = new Date(year, month, 0).getDate();
    const todayStr = window.todayISO();

    const katColor = (k) => {
      if (/libur/i.test(k)) return { bg: "#fee2e2", fg: "#991b1b", badge: "badge-red" };
      if (/asesmen|ujian/i.test(k)) return { bg: "#fef3c7", fg: "#92400e", badge: "badge-yellow" };
      if (/rapor/i.test(k)) return { bg: "#dcfce7", fg: "#166534", badge: "badge-green" };
      if (/rapat|internal/i.test(k)) return { bg: "#ede9fe", fg: "#5b21b6", badge: "badge-blue" };
      return { bg: "#fef08a", fg: "#09090b", badge: "badge-blue" };
    };

    const getEventsOn = (iso) => list.filter(ev => {
      const s = String(ev.tanggal_mulai || "").slice(0, 10);
      const e = String(ev.tanggal_selesai || ev.tanggal_mulai || "").slice(0, 10);
      return iso >= s && iso <= e;
    });

    const bulanNames = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
    const dayHeaders = ["Min","Sen","Sel","Rab","Kam","Jum","Sab"].map((d, i) => `<div class="kal-head ${i===0?'sun':''}">${d}</div>`).join("");

    let cells = "";
    for (let i = 0; i < firstDay; i++) cells += `<div class="kal-cell empty"></div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${targetYm}-${String(d).padStart(2, "0")}`;
      const dow = new Date(year, month - 1, d).getDay();
      const evs = getEventsOn(iso);
      const dots = evs.slice(0, 3).map(ev => {
        const c = katColor(ev.kategori);
        return `<span class="kal-dot" style="background:${c.fg};" title="${_escHtml(ev.judul)}"></span>`;
      }).join("");
      const firstLabel = evs.length ? `<div class="kal-mini-lbl" style="background:${katColor(evs[0].kategori).bg};color:${katColor(evs[0].kategori).fg};">${_escHtml(evs[0].judul)}</div>` : "";
      cells += `<div class="kal-cell ${dow===0?'sun':''} ${iso===todayStr?'today':''} ${evs.length?'has-ev':''}" title="${evs.map(x=>x.judul).join(' | ').replace(/"/g,'')}">
        <div class="kal-num">${d}</div>
        ${dots ? `<div class="kal-dots">${dots}</div>` : ""}
        ${firstLabel}
      </div>`;
    }

    const monthStart = `${targetYm}-01`, monthEnd = `${targetYm}-${String(daysInMonth).padStart(2, "0")}`;
    const monthEvents = list.filter(ev => {
      const s = String(ev.tanggal_mulai || "").slice(0, 10);
      const e = String(ev.tanggal_selesai || ev.tanggal_mulai || "").slice(0, 10);
      return !(e < monthStart || s > monthEnd);
    }).sort((a, b) => String(a.tanggal_mulai).localeCompare(String(b.tanggal_mulai)));

    const agendaHtml = monthEvents.length ? monthEvents.map(ev => {
      const c = katColor(ev.kategori);
      const tglDisp = ev.tanggal_selesai && ev.tanggal_selesai !== ev.tanggal_mulai
        ? `${window.formatTanggalID(ev.tanggal_mulai)} s.d. ${window.formatTanggalID(ev.tanggal_selesai)}`
        : window.formatTanggalID(ev.tanggal_mulai);
      const scopeBadge = ev.sekolah_id ? `<span class="badge badge-green">Internal Sekolah</span>` : `<span class="badge badge-yellow">Default Pusat</span>`;
      const canDel = opts.onDeleteFn && ((opts.allowDeleteGlobal && !ev.sekolah_id) || (opts.allowDeleteSekolah && !!ev.sekolah_id));
      return `<div class="kal-agenda-item" style="border-left-color:${c.fg};">
        <div class="flex-between">
          <div>
            <strong style="color:#09090b;font-size:14px;">${_escHtml(ev.judul)}</strong>
            <div style="font-size:12px;color:#475569;margin-top:2px;">${tglDisp}</div>
          </div>
          <div class="flex" style="gap:5px;flex-wrap:wrap;align-items:center;">
            <span class="badge ${c.badge}">${_escHtml(ev.kategori)}</span>
            ${scopeBadge}
            ${canDel ? `<button type="button" class="btn btn-danger btn-sm" style="min-height:28px;padding:3px 8px;font-size:11.5px;" onclick="${opts.onDeleteFn}('${ev.id}')">Hapus</button>` : ""}
          </div>
        </div>
        ${ev.keterangan ? `<div style="font-size:12.5px;color:#334155;margin-top:4px;">${_escHtml(ev.keterangan)}</div>` : ""}
      </div>`;
    }).join("") : `<p style="color:#64748b;font-size:13px;">Tidak ada agenda kalender pada bulan ${bulanNames[month - 1]} ${year}.</p>`;

    el.innerHTML = `
      <div style="font-weight:800;color:#09090b;margin-bottom:8px;font-size:15px;">${bulanNames[month - 1]} ${year}</div>
      <div class="kal-grid">${dayHeaders}${cells}</div>
      <div style="margin-top:14px;">
        <div style="font-weight:700;color:#09090b;margin-bottom:8px;font-size:13.5px;">Daftar Agenda Bulan ${bulanNames[month - 1]} ${year} (${monthEvents.length})</div>
        ${agendaHtml}
      </div>`;
  };

  // ==================== MEJA SUPERVISI DIGITAL QR CODE (v8.0) ====================
  window.buildMejaSupervisiUrl = function (guruId) {
    const base = window.location.origin + window.location.pathname.replace(/[^/]+$/, "supervisi.html");
    return base + "?guru=" + encodeURIComponent(guruId);
  };

  window.bukaModalQrSupervisi = function (guruId, namaGuru, namaSekolah) {
    const url = window.buildMejaSupervisiUrl(guruId);
    const qrSrc = "https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=" + encodeURIComponent(url);
    let modal = document.getElementById("modalQrSupervisiGlobal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modalQrSupervisiGlobal";
      modal.className = "modal-backdrop hidden";
      modal.innerHTML = `
        <div class="modal-box" style="max-width:480px;text-align:center;">
          <div class="flex-between" style="margin-bottom:10px;text-align:left;">
            <h3 style="color:#09090b;">Meja Supervisi Digital (QR Code)</h3>
            <button type="button" class="btn btn-outline btn-sm" onclick="document.getElementById('modalQrSupervisiGlobal').classList.add('hidden')">Tutup</button>
          </div>
          <p id="qrSupMeta" style="font-size:13px;color:#475569;margin-bottom:12px;"></p>
          <div style="background:#fefce8;padding:16px;border-radius:14px;display:inline-block;border:2px solid #facc15;margin-bottom:12px;">
            <img id="qrSupImg" alt="QR Meja Supervisi" style="width:220px;height:220px;display:block;border-radius:8px;background:#fff;" />
          </div>
          <div style="font-size:12px;color:#64748b;margin-bottom:10px;">
            Scan QR Code di atas dengan HP Pengawas / Asesor Akreditasi untuk langsung melihat daftar kelengkapan administrasi &amp; membuka dokumen Google Drive.
          </div>
          <input id="qrSupLinkInput" class="input" readonly style="font-size:12px;text-align:center;margin-bottom:10px;background:#f8fafc;" />
          <div class="flex" style="gap:8px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-blue btn-sm" onclick="navigator.clipboard?.writeText(document.getElementById('qrSupLinkInput').value);alert('Tautan Meja Supervisi disalin!');">Salin Tautan</button>
            <a id="qrSupOpenBtn" href="#" target="_blank" class="btn btn-yellow btn-sm">Buka Halaman Supervisi</a>
          </div>
        </div>`;
      document.body.appendChild(modal);
    }
    document.getElementById("qrSupMeta").innerHTML = `<strong>${_escHtml(namaGuru || "Pendidik")}</strong><br>${_escHtml(namaSekolah || "")}`;
    document.getElementById("qrSupImg").src = qrSrc;
    document.getElementById("qrSupLinkInput").value = url;
    document.getElementById("qrSupOpenBtn").href = url;
    modal.classList.remove("hidden");
  };

  // ==================== TEMPLATE BAKU: LAPORAN KEADAAN KELAS & BRIEFING SUPERVISI (v8.0) ====================
  window.renderLaporanKeadaanKelasHtml = function (d, ctx) {
    d = d || {}; ctx = ctx || {};
    const sek = ctx.sekolah || {}, prof = ctx.profil || {};
    const profilSiswa = Array.isArray(d.catatan_siswa_prioritas) ? d.catatan_siswa_prioritas : [];
    const siswaRows = profilSiswa.map((s, i) => `<tr>
      <td style="text-align:center;">${i + 1}</td>
      <td><strong>${_escHtml(s.nama_atau_kelompok || "-")}</strong></td>
      <td>${_escHtml(s.kekuatan_potensi || "-")}</td>
      <td>${_escHtml(s.area_pendampingan || "-")}</td>
      <td>${_escHtml(s.strategi_saran || "-")}</td>
    </tr>`).join("") || `<tr><td colspan="5">Seluruh peserta didik berkembang dengan baik secara umum.</td></tr>`;

    return `<div class="doc-formatted">
      <div class="doc-h2">A. IDENTITAS LAPORAN KEADAAN KELAS</div>
      ${_renderIdentitasTable([
        ["Sekolah", sek.nama_sekolah || "-"],
        ["Kelas / Fase", `Kelas ${ctx.kelas || "-"} / Fase ${ctx.fase || "-"}`],
        ["Tahun Ajaran / Semester", `${sek.tahun_ajaran || "-"} / ${sek.semester || "-"}`],
        ["Penyusun (Wali Kelas)", prof.nama_lengkap || "-"],
        ["Tujuan Laporan", ctx.tujuanLaporan || "Laporan ke Kepala Sekolah"],
        ["Ringkasan Data Riil", `Siswa Aktif: ${ctx.totalSiswa || 0} (L: ${ctx.jmlL || 0}, P: ${ctx.jmlP || 0}) | Rata Kehadiran: ${ctx.pctHadir || 0}% | Rata Nilai: ${ctx.rataNilai || "-"}`]
      ])}

      <div class="doc-h2">B. GAMBARAN UMUM &amp; IKLIM BELAJAR KELAS</div>
      <p class="doc-p">${_escHtml(d.gambaran_umum || "-")}</p>

      <div class="doc-h2">C. CAPAIAN AKADEMIK &amp; KETERCAPAIAN KURIKULUM</div>
      <p class="doc-p">${_escHtml(d.capaian_akademik || "-")}</p>
      <div class="doc-h3">Kekuatan &amp; Potensi Kelas</div>
      ${_renderListHtml(d.kekuatan_kelas, false)}

      <div class="doc-h2">D. KEDISIPLINAN, KEHADIRAN &amp; KARAKTER SOSIAL-EMOSIONAL</div>
      <p class="doc-p">${_escHtml(d.kondisi_kedisiplinan_karakter || "-")}</p>

      <div class="doc-h2">E. PEMETAAN PENDAMPINGAN PESERTA DIDIK (KONSTRUKTIF)</div>
      <table class="doc-table">
        <thead><tr><th style="width:5%;">No</th><th style="width:18%;">Siswa / Kelompok</th><th style="width:24%;">Kekuatan &amp; Potensi</th><th style="width:25%;">Kebutuhan Pendampingan</th><th>Strategi yang Disarankan</th></tr></thead>
        <tbody>${siswaRows}</tbody>
      </table>

      <div class="doc-h2">F. REKOMENDASI &amp; TINDAK LANJUT (${_escHtml(ctx.tujuanLaporan || "")})</div>
      ${_renderListHtml(d.rekomendasi_tindak_lanjut, true)}
      <p class="doc-p"><strong>Pesan Penutup:</strong> ${_escHtml(d.pesan_penutup || "-")}</p>
    </div>`;
  };

  window.renderBriefingSupervisiHtml = function (d, ctx) {
    d = d || {}; ctx = ctx || {};
    const temuan = Array.isArray(d.sorotan_prioritas) ? d.sorotan_prioritas : [];
    const temuanRows = temuan.map((t, i) => `<tr>
      <td style="text-align:center;">${i + 1}</td>
      <td><strong>${_escHtml(t.aspek || "-")}</strong></td>
      <td>${_escHtml(t.temuan || "-")}</td>
      <td>${_escHtml(t.rekomendasi_pembinaan || "-")}</td>
    </tr>`).join("") || `<tr><td colspan="4">-</td></tr>`;

    return `<div class="doc-formatted">
      <div class="doc-h2">A. IDENTITAS BRIEFING EKSEKUTIF SUPERVISI</div>
      ${_renderIdentitasTable([
        ["Unit / Wilayah", ctx.unitNama || "-"],
        ["Disusun Untuk", ctx.pimpinan || "Kepala Sekolah / Pengawas"],
        ["Periode Analisis", ctx.periode || window.formatTanggalID(window.todayISO())],
        ["Ringkasan Data", ctx.ringkasanData || "-"]
      ])}

      <div class="doc-h2">B. RINGKASAN EKSEKUTIF</div>
      <p class="doc-p">${_escHtml(d.ringkasan_eksekutif || "-")}</p>

      <div class="doc-h2">C. ANALISIS KEHADIRAN, JURNAL &amp; CAPAIAN AKADEMIK</div>
      <p class="doc-p"><strong>1. Kehadiran &amp; Kedisiplinan:</strong> ${_escHtml(d.analisis_kehadiran || "-")}</p>
      <p class="doc-p"><strong>2. Kepatuhan Jurnal &amp; Kurikulum:</strong> ${_escHtml(d.analisis_jurnal_kurikulum || "-")}</p>
      <p class="doc-p"><strong>3. Capaian Akademik &amp; Deteksi Dini:</strong> ${_escHtml(d.analisis_akademik_deteksi || "-")}</p>

      <div class="doc-h2">D. SOROTAN PRIORITAS &amp; REKOMENDASI PEMBINAAN</div>
      <table class="doc-table">
        <thead><tr><th style="width:5%;">No</th><th style="width:20%;">Aspek / Unit</th><th style="width:35%;">Temuan Utama</th><th>Rekomendasi Pembinaan</th></tr></thead>
        <tbody>${temuanRows}</tbody>
      </table>

      <div class="doc-h2">E. AGENDA TINDAK LANJUT RAPAT DINAS</div>
      ${_renderListHtml(d.agenda_tindak_lanjut, true)}
    </div>`;
  };


  // ==================== v3.0: MULTIMODAL GEMINI (UPLOAD PDF/GAMBAR/DOCX -> JSON SOAL) ====================
  window.callGeminiMultimodalJson = async function (apiKey, systemInstruction, userPrompt, fileParts) {
    const key = String(apiKey || "").trim();
    if (!key) throw new Error("Gemini API Key belum ditempelkan di menu Pengaturan.");
    const model = await window.getActiveGeminiModel();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
    const parts = [];
    (fileParts || []).forEach(fp => {
      if (fp.inlineData) parts.push({ inlineData: fp.inlineData });
      else if (fp.text) parts.push({ text: fp.text });
    });
    parts.push({ text: (systemInstruction ? systemInstruction + "\n\n" : "") + userPrompt });

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 8192,
          responseMimeType: "application/json"
        }
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error("Gemini API gagal: " + (data?.error?.message || ("HTTP " + res.status)));
    const raw = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("").trim();
    if (!raw) throw new Error("Respons AI kosong. Coba ulangi.");
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    try { return JSON.parse(cleaned); }
    catch {
      const s = cleaned.indexOf("{"), eIdx = cleaned.lastIndexOf("}");
      if (s !== -1 && eIdx > s) return JSON.parse(cleaned.slice(s, eIdx + 1));
      throw new Error("Format JSON dari AI tidak terbaca. Coba klik Generate kembali.");
    }
  };

  // ==================== v3.0: UPLOAD GAMBAR SOAL CBT KE GOOGLE DRIVE VIA GAS ====================
  window.uploadGambarCbtKeDrive = async function ({ sekolah, base64DataUrl, fileName }) {
    const { data: sys } = await window.sb.from("pengaturan_sistem").select("drive_bridge_url, drive_root_folder_id").eq("id", 1).maybeSingle();
    if (!sys || !sys.drive_bridge_url || !sys.drive_root_folder_id) {
      // Fallback aman ke Base64 lokal jika Super Admin belum menyetel Google Drive Bridge
      return { url: base64DataUrl, pakaiDrive: false };
    }
    const commaIdx = base64DataUrl.indexOf(",");
    const base64Pure = commaIdx >= 0 ? base64DataUrl.slice(commaIdx + 1) : base64DataUrl;
    const mimeMatch = base64DataUrl.match(/^data:([^;]+);/);
    const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";

    const res = await fetch(sys.drive_bridge_url, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "upload_cbt_image",
        rootFolderId: sys.drive_root_folder_id,
        namaSekolah: sekolah?.nama_sekolah || "Sekolah",
        fileName: fileName || ("cbt_img_" + Date.now() + ".jpg"),
        mimeType,
        base64Data: base64Pure
      })
    });
    const json = await res.json();
    if (!json || !json.sukses) throw new Error(json?.pesan || "Gagal upload gambar ke Google Drive.");
    return { url: json.directUrl || json.webUrl, fileId: json.fileId, pakaiDrive: true };
  };


  // ============================================================================
  // v3.1: GOOGLE DRIVE OAUTH 2.0 PER PENGGUNA (GURU, ADMIN SEKOLAH, SUPER ADMIN)
  // Menggunakan Google Identity Services (GIS) -> Langsung ke Drive pribadi user
  // Jika belum terhubung OAuth, fitur inti tetap jalan, hanya arsip Drive yg mati
  // ============================================================================
  const OAUTH_SS_KEY = "sapa_gdrive_oauth_v31";
  let _gisLoaded = false;
  let _cachedClientId = null;

  function _loadGisScript() {
    if (_gisLoaded && window.google && window.google.accounts && window.google.accounts.oauth2) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      if (existing) {
        if (window.google?.accounts?.oauth2) { _gisLoaded = true; return resolve(); }
        existing.addEventListener("load", () => { _gisLoaded = true; resolve(); });
        existing.addEventListener("error", () => reject(new Error("Gagal memuat Google Identity Services (cek koneksi internet).")));
        return;
      }
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true; s.defer = true;
      s.onload = () => { _gisLoaded = true; resolve(); };
      s.onerror = () => reject(new Error("Gagal memuat Google Identity Services (cek koneksi internet)."));
      document.head.appendChild(s);
    });
  }

  async function _getOAuthClientId() {
    if (_cachedClientId) return _cachedClientId;
    const fromCfg = String(window.APP_CONFIG?.GOOGLE_OAUTH_CLIENT_ID || "").trim();
    if (fromCfg) { _cachedClientId = fromCfg; return fromCfg; }
    try {
      const { data } = await window.sb.rpc("get_pengaturan_publik");
      const cid = String(data?.google_oauth_client_id || "").trim();
      if (cid) { _cachedClientId = cid; return cid; }
    } catch {}
    return "";
  }

  function _getStoredOAuth() {
    try {
      const raw = sessionStorage.getItem(OAUTH_SS_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || !obj.access_token || Date.now() > (obj.expires_at || 0)) {
        sessionStorage.removeItem(OAUTH_SS_KEY);
        return null;
      }
      return obj;
    } catch { return null; }
  }

  let _persistentDriveState = { checked: false, connected: false, email: "", persistentReady: false };

  async function _callGdriveApi(subPath, method = "POST") {
    const tk = localStorage.getItem("sapa_siswa_jwt_v3") || "";
    const headers = { "Content-Type": "application/json" };
    if (tk) headers["Authorization"] = "Bearer " + tk;
    const base = (window.APP_CONFIG?.API_BASE_URL && window.APP_CONFIG.API_BASE_URL !== "AUTO")
      ? window.APP_CONFIG.API_BASE_URL.replace(/\/$/, "") : "";
    const res = await fetch(`${base}/api/gdrive/${subPath}`, {
      method, headers, body: method === "POST" ? "{}" : undefined
    });
    return await res.json().catch(() => ({ ok: false, error: "Respons server Drive tidak valid." }));
  }

  async function _ensureFreshAccessToken() {
    const st = _getStoredOAuth();
    if (st && st.access_token) return st.access_token;
    const r = await _callGdriveApi("token", "POST");
    if (r && r.ok && r.access_token) {
      const expiresAt = Date.now() + ((Number(r.expires_in) || 3500) - 90) * 1000;
      sessionStorage.setItem(OAUTH_SS_KEY, JSON.stringify({
        access_token: r.access_token, expires_at: expiresAt, email: r.email || "Drive Aktif"
      }));
      _persistentDriveState.connected = true;
      _persistentDriveState.email = r.email || "Drive Aktif";
      return r.access_token;
    }
    if (r && r.revoked) {
      _persistentDriveState.connected = false;
      _persistentDriveState.email = "";
      sessionStorage.removeItem(OAUTH_SS_KEY);
      window.GDriveOAuth.syncUi();
      throw new Error(r.error || "Izin Google Drive dicabut. Silakan hubungkan kembali.");
    }
    throw new Error("Google Drive belum terhubung. Klik tombol 'Hubungkan Drive' di kanan atas terlebih dahulu.");
  }

  async function _driveFetch(url, opts = {}) {
    let token = await _ensureFreshAccessToken();
    const doReq = (tk) => fetch(url, Object.assign({}, opts, {
      headers: Object.assign({ "Authorization": "Bearer " + tk }, opts.headers || {})
    }));
    let res = await doReq(token);
    if (res.status === 401) {
      sessionStorage.removeItem(OAUTH_SS_KEY);
      try {
        token = await _ensureFreshAccessToken();
        res = await doReq(token);
      } catch {
        window.GDriveOAuth.syncUi();
        throw new Error("Sesi Google Drive kedaluwarsa. Klik 'Hubungkan Drive' kembali.");
      }
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error("Google Drive API Error (" + res.status + "): " + txt.slice(0, 180));
    }
    return res;
  }

  async function _findOrCreateDriveFolder(name, parentId = null) {
    const safe = String(name || "SAPA SISWA").replace(/'/g, "\\'").replace(/[\\/:*?"<>|]/g, "_").trim() || "Folder";
    let q = `mimeType='application/vnd.google-apps.folder' and name='${safe}' and trashed=false`;
    if (parentId) q += ` and '${parentId}' in parents`;
    else q += ` and 'root' in parents`;

    const res = await _driveFetch("https://www.googleapis.com/drive/v3/files?fields=files(id,name,webViewLink)&q=" + encodeURIComponent(q));
    const json = await res.json();
    if (json.files && json.files.length > 0) return json.files[0];

    const meta = { name: safe, mimeType: "application/vnd.google-apps.folder" };
    if (parentId) meta.parents = [parentId];
    const cr = await _driveFetch("https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(meta)
    });
    return await cr.json();
  }

  async function _ensureFolderPath(pathArr) {
    let parentId = null;
    let lastFolder = null;
    for (const part of pathArr) {
      lastFolder = await _findOrCreateDriveFolder(part, parentId);
      parentId = lastFolder.id;
    }
    return lastFolder;
  }

  async function _uploadMultipartToDrive({ folderPathArr, fileName, sourceMime, targetMime, blob, makePublic = false }) {
    const folder = await _ensureFolderPath(folderPathArr);
    const meta = {
      name: String(fileName || ("SAPA_" + Date.now())).replace(/[\\/:*?"<>|]/g, "_"),
      parents: [folder.id]
    };
    if (targetMime) meta.mimeType = targetMime;

    const boundary = "-------sapaSiswaBoundary" + Date.now();
    const metaPart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${sourceMime}\r\n\r\n`;
    const closePart = `\r\n--${boundary}--`;
    const bodyBlob = new Blob([metaPart, blob, closePart], { type: `multipart/related; boundary=${boundary}` });

    const upRes = await _driveFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink", {
      method: "POST",
      body: bodyBlob
    });
    const uploaded = await upRes.json();

    if (makePublic && uploaded.id) {
      await _driveFetch(`https://www.googleapis.com/drive/v3/files/${uploaded.id}/permissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "reader", type: "anyone" })
      });
    }
    return {
      fileId: uploaded.id,
      fileName: uploaded.name,
      webUrl: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
      directUrl: `https://lh3.googleusercontent.com/d/${uploaded.id}`,
      folderUrl: folder.webViewLink || `https://drive.google.com/drive/folders/${folder.id}`,
      folderPath: folderPathArr.join(" / ")
    };
  }

  window.GDriveOAuth = {
    isConnected() { return !!(_persistentDriveState.connected || _getStoredOAuth()); },
    getAccountLabel() {
      if (_persistentDriveState.connected && _persistentDriveState.email) return _persistentDriveState.email;
      const st = _getStoredOAuth();
      return st ? (st.email || "Drive Aktif") : "";
    },
    async init() {
      const tk = localStorage.getItem("sapa_siswa_jwt_v3");
      if (!tk) { this.syncUi(); return; }
      try {
        const st = await _callGdriveApi("status", "POST");
        if (st && typeof st.connected === "boolean") {
          _persistentDriveState = {
            checked: true,
            connected: !!st.connected,
            email: st.email || "",
            persistentReady: !!st.persistent_ready
          };
        }
      } catch {}
      this.syncUi();
    },
    async connect() {
      const clientId = await _getOAuthClientId();
      if (!clientId) {
        alert("Google OAuth Client ID belum diatur oleh Super Admin.\nMinta Super Admin mengisinya di menu: Tampilan, Logo & Google Drive OAuth.");
        return false;
      }
      try {
        const startRes = await _callGdriveApi("start", "POST");
        if (startRes && startRes.ok && startRes.auth_url) {
          return await new Promise((resolve) => {
            const w = 520, h = 640;
            const left = Math.max(0, Math.round((screen.width - w) / 2));
            const top = Math.max(0, Math.round((screen.height - h) / 2));
            const pop = window.open(startRes.auth_url, "sapa_gdrive_oauth", `width=${w},height=${h},left=${left},top=${top}`);
            if (!pop) {
              alert("Pop-up diblokir oleh browser. Izinkan pop-up untuk situs ini lalu klik Hubungkan Drive kembali.");
              return resolve(false);
            }
            const onMsg = (ev) => {
              if (!ev.data || ev.data.type !== "SAPA_GDRIVE_OAUTH_RESULT") return;
              window.removeEventListener("message", onMsg);
              if (ev.data.ok) {
                const expiresAt = Date.now() + ((Number(ev.data.expires_in) || 3500) - 90) * 1000;
                if (ev.data.access_token) {
                  sessionStorage.setItem(OAUTH_SS_KEY, JSON.stringify({
                    access_token: ev.data.access_token, expires_at: expiresAt, email: ev.data.email || "Drive Aktif"
                  }));
                }
                _persistentDriveState.connected = true;
                _persistentDriveState.email = ev.data.email || "Drive Aktif";
                window.GDriveOAuth.syncUi();
                alert(`Google Drive (${_persistentDriveState.email}) tersambung PERMANEN ke akun Anda! Anda dapat berpindah HP/hari tanpa menghubungkan ulang.`);
                resolve(true);
              } else {
                alert("Gagal menghubungkan Google Drive: " + (ev.data.message || "Dibatalkan."));
                resolve(false);
              }
            };
            window.addEventListener("message", onMsg);
          });
        }
      } catch (e) { console.warn("Fallback GIS:", e); }

      await _loadGisScript();
      return await new Promise((resolve) => {
        const tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: "https://www.googleapis.com/auth/drive.file",
          callback: async (resp) => {
            if (resp.error || !resp.access_token) {
              alert("Gagal menghubungkan Google Drive: " + (resp.error || "Dibatalkan pengguna."));
              return resolve(false);
            }
            const expiresAt = Date.now() + ((Number(resp.expires_in) || 3500) - 90) * 1000;
            sessionStorage.setItem(OAUTH_SS_KEY, JSON.stringify({
              access_token: resp.access_token, expires_at: expiresAt, email: "Drive Sesi Ini"
            }));
            window.GDriveOAuth.syncUi();
            alert("Google Drive terhubung untuk sesi ini.\n(Tip Admin: Pasang GOOGLE_OAUTH_CLIENT_SECRET di Cloudflare Pages Secrets agar sambungan bersifat PERMANEN lintas HP/hari.)");
            resolve(true);
          }
        });
        tokenClient.requestAccessToken({ prompt: "select_account" });
      });
    },
    async disconnect() {
      try { await _callGdriveApi("disconnect", "POST"); } catch {}
      const st = _getStoredOAuth();
      if (st && window.google?.accounts?.oauth2?.revoke) {
        try { window.google.accounts.oauth2.revoke(st.access_token, () => {}); } catch {}
      }
      sessionStorage.removeItem(OAUTH_SS_KEY);
      _persistentDriveState.connected = false;
      _persistentDriveState.email = "";
      window.GDriveOAuth.syncUi();
    },
    async toggle() {
      if (this.isConnected()) {
        const lbl = this.getAccountLabel();
        if (confirm(`Google Drive saat ini tersambung ke: ${lbl}\n\nKlik OK jika ingin MELEPAS sambungan (misalnya untuk berpindah ke akun Google Drive lain).`)) {
          await this.disconnect();
          alert("Sambungan Google Drive telah dilepas. Klik 'Hubungkan Drive' lagi jika ingin menyambungkan ke akun Drive lain.");
        }
      } else {
        await this.connect();
      }
    },
    syncUi() {
      const connected = this.isConnected();
      const lbl = this.getAccountLabel();
      const shortLbl = lbl && lbl.includes("@") ? lbl.split("@")[0].slice(0, 14) : "Drive Aktif";
      document.querySelectorAll(".js-oauth-btn").forEach(btn => {
        btn.classList.toggle("connected", connected);
        btn.title = connected ? `Tersambung: ${lbl} (Klik untuk lepas / ganti Drive)` : "Hubungkan Google Drive permanen ke akun Anda";
        btn.innerHTML = connected
          ? `${_getIconSvg("cloud")} <span>${shortLbl} ✓</span>`
          : `${_getIconSvg("cloud")} <span>Hubungkan Drive</span>`;
      });
      document.querySelectorAll(".js-oauth-notice").forEach(el => el.classList.toggle("hidden", connected));
      document.querySelectorAll(".drive-oauth-only").forEach(el => {
        if (el.tagName === "LABEL") {
          el.style.opacity = connected ? "1" : "0.45";
          el.style.pointerEvents = connected ? "auto" : "none";
          el.title = connected ? "" : "Hubungkan Google Drive (OAuth) terlebih dahulu";
        } else {
          el.disabled = !connected;
          el.title = connected ? "" : "Hubungkan Google Drive (OAuth) terlebih dahulu";
        }
      });
    }
  };

  // OVERRIDE FUNGSI DRIVE -> LANGSUNG KE GOOGLE DRIVE OAUTH MASING-MASING USER
  window.simpanAdministrasiKeDrive = async function ({ sekolah, profil, kelompok, judul, kelas, mapel, materi, htmlDoc }) {
    if (!window.GDriveOAuth.isConnected()) {
      throw new Error("Google Drive belum terhubung! Klik tombol 'Hubungkan Drive' di kanan atas untuk mengaktifkan fitur pengarsipan ke Google Drive Anda.");
    }
    const fullHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
      body{font-family:'Times New Roman',serif;font-size:11pt;line-height:1.45;color:#000;}
      table{width:100%;border-collapse:collapse;margin:8px 0;}
      th,td{border:1px solid #000;padding:5px 7px;vertical-align:top;}
      th{background:#f1f5f9;font-weight:bold;}
      .kop-surat{text-align:center;border-bottom:3px double #000;padding-bottom:8px;margin-bottom:12px;}.kop-table,.kop-table td{border:none !important;background:transparent !important;}.kop-table{width:auto !important;margin:0 auto !important;}
      .print-title{text-align:center;font-weight:bold;font-size:13pt;margin:10px 0 12px;}
    </style></head><body>${htmlDoc || ""}</body></html>`;

    const uploaded = await _uploadMultipartToDrive({
      folderPathArr: ["SAPA SISWA", sekolah?.nama_sekolah || "Sekolah", profil?.nama_lengkap || "Pendidik", kelompok || "Administrasi"],
      fileName: judul,
      sourceMime: "text/html",
      targetMime: "application/vnd.google-apps.document",
      blob: new Blob([fullHtml], { type: "text/html;charset=utf-8" }),
      makePublic: true
    });

    const { error } = await window.sb.from("arsip_administrasi_guru").insert({
      sekolah_id: sekolah.id,
      guru_id: profil.id,
      kelompok, judul, kelas: kelas || "", mapel: mapel || "", materi: materi || "",
      drive_file_id: uploaded.fileId,
      drive_web_url: uploaded.webUrl,
      konten_cadangan: ""
    });
    if (error) throw error;
    return { driveFileId: uploaded.fileId, driveWebUrl: uploaded.webUrl, pakaiDrive: true };
  };

  window.hapusAdministrasiDariDrive = async function (arsipRow) {
    if (arsipRow.drive_file_id && window.GDriveOAuth.isConnected()) {
      try {
        await _driveFetch(`https://www.googleapis.com/drive/v3/files/${arsipRow.drive_file_id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trashed: true })
        });
      } catch (e) { console.warn("Skip trash Drive:", e); }
    }
    const { error } = await window.sb.from("arsip_administrasi_guru").delete().eq("id", arsipRow.id);
    if (error) throw error;
  };

  window.kirimBackupXlsxKeDrive = async function ({ sekolah, sheetsObj, tahunAjaran }) {
    if (!window.XLSX) throw new Error("Library Excel (SheetJS) belum termuat.");
    if (!window.GDriveOAuth.isConnected()) {
      throw new Error("Google Drive Anda belum terhubung! Klik tombol 'Hubungkan Drive' di bagian atas terlebih dahulu.");
    }
    const wb = window.XLSX.utils.book_new();
    Object.keys(sheetsObj).forEach(sheetName => {
      const rows = sheetsObj[sheetName] && sheetsObj[sheetName].length ? sheetsObj[sheetName] : [{ info: "Belum ada data" }];
      const ws = window.XLSX.utils.json_to_sheet(rows);
      window.XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
    });
    const arrBuf = window.XLSX.write(wb, { bookType: "xlsx", type: "array" });
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
    const taClean = String(tahunAjaran || "TA").replace(/[\/\s]+/g, "-");
    const safeName = String(sekolah?.nama_sekolah || sekolah?.npsn || "Sekolah").replace(/[\\/:*?"<>|\s]+/g, "_");
    const fileName = `BACKUP_${safeName}_${taClean}_${stamp}.xlsx`;

    const res = await _uploadMultipartToDrive({
      folderPathArr: ["SAPA SISWA", sekolah?.nama_sekolah || "Sekolah", "BACKUP_DATA_SEKOLAH"],
      fileName,
      sourceMime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      blob: new Blob([arrBuf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      makePublic: false
    });
    return { sukses: true, ...res };
  };

  window.uploadGambarCbtKeDrive = async function ({ sekolah, base64DataUrl, fileName }) {
    if (!window.GDriveOAuth.isConnected()) {
      throw new Error("Google Drive belum terhubung! Hubungkan Google Drive (OAuth) di kanan atas untuk mengunggah gambar soal CBT ke Drive Anda.");
    }
    const resFetch = await fetch(base64DataUrl);
    const imgBlob = await resFetch.blob();
    const up = await _uploadMultipartToDrive({
      folderPathArr: ["SAPA SISWA", sekolah?.nama_sekolah || "Sekolah", "CBT_GAMBAR_SOAL"],
      fileName: fileName || ("cbt_img_" + Date.now() + ".jpg"),
      sourceMime: imgBlob.type || "image/jpeg",
      blob: imgBlob,
      makePublic: true
    });
    return { url: up.directUrl, webUrl: up.webUrl, fileId: up.fileId, pakaiDrive: true };
  };
  window.uploadFotoBeritaKeDrive = async function ({ sekolah, base64DataUrl, fileName }) {
    if (!window.GDriveOAuth.isConnected()) {
      throw new Error("Google Drive belum terhubung! Klik 'Hubungkan Drive' di kanan atas untuk mengunggah foto sampul berita ke Drive Anda.");
    }
    const resFetch = await fetch(base64DataUrl);
    const imgBlob = await resFetch.blob();
    const up = await _uploadMultipartToDrive({
      folderPathArr: ["SAPA SISWA", sekolah?.nama_sekolah || "Global_Kecamatan", "BERITA_SEKOLAH"],
      fileName: fileName || ("berita_" + Date.now() + ".jpg"),
      sourceMime: imgBlob.type || "image/jpeg",
      blob: imgBlob,
      makePublic: true
    });
    return { url: up.directUrl, webUrl: up.webUrl, fileId: up.fileId };
  };


  // ============================================================================
  // v3.1: INLINE SVG ICON SYSTEM (OFFLINE-READY, CRISP LINE ICONS UNTUK SEMUA MENU)
  // ============================================================================
  const ICON_PATHS = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    check: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
    award: '<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    sparkles: '<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/>',
    laptop: '<rect x="2" y="4" width="20" height="12" rx="2"/><line x1="2" y1="20" x2="22" y2="20"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    school: '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1"/><circle cx="15" cy="10" r="1"/><circle cx="12" cy="15" r="1"/>',
    archive: '<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/>',
    cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M8 7h8"/><path d="M8 11h6"/>',
    chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>'
  };

  function _getIconSvg(name) {
    const p = ICON_PATHS[name] || ICON_PATHS.dashboard;
    return `<span class="menu-ico"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg></span>`;
  }

  function _pickMenuIconByText(text) {
    const t = String(text || "").toLowerCase();
    if (t.includes("dashboard") || t.includes("analitik") || t.includes("ringkasan")) return "dashboard";
    if (t.includes("pengawas")) return "eye";
    if (t.includes("cbt") || t.includes("ujian") || t.includes("sesi")) return "laptop";
    if (t.includes("bank soal")) return "archive";
    if (t.includes("editor")) return "edit";
    if (t.includes("siswa")) return "users";
    if (t.includes("presensi") || t.includes("absen")) return "check";
    if (t.includes("jurnal") || t.includes("supervisi")) return "book";
    if (t.includes("materi") || t.includes("struktur") || t.includes("kurikulum")) return "layers";
    if (t.includes("bk") || t.includes("catatan")) return "heart";
    if (t.includes("nilai") || t.includes("akademik") || t.includes("capaian")) return "award";
    if (t.includes("eskul") || t.includes("kokurikuler")) return "star";
    if (t.includes("administrasi") || t.includes("ai")) return "sparkles";
    if (t.includes("arsip") || t.includes("backup") || t.includes("reset")) return "folder";
    if (t.includes("kalender") || t.includes("libur")) return "calendar";
    if (t.includes("sekolah") || t.includes("identitas")) return "school";
    if (t.includes("admin") || t.includes("guru") || t.includes("pendidik") || t.includes("kepsek")) return "shield";
    if (t.includes("nfc") || t.includes("kartu")) return "card";
    if (t.includes("perpustakaan") || t.includes("ebook") || t.includes("e-book") || t.includes("literasi")) return "book";
    if (t.includes("berita") || t.includes("prestasi") || t.includes("redaksi")) return "news";
    if (t.includes("pengumuman")) return "bell";
    if (t.includes("tampilan") || t.includes("logo") || t.includes("drive")) return "palette";
    if (t.includes("pengaturan")) return "settings";
    return "chart";
  }

  window.decorateMenuIcons = function () {
    document.querySelectorAll(".sidebar .nav-item, .cbt-subtab-btn").forEach(btn => {
      if (btn.querySelector(".menu-ico")) return;
      const ico = _getIconSvg(_pickMenuIconByText(btn.textContent));
      const trailingBadges = [...btn.querySelectorAll(".news-unread-inline, .js-berita-balloon")];
      trailingBadges.forEach(b => b.remove());
      const labelHtml = btn.innerHTML.trim();
      btn.innerHTML = ico + `<span class="nav-label">${labelHtml}</span>`;
      trailingBadges.forEach(b => btn.appendChild(b));
    });
    if (window.GDriveOAuth) window.GDriveOAuth.syncUi();
  };


  // ============================================================================
  // v3.6.2: MOBILE DRAWER CLOSE HEADER (ANTI TUMPANG TINDIH DI PWA HP)
  // ============================================================================
  function _ensureMobileSidebarHeader() {
    const sb = document.querySelector(".sidebar");
    if (!sb || sb.querySelector(".mobile-drawer-head")) return;
    const hdr = document.createElement("div");
    hdr.className = "mobile-drawer-head";
    hdr.innerHTML = `<span style="font-weight:800;font-size:14px;color:#09090b;">Menu Navigasi</span><button type="button" class="mobile-drawer-close" aria-label="Tutup Menu" onclick="window.toggleMobileSidebar(true)">&times;</button>`;
    sb.insertBefore(hdr, sb.firstChild);
  }

  document.addEventListener("DOMContentLoaded", () => {
    _ensureMobileSidebarHeader();
    window.decorateMenuIcons();
    if (window.GDriveOAuth) window.GDriveOAuth.init();
    if (window.getActiveGeminiModel) window.getActiveGeminiModel();
    if (window.initBeritaNotifBadge && !window.location.pathname.toLowerCase().includes("berita.html")) window.initBeritaNotifBadge();
  });


  // ============================================================================
  // v3.3: HELPER UPLOAD EXCEL KALENDER PENDIDIKAN & DOWNLOAD TEMPLATE (.XLSX)
  // ============================================================================
  function _excelDateToISO(val) {
    if (val === null || val === undefined || val === "") return "";
    if (val instanceof Date && !isNaN(val.getTime())) {
      const y = val.getFullYear();
      const m = String(val.getMonth() + 1).padStart(2, "0");
      const d = String(val.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
    if (typeof val === "number" && val > 25000 && val < 90000) {
      const utcMs = Math.round((val - 25569) * 86400 * 1000);
      const dt = new Date(utcMs);
      if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
    }
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const m1 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m1) return `${m1[3]}-${m1[2].padStart(2, "0")}-${m1[1].padStart(2, "0")}`;
    const m2 = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (m2) return `${m2[1]}-${m2[2].padStart(2, "0")}-${m2[3].padStart(2, "0")}`;
    return "";
  }

  function _normKalKategori(raw) {
    const s = String(raw || "").trim();
    const low = s.toLowerCase();
    if (!low) return "Kegiatan Sekolah";
    if (low.includes("libur") && (low.includes("semester") || low.includes("ajaran") || low.includes("ramadhan") || low.includes("puasa"))) return "Libur Semester";
    if (low.includes("libur") || low.includes("cuti")) return "Libur Nasional";
    if (low.includes("ujian") || low.includes("asesmen") || low.includes("pts") || low.includes("pas") || low.includes("sts") || low.includes("sas") || low.includes("pat")) return "Asesmen / Ujian";
    if (low.includes("rapor")) return "Pembagian Rapor";
    if (low.includes("rapat") || low.includes("internal") || low.includes("supervisi")) return "Rapat / Internal";
    if (low.includes("efektif") || low.includes("kbm") || low.includes("masuk")) return "Hari Efektif";
    return s;
  }

  window.downloadTemplateKalenderXlsx = function () {
    const rows = [
      { tanggal_mulai: "2026-07-13", tanggal_selesai: "2026-07-15", kategori: "Kegiatan Sekolah", judul: "MPLS Siswa Baru", keterangan: "Seluruh kelas" },
      { tanggal_mulai: "2026-07-16", tanggal_selesai: "2026-07-16", kategori: "Hari Efektif", judul: "Hari Pertama KBM Efektif", keterangan: "Semester Ganjil" },
      { tanggal_mulai: "2026-08-17", tanggal_selesai: "2026-08-17", kategori: "Libur Nasional", judul: "HUT Kemerdekaan RI", keterangan: "Otomatis masuk Hari Libur Absensi" },
      { tanggal_mulai: "2026-09-21", tanggal_selesai: "2026-09-26", kategori: "Asesmen / Ujian", judul: "PTS / STS Ganjil", keterangan: "CBT & Tertulis" },
      { tanggal_mulai: "2026-10-10", tanggal_selesai: "2026-10-10", kategori: "Rapat / Internal", judul: "Rapat Dewan Guru & Supervisi", keterangan: "Internal sekolah" },
      { tanggal_mulai: "2026-12-18", tanggal_selesai: "2026-12-18", kategori: "Pembagian Rapor", judul: "Pembagian Rapor Semester Ganjil", keterangan: "Diambil orang tua/wali" },
      { tanggal_mulai: "2026-12-21", tanggal_selesai: "2027-01-02", kategori: "Libur Semester", judul: "Libur Akhir Semester Ganjil", keterangan: "Otomatis masuk Hari Libur Absensi" }
    ];
    window.exportToXlsx("Template_Kalender_Pendidikan_SAPA_SISWA.xlsx", { Kalender_Pendidikan: rows });
  };

  window.parseKalenderExcelFile = async function (file) {
    if (!file) throw new Error("Pilih file Excel (.xlsx / .xls / .csv) terlebih dahulu.");
    if (!window.XLSX) throw new Error("Library pembaca Excel (SheetJS) belum termuat.");
    const buf = await file.arrayBuffer();
    const wb = window.XLSX.read(buf, { type: "array", cellDates: true });
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const raw = window.XLSX.utils.sheet_to_json(firstSheet, { defval: "" });
    if (!raw.length) throw new Error("File Excel kosong atau tidak memiliki baris data.");

    const getField = (obj, keys) => {
      const map = {};
      Object.keys(obj).forEach(k => { map[String(k).toLowerCase().replace(/[^a-z0-9]/g, "")] = obj[k]; });
      for (const k of keys) {
        if (map[k] !== undefined && map[k] !== "") return map[k];
      }
      return "";
    };

    const parsed = [];
    for (const row of raw) {
      const mulai = _excelDateToISO(getField(row, ["tanggalmulai", "tglmulai", "mulai", "tanggal", "tgl", "startdate"]));
      const selesaiRaw = _excelDateToISO(getField(row, ["tanggalselesai", "tglselesai", "selesai", "akhir", "enddate"]));
      const judul = String(getField(row, ["judul", "agenda", "judulagenda", "kegiatan", "namaagenda", "event"]) || "").trim();
      const katRaw = getField(row, ["kategori", "jenis", "tipe", "category"]);
      const ket = String(getField(row, ["keterangan", "catatan", "deskripsi", "notes"]) || "").trim();
      if (!mulai || !judul) continue;
      const selesai = (selesaiRaw && selesaiRaw >= mulai) ? selesaiRaw : mulai;
      parsed.push({
        tanggal_mulai: mulai,
        tanggal_selesai: selesai,
        kategori: _normKalKategori(katRaw),
        judul,
        keterangan: ket
      });
    }
    if (!parsed.length) {
      throw new Error("Tidak ditemukan baris kalender valid. Pastikan kolom tanggal_mulai (YYYY-MM-DD) dan judul terisi.");
    }
    return parsed;
  };


  // ============================================================================
  // v3.6: BUG FIX ALIASES + HELPER JENJANG EKSKLUSIF (SD vs SMP) & PARSER ROMBEL
  // ============================================================================
  window.requireAuth = window.requireAuthRole;
  window.closeMobileSidebar = function () {
    if (typeof window.toggleMobileSidebar === "function") window.toggleMobileSidebar(true);
  };

  window.parseRombelList = function (str) {
    const out = [];
    String(str || "").split(/[,;]+/).map(x => x.trim().toUpperCase()).filter(Boolean).forEach(r => {
      if (!out.includes(r)) out.push(r);
    });
    return out;
  };

  window.getJenjangMeta = function (sekolah) {
    const isSD = String(sekolah?.jenjang || "SMP").toUpperCase() === "SD";
    return {
      isSD,
      code: isSD ? "SD" : "SMP",
      label: isSD ? "SD" : "SMP",
      labelLengkap: isSD ? "Sekolah Dasar (SD)" : "Sekolah Menengah Pertama (SMP)",
      grades: isSD ? ["1", "2", "3", "4", "5", "6"] : ["7", "8", "9"],
      sampleKelas1: isSD ? "3A" : "7A",
      sampleKelas2: isSD ? "4A" : "8A",
      sampleLulus: isSD ? "6A" : "9A",
      sampleRombelInput: isSD ? "1, 2, 3, 4A, 4B, 5, 6" : "7A, 7B, 8A, 8B, 9A, 9B",
      sampleRombelPair: isSD ? "1, 2, 3" : "7A, 7B",
      sampleMapel: isSD ? "PJOK, Bahasa Inggris" : "Matematika, IPA",
      sampleNisn: isSD ? "0031234501" : "0081234501",
      presensiHarianLabel: isSD ? "Presensi Harian (Wali Kelas)" : "Presensi Harian",
      defaultMapel: isSD
        ? ["Pendidikan Pancasila", "Bahasa Indonesia", "Matematika", "IPAS", "Seni Budaya", "Bahasa Inggris", "PJOK", "Pendidikan Agama Islam"]
        : ["Pendidikan Pancasila", "Bahasa Indonesia", "Matematika", "Ilmu Pengetahuan Alam (IPA)", "Ilmu Pengetahuan Sosial (IPS)", "Informatika", "Seni Budaya", "Bahasa Inggris", "PJOK", "Pendidikan Agama Islam"],
      faseForGrade(gradeVal) {
        const g = parseInt(String(gradeVal || "").match(/\d+/)?.[0] || (isSD ? "3" : "7"), 10);
        if (isSD) {
          if (g <= 2) return "Fase A";
          if (g <= 4) return "Fase B";
          return "Fase C";
        }
        return "Fase D";
      }
    };
  };


  // ============================================================================
  // v3.8: GENERATOR BERITA OTOMATIS BERBANTUAN GEMINI AI (HUMAS / ADMIN / SUPERADMIN)
  // ============================================================================
  window.generateBeritaOtomatisAI = async function ({ apiKey, catatan, kategori, gaya, namaSekolah, visibilitas }) {
    const key = String(apiKey || "").trim();
    if (!key) throw new Error("Gemini API Key belum diisi. Simpan API Key di menu Pengaturan Akun terlebih dahulu.");
    const raw = String(catatan || "").trim();
    if (!raw || raw.length < 10) throw new Error("Tuliskan minimal 1-2 kalimat poin atau fakta kejadian agar AI dapat menyusun berita yang informatif.");

    const gayaMap = {
      formal: "jurnalistik resmi, informatif, objektif, dan profesional layaknya media pendidikan nasional",
      inspiratif: "inspiratif, hangat, membanggakan, ramah dibaca orang tua dan masyarakat, namun tetap faktual",
      padat: "ringkas, padat, lugas, dan langsung ke inti informasi penting (5W+1H)"
    };
    const gayaDesc = gayaMap[gaya] || gayaMap.formal;
    const cakupan = visibilitas === "internal"
      ? `Berita Internal khusus warga sekolah (${namaSekolah || "Sekolah"})`
      : "Berita Global Publik Portal SAPA SISWA";

    const sys = `Anda adalah jurnalis pendidikan profesional dan redaktur portal berita SAPA SISWA.
Tugas Anda mengubah catatan fakta singkat menjadi berita yang sangat informatif, terstruktur (mengikuti kaidah 5W+1H: Apa, Siapa, Kapan, Di mana, Mengapa, Bagaimana), bebas typo, tanpa mengarang fakta palsu di luar catatan, dan menggunakan gaya bahasa ${gayaDesc}.
WAJIB kembalikan HANYA JSON murni valid tanpa markdown di luar JSON.`;

    const prompt = `Susun draf berita siap tayang untuk ${cakupan}.
Kategori: ${kategori || "Kegiatan Sekolah"}
Catatan / Fakta Lapangan dari Penulis:
---
${raw}
---

Kembalikan HANYA JSON valid dengan struktur PERSIS:
{
  "judul": "string (judul berita menarik, informatif, maksimal 110 karakter)",
  "ringkasan": "string (ringkasan 1-2 kalimat padat untuk pratinjau kartu, maksimal 190 karakter)",
  "isi": "string (artikel berita utuh 3 hingga 5 paragraf rapi dipisahkan baris kosong \\n\\n, informatif, mengalir enak dibaca, tanpa simbol markdown ** atau #)",
  "nama_siswa_prestasi": "string (isi jika kategori Prestasi Siswa dan nama siswa/tim disebut di catatan, selain itu string kosong)",
  "nama_lomba": "string (isi jika nama lomba/kejuaraan disebut di catatan, selain itu string kosong)",
  "tingkat_prestasi": "string (pilih salah satu: '', 'Sekolah', 'Kecamatan', 'Kabupaten / Kota', 'Provinsi', 'Nasional' sesuai catatan)"
}`;
    return await window.callGeminiJsonClient(key, sys, prompt);
  };


  // ============================================================================
  // v3.9: GALERI MULTI-FOTO BERITA (1, 2, ATAU 3 FOTO) & BALON NOTIFIKASI BERITA BARU
  // ============================================================================
  window.getBeritaFotoList = function (beritaObj) {
    if (!beritaObj) return [];
    let arr = [];
    if (Array.isArray(beritaObj.foto_urls)) {
      arr = beritaObj.foto_urls.map(u => String(u || "").trim()).filter(Boolean);
    } else if (typeof beritaObj.foto_urls === "string" && beritaObj.foto_urls.trim().startsWith("[")) {
      try {
        const parsed = JSON.parse(beritaObj.foto_urls);
        if (Array.isArray(parsed)) arr = parsed.map(u => String(u || "").trim()).filter(Boolean);
      } catch {}
    }
    if (!arr.length && beritaObj.foto_url && String(beritaObj.foto_url).trim()) {
      arr = [String(beritaObj.foto_url).trim()];
    }
    return arr.slice(0, 3).map(u => window.normalizeDriveImageUrl ? window.normalizeDriveImageUrl(u) : u).filter(Boolean);
  };

  window.renderBeritaGalleryHtml = function (fotoUrls, judul = "", onClickFn = "") {
    const list = (Array.isArray(fotoUrls) ? fotoUrls : []).map(u => String(u || "").trim()).filter(Boolean).slice(0, 3);
    if (!list.length) return "";
    const esc = (s) => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
    const cls = list.length === 1 ? "news-gallery-1" : (list.length === 2 ? "news-gallery-2" : "news-gallery-3");
    const imgs = list.map((u, idx) => {
      const clickAttr = onClickFn ? ` onclick="${onClickFn}(${idx})"` : "";
      return `<div class="news-gallery-item${idx === 0 && list.length === 3 ? ' featured' : ''}"${clickAttr}>
        <img src="${esc(u)}" alt="${esc(judul || 'Foto Berita')} (${idx + 1})" loading="lazy" />
      </div>`;
    }).join("");
    return `<div class="news-gallery ${cls}">${imgs}</div>`;
  };

  window._SAPA_BERITA_NOTIF = { scopeKey: "publik", latestAt: "", unreadCount: 0 };

  function _getOrtuCredsForNotif() {
    try {
      const raw = localStorage.getItem("ortu_session") || sessionStorage.getItem("ortu_session");
      if (!raw) return {};
      const obj = JSON.parse(raw);
      if (obj && obj.nisn && obj.pin) return { p_ortu_nisn: obj.nisn, p_ortu_pin: obj.pin };
    } catch {}
    return {};
  }

  window.applyBeritaNotifUi = function (unreadCount) {
    const cnt = Math.max(0, Number(unreadCount) || 0);
    const hasNew = cnt > 0;
    const label = cnt > 9 ? "9+" : String(cnt);

    document.querySelectorAll(".js-berita-balloon").forEach(el => {
      el.textContent = label;
      el.classList.toggle("hidden", !hasNew);
    });
    document.querySelectorAll(".js-berita-dot").forEach(el => {
      el.classList.toggle("hidden", !hasNew);
    });

    const hasSidebarNews = !!document.querySelector(".sidebar .js-berita-balloon, .sidebar .js-berita-dot");
    if (hasSidebarNews) {
      document.querySelectorAll(".menu-toggle-btn").forEach(btn => {
        btn.style.position = "relative";
        let d = btn.querySelector(".menu-news-dot");
        if (!d) {
          d = document.createElement("span");
          d.className = "news-unread-dot menu-news-dot hidden";
          btn.appendChild(d);
        }
        d.classList.toggle("hidden", !hasNew);
      });
    }
  };

  window.markBeritaAsSeen = function (latestAt, scopeKey) {
    const ts = String(latestAt || window._SAPA_BERITA_NOTIF.latestAt || new Date().toISOString());
    const sk = String(scopeKey || window._SAPA_BERITA_NOTIF.scopeKey || "publik");
    try {
      localStorage.setItem("sapa_berita_seen_" + sk, ts);
      localStorage.setItem("sapa_berita_seen_publik", ts);
    } catch {}
    window._SAPA_BERITA_NOTIF.unreadCount = 0;
    window.applyBeritaNotifUi(0);
  };

  window.initBeritaNotifBadge = async function () {
    if (!window.sb) return;
    const path = String(window.location.pathname || "").toLowerCase();
    if (path.includes("cbt.html") || path.includes("terms.html") || path.includes("privacy.html")) return;

    try {
      const ortuCreds = _getOrtuCredsForNotif();
      const cachedScope = (() => { try { return localStorage.getItem("sapa_berita_last_scope") || "publik"; } catch { return "publik"; } })();
      const lastSeenTry = (() => {
        try {
          return localStorage.getItem("sapa_berita_seen_" + cachedScope) || localStorage.getItem("sapa_berita_seen_publik") || "";
        } catch { return ""; }
      })();

      let { data } = await window.sb.rpc("get_berita_notif_meta", {
        ...ortuCreds,
        p_last_seen: lastSeenTry
      });
      if (!data) return;

      if (data.scope_key && data.scope_key !== cachedScope) {
        try { localStorage.setItem("sapa_berita_last_scope", data.scope_key); } catch {}
        const exactSeen = (() => { try { return localStorage.getItem("sapa_berita_seen_" + data.scope_key) || ""; } catch { return ""; } })();
        if (exactSeen !== lastSeenTry) {
          const r2 = await window.sb.rpc("get_berita_notif_meta", {
            ...ortuCreds,
            p_last_seen: exactSeen
          });
          if (r2 && r2.data) data = r2.data;
        }
      }

      window._SAPA_BERITA_NOTIF = {
        scopeKey: data.scope_key || "publik",
        latestAt: data.latest_at || "",
        unreadCount: Number(data.unread_count) || 0
      };
      window.applyBeritaNotifUi(window._SAPA_BERITA_NOTIF.unreadCount);
    } catch {}
  };


  // ============================================================================
  // v3.10: PERPUSTAKAAN DIGITAL E-BOOK PDF (DRIVE PARSER + RAK BUKU + IN-APP READER)
  // ============================================================================
  window.parseDrivePdfLinks = function (rawUrl) {
    const s = String(rawUrl || "").trim();
    if (!s) return { isDrive: false, fileId: "", previewUrl: "", viewUrl: "", autoCoverUrl: "" };
    let fid = "";
    const m1 = s.match(/\/file\/d\/([a-zA-Z0-9_-]{15,})/);
    const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
    if (m1) fid = m1[1];
    else if (m2) fid = m2[1];
    else if (/^[a-zA-Z0-9_-]{20,}$/.test(s)) fid = s;

    if (fid) {
      return {
        isDrive: true,
        fileId: fid,
        previewUrl: `https://drive.google.com/file/d/${fid}/preview`,
        viewUrl: `https://drive.google.com/file/d/${fid}/view?usp=sharing`,
        autoCoverUrl: `https://drive.google.com/thumbnail?id=${fid}&sz=w600`
      };
    }
    const isPdfDirect = /\.pdf(\?|$)/i.test(s);
    return {
      isDrive: false,
      fileId: "",
      previewUrl: isPdfDirect ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(s)}` : s,
      viewUrl: s,
      autoCoverUrl: ""
    };
  };

  window._EBOOK_STORE_MAP = {};

  window.renderEbookCardHtml = function (book) {
    if (!book) return "";
    window._EBOOK_STORE_MAP[book.id] = book;
    const esc = (v) => String(v ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
    const links = window.parseDrivePdfLinks(book.pdf_url);
    const coverSrc = String(book.cover_url || "").trim() || links.autoCoverUrl || "";
    const klsLbl = (!book.kelas_target || String(book.kelas_target).toUpperCase() === "SEMUA")
      ? `Semua Kelas${book.jenjang && book.jenjang !== "SEMUA" ? " " + book.jenjang : ""}`
      : `Kelas ${book.kelas_target}`;
    const audBadge = book.audiens === "guru"
      ? `<span class="badge" style="background:#18181b;color:#facc15;font-size:10px;">Khusus Guru</span>`
      : "";

    const fallbackHtml = `<div class="ebook-cover-fallback">
      <div class="ebook-spine-accent"></div>
      <div style="font-size:10px;letter-spacing:.7px;color:#facc15;font-weight:800;text-transform:uppercase;margin-bottom:6px;">${esc(book.kategori || "E-Book")}</div>
      <div style="font-size:14px;font-weight:900;color:#ffffff;line-height:1.3;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">${esc(book.judul)}</div>
      <div style="font-size:11px;color:#d4d4d8;margin-top:8px;">${esc(book.penulis || "Perpustakaan SAPA SISWA")}</div>
    </div>`;

    const coverHtml = coverSrc
      ? `<img src="${esc(coverSrc)}" alt="${esc(book.judul)}" class="ebook-cover-img" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" /><div class="ebook-cover-fallback" style="display:none;"><div class="ebook-spine-accent"></div><div style="font-size:10px;letter-spacing:.7px;color:#facc15;font-weight:800;text-transform:uppercase;margin-bottom:6px;">${esc(book.kategori || "E-Book")}</div><div style="font-size:14px;font-weight:900;color:#ffffff;line-height:1.3;">${esc(book.judul)}</div></div>`
      : fallbackHtml;

    return `<div class="ebook-card" onclick="window.bukaReaderEbookById('${esc(book.id)}')">
      <div class="ebook-cover-wrap">
        ${coverHtml}
        <span class="ebook-grade-pill">${esc(klsLbl)}</span>
      </div>
      <div class="ebook-body">
        <div class="flex" style="gap:4px;flex-wrap:wrap;margin-bottom:4px;">
          <span class="badge badge-yellow" style="font-size:10px;">${esc(book.kategori || "Buku")}</span>
          ${audBadge}
        </div>
        <div class="ebook-title">${esc(book.judul)}</div>
        <div class="ebook-author">${esc(book.penulis || "SAPA SISWA Digital Library")}</div>
        ${book.deskripsi ? `<div class="ebook-desc">${esc(book.deskripsi)}</div>` : ""}
        <div class="ebook-foot">
          <span style="font-size:11px;color:#64748b;">&#128065; ${Number(book.views || 0)}x dibaca</span>
          <span class="ebook-read-cta">Baca &rarr;</span>
        </div>
      </div>
    </div>`;
  };

  window.bukaReaderEbookById = function (id) {
    const b = window._EBOOK_STORE_MAP[id];
    if (!b) return;
    window.bukaReaderEbookModal(b);
  };

  window.bukaReaderEbookModal = function (book) {
    if (!book) return;
    const links = window.parseDrivePdfLinks(book.pdf_url);
    if (!links.previewUrl) return alert("Tautan PDF E-Book tidak valid.");

    let modal = document.getElementById("sapaEbookReaderModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "sapaEbookReaderModal";
      modal.className = "modal-backdrop ebook-reader-backdrop hidden";
      modal.innerHTML = `
        <div class="ebook-reader-box">
          <div class="ebook-reader-head">
            <div style="min-width:0;flex:1;">
              <div id="ebrTitle" style="font-weight:900;font-size:15px;color:#facc15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">-</div>
              <div id="ebrMeta" style="font-size:11.5px;color:#d4d4d8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">-</div>
            </div>
            <div class="flex" style="gap:6px;flex-shrink:0;">
              <a id="ebrOpenTab" href="#" target="_blank" rel="noopener" class="btn btn-yellow btn-sm">Buka / Unduh</a>
              <button type="button" class="btn btn-danger btn-sm" onclick="window.tutupReaderEbookModal()">Tutup</button>
            </div>
          </div>
          <div class="ebook-reader-body">
            <iframe id="ebrFrame" src="about:blank" class="ebook-reader-frame" allow="autoplay; fullscreen" allowfullscreen></iframe>
          </div>
        </div>`;
      modal.addEventListener("click", (ev) => {
        if (ev.target === modal) window.tutupReaderEbookModal();
      });
      document.body.appendChild(modal);
    }

    const klsLbl = (!book.kelas_target || String(book.kelas_target).toUpperCase() === "SEMUA") ? "Semua Kelas" : ("Kelas " + book.kelas_target);
    document.getElementById("ebrTitle").textContent = book.judul || "E-Book PDF";
    document.getElementById("ebrMeta").textContent = `${book.kategori || "E-Book"} • ${klsLbl}${book.penulis ? " • " + book.penulis : ""}`;
    document.getElementById("ebrOpenTab").href = links.viewUrl || book.pdf_url;
    document.getElementById("ebrFrame").src = links.previewUrl;
    modal.classList.remove("hidden");

    if (book.id && window.sb) {
      window.sb.rpc("catat_baca_ebook", { p_id: book.id }).catch(() => {});
    }
  };

  window.tutupReaderEbookModal = function () {
    const modal = document.getElementById("sapaEbookReaderModal");
    if (!modal) return;
    const fr = document.getElementById("ebrFrame");
    if (fr) fr.src = "about:blank";
    modal.classList.add("hidden");
  };


  // ============================================================================
  // v3.11: PERSISTENSI TAB SAAT REFRESH (URL HASH + SESSIONSTORAGE) & PORTAL BERITA DALAM TAB
  // ============================================================================
  window.TabPersist = {
    _storageKey(pageKey) {
      return "sapa_tab_" + String(pageKey || "app");
    },
    _subKey(pageKey, subName) {
      return "sapa_subtab_" + String(pageKey || "app") + "_" + String(subName || "sub");
    },
    _parseHash() {
      const raw = String(window.location.hash || "").replace(/^#/, "").trim();
      if (!raw) return { tab: "", params: {} };
      const qIdx = raw.indexOf("?");
      const tabPart = decodeURIComponent(qIdx >= 0 ? raw.slice(0, qIdx) : raw);
      const params = {};
      if (qIdx >= 0) {
        const sp = new URLSearchParams(raw.slice(qIdx + 1));
        sp.forEach((v, k) => { params[k] = v; });
      }
      return { tab: tabPart, params };
    },
    _writeHash(tabId, paramsObj) {
      if (!tabId) return;
      let h = "#" + encodeURIComponent(tabId);
      const cleanParams = {};
      if (paramsObj && typeof paramsObj === "object") {
        Object.keys(paramsObj).forEach(k => {
          const v = paramsObj[k];
          if (v !== undefined && v !== null && String(v).trim() !== "") cleanParams[k] = String(v).trim();
        });
      }
      const qs = new URLSearchParams(cleanParams).toString();
      if (qs) h += "?" + qs;
      try {
        if (window.location.hash !== h) {
          history.replaceState(null, "", window.location.pathname + window.location.search + h);
        }
      } catch {}
    },
    save(pageKey, tabId, opts = {}) {
      if (!tabId) return;
      try { sessionStorage.setItem(this._storageKey(pageKey), String(tabId)); } catch {}
      if (opts.updateHash !== false) {
        const cur = this._parseHash();
        const params = opts.replaceParams ? (opts.params || {}) : (cur.tab === tabId ? { ...cur.params, ...(opts.params || {}) } : (opts.params || {}));
        this._writeHash(tabId, params);
      }
    },
    getParam(key) {
      return this._parseHash().params[key] || "";
    },
    setParam(key, val) {
      const cur = this._parseHash();
      if (!cur.tab) return;
      const next = { ...cur.params };
      if (val === undefined || val === null || String(val).trim() === "") delete next[key];
      else next[key] = String(val).trim();
      this._writeHash(cur.tab, next);
    },
    saveSub(pageKey, subName, val) {
      try { sessionStorage.setItem(this._subKey(pageKey, subName), String(val || "")); } catch {}
    },
    getSub(pageKey, subName, fallback = "") {
      try { return sessionStorage.getItem(this._subKey(pageKey, subName)) || fallback; } catch { return fallback; }
    },
    clear(pageKey) {
      try {
        const pfx = "sapa_tab_" + String(pageKey || "app");
        const spfx = "sapa_subtab_" + String(pageKey || "app") + "_";
        Object.keys(sessionStorage).forEach(k => {
          if (k === pfx || k.startsWith(spfx)) sessionStorage.removeItem(k);
        });
      } catch {}
    },
    clearAllForPrefix(prefix) {
      try {
        const p = String(prefix || "");
        Object.keys(sessionStorage).forEach(k => {
          if (k.startsWith("sapa_tab_" + p) || k.startsWith("sapa_subtab_" + p)) sessionStorage.removeItem(k);
        });
      } catch {}
    },
    resolveInitial(pageKey, validTabIds, fallbackTabId) {
      const validSet = new Set((validTabIds || []).filter(Boolean));
      const h = this._parseHash().tab;
      if (h && validSet.has(h) && document.getElementById(h)) return h;
      let stored = "";
      try { stored = sessionStorage.getItem(this._storageKey(pageKey)) || ""; } catch {}
      if (stored && validSet.has(stored) && document.getElementById(stored)) return stored;
      return fallbackTabId;
    },
    findNavButton(tabId) {
      if (!tabId) return null;
      const byData = document.querySelector(`.nav-item[data-tab="${tabId}"], .ortu-tab-btn[data-tab="${tabId}"]`);
      if (byData) return byData;
      const all = document.querySelectorAll(".nav-item, .ortu-tab-btn");
      for (const btn of all) {
        const oc = btn.getAttribute("onclick") || "";
        if (oc.includes(`'${tabId}'`) || oc.includes(`"${tabId}"`)) return btn;
      }
      return null;
    },
    bindHashChange(switchFn) {
      if (window._sapaHashBound) return;
      window._sapaHashBound = true;
      window.addEventListener("hashchange", () => {
        const tab = this._parseHash().tab;
        if (tab && document.getElementById(tab)) switchFn(tab, this.findNavButton(tab));
      });
    }
  };

  window.SmartBerita = {
    _instances: {},
    _lbFotos: [],
    _lbIdx: 0,
    _esc(s) {
      return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    },
    _getOrtuCreds() {
      try {
        const raw = localStorage.getItem("ortu_session") || sessionStorage.getItem("ortu_session");
        if (!raw) return {};
        const obj = JSON.parse(raw);
        if (obj && obj.nisn && obj.pin) return { p_ortu_nisn: obj.nisn, p_ortu_pin: obj.pin };
      } catch {}
      return {};
    },
    _ensureLightbox() {
      let modal = document.getElementById("sapaSmartBeritaLb");
      if (modal) return modal;
      modal = document.createElement("div");
      modal.id = "sapaSmartBeritaLb";
      modal.className = "modal-backdrop hidden";
      modal.style.cssText = "background:rgba(9,9,11,0.92);z-index:260;";
      modal.innerHTML = `
        <div style="position:relative;max-width:94vw;max-height:90vh;display:flex;flex-direction:column;align-items:center;gap:10px;">
          <img id="sbLbImg" src="" alt="Foto Berita" style="max-width:92vw;max-height:76vh;object-fit:contain;border-radius:12px;border:2px solid #facc15;background:#09090b;" />
          <div class="flex" style="gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;">
            <button type="button" id="sbLbPrev" class="btn btn-yellow btn-sm" onclick="window.SmartBerita.lbMove(-1)">&larr; Sebelumnya</button>
            <span id="sbLbCount" class="badge badge-yellow">1 / 1</span>
            <button type="button" id="sbLbNext" class="btn btn-yellow btn-sm" onclick="window.SmartBerita.lbMove(1)">Berikutnya &rarr;</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="window.SmartBerita.lbClose()">Tutup</button>
          </div>
        </div>`;
      modal.addEventListener("click", (ev) => { if (ev.target === modal) window.SmartBerita.lbClose(); });
      document.body.appendChild(modal);
      return modal;
    },
    openLightbox(cid, idx) {
      const st = this._instances[cid];
      if (!st || !st.lbFotos || !st.lbFotos.length) return;
      this._lbFotos = st.lbFotos;
      this._lbIdx = Math.max(0, Math.min(this._lbFotos.length - 1, Number(idx) || 0));
      this._ensureLightbox().classList.remove("hidden");
      this._renderLb();
    },
    _renderLb() {
      const img = document.getElementById("sbLbImg");
      const cnt = document.getElementById("sbLbCount");
      const prev = document.getElementById("sbLbPrev");
      const next = document.getElementById("sbLbNext");
      if (img) img.src = this._lbFotos[this._lbIdx] || "";
      if (cnt) cnt.textContent = `${this._lbIdx + 1} / ${this._lbFotos.length}`;
      const multi = this._lbFotos.length > 1;
      if (prev) prev.classList.toggle("hidden", !multi);
      if (next) next.classList.toggle("hidden", !multi);
    },
    lbMove(step) {
      if (this._lbFotos.length <= 1) return;
      this._lbIdx = (this._lbIdx + step + this._lbFotos.length) % this._lbFotos.length;
      this._renderLb();
    },
    lbClose() {
      const m = document.getElementById("sapaSmartBeritaLb");
      if (m) m.classList.add("hidden");
    },
    mount(cid, opts = {}) {
      const root = document.getElementById(cid);
      if (!root) return;
      const esc = this._esc;
      const savedScope = (opts.pageKey && window.TabPersist) ? window.TabPersist.getSub(opts.pageKey, "br_scope", opts.defaultScope || "semua") : (opts.defaultScope || "semua");
      const savedArticle = opts.initialArticleId || ((opts.pageKey && window.TabPersist) ? (window.TabPersist.getParam("bid") || window.TabPersist.getSub(opts.pageKey, "br_id", "")) : "");

      const st = this._instances[cid] || {
        cid,
        pageKey: opts.pageKey || cid,
        scope: savedScope || "semua",
        mode: "publik",
        role: "publik",
        namaSekolah: "",
        defaultFontPx: 16,
        currentFontPx: Number(localStorage.getItem("sapa_reader_font_px")) || 0,
        align: localStorage.getItem("sapa_reader_align") || "justify",
        lbFotos: [],
        activeId: "",
        forcePublicOnly: !!opts.forcePublicOnly,
        onBackToApp: opts.onBackToApp || null,
        backLabel: opts.backLabel || ""
      };
      st.pageKey = opts.pageKey || st.pageKey;
      st.forcePublicOnly = !!opts.forcePublicOnly;
      st.onBackToApp = opts.onBackToApp || st.onBackToApp;
      st.backLabel = opts.backLabel || st.backLabel;
      this._instances[cid] = st;

      if (!root.dataset.sbMounted) {
        root.dataset.sbMounted = "1";
        root.innerHTML = `
          <div id="${cid}_detail" class="hidden">
            <div class="flex-between" style="margin-bottom:12px;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" onclick="window.SmartBerita.backToList('${esc(cid)}')">&larr; Kembali ke Daftar Berita</button>
              <div class="font-ctrl-group">
                <span style="font-size:12px;color:#475569;font-weight:700;">Ukuran Teks:</span>
                <button type="button" class="font-ctrl-btn" onclick="window.SmartBerita.changeFont('${esc(cid)}', -1)" title="Perkecil">A-</button>
                <span id="${cid}_fontLbl" class="badge badge-yellow" style="min-width:46px;text-align:center;">16px</span>
                <button type="button" class="font-ctrl-btn" onclick="window.SmartBerita.changeFont('${esc(cid)}', 1)" title="Perbesar">A+</button>
                <button type="button" class="font-ctrl-btn" onclick="window.SmartBerita.resetFont('${esc(cid)}')">Reset</button>
                <button type="button" id="${cid}_alignBtn" class="font-ctrl-btn" onclick="window.SmartBerita.toggleAlign('${esc(cid)}')">Rata Kanan-Kiri</button>
              </div>
            </div>
            <article id="${cid}_detailCard" class="card" style="padding:0;overflow:hidden;"></article>
          </div>

          <div id="${cid}_listWrap">
            <div class="card" style="border-left:5px solid #facc15;">
              <div class="card-header">
                <div style="min-width:0;flex:1;">
                  <div id="${cid}_title" class="card-title">Berita Global &amp; Internal Sekolah</div>
                  <div id="${cid}_desc" style="font-size:12.5px;color:#64748b;margin-top:2px;">Memuat kabar &amp; prestasi terbaru...</div>
                </div>
                <div class="flex" style="gap:8px;flex-wrap:wrap;align-items:center;">
                  <div id="${cid}_scopeTabs" class="news-scope-tabs hidden">
                    <button type="button" class="news-scope-btn active" data-scope="semua" onclick="window.SmartBerita.setScope('${esc(cid)}', 'semua')">Semua</button>
                    <button type="button" class="news-scope-btn" data-scope="global" onclick="window.SmartBerita.setScope('${esc(cid)}', 'global')">Berita Global</button>
                    <button type="button" class="news-scope-btn" data-scope="internal" onclick="window.SmartBerita.setScope('${esc(cid)}', 'internal')">Internal Sekolah</button>
                  </div>
                  ${st.backLabel ? `<button type="button" class="btn btn-outline btn-sm" onclick="window.SmartBerita.exitApp('${esc(cid)}')">&larr; ${esc(st.backLabel)}</button>` : ""}
                </div>
              </div>
              <div class="grid-3" style="align-items:end;">
                <div class="form-group" style="margin:0;">
                  <label>Kategori Berita</label>
                  <select id="${cid}_kat" class="input" onchange="window.SmartBerita.loadList('${esc(cid)}')">
                    <option value="">Semua Kategori</option>
                    <option value="Prestasi Siswa">Prestasi Siswa</option>
                    <option value="Kegiatan Sekolah">Kegiatan Sekolah</option>
                    <option value="Pengumuman Umum">Pengumuman Umum</option>
                    <option value="Artikel Edukasi">Artikel Edukasi</option>
                  </select>
                </div>
                <div class="form-group" style="margin:0;">
                  <label>Cari Berita / Siswa / Lomba</label>
                  <input id="${cid}_q" class="input" placeholder="Ketik kata kunci..." onkeydown="if(event.key==='Enter') window.SmartBerita.loadList('${esc(cid)}');" />
                </div>
                <div class="flex" style="gap:6px;">
                  <button type="button" class="btn btn-yellow" style="flex:1;" onclick="window.SmartBerita.loadList('${esc(cid)}')">Tampilkan</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="window.SmartBerita.loadList('${esc(cid)}')" title="Muat Ulang">&#8635;</button>
                </div>
              </div>
            </div>
            <div id="${cid}_grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:16px;"></div>
          </div>`;
      }

      if (savedArticle) {
        this.openArticle(cid, savedArticle);
      } else {
        this.loadList(cid);
      }
    },
    exitApp(cid) {
      const st = this._instances[cid];
      if (st && typeof st.onBackToApp === "function") st.onBackToApp();
    },
    _syncScopeButtons(cid) {
      const st = this._instances[cid];
      if (!st) return;
      document.querySelectorAll(`#${cid}_scopeTabs .news-scope-btn`).forEach(btn => {
        btn.classList.toggle("active", btn.getAttribute("data-scope") === st.scope);
      });
    },
    setScope(cid, scope) {
      const st = this._instances[cid];
      if (!st) return;
      st.scope = scope;
      if (window.TabPersist) window.TabPersist.saveSub(st.pageKey, "br_scope", scope);
      this._syncScopeButtons(cid);
      this.loadList(cid);
    },
    _applyMeta(cid, data) {
      const st = this._instances[cid];
      if (!st || !data) return;
      st.mode = st.forcePublicOnly ? "publik" : (data.mode || "publik");
      st.role = data.role || "publik";
      st.namaSekolah = data.nama_sekolah || "";
      const tabs = document.getElementById(`${cid}_scopeTabs`);
      const titleEl = document.getElementById(`${cid}_title`);
      const descEl = document.getElementById(`${cid}_desc`);

      if (st.mode === "warga_sekolah") {
        tabs?.classList.remove("hidden");
        if (titleEl) titleEl.textContent = "Berita Global & Internal — " + (st.namaSekolah || "Sekolah Anda");
        if (descEl) descEl.textContent = "Tetap di dalam aplikasi: menampilkan berita global dan berita internal khusus " + (st.namaSekolah || "sekolah Anda") + ".";
      } else if (st.mode === "superadmin") {
        tabs?.classList.remove("hidden");
        if (titleEl) titleEl.textContent = "Semua Berita Global & Internal";
        if (descEl) descEl.textContent = "Mode Super Admin: dapat membaca seluruh berita global maupun internal sekolah.";
      } else {
        tabs?.classList.add("hidden");
        if (titleEl) titleEl.textContent = "Berita Global & Prestasi Peserta Didik";
        if (descEl) descEl.textContent = st.forcePublicOnly
          ? "Menampilkan berita global dan prestasi terkini. Login untuk melihat berita internal sekolah Anda."
          : "Menampilkan berita global & prestasi terkini SAPA SISWA.";
      }
      this._syncScopeButtons(cid);
    },
    _applyTypo(cid) {
      const st = this._instances[cid];
      if (!st) return;
      const px = st.currentFontPx || st.defaultFontPx || 16;
      const bodyEl = document.getElementById(`${cid}_articleBody`);
      const lbl = document.getElementById(`${cid}_fontLbl`);
      const alignBtn = document.getElementById(`${cid}_alignBtn`);
      if (bodyEl) {
        bodyEl.style.fontSize = px + "px";
        bodyEl.style.textAlign = st.align === "justify" ? "justify" : "left";
      }
      if (lbl) lbl.textContent = px + "px";
      if (alignBtn) {
        alignBtn.textContent = st.align === "justify" ? "Rata Kanan-Kiri ✓" : "Rata Kiri";
        alignBtn.classList.toggle("active", st.align === "justify");
      }
    },
    changeFont(cid, delta) {
      const st = this._instances[cid];
      if (!st) return;
      const base = st.currentFontPx || st.defaultFontPx || 16;
      st.currentFontPx = Math.min(24, Math.max(13, base + delta));
      try { localStorage.setItem("sapa_reader_font_px", String(st.currentFontPx)); } catch {}
      this._applyTypo(cid);
    },
    resetFont(cid) {
      const st = this._instances[cid];
      if (!st) return;
      st.currentFontPx = 0;
      try { localStorage.removeItem("sapa_reader_font_px"); } catch {}
      this._applyTypo(cid);
    },
    toggleAlign(cid) {
      const st = this._instances[cid];
      if (!st) return;
      st.align = st.align === "justify" ? "left" : "justify";
      try { localStorage.setItem("sapa_reader_align", st.align); } catch {}
      this._applyTypo(cid);
    },
    async loadList(cid) {
      const st = this._instances[cid];
      if (!st) return;
      const esc = this._esc;
      st.activeId = "";
      if (window.TabPersist) {
        window.TabPersist.saveSub(st.pageKey, "br_id", "");
        if (window.location.hash) window.TabPersist.setParam("bid", "");
      }
      document.getElementById(`${cid}_detail`)?.classList.add("hidden");
      document.getElementById(`${cid}_listWrap`)?.classList.remove("hidden");
      const grid = document.getElementById(`${cid}_grid`);
      if (grid) grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;color:#64748b;">Memuat kabar &amp; prestasi terbaru...</div>`;

      const kat = document.getElementById(`${cid}_kat`)?.value || null;
      const q = document.getElementById(`${cid}_q`)?.value.trim() || null;

      let res;
      if (st.forcePublicOnly) {
        res = await window.sb.rpc("get_berita_publik", { p_kategori: kat, p_q: q, p_limit: 36 });
        if (res.data && !res.error) res.data = { mode: "publik", role: "publik", list: res.data };
      } else {
        res = await window.sb.rpc("get_berita_pintar", {
          ...this._getOrtuCreds(),
          p_scope: st.scope || "semua",
          p_kategori: kat,
          p_q: q,
          p_limit: 36
        });
      }

      if (!grid) return;
      if (res.error || !res.data) {
        grid.innerHTML = `<div class="alert-box alert-error" style="grid-column:1/-1;">${esc(res.error?.message || "Gagal memuat berita.")}</div>`;
        return;
      }

      this._applyMeta(cid, res.data);
      const list = res.data.list || [];
      if (list.length && typeof window.markBeritaAsSeen === "function") {
        const newestAt = list.reduce((mx, it) => (it.created_at && it.created_at > mx ? it.created_at : mx), list[0].created_at || "");
        const sk = res.data.mode === "superadmin" ? "superadmin" : (res.data.mode === "warga_sekolah" ? (localStorage.getItem("sapa_berita_last_scope") || "publik") : "publik");
        if (newestAt) window.markBeritaAsSeen(newestAt, sk);
      }

      if (!list.length) {
        grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;color:#64748b;">Belum ada berita yang sesuai filter.</div>`;
        return;
      }

      grid.innerHTML = list.map(b => {
        const isInternal = b.visibilitas === "internal";
        const fotos = window.getBeritaFotoList(b);
        const fotoBadge = fotos.length > 1 ? `<span class="news-photo-count-badge">${fotos.length} Foto</span>` : "";
        const cover = fotos.length
          ? `<div class="news-card-media-wrap"><img src="${esc(fotos[0])}" class="news-card-img" style="height:170px;" alt="${esc(b.judul)}" loading="lazy" />${fotoBadge}</div>`
          : `<div class="news-card-placeholder" style="height:170px;"><strong style="font-size:14.5px;">${esc(b.kategori)}</strong><span style="font-size:11.5px;color:#e4e4e7;margin-top:4px;">${isInternal ? esc(b.nama_sekolah || "Internal Sekolah") : "Berita Global SAPA SISWA"}</span></div>`;
        const pPill = b.nama_siswa_prestasi
          ? `<div class="prestasi-pill">&#9733; ${esc(b.nama_siswa_prestasi)}${b.tingkat_prestasi ? " • " + esc(b.tingkat_prestasi) : ""}</div>`
          : "";
        return `<a href="javascript:void(0)" class="news-card" onclick="window.SmartBerita.openArticle('${esc(cid)}', '${esc(b.id)}')">
          ${cover}
          <div class="news-card-body">
            <div class="flex" style="gap:5px;flex-wrap:wrap;margin-bottom:4px;">
              ${isInternal ? '<span class="badge badge-blue">Internal Sekolah</span>' : '<span class="badge badge-green">Global</span>'}
              ${b.is_hot && !isInternal ? '<span class="badge badge-yellow">HOT</span>' : ''}
              <span class="badge ${b.kategori==='Prestasi Siswa'?'badge-yellow':'badge-blue'}">${esc(b.kategori)}</span>
            </div>
            ${pPill}
            <div class="news-card-title">${esc(b.judul)}</div>
            <div class="news-card-excerpt">${esc(b.ringkasan || "")}</div>
            <div style="font-size:11.5px;color:#64748b;display:flex;justify-content:space-between;gap:6px;border-top:1px solid #f1f5f9;padding-top:8px;">
              <strong>${isInternal ? esc(b.nama_sekolah || "Internal Sekolah") : "Berita Global"}</strong>
              <span>${window.formatTanggalID(b.created_at)}</span>
            </div>
          </div>
        </a>`;
      }).join("");
    },
    async openArticle(cid, id) {
      const st = this._instances[cid];
      if (!st || !id) return;
      const esc = this._esc;
      st.activeId = String(id);
      if (window.TabPersist) {
        window.TabPersist.saveSub(st.pageKey, "br_id", st.activeId);
        if (window.location.hash) window.TabPersist.setParam("bid", st.activeId);
      }

      document.getElementById(`${cid}_listWrap`)?.classList.add("hidden");
      document.getElementById(`${cid}_detail`)?.classList.remove("hidden");
      const card = document.getElementById(`${cid}_detailCard`);
      if (card) card.innerHTML = `<div style="padding:24px;text-align:center;color:#64748b;">Memuat artikel...</div>`;

      let res;
      if (st.forcePublicOnly) {
        res = await window.sb.rpc("get_berita_publik", { p_id: id });
        if (res.data && !res.error) res.data = { mode: "publik", role: "publik", detail: res.data };
      } else {
        res = await window.sb.rpc("get_berita_pintar", { ...this._getOrtuCreds(), p_id: id });
      }

      if (!card) return;
      if (res.error || !res.data || !res.data.detail) {
        card.innerHTML = `<div style="padding:22px;"><div class="alert-box alert-error">${esc(res.error?.message || "Berita tidak ditemukan.")}</div><button type="button" class="btn btn-outline btn-sm" onclick="window.SmartBerita.backToList('${esc(cid)}')">&larr; Kembali</button></div>`;
        return;
      }

      this._applyMeta(cid, res.data);
      const b = res.data.detail;
      const isInternal = b.visibilitas === "internal";
      st.lbFotos = window.getBeritaFotoList(b);
      st.defaultFontPx = Math.min(24, Math.max(13, Number(b.font_size) || 16));

      if (b.created_at && typeof window.markBeritaAsSeen === "function") {
        const sk = res.data.mode === "superadmin" ? "superadmin" : (res.data.mode === "warga_sekolah" ? (localStorage.getItem("sapa_berita_last_scope") || "publik") : "publik");
        window.markBeritaAsSeen(b.created_at, sk);
      }

      const galleryHtml = st.lbFotos.length
        ? `<div class="news-gallery ${st.lbFotos.length===1?'news-gallery-1':(st.lbFotos.length===2?'news-gallery-2':'news-gallery-3')}">${st.lbFotos.map((u, idx) => `<div class="news-gallery-item${idx===0 && st.lbFotos.length===3 ? ' featured' : ''}" onclick="window.SmartBerita.openLightbox('${esc(cid)}', ${idx})"><img src="${esc(u)}" alt="${esc(b.judul)} (${idx+1})" loading="lazy" /></div>`).join("")}</div>`
        : "";

      const prestasiBox = (b.nama_siswa_prestasi || b.nama_lomba) ? `
        <div style="background:linear-gradient(135deg,#09090b,#18181b);color:#fff;border:2px solid #facc15;border-radius:14px;padding:14px 18px;margin:14px 0;">
          <div style="font-size:11.5px;color:#facc15;font-weight:800;letter-spacing:.5px;text-transform:uppercase;">&#9733; APRESIASI PRESTASI PESERTA DIDIK</div>
          <div style="font-size:16px;font-weight:800;margin-top:4px;">${esc(b.nama_siswa_prestasi || "-")}</div>
          <div style="font-size:13px;color:#e4e4e7;margin-top:2px;">
            ${b.nama_lomba ? `Ajang: <strong>${esc(b.nama_lomba)}</strong>` : ""}
            ${b.tingkat_prestasi ? ` &bull; Tingkat: <span class="badge badge-yellow">${esc(b.tingkat_prestasi)}</span>` : ""}
          </div>
        </div>` : "";

      const paragraf = String(b.isi || "").split(/\n+/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join("");
      const shareUrl = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, "")}berita.html?id=${encodeURIComponent(b.id)}`;
      const waText = encodeURIComponent(`*${b.judul}*\nSAPA SISWA\n\nBaca selengkapnya:\n${shareUrl}`);
      const shareBox = isInternal
        ? `<div style="margin-top:18px;padding:10px 14px;border-radius:10px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;font-size:12.5px;">
             <strong>Berita Internal Sekolah:</strong> Informasi ini khusus untuk Guru, Kepala Sekolah, Admin &amp; Orang Tua <strong>${esc(b.nama_sekolah || "sekolah Anda")}</strong>.
           </div>`
        : `<div style="margin-top:20px;padding-top:14px;border-top:1px solid #e2e8f0;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
             <a href="https://wa.me/?text=${waText}" target="_blank" rel="noopener" class="btn btn-success btn-sm">Bagikan ke WhatsApp</a>
             <button type="button" class="btn btn-outline btn-sm" onclick="navigator.clipboard.writeText('${shareUrl.replace(/'/g, "")}').then(()=>alert('Link berita publik disalin!'))">Salin Link Berita</button>
           </div>`;

      card.innerHTML = `
        ${galleryHtml}
        <div style="padding:20px;">
          <div class="flex" style="gap:6px;flex-wrap:wrap;margin-bottom:10px;">
            ${isInternal ? '<span class="badge badge-blue">Internal Sekolah</span>' : '<span class="badge badge-green">Berita Global</span>'}
            ${b.is_hot && !isInternal ? '<span class="badge badge-yellow">BERITA HOT</span>' : ''}
            <span class="badge ${b.kategori==='Prestasi Siswa'?'badge-yellow':'badge-blue'}">${esc(b.kategori)}</span>
            ${isInternal && b.nama_sekolah ? `<span class="badge badge-blue">${esc(b.nama_sekolah)}</span>` : ''}
          </div>
          <h1 style="font-size:21px;color:#09090b;line-height:1.32;margin:0 0 8px;">${esc(b.judul)}</h1>
          <div style="font-size:12.5px;color:#64748b;margin-bottom:14px;">
            Ditulis oleh <strong>${esc(b.penulis_nama || "Redaksi")}</strong> &bull; ${window.formatTanggalID(b.created_at)} &bull; Dibaca ${Number(b.views || 0) + 1} kali
          </div>
          ${prestasiBox}
          <div id="${cid}_articleBody" class="news-article-body" style="margin-top:14px;">${paragraf}</div>
          ${shareBox}
        </div>`;
      this._applyTypo(cid);
    },
    backToList(cid) {
      this.loadList(cid);
    }
  };


  // ============================================================================
  // v3.11.1: KOMPONEN PERPUSTAKAAN DIGITAL DALAM TAB (ADMIN, KEPSEK, PENGAWAS)
  // ============================================================================
  window.SmartPerpustakaan = {
    _state: {},
    _esc(s) {
      return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    },
    mount(cid, opts = {}) {
      const root = document.getElementById(cid);
      if (!root) return;
      const esc = this._esc;
      const st = this._state[cid] || { cid, list: [], title: opts.title || "Perpustakaan Digital (E-Book PDF)", subtitle: opts.subtitle || "Koleksi E-Book PDF resmi yang dikelola terpusat oleh Super Admin. Klik sampul buku untuk membaca langsung di dalam aplikasi." };
      this._state[cid] = st;

      if (!root.dataset.spMounted) {
        root.dataset.spMounted = "1";
        root.innerHTML = `
          <div class="card" style="border-left:5px solid #facc15;">
            <div class="card-header">
              <div style="min-width:0;flex:1;">
                <div id="${cid}_title" class="card-title">${esc(st.title)}</div>
                <div id="${cid}_desc" style="font-size:12px;color:#64748b;margin-top:2px;">${esc(st.subtitle)}</div>
              </div>
              <div class="flex" style="gap:6px;flex-wrap:wrap;align-items:center;">
                <span id="${cid}_count" class="badge badge-blue">0 E-Book</span>
                <button type="button" class="btn btn-yellow btn-sm" onclick="window.SmartPerpustakaan.load('${esc(cid)}')">Refresh</button>
              </div>
            </div>
            <div class="grid-3" style="align-items:end;margin-bottom:14px;">
              <div class="form-group" style="margin:0;">
                <label>Kategori Buku</label>
                <select id="${cid}_kat" class="input" onchange="window.SmartPerpustakaan.render('${esc(cid)}')">
                  <option value="">Semua Kategori</option>
                  <option value="Buku Pelajaran">Buku Pelajaran</option>
                  <option value="Buku Panduan Guru">Buku Panduan Guru</option>
                  <option value="Cerita Anak / Literasi">Cerita Anak / Literasi</option>
                  <option value="Komik Edukasi">Komik Edukasi</option>
                  <option value="Parenting & Umum">Parenting &amp; Umum</option>
                </select>
              </div>
              <div class="form-group" style="margin:0;grid-column:span 2;">
                <label>Cari Judul / Penulis / Kelas</label>
                <input id="${cid}_q" class="input" placeholder="Ketik kata kunci buku..." oninput="window.SmartPerpustakaan.render('${esc(cid)}')" />
              </div>
            </div>
            <div id="${cid}_grid" class="ebook-shelf-grid"></div>
          </div>`;
      }
      this.load(cid);
    },
    async load(cid) {
      const st = this._state[cid];
      if (!st) return;
      const grid = document.getElementById(`${cid}_grid`);
      if (grid) grid.innerHTML = `<div class="card" style="grid-column:1/-1;text-align:center;color:#64748b;">Memuat koleksi E-Book digital...</div>`;
      const { data, error } = await window.sb.rpc("get_perpustakaan_pintar", {});
      if (error || !data) {
        if (grid) grid.innerHTML = `<div class="alert-box alert-error" style="grid-column:1/-1;">${this._esc(error?.message || "Gagal memuat Perpustakaan Digital.")}</div>`;
        return;
      }
      st.list = data.list || [];
      const desc = document.getElementById(`${cid}_desc`);
      if (desc && data.label) desc.textContent = data.label + " • Klik sampul buku untuk membaca langsung di dalam aplikasi.";
      this.render(cid);
    },
    render(cid) {
      const st = this._state[cid];
      if (!st) return;
      const grid = document.getElementById(`${cid}_grid`);
      if (!grid) return;
      const kat = document.getElementById(`${cid}_kat`)?.value || "";
      const q = (document.getElementById(`${cid}_q`)?.value || "").trim().toLowerCase();
      const filtered = (st.list || []).filter(b =>
        (!kat || b.kategori === kat) &&
        (!q || `${b.judul} ${b.penulis} ${b.deskripsi} ${b.kelas_target} ${b.jenjang}`.toLowerCase().includes(q))
      );
      const cnt = document.getElementById(`${cid}_count`);
      if (cnt) cnt.textContent = filtered.length + " E-Book";
      grid.innerHTML = filtered.length
        ? filtered.map(b => window.renderEbookCardHtml(b)).join("")
        : `<div class="card" style="grid-column:1/-1;text-align:center;color:#64748b;">Belum ada koleksi E-Book PDF yang sesuai filter.</div>`;
    }
  };


  // ============================================================================
  // v3.11.3: PENJAGA SESI ANTI-BACK / ANTI-BFCACHE SETELAH LOGOUT
  // ============================================================================
  const _PROTECTED_JWT_PAGES = new Set(["admin.html", "guru.html", "kepsek.html", "superadmin.html", "pengawas.html", "humas.html"]);

  function _currentPageFile() {
    const p = String(window.location.pathname || "").split("/").pop() || "index.html";
    return p.toLowerCase();
  }

  window.hasActiveLocalSession = function (pageFile) {
    const fn = String(pageFile || _currentPageFile()).toLowerCase();
    if (fn === "ortu.html") {
      try {
        return Boolean(localStorage.getItem("ortu_session") || sessionStorage.getItem("ortu_session"));
      } catch { return false; }
    }
    if (_PROTECTED_JWT_PAGES.has(fn)) {
      try {
        return Boolean(localStorage.getItem("sapa_siswa_jwt_v3"));
      } catch { return false; }
    }
    return true;
  };

  window.enforceProtectedPageGuard = function () {
    const fn = _currentPageFile();
    const isProtected = fn === "ortu.html" || _PROTECTED_JWT_PAGES.has(fn);
    if (!isProtected) return true;
    if (!window.hasActiveLocalSession(fn)) {
      try {
        if (document.documentElement) document.documentElement.style.visibility = "hidden";
        if (document.body) {
          document.body.style.display = "none";
          document.body.innerHTML = "";
        }
      } catch {}
      window.location.replace("index.html?logged_out=1");
      return false;
    }
    return true;
  };

  window.safeLogout = async function (rolePrefix) {
    try {
      if (window.TabPersist && rolePrefix) window.TabPersist.clearAllForPrefix(rolePrefix);
    } catch {}
    try {
      if (rolePrefix === "ortu_") {
        localStorage.removeItem("ortu_session");
        sessionStorage.removeItem("ortu_session");
      } else {
        if (window.sb && window.sb.auth && typeof window.sb.auth.signOut === "function") {
          await window.sb.auth.signOut();
        }
        localStorage.removeItem("sapa_siswa_jwt_v3");
        localStorage.removeItem("sapa_siswa_user_v3");
      }
      sessionStorage.setItem("sapa_just_logged_out", "1");
    } catch {}
    try {
      if (document.documentElement) document.documentElement.style.visibility = "hidden";
      if (document.body) document.body.style.display = "none";
    } catch {}
    window.location.replace("index.html?logged_out=1");
  };

  // Jalankan segera saat script dimuat & setiap kali halaman dipulihkan dari Back-Forward Cache (bfcache)
  window.enforceProtectedPageGuard();
  window.addEventListener("pageshow", function (ev) {
    let isBackForward = !!(ev && ev.persisted);
    try {
      const navs = performance.getEntriesByType && performance.getEntriesByType("navigation");
      if (navs && navs[0] && navs[0].type === "back_forward") isBackForward = true;
    } catch {}
    if (isBackForward || !window.hasActiveLocalSession()) {
      window.enforceProtectedPageGuard();
    }
  });
  window.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") window.enforceProtectedPageGuard();
  });
  window.addEventListener("focus", function () {
    window.enforceProtectedPageGuard();
  });
  window.addEventListener("storage", function (ev) {
    if (ev && (ev.key === "sapa_siswa_jwt_v3" || ev.key === "ortu_session") && !ev.newValue) {
      window.enforceProtectedPageGuard();
    }
  });


  // ============================================================================
  // v3.12: AUTO-KONVERSI LINK FOTO GOOGLE DRIVE + HELPER LAMA TAYANG BERITA
  // ============================================================================
  window.normalizeDriveImageUrl = function (rawUrl) {
    const s = String(rawUrl || "").trim();
    if (!s) return "";
    if (/drive\.google\.com\/thumbnail\?/i.test(s)) return s;
    const m1 = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{15,})/i);
    const m2 = s.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{15,})/i);
    const m3 = s.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]{15,})/i);
    const fid = m1 ? m1[1] : (m2 ? m2[1] : (m3 ? m3[1] : (/^[a-zA-Z0-9_-]{24,}$/.test(s) ? s : "")));
    if (fid) return `https://drive.google.com/thumbnail?id=${fid}&sz=w1200`;
    return s;
  };

  window.resolveTayangSampaiDate = function (presetVal, customDateStr) {
    const p = String(presetVal || "").trim();
    if (!p || p === "selamanya") return "";
    if (p === "custom") {
      const c = String(customDateStr || "").trim();
      return /^\d{4}-\d{2}-\d{2}$/.test(c) ? c : "";
    }
    const days = parseInt(p, 10);
    if (!Number.isFinite(days) || days <= 0) return "";
    const base = new Date();
    base.setDate(base.getDate() + days);
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, "0");
    const d = String(base.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  window.formatStatusTayangBerita = function (tayangSampai) {
    const ts = String(tayangSampai || "").trim();
    if (!ts) return '<span class="badge badge-green">Selamanya</span>';
    const today = window.todayISO();
    const expired = ts.slice(0, 10) < today;
    return expired
      ? `<span class="badge badge-red">Berakhir (${window.formatTanggalID(ts)})</span>`
      : `<span class="badge badge-blue">s.d. ${window.formatTanggalID(ts)}</span>`;
  };

})();
