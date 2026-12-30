import { apiFetch, loadPosyanduCache, savePosyanduCache } from "../api.js";
import { exportSingleSheetExcel } from "../excel.js";
import { openQrScannerModal } from "../qr.js";
import { buildWaLink, closeModal, debounce, esc, fmtDate, openModal, refreshIcons, showToast, todayISO } from "../utils.js";
import { openDaftarKilatModal } from "./bidan.js";
import { openMasterImunisasiModal } from "./master_imunisasi.js";

function buildImunisasiWaLink(anakInfo, imItem) {
  const namaIbu = anakInfo.nama_ibu || "Ibu";
  const namaAnak = anakInfo.nama_anak || "Bayi/Balita";
  const fungsiTxt = imItem.fungsi ? ` (Manfaat: ${imItem.fungsi})` : "";
  const msg = `Assalamu'alaikum Ibu ${namaIbu}, mengingatkan jadwal imunisasi *${imItem.jenis_vaksin}* (usia ${imItem.usia_bulan ?? 0} bulan) untuk ananda *${namaAnak}*${fungsiTxt}. Jadwal: ${fmtDate(imItem.tgl_jadwal)}. Mohon hadir ke Posyandu/Bidan membawa Buku KIA. Terima kasih — SAHABAT BUNDA.`;
  if (anakInfo.tipe_kontak === "kader") {
    return buildWaLink(anakInfo.no_wa_kader, `Assalamu'alaikum Ibu Kader ${anakInfo.nama_kader_pj || ""}, mohon titip ingatkan Ibu ${namaIbu} (${anakInfo.kode_qr}) untuk imunisasi *${imItem.jenis_vaksin}* ananda *${namaAnak}* (${fmtDate(imItem.tgl_jadwal)}).`);
  }
  return buildWaLink(anakInfo.no_wa, msg);
}

export async function openImunisasiAnakModal(anakId, user, onUpdated) {
  openModal("Pantauan & Klaim Imunisasi Anak", `<p>Memuat jadwal imunisasi...</p>`);

  const draw = async () => {
    try {
      const res = await apiFetch(`/api/balita/imunisasi?anak_id=${anakId}`);
      const anak = res.anak;
      const list = res.data || [];
      const belum = list.filter((x) => x.status !== "sudah");
      const sudah = list.filter((x) => x.status === "sudah");
      const canClaim = ["super_admin", "bidan_desa", "kader_posyandu"].includes(user.role);

      openModal(`Imunisasi — ${anak.nama_anak} (${anak.usia_bulan} bln)`, `
        <div class="record-card" style="background:var(--bg); margin-bottom:12px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <div>
              <strong>Ibu ${esc(anak.nama_ibu)}</strong> <span class="badge badge-navy">${esc(anak.kode_qr)}</span><br>
              <small>Lahir: ${fmtDate(anak.tgl_lahir)} • Usia: <strong>${anak.usia_bulan} bulan</strong></small>
            </div>
            <div>
              <span class="badge badge-green">Sudah: ${sudah.length}</span>
              <span class="badge badge-gold">Belum: ${belum.length}</span>
            </div>
          </div>
          ${canClaim ? `
            <div style="margin-top:6px;">
              <button id="btn-sync-master-imun" class="btn btn-outline btn-sm"><i data-lucide="refresh-cw"></i> Sinkronkan dari Master Imunisasi Desa</button>
            </div>
          ` : ""}
        </div>

        <h4 style="margin:8px 0; color:var(--navy);">Belum Imunisasi (${belum.length})</h4>
        ${belum.length === 0 ? `<div class="alert alert-green">Semua jadwal imunisasi ananda sudah lengkap!</div>` : `
          <div class="mobile-card-list" style="margin-bottom:14px;">
            ${belum.map((im) => {
              const wa = buildImunisasiWaLink(anak, im);
              const isDue = Number(im.usia_bulan || 0) <= Number(anak.usia_bulan || 0);
              return `
                <div class="record-card ${isDue ? "kuning" : ""}">
                  <div class="record-card-top">
                    <div>
                      <strong>${esc(im.jenis_vaksin)}</strong>
                      <span class="badge ${isDue ? "badge-red" : "badge-navy"}">Usia ${Number(im.usia_bulan || 0)} bln</span>
                      <div style="font-size:0.83rem; color:var(--text-muted); margin-top:2px;">${esc(im.fungsi || "Imunisasi dasar/lanjutan anak")}</div>
                      <small style="color:var(--navy);">Jadwal: <strong>${fmtDate(im.tgl_jadwal)}</strong></small>
                    </div>
                  </div>
                  <div class="record-card-actions">
                    ${canClaim ? `<button class="btn btn-excel btn-sm btn-klaim-imun" data-id="${im.id}" data-next="sudah"><i data-lucide="check-circle-2"></i> Klaim Sudah Imunisasi</button>` : ""}
                    ${wa ? `<a href="${wa}" target="_blank" rel="noopener" class="btn btn-wa btn-sm"><i data-lucide="send"></i> Ingatkan via WA</a>` : `<span class="badge badge-gold">No WA belum diisi</span>`}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `}

        ${sudah.length > 0 ? `
          <h4 style="margin:8px 0; color:var(--green);">Sudah Imunisasi (${sudah.length})</h4>
          <div class="mobile-card-list">
            ${sudah.map((im) => `
              <div class="record-card" style="background:#F0FDF4; border-color:#BBF7D0;">
                <div class="record-card-top">
                  <div>
                    <strong>${esc(im.jenis_vaksin)}</strong> <span class="badge badge-green">Sudah ✓</span>
                    <div style="font-size:0.82rem; color:var(--text-muted);">${esc(im.fungsi || "")}</div>
                    <small>Diberikan: <strong>${fmtDate(im.tgl_pemberian)}</strong> (Usia ${Number(im.usia_bulan || 0)} bln)</small>
                  </div>
                  ${canClaim ? `<button class="btn btn-outline btn-sm btn-klaim-imun" data-id="${im.id}" data-next="belum">Batal</button>` : ""}
                </div>
              </div>
            `).join("")}
          </div>
        ` : ""}
      `);

      const btnSync = document.getElementById("btn-sync-master-imun");
      if (btnSync) {
        btnSync.onclick = async () => {
          try {
            const r = await apiFetch("/api/balita/imunisasi", { method: "POST", body: { anak_id: anakId } });
            showToast(r.message, "success");
            draw();
          } catch (err) { showToast(err.message, "error"); }
        };
      }

      document.querySelectorAll(".btn-klaim-imun").forEach((b) => {
        b.onclick = async () => {
          try {
            const r = await apiFetch("/api/balita/imunisasi", { method: "PUT", body: { id: Number(b.dataset.id), status: b.dataset.next } });
            showToast(r.message, "success");
            if (onUpdated) onUpdated();
            draw();
          } catch (err) { showToast(err.message, "error"); }
        };
      });
    } catch (err) {
      openModal("Gagal Memuat Imunisasi", `<div class="alert alert-red">${esc(err.message)}</div>`);
    }
  };
  draw();
}

export async function renderBalitaView(container, user, { initialPosyanduId = "" } = {}) {
  const canFilterDesa = ["super_admin", "bidan_koordinator"].includes(user.role);
  let cachedList = [];
  let desaList = [];
  let allPosyanduList = [];
  let posyanduList = [];
  let q = "";
  let filterDesaId = user.desa_id ? String(user.desa_id) : "";
  let filterPosId = initialPosyanduId ? String(initialPosyanduId) : "";
  const getCacheKey = () => `balita_desa_${filterDesaId || "all"}_pos_${user.posyandu_id || "all"}`;
  const canManageMaster = ["super_admin", "bidan_desa"].includes(user.role);

  if (canFilterDesa) {
    try {
      const dRes = await apiFetch("/api/master/desa");
      desaList = dRes.data || [];
    } catch {}
  }
  if (user.role !== "kader_posyandu") {
    try {
      const pRes = await apiFetch(`/api/master/posyandu?desa_id=${filterDesaId || ""}`);
      allPosyanduList = pRes.data || [];
      posyanduList = allPosyanduList;
    } catch {}
  }

  container.innerHTML = `
    <div class="toolbar">
      <div>
        <h2 style="margin:0; color:var(--navy);">Balita &amp; Imunisasi</h2>
        <small style="color:var(--text-muted);" id="balita-cache-status">Memuat data anak...</small>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        ${canManageMaster ? `<button id="btn-master-imun" class="btn btn-accent btn-sm"><i data-lucide="syringe"></i> Atur Master Imunisasi</button>` : ""}
        <button id="btn-balita-scan" class="btn btn-outline btn-sm"><i data-lucide="qr-code"></i> Scan QR</button>
        <button id="btn-balita-daftar" class="btn btn-primary btn-sm"><i data-lucide="baby"></i> + Daftar Balita</button>
        <button id="btn-balita-excel" class="btn btn-excel btn-sm"><i data-lucide="file-spreadsheet"></i> Excel</button>
      </div>
    </div>

    <div class="card">
      <div class="kohort-filters" style="margin-bottom:12px;">
        <div class="form-group">
          <label>Cari Nama Anak / Ibu / Kode QR</label>
          <input id="balita-search" class="form-control" placeholder="Ketik nama anak, nama ibu, atau kode QR..." />
        </div>
        ${canFilterDesa && desaList.length > 0 ? `
          <div class="form-group">
            <label>Filter Desa</label>
            <select id="balita-filter-desa" class="form-control">
              <option value="">Semua Desa</option>
              ${desaList.map((d) => `<option value="${d.id}" ${String(d.id) === filterDesaId ? "selected" : ""}>${esc(d.nama_desa)}</option>`).join("")}
            </select>
          </div>
        ` : ""}
        ${user.role !== "kader_posyandu" ? `
          <div class="form-group">
            <label>Filter Posyandu</label>
            <select id="balita-filter-pos" class="form-control">
              <option value="">Semua Posyandu</option>
              ${posyanduList.map((p) => `<option value="${p.id}" ${String(p.id) === filterPosId ? "selected" : ""}>${esc(p.nama_posyandu)}${canFilterDesa && !filterDesaId && p.nama_desa ? ` (${esc(p.nama_desa)})` : ""}</option>`).join("")}
            </select>
          </div>
        ` : ""}
      </div>
      <div id="balita-list-box">Memuat data anak...</div>
    </div>
  `;
  refreshIcons();

  const renderList = () => {
    const filtered = cachedList.filter((b) => {
      if (filterDesaId && String(b.desa_id || "") !== filterDesaId) return false;
      if (filterPosId && String(b.posyandu_id || "") !== filterPosId) return false;
      if (!q) return true;
      const hay = `${b.nama_anak} ${b.nama_ibu} ${b.nik_ibu || ""} ${b.nik_anak || ""} ${b.kode_qr} ${b.dusun || ""} ${b.nama_posyandu || ""}`.toLowerCase();
      return hay.includes(q.toLowerCase());
    });

    const box = document.getElementById("balita-list-box");
    if (filtered.length === 0) {
      box.innerHTML = `<p style="color:var(--text-muted); text-align:center;">Tidak ada data anak yang cocok.</p>`;
      return;
    }

    box.innerHTML = `
      <div class="mobile-card-list">
        ${filtered.map((b) => {
          const is5Plus = Number(b.usia_bulan || 0) >= 60;
          const isDead = Number(b.status_meninggal || 0) === 1;
          const doneIm = Number(b.imunisasi_selesai || 0);
          const totIm = Number(b.imunisasi_total || 0);
          return `
            <div class="record-card ${isDead ? "risti" : ""}">
              <div class="record-card-top">
                <div>
                  <strong>${esc(b.nama_anak)}</strong> (${b.jenis_kelamin}) • Usia <strong>${b.usia_bulan} bln</strong>
                  <div style="font-size:0.84rem; color:var(--text-muted);">Ibu ${esc(b.nama_ibu)} (${esc(b.kode_qr)}) • ${esc(b.nama_posyandu || b.dusun || "-")}</div>
                  <div style="font-size:0.82rem; color:var(--text-muted); margin-top:2px;">NIK Ibu: ${b.nik_ibu ? `<strong>${esc(b.nik_ibu)}</strong>` : `<span style="color:var(--red); font-weight:600;">Belum ada</span>`}</div>
                  <div style="margin-top:4px; display:flex; gap:6px; flex-wrap:wrap;">
                    <span class="badge badge-navy">Imunisasi: ${doneIm}/${totIm}</span>
                    ${isDead
                      ? `<span class="badge badge-red">Meninggal (${fmtDate(b.tgl_meninggal)})</span>`
                      : (is5Plus ? `<span class="badge badge-gold">&ge; 5 Tahun</span>` : `<span class="badge badge-green">Aktif</span>`)}
                  </div>
                </div>
              </div>
              <div class="record-card-actions">
                ${!isDead ? `<button class="btn btn-primary btn-sm btn-anak-imun" data-id="${b.id}"><i data-lucide="syringe"></i> Imunisasi (Klaim / WA)</button>` : ""}
                ${canManageMaster ? `<button class="btn btn-outline btn-sm btn-anak-edit" data-id="${b.id}"><i data-lucide="pencil"></i> Edit Profil Balita</button>` : ""}
                ${!isDead && canManageMaster ? `<button class="btn btn-outline btn-sm btn-anak-meninggal" data-id="${b.id}" data-nama="${esc(b.nama_anak)}">Catat Meninggal</button>` : ""}
                ${canManageMaster ? `<button class="btn btn-danger btn-sm btn-anak-hapus" data-id="${b.id}" data-nama="${esc(b.nama_anak)}" data-usia="${b.usia_bulan}"><i data-lucide="trash-2"></i> Hapus</button>` : ""}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
    refreshIcons();

    box.querySelectorAll(".btn-anak-imun").forEach((btn) => {
      btn.onclick = () => openImunisasiAnakModal(Number(btn.dataset.id), user, () => fetchAndCache(true));
    });
    box.querySelectorAll(".btn-anak-edit").forEach((btn) => {
      btn.onclick = () => {
        const child = cachedList.find((x) => Number(x.id) === Number(btn.dataset.id));
        if (!child) return;
        const posOpts = allPosyanduList.filter((p) => !child.desa_id || Number(p.desa_id) === Number(child.desa_id));
        openModal(`Edit Profil Balita — ${child.nama_anak}`, `
          <form id="form-bidan-edit-anak" class="form-grid cols-2">
            <div class="form-group" style="grid-column:1 / -1;"><label>Nama Lengkap Bayi / Balita *</label><input name="nama_anak" class="form-control" required value="${esc(child.nama_anak)}" /></div>
            <div class="form-group"><label>Jenis Kelamin *</label><select name="jenis_kelamin" class="form-control"><option value="L" ${child.jenis_kelamin === "L" ? "selected" : ""}>Laki-laki</option><option value="P" ${child.jenis_kelamin === "P" ? "selected" : ""}>Perempuan</option></select></div>
            <div class="form-group"><label>Tanggal Lahir *</label><input name="tgl_lahir" type="date" class="form-control" required value="${esc((child.tgl_lahir || "").slice(0, 10))}" /></div>
            <div class="form-group"><label>NIK Anak (opsional)</label><input name="nik_anak" class="form-control" inputmode="numeric" maxlength="16" value="${esc(child.nik_anak || "")}" placeholder="16 digit" /></div>
            <div class="form-group">
              <label>Posyandu Wilayah</label>
              <select name="posyandu_id" class="form-control">
                <option value="">-- Pilih Posyandu --</option>
                ${posOpts.map((p) => `<option value="${p.id}" ${Number(child.posyandu_id) === Number(p.id) ? "selected" : ""}>${esc(p.nama_posyandu)} (${esc(p.dusun)})</option>`).join("")}
              </select>
            </div>
            <div class="form-group"><label>BB Lahir (kg)</label><input name="bb_lahir_kg" type="number" step="0.05" class="form-control" value="${child.bb_lahir_kg ?? ""}" /></div>
            <div class="form-group"><label>PB Lahir (cm)</label><input name="pb_lahir_cm" type="number" step="0.1" class="form-control" value="${child.pb_lahir_cm ?? ""}" /></div>
            <div class="form-group" style="grid-column:1 / -1;"><label>LK Lahir (cm)</label><input name="lk_lahir_cm" type="number" step="0.1" class="form-control" value="${child.lk_lahir_cm ?? ""}" /></div>
            <div style="grid-column:1 / -1;"><button type="submit" class="btn btn-primary btn-block"><i data-lucide="save"></i> Simpan Profil Balita</button></div>
          </form>
        `);
        document.getElementById("form-bidan-edit-anak").onsubmit = async (e) => {
          e.preventDefault();
          const body = { action: "update_profil", ...Object.fromEntries(new FormData(e.target).entries()) };
          try {
            const res = await apiFetch(`/api/balita/${child.id}`, { method: "PUT", body });
            showToast(res.message, "success");
            closeModal();
            fetchAndCache(true);
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    });
    box.querySelectorAll(".btn-anak-meninggal").forEach((btn) => {
      btn.onclick = () => {
        openModal(`Catat Kematian Anak — ${btn.dataset.nama}`, `
          <div class="alert alert-red">Data anak akan tetap disimpan sebagai arsip kematian (tidak dihapus).</div>
          <form id="form-anak-meninggal" class="form-grid">
            <div class="form-group"><label>Tanggal Meninggal</label><input name="tgl_meninggal" type="date" class="form-control" value="${todayISO()}" required /></div>
            <div class="form-group"><label>Keterangan</label><input name="alasan_meninggal" class="form-control" placeholder="Catatan kematian anak" /></div>
            <button type="submit" class="btn btn-danger btn-block">Simpan Data Kematian Anak</button>
          </form>
        `);
        document.getElementById("form-anak-meninggal").onsubmit = async (e) => {
          e.preventDefault();
          try {
            const res = await apiFetch(`/api/balita/${btn.dataset.id}`, {
              method: "PUT",
              body: { action: "catat_meninggal", ...Object.fromEntries(new FormData(e.target).entries()) },
            });
            showToast(res.message, "success");
            closeModal();
            fetchAndCache(true);
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    });
    box.querySelectorAll(".btn-anak-hapus").forEach((btn) => {
      btn.onclick = () => {
        openModal(`Hapus Data Balita — ${btn.dataset.nama}`, `
          <div class="alert alert-red">Hapus permanen data balita <strong>${esc(btn.dataset.nama)}</strong> (usia ${btn.dataset.usia} bulan) beserta riwayat penimbangan dan imunisasinya?</div>
          <div style="display:flex; gap:8px; justify-content:flex-end;">
            <button id="btn-batal-hapus-anak" class="btn btn-outline">Batal</button>
            <button id="btn-ok-hapus-anak" class="btn btn-danger">Ya, Hapus</button>
          </div>
        `);
        document.getElementById("btn-batal-hapus-anak").onclick = closeModal;
        document.getElementById("btn-ok-hapus-anak").onclick = async () => {
          try {
            const res = await apiFetch(`/api/balita/${btn.dataset.id}`, { method: "DELETE" });
            showToast(res.message, "success");
            closeModal();
            fetchAndCache(true);
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    });
  };

  const fetchAndCache = async (forceOnline = false) => {
    const statusEl = document.getElementById("balita-cache-status");
    const ck = getCacheKey();
    const cached = loadPosyanduCache(ck);
    if (cached && !forceOnline) {
      cachedList = cached.data || [];
      statusEl.textContent = `Cache lokal aktif (${cachedList.length} anak).`;
      renderList();
    }
    if (navigator.onLine) {
      try {
        const qs = new URLSearchParams({ cache_mode: "1", ...(filterDesaId ? { desa_id: filterDesaId } : {}) });
        const res = await apiFetch(`/api/balita?${qs}`);
        cachedList = res.data || [];
        savePosyanduCache(ck, cachedList);
        statusEl.textContent = `Tersinkronisasi (${cachedList.length} anak tersimpan di database).`;
        renderList();
      } catch (err) {
        if (!cached) statusEl.textContent = `Gagal memuat: ${err.message}`;
      }
    }
  };

  document.getElementById("balita-search").addEventListener("input", debounce((e) => { q = e.target.value.trim(); renderList(); }, 250));
  const posSel = document.getElementById("balita-filter-pos");
  if (posSel) posSel.onchange = (e) => { filterPosId = e.target.value; renderList(); };
  const desaSel = document.getElementById("balita-filter-desa");
  if (desaSel) {
    desaSel.onchange = (e) => {
      filterDesaId = e.target.value;
      filterPosId = "";
      posyanduList = filterDesaId
        ? allPosyanduList.filter((p) => String(p.desa_id) === filterDesaId)
        : allPosyanduList;
      if (posSel) {
        posSel.innerHTML = `<option value="">Semua Posyandu</option>` +
          posyanduList.map((p) => `<option value="${p.id}">${esc(p.nama_posyandu)}${!filterDesaId && p.nama_desa ? ` (${esc(p.nama_desa)})` : ""}</option>`).join("");
      }
      fetchAndCache(true);
    };
  }
  const btnMaster = document.getElementById("btn-master-imun");
  if (btnMaster) btnMaster.onclick = () => openMasterImunisasiModal(user, () => fetchAndCache(true));
  document.getElementById("btn-balita-daftar").onclick = () => openDaftarKilatModal(user, () => fetchAndCache(true), "balita");
  document.getElementById("btn-balita-scan").onclick = () => {
    openQrScannerModal((kode) => {
      document.getElementById("balita-search").value = kode;
      q = kode;
      renderList();
    });
  };
  document.getElementById("btn-balita-excel").onclick = () => {
    exportSingleSheetExcel("Data_Bayi_Balita", user.nama_desa || "Desa", cachedList, todayISO().slice(0, 7));
  };

  fetchAndCache(false);
}
