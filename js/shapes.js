// The owner's check of the characters by shape (reader/shapes.html?item=…): the characters of a transcription, grouped by the shape of their ink on the scan
// (offline, round by round; Supabase text_shape_owner), the largest groups first. The owner splits off what does not belong (+ makes a subgroup of the marked
// characters, − moves them up one level), types the character (string or IDS) and the usual form once per group, ticks "Done" and sends: the characters of the
// groups that are done get the character and shape_checked (text_shape_submit). Everything else is the draft (text_shape_draft_save), saved as one works,
// so that the page opens again where one stopped. Owner only (the database checks it).
// The same page checks the readings (reader/readings.html, <body data-mode="reading">): the tiles are Durand's red Quốc Ngữ (qn_box), the fields the reading
// and the modern reading, a click on a recognised reading puts it into the field (text_reading_owner, text_reading_draft_save, text_reading_submit: qn_checked).
(function () {
  "use strict";
  const IMG_W = 1200, TH = 112, QATT = new URL("../", document.currentScript ? document.currentScript.src : "https://chunom.org/chunom/js/shapes.js").href;   // /chunom/: the shared files (vendor/, js/) of chunom.org
  const RD = document.body.dataset.mode === "reading", KIND = RD ? "reading" : "shape";
  const $ = id => document.getElementById(id);
  const t = (en, vi) => (window.Lang ? Lang.t(en, vi) : en);
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v); }
    for (const k of kids) if (k != null) e.append(k);
    return e;
  }
  const scripts = new Map();
  const loadScript = src => {
    if (!scripts.has(src)) scripts.set(src, new Promise((ok, no) => { const e = document.createElement("script"); e.src = src; e.onload = ok; e.onerror = () => { scripts.delete(src); no(new Error("could not load " + src)); }; document.head.append(e); }));
    return scripts.get(src);
  };
  let sp = null;
  async function srpc(name, args) {
    if (!sp) {
      if (typeof supabase === "undefined") await loadScript(QATT + "vendor/supabase/supabase.min.js");
      if (typeof SupabaseService === "undefined") await loadScript(QATT + "js/supabase.js");
      sp = new SupabaseService(); await sp.initQuiet();
    }
    const { data, error } = await sp.client.rpc(name, args);
    if (error) throw Object.assign(new Error(error.message || String(error)), { code: error.code });
    return data;
  }
  const isIds = g => !!g && (/[⿰-⿿\u{16FF1}]/u.test(g) || [...g].length > 1);
  async function drawGlyph(e, g) {
    e.textContent = ""; e.removeAttribute("title");
    if (!g) return;
    if (!isIds(g)) { e.textContent = g; return; }
    e.title = g;
    try { if (typeof IdsRender === "undefined") await loadScript(QATT + "js/ids-render.js"); const r = await IdsRender.draw(g); if (r && r.svg) e.innerHTML = r.svg; else e.textContent = g; }
    catch { e.textContent = g; }
  }
  const message = s => { $("message").textContent = s || ""; };

  // ---------- data ----------
  let entry, offset = 0, canvases = [], item;
  let order = [];                 // the keys of the groups ("round:grp") as the server gives them (largest first)
  const server = new Map();       // key -> [token ids] (not confirmed yet, by rank)
  const info = new Map();         // token id -> { page, box, qn }
  let done = 0, total = 0;
  // the draft: { v, trees: { key: node }, marks: [ids], seen: [keys], last: key, at }; node = { t: [ids], g, m, d, k: [nodes] }
  let draft = null;
  const node = ids => ({ t: ids, g: "", m: "", d: false, k: [] });
  const marks = () => new Set(draft.marks);
  function setMarks(s) { draft.marks = [...s]; }
  function walk(n, f, parent = null) { f(n, parent); for (const c of n.k) walk(c, f, n); }
  const size = n => n.t.length + n.k.reduce((s, c) => s + size(c), 0);

  function reconcile() {
    const trees = {};
    for (const key of order) {
      const ids = server.get(key), set = new Set(ids);
      let tr = draft.trees[key];
      if (!tr) { trees[key] = node(ids.slice()); continue; }
      const have = new Set();
      walk(tr, n => { n.t = n.t.filter(id => set.has(id)); n.t.forEach(id => have.add(id)); });
      for (const id of ids) if (!have.has(id)) tr.t.push(id);
      prune(tr);
      trees[key] = tr;
    }
    draft.trees = trees;
    const all = new Set([].concat(...[...server.values()]));
    draft.marks = draft.marks.filter(id => all.has(id));
  }
  // empty subgroups go (their subgroups move up); the top node stays as the frame of its subgroups
  function prune(n) {
    const k = [];
    for (const c of n.k) { prune(c); if (c.t.length) k.push(c); else k.push(...c.k); }
    n.k = k;
  }

  // ---------- saving and undo ----------
  const undo = [];
  function remember() { undo.push(JSON.stringify(draft)); if (undo.length > 100) undo.shift(); $("undo").disabled = false; }
  function back() {
    if (!undo.length) return;
    draft = JSON.parse(undo.pop()); $("undo").disabled = !undo.length;
    renderAll(); changed();
  }
  let saveTimer = 0, saving = false, again = false;
  const localKey = () => (RD ? "readings1:" : "shapes1:") + item;
  function changed() {
    draft.at = Date.now();
    try { localStorage.setItem(localKey(), JSON.stringify(draft)); } catch {}
    $("save-state").textContent = t("Not saved yet …", "Chưa lưu …");
    clearTimeout(saveTimer); saveTimer = setTimeout(save, 1200);
    counts();
  }
  async function save() {
    if (saving) { again = true; return; }
    saving = true;
    try {
      const keys = new Set(draft.seen); order.forEach(k => keys.add(k));
      const st = { ...draft, seen: [...keys] };
      await srpc(`text_${KIND}_draft_save`, { p_item: item, p_state: st });
      draft.seen = st.seen;
      $("save-state").textContent = t("Saved", "Đã lưu");
    } catch (e) { $("save-state").textContent = t("Not saved: ", "Chưa lưu: ") + e.message; }
    saving = false;
    if (again) { again = false; save(); }
  }
  window.addEventListener("beforeunload", e => { if (saveTimer && $("save-state").textContent !== t("Saved", "Đã lưu")) { save(); e.preventDefault(); } });

  // ---------- the cut characters ----------
  const thumbs = new Map();   // token id -> blob URL
  const waiting = new Map();  // token id -> [img]
  const byPage = new Map();   // page -> [token ids]
  function thumbInto(img, id) {
    const u = thumbs.get(id);
    if (u) { img.src = u; return; }
    if (!waiting.has(id)) waiting.set(id, []);
    waiting.get(id).push(img);
  }
  function loadImage(src) { return new Promise((ok, no) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => ok(im); im.onerror = no; im.src = src; }); }
  const imageUrl = c => c.service ? `${c.service.replace(/\/$/, "")}/full/${IMG_W},/0/default.jpg` : c.image;
  async function cutPage(page) {
    const cv = canvases[page + offset - 1]; if (!cv) return;
    let im; try { im = await loadImage(imageUrl(cv)); } catch { return; }
    const W = im.naturalWidth, H = im.naturalHeight;
    await Promise.all((byPage.get(page) || []).map(id => new Promise(ok => {
      const b = info.get(id).box; let x0 = b[0] / 1e4 * W, y0 = b[1] / 1e4 * H, x1 = b[2] / 1e4 * W, y1 = b[3] / 1e4 * H, s;
      if (RD) {   // the reading: its box misses the diacritics above and the long strokes below, and the first or last letter at times
        const h = y1 - y0, m = W * .012; x0 = Math.max(0, x0 - m); x1 = Math.min(W, x1 + m); y0 = Math.max(0, y0 - h * .45); y1 = Math.min(H, y1 + h * .45);
        s = Math.min(96 / (y1 - y0), 260 / (x1 - x0));
      } else {
        const m = Math.max(x1 - x0, y1 - y0) * .08; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W, x1 + m); y1 = Math.min(H, y1 + m);
        s = TH / Math.max(x1 - x0, y1 - y0);
      }
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round((x1 - x0) * s)); c.height = Math.max(1, Math.round((y1 - y0) * s));
      c.getContext("2d").drawImage(im, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
      c.toBlob(bl => { if (bl) { const u = URL.createObjectURL(bl); thumbs.set(id, u); (waiting.get(id) || []).forEach(i => { i.src = u; }); waiting.delete(id); } ok(); }, "image/webp", .85);
    })));
  }
  async function cutAll() {
    const pages = [], seen = new Set();   // the pages in the order of the groups: the large groups fill first
    for (const key of order) for (const id of server.get(key)) { const p = info.get(id).page; if (!seen.has(p)) { seen.add(p); pages.push(p); } }
    for (const p of [...byPage.keys()].sort((a, b) => a - b)) if (!seen.has(p)) { seen.add(p); pages.push(p); }   // then the pages without open groups
    let i = 0;
    const worker = async () => { while (i < pages.length) await cutPage(pages[i++]); };
    await Promise.all([worker(), worker(), worker()]);
  }

  // ---------- drawing ----------
  const readerUrl = id => `/chunom/reader/?work=${encodeURIComponent(entry.work)}&item=${encodeURIComponent(entry.item)}#p=${info.get(id).page + offset}`;
  function renderAll() {
    const box = $("groups"), seen = new Set(draft.seen), fresh = draft.seen.length > 0;
    box.replaceChildren(...order.map(key => {
      const sec = el("section", { class: "card-box sh-group", id: "g-" + key.replace(":", "-"), "data-key": key });
      fillGroup(sec, key, fresh && !seen.has(key));
      return sec;
    }));
    counts();
  }
  function fillGroup(sec, key, isNew) {
    sec.classList.toggle("is-last", draft.last === key);
    sec.replaceChildren(drawNode(key, draft.trees[key], null, isNew ?? !!sec.querySelector(".sh-new")));
  }
  function regroup(key) { const sec = document.querySelector(`.sh-group[data-key="${key}"]`); if (sec) fillGroup(sec, key); }
  function touch(key) {
    if (draft.last !== key) { const o = document.querySelector(".sh-group.is-last"); if (o) o.classList.remove("is-last"); draft.last = key; const s = document.querySelector(`.sh-group[data-key="${key}"]`); if (s) s.classList.add("is-last"); }
  }
  function drawNode(key, n, parent, isNew) {
    const mk = marks();
    const g = RD ? el("input", { type: "text", class: "form-control form-control-sm sh-g", lang: "vi", placeholder: t("Reading", "Âm đọc"), "aria-label": t("The reading as Durand writes it", "Âm đọc như Durand viết"), autocomplete: "off", spellcheck: "false" })
      : el("input", { type: "text", class: "form-control form-control-sm sh-g", lang: "vi-Hani", placeholder: t("Character", "Chữ"), "aria-label": t("Character or IDS", "Chữ hoặc IDS"), autocomplete: "off", spellcheck: "false" });
    const m = RD ? el("input", { type: "text", class: "form-control form-control-sm sh-m", lang: "vi", placeholder: t("Modern reading", "Âm hiện đại"), title: t("The modern reading, if it differs (empty: a modern reading the characters have stays)", "Âm hiện đại, nếu khác (để trống: giữ âm hiện đại đã có)"), autocomplete: "off", spellcheck: "false" })
      : el("input", { type: "text", class: "form-control form-control-sm sh-m", lang: "vi-Hani", placeholder: t("Usual form", "Tự dạng thông dụng"), title: t("The usual form, if the copy writes another one", "Tự dạng thông dụng, nếu bản chép viết khác"), autocomplete: "off", spellcheck: "false" });
    g.value = n.g; m.value = n.m;
    const prev = RD ? null : el("span", { class: "sh-prev", lang: "vi-Hani" }); if (prev) drawGlyph(prev, n.g);
    let pt = 0;
    g.addEventListener("input", () => { n.g = g.value; touch(key); flag(); if (prev) { clearTimeout(pt); pt = setTimeout(() => drawGlyph(prev, n.g.trim()), 250); } changed(); });
    m.addEventListener("input", () => { n.m = m.value; touch(key); changed(); });
    const ime = e => loadScript("/chunom/js/ime.js").then(() => { if (typeof VietIme !== "undefined" && !e.target._ime) e.target._ime = new VietIme(e.target, { defer: true }); }).catch(() => {});
    if (!RD) { g.addEventListener("focus", ime, { once: true }); m.addEventListener("focus", ime, { once: true }); }
    const cid = "d-" + Math.random().toString(36).slice(2);
    const chk = el("input", { type: "checkbox", class: "form-check-input", id: cid });
    chk.checked = n.d;
    const flag = () => { wrap.classList.toggle("is-done", n.d); wrap.classList.toggle("no-char", n.d && !n.g.trim()); };
    chk.addEventListener("change", () => { remember(); n.d = chk.checked; touch(key); flag(); changed(); });
    const head = el("div", { class: "sh-head" },
      el("span", { class: "sh-size", title: RD ? t("Readings in this group", "Số âm đọc trong nhóm") : t("Characters in this group", "Số chữ trong nhóm") }, String(size(n))),
      isNew && !parent ? el("span", { class: "sh-new" }, t("new", "mới")) : null,
      g, prev, m,
      el("span", { class: "form-check" }, chk, el("label", { class: "form-check-label small", for: cid }, t("Done", "Xong"))));
    const toks = el("div", { class: "sh-toks" });
    if (!n.t.length) toks.append(el("span", { class: "sh-empty" }, t("(all in the groups below)", "(tất cả ở các nhóm bên dưới)")));
    for (const id of n.t) {
      const img = el("img", { alt: "" }); thumbInto(img, id);
      const b = el("button", { type: "button", class: "sh-tok" + (mk.has(id) ? " on" : ""), "data-id": id, title: (RD && info.get(id).qn ? info.get(id).qn + " · " : "") + t("Click: mark · double click: open in the reader", "Bấm: đánh dấu · bấm đúp: mở trong trình đọc") }, img);
      toks.append(b);
    }
    let lastTap = null;   // a double click / double tap opens the character in the reader (the second click undoes the mark of the first)
    toks.addEventListener("click", e => {
      const b = e.target.closest(".sh-tok"); if (!b) return;
      const id = +b.dataset.id;
      if (e.shiftKey || e.ctrlKey || e.metaKey) { window.open(readerUrl(id), "_blank"); return; }
      const now = Date.now(), dbl = lastTap && lastTap.id === id && now - lastTap.at < 400;
      lastTap = dbl ? null : { id, at: now };
      if (dbl) {
        const s = marks(); if (s.has(id)) s.delete(id); else s.add(id); setMarks(s);
        b.classList.toggle("on", s.has(id));
        if (reads) reads.querySelectorAll(".sh-read").forEach(x => x.classList.toggle("on", withReading(x.dataset.q).every(i => s.has(i))));
        changed(); window.open(readerUrl(id), "_blank"); return;
      }
      const s = marks(); if (s.has(id)) s.delete(id); else s.add(id); setMarks(s);
      b.classList.toggle("on", s.has(id));
      if (reads) reads.querySelectorAll(".sh-read").forEach(x => x.classList.toggle("on", withReading(x.dataset.q).every(i => s.has(i))));
      touch(key); changed();
    });
    const split = el("button", { type: "button", class: "btn btn-sm btn-quiet", title: t("Split the marked characters off as a group below", "Tách các chữ đã đánh dấu thành nhóm bên dưới") }, "+");
    split.addEventListener("click", () => {
      const s = marks(), sel = n.t.filter(id => s.has(id)); if (!sel.length) return;
      remember(); n.t = n.t.filter(id => !s.has(id)); n.k.push(node(sel)); sel.forEach(id => s.delete(id)); setMarks(s);
      touch(key); regroup(key); changed();
    });
    const up = el("button", { type: "button", class: "btn btn-sm btn-quiet", title: t("Move the marked characters up one level", "Đưa các chữ đã đánh dấu lên một cấp") }, "−");
    up.disabled = !parent;
    up.addEventListener("click", () => {
      if (!parent) return;
      const s = marks(), sel = n.t.filter(id => s.has(id)); if (!sel.length) return;
      remember(); n.t = n.t.filter(id => !s.has(id)); parent.t.push(...sel); sel.forEach(id => s.delete(id)); setMarks(s);
      prune(draft.trees[key]); touch(key); regroup(key); changed();
    });
    // the readings of the characters of this (sub)group, as Durand wrote them, the most frequent first: a help to find the character, not checked
    // (readings: as recognised, often wrong; a click puts it into the field, Shift / Ctrl + click marks)
    const rd = new Map(), orig = new Map();
    for (const id of n.t) { const o = info.get(id).qn || "", q = o.toLowerCase(); if (q) { rd.set(q, (rd.get(q) || 0) + 1); if (!orig.has(q) || o === q) orig.set(q, o); } }
    // a click on a reading marks every character of this (sub)group with that reading (or unmarks them, when all are marked already)
    const withReading = q => n.t.filter(id => (info.get(id).qn || "").toLowerCase() === q);
    const reads = rd.size ? el("div", { class: "sh-reads small", lang: "vi" }) : null;
    if (reads) [...rd].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "vi")).forEach(([q, c], i) => {
      if (i) reads.append(" · ");
      const ids = withReading(q), all = ids.every(id => mk.has(id));
      const r = el("button", { type: "button", class: "sh-read" + (all ? " on" : ""), title: RD ? t("Click: put it into the field · Shift+click: mark all with this reading", "Bấm: điền vào ô · Shift+bấm: đánh dấu tất cả có âm này") : t("Mark all with this reading", "Đánh dấu tất cả chữ có âm này") }, c > 1 ? `${q} ×${c}` : q);
      r.addEventListener("click", e => {
        if (RD && !(e.shiftKey || e.ctrlKey || e.metaKey)) { n.g = orig.get(q) || q; g.value = n.g; touch(key); flag(); changed(); g.focus(); return; }
        const s = marks(), on = !ids.every(id => s.has(id));
        ids.forEach(id => on ? s.add(id) : s.delete(id)); setMarks(s);
        toks.querySelectorAll(".sh-tok").forEach(b => b.classList.toggle("on", s.has(+b.dataset.id)));
        reads.querySelectorAll(".sh-read").forEach(x => x.classList.toggle("on", withReading(x.dataset.q).every(id => s.has(id))));
        touch(key); changed();
      });
      r.dataset.q = q; reads.append(r);
    });
    const find = el("button", { type: "button", class: "btn btn-sm btn-quiet", title: t("Find every place of these readings and of the character", "Tìm mọi chỗ có các âm đọc này và chữ này") }, el("i", { class: "bi bi-search" }));
    if (RD) find.title = t("Find every place of these readings", "Tìm mọi chỗ có các âm đọc này");
    find.addEventListener("click", () => {
      const terms = [...rd.keys()]; if (n.g.trim()) terms.push(n.g.trim());
      openSearch(terms.join(" "));
    });
    const wrap = el("div", { class: "sh-node" + (n.d ? " is-done" : "") + (n.d && !n.g.trim() ? " no-char" : "") }, head, toks, reads, el("div", { class: "sh-tools" }, split, up, find));
    if (n.k.length) wrap.append(el("div", { class: "sh-kids" }, ...n.k.map(c => drawNode(key, c, n, false))));
    return wrap;
  }
  function doneNodes() {
    const out = [];
    for (const key of order) walk(draft.trees[key], n => { if (n.d && n.t.length) out.push(n); });
    return out;
  }
  function counts() {
    const all = doneNodes(), d = all.filter(x => x.g.trim()), n = d.reduce((s, x) => s + x.t.length, 0), e = all.length - d.length;
    $("n-done").textContent = done; $("n-total").textContent = total;
    $("n-send").textContent = n ? `(${n})` : "";
    $("submit").disabled = !n;
    $("to-empty").hidden = !e; $("n-empty").textContent = e;
  }

  // the next group (after the one in view) that is ticked as done but has no character
  function jumpEmpty() {
    const els = [...document.querySelectorAll(".sh-node.no-char")]; if (!els.length) return;
    const y = 140, nx = els.find(x => x.getBoundingClientRect().top > y + 5) || els[0];
    nx.scrollIntoView({ block: "start" }); window.scrollBy(0, -y);
    const g = nx.querySelector(".sh-g"); if (g) g.focus({ preventScroll: true });
  }

  // ---------- search (text_search): every place of readings, characters or IDS in this transcription, in a dialog ----------
  async function openSearch(q) {
    const d = $("search"); $("search-q").value = q;
    if (!d.open) d.showModal();
    await runSearch();
  }
  async function runSearch() {
    const q = $("search-q").value.trim(), box = $("search-res");
    if (!q) { box.replaceChildren(); return; }
    box.replaceChildren(el("p", { class: "small" }, t("Searching …", "Đang tìm …")));
    let res;
    try { res = await srpc("text_search", { p_item: item, p_q: q }); }
    catch (e) { box.replaceChildren(el("p", { class: "small text-danger" }, t("Not found: ", "Không tìm được: ") + e.message)); return; }
    box.replaceChildren(...res.map(r => {
      const head = el("h3", { class: "sh-res-head" }, el("span", { class: r.kind === "glyph" ? "sh-res-term han" : "sh-res-term", lang: r.kind === "glyph" ? "vi-Hani" : "vi" }, r.term), " ",
        el("span", { class: "small text-body-secondary" }, r.error ? t("only for the owner", "chỉ dành cho chủ sở hữu") : `${r.n} ${t(r.n === 1 ? "place" : "places", "chỗ")}${r.n > r.hits.length ? ` (${t("the first", "đầu tiên")} ${r.hits.length})` : ""}`));
      const list = el("ol", { class: "sh-res-list" });
      for (const h of r.hits) {
        const line = el("span", { class: "sh-res-line" });
        h.ctx.forEach((c, x) => {
          const hit = x >= h.i && x < h.i + h.k;
          // the character as cut from the scan (the owner: the token id is given), its reading below; the entered character only as a tooltip
          let im = null;
          if (c[2] != null && info.has(c[2])) { im = el("img", { class: "sh-res-img", alt: "", title: c[1] || "" }); thumbInto(im, c[2]); }
          line.append(el("span", { class: "sh-res-tok" + (hit ? " hit" : "") }, im, el("span", { class: "sh-res-q", lang: "vi" }, c[0] || "·")));
        });
        list.append(el("li", {}, el("a", { href: `/chunom/reader/?work=${encodeURIComponent(entry.work)}&item=${encodeURIComponent(entry.item)}#p=${h.p + offset}`, target: "_blank", class: "sh-res-where small" }, `${t("p.", "tr.")} ${h.p} · ${t("l.", "d.")} ${h.l}`), line));
      }
      return el("section", { class: "sh-res" }, head, r.hits.length ? list : null);
    }));
  }

  // ---------- sending ----------
  async function submit() {
    const all = doneNodes(), d = all.filter(n => n.g.trim()), empty = all.length - d.length;
    const n = d.reduce((s, x) => s + x.t.length, 0);
    // a group ticked as done without a character stays (framed in red, "Next without character" jumps there); the others can be sent all the same
    if (!d.length) { jumpEmpty(); alert(RD ? t("The groups ticked as done have no reading yet: type it in first.", "Các nhóm đã đánh dấu xong chưa có âm đọc: hãy nhập âm trước.") : t("The groups ticked as done have no character yet: type it in first.", "Các nhóm đã đánh dấu xong chưa có chữ: hãy nhập chữ trước.")); return; }
    if (!confirm((RD ? t(`Send ${d.length} group(s) with ${n} readings? They get their reading and count as confirmed.`, `Gửi ${d.length} nhóm với ${n} âm đọc? Các chữ này được gán âm đọc và tính là đã xác nhận âm.`)
        : t(`Send ${d.length} group(s) with ${n} characters? They get their character and count as confirmed by shape.`, `Gửi ${d.length} nhóm với ${n} chữ? Các chữ này được gán chữ và tính là đã xác nhận tự dạng.`))
      + (empty ? "\n\n" + (RD ? t(`${empty} group(s) ticked as done have no reading yet and stay (framed in red).`, `${empty} nhóm đã đánh dấu xong nhưng chưa có âm đọc sẽ được giữ lại (viền đỏ).`) : t(`${empty} group(s) ticked as done have no character yet and stay (framed in red).`, `${empty} nhóm đã đánh dấu xong nhưng chưa có chữ sẽ được giữ lại (viền đỏ).`)) : ""))) return;
    const groups = d.map(x => [x.g.trim(), x.m.trim() || null, x.t.slice()]);
    const sent = new Set([].concat(...groups.map(x => x[2])));
    // what is left: the sent groups are emptied (a subgroup's own subgroups move up), their ticks go
    const next = JSON.parse(JSON.stringify(draft));
    for (const key of order) {
      walk(next.trees[key], x => { if (x.d && x.t.length && x.g.trim()) { x.t = []; x.d = false; x.g = ""; x.m = ""; } });
      prune(next.trees[key]);
    }
    next.marks = next.marks.filter(id => !sent.has(id));
    $("submit").disabled = true;
    try {
      clearTimeout(saveTimer);
      const k = await srpc(`text_${KIND}_submit`, { p_item: item, p_groups: groups, p_state: next });
      draft = next; undo.length = 0; $("undo").disabled = true; done += k;
      for (const key of order) server.set(key, server.get(key).filter(id => !sent.has(id)));
      order = order.filter(key => server.get(key).length);
      for (const key of Object.keys(draft.trees)) if (!order.includes(key)) delete draft.trees[key];
      try { localStorage.setItem(localKey(), JSON.stringify(draft)); } catch {}
      $("save-state").textContent = RD ? t(`Sent: ${k} readings`, `Đã gửi: ${k} âm đọc`) : t(`Sent: ${k} characters`, `Đã gửi: ${k} chữ`);
      const y = window.scrollY; renderAll(); window.scrollTo(0, y);
    } catch (e) { alert(t("Not sent: ", "Chưa gửi: ") + e.message); counts(); }
  }

  // ---------- start ----------
  function first(x) { return Array.isArray(x) ? x[0] : x; }
  function readCanvases(m) {
    const out = [];
    if (m.sequences) for (const c of (m.sequences[0] || {}).canvases || []) {
      const res = (first(c.images) || {}).resource || {}; const svc = first(res.service) || {};
      out.push({ service: svc["@id"] || svc.id, image: res["@id"] });
    } else for (const c of m.items || []) {
      const body = first((((c.items || [])[0] || {}).items || [])[0]?.body) || {}; const svc = first(body.service) || {};
      out.push({ service: svc.id || svc["@id"], image: body.id });
    }
    return out;
  }
  async function init() {
    const q = new URLSearchParams(location.search);
    let index;
    try { index = await fetch("/chunom/reader/texts.json").then(r => r.json()); } catch { message(t("The list of texts could not be loaded.", "Không tải được danh sách văn bản.")); return; }
    const asked = q.get("item");
    entry = index.texts.find(x => asked && x.copies[asked] != null) || index.texts.find(x => x.work === q.get("work"));
    if (!entry) { message(t("No such transcription.", "Không có bản phiên âm này.")); return; }
    item = entry.item; offset = entry.copies[entry.item];
    $("work-title").textContent = entry.work.replace(/-/g, " ");
    $("to-reader").href = `/chunom/reader/?work=${encodeURIComponent(entry.work)}&item=${encodeURIComponent(item)}`;
    message(t("Loading …", "Đang tải …"));
    let data;
    try { [data, canvases] = await Promise.all([srpc(`text_${KIND}_owner`, { p_item: item }), fetch(entry.manifest).then(r => r.json()).then(readCanvases)]); }
    catch (e) { message(e.code === "42501" ? t("Only the owner can use this page (signed in on chunom.org).", "Chỉ chủ sở hữu mới dùng được trang này (đăng nhập trên chunom.org).") : t("Could not be loaded: ", "Không tải được: ") + e.message); return; }
    for (const [r, g, toks] of data.groups) {
      const key = r + ":" + g; order.push(key); server.set(key, toks.map(x => x[0]));
      for (const [id, page, box, qn] of toks) info.set(id, { page, box, qn });
    }
    // every token of the transcription is cut (not only those in the groups): the search shows the places as cut characters
    for (const [id, page, box] of data.cut || []) { if (!info.has(id)) info.set(id, { page, box, qn: null }); }
    for (const [id, v] of info) { if (!byPage.has(v.page)) byPage.set(v.page, []); byPage.get(v.page).push(id); }
    done = data.done; total = data.total;
    draft = data.draft && data.draft.trees ? data.draft : { v: 1, trees: {}, marks: [], seen: [], last: null, at: 0 };
    try { const loc = JSON.parse(localStorage.getItem(localKey())); if (loc && loc.trees && (loc.at || 0) > (draft.at || 0)) { draft = loc; $("save-state").textContent = t("Not saved yet …", "Chưa lưu …"); clearTimeout(saveTimer); saveTimer = setTimeout(save, 500); } } catch {}
    draft.marks ||= []; draft.seen ||= [];
    reconcile();
    message(order.length ? "" : RD ? t("Nothing left to check: every reading is confirmed, or no groups have been made yet.", "Không còn gì để kiểm tra: mọi âm đọc đã được xác nhận, hoặc chưa có nhóm nào.") : t("Nothing left to check: every character is confirmed, or no groups have been made yet.", "Không còn gì để kiểm tra: mọi chữ đã được xác nhận, hoặc chưa có nhóm nào."));
    $("bar").hidden = false; $("help").hidden = false;
    renderAll();
    if (draft.last) { const s = document.querySelector(`.sh-group[data-key="${draft.last}"]`); if (s) s.scrollIntoView({ block: "start" }); }
    $("undo").addEventListener("click", back);
    $("submit").addEventListener("click", submit);
    $("to-empty").addEventListener("click", jumpEmpty);
    $("search-form").addEventListener("submit", e => { e.preventDefault(); runSearch(); });
    $("search-close").addEventListener("click", () => $("search").close());
    $("search").addEventListener("click", e => { if (e.target === $("search")) $("search").close(); });   // a click on the backdrop closes it
    $("search-q").addEventListener("focus", e => loadScript("/chunom/js/ime.js").then(() => { if (typeof VietIme !== "undefined" && !e.target._ime) { e.target._ime = new VietIme(e.target, { defer: true, ids: true, idsResolve: true }); if (document.activeElement === e.target) e.target._ime.refresh(); } }).catch(() => {}), { once: true });
    document.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key === "z" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); back(); } });
    cutAll();
  }
  init();
})();
