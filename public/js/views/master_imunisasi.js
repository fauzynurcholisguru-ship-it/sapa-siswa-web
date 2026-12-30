import { apiFetch } from "../api.js";
import { closeModal, esc, openModal, refreshIcons, showToast } from "../utils.js";

export async function openMasterImunisasiModal(user, onChanged) {
  openModal("Atur Tabel Master Imunisasi Desa", `<p>Memuat daftar imunisasi...</p>`);

  const draw = async () => {
    try {
      const res = await apiFetch("/api/master/imunisasi");
      const list = res.data || [];

      openModal("Atur Tabel Master Imunisasi Desa", `
        <div class="alert alert-gold">
          <i data-lucide="syringe"></i>
          <div>Bidan dapat menambah, mengubah, atau menghapus jadwal imunisasi beserta <strong>fungsi/manfaatnya</strong> dan <strong>usia pemberian (bulan)</strong>. Daftar ini otomatis dipakai untuk memantau imunisasi bayi baru lahir &amp; balita.</div>
        </div>

        <form id="form-add-master-imun" class="card" style="background:var(--bg); margin-bottom:14px;">
          <div style="font-weight:700; color:var(--navy); margin-bottom:8px;">+ Tambah Jenis Imunisasi Baru</div>
          <div class="form-grid cols-2">
            <div class="form-group">
              <label>Nama Imunisasi *</label>
              <input name="nama_vaksin" class="form-control" required placeholder="Contoh: JE / Influenza / Rotavirus" />
            </div>
            <div class="form-group">
              <label>Usia Pemberian (Bulan) *</label>
              <input name="usia_bulan" type="number" min="0" max="60" value="0" class="form-control" required />
            </div>
            <div class="form-group" style="grid-column:1 / -1;">
              <label>Fungsi / Manfaat Imunisasi *</label>
              <input name="fungsi" class="form-control" required placeholder="Contoh: Melindungi bayi dari penyakit ..." />
            </div>
            <div style="grid-column:1 / -1;">
              <button type="submit" class="btn btn-primary btn-sm btn-block">+ Tambahkan ke Daftar Imunisasi</button>
            </div>
          </div>
        </form>

        <div style="font-weight:700; color:var(--navy); margin-bottom:8px;">Daftar Imunisasi Aktif (${list.length})</div>
        <div class="mobile-card-list">
          ${list.map((m) => `
            <div class="record-card">
              <div class="record-card-top">
                <div>
                  <strong>${esc(m.nama_vaksin)}</strong>
                  <span class="badge badge-gold">Usia ${Number(m.usia_bulan || 0)} bulan</span>
                  <div style="font-size:0.84rem; color:var(--text-muted); margin-top:3px;">${esc(m.fungsi || "-")}</div>
                </div>
                <div style="display:flex; gap:6px;">
                  <button class="btn btn-outline btn-sm btn-edit-mimun" data-id="${m.id}">Edit</button>
                  <button class="btn btn-danger btn-sm btn-del-mimun" data-id="${m.id}" data-nama="${esc(m.nama_vaksin)}">Hapus</button>
                </div>
              </div>
            </div>
          `).join("")}
        </div>
      `);

      document.getElementById("form-add-master-imun").onsubmit = async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target).entries());
        try {
          const r = await apiFetch("/api/master/imunisasi", { method: "POST", body });
          showToast(r.message, "success");
          if (onChanged) onChanged();
          draw();
        } catch (err) { showToast(err.message, "error"); }
      };

      document.querySelectorAll(".btn-edit-mimun").forEach((b) => {
        b.onclick = () => {
          const item = list.find((x) => Number(x.id) === Number(b.dataset.id));
          if (!item) return;
          openModal(`Edit Imunisasi — ${item.nama_vaksin}`, `
            <form id="form-edit-mimun" class="form-grid">
              <div class="form-group"><label>Nama Imunisasi *</label><input name="nama_vaksin" class="form-control" required value="${esc(item.nama_vaksin)}" /></div>
              <div class="form-group"><label>Usia Pemberian (Bulan) *</label><input name="usia_bulan" type="number" min="0" max="60" class="form-control" required value="${Number(item.usia_bulan || 0)}" /></div>
              <div class="form-group"><label>Fungsi / Manfaat *</label><textarea name="fungsi" class="form-control" required>${esc(item.fungsi || "")}</textarea></div>
              <div style="display:flex; gap:8px;">
                <button type="button" id="btn-back-mimun" class="btn btn-outline">Kembali</button>
                <button type="submit" class="btn btn-primary" style="flex:1;">Simpan Perubahan</button>
              </div>
            </form>
          `);
          document.getElementById("btn-back-mimun").onclick = draw;
          document.getElementById("form-edit-mimun").onsubmit = async (e) => {
            e.preventDefault();
            const body = { id: item.id, ...Object.fromEntries(new FormData(e.target).entries()) };
            try {
              const r = await apiFetch("/api/master/imunisasi", { method: "PUT", body });
              showToast(r.message, "success");
              if (onChanged) onChanged();
              draw();
            } catch (err) { showToast(err.message, "error"); }
          };
        };
      });

      document.querySelectorAll(".btn-del-mimun").forEach((b) => {
        b.onclick = async () => {
          if (!confirm(`Hapus "${b.dataset.nama}" dari daftar imunisasi desa?`)) return;
          try {
            const r = await apiFetch(`/api/master/imunisasi?id=${b.dataset.id}`, { method: "DELETE" });
            showToast(r.message, "success");
            if (onChanged) onChanged();
            draw();
          } catch (err) { showToast(err.message, "error"); }
        };
      });
    } catch (err) {
      openModal("Gagal Memuat Master Imunisasi", `<div class="alert alert-red">${esc(err.message)}</div>`);
    }
  };

  draw();
}
