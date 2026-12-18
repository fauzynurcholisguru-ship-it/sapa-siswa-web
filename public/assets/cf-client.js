// ============================================================================
// SAPA SISWA v3.0 — CLOUDFLARE D1/WORKERS CLIENT ADAPTER (Drop-in pengganti Supabase)
// 100% lokal tanpa CDN eksternal — aman untuk PWA & CBT Offline
// ============================================================================
(function () {
  const TOKEN_KEY = "sapa_siswa_jwt_v3";
  const USER_KEY = "sapa_siswa_user_v3";

  function createCloudflareClient(baseUrl, _unusedKey, opts) {
    const persist = opts?.auth?.persistSession !== false;
    const apiBase = (baseUrl && baseUrl !== "AUTO") ? baseUrl.replace(/\/$/, "") : "";

    function getToken() {
      return persist ? (localStorage.getItem(TOKEN_KEY) || "") : "";
    }
    function setSession(token, user) {
      if (!persist) return;
      if (token) {
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(USER_KEY, JSON.stringify(user || null));
      } else {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
      }
    }

    async function callApi(path, body) {
      const headers = { "Content-Type": "application/json" };
      const tk = getToken();
      if (tk) headers["Authorization"] = "Bearer " + tk;
      const res = await fetch(`${apiBase}/api/${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body || {})
      });
      const json = await res.json().catch(() => ({ data: null, error: { message: "Respons server tidak valid (HTTP " + res.status + ")" } }));
      return json;
    }

    class QueryBuilder {
      constructor(table) {
        this.q = { table, action: "select", select: "*", filters: [], orders: [] };
      }
      select(cols = "*", options = {}) {
        this.q.select = cols;
        if (options && options.head && options.count) this.q.countOnly = true;
        return this;
      }
      insert(payload) { this.q.action = "insert"; this.q.payload = payload; return this; }
      upsert(payload, options = {}) { this.q.action = "upsert"; this.q.payload = payload; this.q.onConflict = options.onConflict || ""; return this; }
      update(payload) { this.q.action = "update"; this.q.payload = payload; return this; }
      delete() { this.q.action = "delete"; return this; }
      eq(col, val) { this.q.filters.push({ op: "eq", col, val }); return this; }
      neq(col, val) { this.q.filters.push({ op: "neq", col, val }); return this; }
      in(col, val) { this.q.filters.push({ op: "in", col, val }); return this; }
      is(col, val) { this.q.filters.push({ op: "is", col, val }); return this; }
      gte(col, val) { this.q.filters.push({ op: "gte", col, val }); return this; }
      lte(col, val) { this.q.filters.push({ op: "lte", col, val }); return this; }
      contains(col, val) { this.q.filters.push({ op: "contains", col, val }); return this; }
      or(expr) { this.q.filters.push({ op: "or", val: expr }); return this; }
      order(col, options = {}) { this.q.orders.push({ col, ascending: options.ascending !== false }); return this; }
      limit(n) { this.q.limit = n; return this; }
      range(from, to) { this.q.range = { from, to }; return this; }
      single() { this.q.single = true; return this; }
      maybeSingle() { this.q.maybeSingle = true; return this; }
      then(resolve, reject) {
        return callApi("db", this.q).then(resolve, reject);
      }
    }

    return {
      from: (table) => new QueryBuilder(table),
      rpc: (name, args) => callApi("rpc/" + name, args || {}),
      auth: {
        async signInWithPassword({ email, password }) {
          const r = await callApi("auth/signin", { email, password });
          if (!r.error && r.data?.session) setSession(r.data.session.access_token, r.data.user);
          return r;
        },
        async signUp(payload) {
          const r = await callApi("auth/signup", payload);
          if (!r.error && r.data?.session && persist) setSession(r.data.session.access_token, r.data.user);
          return r;
        },
        async getSession() {
          const tk = getToken();
          if (!tk) return { data: { session: null }, error: null };
          const r = await callApi("auth/session", {});
          if (r.error || !r.data?.session) {
            setSession(null, null);
            return { data: { session: null }, error: null };
          }
          return r;
        },
        async signOut() {
          setSession(null, null);
          return { error: null };
        },
        onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; }
      }
    };
  }

  window.supabase = { createClient: createCloudflareClient };
})();
