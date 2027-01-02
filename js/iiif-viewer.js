// A small IIIF viewer without libraries: reads a IIIF Presentation manifest (version 2 or 3) and shows
// one page at a time, with thumbnails, page number, zoom and panning. The images come from the IIIF Image API
// of the library in the size that is needed (sharper when zooming in). While a page comes from the library (some are slow), its
// thumbnail stands in its place, blurred, with a loading ring; the pages before and after are fetched ahead; on a phone a swipe turns
// the page (while zoomed only from the edge of the page), two fingers zoom the page (not the website), one finger moves the zoomed page, a double tap zooms in and back.
//   const v = new IIIFViewer(sectionElement, { onPage: n => … });
//   await v.load(manifestUrl, startPage);   // pages count from 1
// The markup is in catalog/view.html (data-act buttons, data-role parts).
(function () {
  "use strict";
  const t = (en, vi) => (window.Lang ? Lang.t(en, vi) : en);
  // turning a page is always seen, however fast the library is: the old page leaves, the new one comes in and gets sharp;
  // a loading ring, once shown, stays for RING ms (no flicker)
  const TURN = { button: { out: 130, away: 56, in: 260, from: 56 }, swipe: { out: 180, away: .6, in: 280, from: .3 } }, RING = 400;
  const STEP = 1.5, MAX = 6;   // one press of a button; the widest page, in widths of the stage
  const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

  function first(x) { return Array.isArray(x) ? x[0] : x; }
  function label(l) {
    if (!l) return "";
    if (typeof l === "string") return l;
    if (Array.isArray(l)) return label(l[0]);
    if (l["@value"]) return l["@value"];
    for (const v of Object.values(l)) if (Array.isArray(v) && v.length) return String(v[0]);
    return "";
  }

  // an image service of level 0 (Columbia) has only ready-made files: the whole page with a longest side of 256, 768 or 1280, and tiles of 512
  const level0 = svc => !!svc && /level0/.test(JSON.stringify(svc.profile || ""));
  const LEVEL0_SIZES = [256, 768, 1280], TILE = 512;

  // the pages of a manifest: label, image service (or a plain image), width, height
  function canvases(manifest) {
    const out = [];
    if (manifest.sequences) {   // IIIF 2
      for (const c of (manifest.sequences[0] || {}).canvases || []) {
        const res = (first(c.images) || {}).resource;
        if (!res) continue;
        const svc = first(res.service);
        out.push({ label: label(c.label), service: svc && (svc["@id"] || svc.id), level0: level0(svc), image: res["@id"],
          original: (first(c.rendering) || {})["@id"],
          width: res.width || c.width, height: res.height || c.height });
      }
    } else {                    // IIIF 3
      for (const c of manifest.items || []) {
        const anno = (((c.items || [])[0] || {}).items || [])[0];
        const body = anno && first(anno.body);
        if (!body) continue;
        const svc = first(body.service);
        out.push({ label: label(c.label), service: svc && (svc.id || svc["@id"]), level0: level0(svc), image: body.id,
          original: (first(c.rendering) || {}).id,   // e.g. the original file on Wikimedia Commons
          width: body.width || c.width, height: body.height || c.height });
      }
    }
    return out;
  }

  // Wikimedia Commons has no IIIF image server, but thumbnails in standard widths:
  // …/thumb/a/ab/Name.jpg/960px-Name.jpg, for a page of a PDF …/thumb/a/ab/Name.pdf/page3-960px-Name.pdf.jpg
  const COMMONS_THUMB = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/.+\/)((?:page\d+-|lossy-page\d+-)?)(\d+)px-(.+)$/;
  const COMMONS_WIDTHS = [120, 250, 330, 500, 960, 1280, 1920, 3840];
  function commonsUrl(url, width, max) {
    const m = url && url.match(COMMONS_THUMB);
    if (!m) return null;
    // a thumbnail wider than the original image is refused: stay at or below its width
    // (pages of a PDF/DjVu are rendered at any standard width, so no limit there)
    const allowed = max && !m[2] ? COMMONS_WIDTHS.filter(x => x <= max) : COMMONS_WIDTHS;
    const widths = allowed.length ? allowed : [COMMONS_WIDTHS[0]];
    const w = widths.find(x => x >= width) || widths[widths.length - 1];
    return `${m[1]}${m[2]}${w}px-${m[4]}`;
  }

  function imageUrl(page, width) {
    if (!page.service) return commonsUrl(page.image, width, page.width) || page.image;
    if (page.level0) {
      const long = Math.min(page.width > page.height ? width : width * page.height / page.width, Math.max(page.width, page.height));
      const n = LEVEL0_SIZES.find(x => x >= long * .9);
      if (n || !page.width) return `${page.service.replace(/\/$/, "")}/full/!${n || 1280},${n || 1280}/0/default.jpg`;
      let f = 1;
      while (page.width / (f * 2) >= width * .9) f *= 2;
      return `tiles:${f}`;   // sharper than the whole pages: put together from the tiles, a pixel of them = f pixels of the scan
    }
    const w = page.width ? Math.min(width, page.width) : width;
    return `${page.service.replace(/\/$/, "")}/full/${w},/0/default.jpg`;
  }
  // the page put together from its tiles, as an address of the browser
  async function tiled(page, f) {
    const base = page.service.replace(/\/$/, ""), c = document.createElement("canvas"), step = TILE * f, jobs = [];
    c.width = Math.ceil(page.width / f); c.height = Math.ceil(page.height / f);
    const g = c.getContext("2d");
    for (let y = 0; y < page.height; y += step) for (let x = 0; x < page.width; x += step) {
      const w = Math.min(step, page.width - x), h = Math.min(step, page.height - y), im = new Image();
      im.crossOrigin = "anonymous";
      im.src = `${base}/${x},${y},${w},${h}/${Math.ceil(w / f)},/0/default.jpg`;
      jobs.push(im.decode().then(() => g.drawImage(im, x / f, y / f)));
    }
    await Promise.all(jobs);
    return URL.createObjectURL(await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("canvas")), "image/jpeg", .92)));
  }
  function fullUrl(page) {
    if (page.level0) return `${page.service.replace(/\/$/, "")}/full/!1280,1280/0/default.jpg`;
    if (page.service) return `${page.service.replace(/\/$/, "")}/full/full/0/default.jpg`;
    return page.original || page.image;
  }

  class IIIFViewer {
    constructor(root, opts = {}) {
      this.root = root;
      this.onPage = opts.onPage || (() => {});
      this.part = r => root.querySelector(`[data-role="${r}"]`);
      this.stage = this.part("stage");
      this.img = this.part("image");
      this.input = root.querySelector(".iiif-pageno input");
      this.pages = [];
      this.index = 0;
      this.zoom = 1;   // 1 = the whole page fits the stage, 2 = twice as large …
      this.shown = null;   // the page whose sharp image is in place
      this.fetched = new Map();   // url -> Image: the current page and its neighbours
      this.loader = document.createElement("div");
      this.loader.className = "iiif-loading";
      this.loader.setAttribute("role", "status");
      this.loader.hidden = true;
      this.loader.append(Object.assign(document.createElement("span"), { className: "spinner-border spinner-border-sm" }), document.createElement("span"));
      this.stage.append(this.loader);
      // a place of a page that an address names (load(…, at)): a frame that stays on its page at every zoom
      this.mark = null;   // { index, box: [x0, y0, x1, y1] in 1/10000 of the width and height of the page }
      this.frame = Object.assign(document.createElement("div"), { className: "iiif-mark", hidden: true });
      this.stage.append(this.frame);
      this.bind();
    }

    bind() {
      this.root.addEventListener("click", e => {
        const b = e.target.closest("[data-act]");
        if (!b) return;
        ({ prev: () => this.go(this.index - 1), next: () => this.go(this.index + 1),
           "zoom-in": () => this.setZoom(this.zoom * STEP), "zoom-out": () => this.setZoom(this.zoom / STEP),
           fit: () => this.setZoom(1) })[b.dataset.act]?.();
      });
      this.input.addEventListener("change", () => this.go(parseInt(this.input.value, 10) - 1));
      this.stage.addEventListener("keydown", e => {
        const k = { ArrowLeft: () => this.go(this.index - 1), ArrowRight: () => this.go(this.index + 1),
          "+": () => this.setZoom(this.zoom * STEP), "=": () => this.setZoom(this.zoom * STEP),
          "-": () => this.setZoom(this.zoom / STEP), "0": () => this.setZoom(1) }[e.key];
        if (k) { e.preventDefault(); k(); }
      });
      // drag with the mouse to move a zoomed page (a finger scrolls the stage by itself)
      let drag = null;
      this.stage.addEventListener("pointerdown", e => {
        if (this.zoom === 1 || e.button !== 0 || e.pointerType === "touch") return;
        drag = { x: e.clientX, y: e.clientY, left: this.stage.scrollLeft, top: this.stage.scrollTop };
        this.stage.setPointerCapture(e.pointerId);
        this.stage.classList.add("dragging");
      });
      this.stage.addEventListener("pointermove", e => {
        if (!drag) return;
        this.stage.scrollLeft = drag.left - (e.clientX - drag.x);
        this.stage.scrollTop = drag.top - (e.clientY - drag.y);
      });
      const end = () => { drag = null; this.stage.classList.remove("dragging"); };
      this.stage.addEventListener("pointerup", end);
      this.stage.addEventListener("pointercancel", end);
      // a double click zooms in at that place
      this.stage.addEventListener("dblclick", e => {
        this.setZoom(this.zoom * STEP, e.clientX, e.clientY);
      });
      this.pinch();
      this.swipe();
      let resizeTimer;
      window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => this.show(), 200); });
    }

    // two fingers zoom the page around the place between them, a double tap zooms in there or back to the whole page; the pinch of a
    // trackpad (a wheel with ctrlKey) too. While the website itself is zoomed (from outside the stage), the browser keeps its gestures.
    pinch() {
      const vv = window.visualViewport, free = () => !!vv && vv.scale > 1.15;
      const watch = () => this.stage.classList.toggle("page-zoomed", free());
      if (vv) { vv.addEventListener("resize", watch); watch(); }
      let two = null, tap = null, down = null;
      const place = e => {
        const [a, b] = e.touches;
        return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
      };
      this.stage.addEventListener("touchstart", e => {
        down = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp } : null;
        if (e.touches.length !== 2 || free() || !this.pages.length) return;
        if (e.cancelable) e.preventDefault();
        this.turned();
        this.img.style.transition = "none";
        this.img.style.transform = "";
        const p = place(e);
        two = { d: p.d, zoom: this.zoom, at: this.point(p.x, p.y) };   // the place of the page under the fingers, kept for the whole gesture
      }, { passive: false });
      this.stage.addEventListener("touchmove", e => {
        if (!two || e.touches.length !== 2) return;
        if (e.cancelable) e.preventDefault();
        const p = place(e);
        this.resize(two.zoom * p.d / two.d, p.x, p.y, two.at);
      }, { passive: false });
      const end = e => {
        if (two) {
          if (e.touches.length > 1) return;
          two = null; tap = null;
          if (this.zoom < 1.08) this.resize(1);
          this.show();
          return;
        }
        const c = e.changedTouches[0];
        if (e.type !== "touchend" || !down || free() || e.timeStamp - down.at > 250 || Math.hypot(c.clientX - down.x, c.clientY - down.y) > 10) { tap = null; return; }
        if (tap && e.timeStamp - tap.at < 350 && Math.hypot(c.clientX - tap.x, c.clientY - tap.y) < 40) {
          tap = null;
          if (e.cancelable) e.preventDefault();   // no second zoom from a dblclick
          this.setZoom(this.zoom > 1 ? 1 : 2.5, c.clientX, c.clientY);
        } else tap = { x: c.clientX, y: c.clientY, at: e.timeStamp };
      };
      this.stage.addEventListener("touchend", end, { passive: false });
      this.stage.addEventListener("touchcancel", end);
      this.stage.addEventListener("gesturestart", e => { if (!free()) e.preventDefault(); });   // Safari
      let timer;
      this.stage.addEventListener("wheel", e => {
        if (!e.ctrlKey || !this.pages.length) return;
        e.preventDefault();
        this.resize(this.zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .01), e.clientX, e.clientY);
        clearTimeout(timer);
        timer = setTimeout(() => this.show(), 200);
      }, { passive: false });
    }

    // swiping turns the page, as in the reader: the page follows the finger, a pill at the edge shows the target page,
    // released after 80px it turns. A finger to the left = the next page. Only a clearly horizontal drag counts.
    // A zoomed page is moved first: it turns only when it already touched that edge as the finger landed (as in dict/viewer.js).
    swipe() {
      const COMMIT = 80, EDGE = 2;
      const hint = side => {
        const h = document.createElement("div");
        h.className = `iiif-swipe iiif-swipe-${side}`;
        h.setAttribute("aria-hidden", "true");
        h.append(Object.assign(document.createElement("i"), { className: `bi bi-chevron-${side === "prev" ? "left" : "right"}` }), document.createElement("span"));
        document.body.append(h);
        return h;
      };
      const hints = [[hint("prev"), -1], [hint("next"), 1]];
      let drag = null;
      const valid = i => i >= 0 && i < this.pages.length;
      const hide = () => hints.forEach(([h]) => { h.style.opacity = 0; h.classList.remove("is-ready"); });
      const reset = () => {
        hide();
        this.img.style.transition = "transform .2s ease-out";
        this.img.style.transform = "";
      };
      this.stage.addEventListener("touchstart", e => {
        drag = null;
        if (e.touches.length !== 1 || (window.visualViewport && visualViewport.scale > 1.15)) return;
        drag = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, h: null,
          atLeft: this.stage.scrollLeft <= EDGE, atRight: this.stage.scrollLeft >= this.stage.scrollWidth - this.stage.clientWidth - EDGE };
      }, { passive: true });
      this.stage.addEventListener("touchmove", e => {
        if (!drag) return;
        if (e.touches.length !== 1) { drag = null; reset(); return; }
        const dx = e.touches[0].clientX - drag.x, dy = e.touches[0].clientY - drag.y;
        if (drag.h == null && Math.hypot(dx, dy) > 10) drag.h = Math.abs(dx) > Math.abs(dy) * 1.5 && (dx > 0 ? drag.atLeft : drag.atRight);
        if (!drag.h) return;
        drag.dx = dx;
        const dir = dx < 0 ? 1 : -1, ok = valid(this.index + dir);
        this.img.style.transition = "none";
        this.img.style.transform = `translateX(${dx * (ok ? .6 : .2)}px)`;
        for (const [h, side] of hints) {
          const on = ok && side === dir;
          h.style.opacity = on ? Math.min(1, Math.abs(dx) / COMMIT) : 0;
          h.classList.toggle("is-ready", on && Math.abs(dx) >= COMMIT);
          if (on) h.lastChild.textContent = `${t("p.", "tr.")} ${this.index + dir + 1}`;
        }
      }, { passive: true });
      const end = cancelled => {
        if (!drag) return;
        const { dx, h } = drag;
        drag = null;
        if (!h) return;
        const dir = dx < 0 ? 1 : -1;
        if (cancelled || Math.abs(dx) < COMMIT || !valid(this.index + dir)) return reset();
        hide();
        this.go(this.index + dir, false, TURN.swipe);   // the page goes on from where the finger left it
      };
      this.stage.addEventListener("touchend", () => end(false), { passive: true });
      this.stage.addEventListener("touchcancel", () => end(true), { passive: true });
    }

    message(text) {
      if (text) this.loading(false);
      const m = this.part("message");
      m.hidden = !text;
      m.textContent = text || "";
      this.img.hidden = !!text;
    }

    async load(manifestUrl, start = 1, at = null) {
      this.pages = [];
      this.mark = null;
      this.frame.hidden = true;
      this.shown = null;
      this.fetched.clear();
      this.part("thumbs").replaceChildren();
      this.part("total").textContent = "–";
      this.message(t("Loading the pages …", "Đang tải các trang …"));
      let manifest;
      try {
        const res = await fetch(manifestUrl);
        if (!res.ok) throw new Error(res.status);
        manifest = await res.json();
      } catch (e) {
        this.message(t("The library's server did not deliver the pages. Please open the scan at the library (link below).",
          "Máy chủ của thư viện không trả về các trang. Xin mở bản quét tại trang của thư viện (liên kết bên dưới)."));
        return false;
      }
      this.pages = canvases(manifest);
      if (!this.pages.length) {
        this.message(t("This manifest has no pages.", "Manifest này không có trang nào."));
        return false;
      }
      this.part("total").textContent = this.pages.length;
      this.input.max = this.pages.length;
      this.thumbs();
      this.zoom = 1;
      if (at) this.mark = { index: start - 1, box: at };
      this.go(Math.min(Math.max(start, 1), this.pages.length) - 1, true);
      if (at) this.toMark();
      return true;
    }

    thumbs() {
      const box = this.part("thumbs");
      box.replaceChildren(...this.pages.map((p, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.title = p.label || String(i + 1);
        const im = document.createElement("img");
        im.loading = "lazy";
        im.alt = "";
        im.src = imageUrl(p, 90);
        b.append(im, Object.assign(document.createElement("span"), { textContent: i + 1 }));
        b.addEventListener("click", () => this.go(i));
        return b;
      }));
    }

    go(i, initial = false, how = TURN.button) {
      if (!this.pages.length) return;
      i = Math.min(Math.max(i, 0), this.pages.length - 1);
      if (i === this.index && !initial && this.img.src) return;
      const back = !initial && i === this.index - 1, dir = initial ? 0 : i < this.index ? -1 : 1;
      this.index = i;
      this.input.value = i + 1;
      this.part("full").href = fullUrl(this.pages[i]);
      this.root.querySelector('[data-act="prev"]').disabled = i === 0;
      this.root.querySelector('[data-act="next"]').disabled = i === this.pages.length - 1;
      const thumbs = this.part("thumbs").children;
      for (const [n, b] of [...thumbs].entries()) b.classList.toggle("active", n === i);
      // centre the thumbnail in its strip without scrolling the window
      const strip = this.part("thumbs"), tb = thumbs[i];
      if (tb) strip.scrollLeft = tb.offsetLeft - strip.offsetLeft - (strip.clientWidth - tb.offsetWidth) / 2;
      this.turn(dir, how, () => {
        this.stage.scrollTo(0, 0);
        this.show();
        if (back) this.stage.scrollLeft = this.stage.scrollWidth;   // zoomed: the page before begins at its right edge, where one left it
        this.loader.style.left = `${this.stage.scrollLeft + this.stage.clientWidth / 2}px`;   // in sight on a zoomed page too
      });
      this.onPage(i + 1);
    }

    // the old page out, put() places the new one, which comes in from the other side. Turning on meanwhile changes only what is put.
    turn(dir, how, put) {
      this.put = put;
      if (this.leaving) return;
      this.turned();
      const from = this.img.style.transform || "none", px = v => v < 1 ? v * this.stage.clientWidth : v;
      this.img.style.transition = this.img.style.transform = "";
      const place = () => { const p = this.put; this.put = null; p(); };
      if (!dir || !this.img.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return place();
      this.stage.classList.add("turning");
      this.leaving = this.img.animate([{ transform: from, opacity: 1 }, { transform: `translateX(${-dir * px(how.away)}px)`, opacity: 0 }],
        { duration: how.out, easing: "ease-in", fill: "forwards" });
      this.leaving.onfinish = () => {
        const old = this.leaving;
        this.leaving = null;
        place();
        old.cancel();
        this.coming = this.img.animate([{ transform: `translateX(${dir * px(how.from)}px)`, opacity: 0, filter: "blur(5px)" },
          { opacity: 1, filter: "blur(3px)", offset: .5 }, { transform: "none", opacity: 1, filter: this.loader.hidden ? "blur(0)" : "blur(2px)" }],
          { duration: how.in, easing: "ease-out" });
        this.coming.onfinish = () => { this.coming = null; this.stage.classList.remove("turning"); };
      };
    }
    // a turn still running ends at once
    turned() {
      if (this.leaving) { this.leaving.onfinish = null; this.leaving.cancel(); this.leaving = null; const p = this.put; this.put = null; p?.(); }
      if (this.coming) { this.coming.onfinish = null; this.coming.cancel(); this.coming = null; }
      this.stage.classList.remove("turning");
    }

    // the framed place in the middle, and large enough to be seen (36px)
    toMark() {
      const [x0, y0, x1] = this.mark.box, y1 = this.mark.box[3], width = this.img.getBoundingClientRect().width * (x1 - x0) / 10000;
      if (!(width > 0)) return;
      if (width < 36) this.resize(36 / width, null, null, [(x0 + x1) / 20000, (y0 + y1) / 20000]);
      this.show();
    }

    setZoom(z, x, y) {
      if (!this.pages.length) return;
      this.turned();
      this.resize(z < 1.08 ? 1 : z, x, y);
      this.show();
    }

    // the place of the page at x, y of the window, as fractions of its width and height
    point(x, y) {
      const a = this.img.getBoundingClientRect(), f = v => Math.min(1, Math.max(0, v));
      return [f((x - a.left) / a.width), f((y - a.top) / a.height)];
    }

    // the page in another size at once, without asking for a sharper image (show() does): the place `at` of the page (else the one
    // there now) stands at x, y of the window (else in the middle of the stage)
    resize(z, x, y, at) {
      const page = this.pages[this.index], s = this.stage.getBoundingClientRect();
      if (x == null) { x = s.left + s.width / 2; y = s.top + s.height / 2; }
      const [fx, fy] = at || this.point(x, y);
      this.zoom = Math.min(Math.max(z, 1), this.maxZoom(page));
      this.place(page);
      const b = this.img.getBoundingClientRect();
      this.stage.scrollLeft += b.left + fx * b.width - x;
      this.stage.scrollTop += b.top + fy * b.height - y;
    }

    // width and height of the page on the stage, and what depends on the zoom
    place(page) {
      const { w, h } = this.size(page);
      this.img.style.width = `${w}px`;
      this.img.style.height = `${h}px`;
      this.stage.classList.toggle("zoomed", this.zoom > 1);
      const here = this.mark?.index === this.index;
      this.frame.hidden = !here;
      if (here) {
        const [x0, y0, x1, y1] = this.mark.box, left = this.img.offsetLeft, top = this.img.offsetTop;
        this.frame.style.cssText = `left:${left + w * x0 / 10000}px;top:${top + h * y0 / 10000}px;width:${w * (x1 - x0) / 10000}px;height:${h * (y1 - y0) / 10000}px`;
      }
      this.root.querySelector('[data-act="zoom-out"]').disabled = this.zoom === 1;
      this.root.querySelector('[data-act="zoom-in"]').disabled = this.zoom >= this.maxZoom(page) - .01;
    }

    show() {
      const page = this.pages[this.index];
      if (!page) return;
      this.message("");
      const src = this.size(page).url;
      this.place(page);
      if (this.img.dataset.src === src) return;
      this.img.dataset.src = src;
      this.img.alt = t(`Page ${this.index + 1}`, `Trang ${this.index + 1}`);
      const pre = this.fetch(src, page);
      const done = () => {
        if (this.img.dataset.src !== src) return;
        const rest = this.ring && this.ring.src === src ? this.ring.at + RING - performance.now() : 0;
        if (rest > 0) return void setTimeout(done, rest);
        this.ring = null;
        this.shown = page;
        this.img.src = pre.src;
        this.img.style.backgroundImage = "";
        this.loading(false);
        this.ahead();
      };
      const failed = () => {
        if (this.img.dataset.src !== src) return;
        this.fetched.delete(src);
        this.img.style.backgroundImage = "";
        this.loading(false);
        if (page.service && page.image && src !== page.image) { this.img.dataset.src = page.image; this.img.src = page.image; }
        else this.message(t("This page could not be loaded.", "Không tải được trang này."));
      };
      if (pre.complete && pre.naturalWidth) return done();
      // another page: its thumbnail in its place until the sharp image is there (a sharper image of the same page replaces it quietly)
      if (this.shown !== page) {
        this.shown = null;
        this.img.src = BLANK;
        this.img.style.backgroundImage = `url("${imageUrl(page, 90)}")`;
      }
      this.loading(this.shown !== page);
      this.ring = this.shown !== page ? { src, at: performance.now() } : null;
      pre.addEventListener("load", done);
      pre.addEventListener("error", failed);
    }

    // the page that fits: wholly visible (measured without the scroll bars that a zoomed page brings)
    fit(page) {
      const stageW = this.stage.offsetWidth - 4;
      const stageH = Math.max(this.stage.offsetHeight - 4, 200);
      const ratio = page.width && page.height ? page.width / page.height : 0.7;
      return { stageW, ratio, fitW: Math.min(stageW, stageH * ratio) };
    }
    maxZoom(page) { const { stageW, fitW } = this.fit(page); return MAX * stageW / fitW; }

    // the size of a page on the stage and the image to ask for
    size(page) {
      const { ratio, fitW } = this.fit(page);
      const w = Math.round(fitW * this.zoom);
      // ask the server for the pixels the screen needs, in steps of 400 so the browser can reuse them
      const need = Math.ceil((w * (window.devicePixelRatio || 1)) / 400) * 400;
      const url = imageUrl(page, need);
      return { w, h: Math.round(w / ratio), url: url.startsWith("tiles:") ? `${url}:${this.pages.indexOf(page)}` : url };
    }

    fetch(url, page) {
      let im = this.fetched.get(url);
      if (!im || (im.complete && !im.naturalWidth)) {   // none yet, or one that failed
        im = new Image();
        if (url.startsWith("tiles:")) {
          const it = im;
          tiled(page, +url.split(":")[1]).then(u => { it.src = u; }, () => it.dispatchEvent(new Event("error")));
        } else im.src = url;
        this.fetched.set(url, im);
      }
      return im;
    }

    // the next page and the one before, so that turning is fast; only unzoomed
    ahead() {
      if (this.zoom !== 1) return;
      const near = new Map([this.index, this.index + 1, this.index - 1].map(i => this.pages[i]).filter(Boolean).map(p => [this.size(p).url, p]));
      const keep = [...near.keys()];
      for (const [url, im] of this.fetched) {
        if (keep.includes(url)) continue;
        if (!im.complete) im.src = "";   // left behind while turning on: stop the download
        else if (im.src.startsWith("blob:") && im.src !== this.img.src) URL.revokeObjectURL(im.src);
        this.fetched.delete(url);
      }
      near.forEach((p, url) => { if (!url.startsWith("tiles:") || p === this.pages[this.index]) this.fetch(url, p); });
    }

    loading(on) {
      this.loader.hidden = !on;
      this.img.classList.toggle("is-loading", on);
      this.stage.setAttribute("aria-busy", on ? "true" : "false");
      if (on) this.loader.lastChild.textContent = t(`Loading page ${this.index + 1} …`, `Đang tải trang ${this.index + 1} …`);
    }
  }

  window.IIIFViewer = IIIFViewer;
})();
