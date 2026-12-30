import { apiFetch } from "../api.js";
import { exportMultiSheetExcel } from "../excel.js";
import { closeModal, esc, fmtDate, openModal, refreshIcons, showToast, todayISO } from "../utils.js";

const NAMA_BULAN_KOORD = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

export async function renderKoordinatorView(container) {
  const now = todayISO();
  let state = {
    bulan: Number(now.slice(5, 7)),
    tahun: Number(now.slice(0, 4)),
  };

  container.innerHTML = `
    <div class="toolbar">
      <div>
        <h2 style="margin:0; color:var(--navy);">Rekap Wilayah Desa</h2>
        <small style="color:var(--text-muted);">Pemantauan KIA &amp; kelahiran bulanan lintas desa</small>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <select id="koord-bulan" class="form-control" style="min-height:40px; width:auto;">
          ${NAMA_BULAN_KOORD.map((nb, i) => `<option value="${i + 1}" ${i + 1 === state.bulan ? "selected" : ""}>${nb}</option>`).join("")}
        </select>
        <input id="koord-tahun" type="number" class="form-control" style="min-height:40px; width:96px;" value="${state.tahun}" />
      </div>
    </div>
    <div id="koord-content"><div class="card">Memuat Rekap Wilayah Desa...</div></div>
  `;
  refreshIcons();

  const loadKoord = async () => {
    const box = document.getElementById("koord-content");
    box.innerHTML = `<div class="card">Memuat data ${NAMA_BULAN_KOORD[state.bulan - 1]} ${state.tahun}...</div>`;
    try {
      const data = await apiFetch(`/api/dashboard/koordinator?bulan=${state.bulan}&tahun=${state.tahun}`);
      const desa = data.rekap_desa || [];
      const risti = data.daftar_risti || [];

      const totHamil = desa.reduce((s, d) => s + Number(d.ibu_hamil_aktif || 0), 0);
      const totResti = desa.reduce((s, d) => s + Number(d.ibu_risti || 0), 0);
      const totLahir = desa.reduce((s, d) => s + Number(d.lahir_bulan_ini || 0), 0);
      const totBalita = desa.reduce((s, d) => s + Number(d.balita_aktif || 0), 0);
      const aktifCount = desa.filter((d) => d.aktif).length;
      const blnLabel = `${NAMA_BULAN_KOORD[state.bulan - 1]} ${state.tahun}`;

      box.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card"><div class="icon-badge navy"><i data-lucide="map"></i></div><div><div class="kpi-value">${aktifCount}/${desa.length}</div><div class="kpi-label">Desa Aktif</div></div></div>
          <div class="kpi-card"><div class="icon-badge gold"><i data-lucide="users"></i></div><div><div class="kpi-value">${totHamil}</div><div class="kpi-label">Ibu Hamil Aktif</div></div></div>
          <div class="kpi-card"><div class="icon-badge red"><i data-lucide="alert-octagon"></i></div><div><div class="kpi-value" style="color:var(--red);">${totResti}</div><div class="kpi-label">Ibu Risiko Tinggi</div></div></div>
          <div class="kpi-card"><div class="icon-badge gold"><i data-lucide="sparkles"></i></div><div><div class="kpi-value" style="color:var(--green);">${totLahir}</div><div class="kpi-label">Lahir (${esc(blnLabel)})</div></div></div>
          <div class="kpi-card"><div class="icon-badge green"><i data-lucide="baby"></i></div><div><div class="kpi-value">${totBalita}</div><div class="kpi-label">Total Bayi/Balita</div></div></div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px;"><span class="icon-badge navy"><i data-lucide="building-2"></i></span> Rekap Data Per Desa (${desa.length} Desa) — ${esc(blnLabel)}</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Desa</th><th>Status</th><th>Bidan PJ</th><th>Bumil Aktif</th><th>Resti</th><th>Lahir Bln Ini</th><th>Total Persalinan</th><th>Balita</th><th>Arsip Kematian</th></tr>
              </thead>
              <tbody>
                ${desa.map((d) => `
                  <tr>
                    <td><strong>${esc(d.nama_desa)}</strong></td>
                    <td><span class="badge ${d.aktif ? "badge-green" : "badge-gold"}">${d.aktif ? "Aktif" : "Non-Aktif"}</span></td>
                    <td>${esc(d.nama_bidan_pj || "-")}</td>
                    <td>${d.ibu_hamil_aktif}</td>
                    <td>${d.ibu_risti > 0 ? `<span class="badge badge-red">${d.ibu_risti}</span>` : "0"}</td>
                    <td><span class="badge ${Number(d.lahir_bulan_ini || 0) > 0 ? "badge-green" : "badge-navy"}">${d.lahir_bulan_ini || 0}</span></td>
                    <td>${d.total_persalinan}</td>
                    <td>${d.balita_aktif}</td>
                    <td>${(Number(d.ibu_meninggal || 0) + Number(d.balita_meninggal || 0)) > 0 ? `<span class="badge badge-red">Ibu: ${d.ibu_meninggal || 0} / Anak: ${d.balita_meninggal || 0}</span>` : `<span class="badge badge-green">0</span>`}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title" style="margin-bottom:12px; color:var(--red);"><span class="icon-badge red"><i data-lucide="siren"></i></span> Peta Ibu Risiko Tinggi (Resti) (${risti.length})</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Desa</th><th>Ibu &amp; Kode QR</th><th>HPL</th><th>Faktor Risiko</th></tr></thead>
              <tbody>
                ${risti.map((r) => `
                  <tr>
                    <td><strong>${esc(r.nama_desa)}</strong><br><small>${esc(r.dusun || "-")}</small></td>
                    <td>${esc(r.nama_lengkap)} (${esc(r.kode_qr)})</td>
                    <td>${fmtDate(r.hpl)}</td>
                    <td style="color:var(--red); font-weight:600;">${esc(r.faktor_risti || "HPL <= 14 hari")}</td>
                  </tr>
                `).join("") || `<tr><td colspan="4" style="text-align:center;">Tidak ada ibu Resti saat ini.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      `;
      refreshIcons();
    } catch (err) {
      box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
    }
  };

  document.getElementById("koord-bulan").onchange = (e) => { state.bulan = Number(e.target.value); loadKoord(); };
  document.getElementById("koord-tahun").onchange = (e) => { state.tahun = Number(e.target.value); loadKoord(); };
  loadKoord();
}

const LINK_ROLE_OPTIONS = [
  { value: "kader_posyandu", label: "Kader Posyandu" },
  { value: "bidan_desa", label: "Bidan Desa" },
  { value: "bidan_koordinator", label: "Bidan Koordinator" },
  { value: "warga", label: "Warga / Ibu" },
  { value: "super_admin", label: "Super Admin" },
];

function linkRoleLabel(code) {
  return LINK_ROLE_OPTIONS.find((r) => r.value === code)?.label || code;
}

export async function renderSuperAdminView(container, { onLinksUpdated } = {}) {
  container.innerHTML = `<div class="card">Memuat Pengaturan Master...</div>`;
  try {
    const [desaRes, posRes, userRes, dummyRes, linksRes] = await Promise.all([
      apiFetch("/api/master/desa"),
      apiFetch("/api/master/posyandu"),
      apiFetch("/api/master/users"),
      apiFetch("/api/master/dummy"),
      apiFetch("/api/master/links?all=1").catch(() => ({ data: [] })),
    ]);
    const desaList = desaRes.data || [];
    const posList = posRes.data || [];
    const users = userRes.data || [];
    const linksList = linksRes.data || [];
    const nowY = todayISO().slice(0, 4);

    container.innerHTML = `
      <div class="toolbar">
        <div>
          <h2 style="margin:0; color:var(--navy);">Pengaturan Master — Super Admin</h2>
          <small style="color:var(--text-muted);">Edit/hapus desa, edit Bidan Desa &amp; user, reset password (abc12345), dan unduh arsip tahunan</small>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button id="btn-add-desa" class="btn btn-accent btn-sm"><i data-lucide="plus"></i> Tambah Desa</button>
          <button id="btn-add-posyandu" class="btn btn-outline btn-sm">+ Posyandu</button>
          <button id="btn-add-user" class="btn btn-primary btn-sm">+ Petugas</button>
        </div>
      </div>

      ${dummyRes.ibu_dummy > 0 ? `
      <div class="card" style="background:var(--gold-soft); border-color:var(--gold-border);">
        <div class="card-header" style="margin-bottom:8px;">
          <h3 class="card-title"><span class="icon-badge red"><i data-lucide="trash-2"></i></span> Pembersihan Data Dummy Latihan</h3>
          <button id="btn-clear-dummy" class="btn btn-danger btn-sm"><i data-lucide="trash-2"></i> Bersihkan ${dummyRes.ibu_dummy} Data Dummy</button>
        </div>
        <div style="font-size:0.88rem; color:var(--navy);">
          Data Dummy Aktif: <strong>${dummyRes.ibu_dummy} Ibu</strong> &amp; <strong>${dummyRes.anak_dummy} Anak</strong> •
          Data Warga Asli (Aman): <strong>${dummyRes.ibu_asli} Ibu</strong>.
          <br><small>Setelah dibersihkan, panel ini otomatis menghilang.</small>
        </div>
      </div>
      ` : ""}

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><span class="icon-badge green"><i data-lucide="archive"></i></span> Unduh Arsip Tahunan (1 Jan – 31 Des)</h3>
        </div>
        <div class="form-grid cols-2" style="margin-bottom:10px;">
          <div class="form-group">
            <label>Pilih Desa</label>
            <select id="sa-arsip-desa" class="form-control">
              <option value="all">Semua Desa</option>
              ${desaList.map((d) => `<option value="${d.id}">${esc(d.nama_desa)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Tahun Arsip</label>
            <input id="sa-arsip-tahun" type="number" class="form-control" value="${nowY}" />
          </div>
        </div>
        <button id="btn-sa-arsip" class="btn btn-excel btn-sm"><i data-lucide="download"></i> Download Arsip Excel Multi-Tab</button>
      </div>

      <div class="card" style="border-top:4px solid var(--gold);">
        <div class="card-header">
          <div>
            <h3 class="card-title"><span class="icon-badge gold"><i data-lucide="external-link"></i></span> Tab &amp; Link Form Dinamis (Buka di Browser)</h3>
            <small style="color:var(--text-muted);">Setiap link otomatis menjadi tab menu baru sesuai nama yang diisi, tampil di akhir setelah Export SPM &amp; ANC (atau setelah Input Laporan pada Kader) khusus untuk user yang dipilih.</small>
          </div>
          <button id="btn-add-link" class="btn btn-primary btn-sm"><i data-lucide="plus"></i> Tambah Tab Link</button>
        </div>
        ${linksList.length === 0 ? `<p style="color:var(--text-muted); margin:0;">Belum ada tab link form. Klik <strong>+ Tambah Tab Link</strong> untuk menambahkan (mis. Laporan Siklus Hidup untuk Kader, atau form lain untuk Bidan).</p>` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Nama Tab &amp; Keterangan</th><th>Target User</th><th>URL Form</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                ${linksList.map((lk) => {
                  const rList = Array.isArray(lk.roles_list) ? lk.roles_list : String(lk.target_roles || "kader_posyandu").split(",").filter(Boolean);
                  return `
                  <tr>
                    <td><strong>${esc(lk.judul)}</strong>${lk.deskripsi ? `<br><small style="color:var(--text-muted);">${esc(lk.deskripsi)}</small>` : ""}</td>
                    <td><div style="display:flex; gap:4px; flex-wrap:wrap;">${rList.map((r) => `<span class="badge badge-navy">${esc(linkRoleLabel(r))}</span>`).join("")}</div></td>
                    <td><a href="${esc(lk.url)}" target="_blank" rel="noopener noreferrer" style="word-break:break-all; font-size:0.84rem;">${esc(lk.url)}</a></td>
                    <td><span class="badge ${lk.aktif ? "badge-green" : "badge-gold"}">${lk.aktif ? "AKTIF" : "NON-AKTIF"}</span></td>
                    <td>
                      <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button class="btn btn-outline btn-sm btn-toggle-link" data-id="${lk.id}" data-next="${lk.aktif ? 0 : 1}">${lk.aktif ? "Nonaktifkan" : "Aktifkan"}</button>
                        <button class="btn btn-outline btn-sm btn-edit-link" data-id="${lk.id}">Edit</button>
                        <button class="btn btn-danger btn-sm btn-del-link" data-id="${lk.id}" data-judul="${esc(lk.judul)}">Hapus</button>
                      </div>
                    </td>
                  </tr>
                `;
                }).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;"><span class="icon-badge gold"><i data-lucide="map"></i></span> Master Desa (${desaList.length} Desa)</h3>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Kode</th><th>Nama Desa</th><th>Bidan PJ</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              ${desaList.map((d) => `
                <tr>
                  <td>${esc(d.kode_desa)}</td>
                  <td><strong>${esc(d.nama_desa)}</strong></td>
                  <td>${esc(d.nama_bidan_pj || "-")}<br><small>${esc(d.no_wa_bidan || "-")}</small></td>
                  <td><span class="badge ${d.aktif ? "badge-green" : "badge-gold"}">${d.aktif ? "AKTIF" : "NON-AKTIF"}</span></td>
                  <td>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                      <button class="btn btn-sm ${d.aktif ? "btn-outline" : "btn-primary"} btn-toggle-desa" data-id="${d.id}" data-next="${d.aktif ? 0 : 1}">${d.aktif ? "Nonaktifkan" : "Aktifkan"}</button>
                      <button class="btn btn-sm btn-accent btn-add-pos-desa" data-desa-id="${d.id}">+ Posyandu</button>
                      <button class="btn btn-sm btn-outline btn-edit-desa" data-id="${d.id}">Edit</button>
                      <button class="btn btn-sm btn-danger btn-del-desa" data-id="${d.id}" data-nama="${esc(d.nama_desa)}">Hapus</button>
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><span class="icon-badge green"><i data-lucide="shield"></i></span> Semua Akun Petugas (${users.length})</h3>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <select id="sa-filter-user-desa" class="form-control" style="min-height:36px; width:auto;">
              <option value="">Semua Desa / Wilayah</option>
              ${desaList.map((d) => `<option value="${d.id}">${esc(d.nama_desa)}</option>`).join("")}
            </select>
            <button id="btn-add-user-inline" class="btn btn-primary btn-sm">+ Tambah Akun</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Username</th><th>Nama Lengkap</th><th>Peran</th><th>Wilayah</th><th>Aksi</th></tr></thead>
            <tbody id="sa-users-tbody">
              ${users.map((u) => `
                <tr data-desa-id="${u.desa_id || ""}">
                  <td><strong>${esc(u.username)}</strong><br><small>${esc(u.no_hp || "-")}</small></td>
                  <td>${esc(u.nama_lengkap)}</td>
                  <td><span class="badge badge-navy">${esc(u.role)}</span></td>
                  <td>${esc(u.nama_desa || "Semua Wilayah")} ${u.nama_posyandu ? `• ${esc(u.nama_posyandu)}` : ""}</td>
                  <td>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                      <button class="btn btn-outline btn-sm btn-edit-user" data-id="${u.id}">Edit</button>
                      <button class="btn btn-accent btn-sm btn-reset-user" data-id="${u.id}" data-user="${esc(u.username)}">Reset PW</button>
                      <button class="btn btn-danger btn-sm btn-del-user" data-id="${u.id}" data-nama="${esc(u.nama_lengkap)}">Hapus</button>
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><span class="icon-badge navy"><i data-lucide="map-pin"></i></span> Master Posyandu per Desa (${posList.length})</h3>
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <select id="sa-filter-pos-desa" class="form-control" style="min-height:36px; width:auto;">
              <option value="">Semua Desa</option>
              ${desaList.map((d) => `<option value="${d.id}">${esc(d.nama_desa)}</option>`).join("")}
            </select>
            <button id="btn-add-pos-inline" class="btn btn-primary btn-sm">+ Tambah Posyandu</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Desa</th><th>Posyandu</th><th>Dusun &amp; Jadwal</th><th>Kader PJ &amp; WA</th><th>Aksi</th></tr></thead>
            <tbody id="sa-pos-tbody">
              ${posList.map((p) => `
                <tr data-desa-id="${p.desa_id || ""}">
                  <td>${esc(p.nama_desa)}</td>
                  <td><strong>${esc(p.nama_posyandu)}</strong></td>
                  <td>${esc(p.dusun)}${p.jadwal_rutin ? `<br><small style="color:var(--text-muted);">${esc(p.jadwal_rutin)}</small>` : ""}</td>
                  <td>${esc(p.nama_kader_pj || "-")} (${esc(p.no_wa_kader || "-")})</td>
                  <td>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                      <button class="btn btn-outline btn-sm btn-sa-edit-pos" data-id="${p.id}">Edit</button>
                      <button class="btn btn-danger btn-sm btn-sa-del-pos" data-id="${p.id}" data-nama="${esc(p.nama_posyandu)}">Hapus</button>
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
    refreshIcons();

    const reload = () => renderSuperAdminView(container, { onLinksUpdated });
    const reloadWithLinks = () => { if (onLinksUpdated) onLinksUpdated(); else reload(); };

    document.getElementById("btn-sa-arsip").onclick = async () => {
      const desa_id = document.getElementById("sa-arsip-desa").value;
      const tahun = document.getElementById("sa-arsip-tahun").value;
      try {
        const qs = new URLSearchParams({ tahun, ...(desa_id !== "all" ? { desa_id } : {}) });
        const res = await apiFetch(`/api/laporan/arsip?${qs}`);
        exportMultiSheetExcel(`Arsip_Tahunan_${tahun}`, res.wilayah, {
          Ringkasan_Tahunan: res.ringkasan,
          Ibu_Hamil_Kehamilan: res.ibu_hamil_kehamilan,
          Pemeriksaan_ANC: res.pemeriksaan_anc,
          Persalinan_Nifas: res.persalinan_nifas,
          Data_Bayi_Balita: res.data_bayi_balita,
          Imunisasi_12Bln: res.rekap_imunisasi,
          Kemandirian_12Bln: res.rekap_kemandirian,
          Penimbangan_12Bln: res.rekap_penimbangan,
        }, `${tahun}-12`);
      } catch (err) { showToast(err.message, "error"); }
    };

    const btnClearDummy = document.getElementById("btn-clear-dummy");
    if (btnClearDummy) {
      btnClearDummy.onclick = () => {
        openModal("Konfirmasi Bersihkan Data Dummy", `
          <div class="alert alert-red"><i data-lucide="alert-triangle"></i><div>Hapus permanen <strong>${dummyRes.ibu_dummy} data warga dummy</strong>? Data asli &amp; master tetap aman.</div></div>
          <div style="display:flex; gap:8px; justify-content:flex-end;">
            <button id="btn-cancel-clear" class="btn btn-outline">Batal</button>
            <button id="btn-confirm-clear" class="btn btn-danger">Ya, Bersihkan</button>
          </div>
        `);
        document.getElementById("btn-cancel-clear").onclick = closeModal;
        document.getElementById("btn-confirm-clear").onclick = async () => {
          try {
            const res = await apiFetch("/api/master/dummy", { method: "POST", body: { action: "clear" } });
            showToast(res.message, "success");
            closeModal();
            reload();
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    }

    document.getElementById("btn-add-desa").onclick = () => openDesaModal(null, reload);
    container.querySelectorAll(".btn-edit-desa").forEach((b) => {
      b.onclick = () => {
        const d = desaList.find((x) => x.id === Number(b.dataset.id));
        if (d) openDesaModal(d, reload);
      };
    });
    container.querySelectorAll(".btn-del-desa").forEach((b) => {
      b.onclick = () => {
        openModal(`Hapus Desa — ${b.dataset.nama}`, `
          <div class="alert alert-red"><i data-lucide="alert-triangle"></i><div>PERHATIAN: Menghapus Desa <strong>${esc(b.dataset.nama)}</strong> akan menghapus seluruh Posyandu, akun petugas desa, ibu, balita, dan laporan di desa tersebut secara permanen.</div></div>
          <div style="display:flex; gap:8px; justify-content:flex-end;">
            <button id="btn-cancel-del-desa" class="btn btn-outline">Batal</button>
            <button id="btn-ok-del-desa" class="btn btn-danger">Ya, Hapus Desa</button>
          </div>
        `);
        document.getElementById("btn-cancel-del-desa").onclick = closeModal;
        document.getElementById("btn-ok-del-desa").onclick = async () => {
          try {
            const res = await apiFetch(`/api/master/desa?id=${b.dataset.id}`, { method: "DELETE" });
            showToast(res.message, "success");
            closeModal();
            reload();
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    });
    container.querySelectorAll(".btn-toggle-desa").forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await apiFetch("/api/master/desa", {
            method: "PUT",
            body: { id: Number(b.dataset.id), aktif: Number(b.dataset.next), generate_dummy: Number(b.dataset.next) === 1 },
          });
          showToast(res.message || "Status desa diperbarui.", "success");
          reload();
        } catch (err) { showToast(err.message, "error"); }
      };
    });

    document.getElementById("btn-add-user").onclick = () => openUserModal(null, desaList, posList, reload);
    container.querySelectorAll(".btn-edit-user").forEach((b) => {
      b.onclick = () => {
        const u = users.find((x) => x.id === Number(b.dataset.id));
        if (u) openUserModal(u, desaList, posList, reload);
      };
    });
    container.querySelectorAll(".btn-del-user").forEach((b) => {
      b.onclick = async () => {
        if (!confirm(`Hapus permanen akun "${b.dataset.nama}"?`)) return;
        try {
          const res = await apiFetch(`/api/master/users?id=${b.dataset.id}`, { method: "DELETE" });
          showToast(res.message, "success");
          reload();
        } catch (err) { showToast(err.message, "error"); }
      };
    });
    container.querySelectorAll(".btn-sa-del-pos").forEach((b) => {
      b.onclick = async () => {
        if (!confirm(`Hapus permanen Posyandu "${b.dataset.nama}"?`)) return;
        try {
          const res = await apiFetch(`/api/master/posyandu?id=${b.dataset.id}`, { method: "DELETE" });
          showToast(res.message, "success");
          reload();
        } catch (err) { showToast(err.message, "error"); }
      };
    });
    container.querySelectorAll(".btn-reset-user").forEach((b) => {
      b.onclick = () => {
        openModal(`Reset Password — @${b.dataset.user}`, `
          <div class="alert alert-gold">Password user <strong>@${esc(b.dataset.user)}</strong> akan direset ke default <strong>abc12345</strong>.</div>
          <div style="display:flex; gap:8px; justify-content:flex-end;">
            <button id="btn-cancel-rpw" class="btn btn-outline">Batal</button>
            <button id="btn-ok-rpw" class="btn btn-primary">Reset ke abc12345</button>
          </div>
        `);
        document.getElementById("btn-cancel-rpw").onclick = closeModal;
        document.getElementById("btn-ok-rpw").onclick = async () => {
          try {
            const res = await apiFetch("/api/master/users", {
              method: "PUT",
              body: { id: Number(b.dataset.id), action: "reset_password", new_password: "abc12345" },
            });
            showToast(res.message, "success");
            closeModal();
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    });

    document.getElementById("btn-add-link").onclick = () => openLinkModal(null, reloadWithLinks);
    container.querySelectorAll(".btn-edit-link").forEach((b) => {
      b.onclick = () => {
        const lk = linksList.find((x) => Number(x.id) === Number(b.dataset.id));
        if (lk) openLinkModal(lk, reloadWithLinks);
      };
    });
    container.querySelectorAll(".btn-toggle-link").forEach((b) => {
      b.onclick = async () => {
        try {
          const res = await apiFetch("/api/master/links", { method: "PUT", body: { id: Number(b.dataset.id), aktif: Number(b.dataset.next) } });
          showToast(res.message, "success");
          reloadWithLinks();
        } catch (err) { showToast(err.message, "error"); }
      };
    });
    container.querySelectorAll(".btn-del-link").forEach((b) => {
      b.onclick = async () => {
        if (!confirm(`Hapus tab link "${b.dataset.judul}"?`)) return;
        try {
          const res = await apiFetch(`/api/master/links?id=${b.dataset.id}`, { method: "DELETE" });
          showToast(res.message, "success");
          reloadWithLinks();
        } catch (err) { showToast(err.message, "error"); }
      };
    });

    document.getElementById("btn-add-user-inline").onclick = () => openUserModal(null, desaList, posList, reload);
    document.getElementById("btn-add-posyandu").onclick = () => openAdminPosyanduModal(null, desaList, "", reload);
    document.getElementById("btn-add-pos-inline").onclick = () => {
      const selDesa = document.getElementById("sa-filter-pos-desa")?.value || "";
      openAdminPosyanduModal(null, desaList, selDesa, reload);
    };
    container.querySelectorAll(".btn-add-pos-desa").forEach((b) => {
      b.onclick = () => openAdminPosyanduModal(null, desaList, b.dataset.desaId, reload);
    });
    container.querySelectorAll(".btn-sa-edit-pos").forEach((b) => {
      b.onclick = () => {
        const p = posList.find((x) => Number(x.id) === Number(b.dataset.id));
        if (p) openAdminPosyanduModal(p, desaList, String(p.desa_id || ""), reload);
      };
    });

    const filterUserDesa = document.getElementById("sa-filter-user-desa");
    if (filterUserDesa) {
      filterUserDesa.onchange = (e) => {
        const val = e.target.value;
        document.querySelectorAll("#sa-users-tbody tr").forEach((tr) => {
          tr.style.display = (!val || tr.dataset.desaId === val) ? "" : "none";
        });
      };
    }
    const filterPosDesa = document.getElementById("sa-filter-pos-desa");
    if (filterPosDesa) {
      filterPosDesa.onchange = (e) => {
        const val = e.target.value;
        document.querySelectorAll("#sa-pos-tbody tr").forEach((tr) => {
          tr.style.display = (!val || tr.dataset.desaId === val) ? "" : "none";
        });
      };
    }
  } catch (err) {
    container.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
  }
}

function openDesaModal(existing, onSaved) {
  const isEdit = Boolean(existing);
  openModal(isEdit ? `Edit Desa — ${existing.nama_desa}` : "Tambah Desa Baru", `
    <form id="form-desa-modal" class="form-grid">
      <div class="form-group"><label>Nama Desa *</label><input name="nama_desa" class="form-control" required value="${esc(existing?.nama_desa || "")}" placeholder="Contoh: Ciawigajah" /></div>
      <div class="form-group"><label>Kode Desa</label><input name="kode_desa" class="form-control" value="${esc(existing?.kode_desa || "")}" placeholder="Otomatis jika dikosongkan" /></div>
      <div class="form-group"><label>Nama Bidan Penanggung Jawab</label><input name="nama_bidan_pj" class="form-control" value="${esc(existing?.nama_bidan_pj || "")}" placeholder="Bella Lutviani, A.Md.Keb" /></div>
      <div class="form-group"><label>No. WA Bidan PJ</label><input name="no_wa_bidan" class="form-control" inputmode="tel" value="${esc(existing?.no_wa_bidan || "")}" placeholder="08..." /></div>
      ${!isEdit ? `
        <div class="form-group"><label><input type="checkbox" name="aktif" checked /> Langsung aktifkan desa ini</label></div>
        <div class="form-group"><label><input type="checkbox" name="generate_dummy" /> Sertakan 200 data dummy latihan (termasuk 80 ibu hamil)</label></div>
      ` : ""}
      <button type="submit" class="btn btn-primary btn-block">${isEdit ? "Simpan Perubahan Desa" : "Simpan Desa Baru"}</button>
    </form>
  `);
  document.getElementById("form-desa-modal").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    try {
      if (isEdit) {
        const res = await apiFetch("/api/master/desa", { method: "PUT", body: { id: existing.id, ...body, generate_dummy: false } });
        showToast(res.message, "success");
      } else {
        const res = await apiFetch("/api/master/desa", {
          method: "POST",
          body: { ...body, aktif: fd.get("aktif") ? 1 : 0, generate_dummy: Boolean(fd.get("generate_dummy")) },
        });
        showToast(res.message, "success");
      }
      closeModal();
      if (onSaved) onSaved();
    } catch (err) { showToast(err.message, "error"); }
  };
}

function openUserModal(existing, desaList, posList, onSaved) {
  const isEdit = Boolean(existing);
  const initRole = existing?.role || "bidan_desa";
  const initDesaId = existing?.desa_id ? String(existing.desa_id) : "";
  const initPosId = existing?.posyandu_id ? String(existing.posyandu_id) : "";

  openModal(isEdit ? `Edit Petugas — @${existing.username}` : "Tambah Akun Petugas Baru", `
    <form id="form-user-modal" class="form-grid cols-2">
      ${!isEdit ? `
        <div class="form-group"><label>Username *</label><input name="username" class="form-control" required placeholder="Contoh: bidandesa / kaderanggrek" /></div>
        <div class="form-group"><label>Password *</label><input name="password" class="form-control" value="abc12345" required minlength="6" /></div>
      ` : ""}
      <div class="form-group"><label>Nama Lengkap *</label><input name="nama_lengkap" class="form-control" required value="${esc(existing?.nama_lengkap || "")}" /></div>
      <div class="form-group"><label>No. HP</label><input name="no_hp" class="form-control" inputmode="tel" value="${esc(existing?.no_hp || "")}" placeholder="08..." /></div>
      <div class="form-group">
        <label>Peran *</label>
        <select name="role" id="user-role-sel" class="form-control">
          <option value="bidan_desa" ${initRole === "bidan_desa" ? "selected" : ""}>Bidan Desa</option>
          <option value="kader_posyandu" ${initRole === "kader_posyandu" ? "selected" : ""}>Kader Posyandu</option>
          <option value="bidan_koordinator" ${initRole === "bidan_koordinator" ? "selected" : ""}>Bidan Koordinator</option>
          <option value="super_admin" ${initRole === "super_admin" ? "selected" : ""}>Super Admin</option>
        </select>
      </div>
      <div class="form-group">
        <label id="user-desa-label">Desa</label>
        <select name="desa_id" id="user-desa-sel" class="form-control">
          <option value="">-- Semua Wilayah --</option>
          ${desaList.map((d) => `<option value="${d.id}" ${String(d.id) === initDesaId ? "selected" : ""}>${esc(d.nama_desa)}</option>`).join("")}
        </select>
      </div>
      <div class="form-group" style="grid-column:1 / -1;">
        <label id="user-pos-label">Posyandu (khusus Kader Posyandu)</label>
        <select name="posyandu_id" id="user-pos-sel" class="form-control">
          <option value="">-- Pilih Posyandu --</option>
        </select>
      </div>
      <div style="grid-column:1 / -1;"><button type="submit" class="btn btn-primary btn-block">${isEdit ? "Simpan Perubahan User" : "Buat Akun Petugas"}</button></div>
    </form>
  `);

  const roleSel = document.getElementById("user-role-sel");
  const desaSel = document.getElementById("user-desa-sel");
  const posSel = document.getElementById("user-pos-sel");
  const desaLbl = document.getElementById("user-desa-label");
  const posLbl = document.getElementById("user-pos-label");

  const syncPosOptions = (selectedPosId = "") => {
    const dId = desaSel.value;
    const filtered = dId ? posList.filter((p) => String(p.desa_id) === dId) : posList;
    posSel.innerHTML = `<option value="">-- ${dId ? "Pilih Posyandu di Desa Ini" : "Opsional / Pilih Desa Dulu"} --</option>` +
      filtered.map((p) => `<option value="${p.id}" ${String(p.id) === String(selectedPosId) ? "selected" : ""}>${esc(p.nama_desa)} - ${esc(p.nama_posyandu)} (${esc(p.dusun)})</option>`).join("");
  };

  const syncRequirements = () => {
    const r = roleSel.value;
    const needDesa = r === "bidan_desa" || r === "kader_posyandu";
    const needPos = r === "kader_posyandu";
    desaSel.required = needDesa;
    posSel.required = needPos;
    desaLbl.textContent = needDesa ? "Desa *" : "Desa (opsional)";
    posLbl.textContent = needPos ? "Posyandu Tugas Kader *" : "Posyandu (khusus Kader)";
  };

  syncPosOptions(initPosId);
  syncRequirements();
  desaSel.onchange = () => syncPosOptions("");
  roleSel.onchange = syncRequirements;

  document.getElementById("form-user-modal").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    try {
      if (isEdit) {
        const res = await apiFetch("/api/master/users", { method: "PUT", body: { id: existing.id, ...body } });
        showToast(res.message, "success");
      } else {
        const res = await apiFetch("/api/master/users", { method: "POST", body });
        showToast(res.message, "success");
      }
      closeModal();
      if (onSaved) onSaved();
    } catch (err) { showToast(err.message, "error"); }
  };
}

function openAdminPosyanduModal(existing, desaList, preselectedDesaId, onSaved) {
  const isEdit = Boolean(existing);
  const chosenDesa = isEdit ? String(existing.desa_id || "") : String(preselectedDesaId || "");
  openModal(isEdit ? `Edit Posyandu — ${existing.nama_posyandu}` : "Tambah Posyandu per Desa", `
    <form id="form-sa-posyandu" class="form-grid">
      <div class="form-group">
        <label>Desa *</label>
        <select name="desa_id" class="form-control" required ${isEdit ? "disabled" : ""}>
          <option value="">-- Pilih Desa --</option>
          ${desaList.map((d) => `<option value="${d.id}" ${String(d.id) === chosenDesa ? "selected" : ""}>${esc(d.nama_desa)}</option>`).join("")}
        </select>
      </div>
      <div class="form-group"><label>Nama Posyandu *</label><input name="nama_posyandu" class="form-control" required value="${esc(existing?.nama_posyandu || "")}" placeholder="ANGGREK / MELATI" /></div>
      <div class="form-group"><label>Dusun / Blok *</label><input name="dusun" class="form-control" required value="${esc(existing?.dusun || "")}" placeholder="Blok 1" /></div>
      <div class="form-group"><label>Jadwal Rutin Bulanan</label><input name="jadwal_rutin" class="form-control" value="${esc(existing?.jadwal_rutin || "")}" placeholder="Tanggal 10 setiap bulan" /></div>
      <div class="form-group"><label>Nama Kader PJ</label><input name="nama_kader_pj" class="form-control" value="${esc(existing?.nama_kader_pj || "")}" /></div>
      <div class="form-group"><label>No. WA Kader PJ</label><input name="no_wa_kader" class="form-control" inputmode="tel" value="${esc(existing?.no_wa_kader || "")}" placeholder="08..." /></div>
      <button type="submit" class="btn btn-primary btn-block">${isEdit ? "Simpan Perubahan Posyandu" : "Simpan Posyandu"}</button>
    </form>
  `);
  document.getElementById("form-sa-posyandu").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    try {
      if (isEdit) {
        const res = await apiFetch("/api/master/posyandu", { method: "PUT", body: { id: existing.id, ...body } });
        showToast(res.message, "success");
      } else {
        const res = await apiFetch("/api/master/posyandu", { method: "POST", body });
        showToast(res.message, "success");
      }
      closeModal();
      if (onSaved) onSaved();
    } catch (err) { showToast(err.message, "error"); }
  };
}

function openLinkModal(existing, onSaved) {
  const isEdit = Boolean(existing);
  const selectedRoles = isEdit
    ? (Array.isArray(existing.roles_list) ? existing.roles_list : String(existing.target_roles || "kader_posyandu").split(",").filter(Boolean))
    : ["kader_posyandu"];

  openModal(isEdit ? `Edit Tab Link — ${existing.judul}` : "Tambah Tab & Link Form Baru", `
    <div class="alert alert-gold">Link ini akan tampil sebagai <strong>tab menu baru</strong> sesuai nama yang Anda isi (di akhir setelah Export SPM &amp; ANC / Input Laporan) dan langsung dibuka di browser.</div>
    <form id="form-sa-link" class="form-grid">
      <div class="form-group"><label>Nama Tab / Judul Form *</label><input name="judul" class="form-control" required value="${esc(existing?.judul || "")}" placeholder="Contoh: Laporan Siklus Hidup / Form Rujukan" /></div>
      <div class="form-group"><label>URL Google Form / Tautan *</label><input name="url" type="url" class="form-control" required value="${esc(existing?.url || "")}" placeholder="https://forms.gle/... atau https://docs.google.com/forms/..." /></div>
      <div class="form-group">
        <label>Tampilkan untuk User / Peran * (pilih minimal 1)</label>
        <div style="display:flex; flex-direction:column; gap:6px; padding:10px 12px; background:var(--bg); border:1px solid var(--border); border-radius:10px;">
          ${LINK_ROLE_OPTIONS.map((opt) => `
            <label style="display:flex; align-items:center; gap:8px; font-weight:600; color:var(--navy); cursor:pointer;">
              <input type="checkbox" name="target_roles" value="${opt.value}" ${selectedRoles.includes(opt.value) ? "checked" : ""} style="width:18px; height:18px; accent-color:var(--navy);" />
              <span>${esc(opt.label)}</span>
            </label>
          `).join("")}
        </div>
      </div>
      <div class="form-group"><label>Keterangan Singkat (opsional)</label><input name="deskripsi" class="form-control" value="${esc(existing?.deskripsi || "")}" placeholder="Contoh: Diisi setiap akhir bulan melalui browser" /></div>
      <div class="form-group"><label>Urutan Tampil</label><input name="urutan" type="number" min="1" class="form-control" value="${Number(existing?.urutan || 1)}" /></div>
      <button type="submit" class="btn btn-primary btn-block">${isEdit ? "Simpan Perubahan Tab Link" : "Simpan Tab Link"}</button>
    </form>
  `);
  document.getElementById("form-sa-link").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const chosenRoles = fd.getAll("target_roles");
    if (chosenRoles.length === 0) {
      showToast("Pilih minimal 1 target user/peran.", "error");
      return;
    }
    const body = {
      kategori: "custom",
      judul: fd.get("judul"),
      url: fd.get("url"),
      deskripsi: fd.get("deskripsi"),
      urutan: fd.get("urutan"),
      target_roles: chosenRoles,
    };
    try {
      if (isEdit) {
        const res = await apiFetch("/api/master/links", { method: "PUT", body: { id: existing.id, ...body } });
        showToast(res.message, "success");
      } else {
        const res = await apiFetch("/api/master/links", { method: "POST", body });
        showToast(res.message, "success");
      }
      closeModal();
      if (onSaved) onSaved();
    } catch (err) { showToast(err.message, "error"); }
  };
}
