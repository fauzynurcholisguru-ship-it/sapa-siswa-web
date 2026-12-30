let deferredInstallPrompt = null;
let onPromptReadyCallback = null;

export function isStandaloneMode() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

export function detectInstallEnvironment() {
  if (isStandaloneMode()) return { type: "standalone" };
  const ua = navigator.userAgent || "";
  // Deteksi browser internal WhatsApp / Facebook / Instagram / Line
  if (/WhatsApp|FBAN|FBAV|Instagram|Line\//i.test(ua)) {
    return { type: "inapp" };
  }
  const isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
  if (isIOS) {
    return { type: "ios" };
  }
  if (deferredInstallPrompt) {
    return { type: "android-ready" };
  }
  return { type: "browser" };
}

export function onInstallPromptReady(cb) {
  onPromptReadyCallback = cb;
}

export async function triggerInstallPrompt() {
  if (!deferredInstallPrompt) return false;
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  return choice?.outcome === "accepted";
}

export function initPWA() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (typeof onPromptReadyCallback === "function") {
      onPromptReadyCallback();
    }
  });

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      const showUpdateBanner = (worker) => {
        const banner = document.getElementById("sw-update-banner");
        const btn = document.getElementById("btn-sw-reload");
        if (!banner || !btn) return;
        banner.classList.remove("hidden");
        btn.onclick = () => {
          worker.postMessage({ type: "SKIP_WAITING" });
        };
      };

      if (reg.waiting) showUpdateBanner(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener("statechange", () => {
          if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
            showUpdateBanner(newWorker);
          }
        });
      });
    }).catch((err) => console.warn("SW registration skipped:", err));

    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });
  }
}
