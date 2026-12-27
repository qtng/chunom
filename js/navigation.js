// Menu bar of both sites, with the translation (Lang). One file for the Chunom site and qatt.org: it lives in qtng/chunom (served at chunom.org/chunom/js/navigation.js);
// the pages of the Chunom site load it as /chunom/js/navigation.js, those of qatt.org as https://chunom.org/chunom/js/navigation.js (chunom.org needs nothing of qatt.org).
// The two sites are separate: the links to the other site are absolute, the links of the site of the page start at the root.
// Load it early in <head> as a normal (not defer) script, so that Lang translates the page while it is parsed.

// ---------- Lang: the translation of a page ----------
// The language is localStorage.lang ("en" or "vi") if it was chosen (the switch in the menu bar, license.html, or ?lang=vi in the address), else the first of English and
// Vietnamese in the languages of the browser (vi only if it comes before en). It is not stored until somebody chooses it.
// In vi every tag that has data-vi and no tags inside gets the text of data-vi as its text content; the English text is kept and comes back in en.
// A MutationObserver does it for the tags of the page while it is parsed and for every tag that JavaScript adds or changes later.
//   Lang.current        "en" or "vi"
//   Lang.set("vi")      choose and remember a language, the page changes at once; the event "langchange" is sent to the document
//   Lang.t("Next", "Tiếp")   the text for the language, for texts that are not in a tag of their own
// Attributes: data-vi-label, data-vi-title, data-vi-placeholder, data-vi-aria-label give the attribute without data-vi- (e.g. the label of an <optgroup>) its text in vi.
window.Lang = window.Lang || (function() {
    const KEY = "lang";
    const valid = l => l === "en" || l === "vi";
    const stored = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
    const store = l => { try { localStorage.setItem(KEY, l); } catch (e) {} };
    const detect = () => {
        for (const l of navigator.languages || [navigator.language || "en"]) {
            const primary = String(l).toLowerCase().split("-")[0];
            if (valid(primary)) return primary;
        }
        return "en";
    };
    const asked = new URLSearchParams(location.search).get("lang");
    if (valid(asked)) store(asked);
    // a page can ask for its language: <html data-page-lang="vi"> (the Vietnamese copy of the homepage, vi.html, for a visitor from a search)
    const pageLang = document.documentElement.getAttribute("data-page-lang");
    if (valid(pageLang)) store(pageLang);   // visiting vi.html switches the site to Vietnamese (EN there goes to index.html in English)
    let current = valid(stored()) ? stored() : detect();

    const states = new WeakMap();   // per tag: the English text and the text shown last (to tell a change of the page from our own change)
    const waiting = new Set();      // tags the parser may not have finished (no tag after them yet)
    const apply = el => {
        if (!el.hasAttribute("data-vi")) return;
        if (el.children.length) return;   // tags inside: not translated (the rule: data-vi only on tags without tags inside)
        const text = el.textContent;
        if (text === "") return;          // not filled yet: the change of its content will come
        if (document.readyState === "loading" && !el.nextSibling) { waiting.add(el); return; }   // the parser may still be writing its text
        waiting.delete(el);
        let st = states.get(el);
        if (!st) states.set(el, st = { en: text, shown: text });
        else if (text !== st.shown) st.en = text;   // a new text from the page: the English one
        const want = current === "vi" ? script.fn(el.getAttribute("data-vi")) : st.en;
        if (text !== want) el.textContent = want;
        st.shown = want;
        if (script.cls) el.classList.toggle(script.cls, current === "vi");
    };
    // the script of the Vietnamese texts (Readings with "Transliterate UI": QATT or PA): a function from the Quốc Ngữ text and a class for its font; attributes stay Quốc Ngữ
    const script = { fn: t => t, cls: "" };
    const ATTRS = ["label", "title", "placeholder", "aria-label"];
    const attrStates = new WeakMap();   // per tag and attribute: the English value and the value shown last
    const applyAttr = (el, name) => {
        const vi = el.getAttribute("data-vi-" + name), cur = el.getAttribute(name);
        if (vi === null || cur === null) return;
        let sts = attrStates.get(el);
        if (!sts) attrStates.set(el, sts = {});
        let st = sts[name];
        if (!st) sts[name] = st = { en: cur, shown: cur };
        else if (cur !== st.shown) st.en = cur;
        const want = current === "vi" ? vi : st.en;
        if (cur !== want) el.setAttribute(name, want);
        st.shown = want;
    };
    const applyAll = el => { apply(el); ATTRS.forEach(a => applyAttr(el, a)); };
    const SELECTOR = ["data-vi", ...ATTRS.map(a => "data-vi-" + a)].map(a => `[${a}]`).join(",");
    const all = root => {
        if (root.nodeType !== 1 && root.nodeType !== 9) return;
        if (root.nodeType === 1) applyAll(root);
        root.querySelectorAll(SELECTOR).forEach(applyAll);
    };
    const flush = () => { for (const el of [...waiting]) if (el.nextSibling || document.readyState !== "loading") apply(el); };
    new MutationObserver(records => {
        for (const r of records) {
            if (r.type === "attributes") {
                const name = r.attributeName.replace(/^data-vi-/, "");
                if (ATTRS.includes(name)) applyAttr(r.target, name); else apply(r.target);
            }
            else if (r.type === "characterData") r.target.parentElement && apply(r.target.parentElement);
            else {
                if (r.target.nodeType === 1) apply(r.target);   // its content changed
                r.addedNodes.forEach(all);
            }
        }
        flush();
    }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["data-vi", ...ATTRS, ...ATTRS.map(a => "data-vi-" + a)] });
    document.addEventListener("DOMContentLoaded", () => { flush(); all(document); });

    const setLang = l => {
        if (!valid(l)) return;
        store(l);
        current = l;
        document.documentElement.lang = l;
        all(document);
        document.dispatchEvent(new CustomEvent("langchange", { detail: l }));
    };
    if (current === "vi") document.documentElement.lang = "vi";
    const setScript = (fn, cls) => {
        const old = script.cls;
        script.fn = fn || (t => t); script.cls = cls || "";
        document.querySelectorAll("[data-vi]").forEach(el => { if (old) el.classList.remove(old); apply(el); });
    };
    return { get current() { return current; }, set: setLang, t: (en, vi) => current === "vi" ? vi : en, valid, setScript };
})();

// ---------- the menu ----------
// ---------- Theme: the look of the pages ----------
// localStorage.theme2 (a key of Theme.list, e.g. "classic", "retro", "popart"; chosen with the palette button next to EN | VI, in license.html, or ?theme=<name>) says which file
// css/theme-<name>.css next to this script (/chunom/css/) is part of the page. Every theme is a complete file of its own, none builds on or overrides another; the pages only have their layout
// (css/site.css has what all themes share). The file is written into the <head> while the page is parsed (document.write, so that the page is not drawn without it)
// and data-theme is set on <html> (the themes other than classic need it to be more specific than the pages).
// qatt.org: every page. The Chunom site: the pages under /chunom/ (they link /chunom/css/site.css themselves) have the
// skeleton of qatt.org, so a theme can be chosen there too (stored per site, like the login: localStorage is per origin); CHUNOM_THEMES = false would keep them "classic".
// The landing pages (/pages/) and the assets have no theme.
//   Theme.list          {name: [English, Tiếng Việt]}
//   Theme.current       the name of the theme
//   Theme.choosable     whether a theme can be chosen on this page
//   Theme.reset()       forget the stored choice (the "Default" entry of the menu)
//   Theme.set("popart") choose and remember a theme, the page changes at once; the event "themechange" is sent to the document
// There is no day and night mode any more (the theme nocturne at night, a sun/moon icon): the theme chosen is shown at any time.
window.Theme = window.Theme || (function() {
    const KEY = "theme2";   // the key was "theme" and then "theme1": a new key, so that the choices made earlier no longer count (the default theme is bohemian now)
    const list = { classic: ["Classic", "Cổ điển"], retro: ["Retro", "Retro"], popart: ["Pop art", "Pop art"], editorial: ["Editorial", "Tạp chí"], swiss: ["Swiss", "Thụy Sĩ"],
        glass: ["Glassmorphism", "Kính mờ"], clay: ["Clay", "Đất sét"], boho: ["Bohemian", "Bohemian"], pixel: ["Pixel art", "Pixel art"], vector: ["Vector art", "Vector art"], future: ["Futuristic", "Tương lai"],
        neobrutal: ["Neobrutalism", "Tân thô mộc"], vietnam: ["Modern Vietnam", "Việt Nam hiện đại"], nocturne: ["Nocturne", "Đêm khuya"] };
    const DARK_THEMES = ["future", "nocturne"];   // themes with a dark background: Bootstrap gets data-bs-theme="dark" too
    // the Chunom site: every host but qatt.org (chunom.org, cdn.qatt.org, a local file, …), and the folders of the Chunom site on qatt.org (forwarded there)
    const onChunom = !/^(www\.)?qatt\.org$/.test(location.hostname) || /^\/(chunom|pages|chunom-assets)\//.test(location.pathname);
    const CHUNOM_THEMES = true;
    // themed: qatt.org, the pages under /chunom/, the seal generator /apps/seals/ and the handwriting /apps/handwriting/, and a page of the Chunom site on another host (not the landing pages
    // and assets of chunom.org, nor the landing page /apps/ of Nôm Notes, which has a look of its own)
    const themed = !onChunom || /^\/(chunom|apps\/seals|apps\/handwriting)\//.test(location.pathname) || !/(^|\.)chunom\.org$/.test(location.hostname);
    const choosable = themed && (!onChunom || CHUNOM_THEMES);
    // the folder css/ next to this script, on both sites (written while the script runs, so currentScript is this file)
    const cssDir = new URL("../css/", document.currentScript ? document.currentScript.src : "https://chunom.org/chunom/js/navigation.js").href;
    let chosen = onChunom && CHUNOM_THEMES ? "boho" : "classic";   // the theme of a visitor who has not chosen one: bohemian on the Chunom site, classic on qatt.org
    const DEFAULT_THEME = chosen;
    const valid = s => Object.prototype.hasOwnProperty.call(list, s);
    // a stored choice counts only for an admin (app_metadata.is_admin in the session of this browser): the theme is no longer chosen by the others, so the old choice of a visitor does not hold
    const adminHere = () => { try { const u = (JSON.parse(localStorage.getItem("sb-kfgqhhmdzboszpwsqkxt-auth-token")) || {}).user; return !!(u && u.app_metadata && u.app_metadata.is_admin === true); } catch (e) { return false; } };
    if (choosable) try { const s = localStorage.getItem(KEY); if (valid(s) && adminHere()) chosen = s; } catch (e) {}
    let current = chosen;
    // ?theme=<name> in the address (license.html sends a visitor back with it): chosen and remembered where themes can be chosen, else only shown on this page
    // (a preview); the parameter is taken out of the address
    const params = new URLSearchParams(location.search), asked = params.get("theme");
    if (asked !== null) {
        if (themed && valid(asked)) { chosen = current = asked; if (choosable) try { localStorage.setItem(KEY, asked); } catch (e) {} }
        params.delete("theme");
        try { history.replaceState(history.state, "", location.pathname + (params.toString() ? "?" + params : "") + location.hash); } catch (e) {}
    }
    const href = () => cssDir + "theme-" + current + ".css";
    const apply = () => {
        if (!themed) return;
        document.documentElement.setAttribute("data-theme", current);
        // the dark themes also switch Bootstrap to its dark mode (its own components, such as alerts, badges and list groups, get dark colours)
        if (DARK_THEMES.includes(current)) document.documentElement.setAttribute("data-bs-theme", "dark"); else document.documentElement.removeAttribute("data-bs-theme");
        const link = document.getElementById("theme-css");
        if (link) link.setAttribute("href", href());
    };
    if (themed) {
        if (document.readyState === "loading") document.write('<link rel="stylesheet" id="theme-css" href="' + href() + '">');
        else { const l = document.createElement("link"); l.rel = "stylesheet"; l.id = "theme-css"; l.href = href(); document.head.append(l); }
        apply();
    }
    // show the chosen theme; the event tells the menu bar
    const update = () => {
        current = chosen;
        apply();
        document.dispatchEvent(new Event("themechange"));
    };
    return {
        list,
        get current() { return current; },
        get choosable() { return choosable; },
        set(name) {
            if (!choosable || !Object.prototype.hasOwnProperty.call(list, name)) return;
            chosen = name;
            try { localStorage.setItem(KEY, name); } catch (e) {}
            update();
        },
        reset() {   // "Default": forget the stored choice, the default theme is shown again
            if (!choosable) return;
            chosen = DEFAULT_THEME;
            try { localStorage.removeItem(KEY); localStorage.removeItem("daynight1"); } catch (e) {}
            update();
        }
    };
})();

// ---------- the QATT fonts: js/fonts.js on every page of both sites ----------
// js/fonts.js (next to this file) defines every font of the lists (QATT_FONTS) with its @font-face rules, also "Pen", the CJK font of --font-cjk (css/site.css);
// written into the <head> right after this script while the page is parsed (as the theme), so it runs before the scripts of the page. A page does not load it itself.
// It may run twice (admin/view.html writes a private page with its own navigation.js into the same window): its globals are var, it adds its rules again.
// js/sealed.js (the reader of the sealed data files, Sealed.claim()) is written right after it, so that every script of the page can open them.
(function() {
    const base = document.currentScript ? document.currentScript.src : "https://chunom.org/chunom/js/navigation.js";
    for (const name of ["fonts.js", "sealed.js"]) {
        if (name === "sealed.js" && window.Sealed) continue;
        const src = new URL(name, base).href;
        if (document.readyState === "loading") document.write('<script src="' + src + '"><\/script>');
        else { const s = document.createElement("script"); s.src = src; document.head.append(s); }
    }
})();

// ---------- the readings of Chữ Nôm: Readings ----------
// Which reading stands next to Chữ Nôm on the Chunom site: one of Quốc Ngữ, QATT and PA (Phiên âm tự); with ui ('Transliterate UI') the Vietnamese texts of the interface are written in it too.
// One setting for the whole site (localStorage.readings1 = { pa, qatt, qn, ui }, per origin),
// switched next to EN | VI in the menu bar (navigation.js, the Chunom site), in the toolbar of the Bookshelf (js/shelf.js) and used by the dictionary entries of the detail popup (js/detail.js).
// Readings.state, .shown() (the kind on, as a list), .set(kind) (.toggle(kind) is the same), .setUi(on), the event "readingschange" on document (also when another tab changes it);
// Readings.ready() loads parser.js, pa-text.js and qatt-text.js (next to this script) when PA or QATT is first wanted; then Readings.text(qn, kind) writes a Quốc Ngữ text
// in that script and Readings.fill(element, qn) puts the readings shown into an element (plain text for Quốc Ngữ alone, else a span .rd-<kind> each).
window.Readings = window.Readings || (function() {
    const KEY = 'readings1', KINDS = ['pa', 'qatt', 'qn'];
    const BASE = new URL('.', document.currentScript ? document.currentScript.src : 'https://chunom.org/chunom/js/navigation.js').href;
    const state = { pa: false, qatt: false, qn: true, ui: false };
    const read = () => {
        try {
            let s = JSON.parse(localStorage.getItem(KEY) || 'null');
            if (!s) {   // taken over from the Bookshelf, which had it before
                const o = JSON.parse(localStorage.getItem('shelf1') || '{}');
                s = { pa: !!o.pa || o.reading === 'pa', qatt: !!o.qatt, qn: o.reading ? o.reading === 'qn' : o.ruby === false ? false : o.qn !== false };
            }
            const one = ['qn', 'qatt', 'pa'].find(k => s[k]) || 'qn';   // one kind (an older setting could have several)
            KINDS.forEach(k => { state[k] = k === one; });
            state.ui = !!s.ui;
        } catch (e) { /* storage may be blocked */ }
    };
    read();
    const changed = () => document.dispatchEvent(new CustomEvent('readingschange', { detail: { ...state } }));
    window.addEventListener('storage', e => { if (e.key === KEY) { read(); changed(); } });
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } changed(); };
    function set(k) { if (!KINDS.includes(k)) return; KINDS.forEach(x => { state[x] = x === k; }); save(); }
    function setUi(on) { state.ui = !!on; save(); }
    const loaded = {};
    const load = (name, exists) => loaded[name] || (loaded[name] = exists() ? Promise.resolve() : new Promise((ok, fail) => {   // once, and not when the page has it (or is just loading it: then wait for it, a second copy would declare its classes again)
        if ([...document.scripts].some(t => t.src && t.src.endsWith('/' + name))) {
            let n = 0; const wait = () => exists() ? ok() : ++n > 100 ? fail(new Error(name)) : setTimeout(wait, 50); wait(); return;
        }
        const sc = document.createElement('script'); sc.src = BASE + name; sc.onload = ok; sc.onerror = () => fail(new Error(name)); document.head.appendChild(sc);
    }));
    let ready = null, parser = null;
    function getReady() {
        return ready || (ready = load('parser.js', () => typeof VietnameseParser !== 'undefined')
            .then(() => Promise.all([load('pa-text.js', () => typeof PaText !== 'undefined'), load('qatt-text.js', () => typeof QattText !== 'undefined')]))
            .then(() => { parser = new VietnameseParser('qatt'); }));
    }
    function text(qn, kind) {
        if (kind === 'qn' || !parser) return qn;
        const f = kind === 'pa' ? PaText.word : QattText.word;
        return qn.replace(/[\p{L}\p{M}]+/gu, w => f(w.toLowerCase(), parser) || w);
    }
    function fill(el, qn) {
        const shown = KINDS.filter(k => state[k]);
        const put = () => {
            if (shown.length === 1 && shown[0] === 'qn') { el.textContent = qn; return; }
            el.replaceChildren(...shown.map(k => { const s = document.createElement('span'); s.className = 'rd-' + k; s.textContent = text(qn, k); return s; }));
        };
        el.dataset.readings = shown.join(' ') || 'off';
        if ((state.pa || state.qatt) && !parser) { el.textContent = state.qn ? qn : ''; getReady().then(put, () => { el.textContent = qn; }); } else put();
    }
    // "Transliterate UI": the Vietnamese texts of the interface (Lang) in QATT or PA
    const ui = () => {
        const k = state.ui && (state.qatt ? 'qatt' : state.pa ? 'pa' : null);
        if (!k) { Lang.setScript(null, ''); return; }
        getReady().then(() => { if (state.ui && state[k]) Lang.setScript(t => text(t, k), 'ui-' + k); });
    };
    document.addEventListener('readingschange', ui);
    if (state.ui && !state.qn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui); else ui(); }   // after the scripts of the page (it may load parser.js itself)
    return { state, KINDS, shown: () => KINDS.filter(k => state[k]), set, toggle: set, setUi, ready: getReady, text, fill };
})();

(function() {
    const CHUNOM_SITE = "https://chunom.org";
    const QATT_SITE = "https://qatt.org";   // links to qatt.org only (separation-ok)
    // the site of this page: qatt.org is the QATT site; every other host (chunom.org, cdn.qatt.org, a local file, …) and the folders /chunom/, /pages/,
    // /chunom-assets/ are the Chunom site
    const onChunom = !/^(www\.)?qatt\.org$/.test(location.hostname) || /^\/(chunom|pages|chunom-assets)\//.test(location.pathname);
    const qattBlock = {
        header: "Quốc Âm Tân Tự (QATT)",
        themeClass: "text-info",
        linkClass: "link-qatt",
        site: onChunom ? QATT_SITE : "",
        links: [
            { name: "Qatt.org home", vi: "Trang chủ Qatt.org", bar: "Home", barOrder: 1, barVi: "Trang chủ", url: "/index.html", icon: "bi-house" },
            { name: "Learn QATT", vi: "Học QATT", bar: "Learn", barOrder: 2, barVi: "Học", barPrefix: "/learn/", url: "/learn/", icon: "bi-easel" },
            { name: "Practice", vi: "Luyện tập", bar: "Practice", barOrder: 3, barVi: "Luyện tập", url: "/spell.html", icon: "bi-mortarboard" },
            { name: "QATT writer", vi: "Gõ chữ QATT", bar: "Write", barOrder: 4, barVi: "Gõ chữ", url: "/editor.html", icon: "bi-pencil-square" },
            { name: "Unicode", bar: "Unicode", barOrder: 5, barVi: "Unicode", url: "/unicode.html", icon: "bi-fonts" },
            { name: "Style guide", vi: "Sổ tay chính tả", tile: "Style", tileVi: "Chính tả", url: "/style-guide.html", icon: "bi-journal-check" },
            { name: "Decodings", vi: "Giải mã", tile: "Decodings", tileVi: "Giải mã", url: "/decodings.html", icon: "bi-layout-three-columns" },   // the decodings and orthographies compared (the owner, 2026-12-13)
            { name: "Wiki", tile: "Wiki", url: "/wiki.html", icon: "bi-wikipedia" },
        ]
    };
    // the round badge with the invitation to help check (the review projects, /chunom/review/, js/review.js): a click shows the
    // request, and the speech bubble comes out by itself once a day. Off (no badge, no bubble) while no public project is open
    // (the owner, 2026-12-12: Bonet is done; 2026-12-27: the badge is hidden too); true turns both on again
    const REVIEW_HELP = false;
    const nomBlock = {
        header: "Chữ Nôm",
        themeClass: "text-warning",
        linkClass: "link-nom",
        site: onChunom ? "" : CHUNOM_SITE,
        links: [
            { name: "Chunom.org home", vi: "Trang chủ Chunom.org", bar: "Home", barVi: "Trang chủ", barOrder: 1, url: "/chunom/index.html", icon: "bi-house" },
            { name: "Practice / decks", vi: "Luyện tập / Bộ thẻ", bar: "Practice", barVi: "Luyện tập", barOrder: 4, url: "/chunom/decks/index.html", icon: "bi-mortarboard" },
            { name: "Write Chữ Nôm", vi: "Gõ chữ Nôm", bar: "Write", barVi: "Gõ chữ", barOrder: 3, url: "/chunom/writer.html", icon: "bi-pencil-square" },
            { name: "Translate Chữ Nôm", vi: "Dịch chữ Nôm", bar: "Translate", barVi: "Dịch", barOrder: 2, url: "/chunom/translate.html", icon: "bi-translate" },
            { name: "Dictionaries", vi: "Từ điển", tile: "Dictionaries", tileVi: "Từ điển", barPrefix: "/chunom/dict/", url: "/chunom/dict/", icon: "bi-journal-bookmark" },   // the overview, the viewers of Génibrel and Bonet below it
            { name: "Review", vi: "Kiểm tra", tile: "Review", tileVi: "Kiểm tra", url: "/chunom/review/", icon: "bi-patch-check" },
            { name: "Bookshelf", vi: "Tủ sách", bar: "Bookshelf", barVi: "Tủ sách", barOrder: 5, barPrefix: "/chunom/shelf/", url: "/chunom/shelf/", icon: "bi-bookshelf" },
            { name: "Phiên âm tự (PA)", vi: "Phiên âm tự (PA)", tile: "PA", url: "/chunom/pa/", icon: "bi-type" },
        ]
    };
    // what differs between the sites: brand, logo, icons, the colour of the bottom bar; own block first
    const navConfig = onChunom ? {
        title: "Chunom.org",
        home: "/chunom/",
        own: "link-nom",
        accent: "var(--bs-warning)",
        license: QATT_SITE + "/license.html",
        logo: "/chunom/img/chunom-logo.png", // without a background of its own: the bar shows through (its tint in a theme)
        icons: `<link rel="icon" type="image/svg+xml" href="/chunom/img/chunom-favicon.svg">
                <link rel="icon" type="image/png" sizes="32x32" href="/chunom/img/chunom-favicon-32.png">
                <link rel="apple-touch-icon" href="/chunom/img/chunom-apple-touch-icon.png">`,
        brand: (logo, title, menu) => `<img src="${logo}" alt="${title}" height="${menu ? 34 : 42}" style="width:auto;border-radius:4px">`,
        sections: [nomBlock, qattBlock]
    } : {
        title: "Qatt.org",
        home: "/index.html",
        own: "link-qatt",
        accent: "var(--bs-info)",
        license: "/license.html",
        logo: "/img/logo.svg",
        icons: `<link rel="icon" type="image/svg+xml" href="/img/favicon.svg">
                <link rel="apple-touch-icon" href="/img/apple-touch-icon.png">`,
        brand: (logo, title, menu) => `<img src="${logo}" alt="" width="${menu ? 28 : 32}" height="${menu ? 28 : 32}">${title}`,
        sections: [qattBlock, nomBlock]
    };

    // the shared libraries (Bootstrap, Bootstrap Icons) come from /vendor next to /js of this script, also when a page of another site loads it
    const vendor = new URL("../vendor/", document.currentScript ? document.currentScript.src : location.href).href;

    function injectDependencies() {
        if (!document.querySelector('link[href*="bootstrap-icons"]')) {
            const icons = document.createElement('link');
            icons.rel = 'stylesheet';
            icons.href = vendor + 'bootstrap-icons/bootstrap-icons.min.css';
            document.head.appendChild(icons);
        }

        if (typeof bootstrap === 'undefined' && !document.querySelector('script[src*="bootstrap"]')) {
            const bsScript = document.createElement('script');
            bsScript.src = vendor + 'bootstrap/js/bootstrap.bundle.min.js';
            document.head.appendChild(bsScript);
        }

        const style = document.createElement('style');
        style.textContent = `
            @media (min-width: 1400px) {
                .container, .container-lg, .container-md, .container-sm, .container-xl, .container-xxl {
                    max-width: 1040px;
                }
            }
            svg { /* global defaults for rendered QATT SVGs */
              stroke-linecap: square;
              stroke-linejoin: square;
            }
            /* the colours of the bars: dark grey; a theme gives them a dark tint of its own (css/theme-*.css: html[data-theme="…"] { --nav-bg: …; }):
               --nav-bg the menu bar and its menus, --nav-bottom-bg the bottom bar of the phone (dark grey with only 22% of the theme tint unless a theme sets it), --nav-alpha how opaque they are,
               --nav-line the line at their edge (a lighter shade of the bar unless a theme sets it) */
            :root { --nav-bg: #212529; --nav-bottom-bg: color-mix(in srgb, var(--nav-bg) 22%, #212529); --nav-alpha: 95%; }
            .nav-backdrop{
              height: 60px; /* the page content starts below it, see the body padding */
              background: color-mix(in srgb, var(--nav-bg) var(--nav-alpha), transparent);
              backdrop-filter: blur(15px);
              border-bottom: 1px solid var(--nav-line, color-mix(in srgb, var(--nav-bg) 72%, #fff));
            }
            /* desktop: the links of the own block in the bar, the other site in a dropdown; below 992px the offcanvas menu and the bottom bar do it */
            /* from 768px (tablet and desktop) the bar has the links as tiles, the phone has the side menu and the bottom bar. When not all fit, the bar is "compact":
               the entries of the bottom bar and Menu, which opens the side menu (the rest, and the other site), as on the phone; when even that does not fit, icons only */
            .desk-tiles, .desk-other { display: none; }
            @media (min-width: 768px) {
                #navTogglerCustom { display: none; }
                .desk-tiles { display: flex; align-items: stretch; align-self: stretch; margin: 0 auto 0 .5rem; padding: 0; list-style: none; }
                .desk-other { display: block; position: relative; margin-left: .3rem; }
                .nav-backdrop.compact .desk-other, .nav-backdrop.compact .desk-tiles .more { display: none; }
            }
            .desk-tiles .menu-li { display: none; }
            .nav-backdrop.compact .desk-tiles .menu-li { display: block; }
            .desk-tiles a, .desk-tiles button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-width: 3.6rem; height: 100%; padding: 0 .5rem; color: rgba(255, 255, 255, .65); background: none; border: 0; border-bottom: 3px solid transparent; font-size: .68rem; text-decoration: none; white-space: nowrap; }
            .desk-tiles i { font-size: 1.25rem; line-height: 1; }
            .desk-tiles a:hover, .desk-tiles button:hover { color: #fff; }
            .desk-tiles a.active { color: #fff; border-bottom-color: var(--bar-accent); }
            .desk-tiles a.active i { color: var(--bar-accent); }
            .desk-tiles.icons-only span { display: none; }
            .desk-tiles.icons-only a, .desk-tiles.icons-only button { min-width: 0; padding: 0 .6rem; }
            .desk-other > button { display: flex; align-items: center; gap: .4rem; padding: 0 .6rem; color: rgba(255, 255, 255, .65); background: none; font-size: .92rem; white-space: nowrap; }
            .desk-other > button:hover { color: #fff; }
            .desk-other > button { height: 36px; border: 1px solid rgba(255, 255, 255, .25); border-radius: .4rem; }
            .desk-other .desk-menu { display: none; position: absolute; right: 0; top: calc(100% + .6rem); min-width: 14rem; padding: .4rem 0; background: color-mix(in srgb, var(--nav-bg) 98%, transparent); border: 1px solid rgba(255, 255, 255, .15); border-radius: .5rem; box-shadow: 0 8px 24px rgba(0, 0, 0, .4); }
            .desk-other.open .desk-menu { display: block; }
            .desk-other .desk-menu a { display: flex; align-items: center; gap: .6rem; padding: .45rem 1rem; color: rgba(255, 255, 255, .8); text-decoration: none; font-size: .92rem; }
            .desk-other .desk-menu a:hover { background: rgba(255, 255, 255, .08); color: #fff; }
            /* EN | VI: one widget (a segmented pill: the language of the page filled), unlike the readings next to it, which are plain text toggles */
            .lang-switch { display: flex; align-items: center; margin-right: .3rem; padding: 2px; border: 1px solid rgba(255, 255, 255, .3); border-radius: 999px; font-size: .75rem; }
            .lang-switch > span { display: none; }
            .lang-switch button { background: none; border: 0; border-radius: 999px; padding: .12rem .5rem; color: rgba(255, 255, 255, .65); font-weight: 600; letter-spacing: .04em; line-height: 1.3; cursor: pointer; }
            .lang-switch button:hover { color: #fff; }
            .lang-switch button.active { background: rgba(255, 255, 255, .88); color: #212529; }
            /* the theme: a palette button next to EN | VI with a small list of the themes */
            .theme-switch { position: relative; margin-right: .4rem; }
            .theme-switch > button { background: none; border: 0; padding: .25rem .35rem; color: rgba(255, 255, 255, .6); font-size: 1.05rem; line-height: 1; cursor: pointer; }
            .theme-switch > button:hover, .theme-switch > button[aria-expanded="true"] { color: #fff; }
            /* what only admins see is bright yellow: the palette button and the shield */
            .admin-link, .theme-switch > button { color: #ffe600 !important; }
            .admin-link:hover, .theme-switch > button:hover, .theme-switch > button[aria-expanded="true"] { color: #fff59d !important; }
            .admin-link { margin-right: .4rem; padding: .25rem .35rem; color: rgba(255, 255, 255, .6); font-size: 1.05rem; line-height: 1; text-decoration: none; }   /* only shown to admins */
            .admin-link:hover { color: #fff; }
            .theme-menu { position: absolute; right: 0; top: calc(100% + .4rem); z-index: 1080; min-width: 11rem; max-height: 70vh; overflow: auto; padding: .3rem; background: var(--nav-bg); border: 1px solid rgba(255, 255, 255, .15); border-radius: .5rem; box-shadow: 0 .5rem 1.5rem rgba(0, 0, 0, .35); font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
            .theme-menu button { display: block; width: 100%; text-align: left; background: none; border: 0; border-radius: .35rem; padding: .3rem .6rem; color: rgba(255, 255, 255, .8); font-size: .9rem; }
            .theme-menu button:hover { background: rgba(255, 255, 255, .1); color: #fff; }
            .theme-menu button.active { color: #fff; font-weight: 600; }
            .theme-menu button.active::before { content: "✓ "; }
            .navmenu-backdrop{
              background: color-mix(in srgb, var(--nav-bg) 85%, transparent);   /* the text stays readable over bright pages */
              backdrop-filter: blur(10px);
            }
            .nav-section-header {
                font-size: 0.75rem;
                font-weight: 800;
                text-transform: uppercase;
                letter-spacing: 0.08rem;
                padding: 1.5rem 1.25rem 0.5rem;
            }
            .nav-section-toggle { display: flex; align-items: center; justify-content: space-between; width: 100%; background: none; border: 0; text-align: left; cursor: pointer; }
            .nav-section-toggle i { font-size: .8rem; transition: transform .2s ease; }
            .nav-section-toggle[aria-expanded="true"] i { transform: rotate(180deg); }
            .offcanvas-nav-link {
                color: #adb5bd;
                padding: 0.7rem 1.25rem;
                display: flex;
                align-items: center;
                text-decoration: none;
                transition: all 0.2s ease;
                border-left: 3px solid transparent;
            }
            .link-nom.active, .link-nom:hover {
                border-left-color: var(--bs-warning);
                background: linear-gradient(90deg, rgba(255, 193, 7, 0.1) 0%, rgba(255, 193, 7, 0) 100%);
                color: #fff !important;
            }
            .link-qatt.active, .link-qatt:hover {
                border-left-color: var(--bs-info);
                background: linear-gradient(90deg, rgba(13, 202, 240, 0.1) 0%, rgba(13, 202, 240, 0) 100%);
                color: #fff !important;
            }
            .offcanvas-nav-link i { margin-right: 12px; width: 20px; text-align: center; }
            /* bottom bar of the phone: the links of the current block (those with a "bar" label) and the menu */
            .bottom-bar { display: none; }
            @media (max-width: 767.98px) and (min-height: 480px) {
                body.has-bottom-bar { padding-bottom: calc(60px + env(safe-area-inset-bottom)); }
                .bottom-bar {
                    display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 1030;
                    padding-bottom: env(safe-area-inset-bottom);
                    background: color-mix(in srgb, var(--nav-bottom-bg) var(--nav-alpha), transparent); backdrop-filter: blur(15px);
                    border-top: 1px solid var(--nav-line, color-mix(in srgb, var(--nav-bottom-bg) 72%, #fff));
                }
                .bottom-bar.typing { display: none; } /* while the on-screen keyboard is open */
                body.bar-typing { padding-bottom: 0; }
                .bottom-bar a, .bottom-bar button {
                    flex: 1 1 0; min-width: 0; height: 60px; border: 0; background: none; color: #adb5bd;
                    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
                    font-size: .68rem; text-decoration: none; border-top: 3px solid transparent; white-space: nowrap;
                }
                .bottom-bar i { font-size: 1.35rem; line-height: 1; }
                .bottom-bar .active { color: #fff; border-top-color: var(--bar-accent); }
                .bottom-bar .active i { color: var(--bar-accent); }
            }
            /* round button that scrolls to the top: in the colour of the bar, shown after some scrolling, above the bottom bar of the phone */
            .to-top { position: fixed; right: 1rem; bottom: calc(1rem + env(safe-area-inset-bottom)); z-index: 1020; width: 3rem; height: 3rem; padding: 0; border: 0; border-radius: 50%; background: var(--nav-bg); color: #fff; font-size: 1.5rem; line-height: 1; display: flex; align-items: center; justify-content: center; box-shadow: 0 .2rem .7rem rgba(0, 0, 0, .35); opacity: 0; pointer-events: none; transition: opacity .2s; }
            .to-top.show { opacity: 1; pointer-events: auto; }
            @media (max-width: 991.98px) { body.has-bottom-bar:not(.bar-typing) .to-top { bottom: calc(60px + 1rem + env(safe-area-inset-bottom)); } }
            /* the readings of Chữ Nôm (Chunom site): one button "Readings" left of EN | VI (only the icon on a phone) and a panel to choose them, with a preview of 國 */
            .readings-switch { position: relative; margin-right: .5rem; }
            .readings-switch[hidden] { display: none; }
            .rp-btn { display: flex; align-items: center; gap: .35rem; height: calc(6px + .24rem + .975rem);   /* as high as .lang-switch (borders, padding, its buttons) */ box-sizing: border-box; padding: 0 .55rem; background: none; border: 1px solid rgba(255, 255, 255, .3); border-radius: 999px; color: rgba(255, 255, 255, .85); font-size: .8rem; white-space: nowrap; cursor: pointer; }
            .rp-btn:hover, .readings-switch.open .rp-btn { color: #fff; border-color: rgba(255, 255, 255, .6); }
            .rp-btn .bi-sliders { font-size: .9rem; }
            .rp-btn .bi-chevron-down { font-size: .65rem; opacity: .7; }
            .rp-han { font-family: var(--font-cjk, "Pen"), serif; line-height: 1; }
            .rp-now[data-readings="off"]::before { content: "—"; }
            .rp-panel { display: none; position: absolute; right: 0; top: calc(100% + .6rem); z-index: 1080; width: 18rem; padding: .8rem; background: var(--nav-bg); border: 1px solid rgba(255, 255, 255, .15); border-radius: .6rem; box-shadow: 0 8px 24px rgba(0, 0, 0, .35); color: rgba(255, 255, 255, .85); text-align: left; }
            .readings-switch.open .rp-panel { display: block; }
            .rp-title { font-size: .72rem; text-transform: uppercase; letter-spacing: .06em; color: rgba(255, 255, 255, .5); margin-bottom: .5rem; }
            .rp-preview { display: flex; flex-direction: column; align-items: center; gap: .15rem; padding: .6rem; margin-bottom: .5rem; border-radius: .45rem; background: rgba(255, 255, 255, .06); }
            .rp-preview .rp-han { font-size: 2.4rem; color: #fff; }
            .rp-preview .rp-now { color: var(--bar-accent); font-size: 1rem; min-height: 1.4em; }
            .rp-row { display: flex; align-items: center; gap: .6rem; padding: .45rem .4rem; border-radius: .4rem; cursor: pointer; }
            .rp-row:hover { background: rgba(255, 255, 255, .07); }
            .rp-row input { width: 1.05rem; height: 1.05rem; accent-color: var(--bar-accent); flex: none; margin: 0; }
            .rp-txt { display: flex; flex-direction: column; line-height: 1.2; flex: 1; }
            .rp-txt b { font-size: .9rem; color: #fff; font-weight: 600; }
            .rp-txt small { font-size: .72rem; color: rgba(255, 255, 255, .5); }
            .rp-ex { color: rgba(255, 255, 255, .7); font-size: .95rem; }
            .rp-ui { margin-top: .4rem; padding-top: .7rem; border-top: 1px solid rgba(255, 255, 255, .12); border-radius: 0; }
            .rp-row.off { opacity: .4; cursor: default; }
            .rp-row.off:hover { background: none; }
            /* "Transliterate UI": the Vietnamese texts of the interface in QATT or PA (Lang.setScript) */
            .ui-qatt { font-family: "Pen", sans-serif !important; }
            .ui-pa { font-family: "PA Pen", "PA", sans-serif !important; }
            .ui-qatt, .ui-pa, .rd-qatt, .rd-pa { font-style: normal !important; }   /* a theme sets italics on headings, lead texts and buttons: these scripts have no italic (the browser would slant them) */
            @media (max-width: 575.98px) {
                .readings-switch { position: static; margin-right: .3rem; }
                .rp-btn .rp-label { display: none; }
                .rp-panel { position: fixed; left: .75rem; right: .75rem; top: calc(var(--nav-h, 60px) + .4rem); width: auto; }
            }
            @media (max-width: 389.98px) { .readings-switch { margin-right: .2rem; } .rp-btn { padding: 0 .4rem; } .lang-switch { margin-right: .1rem; } .lang-switch button { padding: .12rem .4rem; } }
            @media (max-width: 359.98px) { .nav-backdrop > .container-fluid { padding-left: .4rem; padding-right: .3rem; } .nav-backdrop .navbar-brand { margin-right: .3rem; } #navTogglerCustom { padding: .25rem .2rem; } }
            /* the readings written by Readings.fill: in one line, PA and QATT in their fonts */
            .rd-pa { font-family: "PA Pen", "PA", sans-serif; font-size: 1.2em; }
            .rd-qatt { font-family: "Pen", sans-serif; font-size: 1.2em; }
            .rd-pa + span, .rd-qatt + span { margin-left: .3em; }
            #siteOffcanvas { width: 280px; transition: transform 0.3s ease-in-out; }
            .powered-by { text-align: center; font-size: .7rem; padding: 1.5rem 1rem 1rem; }
            .powered-by a { color: inherit; opacity: .45; text-decoration: none; }
            .powered-by a:hover { opacity: .9; text-decoration: underline; }
        `;
        document.head.appendChild(style);
    }

    // footnote "powered by chunom.org": links to license.html, the hash lists the scripts and styles this page has loaded (no fonts)
    // (taken when the link is used, so also the files loaded later are in it)
    function injectFooter(licenseUrl) {
        // paths are relative to the site of license.html; files of the other site need the full address
        const licenseOrigin = new URL(licenseUrl, location.href).origin;
        const sources = () => {
            const seen = new Set();
            performance.getEntriesByType('resource').forEach(e => {
                const url = new URL(e.name, location.href);
                if (!/^https?:$/.test(url.protocol) || /license\.html$/.test(url.pathname) || !/\.(js|css)$/i.test(url.pathname)) return;
                seen.add(url.origin === licenseOrigin ? url.pathname : url.origin + url.pathname);
            });
            return [...seen];
        };
        const footer = document.createElement('div');
        footer.className = 'powered-by';
        const link = document.createElement('a');
        link.textContent = 'powered by chunom.org';
        link.title = 'Licenses and the files this page uses';
        // ?back= the page itself, so that license.html can send the visitor back (with the theme chosen there)
        const update = () => { link.href = `${licenseUrl}?back=${encodeURIComponent(location.origin + location.pathname + location.search)}#${sources().map(encodeURIComponent).join(',')}`; };
        update();
        ['pointerdown', 'focus', 'touchstart', 'contextmenu'].forEach(t => link.addEventListener(t, update));
        window.addEventListener('load', update);
        footer.appendChild(link);
        // the page qatt.html (the script), on every page of qatt.org except the admin area
        if (!/^\/admin\//.test(location.pathname) && !onChunom) {
            const sep = document.createTextNode(' · ');
            const shapes = document.createElement('a');
            const shapesHref = () => { shapes.href = Lang.current === 'vi' ? '/qatt-vi.html' : '/qatt.html'; };   // its Vietnamese copy in vi
            shapesHref();
            document.addEventListener('langchange', shapesHref);
            shapes.textContent = 'Quốc Âm Tân Tự';
            footer.append(sep, shapes);
        }
        document.body.appendChild(footer);
    }

    function injectNav() {
        const home = navConfig.home;
        const logo = navConfig.logo;
        const brandTitle = navConfig.title;
        const sections = navConfig.sections;
        if (!document.querySelector('link[rel~="icon"]')) {
            document.head.insertAdjacentHTML('beforeend', navConfig.icons);
        }

        const currentPath = window.location.pathname;
        const navId = "siteOffcanvas";

        // desktop bar: the links of the own block, the other site in a dropdown
        const ownSection = sections.find(sec => sec.linkClass === navConfig.own) || sections[0];
        const otherSection = sections.find(sec => sec !== ownSection);
        const isActive = (sec, link) => !sec.site && (currentPath === link.url || currentPath === link.url.replace(/index\.html$/, '') || (link.barPrefix && currentPath.startsWith(link.barPrefix)));
        // the bar (from 768px) shows the links as tiles (icon above a short label: bar, else tile, else name): first the entries of the bottom bar in its order, then the others;
        // when they do not all fit, it is compact: only the entries of the bottom bar and Menu, which opens the side menu (the rest and the other site), as on the phone
        const barActive = link => currentPath === link.url || currentPath === link.url.replace(/index\.html$/, '') || (link.barPrefix && currentPath.startsWith(link.barPrefix));
        const tileOrder = [...ownSection.links.filter(l => l.bar).sort((a, b) => (a.barOrder ?? 0) - (b.barOrder ?? 0)), ...ownSection.links.filter(l => !l.bar)];
        const tileLinks = tileOrder.map(link => {
            const label = link.bar || link.tile || link.name, vi = link.bar ? link.barVi : link.tile ? link.tileVi : link.vi;
            return `<li${link.bar ? '' : ' class="more"'}><a href="${ownSection.site || ''}${link.barUrl || link.url}" title="${link.name}" class="${!ownSection.site && barActive(link) ? 'active' : ''}"><i class="bi ${link.icon}"></i><span${vi ? ` data-vi="${vi}"` : ''}>${label}</span></a></li>`;
        }).join('') + '<li class="menu-li"><button type="button" class="desk-menu-btn" aria-label="Menu"><i class="bi bi-list"></i><span>Menu</span></button></li>';
        const otherLabel = onChunom ? 'QATT' : 'Chữ Nôm';
        const otherLinks = otherSection.links.map(link =>
            `<a href="${otherSection.site || ''}${link.url}"><i class="bi ${link.icon}"></i><span${link.vi ? ` data-vi="${link.vi}"` : ''}>${link.name}</span></a>`).join('');

        // the palette button only for admins (app_metadata.is_admin in the session of this browser; the session is per site); the others keep the theme they have
        // (license.html can still choose one). Only what is shown: nothing depends on it.
        function isAdmin() {
            try { const u = (JSON.parse(localStorage.getItem("sb-kfgqhhmdzboszpwsqkxt-auth-token")) || {}).user; return !!(u && u.app_metadata && u.app_metadata.is_admin === true); }
            catch (e) { return false; }
        }
        const header = document.createElement('nav');
        header.className = "nav-backdrop navbar navbar-dark fixed-top shadow-sm";
        header.style.setProperty('--bar-accent', navConfig.accent);
        header.innerHTML = `
            <div class="container-fluid">
                <a class="navbar-brand fw-bold d-flex align-items-center gap-2" href="${home}">
                    ${navConfig.brand(logo, brandTitle, false)}
                </a>
                <ul class="desk-tiles">${tileLinks}</ul>
                <div class="ms-auto d-flex align-items-center">
                    <div class="theme-switch"${Theme.choosable && isAdmin() ? '' : ' hidden'}>
                        <button type="button" aria-haspopup="true" aria-expanded="false" title="Theme" data-vi-title="Giao diện" aria-label="Theme" data-vi-aria-label="Giao diện"><i class="bi bi-palette"></i></button>
                        <div class="theme-menu" role="menu" hidden></div>
                    </div>
                    <a class="admin-link" href="${CHUNOM_SITE}/chunom/admin/"${isAdmin() ? '' : ' hidden'} title="Admin" data-vi-title="Quản trị" aria-label="Admin" data-vi-aria-label="Quản trị"><i class="bi bi-shield-lock"></i></a>
                    <div class="readings-switch"${onChunom ? '' : ' hidden'}>
                        <button type="button" class="rp-btn" aria-haspopup="dialog" aria-expanded="false" title="Readings of Chữ Nôm" data-vi-title="Cách đọc chữ Nôm"><i class="bi bi-sliders" aria-hidden="true"></i><span class="rp-label" data-vi="Cách đọc">Readings</span><i class="bi bi-chevron-down small"></i></button>
                        <div class="rp-panel" role="dialog" aria-label="Readings of Chữ Nôm" data-vi-aria-label="Cách đọc chữ Nôm">
                            <div class="rp-title" data-vi="Hiện cách đọc dưới chữ Nôm">Show readings under Chữ Nôm</div>
                            <div class="rp-preview"><span class="rp-han">國</span><span class="rp-now"></span></div>
                            <label class="rp-row"><input type="radio" name="rp-kind" data-k="qn"><span class="rp-txt"><b>Quốc Ngữ</b><small data-vi="chữ Latinh">the Latin alphabet</small></span><span class="rp-ex" data-ex="qn">abc</span></label>
                            <label class="rp-row"><input type="radio" name="rp-kind" data-k="qatt"><span class="rp-txt"><b>QATT</b><small>Quốc Âm Tân Tự</small></span><span class="rp-ex rd-qatt" data-ex="qatt"></span></label>
                            <label class="rp-row"><input type="radio" name="rp-kind" data-k="pa"><span class="rp-txt"><b>PA</b><small>Phiên âm tự</small></span><span class="rp-ex rd-pa" data-ex="pa"></span></label>
                            <label class="rp-row rp-ui"><input type="checkbox" data-ui><span class="rp-txt"><b data-vi="Chuyển tự giao diện">Transliterate UI</b><small data-vi="Chữ tiếng Việt của giao diện bằng chữ này">The Vietnamese texts of the interface in this script</small></span></label>
                        </div>
                    </div>
                    <div class="lang-switch" role="group" aria-label="Language">
                        <button type="button" data-lang="en">EN</button><span aria-hidden="true">|</span><button type="button" data-lang="vi">VI</button>
                    </div>
                    <div class="desk-other">
                        <button type="button" aria-haspopup="true" aria-expanded="false">${otherLabel} <i class="bi bi-chevron-down small"></i></button>
                        <div class="desk-menu">${otherLinks}</div>
                    </div>
                    <button class="navbar-toggler border-0" type="button" id="navTogglerCustom">
                        <span class="navbar-toggler-icon"></span>
                    </button>
                </div>
            </div>
        `;

        const offcanvas = document.createElement('div');
        offcanvas.className = "navmenu-backdrop offcanvas offcanvas-end text-light";
        offcanvas.id = navId;
        offcanvas.tabIndex = "-1";

        const sectionsHtml = sections.map(section => {
            const linksHtml = section.links.map(link => {
                const isActive = !section.site && (currentPath === link.url || currentPath === link.url.replace(/index\.html$/, '') || (link.barPrefix && currentPath.startsWith(link.barPrefix)));
                return `<a href="${section.site || ''}${link.url}" class="offcanvas-nav-link ${section.linkClass} ${isActive ? 'active' : ''}">
                            <i class="bi ${link.icon}"></i> <span${link.vi ? ` data-vi="${link.vi}"` : ''}>${link.name}</span>
                        </a>`;
            }).join('');
            // the block of the other site is folded in the sidebar (a click on its header opens it)
            if (section !== ownSection) return `<button type="button" class="nav-section-header nav-section-toggle ${section.themeClass}" aria-expanded="false">${section.header}<i class="bi bi-chevron-down"></i></button>
                    <div class="nav flex-column" hidden>${linksHtml}</div>`;
            return `<div class="nav-section-header ${section.themeClass}">${section.header}</div>
                    <div class="nav flex-column">${linksHtml}</div>`;
        }).join('');

        offcanvas.innerHTML = `
            <div class="offcanvas-header border-bottom border-secondary">
                <h5 class="offcanvas-title fw-bold text-white d-flex align-items-center gap-2">${navConfig.brand(logo, brandTitle, true)}</h5>
                <button type="button" class="btn-close btn-close-white" data-bs-dismiss="offcanvas"></button>
            </div>
            <div class="offcanvas-body p-0">${sectionsHtml}</div>
        `;

        offcanvas.querySelectorAll('.nav-section-toggle').forEach(btn => btn.addEventListener('click', () => {
            const open = btn.getAttribute('aria-expanded') !== 'true';
            btn.setAttribute('aria-expanded', open);
            btn.nextElementSibling.hidden = !open;
        }));

        // bottom bar for phones: only the links of the block of this page; not on the immersive page
        const ownBottomBar = /\/immersive\.html$/.test(currentPath);
        if (!ownBottomBar) {
            const block = sections.find(sec => sec.links.some(l => l.bar));
            const own = sections.find(sec => sec.linkClass === navConfig.own) || block;
            const barLinks = own.links.filter(l => l.bar).sort((a, b) => (a.barOrder ?? 0) - (b.barOrder ?? 0)).map(link => {
                const isActive = currentPath === link.url || currentPath === link.url.replace(/index\.html$/, '') || (link.barPrefix && currentPath.startsWith(link.barPrefix));   // barPrefix: every page of a folder (the lessons of /learn/)
                return `<a href="${link.barUrl || link.url}"${link.barUrl ? ` data-href-en="${link.barUrl}" data-href-vi="${link.barUrlVi || link.barUrl}"` : ''} class="${isActive ? 'active' : ''}"><i class="bi ${link.icon}"></i><span${link.barVi ? ` data-vi="${link.barVi}"` : ''}>${link.bar}</span></a>`;
            }).join('');
            const bar = document.createElement('nav');
            bar.className = 'bottom-bar';
            bar.setAttribute('aria-label', 'Main');
            bar.style.setProperty('--bar-accent', navConfig.accent);
            bar.innerHTML = `${barLinks}<button type="button" id="barMenu"><i class="bi bi-list"></i>Menu</button>`;
            document.body.appendChild(bar);
            document.body.classList.add('has-bottom-bar');
            // a bar entry can lead to another address in Vietnamese (the Unicode draft)
            const barHrefs = () => bar.querySelectorAll('[data-href-vi]').forEach(a => { a.href = Lang.current === 'vi' ? a.dataset.hrefVi : a.dataset.hrefEn; });
            barHrefs();
            document.addEventListener('langchange', barHrefs);
            bar.querySelector('#barMenu').addEventListener('click', () => document.getElementById('navTogglerCustom').click());
            // hide it while the on-screen keyboard is open (the visual viewport is much shorter than the window)
            // or while the user has put the cursor in a text field and the window is lower than wide (a field focused by the page itself does not count)
            let keyboard = false, field = false, lastTouch = 0;
            const update = () => {
                // a focused field hides it only while the window is lower than wide (the keyboard is up); with the keyboard closed and the cursor still in the field it comes back
                const hide = keyboard || (field && window.innerHeight < window.innerWidth);
                bar.classList.toggle('typing', hide);
                document.body.classList.toggle('bar-typing', hide);
            };
            const isField = el => el && el.matches && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]), textarea, [contenteditable=true]');
            ['pointerdown', 'touchstart', 'keydown'].forEach(t => document.addEventListener(t, () => { lastTouch = Date.now(); }, true));
            document.addEventListener('focusin', e => { if (isField(e.target) && Date.now() - lastTouch < 800) { field = true; update(); } });
            document.addEventListener('focusout', () => { field = false; update(); });
            window.addEventListener('resize', update);
            if (window.visualViewport) {
                const vv = window.visualViewport;
                vv.addEventListener('resize', () => { keyboard = window.innerHeight - vv.height > 150; update(); });
            }
            // the safe area below the bar needs viewport-fit=cover
            const viewport = document.querySelector('meta[name="viewport"]');
            if (viewport && !/viewport-fit/.test(viewport.content)) viewport.content += ', viewport-fit=cover';
        }

        // dropdown of the other site: click opens, a click elsewhere or Escape closes
        const other = header.querySelector('.desk-other');
        const otherButton = other.querySelector('button');
        const closeOther = () => { other.classList.remove('open'); otherButton.setAttribute('aria-expanded', 'false'); };
        otherButton.addEventListener('click', () => { const open = other.classList.toggle('open'); otherButton.setAttribute('aria-expanded', open); });
        document.addEventListener('click', e => { if (!other.contains(e.target)) closeOther(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') closeOther(); });

        // language switch EN | VI next to the menu button; the choice is remembered (Lang.set)
        const langButtons = header.querySelectorAll('.lang-switch button');
        const markLang = () => langButtons.forEach(b => { const on = b.dataset.lang === Lang.current; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
        langButtons.forEach(b => b.addEventListener('click', () => {
            Lang.set(b.dataset.lang);
            // a page with a copy in the other language (vi.html of the homepage, qatt-vi.html of qatt.html) names it in
            // <link rel="alternate" hreflang="…">: EN | VI goes there (same origin, only the path of the link)
            const twin = !onChunom && document.querySelector(`link[rel="alternate"][hreflang="${b.dataset.lang}"]`);
            const path = twin && new URL(twin.href).pathname;
            if (path && path !== location.pathname && !(path === '/' && location.pathname === '/index.html')) location.href = path + location.hash;
        }));
        document.addEventListener('langchange', markLang);
        markLang();

        // theme: the palette button opens the list of Theme.list; a choice is remembered (Theme.set), a click outside or Esc closes the list
        const themeBtn = header.querySelector('.theme-switch > button'), themeMenu = header.querySelector('.theme-menu');
        for (const [name, [en, vi]] of [["", ["Default", "Mặc định"]], ...Object.entries(Theme.list)]) {
            const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.theme = name;
            const s = document.createElement('span'); s.textContent = en; if (vi !== en) s.setAttribute('data-vi', vi);
            b.append(s); themeMenu.append(b);
        }
        const markTheme = () => themeMenu.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.theme === Theme.current));
        const closeTheme = () => { themeMenu.hidden = true; themeBtn.setAttribute('aria-expanded', 'false'); };
        themeBtn.addEventListener('click', e => { e.stopPropagation(); const open = themeMenu.hidden; themeMenu.hidden = !open; themeBtn.setAttribute('aria-expanded', String(open)); });
        themeMenu.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { if (b.dataset.theme) Theme.set(b.dataset.theme); else Theme.reset(); closeTheme(); } });
        document.addEventListener('click', e => { if (!themeMenu.hidden && !e.target.closest('.theme-switch')) closeTheme(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTheme(); });
        document.addEventListener('themechange', markTheme);
        markTheme();

        document.body.style.paddingTop = "60px";
        document.body.prepend(header);
        // the tiles: all of them if they fit (the controls on the right do not wrap to a second row), else compact, else icons only
        const tilesUl = header.querySelector('.desk-tiles'), deskBrand = header.querySelector('.navbar-brand');
        const wrapped = () => [...deskBrand.parentElement.children].some(el => el.offsetParent && el.getBoundingClientRect().top > deskBrand.getBoundingClientRect().top + deskBrand.offsetHeight / 2) || tilesUl.scrollWidth > tilesUl.clientWidth;
        const fitDesk = () => {
            header.classList.remove('compact'); tilesUl.classList.remove('icons-only');
            if (!tilesUl.offsetParent || !wrapped()) return;
            header.classList.add('compact');
            if (wrapped()) tilesUl.classList.add('icons-only');
        };
        tilesUl.querySelector('.desk-menu-btn').addEventListener('click', () => document.getElementById('navTogglerCustom').click());
        fitDesk();
        window.addEventListener('resize', fitDesk);
        document.addEventListener('langchange', fitDesk);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitDesk);
        window.addEventListener('load', fitDesk);
        // the readings (Readings), on the Chunom site: a button "Readings" (a sliders icon), a panel with the three kinds (each with the reading of 國 as an example)
        const rd = header.querySelector('.readings-switch'), rdBtn = rd.querySelector('.rp-btn');
        const markReadings = () => {
            rd.querySelectorAll('input[data-k]').forEach(i => { i.checked = Readings.state[i.dataset.k]; });
            const uiBox = rd.querySelector('input[data-ui]'), en = Lang.current !== 'vi';
            uiBox.checked = Readings.state.ui; uiBox.disabled = en; uiBox.closest('label').classList.toggle('off', en);   // English: no Vietnamese texts, greyed out
            rd.querySelectorAll('.rp-now').forEach(e => Readings.fill(e, 'quốc'));
        };
        const examples = () => Readings.ready().then(() => rd.querySelectorAll('[data-ex]').forEach(e => { e.textContent = e.dataset.ex === 'qn' ? 'abc' : Readings.text('quốc', e.dataset.ex); }));
        const closeRd = () => { rd.classList.remove('open'); rdBtn.setAttribute('aria-expanded', 'false'); };
        rdBtn.addEventListener('click', () => { const open = rd.classList.toggle('open'); rdBtn.setAttribute('aria-expanded', open); if (open) examples(); });
        rd.addEventListener('change', e => {
            const i = e.target.closest('input[data-k]'); if (i && i.checked) Readings.set(i.dataset.k);
            if (e.target.matches('input[data-ui]')) Readings.setUi(e.target.checked);
        });
        document.addEventListener('langchange', markReadings);
        document.addEventListener('click', e => { if (!rd.contains(e.target)) closeRd(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape') closeRd(); });
        document.addEventListener('readingschange', markReadings);
        markReadings();
        document.body.appendChild(offcanvas);
        if (!ownBottomBar) injectFooter(navConfig.license);

        const initOffcanvas = () => {
            const toggler = document.getElementById('navTogglerCustom');
            const offcanvasEl = document.getElementById(navId);
            
            if (toggler && offcanvasEl && typeof bootstrap !== 'undefined') {
                const bsOffcanvas = new bootstrap.Offcanvas(offcanvasEl);
                toggler.addEventListener('click', (e) => {
                    e.preventDefault();
                    bsOffcanvas.toggle();
                });
            } else if (typeof bootstrap === 'undefined') {
                setTimeout(initOffcanvas, 200);
            }
        };
        initOffcanvas();
    }

    function injectToTop() {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'to-top';
        button.setAttribute('aria-label', 'Back to top'); button.setAttribute('data-vi-aria-label', 'Lên đầu trang');
        button.innerHTML = '<i class="bi bi-arrow-up"></i>';
        button.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
        window.addEventListener('scroll', () => button.classList.toggle('show', window.scrollY > 400), { passive: true });
        document.body.appendChild(button);
    }

    // Invitation to help check the dictionaries (popup ChunomReview of /chunom/js/review.js): only on chunom.org (not qatt.org), for everybody (signed in or
    // not: the popup asks for the sign-in); not on the review page itself, not in a frame. A small round badge at the top right below the menu bar shows the
    // bubble (a second click closes it). Only with REVIEW_HELP: at most once per HELP_EVERY (localStorage.helpInvite = the time it was shown) a speech bubble comes out of the badge with a request to check a reading (a static picture of a scan on the left),
    // one button and a small ×: when the popup of a character (#detailModal of detail.js) has been closed, or else 3 s into the second page view of the visit
    // (sessionStorage.helpViews). × sends it back into the badge, which then bounces (also when the review popup closes). Details: docs/sites/navigation.md (private).
    function injectHelp() {
        const HELP_EVERY = 24 * 60 * 60 * 1000;   // ms between two bubbles: at most once a day (the owner, 2026-12-06)
        if (location.hostname !== "chunom.org" || window.top !== window || /^\/chunom\/review\//.test(location.pathname)) return;
        const A = 'var(--accent, #a8362a)', EDGE = 'color-mix(in srgb, var(--accent, #a8362a) 45%, transparent)', BG = 'var(--bs-body-bg, #fff)';
        const style = document.createElement('style');
        style.textContent = `
            /* the badge at the top right below the menu bar (top is set in place()), away from the button to the top */
            .help-badge { position: fixed; right: 1rem; top: 4.5rem; z-index: 1020; width: 2.75rem; height: 2.75rem; padding: 0; border: 1.5px solid ${A}; border-radius: 50%; background: ${BG}; color: ${A}; font-size: 1.3rem; line-height: 1; display: flex; align-items: center; justify-content: center; box-shadow: 0 .2rem .7rem rgba(0, 0, 0, .25); }
            .help-badge:hover { filter: brightness(.95); }
            .help-badge.away { display: none; }
            .help-badge .help-ring { position: absolute; inset: -1.5px; border-radius: 50%; border: 2px solid ${A}; opacity: 0; pointer-events: none; }
            /* grows a little with a spring and settles back with a small bounce, with a thin ring that spreads out twice: when the bubble or the popup has closed */
            .help-badge.pop { animation: help-zoom .7s linear; }
            @keyframes help-zoom {
                0% { transform: scale(1); animation-timing-function: cubic-bezier(.3, 1.4, .5, 1); }
                35% { transform: scale(1.22); animation-timing-function: ease-in-out; }
                65% { transform: scale(.96); animation-timing-function: ease-in-out; }
                85% { transform: scale(1.03); animation-timing-function: ease-in-out; }
                100% { transform: scale(1); }
            }
            .help-badge.pop .help-ring { animation: help-ring 1s cubic-bezier(.2, .6, .3, 1) .12s 2; }
            @keyframes help-ring { 0% { transform: scale(1); opacity: .75; } 100% { transform: scale(2.3); opacity: 0; border-width: .5px; } }
            /* the speech bubble below the badge, its arrow pointing up to it; it grows out of the badge and shrinks back into it */
            .help-bubble { position: fixed; right: .6rem; z-index: 1020; width: min(21rem, calc(100vw - 1.2rem)); display: grid; grid-template-columns: 6.5rem minmax(0, 1fr); border-radius: 1rem; background: ${BG}; color: var(--ink, var(--bs-body-color, #222)); box-shadow: 0 0 0 1.5px ${EDGE}, 0 .8rem 2rem rgba(0, 0, 0, .25); transform-origin: calc(100% - 1.775rem) -.7rem; font-size: .9rem; line-height: 1.35; animation: help-in .45s cubic-bezier(.3, 1.45, .5, 1) both; }
            .help-bubble::before { content: ""; position: absolute; top: -.5rem; right: 1.3rem; width: .95rem; height: .95rem; background: ${BG}; transform: rotate(45deg); box-shadow: -1.5px -1.5px 0 ${EDGE}; border-radius: 3px 0 0 0; }
            .help-bubble.out { animation: help-out .3s cubic-bezier(.5, 0, .75, .3) both; }
            @keyframes help-in { 0% { opacity: 0; transform: scale(.2); } 40% { opacity: 1; } 100% { opacity: 1; transform: scale(1); } }
            @keyframes help-out { 0% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(.15); } }
            /* on the left a picture of a scan (static: the entry chanh of Bonet, framed), filling the whole height as in a scan viewer */
            .help-bubble .help-scan { background: #fff url(/chunom-assets/review/help-chanh.webp) 46% 45% / cover no-repeat; border-radius: 1rem 0 0 1rem; box-shadow: inset -1px 0 0 ${EDGE}; }
            .help-bubble .help-main { min-width: 0; padding: .85rem .9rem .75rem; }
            .help-bubble .help-q { opacity: .8; font-size: .85rem; padding-right: 1rem; }
            .help-bubble .help-q b { display: block; opacity: 1; font-size: .98rem; font-weight: 600; margin-bottom: .15rem; }
            .help-bubble .help-foot { display: flex; align-items: center; justify-content: space-between; gap: .6rem; margin-top: .75rem; }
            .help-bubble .help-all { color: inherit; opacity: .65; font-size: .82rem; text-decoration: none; white-space: nowrap; }
            .help-bubble .help-all:hover { opacity: 1; text-decoration: underline; }
            .help-bubble .help-go { border: 0; border-radius: 2rem; padding: .4rem 1.05rem; background: ${A}; color: #fff; font-weight: 600; font-size: .88rem; white-space: nowrap; }
            .help-bubble .help-go:hover { background: color-mix(in srgb, ${A} 85%, #000); }
            .help-bubble .help-x { position: absolute; z-index: 1; top: .35rem; right: .35rem; width: 1.7rem; height: 1.7rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: inherit; opacity: .6; font-size: 1.2rem; line-height: 1; }
            .help-bubble .help-x:hover { opacity: 1; background: color-mix(in srgb, currentColor 8%, transparent); }
            @media (prefers-reduced-motion: reduce) { .help-badge.pop, .help-badge.pop .help-ring, .help-bubble, .help-bubble.out { animation: none; } }
        `;
        document.head.appendChild(style);
        let badge = null, bubble = null, loading = null, shown = false, opening = false, running = null;
        const load = () => loading || (loading = new Promise((ok, fail) => {
            if (window.ChunomReview) return ok();
            const sc = document.createElement('script');
            sc.src = '/chunom/js/review.js'; sc.onload = () => ok(); sc.onerror = () => { loading = null; fail(); };
            document.head.appendChild(sc);
        }));
        // is a review running? The same test as the review page (/chunom/review/: Start only then): a project with places in progress or open;
        // asked once per page, when the bubble is first wanted (it loads review.js and Supabase); on an error as if one were running
        const isRunning = () => running || (running = load().then(() => window.ChunomReview.progress())
            .then(list => (list || []).some(g => g.running !== false && g.items > 0 && (g.in_progress || g.open)), () => true));   // not the projects of a finished group
        // below the menu bar, whatever its height is (the bar changes between phone and desktop); the bubble below the badge
        function place() {
            const bar = document.querySelector('.navbar.fixed-top');
            const top = (bar ? bar.getBoundingClientRect().bottom : 56) + 10;
            badge.style.top = top + 'px';
            if (bubble) bubble.style.top = (top + badge.offsetHeight + 12) + 'px';
        }
        function pop() {
            badge.classList.remove('pop'); void badge.offsetWidth; badge.classList.add('pop');
            badge.querySelector('.help-ring').addEventListener('animationend', () => badge.classList.remove('pop'), { once: true });   // the ring runs longest
        }
        // while the review popup is open the badge is away; it comes back with its bounce when the popup closes (at once if the popup cannot be loaded)
        function openPopup() {
            if (bubble) { bubble.remove(); bubble = null; }
            badge.classList.add('away');
            load().then(() => window.ChunomReview.open({ batch: 10 })).catch(() => badge.classList.remove('away'));
        }
        document.addEventListener('close', e => {   // a close event does not bubble: listen while it goes down
            if (e.target.matches && e.target.matches('dialog.crv')) setTimeout(() => { badge.classList.remove('away'); place(); pop(); }, 150);
        }, true);
        function closeBubble(bounce = true) {   // × : back into the badge, which bounces; a click on the badge closes it without the bounce
            if (!bubble) return;
            const b = bubble; bubble = null;
            b.classList.add('out');
            const done = () => { b.remove(); if (bounce) pop(); };
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else b.addEventListener('animationend', done, { once: true });
        }
        // by itself (manual false): once per page and per HELP_EVERY; from the badge (manual true): always, and it does not count for HELP_EVERY
        // without a running review (the owner, 2026-12-13) it never comes out by itself, and from the badge it says so, without Check it
        async function showBubble(manual = false) {
            if (bubble || opening || badge.classList.contains('away') || (!manual && shown)) return;   // not twice, and not over the review popup
            opening = true;
            const live = await isRunning();
            opening = false;
            if (bubble || badge.classList.contains('away')) return;
            if (!manual) {
                if (shown || !live) return;
                shown = true;
                try { localStorage.setItem('helpInvite', JSON.stringify({ t: Date.now() })); } catch (e) {}
            }
            bubble = document.createElement('div');
            bubble.className = 'help-bubble'; bubble.setAttribute('role', 'dialog'); bubble.setAttribute('aria-label', 'Help check the dictionaries'); bubble.setAttribute('data-vi-aria-label', 'Giúp kiểm tra các từ điển');
            // a picture of what is checked (static) and the request
            bubble.innerHTML = '<span class="help-scan" aria-hidden="true"></span><div class="help-main">'
                + '<button type="button" class="help-x" aria-label="Close" data-vi-aria-label="Đóng">×</button>'
                + (live ? '<div class="help-q"><b data-vi="Bạn kiểm tra giúp cách đọc này nhé?">Can you check this reading?</b>' + '<span data-vi="Một số cách đọc trong các từ điển cổ bị sai. Mỗi câu trả lời của bạn giúp sửa lại cho mọi người.">Some readings in our old dictionaries are wrong. Every answer you give corrects them for everyone.</span></div>'
                    : '<div class="help-q"><b data-vi="Hiện không có đợt kiểm tra nào đang diễn ra.">There are no reviews running at the moment.</b></div>')
                + '<div class="help-foot"><a class="help-all" href="/chunom/review/" data-vi="Tất cả dự án">All projects</a>' + (live ? '<button type="button" class="help-go" data-vi="Kiểm tra">Check it</button>' : '') + '</div></div>';
            bubble.querySelector('.help-x').addEventListener('click', () => closeBubble(true));
            if (live) bubble.querySelector('.help-go').addEventListener('click', openPopup);
            document.body.appendChild(bubble);
            place();
        }
        badge = document.createElement('button');
        badge.type = 'button'; badge.className = 'help-badge';
        badge.title = 'Help check the dictionaries'; badge.setAttribute('data-vi-title', 'Giúp kiểm tra các từ điển');
        badge.setAttribute('aria-label', 'Help check the dictionaries'); badge.setAttribute('data-vi-aria-label', 'Giúp kiểm tra các từ điển');
        badge.innerHTML = '<span class="help-ring"></span><i class="bi bi-patch-check"></i>';
        badge.addEventListener('click', () => bubble ? closeBubble(false) : showBubble(true));   // the badge shows the request first; Check it opens the popup
        if (REVIEW_HELP) document.body.appendChild(badge);   // off: no badge (the owner, 2026-12-27); the popup still resumes after a sign-in
        place();
        window.addEventListener('resize', place);
        // back from the sign-in that the review popup asked for (the page was reloaded; review.js keeps its options in sessionStorage.chunomReviewResume):
        // load review.js at once, so that it opens the popup again; no bubble on this page
        let resuming = false;
        try { resuming = !!sessionStorage.getItem('chunomReviewResume'); } catch (e) {}
        if (resuming) { shown = true; load().catch(() => {}); }
        let last = 0, views = 0;
        try { last = Number((JSON.parse(localStorage.getItem('helpInvite')) || {}).t) || 0; } catch (e) {}
        try { views = Number(sessionStorage.getItem('helpViews')) + 1; sessionStorage.setItem('helpViews', String(views)); } catch (e) {}
        if (!REVIEW_HELP || Date.now() - last < HELP_EVERY) return;   // REVIEW_HELP off: the bubble only from the badge
        // the moment: a character popup was closed (Bootstrap's hidden.bs.modal bubbles), or the second page view of the visit
        document.addEventListener('hidden.bs.modal', e => { if (e.target.id === 'detailModal') setTimeout(showBubble, 400); });
        if (views >= 2) setTimeout(showBubble, 3000);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            injectDependencies();
            injectNav();
            injectToTop();
            injectHelp();
        });
    } else {
        injectDependencies();
        injectNav();
        injectToTop();
        injectHelp();
    }
})();

// ---------- Visit counter ----------
// Counts the visits in Supabase (tools/db/visits.sql): only numbers, no cookie, no id, no address of the page. It counts only on qatt.org and chunom.org,
// only when somebody uses the page (tap, key, mouse wheel or button; so most bots do not count) and not for browsers that name themselves as bots.
// localStorage "qv" = { d: the UTC day of the last count, t: the time of the last activity }: once per browser and day = a visitor, a pause of more
// than 30 minutes = a new visit (with the country from the request and the time zone, count_geo). Every page that is used also counts one page view (path, language, device, rough region; tools/db/page_views.sql). kind: "account" if the session of the browser is a signed-in user, else "anonymous".
// Admins (app_metadata.is_admin in the session of the browser) are not counted; localStorage.qv_off = "1" (set by an admin session on every page of a site, and by admin/admin.js) switches it off in a browser that is not signed in.
(function() {
    try {
        const SITE = location.hostname === "qatt.org" ? "qatt.org" : location.hostname === "chunom.org" ? "chunom.org" : null;
        const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|python|curl|wget|httpclient|java\//i;
        if (!SITE || navigator.webdriver || BOT.test(navigator.userAgent)) return;
        const SUPABASE = "https://kfgqhhmdzboszpwsqkxt.supabase.co", KEY = "sb_publishable_99iUsu3_BQ6mp1TbZUEWlw_iVhDJhPi";
        const PAUSE = 30 * 60 * 1000, EVENTS = ["pointerdown", "keydown", "touchstart", "wheel"];   // no "scroll": a page that restores or sets its position fires it without anybody
        const read = () => { try { return JSON.parse(localStorage.getItem("qv")) || {}; } catch (e) { return {}; } };
        const write = s => { try { localStorage.setItem("qv", JSON.stringify(s)); } catch (e) {} };
        const kind = () => {
            try {
                const u = (JSON.parse(localStorage.getItem("sb-kfgqhhmdzboszpwsqkxt-auth-token")) || {}).user;
                if (u && u.app_metadata && u.app_metadata.is_admin === true) { try { localStorage.setItem("qv_off", "1"); } catch (e) {} return "admin"; }   // admins are not counted, and this browser stays out after signing out (as admin/admin.js does)
                return u && u.is_anonymous === false ? "account" : "anonymous";
            }
            catch (e) { return "anonymous"; }
        };
        const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { return ""; } };
        const call = (fn, body) => fetch(SUPABASE + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
        // events (tools/db/events.sql): QattStats.event("font_download", "pen"), also by a click on a tag with data-stat="event:detail" (the country comes from the request, the time zone from here)
        const seen = new Set();   // downloads count once per open page (the same file again on this page does not count; a new page load does)
        window.QattStats = { event: (name, detail) => {
            try { if (kind() === "admin" || localStorage.getItem("qv_off")) return; } catch (e) { return; }
            if (/_download$/.test(name)) { const k = name + ":" + (detail || ""); if (seen.has(k)) return; seen.add(k); }
            call("count_event", { p_site: SITE, p_event: name, p_detail: detail || "", p_tz: tz() });
        } };
        document.addEventListener("click", e => {
            const a = e.target && e.target.closest && e.target.closest("[data-stat]");
            if (a && e.isTrusted !== false) { const [name, detail] = a.dataset.stat.split(":"); window.QattStats.event(name, detail); }
        }, true);
        // what a page view says (tools/db/page_views.sql): the path only (no parameters, no #; the file index.html is its folder), the language of the page,
        // the kind of device by the width of the window, a rough region by the time zone; nothing that identifies a browser
        const view = () => {
            const page = location.pathname.replace(/index\.html$/, "") || "/";
            const lang = typeof Lang !== "undefined" && (Lang.current === "en" || Lang.current === "vi") ? Lang.current : "other";
            const w = innerWidth, device = w < 768 ? "phone" : w < 1200 ? "tablet" : "desktop";
            let zone = ""; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
            const region = /^Asia\/(Ho_Chi_Minh|Saigon)$/.test(zone) ? "vietnam" : /^Asia\//.test(zone) ? "asia" : /^Europe\//.test(zone) ? "europe" : /^America\//.test(zone) ? "americas"
                : /^Africa\//.test(zone) ? "africa" : /^(Australia|Pacific)\//.test(zone) ? "oceania" : "other";
            return { p_site: SITE, p_page: page, p_lang: lang, p_device: device, p_region: region };
        };
        // the active time of a page that was used (tools/db/page_time.sql): the seconds in which the page is visible and something was done in the last minute;
        // sent once when the page is left or hidden (fetch with keepalive, like a beacon but with the headers that Supabase needs)
        const startTime = v => {
            let active = 0, last = Date.now(), sent = false;
            const touch = () => { last = Date.now(); };
            EVENTS.forEach(ev => addEventListener(ev, touch, { passive: true }));
            const timer = setInterval(() => { if (document.visibilityState === "visible" && Date.now() - last < 60000) active++; }, 1000);
            const send = () => {
                if (sent || active < 1) return;
                sent = true; clearInterval(timer);
                call("count_time", { p_site: v.p_site, p_page: v.p_page, p_lang: v.p_lang, p_device: v.p_device, p_seconds: Math.min(active, 1800) });
            };
            document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(); });
            addEventListener("pagehide", send);
        };
        const count = e => {
            if (e && e.isTrusted === false) return;   // events made by a script
            EVENTS.forEach(ev => removeEventListener(ev, count));
            const s = read(), now = Date.now(), today = new Date().toISOString().slice(0, 10);
            const newVisitor = s.d !== today, newVisit = newVisitor || !s.t || now - s.t > PAUSE;
            write({ d: today, t: now });
            const k = kind();
            if (k === "admin") return;
            const v = view();
            call("count_view", v);
            startTime(v);   // every page that is used counts once (tools/db/page_views.sql)
            if (newVisit) { call("count_visit", { p_site: SITE, p_kind: k, p_new_visitor: newVisitor }); call("count_geo", { p_site: SITE, p_tz: tz() }); }   // country and time zone of the visit (tools/db/events.sql)
        };
        if (kind() === "admin" || localStorage.getItem("qv_off")) return;   // an admin session sets qv_off at once, on this site too (the flag is per origin)
        EVENTS.forEach(e => addEventListener(e, count, { passive: true }));
        // when the page is left the time of the last activity is stored, so a pause is measured from there
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState !== "hidden") return;
            const s = read();
            if (s.d) { s.t = Date.now(); write(s); }
        });
    } catch (e) { /* the counter must never disturb a page */ }
})();
