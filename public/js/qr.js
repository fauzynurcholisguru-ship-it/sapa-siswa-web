import { closeModal, esc, openModal, showToast } from "./utils.js";

let activeScanner = null;

export function openQrScannerModal(onCodeScanned) {
  openModal("Scan Stiker QR Buku KIA", `
    <div class="alert alert-gold">
      <i data-lucide="camera"></i>
      <div>Arahkan kamera ke Stiker QR pada Buku Pink KIA Ibu, atau ketik kode manual (contoh: <strong>KIA-00001</strong>).</div>
    </div>
    <div id="qr-reader" style="width:100%; border-radius:12px; overflow:hidden; margin-bottom:12px;"></div>
    <form id="form-manual-qr" class="form-grid">
      <div class="form-group">
        <label>Atau Masukkan Kode QR Manual</label>
        <div style="display:flex; gap:8px;">
          <input id="input-manual-qr" class="form-control" placeholder="KIA-00001" required />
          <button type="submit" class="btn btn-primary">Cari</button>
        </div>
      </div>
    </form>
  `);

  const stopScanner = async () => {
    if (activeScanner) {
      try { await activeScanner.stop(); } catch {}
      try { activeScanner.clear(); } catch {}
      activeScanner = null;
    }
  };

  document.getElementById("modal-close").addEventListener("click", stopScanner, { once: true });

  document.getElementById("form-manual-qr").addEventListener("submit", async (e) => {
    e.preventDefault();
    const kode = document.getElementById("input-manual-qr").value.trim().toUpperCase();
    if (!kode) return;
    await stopScanner();
    closeModal();
    onCodeScanned(kode);
  });

  if (window.Html5Qrcode) {
    activeScanner = new window.Html5Qrcode("qr-reader");
    activeScanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 220, height: 220 } },
      async (decodedText) => {
        const kode = String(decodedText || "").trim().toUpperCase();
        await stopScanner();
        closeModal();
        onCodeScanned(kode);
      },
      () => {}
    ).catch(() => {
      const readerEl = document.getElementById("qr-reader");
      if (readerEl) {
        readerEl.innerHTML = `<div class="alert alert-red">Kamera tidak dapat diakses. Gunakan kolom input kode manual di bawah.</div>`;
      }
    });
  }
}

export function printQrStickers(ibuList, defaultWaBidan = "") {
  if (!ibuList || ibuList.length === 0) {
    showToast("Tidak ada data ibu untuk dicetak stikernya.", "error");
    return;
  }
  const printArea = document.getElementById("qr-print-area");
  printArea.innerHTML = "";

  ibuList.slice(0, 30).forEach((ibu, idx) => {
    const sticker = document.createElement("div");
    sticker.className = "qr-sticker";
    const qrBoxId = `qr-box-print-${idx}`;
    const waText = ibu.no_wa_kader || defaultWaBidan || "Hub. Bidan Desa";
    sticker.innerHTML = `
      <div class="qr-sticker-title">SAHABAT BUNDA • KIA</div>
      <div id="${qrBoxId}"></div>
      <div class="qr-sticker-name">${esc(ibu.nama_lengkap)}</div>
      <div class="qr-sticker-id">${esc(ibu.kode_qr)}</div>
      <div class="qr-sticker-wa">WA Bidan/Kader: ${esc(waText)}</div>
    `;
    printArea.appendChild(sticker);
    if (window.QRCode) {
      new window.QRCode(document.getElementById(qrBoxId), {
        text: ibu.kode_qr,
        width: 84,
        height: 84,
        correctLevel: window.QRCode.CorrectLevel.M,
      });
    }
  });

  setTimeout(() => window.print(), 350);
}
