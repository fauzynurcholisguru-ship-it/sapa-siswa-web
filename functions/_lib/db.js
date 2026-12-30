export function getPagination(url, defaultLimit = 30, maxLimit = 50) {
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const rawLimit = parseInt(url.searchParams.get("limit") || String(defaultLimit), 10) || defaultLimit;
  const limit = Math.min(maxLimit, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

export function resolveTenantDesaId(session, requestedDesaId) {
  if (session.role === "bidan_desa" || session.role === "kader_posyandu") {
    return Number(session.desa_id);
  }
  if (requestedDesaId && requestedDesaId !== "all") {
    const num = Number(requestedDesaId);
    return Number.isNaN(num) ? null : num;
  }
  return null;
}

export async function verifyTurnstile(token, env, ip) {
  const secret = env?.TURNSTILE_SECRET_KEY;
  // Jika TURNSTILE_SECRET_KEY belum diset di lingkungan pengembangan lokal, lewati dengan aman
  if (!secret || secret.startsWith("1x00000000000000000000")) {
    return { success: true, mode: "dev-bypass" };
  }
  if (!token) {
    return { success: false, error: "Verifikasi anti-spam Turnstile wajib diselesaikan." };
  }
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!data.success) {
    return { success: false, error: "Verifikasi keamanan Turnstile gagal. Silakan muat ulang dan coba lagi." };
  }
  return { success: true };
}
