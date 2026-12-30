import { showToast } from "./utils.js";

const TEXT_COLUMNS = new Set([
  "nik", "nik_ibu", "nik_anak", "no_nik", "no_kk", "no_wa", "no_wa_bidan", "no_wa_kader", "no_hp", "kode_desa", "kode_qr", "rt", "rw"
]);

function bulanTahunLabel(ym) {
  const raw = String(ym || new Date().toISOString().slice(0, 7));
  if (/^TW[1-4][_\-]\d{4}$/i.test(raw)) return raw.replace("-", "_");
  const [y, m] = raw.split("-");
  const namaBulan = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  return `${namaBulan[Number(m) - 1] || m}${y}`;
}

function buildSheetWithTextFormat(rows) {
  const safeRows = rows && rows.length > 0 ? rows : [{ Keterangan: "Belum ada data pada periode ini" }];
  const keys = Object.keys(safeRows[0]);
  const aoa = [keys];

  for (const r of safeRows) {
    aoa.push(keys.map((k) => (r[k] === null || r[k] === undefined ? "" : r[k])));
  }

  const ws = window.XLSX.utils.aoa_to_sheet(aoa);
  const range = window.XLSX.utils.decode_range(ws["!ref"]);

  // Aturan Mutlak: Paksa kolom NIK, No. WA, Kode Desa, RT/RW menjadi tipe String ('s') dan format '@'
  for (let C = range.s.c; C <= range.e.c; C++) {
    const headerKey = String(keys[C] || "").toLowerCase();
    const isTextCol = TEXT_COLUMNS.has(headerKey) || headerKey.includes("nik") || headerKey.includes("wa") || headerKey.includes("hp") || headerKey.includes("kk");
    if (isTextCol) {
      for (let R = range.s.r + 1; R <= range.e.r; R++) {
        const cellAddr = window.XLSX.utils.encode_cell({ r: R, c: C });
        const cell = ws[cellAddr];
        if (cell && cell.v !== "") {
          cell.v = String(cell.v);
          cell.t = "s";
          cell.z = "@";
        }
      }
    }
  }

  ws["!cols"] = keys.map((k) => ({ wch: Math.max(14, Math.min(34, k.length + 6)) }));
  return ws;
}

export function exportSingleSheetExcel(jenisData, wilayah, rows, periodeYM) {
  if (!window.XLSX) {
    showToast("Library Excel (SheetJS) belum siap. Pastikan koneksi internet aktif saat pertama membuka aplikasi.", "error");
    return;
  }
  const wb = window.XLSX.utils.book_new();
  const ws = buildSheetWithTextFormat(rows);
  window.XLSX.utils.book_append_sheet(wb, ws, jenisData.slice(0, 31));
  const safeWilayah = String(wilayah || "Ciawigajah").replace(/\s+/g, "_");
  const filename = `${jenisData}_${safeWilayah}_${bulanTahunLabel(periodeYM)}.xlsx`;
  window.XLSX.writeFile(wb, filename);
  showToast(`File ${filename} berhasil diunduh.`, "success");
}

export function exportMultiSheetExcel(jenisData, wilayah, sheetsMap, periodeYM) {
  if (!window.XLSX) {
    showToast("Library Excel (SheetJS) belum siap.", "error");
    return;
  }
  const wb = window.XLSX.utils.book_new();
  for (const [sheetName, rows] of Object.entries(sheetsMap)) {
    const ws = buildSheetWithTextFormat(rows);
    window.XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  }
  const safeWilayah = String(wilayah || "Ciawigajah").replace(/\s+/g, "_");
  const filename = `${jenisData}_${safeWilayah}_${bulanTahunLabel(periodeYM)}.xlsx`;
  window.XLSX.writeFile(wb, filename);
  showToast(`File ${filename} berhasil diunduh.`, "success");
}

export function downloadTemplateImporExcel() {
  const sampleRows = [
    {
      nik: "3209124505960099",
      nama_lengkap: "Contoh Ibu Ratna",
      tgl_lahir: "1996-05-05",
      nama_suami: "Budi Santoso",
      dusun: "Dusun Manis",
      rt: "001",
      rw: "002",
      gol_darah: "O",
      tipe_kontak: "pribadi",
      no_wa: "081234567890",
      nama_pemilik_wa: "",
      hpht: "2026-06-15",
      kehamilan_ke: 1,
    },
  ];
  exportSingleSheetExcel("Template_Impor_Ibu", "SahabatBunda", sampleRows, new Date().toISOString().slice(0, 7));
}

export function parseImportExcelFile(file) {
  return new Promise((resolve, reject) => {
    if (!window.XLSX) return reject(new Error("Library SheetJS belum siap."));
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const wb = window.XLSX.read(data, { type: "array", raw: false });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        const rows = window.XLSX.utils.sheet_to_json(firstSheet, { defval: "", raw: false });
        resolve(rows);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca file Excel."));
    reader.readAsArrayBuffer(file);
  });
}
