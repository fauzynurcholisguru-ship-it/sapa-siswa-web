import { apiFetch } from "../api.js";
import { esc, refreshIcons, roleLabel } from "../utils.js";

export async function renderSiklusHidupView(container, user, selectedLink = null) {
  const scopeLabel = user.role === "kader_posyandu"
    ? (user.nama_posyandu || user.nama_desa || "Kader Posyandu")
    : (user.nama_desa || roleLabel(user.role));

  if (selectedLink) {
    container.innerHTML = `
      <div class="toolbar">
        <div>
          <h2 style="margin:0; color:var(--navy);">${esc(selectedLink.judul)}</h2>
          <small style="color:var(--text-muted);">${esc(scopeLabel)} • Form dibuka langsung di browser</small>
        </div>
      </div>

      <div class="card">
        <div class="alert alert-gold">
          <i data-lucide="external-link"></i>
          <div>Ketuk tombol <strong>Buka Form di Browser</strong> di bawah. Jika form meminta login Google, gunakan akun Google Anda di browser.</div>
        </div>
        ${selectedLink.deskripsi ? `<p style="margin:0 0 14px; color:var(--text);">${esc(selectedLink.deskripsi)}</p>` : ""}
        <a href="${esc(selectedLink.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-block">
          <i data-lucide="external-link"></i> Buka Form di Browser
        </a>
      </div>
    `;
    refreshIcons();
    return;
  }

  container.innerHTML = `<div class="card">Memuat daftar link Laporan Siklus Hidup...</div>`;
  try {
    const res = await apiFetch("/api/master/links");
    const links = res.data || [];

    container.innerHTML = `
      <div class="toolbar">
        <div>
          <h2 style="margin:0; color:var(--navy);">Laporan Siklus Hidup</h2>
          <small style="color:var(--text-muted);">${esc(scopeLabel)} • Form dibuka langsung di browser</small>
        </div>
      </div>

      ${links.length === 0 ? `
        <div class="card">
          <div class="alert alert-gold" style="margin-bottom:0;">
            <i data-lucide="info"></i>
            <div>Belum ada link <strong>Laporan Siklus Hidup</strong> yang diaktifkan oleh Super Admin. Silakan hubungi Super Admin jika link belum tersedia.</div>
          </div>
        </div>
      ` : `
        <div class="alert alert-gold">
          <i data-lucide="external-link"></i>
          <div>Ketuk tombol <strong>Buka Form di Browser</strong> di bawah untuk mengisi formulir. Jika form meminta login Google, gunakan akun Google Anda di browser.</div>
        </div>
        <div class="mobile-card-list">
          ${links.map((item) => `
            <div class="card" style="margin-bottom:0;">
              <div style="display:flex; flex-direction:column; gap:10px;">
                <div>
                  <h3 class="card-title" style="margin-bottom:4px;">
                    <span class="icon-badge gold"><i data-lucide="clipboard-list"></i></span>
                    ${esc(item.judul)}
                  </h3>
                  ${item.deskripsi ? `<div style="font-size:0.88rem; color:var(--text-muted); margin-top:4px;">${esc(item.deskripsi)}</div>` : ""}
                </div>
                <a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-block">
                  <i data-lucide="external-link"></i> Buka Form di Browser
                </a>
              </div>
            </div>
          `).join("")}
        </div>
      `}
    `;
    refreshIcons();
  } catch (err) {
    container.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
  }
}
