/*
The pages of the Bookshelf (shelf/, written by js/shelf-page.js from the database, which loads this script afterwards): one script for all of them.

  - above the text: the readings (the <rt> of every <ruby>), three buttons, one of them on (as the radios of the panel Readings of the menu bar): PA (Phiên âm tự, /chunom/pa/: a reading
    that the eye does not take in at once, read only when wanted), QATT and Quốc Ngữ; PA and QATT are written by PaText and QattText of qatt.org from the Quốc Ngữ
    (which stays in data-qn); and the switches IDS
    (off by default: the IDS sequences are drawn with KAGE; on: they are shown as text) and, for a work that has translated passages (.tr, below their last line), Translation (on by default, hidden with .shelf-no-trans);
    the readings are one setting of the whole site (Readings of navigation.js, localStorage.readings1; also switched in the bars of the site and used by the detail popup),
    the toolbar is the Bookshelf's own, sticky above the text; IDS and Translation are kept in localStorage.shelf1 = { ids, trans } (its older readings are taken over by Readings once)
  - the IDS sequences of characters that are not in Unicode (span.ids.open[data-ids]) are drawn by the IDS renderer (js/ids-render.js) (js/ids-render.js: the parts in the size and
    form they have in real characters) and highlighted; a sequence with a part it has no data for is drawn with KAGE from GlyphWiki in fixed boxes; what cannot be drawn stays text
  - span.kage[data-char] / [data-ids] (the table of the IDS sequences): a character of Unicode, or an IDS sequence, drawn with KAGE from its GlyphWiki glyph
  - a character of U+20000 and up in the text (span.cjk): shown as itself if the device has a font for it, else as ■ (the code point is in the title)
  - a hint (.legend) when the page has IDS sequences

Loaded only by the pages of shelf/ (a work: the switches and IDS; the table of contents: IDS). Whatever it needs from qatt.org it loads when it is needed (IDS: kage-engine.min.js, ids-render.js).
*/
(function () {
  var QATT = new URL('../', document.currentScript ? document.currentScript.src : 'https://chunom.org/chunom/js/shelf.js').href;   // /chunom/: the shared files (vendor/, js/) of chunom.org
  var read = document.querySelector('article.read');   // the table of contents has none: only the IDS sequences are drawn there

  // ids and trans of the Bookshelf; the readings are the setting of the whole site, Readings of navigation.js (localStorage.readings1)
  var state = { ids: false, trans: true };
  try { var stored = JSON.parse(localStorage.getItem('shelf1') || '{}'); state.ids = !!stored.ids; state.trans = stored.trans !== false; } catch (e) { /* storage may be blocked */ }
  var save = function () { try { localStorage.setItem('shelf1', JSON.stringify(state)); } catch (e) { /* ignore */ } };
  var T = function (en, vi) { return window.Lang && Lang.t ? Lang.t(en, vi) : en; };

  var loaded = {};
  function load(src) {   // one script, once
    if (!loaded[src]) loaded[src] = new Promise(function (ok, fail) {
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { fail(new Error(src)); }; document.head.appendChild(s);
    });
    return loaded[src];
  }

  if (read) (function () {
  // ---------- the switches ----------
    var bar = document.createElement('div');
    bar.className = 'shelf-tools';
    bar.innerHTML = '<div class="reading-mode" role="group" aria-label="Readings" data-vi-aria-label="Cách đọc"><span class="lbl" data-vi="Cách đọc">Readings</span>' +
      '<button type="button" data-mode="pa" title="Phiên âm tự">PA</button><button type="button" data-mode="qatt" title="Quốc Âm Tân Tự">QATT</button><button type="button" data-mode="qn">Quốc Ngữ</button>' +
      '<a class="what" href="/chunom/pa/" target="_blank" rel="noopener" title="Phiên âm tự" data-vi-title="Phiên âm tự">?</a></div>' +
      '<div class="form-check form-switch"><input class="form-check-input" type="checkbox" role="switch" id="sh-ids"><label class="form-check-label" for="sh-ids" data-vi="IDS">IDS</label></div>';
    var hasTrans = !!read.querySelector('.tr');   // only a work with translated passages has the switch
    if (hasTrans) bar.insertAdjacentHTML('beforeend', '<div class="form-check form-switch"><input class="form-check-input" type="checkbox" role="switch" id="sh-trans"><label class="form-check-label" for="sh-trans" data-vi="Bản dịch">Translation</label></div>');
    read.parentNode.insertBefore(bar, read);   // above the text, sticky under the bars
    var modeButtons = bar.querySelectorAll('[data-mode]'), idsBox = bar.querySelector('#sh-ids');
    idsBox.addEventListener('change', function () { state.ids = idsBox.checked; save(); showIds(); });
    idsBox.checked = state.ids;
    var transBox = bar.querySelector('#sh-trans');
    if (transBox) {
      transBox.addEventListener('change', function () { state.trans = transBox.checked; save(); document.body.classList.toggle('shelf-no-trans', !state.trans); });
      transBox.checked = state.trans; document.body.classList.toggle('shelf-no-trans', !state.trans);
    }

    // the readings: every <rt> keeps its Quốc Ngữ in data-qn; Readings.fill writes the readings shown into it (the same setting as the switches of the bars)
    var rts = read.querySelectorAll('rt');
    rts.forEach(function (rt) { rt.dataset.qn = rt.textContent; });
    function apply() {
      modeButtons.forEach(function (b) { var on = !!Readings.state[b.dataset.mode]; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
      var shown = Readings.shown();
      document.body.classList.toggle('shelf-no-ruby', !shown.length);
      read.dataset.ruby = shown.length ? shown.join(' ') : 'off';
      rts.forEach(function (rt) { Readings.fill(rt, rt.dataset.qn); });
    }
    modeButtons.forEach(function (b) { b.addEventListener('click', function () { Readings.toggle(b.dataset.mode); }); });
    document.addEventListener('readingschange', apply);
    if (window.Readings) apply(); else bar.querySelector('.reading-mode').hidden = true;   // an older navigation.js in the cache: the readings stay Quốc Ngữ
  })();

  // ---------- IDS sequences: drawn with KAGE ----------
  var ARITY = { '⿰': 2, '⿱': 2, '⿲': 3, '⿳': 3, '⿴': 2, '⿵': 2, '⿶': 2, '⿷': 2, '⿸': 2, '⿹': 2, '⿺': 2, '⿻': 2, '⿼': 2, '⿽': 2, '⿾': 1, '⿿': 1 };
  var FULL = [0, 0, 200, 200];
  var BOX = {   // boxes [x1, y1, x2, y2] of the operands in the 200 x 200 glyph
    '⿰': [[0, 0, 100, 200], [100, 0, 200, 200]], '⿱': [[0, 0, 200, 100], [0, 100, 200, 200]],
    '⿲': [[0, 0, 67, 200], [67, 0, 133, 200], [133, 0, 200, 200]], '⿳': [[0, 0, 200, 67], [0, 67, 200, 133], [0, 133, 200, 200]],
    '⿴': [FULL, [50, 50, 150, 150]], '⿵': [FULL, [50, 70, 150, 200]], '⿶': [FULL, [50, 0, 150, 130]], '⿷': [FULL, [70, 50, 200, 150]],
    '⿸': [FULL, [70, 70, 200, 200]], '⿹': [FULL, [0, 70, 130, 200]], '⿺': [FULL, [70, 0, 200, 130]], '⿻': [FULL, FULL],
    '⿼': [FULL, [70, 0, 200, 130]], '⿽': [FULL, [70, 70, 200, 200]], '⿾': [FULL], '⿿': [FULL]
  };
  var GLYPHWIKI = 'https://glyphwiki.org/api/glyph?name=';

  function parseIds(s) {   // "⿰辶芇" -> { op, args } | { ch }; null if it is no valid IDS
    var chars = Array.from(s), i = 0;
    function node() {
      var c = chars[i++];
      if (c === undefined) throw 0;
      if (ARITY[c]) { var args = []; for (var n = 0; n < ARITY[c]; n++) args.push(node()); return { op: c, args: args }; }
      return { ch: c };
    }
    try { var t = node(); return i === chars.length ? t : null; } catch (e) { return null; }
  }
  var partName = function (ch) { return 'u' + ch.codePointAt(0).toString(16); };
  function compose(tree, buhin, parts, key) {   // KAGE data of the sequence into buhin; returns the name of the glyph
    if (tree.ch) { parts[partName(tree.ch)] = 1; return partName(tree.ch); }
    var boxes = BOX[tree.op];
    buhin[key] = tree.args.map(function (a, n) { return '99:0:0:' + (boxes[n] || FULL).join(':') + ':' + compose(a, buhin, parts, key + '_' + n); }).join('$');
    return key;
  }
  var cache = {}, pending = {};
  function loadPart(name) {   // GlyphWiki data of a part, and recursively of the glyphs it uses (the promise, not the cache: a part in the cache may still wait for its own parts)
    if (!pending[name]) pending[name] = fetch(GLYPHWIKI + name).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
      if (!j || !j.data) throw 0;
      cache[name] = j.data;
      var used = [];
      j.data.split('$').forEach(function (l) { var f = l.split(':'); if (f[0] === '99' && f[7]) used.push(f[7].split('@')[0]); });
      return Promise.all(used.map(loadPart));
    });
    return pending[name];
  }
  function drawIds(tree, key) {
    var buhin = {}, parts = {}, top = compose(tree, buhin, parts, key);
    return Promise.all(Object.keys(parts).map(loadPart)).then(function () {
      var k = new Kage();
      k.kShotai = k.kMincho;
      Object.keys(cache).forEach(function (n) { k.kBuhin.push(n, cache[n]); });
      Object.keys(buhin).forEach(function (n) { k.kBuhin.push(n, buhin[n]); });
      var p = new Kage.Polygons();
      k.makeGlyph(p, top);
      var svg = p.generateSVG().replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/fill="black"/g, 'fill="currentColor"');   // KAGE writes black into the drawing: take the colour of the text
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="1.3em" height="1.3em" fill="currentColor">' + svg + '</svg>';
    });
  }
  // the drawings of the IDS renderer (js/ids-render.js) (its web service, js/ids-render.js); the drawing from GlyphWiki in fixed boxes (drawIds) only where it has none
  function drawBest(ids, tree, key) {
    var fallback = function () { return drawIds(tree, key); };
    if (!window.IdsRender) return fallback();
    return window.IdsRender.draw(ids, { size: '1.3em', title: '' }).then(function (r) { return r.svg && !r.missing ? r.svg : fallback(); }, fallback);
  }
  function drawKage() {   // span.kage[data-char] / [data-ids]: a character of Unicode, or an IDS sequence, drawn with KAGE (the table of the IDS sequences); empty until it is drawn, the text of the sequence if it cannot be
    var one = function (sp, n) {
      var ch = sp.getAttribute('data-char'), ids = sp.getAttribute('data-ids'), tree = ch ? { ch: ch } : parseIds(ids);
      if (!tree) { sp.textContent = ids; return; }
      drawBest(ch || ids, tree, 'k' + n).then(function (svg) { sp.innerHTML = svg; sp.classList.add('drawn'); sp.setAttribute('role', 'img'); sp.setAttribute('aria-label', ch || ids); }).catch(function () { if (ids) sp.textContent = ids; });
    };
    var spans = document.querySelectorAll('span.kage[data-char], span.kage[data-ids]');
    if (!window.IntersectionObserver) { Array.prototype.forEach.call(spans, one); return; }
    var io = new IntersectionObserver(function (es) {   // drawn when they come into view (the table has hundreds of them)
      es.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); one(en.target, en.target.kageN); } });
    }, { rootMargin: '400px' });
    Array.prototype.forEach.call(spans, function (sp, n) { sp.kageN = n; io.observe(sp); });
  }
  function showIds() {   // IDS switch: on = the IDS sequences as text, off = the KAGE drawings (where they are drawn)
    Array.prototype.forEach.call(document.querySelectorAll('span.ids.open[data-ids]'), function (sp) {
      if (sp.shelfSvg == null) return;
      if (state.ids) { sp.textContent = sp.shelfTxt; sp.classList.remove('drawn'); sp.removeAttribute('role'); sp.removeAttribute('aria-label'); }
      else { sp.innerHTML = sp.shelfSvg; sp.classList.add('drawn'); sp.setAttribute('role', 'img'); sp.setAttribute('aria-label', sp.getAttribute('data-ids')); }
    });
  }
  function drawAll() {
    var spans = Array.prototype.slice.call(document.querySelectorAll('span.ids.open[data-ids]')), uniq = {};
    spans.forEach(function (sp) {
      var ids = sp.getAttribute('data-ids'), tree = parseIds(ids);
      if (tree && tree.op) (uniq[ids] = uniq[ids] || { tree: tree, spans: [] }).spans.push(sp);
    });
    var draw = function (ids) {   // one sequence, once, in all its places
      var u = uniq[ids];
      if (u.asked) return;
      u.asked = true;
      drawBest(ids, u.tree, u.key).then(function (svg) {
        u.spans.forEach(function (sp) { sp.shelfSvg = svg; sp.shelfTxt = sp.textContent; });
        showIds();
      }).catch(function () { /* stays text */ });
    };
    var all = function () { Object.keys(uniq).forEach(draw); };
    Object.keys(uniq).forEach(function (ids, n) { uniq[ids].key = 'ids' + n; });
    if (!window.IntersectionObserver) { all(); return; }
    // drawn when they come near the view: a long text has over a hundred sequences, and asked for at once they hold up the requests of the popup
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); draw(en.target.getAttribute('data-ids')); } });
    }, { rootMargin: '800px' });
    Object.keys(uniq).forEach(function (ids) { uniq[ids].spans.forEach(function (sp) { io.observe(sp); }); });
    window.addEventListener('beforeprint', all);
  }
  function markMissing() {   // a character of the supplementary blocks (U+20000 and up) that no font of the device has: ■ (else it is an empty box, first a fallback box and then nothing)
    var encs = Array.prototype.filter.call(document.querySelectorAll(TEXT_ROOTS + ' span.cjk'), function (sp) { return !sp.classList.contains('missing') && sp.textContent.codePointAt(0) >= 0x20000; });
    if (!encs.length) return;
    var canvas = document.createElement('canvas'), g = canvas.getContext && canvas.getContext('2d');
    if (!g) return;
    canvas.width = canvas.height = 48;
    var ink = function (ch, family) {
      g.clearRect(0, 0, 48, 48); g.font = '32px ' + family; g.fillStyle = '#000'; g.textBaseline = 'alphabetic'; g.fillText(ch, 4, 36);
      var d = g.getImageData(0, 0, 48, 48).data, sum = 0, key = '';
      for (var i = 3; i < d.length; i += 4) { sum += d[i]; key += d[i] > 127 ? '1' : '0'; }
      return { blank: sum === 0, key: key };
    };
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () {
      var family = getComputedStyle(encs[0]).fontFamily, none = ink('\u{3FFFD}', family);   // a code point that has no character: what the device draws for "missing"
      var seen = {};
      encs.forEach(function (sp) {
        var ch = sp.textContent, mine = seen[ch] || (seen[ch] = ink(ch, family));
        if (mine.blank || mine.key === none.key) { sp.setAttribute('data-char', ch); sp.textContent = '\u25A0'; sp.classList.add('missing'); }
      });
    });
  }

  function unkSpans() {   // the placeholder 〓 (a character nobody could read or encode), alone in its span
    return Array.prototype.filter.call(document.querySelectorAll('span.unk'), function (sp) { return sp.textContent === '\u3013'; });
  }
  function drawUnk() {   // a device without a font for 〓 gets it drawn with KAGE from GlyphWiki (u3013)
    var spans = unkSpans();
    if (!spans.length) return;
    var canvas = document.createElement('canvas'), g = canvas.getContext && canvas.getContext('2d');
    if (!g) return;
    canvas.width = canvas.height = 48;
    var ink = function (ch, family) {
      g.clearRect(0, 0, 48, 48); g.font = '32px ' + family; g.fillStyle = '#000'; g.textBaseline = 'alphabetic'; g.fillText(ch, 4, 36);
      var d = g.getImageData(0, 0, 48, 48).data, key = '', sum = 0;
      for (var i = 3; i < d.length; i += 4) { sum += d[i]; key += d[i] > 127 ? '1' : '0'; }
      return { blank: sum === 0, key: key };
    };
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () {   // the font must be loaded, else the test can go wrong
      var family = getComputedStyle(spans[0]).fontFamily, mine = ink('\u3013', family), none = ink('\u{3FFFD}', family);
      if (!(mine.blank || mine.key === none.key)) return;   // the device has it
      return drawIds({ ch: '\u3013' }, 'unk').then(function (svg) {
        spans.forEach(function (sp) { sp.innerHTML = svg; sp.classList.add('drawn'); sp.setAttribute('role', 'img'); sp.setAttribute('aria-label', '\u3013'); });
      });
    }).catch(function () { /* stays text */ });
  }

  // ---------- characters: a click on a Chữ Nôm character opens its popup (js/detail.js) if the dictionary has it ----------
  var CJK_ALL = /[㐀-䶿一-鿿豈-﫿]|[\uD840-\uD88F][\uDC00-\uDFFF]/g;   // the Han blocks, the extensions B to J as surrogate pairs
  var TEXT_ROOTS = 'article.read [lang="vi-Hani"], .hero [lang="vi-Hani"]';
  function charSpan(ch) {
    var hex = ch.codePointAt(0).toString(16).toUpperCase(), sp = document.createElement('span');
    sp.className = 'cjk'; sp.dataset.char = ch; sp.title = ch + ' · U+' + (hex.length < 4 ? ('000' + hex).slice(-4) : hex);
    sp.textContent = ch;
    return sp;
  }
  function hydrateChars() {
    document.querySelectorAll(TEXT_ROOTS).forEach(function (root) {
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
        return CJK_ALL.test(n.nodeValue) && !n.parentNode.closest('rt, .ids, .unk') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      } });
      CJK_ALL.lastIndex = 0;
      var nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(function (n) {
        var text = n.nodeValue, frag = document.createDocumentFragment(), last = 0, m;
        CJK_ALL.lastIndex = 0;
        while ((m = CJK_ALL.exec(text))) {
          if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
          frag.appendChild(charSpan(m[0])); last = m.index + m[0].length;
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        n.parentNode.replaceChild(frag, n);
      });
    });
    markMissing();
    markForms();
  }
  var looked = {};
  function inDictionary(ch) {   // ime.js holds every character of the dictionary entries, so its dictionaries decide
    return load('/chunom/js/ime.js').then(function () { return VietIme.load(); }).then(function () {
      return VietIme.lookupGlyph(ch).length > 0;
    }).catch(function () { return false; });
  }
  // an IDS sequence that has a code of the dictionary (js/ids_forms.json) opens its popup too
  function markForms() {
    var spans = document.querySelectorAll('span.ids.open[data-ids]:not(.sub)');
    if (!spans.length) return;
    fetch('/chunom/js/ids_forms.json').then(function (r) { return r.json(); }).then(function (list) {
      var code = {};
      Object.keys(list).forEach(function (c) { code[list[c][0]] = c; });
      spans.forEach(function (sp) { var c = code[sp.getAttribute('data-ids')]; if (c) { sp.dataset.form = c; sp.title = c; sp.style.cursor = 'pointer'; } });
    }).catch(function () { /* the sequences stay without a popup */ });
  }
  document.addEventListener('click', function (e) {
    var fo = e.target.closest && e.target.closest('.ids[data-form]');
    if (fo) { load('/chunom/js/detail.js').then(function () { ChunomDetail.open(fo.dataset.form); }); return; }
    var sp = e.target.closest && e.target.closest('.cjk');
    if (!sp) return;
    var ch = sp.dataset.char;
    if (!(ch in looked)) looked[ch] = inDictionary(ch);
    looked[ch].then(function (has) { if (has) load('/chunom/js/detail.js').then(function () { ChunomDetail.open(ch); }); });
  });
  if (read) { if (document.readyState === 'complete') hydrateChars(); else window.addEventListener('load', hydrateChars); }   // loaded after the page is written: maybe after load

  // the summary in the language of the page: its text is translated by data-vi, so its lang follows
  function syncSummaryLang() {
    var vi = window.Lang && Lang.current === 'vi';
    document.querySelectorAll('.summary > p[data-vi]').forEach(function (p) { p.lang = vi ? 'vi' : 'en'; });
  }
  document.addEventListener('langchange', syncSummaryLang);
  syncSummaryLang();

  // the rest of a long summary: open from the start on a wide screen; on a phone or tablet it is closed and the whole summary is the button (the triangle shows the state),
  // on a wide screen only the triangle opens and closes it
  var sumBox = document.querySelector('.summary'), sumToggle = document.querySelector('.summary-toggle'), sumMore = document.getElementById('summary-more');
  if (sumBox && sumToggle && sumMore) {
    var wide = window.matchMedia('(min-width: 992px)'), touched = false;
    var paintToggle = function () {
      var open = !sumMore.hidden;
      sumToggle.setAttribute('aria-expanded', open);
      sumToggle.setAttribute('aria-label', open ? T('Show less', 'Thu gọn') : T('Show more', 'Xem thêm'));
      sumToggle.firstElementChild.className = 'bi ' + (open ? 'bi-caret-up-fill' : 'bi-caret-down-fill');
    };
    var follow = function () { if (!touched) { sumMore.hidden = !wide.matches; paintToggle(); } };
    sumBox.addEventListener('click', function (ev) {
      if (ev.target.closest('a')) return;
      if (wide.matches ? !ev.target.closest('.summary-toggle') : (window.getSelection && String(window.getSelection()))) return;   // wide: only the triangle; narrow: not while text is being selected
      touched = true; sumMore.hidden = !sumMore.hidden; paintToggle();
    });
    document.addEventListener('langchange', paintToggle);
    if (wide.addEventListener) wide.addEventListener('change', follow);
    follow();
  }

  // the table of contents: the transcriptions of the reader (/chunom/reader/texts.json, the scan with its reading) as cards among the works, in the order of the titles;
  // released ones for everybody, the others for admins only (with a badge); a copy of Maurice Durand with a ribbon of his name
  var works = !read && document.querySelector('main .works');
  if (works) readerCards(works);
  function sortKey(t) { return (t || '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function readerCards(box) {
    var admin = false;
    try { admin = ((JSON.parse(localStorage.getItem('sb-kfgqhhmdzboszpwsqkxt-auth-token')) || {}).user || {}).app_metadata.is_admin === true; } catch (e) { /* not signed in */ }
    Promise.all([fetch('/chunom/reader/texts.json').then(function (r) { return r.json(); }), fetch('/chunom/catalog/catalog.json').then(function (r) { return r.json(); }).catch(function () { return null; })])
      .then(function (res) {
        res[0].texts.filter(function (x) { return x.released || admin; }).forEach(function (x) {
          var w = res[1] && res[1].works.filter(function (v) { return v.id === x.work; })[0];
          var main = w ? (w.titles || []).filter(function (t) { return (t.type || 'main') === 'main'; }) : [];
          var pick = function (sc) { return (main.filter(function (t) { return t.script === sc; })[0] || {}).text; };
          var qn = pick('quoc-ngu') || x.work, han = pick('han-nom');
          var a = document.createElement('a');
          a.className = 'card-box work d-block text-decoration-none reader-card' + (x.cover ? ' card-cover' : '') + (x.writer === 'Maurice Durand' ? ' durand' : '');
          a.href = '/chunom/reader/?work=' + encodeURIComponent(x.work) + '&item=' + encodeURIComponent(x.item);
          var esc = function (t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML; };
          var ten = x.title_en ? '<span class="card-title-en title-en">' + esc(x.title_en) + '</span>' : '';   // the English title, a subtitle of its own (not on the Vietnamese page)
          var head = (han ? '<span class="nom" lang="vi-Hani">' + esc(han) + '</span>\n' : '') + '<span class="qn">' + esc(qn) + '</span>' + (x.cover ? ten : '');   // on a cover the English title right under the title, in its colour
          var sum = (x.cover ? '' : ten) + (x.summary ? '<span class="card-sum text-secondary"><span data-vi="' + esc(x.summary.vi) + '">' + esc(x.summary.en) + '</span></span>' : '');
          var line = '<small class="d-block text-secondary"><span class="cd"><i class="bi bi-image"></i> <span data-vi="Bản quét kèm phiên âm,">Scan with its reading,</span> ' +
            '<span data-vi="' + x.pages + ' trang">' + x.pages + ' pages</span></span>' +
            (x.writer ? '<span class="cd"><span data-vi="' + esc(x.writer) + ' chép">copied by ' + esc(x.writer) + '</span></span>' : '') + '</small>';
          var badge = x.released ? '' : ' <span class="badge-withheld" data-vi="Chưa công bố">Not released</span>';
          var ribbon = x.writer === 'Maurice Durand' ? '<span class="ribbon">Maurice Durand</span>' : '';
          a.innerHTML = x.cover
            ? ribbon + '<img class="bg" src="' + esc(x.cover) + '" alt="" loading="lazy"><div class="head">' + head + badge + '</div><div class="body">' + sum + line + '</div>'
            : ribbon + head + badge + sum + line;
          // the ribbon leads to the page of his collection (a link of its own inside the card: a click, Enter)
          var rb = a.querySelector('.ribbon');
          if (rb) {
            rb.setAttribute('role', 'link'); rb.tabIndex = 0; rb.title = 'Maurice Durand';
            var go = function (e) { if (e.type === 'keydown' && e.key !== 'Enter') return; e.preventDefault(); e.stopPropagation(); location.href = '/chunom/durand/'; };
            rb.addEventListener('click', go); rb.addEventListener('keydown', go);
          }
          // among the works, in the order of the titles (as shelf-page.js sorts them)
          var k = sortKey(qn), before = null;
          box.querySelectorAll(':scope > .work').forEach(function (c) { var q = c.querySelector('.qn'); if (!before && q && sortKey(q.textContent) > k) before = c; });
          box.insertBefore(a, before);
        });
      }).catch(function () { /* the works of the Bookshelf only */ });
  }

  var legend = document.querySelector('.legend');
  if (document.querySelector('span.ids')) {
    if (legend) {
      legend.hidden = false;
      legend.innerHTML = '<span class="ids open">⿰</span> <span data-vi="Chữ chưa có trong Unicode, vẽ lại từ các bộ phận (có thể là chữ cần đưa vào Unicode)">a character that is not in Unicode, drawn from its parts (a candidate for Unicode)</span>';
    }
  }
  if (document.querySelector('span.ids.open[data-ids], span.kage[data-char], span.kage[data-ids]') || unkSpans().length)
    load(QATT + 'js/kage-engine.min.js').then(function () {
      return load(QATT + 'js/ids-render.js').catch(function () { /* GlyphWiki only */ });
    }).then(function () { drawAll(); drawUnk(); drawKage(); }).catch(function () { /* stays text */ });
})();
