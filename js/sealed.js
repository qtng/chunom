/*
Sealed files of chunom.org and qatt.org: data files that are published encrypted on purpose. They are a protected database;
decrypting, copying or reusing them outside these sites is not permitted.

  <script src="/chunom/js/sealed.js"></script>   (navigation.js writes it; from qatt.org: https://chunom.org/chunom/js/sealed.js)
  const sealed = Sealed.claim();           // once per script, at its top level
  const data = await sealed.json(url);     // or sealed.text(url), sealed.bytes(url) (Uint8Array)

The first line of a sealed file names its dataset and key version. The key is asked from the site's database once per browser, dataset and
version (with the login of the visitor if there is one), and is kept in this browser as a key that cannot be read out. A refused key
gives an Error with .code ('login': the dataset needs a login, 'unknown', 'network', 'format'). json() drops the key "_notice" of the content.
*/
(() => {
  if (window.Sealed) return;
  const API = 'https://kfgqhhmdzboszpwsqkxt.supabase.co';
  const PUBLIC_KEY = 'sb_publishable_99iUsu3_BQ6mp1TbZUEWlw_iVhDJhPi';
  const SESSION = 'sb-kfgqhhmdzboszpwsqkxt-auth-token';   // the login of supabase.js (same origin only)
  const keys = new Map();   // "dataset:version" -> Promise<CryptoKey>

  const fail = (code, message) => Object.assign(new Error(message || `sealed: ${code}`), { code });

  // IndexedDB: the keys of this browser (CryptoKey objects, extractable false); without IndexedDB (a private window) they live in memory only
  const db = () => new Promise(resolve => {
    try {
      const open = indexedDB.open('qatt-sealed', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('keys');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  const stored = async id => {
    const d = await db();
    if (!d) return null;
    return new Promise(resolve => {
      try {
        const r = d.transaction('keys').objectStore('keys').get(id);
        r.onsuccess = () => resolve(r.result || null);
        r.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
  };
  const store = async (dataset, id, key) => {
    const d = await db();
    if (!d) return;
    try {
      const s = d.transaction('keys', 'readwrite').objectStore('keys');
      const all = s.getAllKeys();
      all.onsuccess = () => {
        for (const k of all.result) if (String(k).startsWith(dataset + ':') && k !== id) s.delete(k);   // the old versions of the dataset
        s.put(key, id);
      };
    } catch { /* kept in memory only */ }
  };

  function token() {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION) || 'null');
      if (s?.access_token && s.user && s.user.is_anonymous === false && (!s.expires_at || s.expires_at * 1000 > Date.now() + 30000)) return s.access_token;
    } catch { /* no login */ }
    return null;
  }

  async function ask(dataset, version) {
    const call = auth => fetch(`${API}/rest/v1/rpc/sealed_key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: PUBLIC_KEY, ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
      body: JSON.stringify({ p_dataset: dataset, p_version: version })
    });
    let res;
    try {
      const auth = token();
      res = await call(auth);
      if (res.status === 401 && auth) res = await call(null);   // an old login: ask without it
    } catch (e) { throw fail('network', e.message); }
    if (!res.ok) throw fail('network', `sealed: HTTP ${res.status}`);
    const answer = await res.json();
    if (!answer?.key) throw fail(answer?.error || 'unknown');
    const raw = Uint8Array.from(atob(answer.key), c => c.charCodeAt(0));
    return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  }

  function keyFor(dataset, version) {
    const id = `${dataset}:${version}`;
    if (!keys.has(id)) {
      const p = stored(id).then(k => k || ask(dataset, version).then(k => (store(dataset, id, k), k)));
      p.catch(() => keys.delete(id));   // asked again next time
      keys.set(id, p);
    }
    return keys.get(id);
  }

  async function open(buffer) {
    const bytes = new Uint8Array(buffer);
    let end = -1;
    for (let i = 0; i < Math.min(bytes.length - 1, 8192); i++) if (bytes[i] === 10 && bytes[i + 1] === 10) { end = i + 2; break; }
    const head = end > 0 ? new TextDecoder().decode(bytes.subarray(0, end)) : '';
    const m = head.match(/^SEALED\/1 dataset=([\w-]+) version=(\d+)\n/);
    if (!m) throw fail('format', 'sealed: not a sealed file');
    const key = await keyFor(m[1], +m[2]);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(end, end + 12), additionalData: bytes.subarray(0, end) }, key, bytes.subarray(end + 12));
    const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function bytes(url, init) {
    const res = await fetch(url, init);
    if (!res.ok) throw fail('network', `sealed: HTTP ${res.status} ${url}`);
    return open(await res.arrayBuffer());
  }

  const reader = Object.freeze({
    bytes,
    text: async (url, init) => new TextDecoder().decode(await bytes(url, init)),
    json: async (url, init) => {
      const data = JSON.parse(new TextDecoder().decode(await bytes(url, init)));
      if (data && typeof data === 'object' && !Array.isArray(data)) delete data._notice;
      return data;
    },
    open   // a sealed file already fetched (ArrayBuffer) -> Uint8Array
  });
  // the reader is handed to the scripts of the sites: any script while the page loads (also modules, which do not name themselves), later a
  // script file of chunom.org or qatt.org (or of this host) that asks at its top level (one loaded when it is needed, e.g. js/detail.js)
  let loading = true;
  const close = () => setTimeout(() => { loading = false; }, 3000);
  if (document.readyState === 'complete') close(); else addEventListener('load', close, { once: true });
  const own = script => {
    try {
      const url = new URL(script.src);
      return url.protocol === 'https:' && (url.hostname === 'chunom.org' || url.hostname === 'qatt.org' || url.hostname === location.hostname);
    } catch { return false; }
  };
  window.Sealed = Object.freeze({
    claim() {
      const script = document.currentScript;
      if (loading || (script && script.src && own(script))) return reader;
      throw fail('closed', 'sealed: only for the scripts of the sites');
    }
  });
})();
