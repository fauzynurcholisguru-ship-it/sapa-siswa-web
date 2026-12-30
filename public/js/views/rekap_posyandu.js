import { apiFetch } from "../api.js";
import { closeModal, esc, openModal, refreshIcons, showToast, todayISO } from "../utils.js";

const NAMA_BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

// ============================================================================
// DEFINISI 3 TEMPLATE LAPORAN POSYANDU (PERSIS SESUAI CONTOH EXCEL)
// ============================================================================

export const IMUNISASI_GROUPS = [
  { group: "BCG", doses: [{ code: "bcg", label: "" }] },
  { group: "POLIO", doses: [{ code: "polio1", label: "1" }, { code: "polio2", label: "2" }, { code: "polio3", label: "3" }, { code: "polio4", label: "4" }] },
  { group: "DPT + HB", doses: [{ code: "dpthb1", label: "1" }, { code: "dpthb2", label: "2" }, { code: "dpthb3", label: "3" }] },
  { group: "BOSTER DPT+HB", doses: [{ code: "boster_dpthb", label: "" }] },
  { group: "BOSTER CAMPAK", doses: [{ code: "boster_campak", label: "" }] },
  { group: "IPV", doses: [{ code: "ipv", label: "" }] },
  { group: "CAMPAK", doses: [{ code: "campak", label: "" }] },
  { group: "TT", doses: [{ code: "tt", label: "" }] },
  { group: "PCV", doses: [{ code: "pcv1", label: "1" }, { code: "pcv2", label: "2" }, { code: "pcv3", label: "3" }] },
  { group: "RV", doses: [{ code: "rv1", label: "1" }, { code: "rv2", label: "2" }, { code: "rv3", label: "3" }] },
];

export const IMUNISASI_COLS = [];
for (const g of IMUNISASI_GROUPS) {
  for (const d of g.doses) {
    IMUNISASI_COLS.push({ key: `${d.code}_l`, group: g.group, dose: d.label, sex: "L", label: `${g.group}${d.label ? " " + d.label : ""} (L)` });
    IMUNISASI_COLS.push({ key: `${d.code}_p`, group: g.group, dose: d.label, sex: "P", label: `${g.group}${d.label ? " " + d.label : ""} (P)` });
  }
}

export const KEMANDIRIAN_GROUPS = [
  { title: "Cakupan D/S", sasaranKey: "ds_sasaran", sasaranLabel: "Jumlah Sasaran", capaiKey: "ds_ditimbang", capaiLabel: "Jumlah Ditimbang", hasPct: true },
  { title: "Komulatif KIA", sasaranKey: "kia_sasaran", sasaranLabel: "Jumlah Sasaran", capaiKey: "kia_pelayanan", capaiLabel: "Jumlah Pelayanan", hasPct: true },
  { title: "Komulatif KB", sasaranKey: "kb_sasaran", sasaranLabel: "Jumlah Sasaran", capaiKey: "kb_pelayanan", capaiLabel: "Jumlah Pelayanan KB", hasPct: true },
  { title: "Komulatif Imunisasi", sasaranKey: "imun_sasaran", sasaranLabel: "Jumlah Sasaran", capaiKey: "imun_pelaksanaan", capaiLabel: "Jumlah Pelaksanaan Imunisasi", hasPct: true },
  { title: "Dana Sehat", sasaranKey: "dana_kk", sasaranLabel: "Jumlah KK", capaiKey: "dana_ikut", capaiLabel: "Jumlah KK Ikut Dana Sehat", hasPct: false },
];

export const PENIMBANGAN_PART1 = [
  { code: "s", label: "S (Sasaran)" },
  { code: "k", label: "K (Punya KMS)" },
  { code: "n", label: "N (Naik)" },
  { code: "t", label: "T (Tetap/Turun)" },
  { code: "o", label: "O (Tidak Timbang Bln Lalu)" },
  { code: "b", label: "B (Baru)" },
  { code: "d", label: "D (Ditimbang)" },
];

export const PENIMBANGAN_PART2 = [
  { code: "l", label: "L" },
  { code: "kurung", label: "( )" },
  { code: "r", label: "R" },
  { code: "delta", label: "Δ" },
  { code: "a", label: "A" },
  { code: "asi", label: "ASI Eksklusif" },
  { code: "dua_t", label: "2T" },
];

export const UMUR_GROUPS = [
  { code: "0_5", label: "0-5" },
  { code: "6_11", label: "6-11" },
  { code: "12_23", label: "12-23" },
  { code: "24_59", label: "24-59" },
];

function numVal(obj, key) {
  const n = Number(obj?.[key] ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function pctVal(capai, sasaran) {
  if (!sasaran || sasaran <= 0) return "0";
  const v = (capai / sasaran) * 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

// ============================================================================
// FORM INPUT / EDIT LAPORAN POSYANDU (UNTUK KADER & BIDAN DESA)
// ============================================================================
function buildFormHtml(jenis, dataObj) {
  if (jenis === "imunisasi") {
    return `
      <div class="rekap-form-grid">
        ${IMUNISASI_GROUPS.map((g) => `
          <div class="rekap-group-card">
            <div class="rekap-group-title">${esc(g.group)}</div>
            <div class="rekap-dose-list">
              ${g.doses.map((d) => `
                <div class="rekap-dose-row">
                  <span class="rekap-dose-label">${d.label ? `Dosis ${esc(d.label)}` : "Jumlah"}</span>
                  <div class="rekap-lp-inputs">
                    <label><span>L</span><input type="number" min="0" inputmode="numeric" class="form-control form-control-sm" name="${d.code}_l" value="${numVal(dataObj, d.code + "_l")}" /></label>
                    <label><span>P</span><input type="number" min="0" inputmode="numeric" class="form-control form-control-sm" name="${d.code}_p" value="${numVal(dataObj, d.code + "_p")}" /></label>
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  if (jenis === "kemandirian") {
    return `
      <div class="rekap-form-grid">
        ${KEMANDIRIAN_GROUPS.map((g) => `
          <div class="rekap-group-card">
            <div class="rekap-group-title">${esc(g.title)}</div>
            <div class="form-grid cols-2">
              <div class="form-group">
                <label>${esc(g.sasaranLabel)}</label>
                <input type="number" min="0" inputmode="numeric" class="form-control" name="${g.sasaranKey}" value="${numVal(dataObj, g.sasaranKey)}" />
              </div>
              <div class="form-group">
                <label>${esc(g.capaiLabel)}</label>
                <input type="number" min="0" inputmode="numeric" class="form-control" name="${g.capaiKey}" value="${numVal(dataObj, g.capaiKey)}" />
              </div>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  // Penimbangan (14 kategori x 4 kelompok umur x L/P)
  const renderPart = (title, list) => `
    <h4 style="margin:12px 0 8px; color:var(--navy);">${esc(title)}</h4>
    <div class="rekap-form-grid">
      ${list.map((cat) => `
        <div class="rekap-group-card">
          <div class="rekap-group-title">${esc(cat.label)}</div>
          <div class="rekap-dose-list">
            ${UMUR_GROUPS.map((u) => `
              <div class="rekap-dose-row">
                <span class="rekap-dose-label">${esc(u.label)} bln</span>
                <div class="rekap-lp-inputs">
                  <label><span>L</span><input type="number" min="0" inputmode="numeric" class="form-control form-control-sm" name="${cat.code}_${u.code}_l" value="${numVal(dataObj, `${cat.code}_${u.code}_l`)}" /></label>
                  <label><span>P</span><input type="number" min="0" inputmode="numeric" class="form-control form-control-sm" name="${cat.code}_${u.code}_p" value="${numVal(dataObj, `${cat.code}_${u.code}_p`)}" /></label>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      `).join("")}
    </div>
  `;

  return (
    renderPart("Bagian 1 — SKDN (S, K, N, T, O, B, D)", PENIMBANGAN_PART1) +
    renderPart("Bagian 2 — Status Gizi, ASI Eksklusif & 2T", PENIMBANGAN_PART2)
  );
}

// ============================================================================
// TABEL HTML REKAP (UNTUK LAYAR & PRINT PDF LANDSCAPE F4)
// ============================================================================
function buildImunisasiTableHtml(items, desa, bulan, tahun, forPrint = false, canEdit = false) {
  const totals = {};
  for (const col of IMUNISASI_COLS) {
    totals[col.key] = items.reduce((s, it) => s + numVal(it.data, col.key), 0);
  }

  return `
    ${forPrint ? `
      <div class="f4-kop">
        <div class="f4-title">LAPORAN IMUNISASI</div>
        <div class="f4-sub">DESA ${esc((desa?.nama_desa || "").toUpperCase())}</div>
        <div class="f4-sub">BULAN ${esc((NAMA_BULAN[bulan - 1] || "").toUpperCase())} ${tahun}</div>
      </div>
    ` : ""}
    <div class="${forPrint ? "" : "table-wrap"}">
      <table class="${forPrint ? "f4-table" : "data-table compact-table"}">
        <thead>
          <tr>
            <th rowspan="3">No</th>
            <th rowspan="3">Nama Posyandu</th>
            ${IMUNISASI_GROUPS.map((g) => `<th colspan="${g.doses.length * 2}" style="text-align:center;">${esc(g.group)}</th>`).join("")}
            ${(!forPrint && canEdit) ? `<th rowspan="3">Aksi</th>` : ""}
          </tr>
          <tr>
            ${IMUNISASI_GROUPS.map((g) => g.doses.map((d) => `<th colspan="2" style="text-align:center;">${esc(d.label || "-")}</th>`).join("")).join("")}
          </tr>
          <tr>
            ${IMUNISASI_COLS.map((c) => `<th style="text-align:center;">${c.sex}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${items.map((it, idx) => `
            <tr>
              <td style="text-align:center;">${idx + 1}</td>
              <td><strong>${esc(it.nama_posyandu)}</strong> ${!forPrint && !it.sudah_isi ? `<span class="badge badge-gold">Belum Isi</span>` : ""}</td>
              ${IMUNISASI_COLS.map((c) => `<td style="text-align:center;">${numVal(it.data, c.key)}</td>`).join("")}
              ${(!forPrint && canEdit) ? `<td><button class="btn btn-primary btn-sm btn-edit-lap" data-pos="${it.posyandu_id}">Edit</button></td>` : ""}
            </tr>
          `).join("")}
          <tr class="total-row">
            <td colspan="2" style="text-align:center;"><strong>DESA</strong></td>
            ${IMUNISASI_COLS.map((c) => `<td style="text-align:center;"><strong>${totals[c.key]}</strong></td>`).join("")}
            ${(!forPrint && canEdit) ? `<td></td>` : ""}
          </tr>
        </tbody>
      </table>
    </div>
    ${forPrint ? `
      <div class="f4-sign">
        <div>Bidan Desa ${esc(desa?.nama_desa || "")}</div>
        <div class="f4-sign-space"></div>
        <div><strong>${esc(desa?.nama_bidan_pj || "..............................")}</strong></div>
      </div>
    ` : ""}
  `;
}

function buildKemandirianTableHtml(items, desa, bulan, tahun, forPrint = false, canEdit = false) {
  const totals = {};
  for (const g of KEMANDIRIAN_GROUPS) {
    totals[g.sasaranKey] = items.reduce((s, it) => s + numVal(it.data, g.sasaranKey), 0);
    totals[g.capaiKey] = items.reduce((s, it) => s + numVal(it.data, g.capaiKey), 0);
  }

  return `
    ${forPrint ? `
      <div class="f4-kop">
        <div class="f4-title">INDIKATOR KEMANDIRIAN POSYANDU</div>
        <div class="f4-sub">DESA ${esc((desa?.nama_desa || "").toUpperCase())} — BULAN ${esc((NAMA_BULAN[bulan - 1] || "").toUpperCase())} ${tahun}</div>
      </div>
    ` : ""}
    <div class="${forPrint ? "" : "table-wrap"}">
      <table class="${forPrint ? "f4-table" : "data-table compact-table"}">
        <thead>
          <tr>
            <th rowspan="2">No</th>
            <th rowspan="2">Nama Posyandu</th>
            ${KEMANDIRIAN_GROUPS.map((g) => `<th colspan="${g.hasPct ? 3 : 2}" style="text-align:center;">${esc(g.title)}</th>`).join("")}
            ${(!forPrint && canEdit) ? `<th rowspan="2">Aksi</th>` : ""}
          </tr>
          <tr>
            ${KEMANDIRIAN_GROUPS.map((g) => `
              <th style="text-align:center;">${esc(g.sasaranLabel)}</th>
              <th style="text-align:center;">${esc(g.capaiLabel)}</th>
              ${g.hasPct ? `<th style="text-align:center;">%</th>` : ""}
            `).join("")}
          </tr>
        </thead>
        <tbody>
          ${items.map((it, idx) => `
            <tr>
              <td style="text-align:center;">${idx + 1}</td>
              <td><strong>${esc(it.nama_posyandu)}</strong> ${!forPrint && !it.sudah_isi ? `<span class="badge badge-gold">Belum Isi</span>` : ""}</td>
              ${KEMANDIRIAN_GROUPS.map((g) => {
                const s = numVal(it.data, g.sasaranKey);
                const c = numVal(it.data, g.capaiKey);
                return `<td style="text-align:center;">${s}</td><td style="text-align:center;">${c}</td>${g.hasPct ? `<td style="text-align:center;">${pctVal(c, s)}%</td>` : ""}`;
              }).join("")}
              ${(!forPrint && canEdit) ? `<td><button class="btn btn-primary btn-sm btn-edit-lap" data-pos="${it.posyandu_id}">Edit</button></td>` : ""}
            </tr>
          `).join("")}
          <tr class="total-row">
            <td colspan="2" style="text-align:center;"><strong>DESA</strong></td>
            ${KEMANDIRIAN_GROUPS.map((g) => {
              const s = totals[g.sasaranKey];
              const c = totals[g.capaiKey];
              return `<td style="text-align:center;"><strong>${s}</strong></td><td style="text-align:center;"><strong>${c}</strong></td>${g.hasPct ? `<td style="text-align:center;"><strong>${pctVal(c, s)}%</strong></td>` : ""}`;
            }).join("")}
            ${(!forPrint && canEdit) ? `<td></td>` : ""}
          </tr>
        </tbody>
      </table>
    </div>
    ${forPrint ? `
      <div class="f4-sign">
        <div>Bidan Desa ${esc(desa?.nama_desa || "")}</div>
        <div class="f4-sign-space"></div>
        <div><strong>${esc(desa?.nama_bidan_pj || "..............................")}</strong></div>
      </div>
    ` : ""}
  `;
}

function buildPenimbanganPartTable(items, partList, forPrint, canEdit) {
  const cols = [];
  for (const cat of partList) {
    for (const u of UMUR_GROUPS) {
      cols.push({ key: `${cat.code}_${u.code}_l`, sex: "L" });
      cols.push({ key: `${cat.code}_${u.code}_p`, sex: "P" });
    }
  }
  const totals = {};
  for (const c of cols) totals[c.key] = items.reduce((s, it) => s + numVal(it.data, c.key), 0);

  return `
    <div class="${forPrint ? "" : "table-wrap"}" style="margin-bottom:12px;">
      <table class="${forPrint ? "f4-table f4-table-xs" : "data-table compact-table"}">
        <thead>
          <tr>
            <th rowspan="3">Posyandu</th>
            ${partList.map((cat) => `<th colspan="8" style="text-align:center;">${esc(cat.label.split(" ")[0])}</th>`).join("")}
            ${(!forPrint && canEdit) ? `<th rowspan="3">Aksi</th>` : ""}
          </tr>
          <tr>
            ${partList.map(() => UMUR_GROUPS.map((u) => `<th colspan="2" style="text-align:center;">${esc(u.label)}</th>`).join("")).join("")}
          </tr>
          <tr>
            ${cols.map((c) => `<th style="text-align:center;">${c.sex}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${items.map((it) => `
            <tr>
              <td><strong>${esc(it.nama_posyandu)}</strong></td>
              ${cols.map((c) => `<td style="text-align:center;">${numVal(it.data, c.key)}</td>`).join("")}
              ${(!forPrint && canEdit) ? `<td><button class="btn btn-primary btn-sm btn-edit-lap" data-pos="${it.posyandu_id}">Edit</button></td>` : ""}
            </tr>
          `).join("")}
          <tr class="total-row">
            <td><strong>Desa</strong></td>
            ${cols.map((c) => `<td style="text-align:center;"><strong>${totals[c.key]}</strong></td>`).join("")}
            ${(!forPrint && canEdit) ? `<td></td>` : ""}
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

function buildPenimbanganTableHtml(items, desa, bulan, tahun, forPrint = false, canEdit = false) {
  return `
    ${forPrint ? `
      <div class="f4-kop">
        <div class="f4-title">DATA PENIMBANGAN POSYANDU DESA ${esc((desa?.nama_desa || "").toUpperCase())}</div>
        <div class="f4-sub">BULAN ${esc((NAMA_BULAN[bulan - 1] || "").toUpperCase())} ${tahun}</div>
      </div>
    ` : ""}
    <div style="font-weight:700; color:var(--navy); margin:4px 0 6px; font-size:0.86rem;">Tabel 1: S, K, N, T, O, B, D</div>
    ${buildPenimbanganPartTable(items, PENIMBANGAN_PART1, forPrint, canEdit)}
    <div style="font-weight:700; color:var(--navy); margin:10px 0 6px; font-size:0.86rem;">Tabel 2: L, ( ), R, Δ, A, ASI Eksklusif, 2T</div>
    ${buildPenimbanganPartTable(items, PENIMBANGAN_PART2, forPrint, false)}
    ${forPrint ? `
      <div class="f4-sign">
        <div>Bidan Desa ${esc(desa?.nama_desa || "")}</div>
        <div class="f4-sign-space"></div>
        <div><strong>${esc(desa?.nama_bidan_pj || "..............................")}</strong></div>
      </div>
    ` : ""}
  `;
}

// ============================================================================
// EKSPOR EXCEL LANDSCAPE F4 & PDF LANDSCAPE F4
// ============================================================================
function exportRekapF4Excel(jenis, payload) {
  if (!window.XLSX) {
    showToast("Library Excel (SheetJS) belum siap.", "error");
    return;
  }
  const { desa, bulan, tahun, items } = payload;
  const namaBulan = NAMA_BULAN[bulan - 1] || String(bulan);
  const desaName = (desa?.nama_desa || "Desa").toUpperCase();
  const wb = window.XLSX.utils.book_new();
  const aoa = [];
  const merges = [];

  if (jenis === "imunisasi") {
    aoa.push([`LAPORAN IMUNISASI`]);
    aoa.push([`DESA ${desaName}`]);
    aoa.push([`BULAN ${namaBulan.toUpperCase()} ${tahun}`]);
    aoa.push([]);

    const r1 = ["No", "NAMA POSYANDU"];
    const r2 = ["", ""];
    const r3 = ["", ""];
    let colIdx = 2;
    for (const g of IMUNISASI_GROUPS) {
      const span = g.doses.length * 2;
      merges.push({ s: { r: 4, c: colIdx }, e: { r: 4, c: colIdx + span - 1 } });
      r1.push(g.group);
      for (let k = 1; k < span; k++) r1.push("");
      for (const d of g.doses) {
        merges.push({ s: { r: 5, c: colIdx }, e: { r: 5, c: colIdx + 1 } });
        r2.push(d.label || "");
        r2.push("");
        r3.push("L", "P");
        colIdx += 2;
      }
    }
    merges.push({ s: { r: 4, c: 0 }, e: { r: 6, c: 0 } });
    merges.push({ s: { r: 4, c: 1 }, e: { r: 6, c: 1 } });
    aoa.push(r1, r2, r3);

    items.forEach((it, idx) => {
      aoa.push([idx + 1, it.nama_posyandu, ...IMUNISASI_COLS.map((c) => numVal(it.data, c.key))]);
    });
    aoa.push(["", "DESA", ...IMUNISASI_COLS.map((c) => items.reduce((s, it) => s + numVal(it.data, c.key), 0))]);
    aoa.push([]);
    aoa.push(["", "", `Bidan Desa ${desa?.nama_desa || ""}: ${desa?.nama_bidan_pj || ""}`]);
  } else if (jenis === "kemandirian") {
    aoa.push([`INDIKATOR KEMANDIRIAN POSYANDU`]);
    aoa.push([`DESA ${desaName} — BULAN ${namaBulan.toUpperCase()} ${tahun}`]);
    aoa.push([]);
    const r1 = ["No", "Nama Posyandu"];
    const r2 = ["", ""];
    let colIdx = 2;
    for (const g of KEMANDIRIAN_GROUPS) {
      const span = g.hasPct ? 3 : 2;
      merges.push({ s: { r: 3, c: colIdx }, e: { r: 3, c: colIdx + span - 1 } });
      r1.push(g.title);
      for (let k = 1; k < span; k++) r1.push("");
      r2.push(g.sasaranLabel, g.capaiLabel);
      if (g.hasPct) r2.push("%");
      colIdx += span;
    }
    merges.push({ s: { r: 3, c: 0 }, e: { r: 4, c: 0 } });
    merges.push({ s: { r: 3, c: 1 }, e: { r: 4, c: 1 } });
    aoa.push(r1, r2);

    items.forEach((it, idx) => {
      const row = [idx + 1, it.nama_posyandu];
      for (const g of KEMANDIRIAN_GROUPS) {
        const s = numVal(it.data, g.sasaranKey);
        const c = numVal(it.data, g.capaiKey);
        row.push(s, c);
        if (g.hasPct) row.push(Number(pctVal(c, s)));
      }
      aoa.push(row);
    });
    const totRow = ["", "DESA"];
    for (const g of KEMANDIRIAN_GROUPS) {
      const s = items.reduce((sum, it) => sum + numVal(it.data, g.sasaranKey), 0);
      const c = items.reduce((sum, it) => sum + numVal(it.data, g.capaiKey), 0);
      totRow.push(s, c);
      if (g.hasPct) totRow.push(Number(pctVal(c, s)));
    }
    aoa.push(totRow);
    aoa.push([]);
    aoa.push(["", `Bidan Desa ${desa?.nama_desa || ""}: ${desa?.nama_bidan_pj || ""}`]);
  } else {
    // Penimbangan
    aoa.push([`DATA POSYANDU DESA ${desaName}`]);
    aoa.push([`BULAN ${namaBulan.toUpperCase()} ${tahun}`]);
    aoa.push([]);

    const appendPart = (partList) => {
      const startR = aoa.length;
      const r1 = ["Posyandu"];
      const r2 = [""];
      const r3 = [""];
      let cIdx = 1;
      const keys = [];
      for (const cat of partList) {
        merges.push({ s: { r: startR, c: cIdx }, e: { r: startR, c: cIdx + 7 } });
        r1.push(cat.label.split(" ")[0], "", "", "", "", "", "", "");
        for (const u of UMUR_GROUPS) {
          merges.push({ s: { r: startR + 1, c: cIdx }, e: { r: startR + 1, c: cIdx + 1 } });
          r2.push(u.label, "");
          r3.push("L", "P");
          keys.push(`${cat.code}_${u.code}_l`, `${cat.code}_${u.code}_p`);
          cIdx += 2;
        }
      }
      merges.push({ s: { r: startR, c: 0 }, e: { r: startR + 2, c: 0 } });
      aoa.push(r1, r2, r3);
      for (const it of items) {
        aoa.push([it.nama_posyandu, ...keys.map((k) => numVal(it.data, k))]);
      }
      aoa.push(["Desa", ...keys.map((k) => items.reduce((s, it) => s + numVal(it.data, k), 0))]);
      aoa.push([]);
    };

    appendPart(PENIMBANGAN_PART1);
    appendPart(PENIMBANGAN_PART2);
    aoa.push([`Bidan Desa ${desa?.nama_desa || ""}: ${desa?.nama_bidan_pj || ""}`]);
  }

  const ws = window.XLSX.utils.aoa_to_sheet(aoa);
  ws["!merges"] = merges;
  // Set page setup Rekap Bulanan / Folio (paperSize 14 = Folio 8.5 x 13 in / F4)
  ws["!pageSetup"] = { orientation: "landscape", paperSize: 14, fitToWidth: 1, fitToHeight: 1 };
  ws["!cols"] = [{ wch: 6 }, { wch: 16 }];
  window.XLSX.utils.book_append_sheet(wb, ws, `${namaBulan}_${tahun}`.slice(0, 31));
  const safeDesa = String(desa?.nama_desa || "Desa").replace(/\s+/g, "_");
  const filename = `Rekap_${jenis}_${safeDesa}_${namaBulan}${tahun}_RekapBulanan.xlsx`;
  window.XLSX.writeFile(wb, filename);
  showToast(`Excel Rekap Bulanan (${filename}) berhasil diunduh.`, "success");
}

function exportRekapF4Pdf(jenis, payload) {
  const { desa, bulan, tahun, items } = payload;
  const htmlTable = jenis === "imunisasi"
    ? buildImunisasiTableHtml(items, desa, bulan, tahun, true, false)
    : (jenis === "kemandirian"
      ? buildKemandirianTableHtml(items, desa, bulan, tahun, true, false)
      : buildPenimbanganTableHtml(items, desa, bulan, tahun, true, false));

  const win = window.open("", "_blank");
  if (!win) {
    showToast("Pop-up diblokir browser. Izinkan pop-up untuk mencetak PDF Rekap Bulanan.", "error");
    return;
  }
  win.document.write(`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<title>Rekap ${esc(jenis)} — ${esc(desa?.nama_desa || "")} (${esc(NAMA_BULAN[bulan - 1])} ${tahun})</title>
<style>
  @page { size: 330mm 215mm landscape; margin: 8mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; font-size: 9pt; }
  .f4-kop { text-align: center; margin-bottom: 10px; }
  .f4-title { font-size: 13pt; font-weight: 800; letter-spacing: 0.4px; }
  .f4-sub { font-size: 10pt; font-weight: 700; margin-top: 2px; }
  .f4-table { width: 100%; border-collapse: collapse; font-size: 8pt; margin-bottom: 8px; }
  .f4-table-xs { font-size: 6.5pt; }
  .f4-table th, .f4-table td { border: 1px solid #1E293B; padding: 3px 2px; }
  .f4-table th { background: #E2E8F0; font-weight: 700; }
  .total-row td { background: #F1F5F9; font-weight: 700; }
  .f4-sign { margin-top: 18px; width: 240px; margin-left: auto; text-align: center; font-size: 9pt; }
  .f4-sign-space { height: 52px; }
  .no-print { margin: 10px 0; text-align: right; }
  @media print { .no-print { display: none; } }
</style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()" style="padding:8px 16px; background:#0F2540; color:#fff; border:none; border-radius:6px; font-weight:700; cursor:pointer;">Cetak / Simpan PDF (Rekap Bulanan)</button>
  </div>
  ${htmlTable}
  <script>setTimeout(() => window.print(), 350);</script>
</body>
</html>`);
  win.document.close();
}

// ============================================================================
// VIEW UTAMA: INPUT POSYANDU (KADER) & REKAP + EDIT + DOWNLOAD F4 (BIDAN DESA)
// ============================================================================
export async function renderRekapPosyanduView(container, user) {
  const now = todayISO();
  let state = {
    tahun: Number(now.slice(0, 4)),
    bulan: Number(now.slice(5, 7)),
    jenis: "imunisasi",
    desa_id: user.desa_id || "",
  };
  let desaList = [];
  let currentPayload = null;

  if (["super_admin", "bidan_koordinator"].includes(user.role)) {
    try {
      const dRes = await apiFetch("/api/master/desa");
      desaList = dRes.data || [];
      if (!state.desa_id && desaList.length > 0) {
        const active = desaList.find((d) => d.aktif) || desaList[0];
        state.desa_id = active.id;
      }
    } catch {}
  }

  const isKader = user.role === "kader_posyandu";
  const canEdit = ["super_admin", "bidan_desa", "kader_posyandu"].includes(user.role);

  container.innerHTML = `
    <div class="toolbar">
      <div>
        <h2 style="margin:0; color:var(--navy);">${isKader ? `Input Laporan Bulanan — ${esc(user.nama_posyandu || "Posyandu")}` : "Rekap Bulanan Posyandu (Imunisasi, Kemandirian &amp; Penimbangan)"}</h2>
        <small style="color:var(--text-muted);">${isKader ? "Isi data bulanan Posyandu Anda lalu simpan. Data dapat diedit kapan saja jika ada perubahan." : "Lihat hasil rekap Posyandu, edit jika perlu koreksi, lalu unduh PDF atau Excel Rekap Bulanan."}</small>
      </div>
    </div>

    <div class="card">
      <div class="form-grid cols-2" style="margin-bottom:12px;">
        <div class="form-group">
          <label>Jenis Laporan</label>
          <select id="rp-jenis" class="form-control">
            <option value="imunisasi">1. Laporan Imunisasi (BCG, Polio, DPT+HB, PCV, RV, dll)</option>
            <option value="kemandirian">2. Indikator Kemandirian Posyandu (D/S, KIA, KB, Imunisasi, Dana Sehat)</option>
            <option value="penimbangan">3. Laporan Penimbangan (S, K, N, T, O, B, D, ASI Eksklusif, 2T)</option>
          </select>
        </div>
        <div class="form-group" style="display:grid; grid-template-columns:1fr 110px; gap:8px;">
          <div>
            <label>Bulan</label>
            <select id="rp-bulan" class="form-control">
              ${NAMA_BULAN.map((nb, i) => `<option value="${i + 1}" ${i + 1 === state.bulan ? "selected" : ""}>${nb}</option>`).join("")}
            </select>
          </div>
          <div>
            <label>Tahun</label>
            <input id="rp-tahun" type="number" class="form-control" value="${state.tahun}" />
          </div>
        </div>
        ${desaList.length > 0 ? `
          <div class="form-group" style="grid-column:1 / -1;">
            <label>Pilih Desa</label>
            <select id="rp-desa" class="form-control">
              ${desaList.map((d) => `<option value="${d.id}" ${Number(d.id) === Number(state.desa_id) ? "selected" : ""}>${esc(d.nama_desa)}</option>`).join("")}
            </select>
          </div>
        ` : ""}
      </div>

      ${!isKader ? `
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
          <button id="btn-rp-excel-f4" class="btn btn-excel btn-sm"><i data-lucide="file-spreadsheet"></i> Download Excel (Rekap Bulanan)</button>
          <button id="btn-rp-pdf-f4" class="btn btn-primary btn-sm"><i data-lucide="printer"></i> Download / Cetak PDF (Rekap Bulanan)</button>
        </div>
      ` : ""}

      <div id="rp-body">Memuat data laporan...</div>
    </div>
  `;
  refreshIcons();

  const loadData = async () => {
    const bodyEl = document.getElementById("rp-body");
    bodyEl.innerHTML = `<p style="color:var(--text-muted);">Memuat data...</p>`;
    try {
      const qs = new URLSearchParams({
        tahun: String(state.tahun),
        bulan: String(state.bulan),
        jenis: state.jenis,
        ...(state.desa_id ? { desa_id: String(state.desa_id) } : {}),
      });
      const res = await apiFetch(`/api/laporan/posyandu?${qs}`);
      currentPayload = res;

      if (isKader) {
        const myItem = res.items?.[0];
        if (!myItem) {
          bodyEl.innerHTML = `<div class="alert alert-red">Akun Kader belum terhubung ke Posyandu. Hubungi Bidan Desa.</div>`;
          return;
        }
        bodyEl.innerHTML = `
          <div class="alert ${myItem.sudah_isi ? "alert-green" : "alert-gold"}">
            <i data-lucide="${myItem.sudah_isi ? "check-circle-2" : "edit-3"}"></i>
            <div>
              <strong>${esc(myItem.nama_posyandu)} — ${NAMA_BULAN[state.bulan - 1]} ${state.tahun}</strong><br>
              ${myItem.sudah_isi ? `Data sudah tersimpan (terakhir diperbarui: ${esc(myItem.updated_at || "-")}). Anda tetap bisa mengubah &amp; menyimpan perubahan.` : "Belum ada data untuk bulan ini. Silakan isi lalu klik Simpan."}
            </div>
          </div>
          <form id="form-kader-rekap">
            ${buildFormHtml(state.jenis, myItem.data)}
            <div style="margin-top:16px;">
              <button type="submit" class="btn btn-primary btn-block"><i data-lucide="save"></i> Simpan Data ${esc(state.jenis.toUpperCase())}</button>
            </div>
          </form>
        `;
        refreshIcons();

        document.getElementById("form-kader-rekap").onsubmit = async (e) => {
          e.preventDefault();
          const dataObj = Object.fromEntries(new FormData(e.target).entries());
          try {
            const saveRes = await apiFetch("/api/laporan/posyandu", {
              method: "POST",
              body: {
                posyandu_id: myItem.posyandu_id,
                tahun: state.tahun,
                bulan: state.bulan,
                jenis: state.jenis,
                data: dataObj,
              },
            });
            showToast(saveRes.message, "success");
            loadData();
          } catch (err) { showToast(err.message, "error"); }
        };
      } else {
        if (!res.items || res.items.length === 0) {
          bodyEl.innerHTML = `<div class="alert alert-gold">Belum ada Posyandu aktif di desa ini. Tambahkan Posyandu terlebih dahulu.</div>`;
          return;
        }
        bodyEl.innerHTML = state.jenis === "imunisasi"
          ? buildImunisasiTableHtml(res.items, res.desa, state.bulan, state.tahun, false, canEdit)
          : (state.jenis === "kemandirian"
            ? buildKemandirianTableHtml(res.items, res.desa, state.bulan, state.tahun, false, canEdit)
            : buildPenimbanganTableHtml(res.items, res.desa, state.bulan, state.tahun, false, canEdit));
        refreshIcons();

        bodyEl.querySelectorAll(".btn-edit-lap").forEach((btn) => {
          btn.onclick = () => {
            const item = res.items.find((x) => Number(x.posyandu_id) === Number(btn.dataset.pos));
            if (!item) return;
            openModal(`Edit ${state.jenis.toUpperCase()} — ${item.nama_posyandu} (${NAMA_BULAN[state.bulan - 1]} ${state.tahun})`, `
              <form id="form-bidan-edit-lap">
                ${buildFormHtml(state.jenis, item.data)}
                <div style="margin-top:14px;">
                  <button type="submit" class="btn btn-primary btn-block">Simpan Perubahan</button>
                </div>
              </form>
            `);
            document.getElementById("form-bidan-edit-lap").onsubmit = async (e) => {
              e.preventDefault();
              const dataObj = Object.fromEntries(new FormData(e.target).entries());
              try {
                const saveRes = await apiFetch("/api/laporan/posyandu", {
                  method: "POST",
                  body: {
                    posyandu_id: item.posyandu_id,
                    tahun: state.tahun,
                    bulan: state.bulan,
                    jenis: state.jenis,
                    data: dataObj,
                  },
                });
                showToast(saveRes.message, "success");
                closeModal();
                loadData();
              } catch (err) { showToast(err.message, "error"); }
            };
          };
        });
      }
    } catch (err) {
      bodyEl.innerHTML = `<div class="alert alert-red">${esc(err.message)}</div>`;
    }
  };

  document.getElementById("rp-jenis").onchange = (e) => { state.jenis = e.target.value; loadData(); };
  document.getElementById("rp-bulan").onchange = (e) => { state.bulan = Number(e.target.value); loadData(); };
  document.getElementById("rp-tahun").onchange = (e) => { state.tahun = Number(e.target.value); loadData(); };
  const desaSel = document.getElementById("rp-desa");
  if (desaSel) desaSel.onchange = (e) => { state.desa_id = Number(e.target.value); loadData(); };

  const btnXls = document.getElementById("btn-rp-excel-f4");
  if (btnXls) btnXls.onclick = () => { if (currentPayload) exportRekapF4Excel(state.jenis, currentPayload); };
  const btnPdf = document.getElementById("btn-rp-pdf-f4");
  if (btnPdf) btnPdf.onclick = () => { if (currentPayload) exportRekapF4Pdf(state.jenis, currentPayload); };

  loadData();
}
