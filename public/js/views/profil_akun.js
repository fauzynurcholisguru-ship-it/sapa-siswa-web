import { apiFetch } from "../api.js";
import { esc, refreshIcons, roleLabel, showToast } from "../utils.js";

export function renderProfilAkunView(container, user, onUserUpdated) {
  container.innerHTML = `
    <div class="toolbar">
      <div>
        <h2 style="margin:0; color:var(--navy);">Pengaturan Akun Saya</h2>
        <small style="color:var(--text-muted);">Perbarui nama tampilan, nomor HP, atau ganti password akun Anda.</small>
      </div>
    </div>

    <div class="card" style="max-width:560px;">
      <div class="card-header">
        <h3 class="card-title"><span class="icon-badge navy"><i data-lucide="user-cog"></i></span> Profil ${esc(roleLabel(user.role))}</h3>
        <span class="badge badge-gold">@${esc(user.username || "-")}</span>
      </div>

      <form id="form-edit-profil-saya" class="form-grid">
        <div class="form-group">
          <label>Nama Lengkap *</label>
          <input name="nama_lengkap" class="form-control" required value="${esc(user.nama_lengkap || "")}" />
        </div>
        <div class="form-group">
          <label>No. HP / WhatsApp</label>
          <input name="no_hp" class="form-control" inputmode="tel" value="${esc(user.no_hp || "")}" placeholder="08xxxxxxxxxx" />
        </div>

        <div style="border-top:1px solid var(--border); padding-top:12px; margin-top:4px;">
          <strong style="color:var(--navy);">Ganti Password (Opsional)</strong>
          <small style="display:block; color:var(--text-muted);">Kosongkan jika tidak ingin mengubah password.</small>
        </div>

        <div class="form-group">
          <label>Password Lama</label>
          <input name="old_password" type="password" class="form-control" placeholder="Isi password saat ini" />
        </div>
        <div class="form-group">
          <label>Password Baru (min. 6 karakter)</label>
          <input name="new_password" type="password" minlength="6" class="form-control" placeholder="Isi password baru" />
        </div>

        <button type="submit" class="btn btn-primary btn-block">
          <i data-lucide="save"></i> Simpan Perubahan Profil
        </button>
      </form>

      <div class="alert alert-gold" style="margin-top:14px; margin-bottom:0;">
        <i data-lucide="info"></i>
        <div>Lupa password? <strong>Bidan Desa</strong> dapat mereset password Kader, dan <strong>Super Admin</strong> dapat mereset semua akun ke password default <strong>abc12345</strong>.</div>
      </div>
    </div>
  `;
  refreshIcons();

  document.getElementById("form-edit-profil-saya").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    try {
      const res = await apiFetch("/api/auth/profile", { method: "PUT", body });
      showToast(res.message, "success");
      if (res.user && onUserUpdated) onUserUpdated(res.user);
    } catch (err) {
      showToast(err.message, "error");
    }
  };
}
