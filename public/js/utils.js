export function esc(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function fmtDate(iso) {
  if (!iso) return "-";
  const parts = String(iso).slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  const bulan = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  return `${Number(parts[2])} ${bulan[Number(parts[1]) - 1] || parts[1]} ${parts[0]}`;
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function calcHPLClient(hpht) {
  if (!hpht) return "";
  const d = new Date(`${hpht}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + 280);
  return d.toISOString().slice(0, 10);
}

export function debounce(fn, delay = 500) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function normalizeWA(no) {
  if (!no) return "";
  let clean = String(no).replace(/\D/g, "");
  if (clean.startsWith("0")) clean = "62" + clean.slice(1);
  if (!clean.startsWith("62") && clean.length >= 9) clean = "62" + clean;
  return clean;
}

export function buildWaLink(no, text) {
  const phone = normalizeWA(no);
  if (!phone) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function buildReminderWaLink(item) {
  const nama = item.nama_lengkap || "Ibu";
  const jadwal = item.jenis_jadwal || "pemeriksaan KIA";
  const tgl = fmtDate(item.tgl_jatuh_tempo || item.hpl);
  if (item.tipe_kontak === "kader") {
    const phone = item.no_wa_kader;
    const msg = `Assalamu'alaikum Ibu Kader ${item.nama_kader_pj || ""}, mohon titip sampaikan pengingat kepada Ibu ${nama} (${item.kode_qr}, ${item.dusun || ""}) untuk jadwal ${jadwal} pada ${tgl}. Terima kasih - SAHABAT BUNDA.`;
    return buildWaLink(phone, msg);
  }
  const sapaan = item.tipe_kontak === "keluarga"
    ? `Assalamu'alaikum Bapak/Ibu ${item.nama_pemilik_wa || "Keluarga"} (pendamping Ibu ${nama})`
    : `Assalamu'alaikum Ibu ${nama}`;
  const msg = `${sapaan}, mengingatkan jadwal ${jadwal} pada tanggal ${tgl}. Mohon membawa Buku KIA (Pink). Terima kasih - SAHABAT BUNDA.`;
  return buildWaLink(item.no_wa, msg);
}

export function buildTitipKaderWaLink(group) {
  const lines = group.daftar_warga.map(
    (w, i) => `${i + 1}. Ibu ${w.nama_lengkap} (${w.kode_qr}) — ${w.jenis_jadwal} (${fmtDate(w.tgl_jatuh_tempo)})`
  );
  const msg =
    `Assalamu'alaikum Ibu ${group.nama_kader_pj} (${group.nama_posyandu} / ${group.dusun}),\n` +
    `Mohon bantuan titip pesan pengingat jadwal KIA minggu ini untuk warga tanpa HP berikut:\n\n` +
    lines.join("\n") +
    `\n\nTerima kasih banyak atas bantuannya. — SAHABAT BUNDA`;
  return buildWaLink(group.no_wa_kader, msg);
}

export function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.25s";
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

export function openModal(title, htmlBody) {
  const backdrop = document.getElementById("modal-backdrop");
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = htmlBody;
  backdrop.classList.remove("hidden");
  backdrop.setAttribute("aria-hidden", "false");
  refreshIcons();
}

export function closeModal() {
  const backdrop = document.getElementById("modal-backdrop");
  backdrop.classList.add("hidden");
  backdrop.setAttribute("aria-hidden", "true");
  document.getElementById("modal-body").innerHTML = "";
}

export function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

export function roleLabel(role) {
  const map = {
    super_admin: "Super Admin",
    bidan_koordinator: "Bidan Koordinator",
    bidan_desa: "Bidan Desa",
    kader_posyandu: "Kader Posyandu",
    warga: "Warga / Ibu",
  };
  return map[role] || role;
}
