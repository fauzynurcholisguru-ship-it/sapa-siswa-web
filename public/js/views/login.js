import { apiFetch, saveLocalUser } from "../api.js";
import { detectInstallEnvironment, onInstallPromptReady, triggerInstallPrompt } from "../pwa.js";
import { calcHPLClient, closeModal, esc, openModal, refreshIcons, showToast } from "../utils.js";

function renderInstallBanner() {
  const env = detectInstallEnvironment();
  if (env.type === "standalone") return "";

  if (env.type === "android-ready") {
    return `
      <div id="pwa-install-banner" class="pwa-install-card">
        <div class="pwa-install-info">
          <i data-lucide="smartphone"></i>
          <div><strong>Pasang SAHABAT BUNDA di HP</strong><br><small>Buka cepat dari layar utama seperti aplikasi asli.</small></div>
        </div>
        <button id="btn-install-pwa" class="btn btn-accent btn-sm" type="button">Pasang</button>
      </div>
    `;
  }
  if (env.type === "inapp") {
    return `
      <div id="pwa-install-banner" class="pwa-install-card">
        <div class="pwa-install-info">
          <i data-lucide="external-link"></i>
          <div><strong>Buka di Chrome</strong> (ketuk titik tiga kanan atas) agar bisa memasang aplikasi di HP Anda.</div>
        </div>
      </div>
    `;
  }
  if (env.type === "ios") {
    return `
      <div id="pwa-install-banner" class="pwa-install-card">
        <div class="pwa-install-info">
          <i data-lucide="share"></i>
          <div><strong>Pasang di iPhone/iPad:</strong> Ketuk ikon <strong>Bagikan</strong> lalu pilih <strong>Tambah ke Layar Utama</strong>.</div>
        </div>
      </div>
    `;
  }
  return `
    <div id="pwa-install-banner" class="pwa-install-card">
      <div class="pwa-install-info">
        <i data-lucide="download"></i>
        <div><strong>Bisa Dipasang di HP:</strong> Ketuk menu browser &rarr; <strong>Instal Aplikasi / Tambahkan ke Layar Utama</strong>.</div>
      </div>
    </div>
  `;
}

export function renderLoginView(container, { onLoginSuccess, turnstileSiteKey, needsSuperadminSetup = false }) {
  let activeTab = "warga";

  if (needsSuperadminSetup) {
    container.innerHTML = `
      <div class="landing-page">
        <div class="landing-container">
          <div class="landing-hero">
            <div class="hero-logo-card">
              <img src="/icons/logo.png" alt="Logo SAHABAT BUNDA" />
            </div>
            <h1>SAHABAT BUNDA</h1>
            <p class="hero-tagline">Setup Tahap Awal — Pembuatan Akun Super Admin</p>
          </div>
          <div class="login-card">
            <div class="alert alert-gold">
              <i data-lucide="shield-check"></i>
              <div>Belum ada akun <strong>Super Admin</strong> di database. Buat akun pertama Anda di sini (otomatis terkunci setelah dibuat).</div>
            </div>
            <form id="form-setup-sa" class="form-grid">
              <div class="form-group">
                <label>Nama Lengkap Super Admin *</label>
                <input name="nama_lengkap" class="form-control" required placeholder="Contoh: Admin Kesehatan" />
              </div>
              <div class="form-group">
                <label>Username *</label>
                <input name="username" class="form-control" required placeholder="Contoh: superadmin" />
              </div>
              <div class="form-group">
                <label>No. HP / WhatsApp</label>
                <input name="no_hp" class="form-control" inputmode="tel" placeholder="08xxxxxxxxxx" />
              </div>
              <div class="form-group">
                <label>Password (minimal 6 karakter) *</label>
                <input name="password" type="password" minlength="6" class="form-control" required placeholder="Buat password aman" />
              </div>
              <button type="submit" class="btn btn-primary btn-block">
                <i data-lucide="rocket"></i> Buat Super Admin &amp; Mulai
              </button>
            </form>
          </div>
        </div>
      </div>
    `;
    refreshIcons();
    document.getElementById("form-setup-sa").onsubmit = async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target).entries());
      try {
        const res = await apiFetch("/api/auth/setup-superadmin", { method: "POST", body });
        saveLocalUser(res.user);
        showToast(res.message, "success");
        onLoginSuccess(res.user);
      } catch (err) {
        showToast(err.message, "error");
      }
    };
    return;
  }

  const draw = () => {
    container.innerHTML = `
      <div class="landing-page">
        <div class="landing-container">
          <div class="landing-grid">
            <section class="landing-hero">
              <div class="hero-logo-card">
                <img src="/icons/logo.png" alt="Logo SAHABAT BUNDA" />
              </div>
              <h1>SAHABAT BUNDA</h1>
              <p class="hero-tagline">
                Layanan digital pemantauan Kesehatan Ibu &amp; Anak (KIA) terpadu untuk Ibu, Kader Posyandu, dan Bidan Desa.
              </p>
              <div class="hero-pills">
                <span class="hero-pill"><i data-lucide="heart-pulse"></i> Pantau Kehamilan &amp; Resti</span>
                <span class="hero-pill"><i data-lucide="qr-code"></i> Buku KIA Digital &amp; QR</span>
                <span class="hero-pill"><i data-lucide="smartphone"></i> Siap Pasang di HP</span>
              </div>
            </section>

            <section class="login-card">
              <div id="install-banner-slot">${renderInstallBanner()}</div>

              <div class="tabs" role="tablist">
                <button id="tab-warga" class="tab-btn ${activeTab === "warga" ? "active" : ""}" type="button">
                  <i data-lucide="heart-handshake"></i> Warga / Ibu
                </button>
                <button id="tab-petugas" class="tab-btn ${activeTab === "petugas" ? "active" : ""}" type="button">
                  <i data-lucide="stethoscope"></i> Petugas
                </button>
              </div>

              ${activeTab === "warga" ? `
                <form id="form-login-warga" class="form-grid">
                  <div class="form-group">
                    <label for="warga-nik">NIK Ibu (16 Digit)</label>
                    <input id="warga-nik" class="form-control" inputmode="numeric" maxlength="16" placeholder="Masukkan 16 digit NIK" required />
                  </div>
                  <div class="form-group">
                    <label for="warga-tgl">Tanggal Lahir Ibu</label>
                    <input id="warga-tgl" type="date" class="form-control" required />
                  </div>
                  <button type="submit" class="btn btn-primary btn-block">
                    <i data-lucide="log-in"></i> Masuk Buku KIA Digital
                  </button>
                </form>
                <div style="margin-top:16px; padding-top:16px; border-top:1px solid var(--border); text-align:center;">
                  <button id="btn-open-register" type="button" class="btn btn-accent btn-block">
                    <i data-lucide="user-plus"></i> Belum Terdaftar? Daftar Mandiri
                  </button>
                  <small style="display:block; margin-top:8px; color:var(--text-muted);">
                    Bisa mendaftar sendiri atau dibantu keluarga / kader Posyandu.
                  </small>
                </div>
              ` : `
                <form id="form-login-petugas" class="form-grid">
                  <div class="form-group">
                    <label for="petugas-user">Username atau No. HP</label>
                    <input id="petugas-user" class="form-control" placeholder="Masukkan username atau No. HP" required />
                  </div>
                  <div class="form-group">
                    <label for="petugas-pass">Password</label>
                    <input id="petugas-pass" type="password" class="form-control" placeholder="Masukkan password" required />
                  </div>
                  <button type="submit" class="btn btn-primary btn-block">
                    <i data-lucide="shield-check"></i> Masuk Portal Petugas
                  </button>
                </form>
                <div class="alert alert-gold" style="margin-top:14px; margin-bottom:0; font-size:0.82rem;">
                  <i data-lucide="info"></i>
                  <div>Sesi login tersimpan otomatis di perangkat ini hingga Anda menekan tombol <strong>Keluar</strong>.</div>
                </div>
              `}
            </section>
          </div>
        </div>
        <footer class="landing-footer">
          &copy; ${new Date().getFullYear()} SAHABAT BUNDA • Kesehatan Ibu &amp; Anak
        </footer>
      </div>
    `;

    refreshIcons();

    document.getElementById("tab-warga").onclick = () => { activeTab = "warga"; draw(); };
    document.getElementById("tab-petugas").onclick = () => { activeTab = "petugas"; draw(); };

    const bindInstallBtn = () => {
      const btnInstall = document.getElementById("btn-install-pwa");
      if (btnInstall) {
        btnInstall.onclick = async () => {
          const accepted = await triggerInstallPrompt();
          if (accepted) {
            showToast("Aplikasi SAHABAT BUNDA sedang dipasang di HP Anda.", "success");
            const slot = document.getElementById("install-banner-slot");
            if (slot) slot.innerHTML = "";
          }
        };
      }
    };
    bindInstallBtn();

    if (activeTab === "warga") {
      document.getElementById("form-login-warga").onsubmit = async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector("button[type=submit]");
        btn.disabled = true;
        try {
          const nik = document.getElementById("warga-nik").value.trim();
          const tgl_lahir = document.getElementById("warga-tgl").value;
          const res = await apiFetch("/api/auth/login-warga", { method: "POST", body: { nik, tgl_lahir } });
          saveLocalUser(res.user);
          showToast(`Selamat datang, Ibu ${res.user.nama_lengkap}!`, "success");
          onLoginSuccess(res.user);
        } catch (err) {
          showToast(err.message, "error");
        } finally {
          btn.disabled = false;
        }
      };

      document.getElementById("btn-open-register").onclick = () => openRegisterModal(turnstileSiteKey);
    } else {
      document.getElementById("form-login-petugas").onsubmit = async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector("button[type=submit]");
        btn.disabled = true;
        try {
          const username = document.getElementById("petugas-user").value.trim();
          const password = document.getElementById("petugas-pass").value;
          const res = await apiFetch("/api/auth/login-petugas", { method: "POST", body: { username, password } });
          saveLocalUser(res.user);
          showToast(`Selamat datang, ${res.user.nama_lengkap}!`, "success");
          onLoginSuccess(res.user);
        } catch (err) {
          showToast(err.message, "error");
        } finally {
          btn.disabled = false;
        }
      };
    }
  };

  onInstallPromptReady(() => {
    const slot = document.getElementById("install-banner-slot");
    if (slot) {
      slot.innerHTML = renderInstallBanner();
      refreshIcons();
      const btnInstall = document.getElementById("btn-install-pwa");
      if (btnInstall) btnInstall.onclick = () => triggerInstallPrompt();
    }
  });

  draw();
}

async function openRegisterModal(turnstileSiteKey) {
  let desaList = [];
  let posyanduList = [];
  try {
    const dRes = await apiFetch("/api/master/desa?aktif=1");
    desaList = dRes.data || [];
    if (desaList.length > 0) {
      const pRes = await apiFetch(`/api/master/posyandu?desa_id=${desaList[0].id}`);
      posyanduList = pRes.data || [];
    }
  } catch {
    showToast("Gagal memuat daftar desa aktif.", "error");
  }

  let turnstileToken = "";

  openModal("Pendaftaran Mandiri — Ibu Hamil atau Balita", `
    <div class="alert alert-gold">
      <i data-lucide="shield-alert"></i>
      <div>Pilih jenis pendaftaran di bawah. Jika bayi sudah lahir, pilih <strong>Bayi / Balita</strong> agar jadwal imunisasi otomatis dibuat.</div>
    </div>
    <form id="form-register-warga" class="form-grid cols-2">
      <div class="form-group" style="grid-column:1 / -1;">
        <label>Jenis Pendaftaran *</label>
        <div class="tabs" style="margin-bottom:0;">
          <button type="button" id="reg-mode-hamil" class="tab-btn active"><i data-lucide="heart-handshake"></i> Ibu Hamil</button>
          <button type="button" id="reg-mode-balita" class="tab-btn"><i data-lucide="baby"></i> Bayi / Balita (Sudah Lahir)</button>
        </div>
        <input type="hidden" name="tipe_daftar" id="reg-tipe-daftar" value="hamil" />
      </div>
      <div class="form-group">
        <label>NIK Ibu (16 Digit) *</label>
        <input name="nik" class="form-control" inputmode="numeric" minlength="16" maxlength="16" required placeholder="320912..." />
      </div>
      <div class="form-group">
        <label>Nama Lengkap Ibu *</label>
        <input name="nama_lengkap" class="form-control" required placeholder="Sesuai KTP" />
      </div>
      <div class="form-group">
        <label>Tanggal Lahir *</label>
        <input name="tgl_lahir" type="date" class="form-control" required />
      </div>
      <div class="form-group">
        <label>Nama Suami</label>
        <input name="nama_suami" class="form-control" placeholder="Nama lengkap suami" />
      </div>
      <div class="form-group">
        <label>Desa *</label>
        <select name="desa_id" id="reg-desa-id" class="form-control" required>
          ${desaList.map((d) => `<option value="${d.id}">${esc(d.nama_desa)}</option>`).join("")}
        </select>
      </div>
      <div class="form-group">
        <label>Posyandu Wilayah *</label>
        <select name="posyandu_id" id="reg-posyandu-id" class="form-control" required>
          <option value="">-- Pilih Posyandu --</option>
          ${posyanduList.map((p) => `<option value="${p.id}">${esc(p.nama_posyandu)} (${esc(p.dusun)})</option>`).join("")}
        </select>
      </div>
      <div class="form-group">
        <label>Nama Dusun</label>
        <input name="dusun" class="form-control" placeholder="Contoh: Dusun Manis" />
      </div>
      <div class="form-group" style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div><label>RT</label><input name="rt" class="form-control" placeholder="001" /></div>
        <div><label>RW</label><input name="rw" class="form-control" placeholder="002" /></div>
      </div>
      <div class="form-group">
        <label>Golongan Darah</label>
        <select name="gol_darah" class="form-control">
          <option>Belum Tahu</option><option>A</option><option>B</option><option>AB</option><option>O</option>
        </select>
      </div>
      <div class="form-group reg-hamil-only">
        <label>Kehamilan Ke-</label>
        <input name="kehamilan_ke" type="number" min="1" value="1" class="form-control" />
      </div>
      <div class="form-group reg-hamil-only">
        <label>HPHT (Hari Pertama Haid Terakhir)</label>
        <input name="hpht" id="reg-hpht" type="date" class="form-control" />
        <small id="reg-hpl-preview" style="color:var(--navy); font-weight:600;"></small>
      </div>
      <div class="form-group reg-balita-only hidden">
        <label>Nama Lengkap Bayi / Balita *</label>
        <input name="nama_anak" id="reg-nama-anak" class="form-control" placeholder="Nama lengkap anak" />
      </div>
      <div class="form-group reg-balita-only hidden">
        <label>Tanggal Lahir Bayi / Balita *</label>
        <input name="tgl_lahir_anak" id="reg-tgl-anak" type="date" class="form-control" />
      </div>
      <div class="form-group reg-balita-only hidden">
        <label>Jenis Kelamin Anak</label>
        <select name="jenis_kelamin_anak" class="form-control">
          <option value="L">Laki-laki</option>
          <option value="P">Perempuan</option>
        </select>
      </div>
      <div class="form-group reg-balita-only hidden">
        <label>Berat Lahir (kg, opsional)</label>
        <input name="bb_lahir_kg" type="number" step="0.05" class="form-control" placeholder="Contoh: 3.1" />
      </div>
      <div class="form-group">
        <label>Tipe Kontak WhatsApp</label>
        <select name="tipe_kontak" id="reg-tipe-kontak" class="form-control">
          <option value="pribadi">HP Pribadi Ibu</option>
          <option value="keluarga">HP Keluarga / Suami</option>
          <option value="kader">Tidak Punya HP (Titip Kader)</option>
        </select>
      </div>
      <div class="form-group" id="reg-wa-group">
        <label>No. WhatsApp</label>
        <input name="no_wa" class="form-control" inputmode="tel" placeholder="08xxxxxxxxxx" />
      </div>
      <div class="form-group hidden" id="reg-pemilik-group">
        <label>Nama Pemilik WA (Suami/Keluarga)</label>
        <input name="nama_pemilik_wa" class="form-control" placeholder="Contoh: Ahmad (Suami)" />
      </div>
      <div class="form-group" style="grid-column: 1 / -1;">
        <label>Riwayat Alergi / Penyakit (jika ada)</label>
        <input name="riwayat_penyakit" class="form-control" placeholder="Contoh: Asma, Hipertensi, Alergi obat tertentu" />
      </div>
      <div style="grid-column: 1 / -1;" id="turnstile-widget-box"></div>
      <div style="grid-column: 1 / -1;">
        <button type="submit" class="btn btn-primary btn-block">Kirim Pendaftaran</button>
      </div>
    </form>
  `);

  document.getElementById("reg-desa-id").addEventListener("change", async (e) => {
    const pRes = await apiFetch(`/api/master/posyandu?desa_id=${e.target.value}`);
    const pSel = document.getElementById("reg-posyandu-id");
    pSel.innerHTML = `<option value="">-- Pilih Posyandu --</option>` +
      (pRes.data || []).map((p) => `<option value="${p.id}">${esc(p.nama_posyandu)} (${esc(p.dusun)})</option>`).join("");
  });

  const setRegMode = (mode) => {
    document.getElementById("reg-tipe-daftar").value = mode;
    document.getElementById("reg-mode-hamil").classList.toggle("active", mode === "hamil");
    document.getElementById("reg-mode-balita").classList.toggle("active", mode === "balita");
    document.querySelectorAll(".reg-hamil-only").forEach((el) => el.classList.toggle("hidden", mode !== "hamil"));
    document.querySelectorAll(".reg-balita-only").forEach((el) => el.classList.toggle("hidden", mode !== "balita"));
    const na = document.getElementById("reg-nama-anak");
    const ta = document.getElementById("reg-tgl-anak");
    if (na) na.required = (mode === "balita");
    if (ta) ta.required = (mode === "balita");
  };
  document.getElementById("reg-mode-hamil").onclick = () => setRegMode("hamil");
  document.getElementById("reg-mode-balita").onclick = () => setRegMode("balita");

  const hphtInput = document.getElementById("reg-hpht");
  hphtInput.addEventListener("change", () => {
    const hpl = calcHPLClient(hphtInput.value);
    document.getElementById("reg-hpl-preview").textContent = hpl ? `Estimasi HPL: ${hpl}` : "";
  });

  const tipeSel = document.getElementById("reg-tipe-kontak");
  tipeSel.addEventListener("change", () => {
    document.getElementById("reg-wa-group").classList.toggle("hidden", tipeSel.value === "kader");
    document.getElementById("reg-pemilik-group").classList.toggle("hidden", tipeSel.value !== "keluarga");
  });

  if (window.turnstile && turnstileSiteKey) {
    try {
      window.turnstile.render("#turnstile-widget-box", {
        sitekey: turnstileSiteKey,
        callback: (token) => { turnstileToken = token; },
      });
    } catch {}
  }

  document.getElementById("form-register-warga").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    payload.turnstile_token = turnstileToken;
    try {
      const res = await apiFetch("/api/auth/register-warga", { method: "POST", body: payload });
      showToast(res.message, "success");
      closeModal();
    } catch (err) {
      showToast(err.message, "error");
    }
  };
}
