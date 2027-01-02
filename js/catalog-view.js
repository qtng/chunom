// One work of the catalogue (the scan viewer) (catalog/view.html?work=…&item=…#p=…): title, the copies or volumes as cards in groups
// (catalog/copies.json: groups, condition, contact sheets; without it by kind and year), the viewer,
// and the source with its licence. Data: /chunom/catalog/catalog.json (built in qtng/chunom-library).
(function () {
  "use strict";
  const DATA = "/chunom/catalog/catalog.json", COPIES = "/chunom/catalog/copies.json", SHEETS = "/chunom-assets/catalog/";
  const $ = id => document.getElementById(id);
  const t = (en, vi) => (window.Lang ? Lang.t(en, vi) : en);

  function el(tag, attrs, ...children) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v; else e.setAttribute(k, v);
    }
    for (const c of children) if (c != null && c !== "") e.append(c);
    return e;
  }
  const link = (href, text) => el("a", { href, target: "_blank", rel: "noopener" }, text);

  const TYPES = {
    "woodblock-print": ["Woodblock print", "Bản in khắc gỗ"],
    "manuscript": ["Manuscript", "Bản viết tay"],
    "lithograph": ["Lithograph", "Bản in thạch bản"],
    "movable-type": ["Movable type", "Bản in chữ rời"],
    "rubbing": ["Rubbing", "Bản dập"],
    "other": ["Not determined yet", "Chưa xác định"],
  };

  const SCRIPTS = {
    "nom": ["Chữ Nôm", "Chữ Nôm"],
    "han-nom": ["Chữ Hán with Nôm parts", "Chữ Hán kèm chữ Nôm"],
    "han": ["Chữ Hán only", "Chỉ chữ Hán"],
    "unknown": ["Not determined yet", "Chưa xác định"],
  };
  const BASIS = {
    "source": ["stated by the source", "theo mô tả của nguồn"],
    "known-work": ["known work", "tác phẩm đã biết"],
    "scan": ["checked on the scan", "đã kiểm tra trên bản quét"],
  };

  // admins (app_metadata.is_admin, as navigation.js reads it) also see the withheld copies; hidden for everyone else
  const isAdmin = () => { try { return (JSON.parse(localStorage.getItem("sb-kfgqhhmdzboszpwsqkxt-auth-token")) || {}).user?.app_metadata?.is_admin === true; } catch { return false; } };
  const WITHHELD = {
    "personal-data": ["Personal data", "Dữ liệu cá nhân"],
    "copyright": ["Copyright", "Bản quyền"],
    "permission-needed": ["Permission needed", "Cần xin phép"],
    "other": ["Rights not clear", "Quyền chưa rõ"],
  };

  let known = { works: {}, copies: {} };   // copies.json
  let work, viewer, item, texts = [];   // texts: the transcriptions of the work (/chunom/reader/texts.json), read in reader/
  let shelf = [];   // the works of the Bookshelf that were transcribed from a copy of this work: [{id, item}] (work.scan of shelf_list)
  let shelfSummary = null;   // of the work of the Bookshelf that copies.json names (shelf)
  async function loadShelf() {
    const key = "sb_publishable_99iUsu3_BQ6mp1TbZUEWlw_iVhDJhPi";
    try {
      const res = await fetch("https://kfgqhhmdzboszpwsqkxt.supabase.co/rest/v1/rpc/shelf_list", { method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: "{}" });
      const all = (await res.json()).works, same = all.find(w => w.id === (known.shelf || {})[work.id]);
      shelfSummary = same ? same.meta.summary : null;
      shelf = all.map(w => ({ id: w.id, scan: String(w.meta.work.scan || "").split("/"), summary: w.meta.summary }))
        .filter(x => x.scan[0] === work.id).map(x => ({ id: x.id, item: x.scan[1], summary: x.summary }));
      shelfLink();
      renderSummary();
    } catch { /* without the Bookshelf the scan is shown all the same */ }
  }
  // what the work is about, as on its page of the Bookshelf (js/shelf-page.js): the beginning, the rest opens with the triangle. The text of the
  // Bookshelf when the work is there (the longest), else the one of the catalogue (copies.json, from the notes)
  let summaryOpen = null;   // chosen by the reader
  function renderSummary() {
    const box = $("summary"), own = [...shelf.map(x => x.summary), shelfSummary].filter(s => s && s.en).sort((a, b) => (b.en + (b.en_more || "")).length - (a.en + (a.en_more || "")).length)[0];
    const s = own || (known.summaries || {})[work.id];
    box.hidden = !s;
    box.onclick = null;
    if (!s) return;
    box.replaceChildren(el("h2", { class: "h6 mb-2" }, t("Summary", "Tóm tắt")),
      el("p", { class: "mb-0" }, t(s.en, s.vi || s.en), " ", el("small", { class: "text-muted", title: t("AI-generated summary", "Bản tóm tắt do AI tạo") }, "[AI]")));
    if (!s.en_more) return;
    const more = el("p", { class: "mt-2 mb-0", id: "summary-more" }, t(s.en_more, s.vi_more || s.en_more));
    const b = el("button", { type: "button", class: "summary-toggle", "aria-controls": "summary-more" }, el("i", { class: "bi" }));
    const set = on => {
      more.hidden = !on;
      b.setAttribute("aria-expanded", on);
      b.setAttribute("aria-label", on ? t("Show less", "Thu gọn") : t("Show more", "Xem thêm"));
      b.firstChild.className = `bi bi-caret-${on ? "up" : "down"}-fill`;
    };
    // as on the Bookshelf (js/shelf.js): open from the start on a wide screen, where only the triangle works; on a phone the whole box is the button
    const wide = matchMedia("(min-width: 992px)");
    box.onclick = e => {
      if (wide.matches ? !e.target.closest(".summary-toggle") : String(getSelection())) return;
      summaryOpen = more.hidden;
      set(summaryOpen);
    };
    set(summaryOpen ?? wide.matches);
    box.append(more, b);
  }
  function shelfLink() {
    $("to-shelf")?.remove();
    const x = item && shelf.find(x => x.item === item.id);
    if (x) ($("to-text") || $("work-authors")).after(el("p", { id: "to-shelf", class: "mt-3 mb-0" },
      el("a", { class: "btn btn-sm btn-pill btn-accent", href: `/chunom/shelf/?w=${x.id}` },
        el("i", { class: "bi bi-book" }), " ", el("span", { "data-vi": "Đọc trên tủ sách" }, "Read on the Bookshelf"))));
  }

  // the link to the reader of the transcription: for a copy with the same scan on the same page (the same query, only the path differs),
  // else, when another copy of the work has one, to that transcription
  function textLink(page) {
    const own = texts.find(x => x.copies[item.id] != null), other = own ? null : texts[0];
    let p = $("to-text");
    if (!own && !other) { if (p) p.hidden = true; return; }
    if (!p) {
      p = el("p", { id: "to-text", class: "mt-3 mb-0" });
      $("work-authors").after(p);
    }
    p.hidden = false;
    const a = own
      ? el("a", { class: "btn btn-sm btn-pill btn-accent", href: `/chunom/reader/?work=${encodeURIComponent(work.id)}&item=${encodeURIComponent(item.id)}#p=${page}` },
          el("i", { class: "bi bi-book" }), " ", el("span", { "data-vi": "Đọc kèm quốc ngữ" }, "Read with Quốc ngữ"))
      : el("a", { class: "btn btn-sm btn-pill btn-quiet", href: `/chunom/reader/?work=${encodeURIComponent(work.id)}&item=${encodeURIComponent(other.item)}` },
          el("i", { class: "bi bi-book" }), " ", el("span", { "data-vi": "Có bản phiên âm của một bản khác" }, "Transcription of another copy"));
    const tx = own || other;
    p.replaceChildren(a, tx.released ? "" : el("span", { class: "badge-withheld ms-2" }, t("Not released", "Chưa công bố")));
  }

  function titles(w) {
    const main = (w.titles || []).filter(x => (x.type || "main") === "main");
    const qn = main.find(x => x.script === "quoc-ngu") || main.find(x => x.script === "latin-other") || main[0] || {};
    const han = main.find(x => x.script === "han-nom");
    return { qn: qn.text || w.id, han: han ? han.text : "" };
  }

  // what a copy contains (item.content of the catalogue); "original" is the text itself
  const CONTENT = {
    "original": ["Original", "Bản gốc"],
    "edition-with-translation": ["Edition with translation", "Bản in kèm bản dịch"],
    "translation": ["Translation", "Bản dịch"],
    "transcription": ["Quốc ngữ transcription", "Bản phiên âm quốc ngữ"],
    "modern-edition": ["Modern edition", "Bản in hiện đại"],
    "dictionary": ["Dictionary", "Từ điển"],
    "map": ["Map", "Bản đồ"],
  };
  const contentText = i => { const c = CONTENT[i.content || "original"] || CONTENT.original; return t(c[0], c[1]); };

  const hasText = i => texts.some(x => x.copies[i.id] != null);

  const facts = i => known.copies[i.id] || {};
  const CONDITION = {
    "good": ["good condition", "tình trạng tốt"],
    "fair": ["fair condition", "tình trạng khá"],
    "poor": ["poor condition", "tình trạng kém"],
    "heavily damaged": ["heavily damaged", "hư hỏng nặng"],
  };

  // the groups of the copies: as the notes have them (same blocks, copies by hand …); copies in no group, and works without notes,
  // by what they are: prints, manuscripts, others, then translations and later editions
  function groups() {
    const out = [], rest = new Set(work.items.filter(i => !isExtra(i)));
    for (const g of known.works[work.id] || []) {
      const items = g.items.map(id => work.items.find(i => i.id === id)).filter(i => i && !isExtra(i));
      items.forEach(i => rest.delete(i));
      if (items.length) out.push({ label: t(g.label.en, g.label.vi), note: g.note && t(g.note.en, g.note.vi), items });
    }
    const KIND = [
      [i => (i.content || "original") === "original" && ["woodblock-print", "lithograph", "movable-type"].includes(i.physical.type), "Prints", "Bản in"],
      [i => (i.content || "original") === "original" && i.physical.type === "manuscript", "Manuscripts", "Bản viết tay"],
      [i => ["original", "unknown"].includes(i.content || "original"), "Other scans", "Bản quét khác"],
      [() => true, "Translations, transcriptions, later editions", "Bản dịch, phiên âm, bản in sau"],
    ];
    for (const [is, en, vi] of KIND) {
      const items = [...rest].filter(is);
      items.forEach(i => rest.delete(i));
      if (items.length) out.push({ label: t(en, vi), items });
    }
    return out;
  }

  // other scans of the same book stand in the card of the book
  const SOURCES = { "gallica": "Gallica", "internet-archive": "Internet Archive", "columbia": "Columbia", "yale": "Yale", "wikimedia-commons": "Commons", "british-library": "British Library" };
  const scansOf = i => work.items.filter(x => x !== i && facts(x).same_copy_as === i.id);
  const isExtra = i => work.items.some(x => x.id === facts(i).same_copy_as);
  const libraryShort = i => i.digital.source === "internet-archive" && /^Not stated/.test(i.holding.institution) ? "Internet Archive"
    : String(i.holding.institution).split(",")[0].replace(/ \(.*\)$/, "");

  const sheetUrl = (i, large) => `${SHEETS}${encodeURIComponent(i.id)}${large ? "-l" : ""}.webp`;

  function copyCard(i) {
    const others = scansOf(i), all = [i, ...others], pic = all.find(x => facts(x).sheet), f = { ...facts(pic || i), ...facts(i) };
    const s = pic && facts(pic).sheet, c = CONTENT[i.content || "original"], on = all.includes(item);
    const mark = i.holding.shelfmark !== "not stated" ? i.holding.shelfmark : "";
    const pages = s ? s[0] : i.physical.pages, cond = CONDITION[f.condition];
    const date = f.dated ? t(f.dated.en, f.dated.vi) : i.physical.date_earliest || i.physical.date;
    const info = [date, pages && t(`${pages} images`, `${pages} ảnh`), cond && t(cond[0], cond[1])].filter(Boolean).join(" · ");
    // the title as the library states it only where shelfmark and year do not tell the copies apart
    const name = mark || i.physical.date ? "" : String(i.title_on_item || "").slice(0, 70);
    const transcription = c === CONTENT.transcription;
    return el("div", { class: "copy" + (on ? " is-on" : "") },
      s ? el("button", { type: "button", class: "copy-sheet", "data-sheet": pic.id, title: t("All pages", "Tất cả các trang") },
        el("img", { src: sheetUrl(pic), width: s[2], height: s[3], loading: "lazy", alt: "" })) : null,
      el("div", { class: "copy-body" },
        el("button", { type: "button", class: "copy-text", "data-show": i.id, "aria-pressed": String(on) },
          el("span", { class: "copy-name" }, libraryShort(i)),
          mark || name ? el("span", { class: "copy-place" }, mark || name) : null,
          info ? el("span", { class: "copy-info" }, info) : null,
          el("span", { class: "copy-tags" },
            i.withheld ? el("span", { class: "badge-withheld" }, t("Withheld", "Chưa công bố")) : null,
            c && c !== CONTENT.original ? el("span", { class: "badge-script" }, t(c[0], c[1])) : null,
            f.qn && !transcription ? el("span", { class: "badge-script" }, t("With Quốc ngữ", "Có quốc ngữ")) : null,
            all.some(hasText) ? el("span", { class: "badge-script script-nom" }, t("Transcribed", "Đã phiên âm")) : null,
            f.complete === false ? el("span", { class: "badge-script" }, t("Incomplete", "Không đủ")) : null)),
        others.length ? el("span", { class: "copy-scans" }, t(`${all.length} scans:`, `${all.length} bản quét:`), " ",
          ...all.map(x => el("button", { type: "button", "data-show": x.id, "aria-pressed": String(x === item) }, SOURCES[x.digital.source] || x.digital.source_name))) : null));
  }

  const MANY = 4;          // of a longer group only these at first
  const open = new Set();  // the groups opened by the reader
  function renderCopies() {
    const box = $("copies");
    box.hidden = work.items.length < 2 && !facts(work.items[0]).sheet;
    if (box.hidden) return;
    box.replaceChildren(...groups().map((g, k) => {
      const all = open.has(k) || g.items.length <= MANY + 1 || g.items.findIndex(i => i === item || scansOf(i).includes(item)) >= MANY;
      return el("div", { class: "copy-group" },
        el("h2", { class: "h6 mb-0" }, g.label, el("span", { class: "text-secondary fw-normal" }, g.items.length > 1 ? ` (${g.items.length})` : "")),
        g.note ? el("p", { class: "small text-secondary mb-0" }, g.note) : null,
        el("div", { class: "copy-list" }, ...(all ? g.items : g.items.slice(0, MANY)).map(copyCard)),
        all ? null : el("button", { type: "button", class: "btn btn-sm btn-quiet mt-2", "data-open": k }, t(`Show all ${g.items.length}`, `Xem cả ${g.items.length}`)));
    }));
  }

  // on a phone held upright, scrolling with the finger that ends within NEAR px of the viewer brings it exactly below the bar (scroll-margin-top of
  // #viewer). Scrolling on from there is free after LEAVE px, so that what stands below can be read (scroll-snap of CSS pulls back from much farther
  // away and already moves the page as it opens).
  function snap() {
    const NEAR = 80, LEAVE = 24, box = $("viewer"), phone = matchMedia("(max-width: 767.98px) and (orientation: portrait) and (min-height: 480px)");
    const off = () => box.getBoundingClientRect().top - parseFloat(getComputedStyle(box).scrollMarginTop);
    let from = null, touching = false, timer;
    const wait = () => { clearTimeout(timer); if (from !== null && !touching) timer = setTimeout(rest, 140); };
    const rest = () => {
      const start = from, d = off();
      from = null;
      if (!phone.matches || box.hidden || Math.abs(d) < 1 || Math.abs(d) > (Math.abs(start) < 2 ? LEAVE : NEAR)) return;
      if ((window.visualViewport && visualViewport.scale > 1.05) || document.querySelector("dialog[open]") || document.activeElement.matches("input, textarea")) return;
      window.scrollTo({ top: window.scrollY + d, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    };
    addEventListener("touchstart", () => { touching = true; clearTimeout(timer); from = off(); }, { passive: true });
    const end = e => { touching = e.touches.length > 0; wait(); };
    addEventListener("touchend", end, { passive: true });
    addEventListener("touchcancel", end, { passive: true });
    addEventListener("scroll", wait, { passive: true });
  }

  function toViewer(id, page) { showItem(id, page); $("viewer").scrollIntoView({ block: "start", behavior: "smooth" }); }

  // all pages of a copy on one picture; a click on a page goes there
  function overview(i) {
    const [n, cols, , , w, h] = facts(i).sheet, d = $("overview"), rows = Math.ceil(n / cols);
    const img = el("img", { src: sheetUrl(i, true), width: w, height: h, alt: "", style: `min-width:${cols * 46}px;max-width:${w * 1.6}px` });
    img.addEventListener("click", e => {
      const r = img.getBoundingClientRect();
      const p = Math.floor((e.clientY - r.top) / r.height * rows) * cols + Math.floor((e.clientX - r.left) / r.width * cols) + 1;
      if (p > n) return;
      d.close();
      toViewer(i.id, p);
    });
    d.replaceChildren(el("div", { class: "overview-head" },
      el("strong", {}, t(`All ${n} images`, `Tất cả ${n} ảnh`)), el("span", { class: "small text-secondary" }, t("Tap a page to open it", "Chạm vào một trang để mở")),
      el("button", { type: "button", class: "btn-close ms-auto", "aria-label": t("Close", "Đóng") })), el("div", { class: "overview-scroll" }, img));
    d.querySelector(".btn-close").addEventListener("click", () => d.close());
    d.showModal();
  }

  function row(dt, ...dd) {
    return [el("dt", { class: "col-sm-3" }, dt), el("dd", { class: "col-sm-9" }, ...dd)];
  }

  function renderSource() {
    const i = item, lic = i.license || {};
    const typ = TYPES[i.physical.type] || [i.physical.type, i.physical.type];
    const sc = SCRIPTS[work.script || "unknown"] || SCRIPTS.unknown;
    const basis = BASIS[work.script_basis];
    const wr = i.withheld ? (WITHHELD[i.withheld.reason] || WITHHELD.other) : null;
    const dl = el("dl", { class: "row meta mb-0" },
      ...(wr ? row(t("Not published", "Chưa công bố"),
        el("span", { class: "badge-withheld" }, t(wr[0], wr[1])),
        el("span", { class: "d-block text-secondary" }, t("Shown to admins only.", "Chỉ quản trị viên thấy.")),
        el("span", { class: "d-block text-secondary source-text" }, i.withheld.note)) : []),
      ...row(t("Script of the text", "Loại chữ của văn bản"),
        el("span", { class: `badge-script script-${work.script || "unknown"}` }, t(sc[0], sc[1])),
        basis ? el("span", { class: "text-secondary" }, ` (${t(basis[0], basis[1])})`) : null,
        work.script_evidence ? el("span", { class: "d-block text-secondary source-text" }, work.script_evidence) : null),
      ...row(t("Library", "Thư viện"), i.holding.institution + (i.holding.city ? `, ${i.holding.city}` : ""),
        /Maurice Durand/.test(i.holding.institution) ? el("a", { class: "d-block", href: "/chunom/durand/" }, "Maurice Durand →") : null),
      ...row(t("Shelfmark", "Ký hiệu"), i.holding.shelfmark),
      ...(i.physical.date ? row(t("Date of the copy", "Niên đại của bản"), i.physical.date) : []),
      ...row(t("Content of this copy", "Nội dung của bản này"), contentText(i)),
      ...((facts(i).contains || []).length ? row(t("On the Bookshelf", "Trên tủ sách"), ...facts(i).contains.map(x => el("a", { class: "d-block", href: `/chunom/shelf/?w=${x.shelf}` },
        x.images[0] === x.images[1] ? t(`Text from image ${x.images[0]}`, `Văn bản ở ảnh ${x.images[0]}`) : t(`Text from images ${x.images[0]}–${x.images[1]}`, `Văn bản ở ảnh ${x.images[0]}–${x.images[1]}`)))) : []),
      ...row(t("Type", "Loại bản"), t(typ[0], typ[1])),
      ...row(t("Title on the copy", "Tên trên bản"), el("span", { lang: "und" }, i.title_on_item)),
      ...(i.physical.source_description
        ? row(t("Library's description", "Mô tả của thư viện"), el("span", { lang: i.digital.source === "gallica" ? "fr" : null, class: "source-text" }, i.physical.source_description))
        : []),
      ...row(t("Source", "Nguồn"), link(i.digital.source_url, i.digital.source_name || i.digital.source_url)),
      ...row(t("Licence", "Giấy phép"),
        lic.url ? link(lic.url, lic.label || lic.id) : (lic.label || lic.id), " ",
        lic.statement_url ? link(lic.statement_url, t("(terms of the source)", "(điều kiện của nguồn)")) : null,
        lic.commercial_use === false
          ? el("span", { class: "d-block text-secondary" }, t("Free for non-commercial use, with the credit line.", "Dùng tự do cho mục đích phi thương mại, kèm ghi nguồn."))
          : null),
      ...(lic.attribution ? row(t("Credit line", "Ghi nguồn"), el("span", { class: "credit" }, lic.attribution)) : []),
      ...row("IIIF", link(i.digital.iiif_manifest, t("Manifest", "Manifest"))),
    );
    $("source").replaceChildren(el("h2", { class: "h6 mb-3" }, t("Source and licence", "Nguồn và giấy phép")), dl);
  }

  // the place framed on a page: #p=<page>&at=x0,y0,x1,y1 (1/10000 of its width and height); from the popup of a character
  let framed = null;   // { item, page, at }
  function state(page) {
    const p = new URLSearchParams(location.search);
    p.set("work", work.id);
    if (work.items.length > 1) p.set("item", item.id); else p.delete("item");
    const at = framed && framed.item === item.id && framed.page === page ? `&at=${framed.at.join(",")}` : "";
    history.replaceState(null, "", `?${p}${page > 1 || at ? `#p=${page}${at}` : ""}`);
    textLink(page);
  }

  async function showItem(id, page = 1) {
    item = work.items.find(i => i.id === id) || work.items[0];
    renderCopies();
    renderSource();
    state(page);
    shelfLink();
    await viewer.load(item.digital.iiif_manifest, page, framed && framed.item === item.id && framed.page === page ? framed.at : null);
  }

  function renderWork() {
    const { qn, han } = titles(work);
    document.title = `${qn} – ${t("Hán-Nôm scans", "Bản quét Hán Nôm")}`;
    const h1 = $("work-title");
    h1.removeAttribute("data-vi");
    if (han) { h1.textContent = han; h1.setAttribute("lang", "vi-Hani"); $("work-qn").textContent = qn; }
    else { h1.textContent = qn; h1.removeAttribute("lang"); $("work-qn").textContent = ""; }
    $("work-authors").textContent = (work.authors || []).map(a => {
      const life = a.born || a.died ? ` (${a.born || "?"}–${a.died || "?"})` : "";
      return a.name + (a.name_han_nom ? ` ${a.name_han_nom}` : "") + life;
    }).join("; ");
  }

  async function init() {
    viewer = new IIIFViewer($("viewer"), { onPage: n => state(n) });
    snap();
    // the round button of the site (js/navigation.js) leaves while the buttons of the viewer are in the upper part of the screen, where it lies on them
    if (window.IntersectionObserver) new IntersectionObserver(es => document.body.classList.toggle("viewer-in-sight", es[es.length - 1].isIntersecting),
      { rootMargin: "-60px 0px -60% 0px" }).observe($("viewer").querySelector(".iiif-toolbar"));
    const params = new URLSearchParams(location.search);
    let data;
    try {
      const res = await fetch(DATA);
      if (!res.ok) throw new Error(res.status);
      data = await res.json();
    } catch (e) {
      $("work-title").textContent = t("The catalogue could not be loaded.", "Không tải được thư mục.");
      return;
    }
    // works joined or renamed: the old id still opens the work
    const asked = params.get("work"), id = ((data.aliases || {}).works || {})[asked] || asked;
    work = data.works.find(w => w.id === id);
    if (work && !isAdmin()) work.items = work.items.filter(i => !i.withheld);
    if (!work || !work.items.length) {
      $("work-title").textContent = t("This work is not in the catalogue.", "Tác phẩm này không có trong thư mục.");
      $("viewer").hidden = true;
      return;
    }
    try { known = await (await fetch(COPIES)).json(); } catch { /* without it: by kind and year */ }
    // a transcription not released yet: its button only for admins (the reader itself opens with a direct link)
    try { texts = (await (await fetch("/chunom/reader/texts.json")).json()).texts.filter(x => x.work === work.id && (x.released || isAdmin())); } catch { texts = []; }
    // copies with a transcription (readable in the reader) first, so that the first one is shown when no copy is asked for;
    // then originals, editions, translations …; within each, by date
    const rank = Object.keys(CONTENT);
    work.items.sort((a, b) => (hasText(b) - hasText(a)) || (rank.indexOf(a.content || "original") - rank.indexOf(b.content || "original"))
      || ((a.physical.date_earliest || 9999) - (b.physical.date_earliest || 9999)) || a.id.localeCompare(b.id));
    renderWork();
    renderSummary();
    const page = parseInt((location.hash.match(/p=(\d+)/) || [])[1] || "1", 10);
    $("copies").addEventListener("click", e => {
      const b = e.target.closest("button"), d = b ? b.dataset : {};
      if (d.open) { open.add(+d.open); renderCopies(); }
      else if (d.sheet) overview(work.items.find(x => x.id === d.sheet));
      else if (d.show) toViewer(d.show);
    });
    $("overview").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
    document.addEventListener("langchange", () => { renderWork(); renderSummary(); renderCopies(); renderSource(); });
    loadShelf();
    const at = (location.hash.match(/at=(\d+),(\d+),(\d+),(\d+)/) || []).slice(1).map(Number), copy = params.get("item") || work.items[0].id;
    if (at.length) framed = { item: copy, page, at };
    await showItem(copy, page);
    if (at.length) $("viewer").scrollIntoView({ block: "start" });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
