import { apiFetch } from "../api.js";
import { exportSingleSheetExcel } from "../excel.js";
import { esc, refreshIcons, showToast, todayISO } from "../utils.js";

const NAMA_BULAN = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];

async function copyTableAsTSV(rows, label) {
  if (!rows || rows.length === 0) {
    showToast(`Tidak ada data ${label} untuk disalin.`, "info");
    return;
  }
  const keys = Object.keys(rows[0]);
  const lines = [
    keys.join("\t"),
    ...rows.map((r) => keys.map((k) => String(r[k] ?? "").replace(/[\t\r\n]+/g, " ")).join("\t")),
  ];
  try {
    await navigator.clipboard.writeText(lines.join("\n"));
    showToast(`${rows.length} baris ${label} tersalin! Silakan Paste (Ctrl+V) di Google Sheets.`, "success");
  } catch {
    showToast("Gagal menyalin otomatis. Gunakan tombol Download Excel (.xlsx).", "error");
  }
}

function downloadAnc12TExcel(desaName, bulan, tahun, ancRows) {
  if (!window.XLSX) return showToast("Library Excel belum siap.", "error");
  const wb = window.XLSX.utils.book_new();
  const byIbu = new Map();
  for (const r of ancRows) {
    if (!byIbu.has(r.ibu_id)) {
      byIbu.set(r.ibu_id, { info: r, visits: [] });
    }
    byIbu.get(r.ibu_id).visits.push(r);
  }

  const aoa = [[`Kriteria ${NAMA_BULAN[bulan - 1] || bulan} ${tahun} — Desa ${desaName}`], []];
  let no = 1;
  for (const { info, visits } of byIbu.values()) {
    aoa.push(["NOMOR REKAM MEDIS / KOHORT", "", ":", info.kode_qr || no]);
    aoa.push(["NAMA LENGKAP PASIEN", "", ":", info.nama_lengkap || ""]);
    aoa.push(["TANGGAL LAHIR PASIEN", "", ":", info.tgl_lahir || ""]);
    aoa.push(["NIK BUMIL", "", ":", String(info.nik || "")]);
    aoa.push(["TANGGAL PARTUS", "", ":", info.tgl_partus || info.hpl || ""]);
    aoa.push(["PETUGAS", "", ":", desaName]);
    aoa.push(["NO", "KONTAK KE", "K1", "K2", "K3", "K4", "K5", "K6"]);
    aoa.push(["USIA MINGGU", "0-12 MINGGU", "", "<12-24 MINGGU", "", ">24 MINGGU SAMPAI KELAHIRAN", "", ""]);
    const colVal = (fn) => {
      const arr = ["", "", "", "", "", ""];
      visits.slice(0, 6).forEach((v, i) => { arr[i] = fn(v); });
      return arr;
    };
    aoa.push(["1", "a. Tinggi Badan", info.tb_cm || "", "", "", "", "", ""]);
    aoa.push(["", "b. Timbang Berat Badan", ...colVal((v) => v.bb_kg ?? "")]);
    aoa.push(["2", "Tekanan Darah", ...colVal((v) => (v.tensi_sistolik ? `${v.tensi_sistolik}/${v.tensi_diastolik || ""}` : ""))]);
    aoa.push(["3", "Nilai Status Gizi (Ukur LILA)", ...colVal((v) => v.lila_cm ?? "")]);
    aoa.push(["4", "Ukur Tinggi Fundus Uteri", ...colVal((v) => v.tfu_cm ?? "")]);
    aoa.push(["5", "Presentasi Janin & DJJ", ...colVal((v) => [v.presentasi_janin, v.djj_bpm].filter(Boolean).join(", "))]);
    aoa.push(["6", "Imunisasi TT (T1-T5)", ...colVal((v) => v.status_tt || info.k_status_tt || "")]);
    aoa.push(["7", "Tablet Tambah Darah (Fe)", ...colVal((v) => v.tablet_fe ?? "")]);
    aoa.push(["8", "a. Tes Kehamilan", ...colVal((v) => v.tes_kehamilan || "")]);
    aoa.push(["", "b. Golongan Darah", info.gol_darah || "", "", "", "", "", ""]);
    aoa.push(["", "c. Kadar Hemoglobin (Hb)", ...colVal((v) => v.hb_gdl ?? "")]);
    aoa.push(["", "d. HIV, Sifilis & Hepatitis", ...colVal((v) => v.hasil_triple_e || "")]);
    aoa.push(["", "e. Gula Darah Sewaktu (GDS)", ...colVal((v) => v.gds_mgdl ?? "")]);
    aoa.push(["9", "Tata Laksana", ...colVal((v) => v.tindakan || "")]);
    aoa.push(["10", "Temu Wicara / Konseling", ...colVal(() => "v")]);
    aoa.push(["11", "Dokter / USG", ...colVal((v) => v.usg_dokter || "")]);
    aoa.push(["12", "Skrining Kesehatan Jiwa", ...colVal((v) => v.skrining_jiwa || "")]);
    aoa.push([]);
    no++;
  }

  const ws = window.XLSX.utils.aoa_to_sheet(aoa);
  if (ws["!ref"]) {
    const rng = window.XLSX.utils.decode_range(ws["!ref"]);
    for (let R = rng.s.r; R <= rng.e.r; R++) {
      const lblCell = ws[window.XLSX.utils.encode_cell({ r: R, c: 0 })];
      if (lblCell && String(lblCell.v || "").trim() === "NIK BUMIL") {
        const nikCell = ws[window.XLSX.utils.encode_cell({ r: R, c: 3 })];
        if (nikCell && nikCell.v !== "") {
          nikCell.v = String(nikCell.v);
          nikCell.t = "s";
          nikCell.z = "@";
        }
      }
    }
  }
  ws["!cols"] = [{ wch: 6 }, { wch: 30 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }];
  window.XLSX.utils.book_append_sheet(wb, ws, `${NAMA_BULAN[bulan - 1]}`.slice(0, 31));
  const safeDesa = String(desaName || "Desa").replace(/\s+/g, "_");
  const filename = `ANC_-_${safeDesa}_${NAMA_BULAN[bulan - 1]}_${tahun}.xlsx`;
  window.XLSX.writeFile(wb, filename);
  showToast(`File ${filename} berhasil diunduh.`, "success");
}

export async function renderExportSpmView(container, user) {
  const now = todayISO();
  let state = {
    tab: "spm",
    spm_mode: "bulanan",
    tahun: Number(now.slice(0, 4)),
    bulan: Number(now.slice(5, 7)),
    triwulan: Math.ceil(Number(now.slice(5, 7)) / 3),
    desa_id: user.desa_id || "",
  };
  let desaList = [];
  if (["super_admin", "bidan_koordinator"].includes(user.role)) {
    try {
      const dRes = await apiFetch("/api/master/desa");
      desaList = dRes.data || [];
      if (!state.desa_id && desaList.length > 0) state.desa_id = (desaList.find((d) => d.aktif) || desaList[0]).id;
    } catch {}
  }

  container.innerHTML = `
    <div class="toolbar">
      <div>
        <h2 style="margin:0; color:var(--navy);">Export SPM &amp; ANC (Siap Copas)</h2>
        <small style="color:var(--text-muted);">Format siap tempel ke Google Sheets SPM Bulanan (atau Triwulan) &amp; Excel ANC 12 T Bulanan</small>
      </div>
    </div>

    <div class="tabs">
      <button id="spm-tab-spm" class="tab-btn active" type="button"><i data-lucide="layers"></i> Laporan SPM (Bulanan)</button>
      <button id="spm-tab-anc" class="tab-btn" type="button"><i data-lucide="stethoscope"></i> Laporan ANC Bulanan (12 T)</button>
    </div>

    <div class="card">
      <div class="form-grid cols-2" style="margin-bottom:12px;">
        <div class="form-group" id="spm-mode-wrap">
          <label>Periode Laporan SPM</label>
          <select id="spm-mode" class="form-control">
            <option value="bulanan" selected>Bulanan (Utama)</option>
            <option value="triwulan">Triwulan (Cadangan 3 Bulanan)</option>
          </select>
        </div>
        <div class="form-group" id="spm-bln-wrap">
          <label>Bulan</label>
          <select id="spm-bulan" class="form-control">
            ${NAMA_BULAN.map((nb, i) => `<option value="${i + 1}" ${i + 1 === state.bulan ? "selected" : ""}>${nb}</option>`).join("")}
          </select>
        </div>
        <div class="form-group hidden" id="spm-tw-wrap">
          <label>Triwulan</label>
          <select id="spm-triwulan" class="form-control">
            <option value="1" ${state.triwulan === 1 ? "selected" : ""}>Triwulan 1 (Jan–Mar)</option>
            <option value="2" ${state.triwulan === 2 ? "selected" : ""}>Triwulan 2 (Apr–Jun)</option>
            <option value="3" ${state.triwulan === 3 ? "selected" : ""}>Triwulan 3 (Jul–Sep)</option>
            <option value="4" ${state.triwulan === 4 ? "selected" : ""}>Triwulan 4 (Okt–Des)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Tahun</label>
          <input id="spm-tahun" type="number" class="form-control" value="${state.tahun}" />
        </div>
        ${desaList.length > 0 ? `
          <div class="form-group" style="grid-column:1 / -1;">
            <label>Pilih Desa</label>
            <select id="spm-desa" class="form-control">
              <option value="all">Semua Desa</option>
              ${desaList.map((d) => `<option value="${d.id}" ${Number(d.id) === Number(state.desa_id) ? "selected" : ""}>${esc(d.nama_desa)}</option>`).join("")}
            </select>
          </div>
        ` : ""}
      </div>
      <div id="spm-result-box">Memuat data SPM &amp; ANC...</div>
    </div>
  `;
  refreshIcons();

  const syncFilterVisibility = () => {
    const isSpm = state.tab === "spm";
    const isTw = isSpm && state.spm_mode === "triwulan";
    document.getElementById("spm-tab-spm").classList.toggle("active", isSpm);
    document.getElementById("spm-tab-anc").classList.toggle("active", !isSpm);
    document.getElementById("spm-mode-wrap").classList.toggle("hidden", !isSpm);
    document.getElementById("spm-tw-wrap").classList.toggle("hidden", !isTw);
    document.getElementById("spm-bln-wrap").classList.toggle("hidden", isTw);
  };

  const loadData = async () => {
    const box = document.getElementById("spm-result-box");
    box.innerHTML = `<p style="color:var(--text-muted);">Memuat data...</p>`;
    try {
      const activeMode = state.tab === "spm" ? state.spm_mode : "bulanan";
      const qs = new URLSearchParams({
        mode: activeMode,
        tahun: String(state.tahun),
        bulan: String(state.bulan),
        triwulan: String(state.triwulan),
        ...(state.desa_id && state.desa_id !== "all" ? { desa_id: String(state.desa_id) } : {}),
      });
      const res = await apiFetch(`/api/laporan/spm?${qs}`);
      const desaName = res.desa?.nama_desa || "Desa";

      if (state.tab === "spm") {
        const k6Meta = res.spm_k6_meta || { total_bumil: (res.spm_k6 || []).length, total_k6: (res.spm_k6 || []).length, non_k6_excluded: 0 };
        const k6Note = k6Meta.non_k6_excluded > 0
          ? `Khusus K6: ${k6Meta.total_k6} ibu tersaring • ${k6Meta.non_k6_excluded} bumil K1–K5 tidak ikut disalin`
          : `Khusus K6: ${k6Meta.total_k6} ibu (tidak ada bumil K1–K5 yang tersaring keluar)`;
        const sheets = [
          { key: "spm_bulin", title: "1. BNBA SPM BULIN (Ibu Bersalin)", rows: res.spm_bulin || [], fname: "SPM_BULIN" },
          { key: "spm_kn_lengkap", title: "2. BNBA SPM KN Lengkap", rows: res.spm_kn_lengkap || [], fname: "SPM_KN_Lengkap" },
          { key: "spm_k6", title: "3. BNBA SPM K6 (Khusus Ibu Hamil K6)", rows: res.spm_k6 || [], fname: "SPM_K6", note: k6Note },
          { key: "spm_balita", title: "4. BNBA SPM Pel. Kesehatan Balita", rows: res.spm_balita || [], fname: "SPM_Balita" },
          { key: "data_kematian", title: "5. DATA KEMATIAN", rows: res.data_kematian || [], fname: "Data_Kematian" },
        ];
        const periodeLabel = activeMode === "bulanan"
          ? `${NAMA_BULAN[state.bulan - 1]} ${state.tahun}`
          : `Triwulan ${state.triwulan} ${state.tahun}`;
        const filePeriod = activeMode === "bulanan"
          ? `${state.tahun}-${String(state.bulan).padStart(2, "0")}`
          : `TW${state.triwulan}_${state.tahun}`;

        box.innerHTML = `
          <div class="alert alert-gold">
            <i data-lucide="info"></i>
            <div>Menampilkan laporan SPM <strong>${esc(periodeLabel)}</strong>. Klik <strong>Salin Tabel</strong> lalu <strong>Paste (Ctrl+V)</strong> langsung ke Google Sheets, atau <strong>Download .xlsx</strong> (kolom NIK &amp; No. KK otomatis diformat Teks).</div>
          </div>
          <div class="mobile-card-list">
            ${sheets.map((s) => `
              <div class="record-card">
                <div class="record-card-top">
                  <div><strong>${esc(s.title)}</strong><br><small style="color:var(--text-muted);">${s.rows.length} baris data (${esc(res.start_date)} s/d ${esc(res.end_date)})</small>${s.note ? `<div style="margin-top:4px;"><span class="badge badge-gold">${esc(s.note)}</span></div>` : ""}</div>
                  <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button class="btn btn-outline btn-sm btn-copy-spm" data-key="${s.key}" data-title="${esc(s.title)}"><i data-lucide="copy"></i> Salin Tabel</button>
                    <button class="btn btn-excel btn-sm btn-dl-spm" data-key="${s.key}" data-fname="${s.fname}"><i data-lucide="download"></i> Download .xlsx</button>
                  </div>
                </div>
              </div>
            `).join("")}
          </div>
        `;
        refreshIcons();
        box.querySelectorAll(".btn-copy-spm").forEach((b) => {
          b.onclick = () => copyTableAsTSV(res[b.dataset.key] || [], b.dataset.title);
        });
        box.querySelectorAll(".btn-dl-spm").forEach((b) => {
          b.onclick = () => exportSingleSheetExcel(b.dataset.fname, desaName, res[b.dataset.key] || [], filePeriod);
        });
      } else {
        const ancRows = res.anc_12t || [];
        box.innerHTML = `
          <div class="alert alert-green">
            <i data-lucide="file-spreadsheet"></i>
            <div>Ditemukan <strong>${ancRows.length} pemeriksaan ANC</strong> pada bulan <strong>${NAMA_BULAN[state.bulan - 1]} ${state.tahun}</strong> untuk format kartu <strong>12 T (K1–K6)</strong>.</div>
          </div>
          <button id="btn-dl-anc-12t" class="btn btn-excel btn-block">
            <i data-lucide="download"></i> Download ANC - ${esc(desaName)} (${NAMA_BULAN[state.bulan - 1]} ${state.tahun}).xlsx
          </button>
        `;
        refreshIcons();
        document.getElementById("btn-dl-anc-12t").onclick = () => downloadAnc12TExcel(desaName, state.bulan, state.tahun, ancRows);
      }
    } catch (err) {
      box.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
    }
  };

  document.getElementById("spm-tab-spm").onclick = () => { state.tab = "spm"; syncFilterVisibility(); loadData(); };
  document.getElementById("spm-tab-anc").onclick = () => { state.tab = "anc"; syncFilterVisibility(); loadData(); };
  document.getElementById("spm-mode").onchange = (e) => { state.spm_mode = e.target.value; syncFilterVisibility(); loadData(); };
  document.getElementById("spm-triwulan").onchange = (e) => { state.triwulan = Number(e.target.value); loadData(); };
  document.getElementById("spm-bulan").onchange = (e) => { state.bulan = Number(e.target.value); loadData(); };
  document.getElementById("spm-tahun").onchange = (e) => { state.tahun = Number(e.target.value); loadData(); };
  const desaSel = document.getElementById("spm-desa");
  if (desaSel) desaSel.onchange = (e) => { state.desa_id = e.target.value; loadData(); };

  syncFilterVisibility();
  loadData();
}
