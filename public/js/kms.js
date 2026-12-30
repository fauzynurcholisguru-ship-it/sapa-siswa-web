import { apiFetch } from "./api.js";
import { esc, fmtDate, openModal } from "./utils.js";

let activeChart = null;

function whoRefBB(usiaBulan, jk = "L") {
  const sexFactor = jk === "P" ? 0.95 : 1.0;
  const median = (usiaBulan <= 12
    ? 3.3 + usiaBulan * 0.54
    : 9.8 + (usiaBulan - 12) * 0.21) * sexFactor;
  return {
    batasMerah: Number((median * 0.76).toFixed(2)),
    batasKuning: Number((median * 0.85).toFixed(2)),
    median: Number(median.toFixed(2)),
    batasAtas: Number((median * 1.22).toFixed(2)),
  };
}

function whoRefTB(usiaBulan, jk = "L") {
  const sexFactor = jk === "P" ? 0.985 : 1.0;
  const median = (usiaBulan <= 12
    ? 49.8 + usiaBulan * 2.15
    : 75.6 + (usiaBulan - 12) * 0.78) * sexFactor;
  return {
    batasStunting: Number((median * 0.92).toFixed(1)),
    median: Number(median.toFixed(1)),
    batasAtas: Number((median * 1.08).toFixed(1)),
  };
}

export async function openKmsModal(anak, preloadedPenimbangan = null) {
  openModal(`Grafik KMS Interaktif — ${anak.nama_anak}`, `<p>Memuat data pertumbuhan anak...</p>`);

  let rows = preloadedPenimbangan;
  if (!rows) {
    try {
      const res = await apiFetch(`/api/balita/timbang?anak_id=${anak.id}`);
      rows = res.data || [];
    } catch (err) {
      openModal("Gagal Memuat KMS", `<div class="alert alert-red">${esc(err.message)}</div>`);
      return;
    }
  }

  // Urutkan kronologis dari usia termuda -> terbaru untuk grafik
  const sorted = [...rows].sort((a, b) => (a.usia_bulan - b.usia_bulan) || a.tgl_timbang.localeCompare(b.tgl_timbang));
  let mode = "bb"; // 'bb' | 'tb'

  const drawContent = () => {
    openModal(`Grafik KMS Interaktif — ${anak.nama_anak}`, `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div>
          <span class="badge badge-navy">${anak.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"}</span>
          <span class="badge badge-gold">Usia ${anak.usia_bulan ?? "-"} bulan</span>
          <span class="badge ${anak.is_stunting_alert ? "badge-red" : "badge-green"}">${esc(anak.status_gizi_terakhir || "Normal")}</span>
        </div>
      </div>

      <div class="tabs">
        <button id="kms-tab-bb" class="tab-btn ${mode === "bb" ? "active" : ""}" type="button">
          <i data-lucide="trending-up"></i> KMS Berat Badan (BB/U)
        </button>
        <button id="kms-tab-tb" class="tab-btn ${mode === "tb" ? "active" : ""}" type="button">
          <i data-lucide="ruler"></i> Tinggi Badan / Stunting (TB/U)
        </button>
      </div>

      ${sorted.length === 0 ? `
        <div class="alert alert-gold">Belum ada data penimbangan untuk ditampilkan pada grafik KMS.</div>
      ` : `
        <div class="card" style="padding:12px; background:#fff;">
          <div style="position:relative; height:270px; width:100%;">
            <canvas id="kms-chart-canvas"></canvas>
          </div>
          <div style="font-size:0.78rem; color:var(--text-muted); margin-top:8px; text-align:center;">
            ${mode === "bb"
              ? "Garis <strong>Biru Dongker</strong> = Berat anak • <strong>Hijau</strong> = Ideal (Median) • <strong>Kuning</strong> = Waspada • <strong>Merah</strong> = Batas Bawah Gizi Kurang (-2 SD)"
              : "Garis <strong>Biru Dongker</strong> = Tinggi anak • <strong>Hijau</strong> = Ideal (Median) • <strong>Merah</strong> = Batas Risiko Stunting (-2 SD)"}
          </div>
        </div>

        <h4 style="margin:10px 0 6px; color:var(--navy);">Riwayat Penimbangan (${sorted.length}x)</h4>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Tanggal</th><th>Usia</th><th>BB (kg)</th><th>TB (cm)</th><th>LK (cm)</th><th>Tren</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${[...sorted].reverse().map((p) => `
                <tr>
                  <td>${fmtDate(p.tgl_timbang)}</td>
                  <td>${p.usia_bulan} bln</td>
                  <td><strong>${p.bb_kg}</strong></td>
                  <td>${p.tb_cm}</td>
                  <td>${p.lk_cm || "-"}</td>
                  <td><span class="badge badge-gold">${esc(p.tren_bb)}</span></td>
                  <td><span class="badge ${p.is_alert ? "badge-red" : "badge-green"}">${esc(p.status_gizi)}</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `}
    `);

    document.getElementById("kms-tab-bb").onclick = () => { mode = "bb"; drawContent(); };
    document.getElementById("kms-tab-tb").onclick = () => { mode = "tb"; drawContent(); };

    if (sorted.length > 0 && window.Chart) {
      if (activeChart) {
        try { activeChart.destroy(); } catch {}
      }
      const ctx = document.getElementById("kms-chart-canvas").getContext("2d");
      const labels = sorted.map((p) => `${p.usia_bulan} bln`);

      let datasets = [];
      if (mode === "bb") {
        const refs = sorted.map((p) => whoRefBB(p.usia_bulan, anak.jenis_kelamin));
        datasets = [
          {
            label: "Batas Atas (+2 SD)",
            data: refs.map((r) => r.batasAtas),
            borderColor: "rgba(21, 128, 61, 0.25)",
            borderDash: [4, 4],
            pointRadius: 0,
            fill: false,
          },
          {
            label: "Ideal / Median WHO",
            data: refs.map((r) => r.median),
            borderColor: "#15803D",
            backgroundColor: "rgba(220, 252, 231, 0.45)",
            borderWidth: 2,
            pointRadius: 0,
            fill: "+1",
          },
          {
            label: "Batas Waspada",
            data: refs.map((r) => r.batasKuning),
            borderColor: "#F5B700",
            backgroundColor: "rgba(255, 248, 219, 0.55)",
            borderWidth: 1.5,
            borderDash: [5, 3],
            pointRadius: 0,
            fill: "+1",
          },
          {
            label: "Batas Bawah Merah (-2 SD)",
            data: refs.map((r) => r.batasMerah),
            borderColor: "#DC2626",
            backgroundColor: "rgba(254, 226, 226, 0.45)",
            borderWidth: 2,
            pointRadius: 0,
            fill: "origin",
          },
          {
            label: `BB ${anak.nama_anak} (kg)`,
            data: sorted.map((p) => Number(p.bb_kg)),
            borderColor: "#0F2540",
            backgroundColor: "#F5B700",
            borderWidth: 3,
            pointRadius: 5,
            pointHoverRadius: 7,
            pointBorderColor: "#0F2540",
            pointBorderWidth: 2,
            tension: 0.25,
            fill: false,
          },
        ];
      } else {
        const refs = sorted.map((p) => whoRefTB(p.usia_bulan, anak.jenis_kelamin));
        datasets = [
          {
            label: "Ideal / Median WHO",
            data: refs.map((r) => r.median),
            borderColor: "#15803D",
            backgroundColor: "rgba(220, 252, 231, 0.45)",
            borderWidth: 2,
            pointRadius: 0,
            fill: "+1",
          },
          {
            label: "Ambang Risiko Stunting (-2 SD)",
            data: refs.map((r) => r.batasStunting),
            borderColor: "#DC2626",
            backgroundColor: "rgba(254, 226, 226, 0.45)",
            borderWidth: 2,
            borderDash: [5, 3],
            pointRadius: 0,
            fill: "origin",
          },
          {
            label: `TB ${anak.nama_anak} (cm)`,
            data: sorted.map((p) => Number(p.tb_cm)),
            borderColor: "#0F2540",
            backgroundColor: "#F5B700",
            borderWidth: 3,
            pointRadius: 5,
            pointHoverRadius: 7,
            pointBorderColor: "#0F2540",
            pointBorderWidth: 2,
            tension: 0.25,
            fill: false,
          },
        ];
      }

      activeChart = new window.Chart(ctx, {
        type: "line",
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } },
            tooltip: {
              callbacks: {
                title: (items) => {
                  const idx = items[0]?.dataIndex ?? 0;
                  const p = sorted[idx];
                  return p ? `Usia ${p.usia_bulan} bln (${fmtDate(p.tgl_timbang)})` : "";
                },
              },
            },
          },
          scales: {
            y: {
              title: { display: true, text: mode === "bb" ? "Berat Badan (kg)" : "Tinggi Badan (cm)" },
              grid: { color: "#E2E8F0" },
            },
            x: {
              title: { display: true, text: "Usia Anak (Bulan)" },
              grid: { display: false },
            },
          },
        },
      });
    }
  };

  drawContent();
}
