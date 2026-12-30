import { apiFetch } from "../api.js";
import { openKmsModal } from "../kms.js";
import { buildWaLink, closeModal, esc, fmtDate, openModal, refreshIcons, showToast } from "../utils.js";

const K_LABELS = [
  { key: "K1", range: "0–12 mg", hasReq: true },
  { key: "K2", range: "13–24 mg", hasReq: false },
  { key: "K3", range: "25–28 mg", hasReq: false },
  { key: "K4", range: "29–32 mg", hasReq: false },
  { key: "K5", range: "33–36 mg", hasReq: true },
  { key: "K6", range: "37–40 mg", hasReq: false },
];

export async function renderWargaView(container) {
  container.innerHTML = `<div class="card">Memuat Buku KIA Digital Anda...</div>`;
  try {
    const data = await apiFetch("/api/dashboard/warga");
    const { ibu, kehamilan_aktif: hamil, anc, nifas, anak, keluhan } = data;
    const waBidan = buildWaLink(
      ibu.no_wa_bidan,
      `Assalamu'alaikum Ibu Bidan ${ibu.nama_bidan_pj || ""}, saya Ibu ${ibu.nama_lengkap} (${ibu.kode_qr}) ingin berkonsultasi mengenai KIA.`
    );

    container.innerHTML = `
      ${ibu.status_verifikasi === "menunggu" ? `
        <div class="alert alert-gold">
          <i data-lucide="clock"></i>
          <div><strong>Menunggu Persetujuan Bidan Desa:</strong> Profil Anda sudah aktif dan sedang menunggu verifikasi Bidan ${esc(ibu.nama_desa)}.</div>
        </div>
      ` : ""}

      <div class="card" style="background: linear-gradient(135deg, var(--navy) 0%, var(--navy-hover) 100%); color:#fff; border:none;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
          <div>
            <span class="badge badge-gold">${esc(ibu.kode_qr)} • Desa ${esc(ibu.nama_desa)}</span>
            <h2 style="margin:8px 0 4px; color:#fff;">Buku KIA Digital — Ibu ${esc(ibu.nama_lengkap)}</h2>
            <div style="opacity:0.88; font-size:0.88rem;">
              ${esc(ibu.nama_posyandu || ibu.dusun || "-")} • Gol. Darah: <strong>${esc(ibu.gol_darah || "-")}</strong>
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button id="btn-lapor-keluhan" class="btn btn-accent">
              <i data-lucide="message-square-warning"></i> Lapor Keluhan
            </button>
            ${waBidan ? `<a href="${waBidan}" target="_blank" rel="noopener" class="btn btn-wa"><i data-lucide="phone"></i> Chat Bidan</a>` : ""}
          </div>
        </div>
      </div>

      ${hamil ? `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><span class="icon-badge gold"><i data-lucide="baby"></i></span> Status Kehamilan &amp; Monitor K1–K6</h3>
            ${hamil.is_risti ? `<span class="badge badge-red">Perlu Pemantauan Khusus (RESTI)</span>` : `<span class="badge badge-green">Kondisi Terpantau Aman</span>`}
          </div>
          <div class="kpi-grid">
            <div class="kpi-card">
              <div class="icon-badge navy"><i data-lucide="calendar-heart"></i></div>
              <div><div class="kpi-value">${hamil.usia_kehamilan_minggu} mg</div><div class="kpi-label">Usia Hamil (${esc(hamil.kategori_k || "K1")})</div></div>
            </div>
            <div class="kpi-card">
              <div class="icon-badge gold"><i data-lucide="calendar-check"></i></div>
              <div><div class="kpi-value" style="font-size:1.05rem;">${fmtDate(hamil.hpl)}</div><div class="kpi-label">Estimasi HPL</div></div>
            </div>
            <div class="kpi-card">
              <div class="icon-badge green"><i data-lucide="clock"></i></div>
              <div><div class="kpi-value" style="font-size:1.05rem;">${fmtDate(hamil.jadwal_kontrol_berikutnya)}</div><div class="kpi-label">Jadwal Kontrol</div></div>
            </div>
            <div class="kpi-card">
              <div class="icon-badge navy"><i data-lucide="activity"></i></div>
              <div><div class="kpi-value">${anc.length}x</div><div class="kpi-label">Riwayat ANC</div></div>
            </div>
          </div>

          <h4 style="margin:8px 0; color:var(--navy);">Progres Kunjungan K1–K6 (Wajib Puskes, Lab &amp; USG pada K1 &amp; K5)</h4>
          <div class="k-grid-cards">
            ${K_LABELS.map((item) => {
              const st = hamil.k_monitor?.[item.key] || {};
              const isCurrent = hamil.kategori_k === item.key;
              return `
                <div class="k-card ${st.done ? "done" : ""} ${isCurrent ? "current" : ""}">
                  <div style="display:flex; justify-content:space-between; align-items:center;">
                    <strong>${item.key} <small>(${item.range})</small></strong>
                    <span class="badge ${st.done ? "badge-green" : (isCurrent ? "badge-gold" : "badge-navy")}">${st.done ? "Sudah ✓" : (isCurrent ? "Fase Ini" : "Belum")}</span>
                  </div>
                  ${item.hasReq ? `
                    <div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:6px;">
                      <span class="badge ${st.puskes ? "badge-green" : "badge-gold"}">${st.puskes ? "✓" : "○"} Puskes</span>
                      <span class="badge ${st.lab ? "badge-green" : "badge-gold"}">${st.lab ? "✓" : "○"} Lab</span>
                      <span class="badge ${st.usg ? "badge-green" : "badge-gold"}">${st.usg ? "✓" : "○"} USG</span>
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </div>

          ${anc.length > 0 ? `
            <h4 style="margin:12px 0 8px; color:var(--navy);">Riwayat Pemeriksaan ANC Terakhir</h4>
            <div class="mobile-card-list">
              ${anc.map((a) => `
                <div class="record-card ${a.is_risti ? "risti" : ""}">
                  <div class="record-card-top">
                    <strong>${fmtDate(a.tgl_periksa)} (UK ${a.usia_kehamilan_minggu || "-"} mg)</strong>
                    ${a.is_risti ? `<span class="badge badge-red">RESTI</span>` : `<span class="badge badge-green">Normal</span>`}
                  </div>
                  <div style="font-size:0.88rem; color:var(--text-muted);">
                    Tensi: <strong>${a.tensi_sistolik || "-"}/${a.tensi_diastolik || "-"}</strong> •
                    BB: <strong>${a.bb_kg || "-"} kg</strong> •
                    LILA: <strong>${a.lila_cm || "-"} cm</strong> •
                    Hb: <strong>${a.hb_gdl || "-"}</strong>
                  </div>
                  ${a.tindakan ? `<div style="font-size:0.85rem;">Catatan: ${esc(a.tindakan)}</div>` : ""}
                </div>
              `).join("")}
            </div>
          ` : `<p style="color:var(--text-muted);">Belum ada catatan pemeriksaan ANC dari Bidan.</p>`}
        </div>
      ` : ""}

      ${nifas.length > 0 ? `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><span class="icon-badge navy"><i data-lucide="heart-pulse"></i></span> Jadwal Pemantauan Nifas (KF1–KF4)</h3>
          </div>
          <div class="mobile-card-list">
            ${nifas.map((n) => `
              <div class="record-card">
                <div class="record-card-top">
                  <strong>${esc(n.jenis_kf)} — Jadwal ${fmtDate(n.tgl_jadwal)}</strong>
                  <span class="badge ${n.status_kunjungan === "selesai" ? "badge-green" : "badge-gold"}">${n.status_kunjungan === "selesai" ? "Selesai" : "Terjadwal"}</span>
                </div>
                ${n.tgl_kunjungan ? `<small>Diperiksa: ${fmtDate(n.tgl_kunjungan)} • Tensi ${n.tensi_sistolik || "-"}/${n.tensi_diastolik || "-"}</small>` : ""}
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}

      ${anak.length > 0 ? `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title"><span class="icon-badge green"><i data-lucide="syringe"></i></span> Pantauan Imunisasi &amp; Tumbuh Kembang Anak</h3>
          </div>
          ${anak.map((a) => {
            const belumIm = (a.imunisasi || []).filter((im) => im.status !== "sudah");
            const sudahIm = (a.imunisasi || []).filter((im) => im.status === "sudah");
            return `
              <div class="record-card" style="margin-bottom:14px;">
                <div class="record-card-top">
                  <div>
                    <strong style="font-size:1.05rem;">${esc(a.nama_anak)}</strong> (${a.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"})<br>
                    <small>Lahir ${fmtDate(a.tgl_lahir)} • Usia <strong>${a.usia_bulan} bulan</strong></small>
                  </div>
                  <span class="badge badge-navy">Sudah ${sudahIm.length}/${(a.imunisasi || []).length} Imunisasi</span>
                </div>

                <div style="margin-top:8px;">
                  <strong style="color:var(--navy);">Tinggal Imunisasi Berikut (${belumIm.length}):</strong>
                  ${belumIm.length === 0 ? `<div class="alert alert-green" style="margin-top:6px;">Selamat! Imunisasi ananda sudah lengkap semua.</div>` : `
                    <div class="mobile-card-list" style="margin-top:6px;">
                      ${belumIm.map((im) => `
                        <div style="padding:8px 10px; border-radius:10px; background:var(--gold-soft); border:1px solid var(--gold-border);">
                          <div style="display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                            <strong>${esc(im.jenis_vaksin)}</strong>
                            <span class="badge badge-navy">Usia ${Number(im.usia_bulan || 0)} bln • ${fmtDate(im.tgl_jadwal)}</span>
                          </div>
                          ${im.fungsi ? `<div style="font-size:0.82rem; color:var(--navy); margin-top:2px;">Manfaat: ${esc(im.fungsi)}</div>` : ""}
                        </div>
                      `).join("")}
                    </div>
                  `}
                </div>

                ${sudahIm.length > 0 ? `
                  <div style="margin-top:8px; font-size:0.84rem;">
                    <strong style="color:var(--green);">Sudah Diberikan (${sudahIm.length}):</strong>
                    <div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:4px;">
                      ${sudahIm.map((im) => `<span class="badge badge-green">✓ ${esc(im.jenis_vaksin)} (${fmtDate(im.tgl_pemberian)})</span>`).join("")}
                    </div>
                  </div>
                ` : ""}

                <div class="record-card-actions" style="margin-top:10px;">
                  <button class="btn btn-primary btn-sm btn-warga-kms" data-id="${a.id}">
                    <i data-lucide="trending-up"></i> Lihat Grafik KMS
                  </button>
                  <button class="btn btn-outline btn-sm btn-warga-edit-anak" data-id="${a.id}">
                    <i data-lucide="pencil"></i> Edit Nama / Data Bayi
                  </button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      ` : ""}

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><span class="icon-badge red"><i data-lucide="bell-ring"></i></span> Riwayat Laporan Keluhan Saya</h3>
        </div>
        ${keluhan.length === 0 ? `<p style="color:var(--text-muted); margin:0;">Belum ada keluhan yang dikirim.</p>` : `
          <div class="mobile-card-list">
            ${keluhan.map((k) => `
              <div class="record-card ${k.tingkat === "bahaya" ? "risti" : ""}">
                <div class="record-card-top">
                  <span class="badge ${k.tingkat === "bahaya" ? "badge-red" : "badge-gold"}">${esc(k.kategori)} • ${esc(k.tingkat.toUpperCase())}</span>
                  <span class="badge badge-navy">${esc(k.status)}</span>
                </div>
                <div>${esc(k.isi_keluhan)}</div>
                ${k.balasan_bidan ? `<div class="alert alert-green" style="margin:4px 0 0;"><strong>Balasan Bidan:</strong> ${esc(k.balasan_bidan)}</div>` : ""}
              </div>
            `).join("")}
          </div>
        `}
      </div>
    `;

    refreshIcons();

    container.querySelectorAll(".btn-warga-edit-anak").forEach((b) => {
      b.onclick = () => {
        const child = anak.find((x) => x.id === Number(b.dataset.id));
        if (!child) return;
        openModal(`Perbarui Data Bayi — ${child.nama_anak}`, `
          <div class="alert alert-gold">Ibu dapat mengganti nama sementara (<em>Bayi Ibu ...</em>) menjadi nama lengkap bayi yang sudah diberikan.</div>
          <form id="form-warga-edit-anak" class="form-grid">
            <div class="form-group"><label>Nama Lengkap Bayi / Anak *</label><input name="nama_anak" class="form-control" required value="${esc(child.nama_anak)}" /></div>
            <div class="form-group"><label>Jenis Kelamin</label><select name="jenis_kelamin" class="form-control"><option value="L" ${child.jenis_kelamin === "L" ? "selected" : ""}>Laki-laki</option><option value="P" ${child.jenis_kelamin === "P" ? "selected" : ""}>Perempuan</option></select></div>
            <div class="form-group"><label>NIK Anak (jika sudah ada)</label><input name="nik_anak" class="form-control" inputmode="numeric" maxlength="16" value="${esc(child.nik_anak || "")}" /></div>
            <button type="submit" class="btn btn-primary btn-block"><i data-lucide="save"></i> Simpan Data Bayi</button>
          </form>
        `);
        document.getElementById("form-warga-edit-anak").onsubmit = async (e) => {
          e.preventDefault();
          const body = { action: "update_profil", ...Object.fromEntries(new FormData(e.target).entries()) };
          try {
            const res = await apiFetch(`/api/balita/${child.id}`, { method: "PUT", body });
            showToast(res.message, "success");
            closeModal();
            renderWargaView(container);
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    });

    container.querySelectorAll(".btn-warga-kms").forEach((b) => {
      b.onclick = () => {
        const child = anak.find((x) => x.id === Number(b.dataset.id));
        if (child) openKmsModal(child, child.penimbangan || []);
      };
    });

    document.getElementById("btn-lapor-keluhan").onclick = () => {
      openModal("Kirim Laporan Keluhan ke Bidan Desa", `
        <form id="form-keluhan-warga" class="form-grid">
          <div class="form-group">
            <label>Kategori</label>
            <select name="kategori" class="form-control">
              <option value="Kehamilan">Kehamilan</option>
              <option value="Bahaya">Tanda Bahaya (Pendarahan / Kencang / Demam Tinggi)</option>
              <option value="Nifas">Masa Nifas</option>
              <option value="Balita">Kesehatan Balita</option>
            </select>
          </div>
          <div class="form-group">
            <label>Tingkat Keparahan</label>
            <select name="tingkat" class="form-control">
              <option value="ringan">Ringan (Konsultasi Biasa)</option>
              <option value="sedang">Sedang (Perlu Diperiksa)</option>
              <option value="bahaya">BAHAYA / DARURAT (Masuk Prioritas Merah Bidan)</option>
            </select>
          </div>
          <div class="form-group">
            <label>Jelaskan Keluhan Anda *</label>
            <textarea name="isi_keluhan" class="form-control" required placeholder="Contoh: Pusing hebat, pandangan kabur, kaki bengkak sejak kemarin..."></textarea>
          </div>
          <button type="submit" class="btn btn-primary btn-block">Kirim Laporan</button>
        </form>
      `);

      document.getElementById("form-keluhan-warga").onsubmit = async (e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.target).entries());
        try {
          const res = await apiFetch("/api/keluhan", { method: "POST", body });
          showToast(res.message, "success");
          closeModal();
          renderWargaView(container);
        } catch (err) { showToast(err.message, "error"); }
      };
    };
  } catch (err) {
    container.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
  }
}
