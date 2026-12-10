// The reader: a transcribed manuscript (reader/?work=…&item=…#p=…, the same query as catalog/view.html: a link between the two only swaps the path): every character is cut from the scan of the library
// (one page image, a CSS sprite per character), its reading below it. The Nôm text itself is never sent to the page, only the
// reading and the boxes (Supabase function text_page). A transcription belongs to a copy (item); #p is the canvas number of the copy as in
// the catalogue, so that both pages link to each other on the same page; reader/texts.json says which copies show the same scan and how the writing is freed
// from the paper ("Writing": the ink alone, as a mask in the colour of the theme; "Scan": as on the scan).
(function () {
  "use strict";
  const SB = "https://kfgqhhmdzboszpwsqkxt.supabase.co/rest/v1/rpc/";
  const KEY = "sb_publishable_99iUsu3_BQ6mp1TbZUEWlw_iVhDJhPi";
  const IMG_W = 1200;
  const $ = id => document.getElementById(id);
  const t = (en, vi) => (window.Lang ? Lang.t(en, vi) : en);
  const store = { get() { try { return JSON.parse(localStorage.getItem("texts1")) || {}; } catch { return {}; } },
                  set(o) { try { localStorage.setItem("texts1", JSON.stringify({ ...store.get(), ...o })); } catch {} } };

  let entry, urlItem, urlOffset, ownOffset, canvases = [], catalogItems = [], workTexts = [], p = 1;
  let ink = "clean",   // "clean" (Writing) for everybody; a work can ask for "original" (the scan) with "mode": "scan" in texts.json
       showPage = !!store.get().page;
  const pages = new Map();   // text page -> lines
  // the translations (text_passages_page): a passage is a range of lines (by seq, across pages), shown below its last line; en always, vi where it helps
  let showTrans = store.get().trans !== false;
  const passPages = new Map(); // text page -> {lines: [[line, seq]], passages: [[id, seq_from, seq_to, en, vi, checked]]}
  function passagesOf(n) {
    if (!passPages.has(n)) passPages.set(n, read("text_passages_page", { p_item: entry.item, p_page: n }).catch(() => { passPages.delete(n); return { lines: [], passages: [] }; }));
    return passPages.get(n);
  }
  // the owner (app_metadata.is_owner, checked by the database): the Nôm of every token (text_page_owner), editing (text_token_update)
  const QATT = new URL("../", document.currentScript ? document.currentScript.src : "https://chunom.org/chunom/js/reader.js").href;   // /chunom/: the shared files (vendor/, js/) of chunom.org
  let owner = false, unsureOn = !!store.get().unsure, nomOn = store.get().nom !== false, qsOn = store.get().qscan !== false, cur = null, pop = null;   // nomOn: the owner sees the entered Nôm under each character
  const ownPages = new Map(); // text page -> [{line, cells: [[id, glyph, unsure, note, checked]]}]
  const maybeOwner = () => { try { return JSON.parse(localStorage.getItem("sb-kfgqhhmdzboszpwsqkxt-auth-token"))?.user?.app_metadata?.is_owner === true; } catch { return false; } };
  // one promise per script: a second caller waits for the same load (before, it went on while the script was still loading)
  const scripts = new Map();
  const loadScript = src => {
    if (!scripts.has(src)) scripts.set(src, new Promise((ok, no) => {
      if ([...document.scripts].some(x => x.src === src || x.src === new URL(src, location.href).href)) return ok();
      const e = document.createElement("script"); e.src = src; e.onload = ok; e.onerror = () => { scripts.delete(src); no(new Error("could not load " + src)); }; document.head.append(e);
    }));
    return scripts.get(src);
  };
  let sp = null, spReady = null;
  function connect() {
    spReady ||= (async () => {
      if (typeof supabase === "undefined") await loadScript(QATT + "vendor/supabase/supabase.min.js");
      if (typeof SupabaseService === "undefined") await loadScript(QATT + "js/supabase.js");
      sp = new SupabaseService(); await sp.initQuiet(); return sp;
    })();
    return spReady;
  }
  async function srpc(name, args) {
    await connect();
    const { data, error } = await sp.client.rpc(name, args);
    if (error) throw Object.assign(new Error(error.message || String(error)), { code: error.code });
    return data;
  }
  function ownOf(n) {
    if (!ownPages.has(n)) ownPages.set(n, srpc("text_page_owner", { p_item: entry.item, p_page: n }).catch(e => { ownPages.delete(n); throw e; }));
    return ownPages.get(n);
  }
  // open = still to be done by the owner: unsure, not read yet, or the reading not confirmed (oc[4] = qn_checked: reader/readings.html, a save or "confirm the page"); the old column checked is no longer shown
  const isOpen = oc => !!oc && (!!oc[2] || !oc[1] || !oc[4]);
  const isIds = g => !!g && (/[\u2FF0-\u2FFF\u{16FF1}]/u.test(g) || [...g].length > 1);
  async function drawGlyph(elm, g) {
    elm.textContent = "";
    if (!g) { elm.textContent = "？"; return; }   // the full-width question mark: as wide and tall as a character
    if (!isIds(g)) { elm.textContent = g; return; }
    elm.title = g;
    try { if (typeof IdsRender === "undefined") await loadScript(QATT + "js/ids-render.js"); const r = await IdsRender.draw(g); if (r && r.svg) elm.innerHTML = r.svg; else elm.textContent = g; }
    catch { elm.textContent = g; }
  }
  const cleaned = new Map(); // canvas -> blob URL of the writing alone

  function first(x) { return Array.isArray(x) ? x[0] : x; }
  function readCanvases(m) {
    const out = [];
    if (m.sequences) for (const c of (m.sequences[0] || {}).canvases || []) {
      const res = (first(c.images) || {}).resource || {}; const svc = first(res.service) || {};
      out.push({ service: svc["@id"] || svc.id, image: res["@id"], w: res.width || c.width, h: res.height || c.height });
    } else for (const c of m.items || []) {
      const body = first((((c.items || [])[0] || {}).items || [])[0]?.body) || {}; const svc = first(body.service) || {};
      out.push({ service: svc.id || svc["@id"], image: body.id, w: body.width || c.width, h: body.height || c.height });
    }
    return out;
  }
  const imageUrl = c => c.service ? `${c.service.replace(/\/$/, "")}/full/${IMG_W},/0/default.jpg` : c.image;

  async function rpc(name, args) {
    const r = await fetch(SB + name, { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" }, body: JSON.stringify(args) });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }
  // the owner reads with the own token: items that are not public are given to the owner only
  const read = (name, args) => (owner || maybeOwner()) ? srpc(name, args).catch(() => rpc(name, args)) : rpc(name, args);
  async function linesOf(n) {
    if (!pages.has(n)) pages.set(n, read("text_page", { p_item: entry.item, p_page: n }).catch(e => { pages.delete(n); throw e; }));
    return pages.get(n);
  }

  // the writing alone: transparent paper, the ink as alpha (a mask, drawn in the colour of the theme); Durand's red readings dropped
  function loadImage(src) {
    return new Promise((ok, no) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => ok(im); im.onerror = no; im.src = src; });
  }
  // the scans kept in memory (the last few pages): a new drawing of the same page (after a save) does not fetch the IIIF image again
  const scans = new Map();
  function scanOf(src) {
    if (!scans.has(src)) {
      scans.set(src, loadImage(src).catch(e => { scans.delete(src); throw e; }));
      while (scans.size > 4) scans.delete(scans.keys().next().value);
    }
    return scans.get(src);
  }
  async function cleanUrl(cv) {
    const key = imageUrl(cv);
    if (!cleaned.has(key)) cleaned.set(key, (async () => {
      const im = await scanOf(key);
      const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
      const o = entry.ink || {}, paper = o.paper ?? 190, inkv = o.ink ?? 110, dropRed = o.red === "drop", span = Math.max(1, paper - inkv);
      for (let i = 0; i < a.length; i += 4) {
        const r = a[i], gr = a[i + 1], b = a[i + 2];
        let al;
        if (dropRed && r - gr > 22 && r - b > 12) al = 0;
        else { const y = 0.299 * r + 0.587 * gr + 0.114 * b; al = Math.max(0, Math.min(1, (paper - y) / span)); }
        a[i] = a[i + 1] = a[i + 2] = 0; a[i + 3] = Math.round(al * 255);
      }
      g.putImageData(d, 0, 0);
      const blob = await new Promise(ok => c.toBlob(ok, "image/png"));
      return URL.createObjectURL(blob);
    })().catch(e => { cleaned.delete(key); throw e; }));
    return cleaned.get(key);
  }

  const textPage = () => p - ownOffset;   // p: canvas of the own copy
  const urlPage = () => p - ownOffset + urlOffset;

  function state() {
    const q = new URLSearchParams(location.search);
    q.set("work", entry.work); q.set("item", urlItem);
    history.replaceState(null, "", `?${q}#p=${urlPage()}`);
    // the same page in the catalogue: the copy asked for, else the first matching copy the catalogue has
    const cat = catalogItems.includes(urlItem) ? urlItem : (Object.keys(entry.copies).find(i => catalogItems.includes(i)) || "");
    const cp = p - ownOffset + (entry.copies[cat] ?? ownOffset);
    $("to-catalog").href = $("to-catalog-foot").href = `/chunom/catalog/view.html?work=${encodeURIComponent(entry.work)}${cat ? `&item=${encodeURIComponent(cat)}` : ""}#p=${cp}`;
  }

  function sizes(lines) {
    const hs = [], ws = [];
    for (const l of lines) for (const [, b] of l.cells) if (b) { hs.push(b[3] - b[1]); ws.push(b[2] - b[0]); }
    hs.sort((a, b) => a - b);
    const med = hs[hs.length >> 1] || 500;
    const wide = Math.max(...lines.map(l => l.cells.length), 1);
    const avail = $("text").clientWidth || 320;
    const h = Math.max(22, Math.min(58, Math.floor(avail / wide / 1.12)));
    return { h, med, avail };
  }

  // a reading with the punctuation of the edition (punct_before / punct_after of the token; not on the scan)
  // the text gives the modern spelling where the token has one (qn_modern, e.g. giời → trời); the reading as written is then a footnote
  // (fn: its number on the page, the notes are listed under the text)
  const hasOwnFn = c => !!(c[5] || c[6] || c[7]);
  function writeQn(r, cell, fn) {
    const [qn0, , , pb, pa, qm] = cell;
    const qn = qm || qn0;
    r.textContent = "";
    if (window.Readings && qn) Readings.fill(r, qn); else r.textContent = qn || "·";
    r.classList.toggle("has-fn", !!fn);
    r.classList.toggle("modern", !!qm);
    if (fn) r.append(Object.assign(document.createElement("sup"), { className: "tx-fn", textContent: fn }));
    if (pb) r.prepend(Object.assign(document.createElement("span"), { className: "tx-punct", textContent: pb }));
    if (pa) r.append(Object.assign(document.createElement("span"), { className: "tx-punct", textContent: pa }));
  }
  function note(text) { const m = $("note"); m.textContent = text; m.hidden = !text; }
  function message(text) { const m = $("message"); m.textContent = text; m.hidden = !text; }

  // the waiting picture while a page is prepared: verses of ink blots that are written one after the other (6 and 8 as a lục bát),
  // the step below it; only after 150 ms, so that a page from the cache does not flicker
  let loadStep = null, loadTimer = 0;
  // while a page loads: the text keeps an empty place with a small turning ring and one line in it, sticky in the middle of the screen (so it is
  // seen wherever the page is scrolled to, and never over the toolbar); after 5 s it says that the scans come from the library
  let loaderCard = null;
  function card(step) {
    if (!loaderCard) {
      loaderCard = el("div", { class: "tx-loader", role: "status" }, el("span", { class: "tx-loader-ring", "aria-hidden": "true" }), el("span", { class: "tx-loader-step" }),
        el("span", { class: "tx-loader-hint" }, t("The scans come from the library: this can take a few seconds.", "Bản quét được tải từ thư viện: có thể mất vài giây.")));
    }
    if (step == null) { loaderCard.hidden = true; return; }
    loaderCard.querySelector(".tx-loader-step").textContent = step;
    if (loaderCard.hidden !== false) {
      loaderCard.hidden = false; const h = loaderCard.querySelector(".tx-loader-hint"); h.hidden = true;
      clearTimeout(card.hintTimer); card.hintTimer = setTimeout(() => { if (!loaderCard.hidden) h.hidden = false; }, 5000);
    }
  }
  function loaderEl(step) {
    card(step);
    const wrap = document.createElement("div"); wrap.className = "tx-loading";
    wrap.append(loaderCard);   // in the empty place of the text, sticky: it stays in view while the page is scrolled
    return wrap;
  }
  function loading(step) {
    loadStep = step; const box = $("text");
    if (step == null) { clearTimeout(loadTimer); loadTimer = 0; box.removeAttribute("aria-busy"); box.querySelector(".tx-loading")?.remove(); card(null); return; }
    const l = box.querySelector(".tx-loading");
    if (l) { card(step); return; }
    if (!loadTimer) loadTimer = setTimeout(() => { loadTimer = 0; if (loadStep != null) { box.replaceChildren(loaderEl(loadStep)); box.setAttribute("aria-busy", "true"); } }, 150);
  }

  let shownP = 0;   // the page last drawn
  // a page drawn anew after a save or a confirmation stays where it was: the text is replaced and the scroll position is put back (also after the layout has settled)
  async function keepScroll(fn) {
    const x = scrollX, y = scrollY;
    try { await fn(); } finally { scrollTo(x, y); requestAnimationFrame(() => { scrollTo(x, y); setTimeout(() => scrollTo(x, y), 120); }); }
  }
  async function render() {
    const cv = canvases[p - 1];
    $("reader").querySelector("input").value = urlPage();
    $("reader").querySelector('[data-act="prev"]').disabled = p <= 1;
    $("reader").querySelector('[data-act="next"]').disabled = p >= canvases.length;
    $("reader").querySelector('[data-act="prev-foot"]').disabled = p <= 1;
    $("reader").querySelector('[data-act="next-foot"]').disabled = p >= canvases.length;
    $("foot-page").textContent = urlPage(); $("foot-total").textContent = $("total").textContent;
    state();
    const n = textPage(), box = $("text"), mine = p, again = shownP === p;   // again: the same page drawn anew (after a save): no loader, the text stays until it is replaced
    shownP = p;
    { const src = cv ? imageUrl(cv) : "", im = $("page-img"); if (im.getAttribute("src") !== src) im.src = src; }   // the same scan again (after a save): no reload, the layout does not collapse
    $("boxes").replaceChildren();
    if (!cv) { loading(null); return; }
    if (n < 1 || n > entry.pages) {
      loading(null); box.replaceChildren(); $("page").hidden = false; message(t("This page has no transcription.", "Trang này chưa có bản phiên âm."));
      return;
    }
    $("page").hidden = !showPage;
    message("");
    if (!again) loading(t("Loading the text …", "Đang tải văn bản …"));
    let lines;
    const passP = passagesOf(n);
    try { lines = await linesOf(n); } catch { loading(null); message(t("The text could not be loaded.", "Không tải được văn bản.")); return; }
    if (mine !== p) return;
    let own = null;
    if (owner || maybeOwner()) {
      try { own = await ownOf(n); if (!owner) { owner = true; ownerUi(); } } catch (e) { if (e.code === "42501") { owner = false; ownerUi(); } }
      if (mine !== p) return;
    }
    const pass = await passP;
    if (mine !== p) return;
    closePop();
    cur = { n, lines, own, cv, pass };
    const seqOf = new Map(pass.lines), ends = new Map(pass.passages.map(x => [x[2], x]));
    let mask = null;
    if (!again) loading(t("Loading the scan …", "Đang tải bản quét …"));
    if (ink === "clean") { try { mask = await cleanUrl(cv); } catch { mask = null; } if (mine !== p) return; }
    let scan = null;
    if (!mask || (owner && qsOn && own)) { try { scan = await scanOf(imageUrl(cv)); } catch { /* the cells stay empty, the readings are there */ } if (mine !== p) return; }
    const ratio = cv.h / cv.w, sz = sizes(lines), med = sz.med;
    // the widths in units of h: the usual cell (cf) and each wider character; h shrinks until the longest verse fits the column
    const bwOf = b => (b[2] - b[0]) / (med * ratio);
    let cf = 0;
    for (const l of lines) for (const [, b] of l.cells) if (b) cf = Math.max(cf, bwOf(b));
    cf = Math.min(Math.max(cf, 0.9), 1.08);
    let h = sz.h;
    for (const l of lines) {
      const k = l.cells.reduce((s, [, b]) => s + Math.max(cf, b ? bwOf(b) * 1.04 : 0), 0), gaps = 2 * (l.cells.length - 1) + l.cells.length;
      if (k * h + gaps > sz.avail) h = Math.max(18, Math.floor((sz.avail - gaps) / k));
    }
    const H = h / (med / 10000), W = H / ratio;   // the page image in px so that a character of median height is h px high
    const px = (v, s) => v / 10000 * s;
    const cw = Math.ceil(cf * h);   // the usual width; a wider character gets a wider cell (below)
    let bh = 0;
    for (const l of lines) for (const [, b] of l.cells) if (b) bh = Math.max(bh, px(b[3] - b[1], H));
    const ch = Math.ceil(Math.max(h * 1.12, bh * 1.04));   // the whole box of the tallest character fits
    box.style.setProperty("--cw", cw + "px"); box.style.setProperty("--ch", ch + "px");
    const src = mask || imageUrl(cv);
    const frag = [], notes = [];
    lines.forEach((l, li) => {
      const row = document.createElement("div"); row.className = "tx-verse";
      const seq = seqOf.get(l.line); if (seq) row.dataset.seq = seq;
      l.cells.forEach((cellData, ci) => {
        const b = cellData[1];
        const cell = document.createElement("button"); cell.type = "button"; cell.className = "tx-cell"; cell.dataset.k = `${li}.${ci}`;
        const oc = own && own[li] && own[li].cells[ci];
        if (isOpen(oc)) cell.classList.add("unsure");
        if (oc && !oc[7]) cell.classList.add("shape-open");   // the shape not confirmed yet (reader/shapes.html): apart from "unsure"
        const sp = document.createElement("span"); sp.className = "tx-sp" + (mask ? " ink" : "");
        if (b) {
          const cx = px((b[0] + b[2]) / 2, W), cy = px((b[1] + b[3]) / 2, H);
          const w = Math.max(cw, Math.ceil(px(b[2] - b[0], W) * 1.04));   // never narrower than the box (the red frame of the popover)
          if (w > cw) { cell.style.width = w + "px"; sp.style.width = w + "px"; }
          const size = `${W}px ${H}px`, pos = `${-(cx - w / 2)}px ${-(cy - ch / 2)}px`;
          if (mask) Object.assign(sp.style, { webkitMaskImage: `url("${src}")`, maskImage: `url("${src}")`, webkitMaskSize: size, maskSize: size, webkitMaskPosition: pos, maskPosition: pos });
          else if (scan && !mask) {   // the scan: each character drawn once into a small canvas of its own (a background of the whole page, scaled up, was decoded anew while scrolling on phones)
            const dpr = Math.min(2, window.devicePixelRatio || 1), k = scan.naturalWidth / W, c = document.createElement("canvas");
            c.width = Math.round(w * dpr); c.height = Math.round(ch * dpr); c.className = "tx-sp-c";
            c.getContext("2d").drawImage(scan, (cx - w / 2) * k, (cy - ch / 2) * k, w * k, ch * k, 0, 0, c.width, c.height);
            sp.append(c);
          }
          const ov = document.createElement("span"); ov.className = "tx-box"; ov.dataset.k = cell.dataset.k;
          Object.assign(ov.style, { left: b[0] / 100 + "%", top: b[1] / 100 + "%", width: (b[2] - b[0]) / 100 + "%", height: (b[3] - b[1]) / 100 + "%" });
          $("boxes").append(ov);
        }
        const r = document.createElement("span"); r.className = "tx-qn";
        // a footnote: the reading as written (where the text gives the modern one), "A corresponds to B" where a usual form is entered (the
        // character as written is given out only there) and the note of the token; public (text_page cells [6] note, [7] usual form, [8] as written)
        const fnote = { k: `${li}.${ci}`, qn: cellData[0], qm: cellData[5], gm: cellData[7], g: cellData[8] || (oc && hasOwnFn(cellData) ? oc[1] : null), nt: cellData[6] };
        const hasFn = !!(fnote.qm || fnote.gm || fnote.nt);
        if (hasFn) notes.push(fnote);
        writeQn(r, cellData, hasFn ? notes.length : 0);
        cell.append(sp);
        if (owner && nomOn && own) {   // the character entered for it (an IDS drawn), "?" while it is open
          const nm = document.createElement("span"); nm.className = "tx-nom" + (oc && oc[1] ? "" : " open") + (oc && !oc[7] ? " todo" : ""); nm.lang = "vi-Hani";
          // the form of the copy large (it is what the owner checks against the scan), the usual form small beside it
          const main = document.createElement("span"); nm.append(main); drawGlyph(main, oc && oc[1]); cell.append(nm);
          if (oc && oc[6]) { const w = document.createElement("sup"); w.className = "tx-nom-w"; w.title = t("Usual form", "Tự dạng thông dụng"); nm.append(w); drawGlyph(w, oc[6]); }
        }
        const qb = cellData[2];
        if (owner && qsOn && own && scan && qb) {   // the owner: the reading as written on the scan, to compare with the transcription below it
          const k = scan.naturalWidth / W, bw = px(qb[2] - qb[0], W), bh2 = px(qb[3] - qb[1], H);
          const cwid = parseFloat(cell.style.width) || cw, f = Math.min(1, 1.3 * cwid / bw, (ch * .6) / bh2), dpr = Math.min(2, window.devicePixelRatio || 1);
          const c = document.createElement("canvas"); c.className = "tx-qs"; c.width = Math.round(bw * f * dpr); c.height = Math.round(bh2 * f * dpr);
          c.style.width = Math.round(bw * f) + "px"; c.style.height = Math.round(bh2 * f) + "px";
          c.getContext("2d").drawImage(scan, px(qb[0], W) * k, px(qb[1], H) * k, bw * k, bh2 * k, 0, 0, c.width, c.height);
          if (bw * f > cwid) c.style.marginInline = Math.floor((cwid - bw * f) / 2) + "px";   // a little wider than the cell, centred
          cell.append(c);
        }
        cell.append(r);
        row.append(cell);
      });
      frag.push(row);
      if (seq && ends.has(seq)) frag.push(trEl(ends.get(seq)));
    });
    if (pass.passages.some(x => x[3] && !x[5])) frag.push(el("p", { class: "tx-tr-note small" }, el("i", { class: "bi bi-translate" }), " ",
      el("span", { "data-vi": "Bản dịch là bản nháp do AI viết; ✓ = đã được người kiểm tra." }, "The translations are AI drafts; ✓ = checked by a person.")));
    const glyphEl = g => { const s = el("span", { class: "tx-note-g", lang: "vi-Hani" }); drawGlyph(s, g); return s; };
    const sep = () => el("span", { class: "text-body-secondary" }, "; ");
    if (notes.length) frag.push(el("ol", { class: "tx-notes small", "aria-label": t("Notes", "Chú thích") },
      ...notes.map(x => {
        // always the same form: the character as written first, then the parts separated by "; " (A corresponds to B; giăng, today trăng; note)
        const parts = [];
        if (x.gm) parts.push([el("span", { class: "text-body-secondary" }, t("corresponds to ", "tương ứng với ")), glyphEl(x.gm)]);
        if (x.qm) parts.push([el("span", { lang: "vi" }, x.qn), el("span", { class: "text-body-secondary" }, t(", today ", ", ngày nay ")), el("span", { lang: "vi" }, x.qm)]);
        if (x.nt) parts.push([el("span", {}, x.nt)]);
        const head = x.g ? [glyphEl(x.g), " "] : [];
        return el("li", { "data-k": x.k }, ...head, ...parts.flatMap((q, i) => i ? [sep(), ...q] : q));
      })));
    loading(null);
    box.replaceChildren(...frag);
    updateCount();
    // the next page in advance: its text, translations, the owner's data and the scan (cleanUrl keeps the scan too), so that turning the page waits for nothing
    if (n < entry.pages) {
      linesOf(n + 1).catch(() => {}); passagesOf(n + 1);
      if (owner) ownOf(n + 1).catch(() => {});
      const nx = canvases[p];
      if (nx) { if (ink === "clean") cleanUrl(nx).catch(() => {}); else scanOf(imageUrl(nx)).catch(() => {}); }
    }
  }

  // ---------- the translations: one passage below its last line; the owner edits it in place (texts, checked, split, join) ----------
  function trEl(ps) {
    const [id, a, b, en, vi, ok] = ps;
    // in Vietnamese the explanation (where there is one) above the English, else the English alone
    const useVi = window.Lang && Lang.current === "vi" && vi;
    const d = el("div", { class: "tx-tr" + (owner ? " editable" : ""), "data-id": id, "data-from": a, "data-to": b, tabindex: owner ? "0" : null });
    if (useVi) d.append(el("p", { lang: "vi", class: "tx-tr-vi" }, vi));
    const txt = el("p", { lang: "en" }, en || "…");
    if (ok) txt.append(el("span", { class: "tx-tr-ok", title: t("Checked by a person", "Đã được người kiểm tra") }, " ✓"));
    d.append(txt);
    return d;
  }
  function markPassage(d, on) {
    const a = +d.dataset.from, b = +d.dataset.to;
    $("text").querySelectorAll(".tx-verse[data-seq]").forEach(r => { const s = +r.dataset.seq; if (s >= a && s <= b) r.classList.toggle("tx-pass-on", on); });
  }
  function editPassage(d) {
    if (!owner || !cur || d.querySelector("form")) return;
    const ps = cur.pass.passages.find(x => x[0] === +d.dataset.id); if (!ps) return;
    const [id, a, b, en, vi, ok] = ps, n = cur.n;
    const ten = el("textarea", { class: "form-control form-control-sm", rows: "2", lang: "en" }); ten.value = en || "";
    const tvi = el("textarea", { class: "form-control form-control-sm", rows: "2", lang: "vi", placeholder: t("Only where it helps (old words, allusions)", "Chỉ khi cần (từ cổ, điển tích)") }); tvi.value = vi || "";
    const chk = el("input", { type: "checkbox", class: "form-check-input", id: "tr-ok" }); chk.checked = ok;
    const err = el("p", { class: "small text-danger mb-0", hidden: "" });
    const lineOf = new Map(cur.pass.lines.map(([l, s]) => [s, l]));
    const sel = el("select", { class: "form-select form-select-sm tx-tr-split", "aria-label": t("Split before the verse", "Tách trước câu") },
      el("option", { value: "" }, t("Split before …", "Tách trước …")));
    for (let s = a + 1; s <= b; s++) sel.append(el("option", { value: s }, lineOf.has(s) ? t(`verse ${lineOf.get(s)} of this page`, `câu ${lineOf.get(s)} của trang này`) : t(`verse no. ${s}`, `câu số ${s}`)));
    const run = async f => { err.hidden = true; try { await f(); passPages.delete(n); if (n > 1) passPages.delete(n - 1); passPages.delete(n + 1); render(); } catch (e) { err.textContent = t("Not saved: ", "Chưa lưu: ") + e.message; err.hidden = false; } };
    const f = el("form", { class: "tx-tr-edit" },
      el("label", { class: "form-label small mb-1" }, "English"), ten,
      el("label", { class: "form-label small mb-1 mt-2" }, "Tiếng Việt"), tvi,
      el("div", { class: "d-flex flex-wrap align-items-center gap-2 mt-2" },
        el("div", { class: "form-check mb-0" }, chk, el("label", { class: "form-check-label small", for: "tr-ok" }, t("Checked", "Đã kiểm tra"))),
        b > a ? sel : null,
        el("button", { type: "button", class: "btn btn-sm btn-quiet", onclick: () => run(() => srpc("text_passage_join", { p_id: id })) },
          el("i", { class: "bi bi-arrows-collapse" }), " ", t("Join with the next", "Gộp với đoạn sau")),
        el("span", { class: "ms-auto" }),
        el("button", { type: "button", class: "btn btn-sm btn-quiet", onclick: () => render() }, t("Cancel", "Hủy")),
        el("button", { type: "submit", class: "btn btn-sm btn-pill btn-accent" }, t("Save", "Lưu"))),
      err);
    sel.addEventListener("change", () => { if (sel.value) run(() => srpc("text_passage_split", { p_id: id, p_seq: +sel.value })); });
    f.addEventListener("submit", e => { e.preventDefault(); run(() => srpc("text_passage_save", { p_id: id, p_en: ten.value, p_vi: tvi.value, p_checked: chk.checked })); });
    f.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); render(); } });
    d.replaceChildren(f);
  }

  // ---------- the popover of a token: the place with its context (everybody); for the owner the Nôm, the notes and the editor ----------
  function closePop() { if (pop) { pop.remove(); pop = null; document.querySelectorAll(".tx-cell.pinned, .tx-box.pinned").forEach(x => x.classList.remove("pinned")); } }
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); }
    for (const c of kids) if (c != null && c !== "") e.append(c);
    return e;
  }
  function context(b, qb) {   // the character, its neighbours and the reading written under it, as on the scan
    const w = b[2] - b[0], h = b[3] - b[1], ratio = cur.cv.h / cur.cv.w;
    const x0 = Math.max(0, b[0] - 1.15 * w), x1 = Math.min(10000, b[2] + 1.15 * w);
    const y0 = Math.max(0, b[1] - 0.3 * h), y1 = Math.min(10000, Math.max(b[3], qb ? qb[3] : b[3]) + 0.25 * h);
    let W = 150 * 10000 / ((y1 - y0) * ratio);
    const wide = (x1 - x0) / 10000 * W; if (wide > 300) W *= 300 / wide;
    const H = W * ratio, cw = (x1 - x0) / 10000 * W, chh = (y1 - y0) / 10000 * H;
    const box = el("div", { class: "tx-ctx", title: t("Drag to move; double-click to reset", "Kéo để di chuyển; nhấp đúp để đặt lại") });
    Object.assign(box.style, { width: cw + "px", height: chh + "px", backgroundImage: `url("${imageUrl(cur.cv)}")`, backgroundSize: `${W}px ${H}px` });
    const m = el("span", { class: "tx-ctx-mark" });
    Object.assign(m.style, { width: w / 10000 * W + 4 + "px", height: h / 10000 * H + 4 + "px" });
    box.append(m);
    // the window can be dragged over the page (mouse or finger), within the page; a double click goes back
    const ox0 = -x0 / 10000 * W, oy0 = -y0 / 10000 * H, bx = b[0] / 10000 * W, by = b[1] / 10000 * H;
    let ox = ox0, oy = oy0;
    const set = (x, y) => {
      ox = Math.min(0, Math.max(cw - W, x)); oy = Math.min(0, Math.max(chh - H, y));
      box.style.backgroundPosition = `${ox}px ${oy}px`;
      m.style.left = ox + bx - 2 + "px"; m.style.top = oy + by - 2 + "px";
    };
    set(ox0, oy0);
    let drag = null;
    box.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, ox, oy }; box.setPointerCapture(e.pointerId); box.classList.add("dragging"); e.preventDefault(); });
    box.addEventListener("pointermove", e => { if (drag) set(drag.ox + e.clientX - drag.x, drag.oy + e.clientY - drag.y); });
    const end = () => { drag = null; box.classList.remove("dragging"); };
    box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
    box.addEventListener("dblclick", () => set(ox0, oy0));
    return box;
  }
  function place(cell) {
    const r = cell.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    let top = r.bottom + 6;
    if (top + ph > innerHeight - 8 && r.top - ph - 6 > 8) top = r.top - ph - 6;
    const left = Math.max(8, Math.min(document.documentElement.clientWidth - pw - 8, r.left + r.width / 2 - pw / 2));
    Object.assign(pop.style, { top: top + scrollY + "px", left: left + scrollX + "px" });
  }
  function openPop(cell, edit = false) {
    closePop();
    const [li, ci] = cell.dataset.k.split(".").map(Number);
    const [qn, b, qb, pb, pa] = cur.lines[li].cells[ci];
    const oc = cur.own && cur.own[li] && cur.own[li].cells[ci];
    document.querySelectorAll(`[data-k="${cell.dataset.k}"]`).forEach(x => x.classList.add("pinned"));
    pop = el("div", { class: "tx-pop card-box", role: "dialog", "aria-label": t("Character", "Chữ") });
    pop.dataset.k = cell.dataset.k;
    const head = el("div", { class: "tx-pop-head" }, b ? context(b, qb) : null);
    const qEl = el("div", { class: "tx-pop-qn", lang: "vi" }); writeQn(qEl, cur.lines[li].cells[ci]);
    const info = el("div", { class: "tx-pop-info" }, qEl);
    const qm0 = cur.lines[li].cells[ci][5];
    if (qm0) info.append(el("div", { class: "tx-pop-modern small" }, t(`As written: ${qn}`, `Nguyên văn: ${qn}`)));
    head.append(info);
    pop.append(head);
    if (owner && oc) {
      const g = el("div", { class: "tx-pop-glyph", lang: "vi-Hani" }); drawGlyph(g, oc[6] || oc[1]);
      info.prepend(g);
      if (oc[6]) { const w = el("span", { lang: "vi-Hani" }); drawGlyph(w, oc[1]); info.append(el("div", { class: "tx-pop-modern small" }, t("As written: ", "Nguyên văn: "), w)); }
      if (oc[2]) info.append(el("div", { class: "badge-unsure" }, t("Unsure", "Chưa chắc")));
      if (oc[3]) info.append(el("div", { class: "tx-pop-note small" }, oc[3]));
      if (!edit) pop.append(el("div", { class: "tx-pop-actions" },
        el("button", { type: "button", class: "btn btn-sm btn-quiet", onclick: () => openPop(cell, true), title: t("Edit (E)", "Sửa (E)") }, el("i", { class: "bi bi-pencil" }), " ", t("Edit", "Sửa"))));
      else pop.append(editor(cell, li, ci, qn, oc, pb, pa));
    }
    document.body.append(pop);
    place(cell);
  }
  function editor(cell, li, ci, qn, oc, pb0, pa0) {
    const gIn = el("input", { class: "form-control form-control-sm tx-in-glyph", lang: "vi-Hani", autocomplete: "off", spellcheck: "false", placeholder: t("Character or IDS", "Chữ hoặc IDS") });
    gIn.value = oc[1] || "";
    const prev = el("span", { class: "tx-prev", lang: "vi-Hani" });
    // the usual form of the character where the copy writes another one (as the modern spelling of the reading)
    const gmIn = el("input", { class: "form-control form-control-sm tx-in-glyph", lang: "vi-Hani", autocomplete: "off", spellcheck: "false", placeholder: t("Same as the character", "Giống chữ trên") });
    gmIn.value = oc[6] || "";
    const prevM = el("span", { class: "tx-prev", lang: "vi-Hani" });
    const qIn = el("input", { class: "form-control form-control-sm", lang: "vi", autocomplete: "off", spellcheck: "false", placeholder: t("Reading", "Âm đọc") });
    qIn.value = qn || "";
    const mIn = el("input", { class: "form-control form-control-sm", lang: "vi", autocomplete: "off", spellcheck: "false", placeholder: t("Same as the reading", "Giống âm đọc") });
    mIn.value = cur.lines[li].cells[ci][5] || "";
    const uIn = el("input", { type: "checkbox", class: "form-check-input", id: "tx-unsure-in" }); uIn.checked = !!oc[2];
    const nIn = el("input", { class: "form-control form-control-sm", autocomplete: "off", placeholder: t("Note", "Ghi chú") }); nIn.value = oc[3] || "";
    // the punctuation of the edition before and after the reading: two lists (a value not in them is kept as an extra option)
    const PB = ["", "“", "(", "‘", "[", "«"], PA = ["", ",", ".", "?", "!", ":", ";", "…", "”", ")", "’", "]", "»", ",”", ".”", "?”", "!”", ".)", ",)"];
    const sel = (list, v, label) => {
      const e = el("select", { class: "form-select form-select-sm tx-in-punct", "aria-label": label });
      for (const c of (v && !list.includes(v) ? [...list, v] : list)) e.append(el("option", { value: c }, c || "–"));
      e.value = v || ""; return e;
    };
    const pbIn = sel(PB, pb0, t("Before", "Trước")), paIn = sel(PA, pa0, t("After", "Sau"));
    const forms = el("div", { class: "tx-forms" });
    // the suggestions of the first correction (cands: [[glyph, ids, source], …]): every button puts its text into the field, where the cursor was
    // (or over the selection); if the field was not touched yet, it replaces the content. The buttons never focus the field (no keyboard).
    // two fields take them: the character and its usual form; the buttons write into the one touched last (the character at first)
    const caret = new Map(); let target = gIn;
    for (const f of [gIn, gmIn]) {
      const keep = () => { if (document.activeElement === f) { target = f; caret.set(f, [f.selectionStart, f.selectionEnd]); } };
      for (const ev of ["focus", "select", "keyup", "pointerup", "input"]) f.addEventListener(ev, () => setTimeout(keep));
    }
    const put = s => {
      const f = target, c = caret.get(f);
      if (c) { const [a, b] = c; f.setRangeText(s, a, b, "end"); caret.set(f, [a + s.length, a + s.length]); }
      else { f.value = s; }
      preview();
    };
    const cbtn = (s, cls, title, draw) => {
      const b = el("button", { type: "button", class: "btn btn-sm btn-quiet " + cls, lang: "vi-Hani", title, tabindex: "-1" });
      if (draw) drawGlyph(b, s); else b.textContent = s;
      b.addEventListener("pointerdown", e => e.preventDefault());   // keep the focus where it is
      b.addEventListener("mousedown", e => e.preventDefault());
      b.addEventListener("click", () => put(s));
      return b;
    };
    const cands = el("div", { class: "tx-cands" });
    for (const [g, ids, src] of (oc[5] || [])) {
      if (!g) continue;
      const row = el("div", { class: "tx-cand" }, cbtn(g, "tx-cand-g", src || "", true));
      if (ids && ids !== g) row.append(cbtn(ids, "tx-cand-ids", "IDS", false));
      cands.append(row);
    }
    const err = el("div", { class: "tx-err small", hidden: true });
    let pt; const preview = () => { clearTimeout(pt); pt = setTimeout(() => {
      for (const [f, pv] of [[gIn, prev], [gmIn, prevM]]) { const v = f.value.trim(); if (isIds(v)) drawGlyph(pv, v); else pv.textContent = ""; }
    }, 200); };
    gIn.addEventListener("input", preview); gmIn.addEventListener("input", preview); preview();
    // the forms this reading has elsewhere in the work: one click takes one
    let ft; const loadForms = () => { clearTimeout(ft); ft = setTimeout(async () => {
      forms.replaceChildren(); const q = qIn.value.trim(); if (!q) return;
      try {
        const rows = await srpc("text_forms", { p_item: entry.item, p_qn: q });
        for (const r of rows) { const bt = el("button", { type: "button", class: "btn btn-sm btn-quiet tx-form", lang: "vi-Hani", title: `${r.glyph} ×${r.n}` }); const gg = el("span"); drawGlyph(gg, r.glyph); bt.append(gg, el("small", {}, ` ${r.n}`)); bt.addEventListener("click", () => { gIn.value = r.glyph; preview(); gIn.focus(); }); forms.append(bt); }
      } catch {}
    }, 250); };
    qIn.addEventListener("input", loadForms); loadForms();
    loadScript("/chunom/js/ime.js").then(() => { if (typeof VietIme !== "undefined") { new VietIme(gIn, { defer: true }); new VietIme(gmIn, { defer: true }); } }).catch(() => {});
    const save = async () => {
      err.hidden = true;
      try {
        const r = await srpc("text_token_update", { p_id: oc[0], p_glyph: gIn.value, p_qn: qIn.value, p_unsure: uIn.checked, p_note: nIn.value, p_punct_before: pbIn.value, p_punct_after: paIn.value, p_qn_modern: mIn.value, p_glyph_modern: gmIn.value });
        const [id, g, uns, nt, chk, q, pb, pa, qm, gm] = r;
        cur.own[li].cells[ci] = [id, g, uns, nt, chk, oc[5], gm, g ? "owner" : oc[7]];   // oc[7]: shape_checked; a save confirms the shown character too
        const lc = cur.lines[li].cells[ci]; lc[0] = q; lc[3] = pb; lc[4] = pa; lc[5] = qm; lc[6] = nt; lc[7] = gm; lc[8] = gm || qm || nt ? g : null;
        closePop();   // saved: the popover closes, nothing else opens (the owner, 2026-11-30)
        await keepScroll(render);   // the footnotes are numbered on the page; the page stays where it was
      } catch (e) { err.textContent = t("Not saved: ", "Chưa lưu: ") + e.message; err.hidden = false; }
    };
    const form = el("form", { class: "tx-edit" },
      el("label", { class: "small" }, t("Character (as written)", "Chữ (nguyên văn)")), el("div", { class: "tx-row" }, gIn, prev),
      cands.childElementCount ? cands : null, forms,
      el("label", { class: "small" }, t("Usual form (if different)", "Tự dạng thông dụng (nếu khác)")), el("div", { class: "tx-row" }, gmIn, prevM),
      el("label", { class: "small" }, t("Reading (as written)", "Âm đọc (nguyên văn)")), qIn,
      el("label", { class: "small" }, t("Modern spelling (if different)", "Chính tả ngày nay (nếu khác)")), mIn,
      el("label", { class: "small" }, t("Punctuation (before / after)", "Dấu câu (trước / sau)")), el("div", { class: "tx-row" }, pbIn, el("span", { class: "small text-body-secondary" }, t("reading", "âm đọc")), paIn),
      el("div", { class: "form-check mt-1" }, uIn, el("label", { class: "form-check-label small", for: "tx-unsure-in" }, t("Unsure", "Chưa chắc"))),
      nIn, err,
      el("div", { class: "tx-pop-actions" },
        el("button", { type: "submit", class: "btn btn-sm btn-accent" }, t("Save", "Lưu")),
        el("button", { type: "button", class: "btn btn-sm btn-quiet", onclick: () => openPop(cell) }, t("Cancel", "Hủy"))));
    form.addEventListener("submit", e => { e.preventDefault(); save(); });
    form.addEventListener("keydown", e => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); }
      else if (e.key === "Enter" && e.target !== gIn && e.target !== gmIn && e.target.type !== "checkbox") { e.preventDefault(); save(); }
      else if (e.key === "Enter") { /* in a character field: left to ime.js (choose a candidate) */ }
    });
    return form;
  }
  function step(d) {   // the popover on the previous / next token, across pages
    if (!pop) return;
    const cells = [...document.querySelectorAll("#text .tx-cell")], i = cells.findIndex(c => c.dataset.k === pop.dataset.k);
    const nx = cells[i + d];
    if (nx) { openPop(nx); nx.scrollIntoView({ block: "nearest" }); }
  }
  // the owner: the unsure tokens framed, their number, and a jump to the next one (on later pages too)
  function updateCount() {
    const b = $("reader").querySelector('[data-act="unsure"]'); if (!b) return;
    b.querySelector(".n").textContent = document.querySelectorAll("#text .tx-cell.unsure").length;
  }
  async function nextUnsure() {
    const cells = [...document.querySelectorAll("#text .tx-cell")];
    const from = pop ? cells.findIndex(c => c.dataset.k === pop.dataset.k) : -1;
    const here = cells.slice(from + 1).find(c => c.classList.contains("unsure"));
    if (here) { openPop(here); here.scrollIntoView({ block: "center" }); return; }
    for (let n = cur.n + 1; n <= entry.pages; n++) {
      let own; try { own = await ownOf(n); } catch { return; }
      if (own.some(l => l.cells.some(isOpen))) { await go(n + ownOffset); const c = document.querySelector("#text .tx-cell.unsure"); if (c) { openPop(c); c.scrollIntoView({ block: "center" }); } return; }
    }
  }
  function ownerUi() {
    const r = $("reader");
    r.querySelectorAll(".owner-only").forEach(x => { x.hidden = !owner; });
    $("text").classList.toggle("show-unsure", owner && unsureOn);
    $("text").classList.toggle("owner-view", owner && (nomOn || qsOn));   // the fields of the owner on the page: larger readings, the gestures of the browser
    const b = r.querySelector('[data-act="unsure"]'); if (b) { b.classList.toggle("active", unsureOn); b.setAttribute("aria-pressed", unsureOn); }
    const nb = r.querySelector('[data-act="nom"]'); if (nb) { nb.classList.toggle("active", nomOn); nb.setAttribute("aria-pressed", nomOn); }
    const qsb = r.querySelector('[data-act="qscan"]'); if (qsb) { qsb.classList.toggle("active", qsOn); qsb.setAttribute("aria-pressed", qsOn); }
  }

  function mark(k, on) {
    document.querySelectorAll(`[data-k="${k}"]`).forEach(e => e.classList.toggle("on", on));
  }

  // ---------- swiping on a phone turns the page, as in the viewer of the dictionaries (dict/viewer.js): the text follows the finger (no tilt)
  // around the point where it is held, a pill at the edge shows the target page; released after 80px the old page slides out, the new one in.
  // A finger to the left = the next page. Only a clearly horizontal drag counts, so scrolling stays as it is.
  function swipe(reader, box) {
    const COMMIT = 80, DAMP = .6, TILT = 0;   // no tilt (the owner)
    const quiet = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hint = side => { const h = el("div", { class: `tx-swipe tx-swipe-${side}`, "aria-hidden": "true" }, el("i", { class: `bi bi-chevron-${side === "prev" ? "left" : "right"}` }), el("span")); document.body.append(h); return h; };
    const hints = { prev: hint("prev"), next: hint("next") };
    let drag = null, busy = false;
    const valid = t => t >= 1 && t <= canvases.length;
    const clearHints = () => Object.values(hints).forEach(h => { h.style.opacity = 0; h.classList.remove("is-ready"); });
    const move = dx => {
      const target = p + (dx < 0 ? 1 : -1), ok = valid(target);
      const tilt = quiet() ? 0 : Math.max(-TILT, Math.min(TILT, dx / box.clientWidth * TILT * (ok ? 1 : .3)));
      box.style.transition = "none"; box.style.transform = `translateX(${dx * (ok ? DAMP : .2)}px) rotate(${tilt}deg)`;
      for (const [h, side] of [[hints.prev, 1], [hints.next, -1]]) {
        const on = ok && dx * side > 0;
        h.style.opacity = on ? Math.min(1, Math.abs(dx) / COMMIT) : 0;
        h.classList.toggle("is-ready", on && Math.abs(dx) >= COMMIT);
        if (on) h.lastChild.textContent = `${t("p.", "tr.")} ${target - ownOffset + urlOffset}`;
      }
    };
    const back = () => { box.style.transition = "transform .25s ease-out"; box.style.transform = ""; };
    const turnTo = async dir => {
      busy = true;
      const w = box.clientWidth;
      if (!quiet()) {
        box.style.transition = "transform .26s ease-in, opacity .26s ease-in";
        box.style.transform = `translateX(${-dir * w * .6}px) rotate(${-dir * TILT}deg)`; box.style.opacity = "0";
        await new Promise(r => setTimeout(r, 260));
      }
      // the turn ends with a blank page that says it is loading: it slides in at once, the text of the page takes its place when it is there (a slow IIIF server)
      box.replaceChildren(loaderEl(t("Loading the text …", "Đang tải văn bản …"))); box.setAttribute("aria-busy", "true");
      box.style.transition = "none"; box.style.transform = `translateX(${dir * w * .35}px) rotate(${dir * TILT / 2}deg)`; box.style.opacity = "0";
      box.offsetWidth;
      box.style.transition = quiet() ? "none" : "transform .28s ease-out, opacity .28s ease-out";
      box.style.transform = ""; box.style.opacity = "";
      go(p + dir);   // not awaited: one may turn on while this page is still loading
      setTimeout(() => { box.style.transition = ""; busy = false; }, quiet() ? 0 : 300);
    };
    box.addEventListener("touchstart", e => {
      drag = null;
      if (busy || e.touches.length !== 1 || (window.visualViewport && visualViewport.scale > 1.15)) return;
      if ($("text").classList.contains("owner-view")) return;   // the owner at work: the browser zooms and moves the page, no turning by swiping
      const tt = e.touches[0], r = box.getBoundingClientRect();
      drag = { x: tt.clientX, y: tt.clientY, dx: 0, h: null };
      box.style.transformOrigin = `${tt.clientX - r.left}px ${tt.clientY - r.top}px`;
    }, { passive: true });
    box.addEventListener("touchmove", e => {
      if (!drag) return;
      if (e.touches.length !== 1) { drag = null; clearHints(); back(); return; }
      const dx = e.touches[0].clientX - drag.x, dy = e.touches[0].clientY - drag.y;
      if (drag.h == null && Math.hypot(dx, dy) > 10) drag.h = Math.abs(dx) > Math.abs(dy) * 1.5;
      if (!drag.h) return;
      drag.dx = dx; move(dx);
    }, { passive: true });
    const end = cancelled => {
      if (!drag) return;
      const { dx, h } = drag; drag = null;
      if (!h) return;
      clearHints();
      const dir = dx < 0 ? 1 : -1;
      if (!cancelled && Math.abs(dx) >= COMMIT && valid(p + dir)) turnTo(dir); else back();
    };
    box.addEventListener("touchend", () => end(false), { passive: true });
    box.addEventListener("touchcancel", () => end(true), { passive: true });
  }

  function go(np) { np = Math.max(1, Math.min(canvases.length, np)); if (np !== p) { p = np; return render(); } }

  async function init() {
    const q = new URLSearchParams(location.search);
    let index, catalog;   // reader/texts.json, catalog/catalog.json
    try { [index, catalog] = await Promise.all([fetch("/chunom/reader/texts.json").then(r => r.json()), fetch("/chunom/catalog/catalog.json").then(r => r.json()).catch(() => null)]); }
    catch { $("work-title").textContent = t("The list of texts could not be loaded.", "Không tải được danh sách văn bản."); return; }
    // the transcription: of the copy asked for (or a copy with the same scan), else of the work (the first, a choice when there are several)
    const asked = q.get("item");
    entry = index.texts.find(x => asked && x.copies[asked] != null);
    const wk = entry ? entry.work : q.get("work");
    workTexts = index.texts.filter(x => x.work === wk);
    if (!entry) entry = workTexts[0];
    if (entry && entry.mode === "scan") ink = "original";
    const work = catalog && catalog.works.find(w => w.id === wk);
    catalogItems = work ? work.items.filter(i => !i.withheld).map(i => i.id) : [];   // withheld copies (admins only in the catalogue) are not linked
    if (!entry) {
      const h = $("work-title"); h.removeAttribute("data-vi");
      h.textContent = t("This copy has no transcription yet.", "Bản này chưa có bản phiên âm."); $("reader").hidden = true;
      if (wk) $("to-catalog").href = $("to-catalog-foot").href = `/chunom/catalog/view.html?work=${encodeURIComponent(wk)}${asked ? `&item=${encodeURIComponent(asked)}` : ""}${location.hash}`;
      return;
    }
    if (!entry.released) note(t("Not released yet: this transcription is still being checked and is not shown in the catalogue or the Bookshelf.", "Chưa công bố: bản phiên âm này đang được kiểm tra và chưa hiện trong thư mục và tủ sách."));
    if (asked && entry.copies[asked] == null) note(t("The copy asked for has no transcription; this is the transcription of another copy.", "Bản được chọn chưa có bản phiên âm; đây là bản phiên âm của một bản khác."));
    if (workTexts.length > 1) {   // several copies of the work have a transcription: choose one (as the copies in the catalogue)
      const sel = $("copy-select");
      const label = x => { const it = work && work.items.find(i => x.copies[i.id] != null && !i.withheld);
        return it ? `${String(it.holding.institution).split(",")[0]}${it.holding.shelfmark && it.holding.shelfmark !== "not stated" ? " – " + it.holding.shelfmark : ""}` : x.item; };
      sel.replaceChildren(...workTexts.map(x => { const o = document.createElement("option"); o.value = x.item; o.textContent = label(x); return o; }));
      sel.value = entry.item; $("copies").hidden = false;
      sel.addEventListener("change", () => { location.search = `?work=${encodeURIComponent(wk)}&item=${encodeURIComponent(sel.value)}`; });
    }
    const main = work ? (work.titles || []).filter(x => (x.type || "main") === "main") : [];
    const qn = (main.find(x => x.script === "quoc-ngu") || {}).text || entry.work, han = (main.find(x => x.script === "han-nom") || {}).text;
    const h1 = $("work-title"); h1.removeAttribute("data-vi");
    if (han) { h1.textContent = han; h1.setAttribute("lang", "vi-Hani"); $("work-qn").textContent = qn; } else h1.textContent = qn;
    // the writer; Maurice Durand links to the page of his collection
    const by = el("span", { "data-vi": "Bản chép tay của" }, "Copied by");
    $("work-writer").replaceChildren(...(entry.writer ? [by, " ", entry.writer === "Maurice Durand" ? el("a", { href: "/chunom/durand/" }, entry.writer) : entry.writer] : []));
    document.title = `${qn} – ${t("Read", "Đọc")}`;
    // the copy in the address: the one asked for, else the first with the same scan that the catalogue shows, else the own one
    urlItem = entry.copies[asked] != null ? asked : (Object.keys(entry.copies).find(i => catalogItems.includes(i)) || entry.item);
    urlOffset = entry.copies[urlItem]; ownOffset = entry.copies[entry.item];
    $("to-shapes").href = `/chunom/reader/shapes.html?item=${encodeURIComponent(entry.item)}`;   // the owner: the check of the characters by shape
    $("to-readings").href = `/chunom/reader/readings.html?item=${encodeURIComponent(entry.item)}`;   // the owner: the check of the readings
    loading(t("Opening the manuscript …", "Đang mở bản chép tay …"));
    try { canvases = readCanvases(await fetch(entry.manifest).then(r => r.json())); }
    catch { loading(null); message(t("The scan could not be loaded.", "Không tải được bản quét.")); return; }
    $("total").textContent = canvases.length;
    const hp = parseInt((location.hash.match(/p=(\d+)/) || [])[1] || "", 10);
    p = Math.max(1, Math.min(canvases.length, Number.isFinite(hp) ? hp - urlOffset + ownOffset : ownOffset + 1));
    // on entering: a page without transcription (the cover, the pages after the text) opens the next page with text (else the last one)
    if (p - ownOffset < 1) p = ownOffset + 1; else if (p - ownOffset > entry.pages) p = ownOffset + entry.pages;
    p = Math.max(1, Math.min(canvases.length, p));

    const reader = $("reader");
    reader.querySelector('[data-act="prev"]').addEventListener("click", () => go(p - 1));
    reader.querySelector('[data-act="next"]').addEventListener("click", () => go(p + 1));
    // below the text: turn the page and go back up to its beginning
    const turn = d => { const before = p; go(p + d); if (p !== before) reader.scrollIntoView({ block: "start" }); };
    reader.querySelector('[data-act="prev-foot"]').addEventListener("click", () => turn(-1));
    reader.querySelector('[data-act="next-foot"]').addEventListener("click", () => turn(1));
    swipe(reader, $("text"));
    reader.querySelector("input").addEventListener("change", e => go(parseInt(e.target.value, 10) - urlOffset + ownOffset || p));
    const pb = reader.querySelector('[data-act="page"]');
    const setPage = () => { pb.setAttribute("aria-pressed", showPage); pb.classList.toggle("active", showPage); reader.classList.toggle("with-page", showPage); };
    pb.addEventListener("click", () => { showPage = !showPage; store.set({ page: showPage }); setPage(); render(); });
    setPage();
    const text = $("text");
    const tb = reader.querySelector('[data-act="trans"]');
    const setTrans = () => { tb.setAttribute("aria-pressed", showTrans); tb.classList.toggle("active", showTrans); text.classList.toggle("no-trans", !showTrans); };
    tb.addEventListener("click", () => { showTrans = !showTrans; store.set({ trans: showTrans }); setTrans(); });
    setTrans();
    text.addEventListener("mouseover", e => { const d = e.target.closest(".tx-tr"); if (d && !d.contains(e.relatedTarget)) markPassage(d, true); });
    text.addEventListener("mouseout", e => { const d = e.target.closest(".tx-tr"); if (d && !d.contains(e.relatedTarget)) markPassage(d, false); });
    text.addEventListener("click", e => { const d = e.target.closest(".tx-tr.editable"); if (d && !e.target.closest("form")) editPassage(d); });
    text.addEventListener("keydown", e => { const d = e.target.closest?.(".tx-tr.editable"); if (d && e.target === d && e.key === "Enter") { e.preventDefault(); editPassage(d); } });
    text.addEventListener("mouseover", e => { const c = e.target.closest(".tx-cell"); if (c) mark(c.dataset.k, true); });
    text.addEventListener("mouseout", e => { const c = e.target.closest(".tx-cell"); if (c) mark(c.dataset.k, false); });
    text.addEventListener("click", e => {
      const c = e.target.closest(".tx-cell"); if (!c || !cur) return;
      if (pop && pop.dataset.k === c.dataset.k) closePop(); else openPop(c);
    });
    // a click outside closes the popover, but only one that also began outside it: the candidates of ime.js (.vietime) are outside the popover
    // and are gone before the click arrives, which then lands on the page below
    let downOut = false;
    const outside = x => !!pop && x instanceof Element && document.contains(x) && !pop.contains(x) && !x.closest(".tx-cell, .vietime");
    document.addEventListener("pointerdown", e => { downOut = outside(e.target); }, true);
    // the editor is closed only on purpose (Save, Cancel, Esc, another character): a keyboard on the phone (handwriting, its candidates) can
    // send events that look like a tap elsewhere
    document.addEventListener("click", e => { if (downOut && outside(e.target) && !pop.querySelector("form")) closePop(); downOut = false; });
    reader.querySelector('[data-act="unsure"]').addEventListener("click", () => { unsureOn = !unsureOn; store.set({ unsure: unsureOn }); ownerUi(); });
    reader.querySelector('[data-act="next-unsure"]').addEventListener("click", e => { e.stopPropagation(); nextUnsure(); });
    reader.querySelector('[data-act="nom"]').addEventListener("click", () => { nomOn = !nomOn; store.set({ nom: nomOn }); ownerUi(); render(); });
    reader.querySelector('[data-act="confirm-page"]').addEventListener("click", async e => {
      e.stopPropagation(); if (!cur) return;
      // only what is shown is confirmed: the readings (as written on the scan) when they are shown, the entered Nôm when it is shown
      if (!qsOn && !nomOn) { alert(t("Show the Nôm or the readings first: only what is shown is confirmed.", "Hãy hiện chữ Nôm hoặc âm đọc trước: chỉ những gì đang hiện mới được xác nhận.")); return; }
      const n = cur.n, open = (cur.own || []).reduce((s, l) => s + l.cells.filter(c => c[1] && !c[2] && ((qsOn && !c[4]) || (nomOn && !c[7]))).length, 0);
      if (!open) { alert(t("Nothing to confirm on this page.", "Trang này không còn gì để xác nhận.")); return; }
      const what = qsOn && nomOn ? t("characters and readings", "chữ và âm đọc") : nomOn ? t("characters", "chữ") : t("readings", "âm đọc");
      if (!confirm(t(`Confirm the shown ${what} of ${open} places on this page? Places without a character and the unsure ones stay open.`,
                     `Xác nhận ${what} đang hiện của ${open} vị trí trên trang này? Các chữ chưa có và các chữ chưa chắc vẫn để mở.`))) return;
      try { await srpc("text_page_confirm", { p_item: entry.item, p_page: n, p_qn: qsOn, p_shape: nomOn }); }
      catch (err) { alert(t("Not saved: ", "Chưa lưu: ") + err.message); return; }
      ownPages.delete(n); closePop(); await keepScroll(render);
    });
    reader.querySelector('[data-act="qscan"]').addEventListener("click", () => { qsOn = !qsOn; store.set({ qscan: qsOn }); ownerUi(); render(); });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && pop) { const k = pop.dataset.k; closePop(); document.querySelector(`.tx-cell[data-k="${k}"]`)?.focus(); return; }
      if (e.target.closest("input, textarea, select")) return;
      if (pop) {
        if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
        else if ((e.key === "e" || e.key === "E") && owner) { e.preventDefault(); const c = document.querySelector(`.tx-cell[data-k="${pop.dataset.k}"]`); if (c) openPop(c, true); }
        return;
      }
      if (e.key === "ArrowLeft") go(p - 1); else if (e.key === "ArrowRight") go(p + 1);
    });
    // the cells are sized to the width of the page: a real change of the width (turning the phone) lays the page out again. The layout width
    // (clientWidth) is used: the keyboard of a phone (its height, also a handwriting keyboard that grows while one writes) and zooming do not change it.
    // While the editor is open nothing happens at all: the work in the form would be lost.
    let rw = document.documentElement.clientWidth;
    window.addEventListener("hashchange", () => { const m = location.hash.match(/p=(\d+)/); if (m) go(parseInt(m[1], 10) - urlOffset + ownOffset); });
    let rt; window.addEventListener("resize", () => {
      const w = document.documentElement.clientWidth;
      if (w === rw || (pop && pop.querySelector("form"))) return;
      rw = w; closePop(); clearTimeout(rt); rt = setTimeout(render, 150);
    });
    ownerUi();
    document.addEventListener("readingschange", render);
    document.addEventListener("langchange", render);
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
