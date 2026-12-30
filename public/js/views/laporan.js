import { apiFetch } from "../api.js";
import {
  downloadTemplateImporExcel,
  exportMultiSheetExcel,
  parseImportExcelFile,
} from "../excel.js";
import { esc, refreshIcons, showToast, todayISO } from "../utils.js";

export async function renderLaporanView(container, user) {
  const nowYM = todayISO().slice(0, 7);
  const [nowY, nowM] = nowYM.split("-");
  const isKoordOrAdmin = ["super_admin", "bidan_koordinator"].includes(user.role);

  let desaList = [];
  if (isKoordOrAdmin) {
    try {
      const dRes = await apiFetch("/api/master/desa");
      desaList = dRes.data || [];
    } catch {}
  }

  container.innerHTML = `
    <div class="toolbar">
      <div>
        <h2 style="margin:0; color:var(--navy);">Pusat Laporan &amp; Excel (.xlsx)</h2>
        <small style="color:var(--text-muted);">100% diproses instan di browser • Kolom NIK &amp; No. WA otomatis diformat Teks (String)</small>
      </div>
    </div>

    
    <div class="card" style="border-top:4px solid var(--navy);">
      <h3 class="card-title" style="margin-bottom:10px;">
        <span class="icon-badge navy"><i data-lucide="archive"></i></span>
        Arsip Tahunan (1 Januari – 31 Desember) — Multi-Tab Excel
      </h3>
      <p style="margin:0 0 12px; font-size:0.86rem; color:var(--text-muted);">
        Unduh seluruh arsip data 1 tahun penuh dalam 1 file Excel berisi 8 tab: Ringkasan, Ibu Hamil, ANC, Persalinan &amp; Nifas, Bayi/Balita, serta Rekap Imunisasi, Indikator Kemandirian, dan Penimbangan 12 bulan.
      </p>
      <div class="form-grid cols-2" style="margin-bottom:12px;">
        <div class="form-group">
          <label>Tahun Arsip (mulai 1 Januari)</label>
          <input id="arsip-tahun" type="number" class="form-control" value="${nowY}" />
        </div>
        ${isKoordOrAdmin ? `
          <div class="form-group">
            <label>Wilayah Desa</label>
            <select id="arsip-desa" class="form-control">
              <option value="all">Semua Desa</option>
              ${desaList.map((d) => `<option value="${d.id}">${esc(d.nama_desa)}</option>`).join("")}
            </select>
          </div>
        ` : ""}
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;"><button id="btn-dl-arsip-tahun" class="btn btn-excel"><i data-lucide="file-spreadsheet"></i> Download Arsip 1 Tahun (.xlsx)</button></div>
    </div>

    <div class="card">
      <h3 class="card-title" style="margin-bottom:12px;">
        <span class="icon-badge green"><i data-lucide="file-spreadsheet"></i></span>
        Unduh Laporan PWS KIA Multi-Sheet
      </h3>
      <div class="form-grid cols-2" style="margin-bottom:14px;">
        <div class="form-group">
          <label>Bulan</label>
          <select id="lap-bulan" class="form-control">
            ${["01","02","03","04","05","06","07","08","09","10","11","12"].map((m, i) =>
              `<option value="${m}" ${m === nowM ? "selected" : ""}>${["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"][i]}</option>`
            ).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Tahun</label>
          <input id="lap-tahun" type="number" class="form-control" value="${nowY}" />
        </div>
        ${isKoordOrAdmin ? `
          <div class="form-group" style="grid-column:1 / -1;">
            <label>Filter Desa (khusus Laporan Per Desa)</label>
            <select id="lap-desa" class="form-control">
              <option value="all">Semua Desa</option>
              ${desaList.map((d) => `<option value="${d.id}">${esc(d.nama_desa)} ${d.aktif ? "(Aktif)" : "(Non-Aktif)"}</option>`).join("")}
            </select>
          </div>
        ` : ""}
      </div>

      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <button id="btn-dl-pws-desa" class="btn btn-excel">
          <i data-lucide="download"></i> Unduh PWS KIA Multi-Sheet (4 Sheet)
        </button>
        ${isKoordOrAdmin ? `
          <button id="btn-dl-pws-koord" class="btn btn-primary">
            <i data-lucide="layers"></i> Unduh Rekap Semua Desa &amp; Daftar Resti
          </button>
        ` : ""}
      </div>
    </div>

    ${["super_admin", "bidan_desa"].includes(user.role) ? `
      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">
          <span class="icon-badge gold"><i data-lucide="database-backup"></i></span>
          Pengaturan — Cadangan (Full Backup) &amp; Migrasi Data Lama
        </h3>
        <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:16px;">
          <button id="btn-full-backup" class="btn btn-excel">
            <i data-lucide="hard-drive-download"></i> Full Backup 1 Desa (.xlsx)
          </button>
          <button id="btn-dl-template" class="btn btn-outline">
            <i data-lucide="file-down"></i> Unduh Template Impor Excel
          </button>
        </div>

        <div class="record-card" style="background:var(--bg);">
          <strong>Unggah Impor Data Lama (.xlsx)</strong>
          <small style="color:var(--text-muted);">Gunakan template di atas. Sistem otomatis mencegah duplikat NIK dan membuat Kode QR baru.</small>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:8px;">
            <input id="input-import-xlsx" type="file" accept=".xlsx,.xls,.csv" class="form-control" style="max-width:320px;" />
            <button id="btn-run-import" class="btn btn-primary">Impor Sekarang</button>
          </div>
          <div id="import-result" style="margin-top:8px;"></div>
        </div>
      </div>
    ` : ""}
  `;
  refreshIcons();

  const getPeriode = () => {
    const b = document.getElementById("lap-bulan").value;
    const t = document.getElementById("lap-tahun").value;
    const d = document.getElementById("lap-desa")?.value || "";
    return { bulan: b, tahun: t, ym: `${t}-${b}`, desa_id: d };
  };

  document.getElementById("btn-dl-arsip-tahun").onclick = async () => {
    const tahun = document.getElementById("arsip-tahun").value || nowY;
    const desa_id = document.getElementById("arsip-desa")?.value || "";
    try {
      const qs = new URLSearchParams({ tahun, ...(desa_id && desa_id !== "all" ? { desa_id } : {}) });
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

  document.getElementById("btn-dl-pws-desa").onclick = async () => {
    const { bulan, tahun, ym, desa_id } = getPeriode();
    try {
      const qs = new URLSearchParams({ mode: "bidan_pws", bulan, tahun, ...(desa_id ? { desa_id } : {}) });
      const res = await apiFetch(`/api/laporan/export-data?${qs}`);
      exportMultiSheetExcel("PWS_KIA", res.wilayah, {
        Ringkasan_PWS: res.ringkasan_pws,
        Ibu_Hamil_Aktif: res.ibu_hamil_aktif,
        Persalinan_Nifas: res.persalinan_nifas,
        Balita_Gizi_Imunisasi: res.balita_gizi_imunisasi,
      }, ym);
    } catch (err) { showToast(err.message, "error"); }
  };

  const btnKoord = document.getElementById("btn-dl-pws-koord");
  if (btnKoord) {
    btnKoord.onclick = async () => {
      const { bulan, tahun, ym } = getPeriode();
      try {
        const res = await apiFetch(`/api/laporan/export-data?mode=koordinator&bulan=${bulan}&tahun=${tahun}`);
        exportMultiSheetExcel("PWS_KIA_Gabungan", res.wilayah || "Semua_Desa", {
          Rekap_Semua_Desa: res.rekap_semua_desa || res.rekap_10_desa || [],
          Daftar_Resti_Wilayah: res.daftar_risti_wilayah || res.daftar_risti_kecamatan || [],
        }, ym);
      } catch (err) { showToast(err.message, "error"); }
    };
  }

  const btnBackup = document.getElementById("btn-full-backup");
  if (btnBackup) {
    btnBackup.onclick = async () => {
      const { bulan, tahun, ym, desa_id } = getPeriode();
      try {
        const qs = new URLSearchParams({ mode: "full_backup", bulan, tahun, ...(desa_id ? { desa_id } : {}) });
        const res = await apiFetch(`/api/laporan/export-data?${qs}`);
        exportMultiSheetExcel("Full_Backup_Desa", res.wilayah, {
          Semua_Ibu: res.semua_ibu,
          Ibu_Hamil_Aktif: res.ibu_hamil_aktif,
          Persalinan_Nifas: res.persalinan_nifas,
          Balita_Gizi_Imunisasi: res.balita_gizi_imunisasi,
        }, ym);
      } catch (err) { showToast(err.message, "error"); }
    };
  }

  const btnTpl = document.getElementById("btn-dl-template");
  if (btnTpl) btnTpl.onclick = () => downloadTemplateImporExcel();

  const btnImp = document.getElementById("btn-run-import");
  if (btnImp) {
    btnImp.onclick = async () => {
      const fileInput = document.getElementById("input-import-xlsx");
      const file = fileInput?.files?.[0];
      if (!file) return showToast("Pilih file Excel terlebih dahulu.", "error");
      try {
        const rows = await parseImportExcelFile(file);
        const res = await apiFetch("/api/migrasi/import", {
          method: "POST",
          body: { rows, desa_id: user.desa_id || 2 },
        });
        showToast(res.message, "success");
        document.getElementById("import-result").innerHTML = `
          <div class="alert alert-green">${esc(res.message)}</div>
          ${res.errors?.length ? `<small style="color:var(--red);">${res.errors.map(esc).join("<br>")}</small>` : ""}
        `;
      } catch (err) { showToast(err.message, "error"); }
    };
  }
}
