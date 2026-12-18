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
  window.buildDokumenResmiHTML = function ({ sekolah, profil, judul, subJudul, kontenHTML, jabatanKanan }) {
    const logoHtml = sekolah && sekolah.logo_url
      ? `<img src="${sekolah.logo_url}" alt="Logo Sekolah" style="width:68px;height:68px;object-fit:contain;" />`
      : `<div style="width:64px;height:64px;border:1px solid #000;display:flex;align-items:center;justify-content:center;font-size:10px;">LOGO</div>`;
    const namaSekolah = (sekolah && sekolah.nama_sekolah) || "MTs / SMP";
    const kec = (sekolah && sekolah.kecamatan) || "";
    const kab = (sekolah && sekolah.kabupaten) || "";
    const alamat = (sekolah && sekolah.alamat_sekolah) || "";
    const namaKs = (sekolah && sekolah.nama_kepala_sekolah) || "............................";
    const nipKs = (sekolah && sekolah.nip_kepala_sekolah) || "............................";
    const namaGuru = (profil && profil.nama_lengkap) || "............................";
    const nipGuru = (profil && profil.nip) || "............................";
    const tglCetak = window.formatTanggalID(window.todayISO());

    return `
      <div class="kop-surat">
        ${logoHtml}
        <div class="kop-text">
          <p style="font-weight:bold;">PEMERINTAH ${kab.toUpperCase()}</p>
          <p style="font-weight:bold;">DINAS PENDIDIKAN - ${kec.toUpperCase()}</p>
          <h2>${namaSekolah}</h2>
          <p>${alamat || (kec + " - " + kab)}</p>
        </div>
      </div>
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

  window.callGeminiClient = async function (apiKey, systemInstruction, userPrompt) {
    const key = String(apiKey || "").trim();
    if (!key) throw new Error("Gemini API Key belum ditempelkan di menu Pengaturan.");
    const model = window.APP_CONFIG.GEMINI_MODEL || "gemini-3.1-flash-lite";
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
    if (!session) { window.location.href = "index.html"; return null; }
    const { data: profil, error } = await window.sb.from("profil_pengguna").select("*, sekolah(*)").eq("id", session.user.id).single();
    if (error || !profil) {
      alert("Profil akun Anda belum terdaftar di SAPA SISWA. Hubungi Admin.");
      await window.sb.auth.signOut(); window.location.href = "index.html"; return null;
    }
    if (profil.status !== "Aktif") {
      alert("Akun Anda sedang berstatus NONAKTIF.");
      await window.sb.auth.signOut(); window.location.href = "index.html"; return null;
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
    const model = window.APP_CONFIG.GEMINI_MODEL || "gemini-3.1-flash-lite";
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
    const model = window.APP_CONFIG.GEMINI_MODEL || "gemini-2.5-flash";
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


  // ==================== v3.1: GOOGLE DRIVE OAUTH PER GURU (FALLBACK KE DRIVE SEKOLAH GAS) ====================
  const OAUTH_TK_KEY = "sapa_guru_gdrive_token_v31";
  const OAUTH_EXP_KEY = "sapa_guru_gdrive_exp_v31";
  const OAUTH_EMAIL_KEY = "sapa_guru_gdrive_email_v31";

  window.getPersonalDriveStatus = function () {
    const token = sessionStorage.getItem(OAUTH_TK_KEY) || "";
    const exp = Number(sessionStorage.getItem(OAUTH_EXP_KEY) || "0");
    const email = sessionStorage.getItem(OAUTH_EMAIL_KEY) || "";
    const connected = !!(token && Date.now() < exp - 30000);
    if (!connected && token) {
      sessionStorage.removeItem(OAUTH_TK_KEY);
      sessionStorage.removeItem(OAUTH_EXP_KEY);
    }
    return { connected, token: connected ? token : "", email };
  };

  window.getEffectiveGoogleClientId = async function () {
    try {
      const { data } = await window.sb.from("pengaturan_sistem").select("google_oauth_client_id").eq("id", 1).maybeSingle();
      if (data && data.google_oauth_client_id) return String(data.google_oauth_client_id).trim();
    } catch {}
    return String(window.APP_CONFIG?.GOOGLE_OAUTH_CLIENT_ID || "").trim();
  };

  window.connectPersonalGoogleDrive = async function () {
    const clientId = await window.getEffectiveGoogleClientId();
    if (!clientId) {
      throw new Error("Google OAuth Client ID belum diatur oleh Super Admin (menu Tampilan, Logo & Google Drive). Saat ini penyimpanan otomatis menggunakan Drive Sekolah (fallback).");
    }
    if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
      throw new Error("Library Google Identity Services belum termuat. Pastikan perangkat terhubung ke internet lalu muat ulang halaman.");
    }
    return new Promise((resolve, reject) => {
      try {
        const tokenClient = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: "https://www.googleapis.com/auth/drive.file",
          callback: async (resp) => {
            if (resp.error) return reject(new Error("OAuth Google dibatalkan atau gagal: " + resp.error));
            const expMs = Date.now() + (Number(resp.expires_in || 3500) * 1000);
            sessionStorage.setItem(OAUTH_TK_KEY, resp.access_token);
            sessionStorage.setItem(OAUTH_EXP_KEY, String(expMs));
            let email = "Drive Pribadi Guru";
            try {
              const aboutRes = await fetch("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)", {
                headers: { Authorization: "Bearer " + resp.access_token }
              });
              const aboutJson = await aboutRes.json();
              if (aboutJson?.user?.emailAddress) email = aboutJson.user.emailAddress;
            } catch {}
            sessionStorage.setItem(OAUTH_EMAIL_KEY, email);
            resolve({ connected: true, email, token: resp.access_token });
          }
        });
        tokenClient.requestAccessToken({ prompt: "consent" });
      } catch (e) { reject(e); }
    });
  };

  window.disconnectPersonalGoogleDrive = function () {
    const st = window.getPersonalDriveStatus();
    if (st.token && window.google?.accounts?.oauth2?.revoke) {
      try { window.google.accounts.oauth2.revoke(st.token, () => {}); } catch {}
    }
    sessionStorage.removeItem(OAUTH_TK_KEY);
    sessionStorage.removeItem(OAUTH_EXP_KEY);
    sessionStorage.removeItem(OAUTH_EMAIL_KEY);
  };

  async function _gdriveFindOrCreateFolder(token, name, parentId) {
    const clean = String(name || "SAPA_SISWA").replace(/['\\]/g, "_").trim() || "SAPA_SISWA";
    const q = `mimeType='application/vnd.google-apps.folder' and name='${clean}' and trashed=false` + (parentId ? ` and '${parentId}' in parents` : " and 'root' in parents");
    const searchRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=files(id,name)&q=" + encodeURIComponent(q), {
      headers: { Authorization: "Bearer " + token }
    });
    if (searchRes.status === 401) throw new Error("TOKEN_EXPIRED");
    const searchJson = await searchRes.json();
    if (searchJson.files && searchJson.files.length > 0) return searchJson.files[0].id;

    const meta = { name: clean, mimeType: "application/vnd.google-apps.folder" };
    if (parentId) meta.parents = [parentId];
    const createRes = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(meta)
    });
    const createJson = await createRes.json();
    if (!createJson.id) throw new Error("Gagal membuat folder Drive pribadi.");
    return createJson.id;
  }

  async function _gdriveMultipartUpload(token, folderId, fileName, mimeType, base64Pure, targetMimeType, makePublic) {
    const boundary = "sapa_siswa_bound_" + Date.now();
    const meta = { name: fileName, parents: [folderId] };
    if (targetMimeType) meta.mimeType = targetMimeType;

    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      JSON.stringify(meta) +
      `\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\nContent-Transfer-Encoding: base64\r\n\r\n` +
      base64Pure +
      `\r\n--${boundary}--`;

    const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": `multipart/related; boundary=${boundary}`
      },
      body
    });
    if (res.status === 401) throw new Error("TOKEN_EXPIRED");
    const json = await res.json();
    if (!json.id) throw new Error(json?.error?.message || "Gagal mengunggah ke Drive pribadi.");

    if (makePublic) {
      await fetch(`https://www.googleapis.com/drive/v3/files/${json.id}/permissions`, {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ role: "reader", type: "anyone" })
      }).catch(() => {});
    }
    return { fileId: json.id, webUrl: json.webViewLink || `https://drive.google.com/file/d/${json.id}/view`, directUrl: `https://lh3.googleusercontent.com/d/${json.id}` };
  }

  function _utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  // Override simpanAdministrasiKeDrive: Drive Pribadi Guru (OAuth) -> Fallback Drive Sekolah (GAS) -> Lokal
  window.simpanAdministrasiKeDrive = async function ({ sekolah, profil, kelompok, judul, kelas, mapel, materi, htmlDoc }) {
    let driveFileId = "";
    let driveWebUrl = "";
    let sumberDrive = "lokal";

    const oauth = window.getPersonalDriveStatus();
    if (oauth.connected) {
      try {
        const fRoot = await _gdriveFindOrCreateFolder(oauth.token, "SAPA_SISWA", null);
        const fSek = await _gdriveFindOrCreateFolder(oauth.token, sekolah?.nama_sekolah || "Sekolah", fRoot);
        const fKel = await _gdriveFindOrCreateFolder(oauth.token, kelompok || "Administrasi", fSek);
        const fullHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>body{font-family:'Times New Roman',serif;font-size:11pt;line-height:1.45;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #000;padding:5px;}</style></head><body>${htmlDoc}</body></html>`;
        const up = await _gdriveMultipartUpload(
          oauth.token, fKel,
          String(judul || "Dokumen").replace(/[\\/:*?"<>|]/g, "_"),
          "text/html", _utf8ToBase64(fullHtml),
          "application/vnd.google-apps.document", true
        );
        driveFileId = up.fileId;
        driveWebUrl = up.webUrl;
        sumberDrive = "pribadi";
      } catch (e) {
        console.warn("OAuth Drive gagal, fallback ke Drive Sekolah:", e);
        if (e.message === "TOKEN_EXPIRED") window.disconnectPersonalGoogleDrive();
      }
    }

    if (!driveWebUrl) {
      const { data: sys } = await window.sb.from("pengaturan_sistem").select("drive_bridge_url, drive_root_folder_id").eq("id", 1).maybeSingle();
      if (sys && sys.drive_bridge_url && sys.drive_root_folder_id) {
        const res = await fetch(sys.drive_bridge_url, {
          method: "POST",
          redirect: "follow",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "save",
            rootFolderId: sys.drive_root_folder_id,
            namaSekolah: sekolah?.nama_sekolah || "Sekolah",
            namaGuru: profil?.nama_lengkap || "Pendidik",
            kelompok, judulFile: judul, htmlContent: htmlDoc
          })
        });
        const json = await res.json();
        if (!json || !json.sukses) throw new Error(json?.pesan || "Gagal menyimpan ke Google Drive Sekolah.");
        driveFileId = json.fileId || "";
        driveWebUrl = json.webUrl || "";
        sumberDrive = "sekolah";
      }
    }

    const { error } = await window.sb.from("arsip_administrasi_guru").insert({
      sekolah_id: sekolah.id, guru_id: profil.id,
      kelompok, judul, kelas: kelas || "", mapel: mapel || "", materi: materi || "",
      drive_file_id: driveFileId, drive_web_url: driveWebUrl,
      konten_cadangan: driveWebUrl ? "" : htmlDoc
    });
    if (error) throw error;
    return { driveFileId, driveWebUrl, pakaiDrive: !!driveWebUrl, sumberDrive };
  };

  window.hapusAdministrasiDariDrive = async function (arsipRow) {
    if (arsipRow.drive_file_id) {
      const oauth = window.getPersonalDriveStatus();
      let deleted = false;
      if (oauth.connected) {
        try {
          const r = await fetch(`https://www.googleapis.com/drive/v3/files/${arsipRow.drive_file_id}`, {
            method: "DELETE",
            headers: { Authorization: "Bearer " + oauth.token }
          });
          if (r.ok || r.status === 204 || r.status === 404) deleted = true;
        } catch {}
      }
      if (!deleted) {
        const { data: sys } = await window.sb.from("pengaturan_sistem").select("drive_bridge_url").eq("id", 1).maybeSingle();
        if (sys && sys.drive_bridge_url) {
          try {
            await fetch(sys.drive_bridge_url, {
              method: "POST",
              headers: { "Content-Type": "text/plain;charset=utf-8" },
              body: JSON.stringify({ action: "delete", fileId: arsipRow.drive_file_id })
            });
          } catch {}
        }
      }
    }
    const { error } = await window.sb.from("arsip_administrasi_guru").delete().eq("id", arsipRow.id);
    if (error) throw error;
  };

  // Override uploadGambarCbtKeDrive: Drive Pribadi Guru (OAuth) -> Fallback Drive Sekolah (GAS) -> Base64
  window.uploadGambarCbtKeDrive = async function ({ sekolah, base64DataUrl, fileName }) {
    const commaIdx = base64DataUrl.indexOf(",");
    const base64Pure = commaIdx >= 0 ? base64DataUrl.slice(commaIdx + 1) : base64DataUrl;
    const mimeMatch = base64DataUrl.match(/^data:([^;]+);/);
    const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
    const safeFile = fileName || ("cbt_img_" + Date.now() + ".jpg");

    const oauth = window.getPersonalDriveStatus();
    if (oauth.connected) {
      try {
        const fRoot = await _gdriveFindOrCreateFolder(oauth.token, "SAPA_SISWA", null);
        const fImg = await _gdriveFindOrCreateFolder(oauth.token, "CBT_GAMBAR_SOAL", fRoot);
        const up = await _gdriveMultipartUpload(oauth.token, fImg, safeFile, mimeType, base64Pure, null, true);
        return { url: up.directUrl, fileId: up.fileId, pakaiDrive: true, sumberDrive: "pribadi" };
      } catch (e) {
        console.warn("OAuth gambar CBT fallback ke Drive Sekolah:", e);
        if (e.message === "TOKEN_EXPIRED") window.disconnectPersonalGoogleDrive();
      }
    }

    const { data: sys } = await window.sb.from("pengaturan_sistem").select("drive_bridge_url, drive_root_folder_id").eq("id", 1).maybeSingle();
    if (sys && sys.drive_bridge_url && sys.drive_root_folder_id) {
      const res = await fetch(sys.drive_bridge_url, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "upload_cbt_image",
          rootFolderId: sys.drive_root_folder_id,
          namaSekolah: sekolah?.nama_sekolah || "Sekolah",
          fileName: safeFile, mimeType, base64Data: base64Pure
        })
      });
      const json = await res.json();
      if (json && json.sukses) {
        return { url: json.directUrl || json.webUrl, fileId: json.fileId, pakaiDrive: true, sumberDrive: "sekolah" };
      }
    }
    return { url: base64DataUrl, pakaiDrive: false, sumberDrive: "lokal" };
  };

})();
