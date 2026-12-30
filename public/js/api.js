import { showToast } from "./utils.js";

const SESSION_KEY = "sb_user_session_v1";
const QUEUE_KEY = "sb_offline_queue_v1";
const CACHE_PREFIX = "sb_posyandu_cache_";

export function getSavedUser() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveLocalUser(user) {
  if (!user) localStorage.removeItem(SESSION_KEY);
  else localStorage.setItem(SESSION_KEY, JSON.stringify(user));
}

export function getOfflineQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
}

function setOfflineQueue(list) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(list));
  updateOfflineBanner();
}

export function enqueueOfflineAction(action) {
  const q = getOfflineQueue();
  q.push({ ...action, queued_at: new Date().toISOString() });
  setOfflineQueue(q);
}

export function savePosyanduCache(key, data) {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ updated_at: Date.now(), data }));
  } catch {
    // Abaikan jika kuota storage penuh
  }
}

export function loadPosyanduCache(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function apiFetch(path, options = {}) {
  const { method = "GET", body = null, allowOfflineQueue = false, queueLabel = "Input Data" } = options;

  if (!navigator.onLine && allowOfflineQueue && method !== "GET") {
    enqueueOfflineAction({ path, method, body, label: queueLabel });
    showToast(`Offline: ${queueLabel} disimpan di antrean HP & akan otomatis terkirim saat online.`, "info");
    return { ok: true, offline_queued: true };
  }

  const headers = { Accept: "application/json" };
  let payload;
  if (body !== null) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  try {
    const res = await fetch(path, {
      method,
      headers,
      body: payload,
      credentials: "same-origin",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Gagal (${res.status})`);
    }
    return data;
  } catch (err) {
    if (!navigator.onLine && allowOfflineQueue && method !== "GET") {
      enqueueOfflineAction({ path, method, body, label: queueLabel });
      showToast(`Sinyal terputus: ${queueLabel} masuk antrean offline.`, "info");
      return { ok: true, offline_queued: true };
    }
    throw err;
  }
}

export async function syncOfflineQueue() {
  const q = getOfflineQueue();
  if (!navigator.onLine || q.length === 0) {
    updateOfflineBanner();
    return { synced: 0, failed: 0 };
  }

  const remaining = [];
  let synced = 0;

  for (const item of q) {
    try {
      await apiFetch(item.path, { method: item.method, body: item.body, allowOfflineQueue: false });
      synced++;
    } catch {
      remaining.push(item);
    }
  }

  setOfflineQueue(remaining);
  if (synced > 0) {
    showToast(`${synced} data antrean offline berhasil disinkronkan ke server!`, "success");
  }
  return { synced, failed: remaining.length };
}

export function updateOfflineBanner() {
  const banner = document.getElementById("offline-banner");
  const textEl = document.getElementById("offline-banner-text");
  const btnSync = document.getElementById("btn-sync-now");
  if (!banner || !textEl) return;

  const count = getOfflineQueue().length;
  if (!navigator.onLine) {
    banner.classList.remove("hidden");
    textEl.textContent = count > 0
      ? `Mode Offline — ${count} input Posyandu tersimpan di HP menunggu sinyal.`
      : "Mode Offline — pencarian memakai cache lokal & input Posyandu akan disimpan di antrean.";
    btnSync.classList.add("hidden");
  } else if (count > 0) {
    banner.classList.remove("hidden");
    textEl.textContent = `Kembali Online! Ada ${count} antrean data siap disinkronkan.`;
    btnSync.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
}

export function initOfflineListeners() {
  window.addEventListener("online", () => {
    updateOfflineBanner();
    syncOfflineQueue();
  });
  window.addEventListener("offline", updateOfflineBanner);
  const btn = document.getElementById("btn-sync-now");
  if (btn) btn.addEventListener("click", () => syncOfflineQueue());
  updateOfflineBanner();
}
