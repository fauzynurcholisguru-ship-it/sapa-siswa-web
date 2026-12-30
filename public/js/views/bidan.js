import { apiFetch } from "../api.js";
import { exportSingleSheetExcel } from "../excel.js";
import { openQrScannerModal, printQrStickers } from "../qr.js";
import {
  buildReminderWaLink,
  buildTitipKaderWaLink,
  buildWaLink,
  calcHPLClient,
  closeModal,
  debounce,
  esc,
  fmtDate,
  openModal,
  refreshIcons,
  showToast,
  todayISO,
} from "../utils.js";
import { openImunisasiAnakModal } from "./balita.js";

const K_SPEC = [
  { key: "K1", range: "0–12 minggu", hasReq: true },
  { key: "K2", range: "13–24 minggu", hasReq: false },
  { key: "K3", range: "25–28 minggu", hasReq: false },
  { key: "K4", range: "29–32 minggu", hasReq: false },
  { key: "K5", range: "33–36 minggu", hasReq: true },
  { key: "K6", range: "37–40 minggu", hasReq: false },
];

let radarChartK = null;
let radarChartKondisi = null;
let radarChartBalita = null;

// ============================================================================
// A. DASHBOARD BIDAN INTERAKTIF (RAMAH BIDAN AWAM / SEPUH + FILTER + DIAGRAM)
// ============================================================================
export async function renderRadarView(container, user) {
  let posyanduList = [];
  if (user.role !== "kader_posyandu") {
    try {
      const pRes = await apiFetch(`/api/master/posyandu?desa_id=${user.desa_id || ""}`);
      posyanduList = pRes.data || [];
    } catch {}
  }

  let filterState = {
    posyandu_id: user.role === "kader_posyandu" ? String(user.posyandu_id || "") : "",
  };

  container.innerHTML = `
    <div class="toolbar">
      <div>
        <h2 style="margin:0; color:var(--navy); font-size:1.3rem;">Beranda Pemantauan Bidan</h2>
        <small style="color:var(--text-muted); font-size:0.88rem;">
          ${esc(user.role === "kader_posyandu" ? (user.nama_posyandu || user.nama_desa || "Posyandu") : (user.nama_desa || "Semua Wilayah"))} • ${fmtDate(todayISO())}
        </small>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button id="btn-radar-scan" class="btn btn-accent">
          <i data-lucide="qr-code"></i> Scan QR
        </button>
        ${user.role !== "bidan_koordinator" ? `
          <button id="btn-radar-kilat" class="btn btn-primary">
            <i data-lucide="user-plus"></i> Daftar Ibu / Balita
          </button>
        ` : ""}
      </div>
    </div>

    <!-- PANEL FILTER INTERAKTIF (RINGKAS: PILIH POSYANDU) -->
    ${user.role !== "kader_posyandu" && posyanduList.length > 0 ? `
      <div class="card" style="background:var(--gold-soft); border-color:var(--gold-border);">
        <div style="font-weight:800; color:var(--navy); margin-bottom:10px; font-size:0.98rem; display:flex; align-items:center; gap:8px;">
          <i data-lucide="sliders-horizontal"></i> Saring Tampilan Data
        </div>
        <div class="form-group" style="max-width:420px;">
          <label for="radar-filter-pos">Pilih Posyandu</label>
          <select id="radar-filter-pos" class="form-control">
            <option value="">Semua Posyandu</option>
            ${posyanduList.map((p) => `<option value="${p.id}">${esc(p.nama_posyandu)} (${esc(p.dusun)})</option>`).join("")}
          </select>
        </div>
      </div>
    ` : ""}

    <div id="radar-dynamic-content">
      <div class="card">Memuat data &amp; diagram pemantauan...</div>
    </div>
  `;
  refreshIcons();

  document.getElementById("btn-radar-scan").onclick = () => {
    openQrScannerModal(async (kode) => {
      try {
        const res = await apiFetch(`/api/ibu/qr?kode=${encodeURIComponent(kode)}`);
        openIbuDetailModal(res.ibu.id, user, loadDashboard);
      } catch (err) { showToast(err.message, "error"); }
    });
  };
  const btnKilat = document.getElementById("btn-radar-kilat");
  if (btnKilat) btnKilat.onclick = () => openDaftarKilatModal(user, loadDashboard, "hamil");

  const loadDashboard = async () => {
    const slot = document.getElementById("radar-dynamic-content");
    slot.innerHTML = `<div class="card">Menyegarkan data...</div>`;
    try {
      const qs = new URLSearchParams({
        ...(filterState.posyandu_id ? { posyandu_id: filterState.posyandu_id } : {}),
      });
      const data = await apiFetch(`/api/dashboard/radar?${qs}`);
      const { kpi, charts, zona_merah, zona_kuning, imunisasi_jatuh_tempo, titip_pesan_kader } = data;
      const ck = charts?.kategori_k || { K1: 0, K2: 0, K3: 0, K4: 0, K5: 0, K6: 0 };
      const cKond = charts?.kondisi || { aman: 0, resti: 0 };
      const cK15 = charts?.k1_k5 || { k1_total: 0, k1_lengkap: 0, k5_total: 0, k5_lengkap: 0 };
      const cBal = charts?.balita || { kelompok_umur: { u0_5: 0, u6_11: 0, u12_23: 0, u24_59: 0, u60_plus: 0 }, jk: { L: 0, P: 0 }, gizi: { normal: 0, pantauan: 0 }, total: 0 };

      slot.innerHTML = `
        <!-- RINGKASAN ANGKA BESAR -->
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="icon-badge navy"><i data-lucide="users"></i></div>
            <div><div class="kpi-value">${kpi.ibu_hamil_aktif}</div><div class="kpi-label">Ibu Hamil Aktif</div></div>
          </div>
          <div class="kpi-card">
            <div class="icon-badge red"><i data-lucide="alert-octagon"></i></div>
            <div><div class="kpi-value" style="color:var(--red);">${kpi.ibu_resti ?? kpi.ibu_risti ?? 0}</div><div class="kpi-label">Ibu RESTI / HPL &le; 14h</div></div>
          </div>
          <div class="kpi-card">
            <div class="icon-badge gold"><i data-lucide="user-check"></i></div>
            <div><div class="kpi-value">${kpi.menunggu_verifikasi}</div><div class="kpi-label">Menunggu Persetujuan</div></div>
          </div>
          <div class="kpi-card">
            <div class="icon-badge green"><i data-lucide="baby"></i></div>
            <div><div class="kpi-value">${kpi.balita_aktif}</div><div class="kpi-label">Bayi &amp; Balita</div></div>
          </div>
          <div class="kpi-card">
            <div class="icon-badge gold"><i data-lucide="sparkles"></i></div>
            <div><div class="kpi-value" style="color:var(--green);">${kpi.lahir_bulan_ini ?? 0}</div><div class="kpi-label">Lahir Bulan Ini</div></div>
          </div>
        </div>

        <!-- DIAGRAM VISUAL MUDAH DIPAHAMI -->
        <div class="dashboard-charts-grid">
          <div class="card" style="margin-bottom:0;">
            <h3 class="card-title" style="margin-bottom:8px;">
              <span class="icon-badge navy"><i data-lucide="bar-chart-3"></i></span>
              Jumlah Ibu Hamil per Kategori K1–K6
            </h3>
            <div style="height:220px; position:relative;">
              <canvas id="chart-radar-k"></canvas>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; font-size:0.84rem;">
              <span class="badge badge-gold">K1 Lengkap (Puskes+Lab+USG): ${cK15.k1_lengkap}/${cK15.k1_total}</span>
              <span class="badge badge-navy">K5 Lengkap (Puskes+Lab+USG): ${cK15.k5_lengkap}/${cK15.k5_total}</span>
            </div>
          </div>

          <div class="card" style="margin-bottom:0;">
            <h3 class="card-title" style="margin-bottom:8px;">
              <span class="icon-badge red"><i data-lucide="pie-chart"></i></span>
              Perbandingan Kondisi Ibu Hamil
            </h3>
            <div style="height:220px; position:relative;">
              <canvas id="chart-radar-kondisi"></canvas>
            </div>
            <div style="display:flex; justify-content:center; gap:14px; margin-top:10px; font-size:0.9rem; font-weight:700;">
              <span style="color:var(--green);">● Aman: ${cKond.aman} Ibu</span>
              <span style="color:var(--red);">● RESTI: ${cKond.resti} Ibu</span>
            </div>
          </div>
        </div>

        <!-- GRAFIK BALITA -->
        <div class="card" style="margin-top:14px; margin-bottom:0;">
          <div class="card-header" style="margin-bottom:8px;">
            <h3 class="card-title">
              <span class="icon-badge green"><i data-lucide="baby"></i></span>
              Grafik Balita per Kelompok Umur (${cBal.total} Balita Aktif)
            </h3>
          </div>
          <div style="height:220px; position:relative;">
            <canvas id="chart-radar-balita"></canvas>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px; font-size:0.84rem;">
            <span class="badge badge-navy">Laki-laki: ${cBal.jk.L}</span>
            <span class="badge badge-gold">Perempuan: ${cBal.jk.P}</span>
            <span class="badge badge-green">Gizi Normal: ${cBal.gizi.normal}</span>
            <span class="badge ${cBal.gizi.pantauan > 0 ? "badge-red" : "badge-green"}">Perlu Pantauan: ${cBal.gizi.pantauan}</span>
          </div>
        </div>

        <!-- ZONA MERAH (PULL-DOWN) -->
        <details class="bp-accordion accent-red" open style="margin-top:16px;">
          <summary><div class="acc-left"><span class="icon-badge red"><i data-lucide="siren"></i></span><span>PRIORITAS MERAH — Ibu RESTI, Keluhan &amp; HPL Dekat (${zona_merah.risti_hpl.length + zona_merah.keluhan.length})</span></div><i data-lucide="chevron-down" class="acc-chevron"></i></summary>
          <div class="acc-body">

          ${zona_merah.keluhan.length > 0 ? `
            <h4 style="margin:0 0 8px; color:var(--red);">Keluhan Warga Belum Selesai (${zona_merah.keluhan.length})</h4>
            <div class="mobile-card-list" style="margin-bottom:14px;">
              ${zona_merah.keluhan.map((k) => {
                const wa = buildWaLink(k.no_wa || k.no_wa_kader, `Halo Ibu ${k.nama_lengkap}, saya Bidan menindaklanjuti keluhan Anda: "${k.isi_keluhan}".`);
                return `
                  <div class="record-card risti">
                    <div class="record-card-top">
                      <div>
                        <strong>${esc(k.nama_lengkap)}</strong> <span class="badge badge-navy">${esc(k.kode_qr)}</span>
                        <div style="font-size:0.84rem; color:var(--text-muted);">${esc(k.dusun || "-")}</div>
                      </div>
                      <span class="badge badge-red">${esc(k.tingkat.toUpperCase())}</span>
                    </div>
                    <div>${esc(k.isi_keluhan)}</div>
                    <div class="record-card-actions">
                      ${["super_admin", "bidan_desa"].includes(user.role) ? `<button class="btn btn-primary btn-sm btn-jawab-keluhan" data-id="${k.id}" data-nama="${esc(k.nama_lengkap)}">Tindak Lanjuti</button>` : ""}
                      ${wa ? `<a href="${wa}" target="_blank" rel="noopener" class="btn btn-wa btn-sm"><i data-lucide="message-circle"></i> WA</a>` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          ` : ""}

          <h4 style="margin:0 0 8px; color:var(--navy);">Ibu Hamil RESTI &amp; HPL &le; 14 Hari (${zona_merah.risti_hpl.length})</h4>
          ${zona_merah.risti_hpl.length === 0 ? `<p style="color:var(--text-muted); margin:0;">Tidak ada pasien RESTI pada filter ini.</p>` : `
            <div class="mobile-card-list">
              ${zona_merah.risti_hpl.map((r) => {
                const wa = buildReminderWaLink({ ...r, jenis_jadwal: "pemantauan RESTI / persiapan persalinan" });
                return `
                  <div class="record-card risti">
                    <div class="record-card-top">
                      <div>
                        <strong>${esc(r.nama_lengkap)}</strong>
                        <span class="badge badge-navy">${esc(r.kategori_k || "K1")}</span>
                        <span class="badge badge-red">RESTI</span>
                        <div style="font-size:0.86rem; color:var(--text-muted);">${esc(r.nama_posyandu || r.dusun || "-")} • UK ${r.usia_kehamilan_minggu} mg • HPL ${fmtDate(r.hpl)}</div>
                      </div>
                    </div>
                    <div style="font-size:0.88rem; color:var(--red); font-weight:600;">${esc(r.faktor_risti || "HPL <= 14 hari")}</div>
                    <div class="record-card-actions">
                      <button class="btn btn-primary btn-sm btn-open-detail" data-id="${r.ibu_id}">Buka &amp; Monitor K1–K6</button>
                      ${wa ? `<a href="${wa}" target="_blank" rel="noopener" class="btn btn-wa btn-sm"><i data-lucide="message-circle"></i> Hubungi WA</a>` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
          </div>
        </details>

        <!-- PENGINGAT IMUNISASI BALITA JATUH TEMPO (PULL-DOWN) -->
        ${(imunisasi_jatuh_tempo || []).length > 0 ? `
          <details class="bp-accordion accent-green">
            <summary><div class="acc-left"><span class="icon-badge green"><i data-lucide="syringe"></i></span><span>Jadwal Imunisasi Bayi/Balita Jatuh Tempo (${imunisasi_jatuh_tempo.length})</span></div><i data-lucide="chevron-down" class="acc-chevron"></i></summary>
            <div class="acc-body">
            <div class="mobile-card-list">
              ${imunisasi_jatuh_tempo.slice(0, 15).map((im) => {
                const msg = `Assalamu'alaikum Ibu ${im.nama_lengkap}, mengingatkan jadwal imunisasi *${im.jenis_vaksin}* (usia ${im.usia_bulan ?? 0} bln) untuk ananda *${im.nama_anak}* pada ${fmtDate(im.tgl_jatuh_tempo)}. ${im.fungsi ? "Manfaat: " + im.fungsi + "." : ""} Terima kasih — SAHABAT BUNDA.`;
                const wa = im.tipe_kontak === "kader"
                  ? buildWaLink(im.no_wa_kader, `Assalamu'alaikum Ibu Kader, mohon titip ingatkan Ibu ${im.nama_lengkap} untuk imunisasi ${im.jenis_vaksin} ananda ${im.nama_anak}.`)
                  : buildWaLink(im.no_wa, msg);
                return `
                  <div class="record-card kuning">
                    <div class="record-card-top">
                      <div>
                        <strong>${esc(im.nama_anak)}</strong> — <span class="badge badge-navy">${esc(im.jenis_vaksin)} (${Number(im.usia_bulan || 0)} bln)</span>
                        <div style="font-size:0.84rem; color:var(--text-muted);">Ibu ${esc(im.nama_lengkap)} (${esc(im.nama_posyandu || im.dusun || "-")}) • Jadwal: <strong>${fmtDate(im.tgl_jatuh_tempo)}</strong></div>
                      </div>
                    </div>
                    <div class="record-card-actions">
                      ${["super_admin", "bidan_desa", "kader_posyandu"].includes(user.role) ? `<button class="btn btn-excel btn-sm btn-quick-klaim" data-id="${im.imunisasi_id}"><i data-lucide="check"></i> Klaim Sudah</button>` : ""}
                      ${wa ? `<a href="${wa}" target="_blank" rel="noopener" class="btn btn-wa btn-sm"><i data-lucide="send"></i> Ingatkan WA</a>` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
            </div>
          </details>
        ` : ""}

        <!-- ZONA KUNING (PULL-DOWN) -->
        <details class="bp-accordion accent-gold">
          <summary><div class="acc-left"><span class="icon-badge gold"><i data-lucide="calendar-clock"></i></span><span>JADWAL MINGGU INI — Kontrol ANC &amp; Nifas (${zona_kuning.length})</span></div><i data-lucide="chevron-down" class="acc-chevron"></i></summary>
          <div class="acc-body">
          ${zona_kuning.length === 0 ? `<p style="color:var(--text-muted); margin:0;">Semua jadwal minggu ini aman terkendali.</p>` : `
            <div class="mobile-card-list">
              ${zona_kuning.map((z) => {
                const wa = buildReminderWaLink(z);
                return `
                  <div class="record-card kuning">
                    <div class="record-card-top">
                      <div>
                        <strong>${esc(z.nama_lengkap)}</strong> <span class="badge badge-navy">${esc(z.kode_qr)}</span>
                        <div style="font-size:0.85rem; color:var(--text-muted);">${esc(z.jenis_jadwal)} • Jatuh tempo: <strong>${fmtDate(z.tgl_jatuh_tempo)}</strong></div>
                      </div>
                      <span class="badge badge-gold">${esc(z.tipe_kontak)}</span>
                    </div>
                    <div class="record-card-actions">
                      <button class="btn btn-outline btn-sm btn-open-detail" data-id="${z.ibu_id}">Detail</button>
                      ${wa ? `<a href="${wa}" target="_blank" rel="noopener" class="btn btn-wa btn-sm"><i data-lucide="send"></i> Kirim WA</a>` : `<span class="badge badge-gold">Titip Kader</span>`}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
          </div>
        </details>

        <!-- REKAP TITIP PESAN PER KADER (PULL-DOWN) -->
        ${titip_pesan_kader.length > 0 ? `
          <div class="card" style="background:var(--gold-soft); border-color:var(--gold-border);">
            <div class="card-header">
              <h3 class="card-title">
                <span class="icon-badge navy"><i data-lucide="megaphone"></i></span>
                Rekap Titip Pesan WA per Kader (Warga Tanpa HP)
              </h3>
            </div>
            <div class="mobile-card-list">
              ${titip_pesan_kader.map((g) => {
                const waKader = buildTitipKaderWaLink(g);
                return `
                  <div class="record-card">
                    <div class="record-card-top">
                      <div>
                        <strong>${esc(g.nama_posyandu)} (${esc(g.dusun)})</strong>
                        <div style="font-size:0.84rem; color:var(--text-muted);">Kader: ${esc(g.nama_kader_pj)} • ${g.daftar_warga.length} warga tanpa HP</div>
                      </div>
                      ${waKader ? `<a href="${waKader}" target="_blank" rel="noopener" class="btn btn-wa btn-sm"><i data-lucide="send"></i> Kirim ke Kader</a>` : `<span class="badge badge-red">No WA Kader Kosong</span>`}
                    </div>
                    <ul style="margin:4px 0 0 18px; padding:0; font-size:0.85rem;">
                      ${g.daftar_warga.map((w) => `<li>Ibu ${esc(w.nama_lengkap)} (${esc(w.kode_qr)}) — ${esc(w.jenis_jadwal)} (${fmtDate(w.tgl_jatuh_tempo)})</li>`).join("")}
                    </ul>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        ` : ""}
      `;

      refreshIcons();

      // Render Chart.js Diagrams (Besar & Ramah Bidan Awam/Sepuh)
      if (window.Chart) {
        if (radarChartK) { try { radarChartK.destroy(); } catch {} }
        if (radarChartKondisi) { try { radarChartKondisi.destroy(); } catch {} }
        if (radarChartBalita) { try { radarChartBalita.destroy(); } catch {} }

        const ctxK = document.getElementById("chart-radar-k")?.getContext("2d");
        if (ctxK) {
          radarChartK = new window.Chart(ctxK, {
            type: "bar",
            data: {
              labels: ["K1 (0-12m)", "K2 (13-24m)", "K3 (25-28m)", "K4 (29-32m)", "K5 (33-36m)", "K6 (37-40m)"],
              datasets: [{
                label: "Jumlah Ibu Hamil",
                data: [ck.K1, ck.K2, ck.K3, ck.K4, ck.K5, ck.K6],
                backgroundColor: ["#F5B700", "#0F2540", "#1B3B6F", "#1B3B6F", "#F5B700", "#15803D"],
                borderRadius: 8,
              }],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: false } },
              scales: {
                y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 12, weight: "bold" } } },
                x: { ticks: { font: { size: 11, weight: "bold" } }, grid: { display: false } },
              },
            },
          });
        }

        const ctxKond = document.getElementById("chart-radar-kondisi")?.getContext("2d");
        if (ctxKond) {
          radarChartKondisi = new window.Chart(ctxKond, {
            type: "doughnut",
            data: {
              labels: ["Kondisi Aman", "RESTI (Risiko Tinggi)"],
              datasets: [{
                data: [cKond.aman, cKond.resti],
                backgroundColor: ["#15803D", "#DC2626"],
                borderWidth: 2,
                borderColor: "#FFFFFF",
              }],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              cutout: "58%",
              plugins: { legend: { display: false } },
            },
          });
        }

        const ctxBal = document.getElementById("chart-radar-balita")?.getContext("2d");
        if (ctxBal) {
          const ku = cBal.kelompok_umur || {};
          radarChartBalita = new window.Chart(ctxBal, {
            type: "bar",
            data: {
              labels: ["0–5 bln", "6–11 bln", "12–23 bln", "24–59 bln", ">= 60 bln"],
              datasets: [{
                label: "Jumlah Balita",
                data: [ku.u0_5 || 0, ku.u6_11 || 0, ku.u12_23 || 0, ku.u24_59 || 0, ku.u60_plus || 0],
                backgroundColor: ["#F5B700", "#15803D", "#0F2540", "#1B3B6F", "#64748B"],
                borderRadius: 8,
              }],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: { legend: { display: false } },
              scales: {
                y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 12, weight: "bold" } } },
                x: { ticks: { font: { size: 11, weight: "bold" } }, grid: { display: false } },
              },
            },
          });
        }
      }

      slot.querySelectorAll(".btn-open-detail").forEach((b) => {
        b.onclick = () => openIbuDetailModal(Number(b.dataset.id), user, loadDashboard);
      });

      slot.querySelectorAll(".btn-quick-klaim").forEach((b) => {
        b.onclick = async () => {
          try {
            const r = await apiFetch("/api/balita/imunisasi", {
              method: "PUT",
              body: { id: Number(b.dataset.id), status: "sudah" },
            });
            showToast(r.message, "success");
            loadDashboard();
          } catch (err) { showToast(err.message, "error"); }
        };
      });

      slot.querySelectorAll(".btn-jawab-keluhan").forEach((b) => {
        b.onclick = () => {
          openModal(`Tindak Lanjut Keluhan — Ibu ${b.dataset.nama}`, `
            <form id="form-tindak-keluhan" class="form-grid">
              <div class="form-group">
                <label>Status</label>
                <select name="status" class="form-control">
                  <option value="ditindaklanjuti">Sedang Ditindaklanjuti</option>
                  <option value="selesai">Selesai</option>
                </select>
              </div>
              <div class="form-group">
                <label>Balasan / Instruksi Bidan (terlihat di HP Warga)</label>
                <textarea name="balasan_bidan" class="form-control" required placeholder="Contoh: Segera datang ke PMB pagi ini untuk cek tensi..."></textarea>
              </div>
              <button type="submit" class="btn btn-primary btn-block">Simpan Tindak Lanjut</button>
            </form>
          `);
          document.getElementById("form-tindak-keluhan").onsubmit = async (e) => {
            e.preventDefault();
            const body = { id: Number(b.dataset.id), ...Object.fromEntries(new FormData(e.target).entries()) };
            try {
              await apiFetch("/api/keluhan", { method: "PUT", body });
              showToast("Tindak lanjut tersimpan.", "success");
              closeModal();
              loadDashboard();
            } catch (err) { showToast(err.message, "error"); }
          };
        };
      });
    } catch (err) {
      slot.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
    }
  };

  const posEl = document.getElementById("radar-filter-pos");
  if (posEl) posEl.onchange = (e) => { filterState.posyandu_id = e.target.value; loadDashboard(); };

  loadDashboard();
}

// ============================================================================
// B. MENU KOHORT IBU HAMIL (FILTER KE BAWAH DI HP + KATEGORI K1-K6 + RESTI)
// ============================================================================
export async function renderIbuHamilView(container, user, { initialPosyanduId = "" } = {}) {
  const canFilterDesa = ["super_admin", "bidan_koordinator"].includes(user.role);
  let state = {
    page: 1,
    q: "",
    status_verifikasi: "",
    resti: "",
    kategori_k: "",
    desa_id: user.desa_id ? String(user.desa_id) : "",
    posyandu_id: initialPosyanduId ? String(initialPosyanduId) : "",
  };
  let desaList = [];
  let posList = [];
  try {
    if (canFilterDesa) {
      const dRes = await apiFetch("/api/master/desa");
      desaList = dRes.data || [];
    }
    const pRes = await apiFetch(`/api/master/posyandu?desa_id=${state.desa_id || ""}`);
    posList = pRes.data || [];
  } catch {}
  let lastRows = [];

  container.innerHTML = `
    <div class="toolbar">
      <div>
        <h2 style="margin:0; color:var(--navy);">${user.role === "kader_posyandu" ? `Pantau Ibu Hamil — ${esc(user.nama_posyandu || "Posyandu Anda")}` : "Kohort Ibu &amp; Kehamilan"}</h2>
        <small style="color:var(--text-muted);">${user.role === "kader_posyandu" ? "Bantu Bidan mendaftarkan &amp; memantau ibu hamil di Posyandu Anda" : "Monitor K1–K6, pemeriksaan ANC, verifikasi, QR Buku KIA &amp; pindah domisili"}</small>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button id="btn-ibu-scan" class="btn btn-accent btn-sm"><i data-lucide="qr-code"></i> Scan QR</button>
        <button id="btn-ibu-print-qr" class="btn btn-outline btn-sm"><i data-lucide="printer"></i> Stiker QR</button>
        ${user.role !== "bidan_koordinator" ? `<button id="btn-ibu-kilat" class="btn btn-primary btn-sm"><i data-lucide="zap"></i> Daftar Kilat</button>` : ""}
        <button id="btn-ibu-excel" class="btn btn-excel btn-sm"><i data-lucide="file-spreadsheet"></i> Excel</button>
      </div>
    </div>

    <div class="card">
      <!-- FILTER TERSUSUN RAPI KE BAWAH DI HP (TIDAK TERPOTONG DI SAMPING CARI NAMA) -->
      <div class="kohort-filters" style="margin-bottom:14px;">
        <div class="form-group">
          <label for="ibu-search">Cari Nama / NIK / Kode QR / Dusun</label>
          <input id="ibu-search" class="form-control" placeholder="Ketik nama ibu, NIK, atau kode QR..." />
        </div>
        ${canFilterDesa && desaList.length > 0 ? `
          <div class="form-group">
            <label for="ibu-filter-desa">Filter Desa</label>
            <select id="ibu-filter-desa" class="form-control">
              <option value="">Semua Desa</option>
              ${desaList.map((d) => `<option value="${d.id}" ${String(d.id) === state.desa_id ? "selected" : ""}>${esc(d.nama_desa)}</option>`).join("")}
            </select>
          </div>
        ` : ""}
        ${user.role !== "kader_posyandu" ? `
          <div class="form-group">
            <label for="ibu-filter-pos">Filter Posyandu</label>
            <select id="ibu-filter-pos" class="form-control">
              <option value="">Semua Posyandu</option>
              ${posList.map((p) => `<option value="${p.id}" ${String(p.id) === state.posyandu_id ? "selected" : ""}>${esc(p.nama_posyandu)}</option>`).join("")}
            </select>
          </div>
        ` : ""}
        <div class="form-group">
          <label for="ibu-filter-k">Filter Kategori K1–K6</label>
          <select id="ibu-filter-k" class="form-control">
            <option value="">Semua Kategori (K1–K6)</option>
            <option value="K1">K1 (0–12 mg • Puskes, Lab, USG)</option>
            <option value="K2">K2 (13–24 mg)</option>
            <option value="K3">K3 (25–28 mg)</option>
            <option value="K4">K4 (29–32 mg)</option>
            <option value="K5">K5 (33–36 mg • Puskes, Lab, USG)</option>
            <option value="K6">K6 (37–40 mg)</option>
          </select>
        </div>
        <div class="form-group">
          <label for="ibu-filter-verif">Filter Persetujuan</label>
          <select id="ibu-filter-verif" class="form-control">
            <option value="">Semua Status Persetujuan</option>
            <option value="menunggu">Menunggu Persetujuan</option>
            <option value="terverifikasi">Terverifikasi</option>
          </select>
        </div>
        <div class="form-group">
          <label for="ibu-filter-resti">Filter Risiko (RESTI)</label>
          <select id="ibu-filter-resti" class="form-control">
            <option value="">Semua Kondisi</option>
            <option value="1">Hanya Ibu RESTI</option>
          </select>
        </div>
      </div>

      <div id="ibu-list-container">Memuat data...</div>
      <div id="ibu-pagination" style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; flex-wrap:wrap; gap:8px;"></div>
    </div>
  `;
  refreshIcons();

  const loadList = async () => {
    const qs = new URLSearchParams({
      page: String(state.page),
      limit: "30",
      ...(state.q ? { q: state.q } : {}),
      ...(state.status_verifikasi ? { status_verifikasi: state.status_verifikasi } : {}),
      ...(state.resti ? { resti: state.resti } : {}),
      ...(state.kategori_k ? { kategori_k: state.kategori_k } : {}),
      ...(state.desa_id ? { desa_id: state.desa_id } : {}),
      ...(state.posyandu_id ? { posyandu_id: state.posyandu_id } : {}),
    });
    const listBox = document.getElementById("ibu-list-container");
    listBox.innerHTML = "Memuat data...";
    try {
      const res = await apiFetch(`/api/ibu?${qs}`);
      lastRows = res.data || [];
      const pag = res.pagination;

      if (lastRows.length === 0) {
        listBox.innerHTML = `<p style="color:var(--text-muted); text-align:center;">Tidak ada data ibu yang cocok.</p>`;
      } else {
        listBox.innerHTML = `
          <div class="table-wrap desktop-only">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Kode QR &amp; Nama</th>
                  <th>NIK &amp; Tgl Lahir</th>
                  <th>Kategori K / UK</th>
                  <th>Kontak</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${lastRows.map((r) => `
                  <tr>
                    <td><strong>${esc(r.nama_lengkap)}</strong><br><span class="badge badge-navy">${esc(r.kode_qr)}</span></td>
                    <td>${esc(r.nik || "(Belum diisi)")}<br><small>Lahir: <strong>${fmtDate(r.tgl_lahir)}</strong> • ${esc(r.dusun || "-")}</small></td>
                    <td>
                      ${r.hpht
                        ? `<span class="badge badge-gold">${esc(r.kategori_k || "K1")}</span> UK ${r.usia_kehamilan_minggu} mg<br><small>HPL ${fmtDate(r.hpl)}</small>`
                        : esc(r.status_kia)}
                    </td>
                    <td><span class="badge badge-gold">${esc(r.tipe_kontak)}</span><br><small>${esc(r.no_wa || r.no_wa_kader || "-")}</small></td>
                    <td>
                      ${r.status_verifikasi === "menunggu" ? `<span class="badge badge-gold">Menunggu</span>` : ""}
                      ${Number(r.status_meninggal) === 1 ? `<span class="badge badge-red">Meninggal</span>` : (r.is_risti ? `<span class="badge badge-red">RESTI</span>` : `<span class="badge badge-green">Aman</span>`)}
                    </td>
                    <td>
                      <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button class="btn btn-primary btn-sm btn-open-detail" data-id="${r.id}">Detail / K1–K6</button>
                        ${["super_admin", "bidan_desa"].includes(user.role) ? `<button class="btn btn-danger btn-sm btn-hapus-ibu-list" data-id="${r.id}" data-nama="${esc(r.nama_lengkap)}">Hapus</button>` : ""}
                      </div>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>

          <div class="mobile-card-list mobile-only">
            ${lastRows.map((r) => `
              <div class="record-card ${r.is_risti ? "risti" : ""}">
                <div class="record-card-top">
                  <div>
                    <strong>${esc(r.nama_lengkap)}</strong>
                    <span class="badge badge-navy">${esc(r.kode_qr)}</span>
                    ${r.kategori_k ? `<span class="badge badge-gold">${esc(r.kategori_k)}</span>` : ""}
                    <div style="font-size:0.82rem; color:var(--text-muted); margin-top:2px;">NIK: <strong>${esc(r.nik || "-")}</strong> • Lahir: <strong>${fmtDate(r.tgl_lahir)}</strong></div>
                    <div style="font-size:0.84rem; color:var(--text-muted);">${esc(r.nama_posyandu || r.dusun || "-")} • ${r.hpht ? `UK ${r.usia_kehamilan_minggu} mg (HPL ${fmtDate(r.hpl)})` : esc(r.status_kia)}</div>
                  </div>
                  ${Number(r.status_meninggal) === 1 ? `<span class="badge badge-red">Meninggal</span>` : (r.is_risti ? `<span class="badge badge-red">RESTI</span>` : `<span class="badge badge-green">Aman</span>`)}
                </div>
                <div class="record-card-actions">
                  ${r.status_verifikasi === "menunggu" ? `<span class="badge badge-gold">${user.role === "kader_posyandu" ? "Menunggu Bidan (Preview)" : "Menunggu Persetujuan"}</span>` : ""}
                  <button class="btn btn-primary btn-sm btn-open-detail" data-id="${r.id}">Buka Rekam &amp; K1–K6</button>
                  ${["super_admin", "bidan_desa"].includes(user.role) ? `<button class="btn btn-danger btn-sm btn-hapus-ibu-list" data-id="${r.id}" data-nama="${esc(r.nama_lengkap)}">Hapus</button>` : ""}
                </div>
              </div>
            `).join("")}
          </div>
        `;
      }

      document.getElementById("ibu-pagination").innerHTML = `
        <small style="color:var(--text-muted);">Halaman ${pag.page} dari ${pag.total_pages} (Total ${pag.total} ibu)</small>
        <div style="display:flex; gap:6px;">
          <button id="pag-prev" class="btn btn-outline btn-sm" ${pag.page <= 1 ? "disabled" : ""}>Sebelumnya</button>
          <button id="pag-next" class="btn btn-outline btn-sm" ${pag.page >= pag.total_pages ? "disabled" : ""}>Berikutnya</button>
        </div>
      `;
      document.getElementById("pag-prev").onclick = () => { if (state.page > 1) { state.page--; loadList(); } };
      document.getElementById("pag-next").onclick = () => { if (state.page < pag.total_pages) { state.page++; loadList(); } };

      listBox.querySelectorAll(".btn-open-detail").forEach((b) => {
        b.onclick = () => openIbuDetailModal(Number(b.dataset.id), user, loadList);
      });
      listBox.querySelectorAll(".btn-hapus-ibu-list").forEach((b) => {
        b.onclick = () => confirmHapusIbuModal(Number(b.dataset.id), b.dataset.nama, loadList);
      });
    } catch (err) {
      listBox.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
    }
  };

  document.getElementById("ibu-search").addEventListener("input", debounce((e) => {
    state.q = e.target.value.trim();
    state.page = 1;
    loadList();
  }, 500));
  const posSel = document.getElementById("ibu-filter-pos");
  if (posSel) posSel.onchange = (e) => { state.posyandu_id = e.target.value; state.page = 1; loadList(); };
  const desaSel = document.getElementById("ibu-filter-desa");
  if (desaSel) {
    desaSel.onchange = async (e) => {
      state.desa_id = e.target.value;
      state.posyandu_id = "";
      state.page = 1;
      if (posSel) {
        try {
          const pRes = await apiFetch(`/api/master/posyandu?desa_id=${state.desa_id || ""}`);
          posList = pRes.data || [];
          posSel.innerHTML = `<option value="">Semua Posyandu</option>` +
            posList.map((p) => `<option value="${p.id}">${esc(p.nama_posyandu)}${!state.desa_id && p.nama_desa ? " (" + esc(p.nama_desa) + ")" : ""}</option>`).join("");
        } catch {}
      }
      loadList();
    };
  }
  document.getElementById("ibu-filter-k").onchange = (e) => { state.kategori_k = e.target.value; state.page = 1; loadList(); };
  document.getElementById("ibu-filter-verif").onchange = (e) => { state.status_verifikasi = e.target.value; state.page = 1; loadList(); };
  document.getElementById("ibu-filter-resti").onchange = (e) => { state.resti = e.target.value; state.page = 1; loadList(); };

  const btnIbuKilat = document.getElementById("btn-ibu-kilat");
  if (btnIbuKilat) btnIbuKilat.onclick = () => openDaftarKilatModal(user, loadList, "hamil");
  document.getElementById("btn-ibu-scan").onclick = () => {
    openQrScannerModal(async (kode) => {
      try {
        const res = await apiFetch(`/api/ibu/qr?kode=${encodeURIComponent(kode)}`);
        openIbuDetailModal(res.ibu.id, user, loadList);
      } catch (err) { showToast(err.message, "error"); }
    });
  };
  document.getElementById("btn-ibu-print-qr").onclick = () => printQrStickers(lastRows, "");
  document.getElementById("btn-ibu-excel").onclick = () => {
    const mapped = lastRows.map((r) => ({
      kode_qr: r.kode_qr,
      nik: r.nik || "",
      nama_lengkap: r.nama_lengkap,
      tgl_lahir: r.tgl_lahir,
      dusun: r.dusun || "",
      rt: r.rt || "",
      rw: r.rw || "",
      tipe_kontak: r.tipe_kontak,
      no_wa: r.no_wa || "",
      hpht: r.hpht || "",
      hpl: r.hpl || "",
      usia_kehamilan_minggu: r.usia_kehamilan_minggu ?? "",
      kategori_k: r.kategori_k || "",
      status_resti: r.is_risti ? "RESTI" : "Normal",
      faktor_resti: r.faktor_risti || "",
    }));
    exportSingleSheetExcel("Kohort_Ibu_Hamil", user.nama_desa || "Desa", mapped, todayISO().slice(0, 7));
  };

  loadList();
}

// ============================================================================
// C. MENU PERSALINAN & NIFAS KF1-KF4
// ============================================================================
export async function renderPersalinanNifasView(container, user) {
  container.innerHTML = `<div class="card">Memuat data Persalinan &amp; Nifas...</div>`;
  try {
    const [persRes, nifasRes] = await Promise.all([
      apiFetch("/api/persalinan"),
      apiFetch("/api/nifas"),
    ]);
    const persList = persRes.data || [];
    const nifasList = nifasRes.data || [];

    container.innerHTML = `
      <div class="toolbar">
        <div>
          <h2 style="margin:0; color:var(--navy);">Persalinan &amp; Pemantauan Nifas (KF1–KF4)</h2>
          <small style="color:var(--text-muted);">Transisi 1-klik persalinan otomatis menjadwalkan KF1–KF4 &amp; imunisasi bayi</small>
        </div>
        <button id="btn-nifas-excel" class="btn btn-excel btn-sm"><i data-lucide="file-spreadsheet"></i> Unduh Excel</button>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;"><span class="icon-badge gold"><i data-lucide="heart-pulse"></i></span> Jadwal Kunjungan Nifas per Ibu (Urut A–Z)</h3>
        ${(() => {
          if (nifasList.length === 0) return `<p style="color:var(--text-muted);">Belum ada jadwal nifas.</p>`;
          const byIbu = new Map();
          for (const n of nifasList) {
            const k = n.ibu_id;
            if (!byIbu.has(k)) byIbu.set(k, { nama: n.nama_lengkap, kode_qr: n.kode_qr, tgl_persalinan: n.tgl_persalinan, items: [] });
            byIbu.get(k).items.push(n);
          }
          const groups = Array.from(byIbu.values()).sort((a, b) => (a.nama || "").localeCompare(b.nama || "", "id"));
          return groups.map((g) => {
            const done = g.items.filter((x) => x.status_kunjungan === "selesai").length;
            const hasRisti = g.items.some((x) => x.is_risti);
            return `
              <details class="bp-accordion ${hasRisti ? "accent-red" : (done === g.items.length ? "accent-green" : "accent-gold")}">
                <summary>
                  <div class="acc-left">
                    <div>
                      <strong>Ibu ${esc(g.nama)}</strong> <span class="badge badge-navy">${esc(g.kode_qr || "")}</span>
                      <div style="font-size:0.78rem; color:var(--text-muted); font-weight:500;">Bersalin: ${fmtDate(g.tgl_persalinan)} • Progres: ${done}/${g.items.length} KF</div>
                    </div>
                  </div>
                  <i data-lucide="chevron-down" class="acc-chevron"></i>
                </summary>
                <div class="acc-body">
                  <div class="mobile-card-list">
                    ${g.items.map((n) => `
                      <div class="record-card ${n.is_risti ? "risti" : (n.status_kunjungan === "terjadwal" ? "kuning" : "")}">
                        <div class="record-card-top">
                          <div>
                            <strong>${esc(n.jenis_kf)}</strong> — Jadwal ${fmtDate(n.tgl_jadwal)}
                          </div>
                          <span class="badge ${n.status_kunjungan === "selesai" ? "badge-green" : "badge-gold"}">${esc(n.status_kunjungan)}</span>
                        </div>
                        ${n.status_kunjungan === "terjadwal" ? `
                          <div class="record-card-actions">
                            <button class="btn btn-primary btn-sm btn-catat-kf" data-id="${n.id}" data-kf="${esc(n.jenis_kf)}" data-nama="${esc(n.nama_lengkap)}">Catat Kunjungan ${esc(n.jenis_kf)}</button>
                          </div>
                        ` : `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;"><small>Diperiksa ${fmtDate(n.tgl_kunjungan)} • Tensi ${n.tensi_sistolik || "-"}/${n.tensi_diastolik || "-"} • Suhu ${n.suhu_c || "-"}°C</small><button class="btn btn-outline btn-sm btn-catat-kf" data-id="${n.id}" data-kf="${esc(n.jenis_kf)}" data-nama="${esc(n.nama_lengkap)}"><i data-lucide="pencil"></i> Edit</button></div>`}
                      </div>
                    `).join("")}
                  </div>
                </div>
              </details>
            `;
          }).join("");
        })()}
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title"><span class="icon-badge navy"><i data-lucide="clipboard-check"></i></span> Riwayat Persalinan <span id="pers-count-badge" class="badge badge-green" style="margin-left:6px;">${persList.length} Ibu Bersalin</span></h3>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <select id="pers-filter-bulan" class="form-control" style="min-height:38px; width:auto;">
              <option value="all">Semua Bulan</option>
              ${["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"].map((nb, i) => {
                const mVal = String(i + 1).padStart(2, "0");
                const isCur = mVal === todayISO().slice(5, 7);
                return `<option value="${mVal}" ${isCur ? "selected" : ""}>${nb}</option>`;
              }).join("")}
            </select>
            <input id="pers-filter-tahun" type="number" class="form-control" style="min-height:38px; width:96px;" value="${todayISO().slice(0, 4)}" />
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Tanggal</th><th>Ibu</th><th>Cara &amp; Penolong</th><th>Keadaan Ibu</th><th>KF Selesai</th></tr></thead>
            <tbody id="pers-riwayat-tbody"></tbody>
          </table>
        </div>
      </div>
    `;
    refreshIcons();

    const renderPersalinanTable = async () => {
      const bVal = document.getElementById("pers-filter-bulan")?.value || "all";
      const tVal = document.getElementById("pers-filter-tahun")?.value || todayISO().slice(0, 4);
      const tbody = document.getElementById("pers-riwayat-tbody");
      const badge = document.getElementById("pers-count-badge");
      if (!tbody) return;
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">Memuat...</td></tr>`;
      try {
        const qs = new URLSearchParams();
        if (bVal !== "all") { qs.set("bulan", bVal); qs.set("tahun", tVal); }
        else if (tVal) { qs.set("tahun", tVal); }
        const r = await apiFetch(`/api/persalinan?${qs}`);
        const rows = r.data || [];
        if (badge) badge.textContent = `${rows.length} Ibu Bersalin`;
        tbody.innerHTML = rows.map((p) => `
          <tr>
            <td>${fmtDate(p.tgl_persalinan)}</td>
            <td><strong>${esc(p.nama_lengkap)}</strong> (${esc(p.kode_qr)})</td>
            <td>${esc(p.cara_persalinan)} • ${esc(p.penolong)}</td>
            <td>${esc(p.keadaan_ibu)}</td>
            <td><span class="badge badge-green">${p.kf_selesai}/4 KF</span></td>
          </tr>
        `).join("") || `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">Belum ada persalinan tercatat pada periode ini.</td></tr>`;
      } catch (e) {
        tbody.innerHTML = `<tr><td colspan="5" style="color:var(--red);">${esc(e.message)}</td></tr>`;
      }
    };
    document.getElementById("pers-filter-bulan").onchange = renderPersalinanTable;
    document.getElementById("pers-filter-tahun").onchange = renderPersalinanTable;
    renderPersalinanTable();

    document.getElementById("btn-nifas-excel").onclick = () => {
      exportSingleSheetExcel("Rekap_Persalinan_Nifas", user.nama_desa || "Desa", nifasList, todayISO().slice(0, 7));
    };

    container.querySelectorAll(".btn-catat-kf").forEach((b) => {
      b.onclick = () => {
        openModal(`Catat Kunjungan ${b.dataset.kf} — Ibu ${b.dataset.nama}`, `
          <form id="form-kf" class="form-grid cols-2">
            <div class="form-group"><label>Tanggal Kunjungan</label><input name="tgl_kunjungan" type="date" class="form-control" value="${todayISO()}" required /></div>
            <div class="form-group"><label>Suhu (°C)</label><input name="suhu_c" type="number" step="0.1" class="form-control" value="36.6" /></div>
            <div class="form-group"><label>Tensi Sistolik</label><input name="tensi_sistolik" type="number" class="form-control" placeholder="120" /></div>
            <div class="form-group"><label>Tensi Diastolik</label><input name="tensi_diastolik" type="number" class="form-control" placeholder="80" /></div>
            <div class="form-group">
              <label>Perdarahan</label>
              <select name="pendarahan" class="form-control"><option>Normal</option><option>Sedikit</option><option>Banyak</option></select>
            </div>
            <div class="form-group">
              <label>ASI Eksklusif &amp; Vit A</label>
              <div style="display:flex; gap:12px; padding-top:8px;">
                <label><input type="checkbox" name="asi_eksklusif" checked /> ASI Eksklusif</label>
                <label><input type="checkbox" name="vit_a_nifas" /> Vit A Nifas</label>
              </div>
            </div>
            <div class="form-group" style="grid-column:1 / -1;"><label>Catatan Bidan</label><input name="catatan" class="form-control" /></div>
            <div style="grid-column:1 / -1;"><button type="submit" class="btn btn-primary btn-block">Simpan Kunjungan Nifas</button></div>
          </form>
        `);
        document.getElementById("form-kf").onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const body = {
            id: Number(b.dataset.id),
            ...Object.fromEntries(fd.entries()),
            asi_eksklusif: fd.get("asi_eksklusif") ? 1 : 0,
            vit_a_nifas: fd.get("vit_a_nifas") ? 1 : 0,
          };
          try {
            const res = await apiFetch("/api/nifas", { method: "PUT", body });
            showToast(res.message, "success");
            closeModal();
            renderPersalinanNifasView(container, user);
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    });
  } catch (err) {
    container.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
  }
}

// ============================================================================
// D. MODAL DAFTAR KILAT (PILIHAN: IBU HAMIL ATAU BALITA SUDAH LAHIR)
// ============================================================================
export async function openDaftarKilatModal(user, onSaved, initialMode = "hamil") {
  let desaList = [];
  let posyanduList = [];
  let defaultDesaId = user.desa_id || "";
  try {
    if (user.role === "super_admin") {
      const dRes = await apiFetch("/api/master/desa?aktif=1");
      desaList = dRes.data || [];
      if (!defaultDesaId && desaList.length > 0) defaultDesaId = desaList[0].id;
    }
    if (defaultDesaId) {
      const pRes = await apiFetch(`/api/master/posyandu?desa_id=${defaultDesaId}`);
      posyanduList = pRes.data || [];
    }
  } catch {}

  openModal(user.role === "kader_posyandu" ? "Bantu Pendaftaran Ibu / Balita (Kader)" : "Daftar Kilat — Ibu Hamil atau Balita", `
    <form id="form-daftar-kilat" class="form-grid cols-2">
      <div class="form-group" style="grid-column:1 / -1;">
        <label>Jenis Pendaftaran *</label>
        <div class="tabs" style="margin-bottom:0;">
          <button type="button" id="kilat-mode-hamil" class="tab-btn ${initialMode === "hamil" ? "active" : ""}"><i data-lucide="heart-handshake"></i> Ibu Hamil</button>
          <button type="button" id="kilat-mode-balita" class="tab-btn ${initialMode === "balita" ? "active" : ""}"><i data-lucide="baby"></i> Balita (Sudah Lahir)</button>
        </div>
        <input type="hidden" name="tipe_daftar" id="kilat-tipe-daftar" value="${initialMode}" />
      </div>

      <div class="form-group">
        <label>Nama Lengkap Ibu *</label>
        <input name="nama_lengkap" class="form-control" required placeholder="Nama Ibu" />
      </div>
      <div class="form-group">
        <label>Tanggal Lahir Ibu *</label>
        <input name="tgl_lahir" type="date" class="form-control" required />
      </div>
      <div class="form-group">
        <label>Dusun / Blok / RT *</label>
        <input name="dusun" class="form-control" required placeholder="Contoh: Blok 1 RT 02" />
      </div>
      ${user.role === "super_admin" ? `
        <div class="form-group">
          <label>Desa *</label>
          <select name="desa_id" id="kilat-desa-id" class="form-control" required>
            ${desaList.map((d) => `<option value="${d.id}">${esc(d.nama_desa)}</option>`).join("")}
          </select>
        </div>
      ` : ""}
      <div class="form-group">
        <label>Posyandu Wilayah *</label>
        <select name="posyandu_id" id="kilat-posyandu-id" class="form-control" required>
          <option value="">-- Pilih Posyandu --</option>
          ${posyanduList.map((p) => `<option value="${p.id}" ${Number(user.posyandu_id) === Number(p.id) ? "selected" : ""}>${esc(p.nama_posyandu)} (${esc(p.dusun)})</option>`).join("")}
        </select>
      </div>

      <div class="form-group kilat-hamil-only ${initialMode === "balita" ? "hidden" : ""}">
        <label>HPHT (Hari Pertama Haid Terakhir)</label>
        <input name="hpht" id="kilat-hpht" type="date" class="form-control" />
        <small id="kilat-hpl" style="color:var(--navy); font-weight:600;"></small>
      </div>

      <div class="form-group kilat-balita-only ${initialMode !== "balita" ? "hidden" : ""}">
        <label>Nama Lengkap Bayi / Balita *</label>
        <input name="nama_anak" id="kilat-nama-anak" class="form-control" placeholder="Nama lengkap anak" ${initialMode === "balita" ? "required" : ""} />
      </div>
      <div class="form-group kilat-balita-only ${initialMode !== "balita" ? "hidden" : ""}">
        <label>Tanggal Lahir Balita *</label>
        <input name="tgl_lahir_anak" id="kilat-tgl-anak" type="date" class="form-control" ${initialMode === "balita" ? "required" : ""} />
      </div>
      <div class="form-group kilat-balita-only ${initialMode !== "balita" ? "hidden" : ""}">
        <label>Jenis Kelamin Anak</label>
        <select name="jenis_kelamin_anak" class="form-control"><option value="L">Laki-laki</option><option value="P">Perempuan</option></select>
      </div>

      <div class="form-group">
        <label>Tipe Kontak (Zero-HP Ready)</label>
        <select name="tipe_kontak" class="form-control">
          <option value="pribadi">HP Pribadi</option>
          <option value="keluarga">HP Keluarga/Suami</option>
          <option value="kader">Tanpa HP (Titip Kader)</option>
        </select>
      </div>
      <div class="form-group">
        <label>No. WA (opsional)</label>
        <input name="no_wa" class="form-control" inputmode="tel" placeholder="08xxxxxxxxxx" />
      </div>
      <div class="form-group">
        <label id="kilat-nik-label">${initialMode === "balita" ? "NIK Ibu / Orang Tua (16 Digit, Wajib untuk Login) *" : "NIK Ibu (opsional, bisa menyusul)"}</label>
        <input name="nik" id="kilat-nik" class="form-control" inputmode="numeric" maxlength="16" ${initialMode === "balita" ? 'required minlength="16" placeholder="Wajib 16 digit NIK Ibu/Orang Tua"' : 'placeholder="16 digit"'} />
        <small id="kilat-nik-hint" class="${initialMode === "balita" ? "" : "hidden"}" style="color:var(--navy);">NIK Ibu &amp; Tanggal Lahir Ibu digunakan orang tua untuk login memantau balita.</small>
      </div>
      <div style="grid-column:1 / -1;">
        <button type="submit" class="btn btn-primary btn-block">Simpan &amp; Buat Kode QR</button>
      </div>
    </form>
  `);

  const setKilatMode = (m) => {
    document.getElementById("kilat-tipe-daftar").value = m;
    document.getElementById("kilat-mode-hamil").classList.toggle("active", m === "hamil");
    document.getElementById("kilat-mode-balita").classList.toggle("active", m === "balita");
    document.querySelectorAll(".kilat-hamil-only").forEach((el) => el.classList.toggle("hidden", m !== "hamil"));
    document.querySelectorAll(".kilat-balita-only").forEach((el) => el.classList.toggle("hidden", m !== "balita"));
    document.getElementById("kilat-nama-anak").required = (m === "balita");
    document.getElementById("kilat-tgl-anak").required = (m === "balita");
    const nikEl = document.getElementById("kilat-nik");
    const nikLbl = document.getElementById("kilat-nik-label");
    const nikHint = document.getElementById("kilat-nik-hint");
    if (nikEl) {
      nikEl.required = (m === "balita");
      if (m === "balita") {
        nikEl.setAttribute("minlength", "16");
        nikEl.placeholder = "Wajib 16 digit NIK Ibu/Orang Tua";
      } else {
        nikEl.removeAttribute("minlength");
        nikEl.placeholder = "16 digit";
      }
    }
    if (nikLbl) nikLbl.textContent = m === "balita" ? "NIK Ibu / Orang Tua (16 Digit, Wajib untuk Login) *" : "NIK Ibu (opsional, bisa menyusul)";
    if (nikHint) nikHint.classList.toggle("hidden", m !== "balita");
  };
  document.getElementById("kilat-mode-hamil").onclick = () => setKilatMode("hamil");
  document.getElementById("kilat-mode-balita").onclick = () => setKilatMode("balita");

  const kilatDesaEl = document.getElementById("kilat-desa-id");
  if (kilatDesaEl) {
    kilatDesaEl.onchange = async () => {
      const pRes = await apiFetch(`/api/master/posyandu?desa_id=${kilatDesaEl.value}`);
      const pSel = document.getElementById("kilat-posyandu-id");
      pSel.innerHTML = `<option value="">-- Pilih Posyandu --</option>` +
        (pRes.data || []).map((p) => `<option value="${p.id}">${esc(p.nama_posyandu)} (${esc(p.dusun)})</option>`).join("");
    };
  }
  const hphtEl = document.getElementById("kilat-hpht");
  hphtEl.onchange = () => {
    const hpl = calcHPLClient(hphtEl.value);
    document.getElementById("kilat-hpl").textContent = hpl ? `HPL otomatis: ${hpl}` : "";
  };

  document.getElementById("form-daftar-kilat").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    try {
      const res = await apiFetch("/api/ibu", { method: "POST", body, allowOfflineQueue: true, queueLabel: `Daftar ${body.nama_lengkap}` });
      showToast(res.message || "Tersimpan!", "success");
      closeModal();
      if (onSaved) onSaved();
    } catch (err) {
      showToast(err.message, "error");
    }
  };
}

// ============================================================================
// E. MODAL DETAIL IBU + MONITOR K1-K6 (PUSKES, LAB, USG PADA K1 & K5) + ANC + PERSALINAN
// ============================================================================
export async function openIbuDetailModal(ibuId, user, onUpdated) {
  openModal("Memuat Rekam KIA...", `<p>Mengambil data klinis ibu...</p>`);
  try {
    const data = await apiFetch(`/api/ibu/${ibuId}`);
    const { ibu, kehamilan, anc, anak } = data;
    const hamilAktif = kehamilan.find((k) => Number(k.status_aktif) === 1);
    const isBidanOrAdmin = ["super_admin", "bidan_desa"].includes(user.role);

    openModal(`Rekam KIA — Ibu ${ibu.nama_lengkap} (${ibu.kode_qr})`, `
      <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
        <div>
          <span class="badge badge-navy">${esc(ibu.kode_qr)}</span>
          <span class="badge badge-gold">Desa ${esc(ibu.nama_desa)}</span>
          <span class="badge ${ibu.status_verifikasi === "terverifikasi" ? "badge-green" : "badge-red"}">${esc(ibu.status_verifikasi)}</span>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${isBidanOrAdmin && ibu.status_verifikasi === "menunggu" ? `<button id="btn-verif-ok" class="btn btn-excel btn-sm">Setujui Pengajuan</button>` : ""}
          ${user.role === "kader_posyandu" && ibu.status_verifikasi === "menunggu" ? `<span class="badge badge-gold">Preview • Menunggu Bidan</span>` : ""}
          ${isBidanOrAdmin ? `<button id="btn-edit-profil-ibu" class="btn btn-primary btn-sm"><i data-lucide="pencil"></i> Edit Profil Ibu</button>` : ""}
          ${["super_admin", "bidan_desa", "kader_posyandu"].includes(user.role) ? `<button id="btn-edit-nik" class="btn btn-outline btn-sm"><i data-lucide="id-card"></i> Edit NIK</button>
          <button id="btn-reset-tgllahir" class="btn btn-outline btn-sm"><i data-lucide="calendar"></i> Reset Tgl Lahir</button>` : ""}
          ${isBidanOrAdmin ? `<button id="btn-pindah-desa" class="btn btn-outline btn-sm"><i data-lucide="truck"></i> Pindah Desa</button>` : ""}
          ${Number(ibu.status_meninggal) === 1 ? `<span class="badge badge-red">Meninggal (${fmtDate(ibu.tgl_meninggal)})</span>` : (isBidanOrAdmin ? `<button id="btn-ibu-meninggal" class="btn btn-outline btn-sm">Catat Meninggal</button>` : "")}
          ${isBidanOrAdmin ? `<button id="btn-ibu-hapus" class="btn btn-danger btn-sm"><i data-lucide="trash-2"></i> Hapus Ibu</button>` : ""}
        </div>
      </div>

      <div class="record-card" style="margin-bottom:12px; background:var(--bg);">
        <div><strong>NIK:</strong> ${esc(ibu.nik || "(Belum dilengkapi)")} • <strong>Tgl Lahir:</strong> ${fmtDate(ibu.tgl_lahir)}</div>
        <div><strong>Alamat:</strong> ${esc(ibu.dusun || "-")} RT ${esc(ibu.rt || "-")}/${esc(ibu.rw || "-")} • <strong>Posyandu:</strong> ${esc(ibu.nama_posyandu || "-")}</div>
        <div><strong>Kontak:</strong> ${esc(ibu.tipe_kontak)} (${esc(ibu.no_wa || ibu.no_wa_kader || "-")}) ${ibu.nama_pemilik_wa ? `— ${esc(ibu.nama_pemilik_wa)}` : ""}</div>
      </div>

      ${hamilAktif ? `
        <div class="alert ${hamilAktif.is_risti ? "alert-red" : "alert-green"}">
          <i data-lucide="baby"></i>
          <div>
            <strong>Kehamilan ke-${hamilAktif.kehamilan_ke}</strong> • Kategori <strong>${esc(hamilAktif.kategori_k || "K1")}</strong> (${hamilAktif.usia_kehamilan_minggu} minggu) • HPL <strong>${fmtDate(hamilAktif.hpl)}</strong><br>
            ${hamilAktif.is_risti ? `<strong>Faktor RESTI:</strong> ${esc(hamilAktif.faktor_risti)}` : "Kondisi terpantau aman."}
          </div>
        </div>

        <!-- PANEL MONITOR K1 - K6 -->
        <form id="form-k-monitor" class="card" style="background:var(--bg); margin-bottom:12px;">
          <div style="font-weight:800; color:var(--navy); margin-bottom:8px; display:flex; align-items:center; gap:6px;">
            <i data-lucide="clipboard-check"></i> Monitor Pemeriksaan K1–K6 (Wajib Puskes, Lab &amp; USG di K1 &amp; K5)
          </div>
          <div class="k-grid-cards">
            ${K_SPEC.map((item) => {
              const st = hamilAktif.k_monitor?.[item.key] || {};
              const isCurr = hamilAktif.kategori_k === item.key;
              return `
                <div class="k-card ${st.done ? "done" : ""} ${isCurr ? "current" : ""}">
                  <label class="k-check-main">
                    <input type="checkbox" name="${item.key}_done" ${st.done ? "checked" : ""} ${!isBidanOrAdmin ? "disabled" : ""} />
                    <span><strong>${item.key}</strong> (${item.range})</span>
                  </label>
                  ${item.hasReq ? `
                    <div class="k-req-row">
                      <label><input type="checkbox" name="${item.key}_puskes" ${st.puskes ? "checked" : ""} ${!isBidanOrAdmin ? "disabled" : ""} /> Puskes</label>
                      <label><input type="checkbox" name="${item.key}_lab" ${st.lab ? "checked" : ""} ${!isBidanOrAdmin ? "disabled" : ""} /> Lab</label>
                      <label><input type="checkbox" name="${item.key}_usg" ${st.usg ? "checked" : ""} ${!isBidanOrAdmin ? "disabled" : ""} /> USG</label>
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </div>
          <div class="form-group" style="margin-top:10px;">
            <label>Imunisasi TT Ibu Hamil (T1–T5)</label>
            <select name="status_tt" class="form-control" ${!isBidanOrAdmin ? "disabled" : ""}>
              <option value="">-- Belum Diisi --</option>
              ${["T1","T2","T3","T4","T5"].map((t) => `<option value="${t}" ${hamilAktif.status_tt === t ? "selected" : ""}>${t}</option>`).join("")}
            </select>
          </div>
          ${isBidanOrAdmin ? `
            <div style="margin-top:10px;">
              <button type="submit" class="btn btn-primary btn-sm btn-block"><i data-lucide="save"></i> Simpan Monitor K1–K6 &amp; TT</button>
            </div>
          ` : ""}
        </form>

        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
          ${user.role === "kader_posyandu" ? `
            <button id="btn-kader-lapor" class="btn btn-accent btn-sm"><i data-lucide="message-square-warning"></i> Laporkan Kondisi Ibu ke Bidan</button>
          ` : (isBidanOrAdmin ? `
            <button id="btn-toggle-anc" class="btn btn-primary btn-sm"><i data-lucide="stethoscope"></i> + Catat ANC</button>
            <button id="btn-toggle-persalinan" class="btn btn-accent btn-sm"><i data-lucide="sparkles"></i> Catat Persalinan (1-Klik)</button>
          ` : "")}
        </div>

        <form id="form-anc" class="form-grid cols-2 card hidden" style="background:var(--bg);">
          <div style="grid-column:1 / -1;"><strong style="color:var(--navy);">Input Pemeriksaan ANC (Auto-Deteksi RESTI)</strong></div>
          <div class="form-group"><label>Tanggal Periksa</label><input name="tgl_periksa" type="date" class="form-control" value="${todayISO()}" required /></div>
          <div class="form-group"><label>Berat Badan (kg)</label><input name="bb_kg" type="number" step="0.1" class="form-control" placeholder="58.5" /></div>
          <div class="form-group"><label>Tensi Sistolik (mmHg)</label><input name="tensi_sistolik" type="number" class="form-control" placeholder="120 (>=140 RESTI)" /></div>
          <div class="form-group"><label>Tensi Diastolik (mmHg)</label><input name="tensi_diastolik" type="number" class="form-control" placeholder="80 (>=90 RESTI)" /></div>
          <div class="form-group"><label>LILA (cm)</label><input name="lila_cm" type="number" step="0.1" class="form-control" placeholder="24.5 (<23.5 KEK)" /></div>
          <div class="form-group"><label>Hb (g/dL)</label><input name="hb_gdl" type="number" step="0.1" class="form-control" placeholder="11.5 (<11 Anemia)" /></div>
          <div class="form-group"><label>TFU (cm)</label><input name="tfu_cm" type="number" step="0.1" class="form-control" /></div>
          <div class="form-group"><label>DJJ (bpm)</label><input name="djj_bpm" type="number" class="form-control" placeholder="140" /></div>
          <div class="form-group"><label>Tablet Fe (butir)</label><input name="tablet_fe" type="number" class="form-control" value="30" /></div>
          <div class="form-group"><label>Jadwal Kontrol Berikutnya</label><input name="jadwal_kontrol_berikutnya" type="date" class="form-control" /></div>
          <div class="form-group" style="grid-column:1 / -1;"><label>Tindakan / Catatan</label><input name="tindakan" class="form-control" /></div>
          <div style="grid-column:1 / -1;"><button type="submit" class="btn btn-primary btn-block">Simpan ANC</button></div>
        </form>

        <form id="form-persalinan" class="form-grid cols-2 card hidden" style="background:var(--gold-soft); border-color:var(--gold-border);">
          <div style="grid-column:1 / -1;"><strong style="color:var(--navy);">Transisi 1-Klik: Catat Persalinan &rarr; Nifas KF1–KF4 + Profil Bayi &amp; Imunisasi</strong></div>
          <div class="form-group"><label>Tgl Persalinan *</label><input name="tgl_persalinan" type="date" class="form-control" value="${todayISO()}" required /></div>
          <div class="form-group"><label>Cara Persalinan</label><select name="cara_persalinan" class="form-control"><option>Normal</option><option>SC (Caesar)</option><option>Vakum</option></select></div>
          <div class="form-group"><label>Nama Bayi (opsional)</label><input name="nama_anak" class="form-control" placeholder="Kosongkan = Bayi Ibu ..." /></div>
          <div class="form-group"><label>Jenis Kelamin *</label><select name="jenis_kelamin" class="form-control"><option value="L">Laki-laki</option><option value="P">Perempuan</option></select></div>
          <div class="form-group"><label>BB Lahir (kg)</label><input name="bb_lahir_kg" type="number" step="0.05" class="form-control" placeholder="3.1" /></div>
          <div class="form-group"><label>PB Lahir (cm)</label><input name="pb_lahir_cm" type="number" step="0.1" class="form-control" placeholder="49.0" /></div>
          <div class="form-group"><label>LK Lahir (cm)</label><input name="lk_lahir_cm" type="number" step="0.1" class="form-control" placeholder="34.0" /></div>
          <div class="form-group"><label>UK Saat Lahir (mg)</label><input name="umur_kehamilan_lahir_mg" type="number" class="form-control" placeholder="38" /></div>
          <div class="form-group"><label>Tempat di SHK</label><input name="tempat_shk" class="form-control" placeholder="Puskesmas / RS" /></div>
          <div class="form-group" style="justify-content:center;"><label><input type="checkbox" name="hb0_diberikan" checked /> Imunisasi HB0 sudah diberikan</label></div>
          <div style="grid-column:1 / -1;"><button type="submit" class="btn btn-primary btn-block">Simpan Persalinan &amp; Aktifkan Nifas + Bayi</button></div>
        </form>
      ` : ""}

      <h4 style="margin:12px 0 6px; color:var(--navy);">Riwayat ANC (${anc.length})</h4>
      ${anc.length === 0 ? `<small style="color:var(--text-muted);">Belum ada riwayat ANC.</small>` : `
        <div class="mobile-card-list">
          ${anc.map((a) => `
            <div class="record-card ${a.is_risti ? "risti" : ""}">
              <div class="record-card-top">
                <div>
                  <strong>${fmtDate(a.tgl_periksa)} (UK ${a.usia_kehamilan_minggu || "-"} mg)</strong>
                  <div style="font-size:0.84rem; color:var(--text-muted);">
                    Tensi ${a.tensi_sistolik || "-"}/${a.tensi_diastolik || "-"} • BB ${a.bb_kg || "-"} kg • LILA ${a.lila_cm || "-"} cm • Hb ${a.hb_gdl || "-"}
                  </div>
                  ${(a.tfu_cm || a.djj_bpm || a.tablet_fe) ? `<div style="font-size:0.8rem; color:var(--text-muted);">TFU ${a.tfu_cm || "-"} cm • DJJ ${a.djj_bpm || "-"} bpm • Fe ${a.tablet_fe ?? 0} butir</div>` : ""}
                  ${a.tindakan ? `<div style="font-size:0.82rem; margin-top:2px;">Catatan: ${esc(a.tindakan)}</div>` : ""}
                  ${a.alasan_risti ? `<small style="color:var(--red); font-weight:700; display:block; margin-top:2px;">${esc(a.alasan_risti)}</small>` : ""}
                </div>
                ${isBidanOrAdmin ? `<button class="btn btn-outline btn-sm btn-edit-anc" data-id="${a.id}"><i data-lucide="pencil"></i> Edit</button>` : ""}
              </div>
            </div>
          `).join("")}
        </div>
      `}

      ${anak.length > 0 ? `
        <h4 style="margin:12px 0 6px; color:var(--navy);">Anak Terdaftar (${anak.length})</h4>
        <div class="mobile-card-list">
          ${anak.map((a) => `
            <div class="record-card">
              <div class="record-card-top">
                <div><strong>${esc(a.nama_anak)}</strong> (${a.jenis_kelamin}) • Usia ${a.usia_bulan} bln</div>
                <button class="btn btn-primary btn-sm btn-detail-imun-anak" data-id="${a.id}"><i data-lucide="syringe"></i> Imunisasi</button>
              </div>
            </div>
          `).join("")}
        </div>
      ` : ""}
    `);

    document.querySelectorAll(".btn-detail-imun-anak").forEach((b) => {
      b.onclick = () => openImunisasiAnakModal(Number(b.dataset.id), user, onUpdated);
    });

    document.querySelectorAll(".btn-edit-anc").forEach((b) => {
      b.onclick = () => {
        const rec = anc.find((x) => Number(x.id) === Number(b.dataset.id));
        if (rec) openEditAncModal(rec, ibu, ibuId, user, onUpdated);
      };
    });

    const btnEditProfilIbu = document.getElementById("btn-edit-profil-ibu");
    if (btnEditProfilIbu) {
      btnEditProfilIbu.onclick = () => openEditIbuModal(ibu, hamilAktif, ibuId, user, onUpdated);
    }

    const btnEditNik = document.getElementById("btn-edit-nik");
    if (btnEditNik) {
      btnEditNik.onclick = () => {
        openModal(`Edit NIK — Ibu ${ibu.nama_lengkap}`, `
          <div class="alert alert-gold">Perbarui NIK 16 digit jika ada kekeliruan input. Perubahan ini digunakan untuk login warga.</div>
          <form id="form-edit-nik" class="form-grid">
            <div class="form-group"><label>NIK Ibu (16 Digit) *</label><input name="nik" class="form-control" inputmode="numeric" minlength="16" maxlength="16" value="${esc(ibu.nik || "")}" required /></div>
            <button type="submit" class="btn btn-primary btn-block">Simpan NIK Baru</button>
          </form>
        `);
        document.getElementById("form-edit-nik").onsubmit = async (e) => {
          e.preventDefault();
          const nik = new FormData(e.target).get("nik");
          try {
            const res = await apiFetch(`/api/ibu/${ibuId}`, { method: "PUT", body: { nik } });
            showToast(res.message, "success");
            openIbuDetailModal(ibuId, user, onUpdated);
            if (onUpdated) onUpdated();
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    }

    const btnResetTgl = document.getElementById("btn-reset-tgllahir");
    if (btnResetTgl) {
      btnResetTgl.onclick = () => {
        openModal(`Reset Tanggal Lahir — Ibu ${ibu.nama_lengkap}`, `
          <div class="alert alert-gold">Gunakan fitur ini jika ibu salah memasukkan tanggal lahir saat mendaftar agar bisa login kembali dengan NIK <strong>${esc(ibu.nik || "-")}</strong>.</div>
          <form id="form-reset-tgllahir" class="form-grid">
            <div class="form-group"><label>Tanggal Lahir Baru *</label><input name="tgl_lahir" type="date" class="form-control" value="${esc(ibu.tgl_lahir || "")}" required /></div>
            <button type="submit" class="btn btn-primary btn-block">Simpan Tanggal Lahir Baru</button>
          </form>
        `);
        document.getElementById("form-reset-tgllahir").onsubmit = async (e) => {
          e.preventDefault();
          const tgl_lahir = new FormData(e.target).get("tgl_lahir");
          try {
            const res = await apiFetch(`/api/ibu/${ibuId}`, { method: "PUT", body: { action: "reset_tgl_lahir", tgl_lahir } });
            showToast(res.message, "success");
            openIbuDetailModal(ibuId, user, onUpdated);
            if (onUpdated) onUpdated();
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    }

    const btnVerif = document.getElementById("btn-verif-ok");
    if (btnVerif) {
      btnVerif.onclick = async () => {
        try {
          await apiFetch(`/api/ibu/${ibuId}`, { method: "PUT", body: { action: "verifikasi", status_verifikasi: "terverifikasi" } });
          showToast("Pengajuan ibu berhasil disetujui.", "success");
          openIbuDetailModal(ibuId, user, onUpdated);
          if (onUpdated) onUpdated();
        } catch (err) { showToast(err.message, "error"); }
      };
    }

    const btnHapusIbu = document.getElementById("btn-ibu-hapus");
    if (btnHapusIbu) {
      btnHapusIbu.onclick = () => confirmHapusIbuModal(ibuId, ibu.nama_lengkap, onUpdated);
    }

    const btnMeninggal = document.getElementById("btn-ibu-meninggal");
    if (btnMeninggal) {
      btnMeninggal.onclick = () => {
        openModal(`Catat Kematian Ibu — ${ibu.nama_lengkap}`, `
          <div class="alert alert-red">Data ibu tetap disimpan sebagai arsip kematian (tidak dihapus).</div>
          <form id="form-ibu-meninggal" class="form-grid">
            <div class="form-group"><label>Tanggal Meninggal</label><input name="tgl_meninggal" type="date" class="form-control" value="${todayISO()}" required /></div>
            <div class="form-group"><label>Keterangan / Penyebab</label><input name="alasan_meninggal" class="form-control" placeholder="Contoh: Komplikasi persalinan" /></div>
            <button type="submit" class="btn btn-danger btn-block">Simpan Data Kematian Ibu</button>
          </form>
        `);
        document.getElementById("form-ibu-meninggal").onsubmit = async (e) => {
          e.preventDefault();
          try {
            const res = await apiFetch(`/api/ibu/${ibuId}`, { method: "PUT", body: { action: "catat_meninggal", ...Object.fromEntries(new FormData(e.target).entries()) } });
            showToast(res.message, "success");
            closeModal();
            if (onUpdated) onUpdated();
          } catch (err) { showToast(err.message, "error"); }
        };
      };
    }

    const btnPindah = document.getElementById("btn-pindah-desa");
    if (btnPindah) btnPindah.onclick = async () => {
      const dRes = await apiFetch("/api/master/desa");
      const desaOpts = (dRes.data || []).map((d) => `<option value="${d.id}">${esc(d.nama_desa)}</option>`).join("");
      openModal(`Pindah Domisili — Ibu ${ibu.nama_lengkap}`, `
        <div class="alert alert-gold">Seluruh riwayat kehamilan, ANC, nifas, dan balita akan ikut berpindah ke desa tujuan tanpa hilang.</div>
        <form id="form-pindah-desa" class="form-grid">
          <div class="form-group"><label>Desa Tujuan *</label><select name="desa_tujuan_id" class="form-control" required>${desaOpts}</select></div>
          <div class="form-group"><label>Dusun Baru</label><input name="dusun" class="form-control" placeholder="Nama dusun baru" /></div>
          <div class="form-group"><label>Alasan Pindah</label><input name="alasan" class="form-control" value="Pindah Domisili" /></div>
          <button type="submit" class="btn btn-primary btn-block">Pindahkan Domisili Sekarang</button>
        </form>
      `);
      document.getElementById("form-pindah-desa").onsubmit = async (e) => {
        e.preventDefault();
        const body = { action: "pindah_desa", ...Object.fromEntries(new FormData(e.target).entries()) };
        try {
          const res = await apiFetch(`/api/ibu/${ibuId}`, { method: "PUT", body });
          showToast(res.message, "success");
          closeModal();
          if (onUpdated) onUpdated();
        } catch (err) { showToast(err.message, "error"); }
      };
    };

    if (hamilAktif) {
      const formK = document.getElementById("form-k-monitor");
      if (formK && isBidanOrAdmin) {
        formK.onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const k_monitor = {};
          for (const item of K_SPEC) {
            k_monitor[item.key] = {
              done: Boolean(fd.get(`${item.key}_done`)),
              ...(item.hasReq ? {
                puskes: Boolean(fd.get(`${item.key}_puskes`)),
                lab: Boolean(fd.get(`${item.key}_lab`)),
                usg: Boolean(fd.get(`${item.key}_usg`)),
              } : {}),
            };
          }
          try {
            const res = await apiFetch("/api/kehamilan/k-monitor", {
              method: "PUT",
              body: { kehamilan_id: hamilAktif.id, k_monitor, status_tt: fd.get("status_tt") || "" },
            });
            showToast(res.message, "success");
            openIbuDetailModal(ibuId, user, onUpdated);
            if (onUpdated) onUpdated();
          } catch (err) { showToast(err.message, "error"); }
        };
      }

      const btnKaderLapor = document.getElementById("btn-kader-lapor");
      if (btnKaderLapor) {
        btnKaderLapor.onclick = () => {
          openModal(`Laporkan Kondisi Ibu ${ibu.nama_lengkap} ke Bidan`, `
            <form id="form-kader-lapor" class="form-grid">
              <div class="form-group">
                <label>Tingkat Prioritas</label>
                <select name="tingkat" class="form-control">
                  <option value="ringan">Info Rutin Posyandu</option>
                  <option value="sedang">Perlu Kunjungan Bidan</option>
                  <option value="bahaya">BAHAYA / RESTI (Masuk Prioritas Merah Bidan)</option>
                </select>
              </div>
              <div class="form-group"><label>Catatan Pemantauan Kader *</label><textarea name="isi_keluhan" class="form-control" required placeholder="Contoh: Ibu mengeluh pusing/bengkak..."></textarea></div>
              <button type="submit" class="btn btn-primary btn-block">Kirim Laporan ke Bidan Desa</button>
            </form>
          `);
          document.getElementById("form-kader-lapor").onsubmit = async (e) => {
            e.preventDefault();
            const body = { ibu_id: ibu.id, kategori: "Kehamilan", ...Object.fromEntries(new FormData(e.target).entries()) };
            try {
              const res = await apiFetch("/api/keluhan", { method: "POST", body });
              showToast(res.message, "success");
              closeModal();
              if (onUpdated) onUpdated();
            } catch (err) { showToast(err.message, "error"); }
          };
        };
      }

      const btnToggleAnc = document.getElementById("btn-toggle-anc");
      if (btnToggleAnc) btnToggleAnc.onclick = () => {
        document.getElementById("form-anc").classList.toggle("hidden");
        document.getElementById("form-persalinan").classList.add("hidden");
      };
      const btnTogglePers = document.getElementById("btn-toggle-persalinan");
      if (btnTogglePers) btnTogglePers.onclick = () => {
        document.getElementById("form-persalinan").classList.toggle("hidden");
        document.getElementById("form-anc").classList.add("hidden");
      };

      document.getElementById("form-anc").onsubmit = async (e) => {
        e.preventDefault();
        const body = { kehamilan_id: hamilAktif.id, ...Object.fromEntries(new FormData(e.target).entries()) };
        try {
          const res = await apiFetch("/api/anc", { method: "POST", body });
          showToast(res.message, res.is_risti ? "error" : "success");
          openIbuDetailModal(ibuId, user, onUpdated);
          if (onUpdated) onUpdated();
        } catch (err) { showToast(err.message, "error"); }
      };

      document.getElementById("form-persalinan").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const body = {
          kehamilan_id: hamilAktif.id,
          ...Object.fromEntries(fd.entries()),
          hb0_diberikan: fd.get("hb0_diberikan") ? 1 : 0,
        };
        try {
          const res = await apiFetch("/api/persalinan", { method: "POST", body });
          showToast(res.message, "success");
          closeModal();
          if (onUpdated) onUpdated();
        } catch (err) { showToast(err.message, "error"); }
      };
    }
  } catch (err) {
    openModal("Gagal Memuat", `<div class="alert alert-red">${esc(err.message)}</div>`);
  }
}


function confirmHapusIbuModal(ibuId, namaIbu, onDeleted) {
  openModal(`Hapus Data Ibu — ${namaIbu}`, `
    <div class="alert alert-red">
      <i data-lucide="alert-triangle"></i>
      <div>Hapus permanen data <strong>Ibu ${esc(namaIbu)}</strong> beserta seluruh riwayat kehamilan, ANC, nifas, keluhan, dan data anak terkait? Tindakan ini tidak dapat dibatalkan.</div>
    </div>
    <div style="display:flex; gap:8px; justify-content:flex-end;">
      <button id="btn-batal-hapus-ibu" class="btn btn-outline">Batal</button>
      <button id="btn-ok-hapus-ibu" class="btn btn-danger">Ya, Hapus Permanen</button>
    </div>
  `);
  document.getElementById("btn-batal-hapus-ibu").onclick = closeModal;
  document.getElementById("btn-ok-hapus-ibu").onclick = async () => {
    try {
      const res = await apiFetch(`/api/ibu/${ibuId}`, { method: "DELETE" });
      showToast(res.message || "Data ibu berhasil dihapus.", "success");
      closeModal();
      if (onDeleted) onDeleted();
    } catch (err) {
      showToast(err.message, "error");
    }
  };
}


function openEditAncModal(rec, ibu, ibuId, user, onUpdated) {
  openModal(`Edit Pemeriksaan ANC — Ibu ${ibu.nama_lengkap}`, `
    <div class="alert alert-gold">
      <i data-lucide="pencil"></i>
      <div>Perbaiki data ANC jika ada kekeliruan input. Status RESTI &amp; usia kehamilan akan dihitung ulang secara otomatis.</div>
    </div>
    <form id="form-edit-anc" class="form-grid cols-2">
      <div class="form-group"><label>Tanggal Periksa *</label><input name="tgl_periksa" type="date" class="form-control" value="${esc((rec.tgl_periksa || "").slice(0, 10))}" required /></div>
      <div class="form-group"><label>Berat Badan (kg)</label><input name="bb_kg" type="number" step="0.1" class="form-control" value="${rec.bb_kg ?? ""}" /></div>
      <div class="form-group"><label>Tensi Sistolik (mmHg)</label><input name="tensi_sistolik" type="number" class="form-control" value="${rec.tensi_sistolik ?? ""}" /></div>
      <div class="form-group"><label>Tensi Diastolik (mmHg)</label><input name="tensi_diastolik" type="number" class="form-control" value="${rec.tensi_diastolik ?? ""}" /></div>
      <div class="form-group"><label>LILA (cm)</label><input name="lila_cm" type="number" step="0.1" class="form-control" value="${rec.lila_cm ?? ""}" /></div>
      <div class="form-group"><label>Hb (g/dL)</label><input name="hb_gdl" type="number" step="0.1" class="form-control" value="${rec.hb_gdl ?? ""}" /></div>
      <div class="form-group"><label>TFU (cm)</label><input name="tfu_cm" type="number" step="0.1" class="form-control" value="${rec.tfu_cm ?? ""}" /></div>
      <div class="form-group"><label>DJJ (bpm)</label><input name="djj_bpm" type="number" class="form-control" value="${rec.djj_bpm ?? ""}" /></div>
      <div class="form-group"><label>Tablet Fe (butir)</label><input name="tablet_fe" type="number" class="form-control" value="${rec.tablet_fe ?? 0}" /></div>
      <div class="form-group"><label>Jadwal Kontrol Berikutnya</label><input name="jadwal_kontrol_berikutnya" type="date" class="form-control" value="${esc((rec.jadwal_kontrol_berikutnya || "").slice(0, 10))}" /></div>
      <div class="form-group" style="grid-column:1 / -1;"><label>Keluhan ANC</label><input name="keluhan_anc" class="form-control" value="${esc(rec.keluhan_anc || "")}" /></div>
      <div class="form-group" style="grid-column:1 / -1;"><label>Tindakan / Catatan</label><input name="tindakan" class="form-control" value="${esc(rec.tindakan || "")}" /></div>
      <div style="grid-column:1 / -1; display:flex; gap:8px;">
        <button type="button" id="btn-back-edit-anc" class="btn btn-outline">Kembali</button>
        <button type="submit" class="btn btn-primary" style="flex:1;"><i data-lucide="save"></i> Simpan Perubahan ANC</button>
      </div>
    </form>
  `);

  document.getElementById("btn-back-edit-anc").onclick = () => openIbuDetailModal(ibuId, user, onUpdated);

  document.getElementById("form-edit-anc").onsubmit = async (e) => {
    e.preventDefault();
    const body = { id: rec.id, ...Object.fromEntries(new FormData(e.target).entries()) };
    try {
      const res = await apiFetch("/api/anc", { method: "PUT", body });
      showToast(res.message, res.is_risti ? "error" : "success");
      openIbuDetailModal(ibuId, user, onUpdated);
      if (onUpdated) onUpdated();
    } catch (err) {
      showToast(err.message, "error");
    }
  };
}


async function openEditIbuModal(ibu, hamilAktif, ibuId, user, onUpdated) {
  let posOpts = [];
  try {
    const pRes = await apiFetch(`/api/master/posyandu?desa_id=${ibu.desa_id || ""}`);
    posOpts = pRes.data || [];
  } catch {}

  openModal(`Edit Profil Ibu — ${ibu.nama_lengkap}`, `
    <form id="form-edit-profil-ibu" class="form-grid cols-2">
      <div class="form-group"><label>Nama Lengkap Ibu *</label><input name="nama_lengkap" class="form-control" required value="${esc(ibu.nama_lengkap || "")}" /></div>
      <div class="form-group"><label>Tanggal Lahir *</label><input name="tgl_lahir" type="date" class="form-control" required value="${esc((ibu.tgl_lahir || "").slice(0, 10))}" /></div>
      <div class="form-group"><label>NIK Ibu (16 Digit)</label><input name="nik" class="form-control" inputmode="numeric" maxlength="16" value="${esc(ibu.nik || "")}" placeholder="16 digit" /></div>
      <div class="form-group"><label>No. KK (opsional)</label><input name="no_kk" class="form-control" inputmode="numeric" maxlength="16" value="${esc(ibu.no_kk || "")}" placeholder="16 digit" /></div>
      <div class="form-group"><label>Nama Suami</label><input name="nama_suami" class="form-control" value="${esc(ibu.nama_suami || "")}" /></div>
      <div class="form-group">
        <label>Golongan Darah</label>
        <select name="gol_darah" class="form-control">
          ${["Belum Tahu", "A", "B", "AB", "O"].map((g) => `<option value="${g}" ${ibu.gol_darah === g ? "selected" : ""}>${g}</option>`).join("")}
        </select>
      </div>
      <div class="form-group">
        <label>Posyandu Wilayah</label>
        <select name="posyandu_id" class="form-control">
          <option value="">-- Pilih Posyandu --</option>
          ${posOpts.map((p) => `<option value="${p.id}" ${Number(ibu.posyandu_id) === Number(p.id) ? "selected" : ""}>${esc(p.nama_posyandu)} (${esc(p.dusun)})</option>`).join("")}
        </select>
      </div>
      <div class="form-group"><label>Dusun / Blok</label><input name="dusun" class="form-control" value="${esc(ibu.dusun || "")}" /></div>
      <div class="form-group" style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div><label>RT</label><input name="rt" class="form-control" value="${esc(ibu.rt || "")}" /></div>
        <div><label>RW</label><input name="rw" class="form-control" value="${esc(ibu.rw || "")}" /></div>
      </div>
      <div class="form-group">
        <label>Tipe Kontak</label>
        <select name="tipe_kontak" class="form-control">
          <option value="pribadi" ${ibu.tipe_kontak === "pribadi" ? "selected" : ""}>HP Pribadi</option>
          <option value="keluarga" ${ibu.tipe_kontak === "keluarga" ? "selected" : ""}>HP Keluarga / Suami</option>
          <option value="kader" ${ibu.tipe_kontak === "kader" ? "selected" : ""}>Tanpa HP (Titip Kader)</option>
        </select>
      </div>
      <div class="form-group"><label>No. WhatsApp</label><input name="no_wa" class="form-control" inputmode="tel" value="${esc(ibu.no_wa || "")}" placeholder="08..." /></div>
      <div class="form-group"><label>Nama Pemilik WA (jika HP keluarga)</label><input name="nama_pemilik_wa" class="form-control" value="${esc(ibu.nama_pemilik_wa || "")}" /></div>
      <div class="form-group"><label>HPHT (jika hamil)</label><input name="hpht" type="date" class="form-control" value="${esc((hamilAktif?.hpht || "").slice(0, 10))}" /></div>
      <div class="form-group" style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;">
        <div><label>G</label><input name="kehamilan_ke" type="number" min="1" class="form-control" value="${hamilAktif?.kehamilan_ke ?? 1}" /></div>
        <div><label>P</label><input name="paritas" type="number" min="0" class="form-control" value="${hamilAktif?.paritas ?? 0}" /></div>
        <div><label>A</label><input name="abortus" type="number" min="0" class="form-control" value="${hamilAktif?.abortus ?? 0}" /></div>
      </div>
      <div class="form-group" style="grid-column:1 / -1;"><label>Catatan Bidan</label><input name="catatan_bidan" class="form-control" value="${esc(ibu.catatan_bidan || "")}" /></div>
      <div style="grid-column:1 / -1; display:flex; gap:8px;">
        <button type="button" id="btn-back-edit-ibu" class="btn btn-outline">Kembali</button>
        <button type="submit" class="btn btn-primary" style="flex:1;"><i data-lucide="save"></i> Simpan Perubahan Profil Ibu</button>
      </div>
    </form>
  `);

  document.getElementById("btn-back-edit-ibu").onclick = () => openIbuDetailModal(ibuId, user, onUpdated);
  document.getElementById("form-edit-profil-ibu").onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target).entries());
    try {
      const res = await apiFetch(`/api/ibu/${ibuId}`, { method: "PUT", body });
      showToast(res.message, "success");
      openIbuDetailModal(ibuId, user, onUpdated);
      if (onUpdated) onUpdated();
    } catch (err) {
      showToast(err.message, "error");
    }
  };
}
