import { apiFetch } from "../api.js";
import { buildWaLink, closeModal, esc, openModal, refreshIcons, showToast } from "../utils.js";

export async function renderPosyanduView(container, user, { onNavigateFiltered }) {
  container.innerHTML = `<div class="card">Memuat Posyandu &amp; Kader Desa ${esc(user.nama_desa || "")}...</div>`;
  try {
    const [posRes, kaderRes] = await Promise.all([
      apiFetch(`/api/master/posyandu?desa_id=${user.desa_id || ""}`),
      apiFetch("/api/master/users"),
    ]);
    const list = (posRes.data || []).sort((a, b) => (a.nama_posyandu || "").localeCompare(b.nama_posyandu || "", "id"));
    const kaderList = (kaderRes.data || []).filter((u) => u.role === "kader_posyandu").sort((a, b) => (a.nama_lengkap || "").localeCompare(b.nama_lengkap || "", "id"));

    const totBumil = list.reduce((s, p) => s + Number(p.jml_ibu_hamil || 0), 0);
    const totNifas = list.reduce((s, p) => s + Number(p.jml_ibu_nifas || 0), 0);
    const totBalita = list.reduce((s, p) => s + Number(p.jml_balita || 0), 0);

    container.innerHTML = `
      <div class="toolbar">
        <div>
          <h2 style="margin:0; color:var(--navy);">Kelola Posyandu &amp; Kader — ${esc(user.nama_desa || "Desa")}</h2>
          <small style="color:var(--text-muted);">Atur nama Posyandu, tambah/edit Posyandu, serta kelola akun Kader &amp; reset password</small>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button id="btn-new-posyandu" class="btn btn-primary btn-sm"><i data-lucide="plus-circle"></i> + Posyandu</button>
          <button id="btn-new-kader" class="btn btn-accent btn-sm"><i data-lucide="user-plus"></i> + Akun Kader</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="icon-badge navy"><i data-lucide="map-pin"></i></div><div><div class="kpi-value">${list.length}</div><div class="kpi-label">Total Posyandu</div></div></div>
        <div class="kpi-card"><div class="icon-badge gold"><i data-lucide="heart-handshake"></i></div><div><div class="kpi-value">${totBumil}</div><div class="kpi-label">Ibu Hamil</div></div></div>
        <div class="kpi-card"><div class="icon-badge red"><i data-lucide="heart-pulse"></i></div><div><div class="kpi-value">${totNifas}</div><div class="kpi-label">Ibu Nifas</div></div></div>
        <div class="kpi-card"><div class="icon-badge green"><i data-lucide="baby"></i></div><div><div class="kpi-value">${totBalita}</div><div class="kpi-label">Bayi &amp; Balita</div></div></div>
      </div>

      ${list.length === 0 ? `
        <div class="alert alert-gold">Belum ada Posyandu di desa ini. Klik <strong>+ Posyandu</strong> di atas untuk memulai.</div>
      ` : `
        <div class="posyandu-grid">
          ${list.map((p) => {
            const waKader = buildWaLink(p.no_wa_kader, `Halo Ibu Kader ${p.nama_kader_pj || ""} (${p.nama_posyandu}), mohon koordinasi jadwal Posyandu.`);
            return `
              <div class="card" style="margin-bottom:0; display:flex; flex-direction:column; gap:10px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                  <div style="min-width:0;">
                    <h3 style="margin:0; color:var(--navy);">${esc(p.nama_posyandu)}</h3>
                    <small style="color:var(--text-muted);">${esc(p.dusun)} • ${esc(p.jadwal_rutin || "Jadwal belum diatur")}</small>
                  </div>
                  <div style="display:flex; gap:6px;"><button class="icon-btn btn-edit-pos" data-id="${p.id}" title="Edit Posyandu"><i data-lucide="pencil"></i></button><button class="icon-btn btn-del-pos" style="color:var(--red);" data-id="${p.id}" data-nama="${esc(p.nama_posyandu)}" title="Hapus Posyandu"><i data-lucide="trash-2"></i></button></div>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                  <span class="badge badge-gold">${p.jml_ibu_hamil || 0} Ibu Hamil</span>
                  <span class="badge badge-navy">${p.jml_ibu_nifas || 0} Nifas</span>
                  <span class="badge badge-green">${p.jml_balita || 0} Balita</span>
                </div>
                <div style="font-size:0.85rem; color:var(--text-muted);">
                  Kader PJ: <strong>${esc(p.nama_kader_pj || "-")}</strong> (${esc(p.no_wa_kader || "-")})
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:auto; padding-top:8px; border-top:1px solid var(--border);">
                  <button class="btn btn-primary btn-sm btn-go-ibu" data-id="${p.id}">Ibu Hamil</button>
                  <button class="btn btn-outline btn-sm btn-go-balita" data-id="${p.id}">Balita</button>
                  ${waKader ? `<a href="${waKader}" target="_blank" rel="noopener" class="btn btn-wa btn-sm"><i data-lucide="message-circle"></i> WA</a>` : ""}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `}

      <div class="card" style="margin-top:16px;">
        <div class="card-header">
          <h3 class="card-title"><span class="icon-badge gold"><i data-lucide="users"></i></span> Akun Kader Posyandu (${kaderList.length})</h3>
        </div>
        ${kaderList.length === 0 ? `<p style="color:var(--text-muted); margin:0;">Belum ada akun Kader Posyandu. Klik <strong>+ Akun Kader</strong> di atas.</p>` : `
          <div class="table-wrap desktop-only">
            <table class="data-table">
              <thead><tr><th>Username &amp; HP</th><th>Nama Kader</th><th>Posyandu</th><th>Aksi</th></tr></thead>
              <tbody>
                ${kaderList.map((k) => `
                  <tr>
                    <td><strong>${esc(k.username)}</strong><br><small>${esc(k.no_hp || "-")}</small></td>
                    <td>${esc(k.nama_lengkap)}</td>
                    <td><span class="badge badge-navy">${esc(k.nama_posyandu || "-")}</span></td>
                    <td>
                      <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button class="btn btn-outline btn-sm btn-edit-kader" data-id="${k.id}">Edit</button>
                        <button class="btn btn-accent btn-sm btn-reset-kader" data-id="${k.id}" data-user="${esc(k.username)}">Reset PW</button>
                        <button class="btn btn-danger btn-sm btn-del-kader" data-id="${k.id}" data-nama="${esc(k.nama_lengkap)}">Hapus</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
          <div class="mobile-card-list mobile-only">
            ${kaderList.map((k) => `
              <div class="record-card">
                <div class="record-card-top">
                  <div>
                    <strong>${esc(k.nama_lengkap)}</strong>
                    <div style="font-size:0.84rem; color:var(--text-muted);">@${esc(k.username)} • ${esc(k.no_hp || "-")}</div>
                  </div>
                  <span class="badge badge-navy">${esc(k.nama_posyandu || "-")}</span>
                </div>
                <div class="record-card-actions">
                  <button class="btn btn-outline btn-sm btn-edit-kader" data-id="${k.id}">Edit</button>
                  <button class="btn btn-accent btn-sm btn-reset-kader" data-id="${k.id}" data-user="${esc(k.username)}">Reset PW</button>
                        <button class="btn btn-danger btn-sm btn-del-kader" data-id="${k.id}" data-nama="${esc(k.nama_lengkap)}">Hapus</button>
                </div>
              </div>
            `).join("")}
          </div>
        `}
      </div>
    `;

    refreshIcons();
    const reload = () => renderPosyanduView(container, user, { onNavigateFiltered });

    document.getElementById("btn-new-posyandu").onclick = () => openPosyanduFormModal(null, user, reload);
    document.getElementById("btn-new-kader").onclick = () => openKaderFormModal(null, list, reload);

    container.querySelectorAll(".btn-edit-pos").forEach((b) => {
      b.onclick = () => {
        const item = list.find((x) => x.id === Number(b.dataset.id));
        if (item) openPosyanduFormModal(item, user, reload);
      };
    });
    container.querySelectorAll(".btn-del-pos").forEach((b) => {
      b.onclick = async () => {
        if (!confirm(`Hapus permanen Posyandu "${b.dataset.nama}"? Data ibu & balita tidak akan ikut terhapus.`)) return;
        try {
          const res = await apiFetch(`/api/master/posyandu?id=${b.dataset.id}`, { method: "DELETE" });
          showToast(res.message, "success");
          reload();
        } catch (err) { showToast(err.message, "error"); }
      };
    });
    container.querySelectorAll(".btn-del-kader").forEach((b) => {
      b.onclick = async () => {
        if (!confirm(`Hapus permanen akun Kader "${b.dataset.nama}"?`)) return;
        try {
          const res = await apiFetch(`/api/master/users?id=${b.dataset.id}`, { method: "DELETE" });
          showToast(res.message, "success");
          reload();
        } catch (err) { showToast(err.message, "error"); }
      };
    });
    container.querySelectorAll(".btn-go-ibu").forEach((b) => { b.onclick = () => onNavigateFiltered("ibu", Number(b.dataset.id)); });
    container.querySelectorAll(".btn-go-balita").forEach((b) => { b.onclick = () => onNavigateFiltered("balita", Number(b.dataset.id)); });
    container.querySelectorAll(".btn-edit-kader").forEach((b) => {
      b.onclick = () => {
        const k = kaderList.find((x) => x.id === Number(b.dataset.id));
        if (k) openKaderFormModal(k, list, reload);
      };
    });
    container.querySelectorAll(".btn-reset-kader").forEach((b) => {
      b.onclick = () => {
        openModal(`Reset Password Kader — @${b.dataset.user}`, `
          <div class="alert alert-gold">Password kader akan direset ke default <strong>abc12345</strong> (atau isi password kustom di bawah).</div>
          <form id="form-reset-kader-pw" class="form-grid">
            <div class="form-group"><label>Password Baru</label><input name="new_password" class="form-control" value="abc12345" required minlength="6" /></div>
            <button type="submit" class="btn btn-primary btn-block">Reset Password Sekarang</button>
          </form>
        `);
        document.getElementById("form-reset-kader-pw").onsubmit = async (e) => {
          e.preventDefault();
          const new_password = new FormData(e.target).get("new_password");
          try {
            const res = await apiFetch("/api/master/users", { method: "PUT", body: { id: Number(b.dataset.id), action: "reset_password", new_password } });
            showToast(res.message, "success");
            closeModal();
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    });
  } catch (err) {
    container.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
  }
}

function openPosyanduFormModal(existing, user, onSaved) {
  const isEdit = Boolean(existing);
  openModal(isEdit ? `Edit Posyandu — ${existing.nama_posyandu}` : "Buat Posyandu Baru", `
    <form id="form-bidan-posyandu" class="form-grid">
      <div class="form-group"><label>Nama Posyandu *</label><input name="nama_posyandu" class="form-control" required value="${esc(existing?.nama_posyandu || "")}" placeholder="Contoh: ANGGREK / MELATI" /></div>
      <div class="form-group"><label>Nama Dusun / Blok *</label><input name="dusun" class="form-control" required value="${esc(existing?.dusun || "")}" placeholder="Contoh: Blok 1" /></div>
      <div class="form-group"><label>Jadwal Rutin Bulanan</label><input name="jadwal_rutin" class="form-control" value="${esc(existing?.jadwal_rutin || "")}" placeholder="Tanggal 10 setiap bulan" /></div>
      <div class="form-group"><label>Nama Kader PJ</label><input name="nama_kader_pj" class="form-control" value="${esc(existing?.nama_kader_pj || "")}" /></div>
      <div class="form-group"><label>No. WA Kader PJ</label><input name="no_wa_kader" class="form-control" inputmode="tel" value="${esc(existing?.no_wa_kader || "")}" placeholder="08..." /></div>
      <button type="submit" class="btn btn-primary btn-block">${isEdit ? "Simpan Perubahan" : "Buat Posyandu"}</button>
    </form>
  `);
  document.getElementById("form-bidan-posyandu").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    try {
      if (isEdit) {
        await apiFetch("/api/master/posyandu", { method: "PUT", body: { id: existing.id, ...body } });
        showToast("Posyandu berhasil diperbarui.", "success");
      } else {
        await apiFetch("/api/master/posyandu", { method: "POST", body: { desa_id: user.desa_id, ...body } });
        showToast("Posyandu baru berhasil dibuat!", "success");
      }
      closeModal();
      if (onSaved) onSaved();
    } catch (err) { showToast(err.message, "error"); }
  };
}

function openKaderFormModal(existing, posList, onSaved) {
  const isEdit = Boolean(existing);
  openModal(isEdit ? `Edit Kader — ${existing.nama_lengkap}` : "Tambah Akun Kader Posyandu", `
    <form id="form-kader-modal" class="form-grid">
      ${!isEdit ? `
        <div class="form-group"><label>Username Login *</label><input name="username" class="form-control" required placeholder="Contoh: kaderanggrek" /></div>
        <div class="form-group"><label>Password Awal *</label><input name="password" class="form-control" value="abc12345" required minlength="6" /></div>
      ` : ""}
      <div class="form-group"><label>Nama Lengkap Kader *</label><input name="nama_lengkap" class="form-control" required value="${esc(existing?.nama_lengkap || "")}" /></div>
      <div class="form-group"><label>No. HP / WA</label><input name="no_hp" class="form-control" inputmode="tel" value="${esc(existing?.no_hp || "")}" placeholder="08..." /></div>
      <div class="form-group">
        <label>Posyandu Tugas *</label>
        <select name="posyandu_id" class="form-control" required>
          <option value="">-- Pilih Posyandu --</option>
          ${posList.map((p) => `<option value="${p.id}" ${Number(existing?.posyandu_id) === Number(p.id) ? "selected" : ""}>${esc(p.nama_posyandu)} (${esc(p.dusun)})</option>`).join("")}
        </select>
      </div>
      <button type="submit" class="btn btn-primary btn-block">${isEdit ? "Simpan Perubahan Kader" : "Buat Akun Kader"}</button>
    </form>
  `);
  document.getElementById("form-kader-modal").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    try {
      if (isEdit) {
        await apiFetch("/api/master/users", { method: "PUT", body: { id: existing.id, ...body } });
        showToast("Data kader diperbarui.", "success");
      } else {
        await apiFetch("/api/master/users", { method: "POST", body });
        showToast("Akun kader berhasil dibuat.", "success");
      }
      closeModal();
      if (onSaved) onSaved();
    } catch (err) { showToast(err.message, "error"); }
  };
}
