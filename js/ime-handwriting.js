/*
The handwriting pad of ime.js: Chữ Nôm written by hand into a text field. ime.js loads this file the first time a pad is opened (its pen button,
an element with data-vietime-handwriting-for, or ime.handwriting()); a page never loads it itself.

A small box under the field: the candidates in a row (the reading above each, as the app Handwriting of chunom.org/apps/handwriting/), under them
the square pad with the rice grid and its keys (← → move the caret, the space, ⌫, ⏸). While writing, the first candidate stands selected in the
field (a preview, no input event); 1.5 s after the last stroke it is taken (the strokes fade out in the last second; a new stroke starts the time
again), a tap on another candidate takes that one. The candidates stay after taking: a tap replaces the character taken. The space with strokes
on the pad takes at once, with the candidates of a character taken it keeps that one (both times the row shows the symbols again), else it
writes an ideographic space. ⏸ stops the automatic taking (kept in this browser). While the pad is empty and no candidates are open, the row shows
symbols (。 、 ？ ！ 𖿱 𖿰 〈 〉 「 」 【 】 and the IDS characters ⿰–⿻; with the option ids of ime.js the IDS characters first, and the space key shows
"⿰⿱⿺…"), a tap writes one. While the pad is open the
field keeps the focus and the caret but asks for no keyboard (inputmode none), so that the keyboard of a phone stays closed. A tap on the field
switches to typing: what is written is taken, the pad is emptied, the field asks for its keyboard again (a phone or tablet opens it; a box over
the page closes, a pad in the page stays); the first stroke on the pad switches back (the keyboard closes).

The recognizer is the model of the app and of the keyboard NomKey (the sealed file js/handwriting-model.sealed, opened by sealed.js of qatt.org),
computed in a worker (handwriting/worker.js, with handwriting/seqconv.wasm); the candidates are weighed with how often a character is in the
texts (handwriting/frequency.txt) and how often it was taken here, and put in their context with the dictionary of ime.js (dict-ime.json).
*/
(() => {
  'use strict';
  if (window.VietImeHandwriting) return;
  const sealed = window.Sealed ? Sealed.claim() : null;   // at the top level, while this file loads

  const HERE = new URL('./', document.currentScript.src);   // js/ of chunom.org
  const MODEL = new URL('handwriting-model.sealed', HERE).href;
  const DICT = 'https://cdn.qatt.org/dict/dict-ime.json';
  const WORKER = new URL('handwriting/worker.js', HERE).href, WASM = new URL('handwriting/seqconv.wasm', HERE).href;
  const FREQ = new URL('handwriting/frequency.txt', HERE).href;
  const TAKE_MS = 1500, FADE_MS = 1000;
  const POOL = 200, SHOWN = 20, CONTEXT = 10;
  const FREQ_WEIGHT = 0.5, FREQ_ALPHA = 0.5, USE_COUNTS = 10, PART_PENALTY = 2;   // as the keyboard NomKey and the app
  const KEY = 'vietime-handwriting';
  // shown in the row while the pad is empty and no candidates are open (not when the strokes found nothing): a tap writes one at once
  const SYMBOLS = ['。', '、', '？', '！', '𖿱', '𖿰', '〈', '〉', '「', '」', '【', '】', '⿰', '⿱', '⿲', '⿳', '⿴', '⿵', '⿶', '⿷', '⿸', '⿹', '⿺', '⿻'];   // { paused, use: { codePoint: count } }
  const t = (en, vi) => (window.Lang && Lang.t) ? Lang.t(en, vi) : en;

  let store = { paused: false, use: {} };
  try { Object.assign(store, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* storage blocked */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* ignore */ } };

  // the box and the candidates have the look of the list of ime.js (its classes .vietime, .vietime-strip, .vietime-option, .vietime-key)
  const STYLE = `
.vietime.vietime-hw { width: 300px; min-width: 0; max-width: calc(100vw - 24px) }
.vietime.vietime-hw-inline { position: static; width: auto; max-width: none; padding: 0; border: 0; box-shadow: none; background: none; font-size: 16px }
.vietime-hw-inline .vietime-hw-pad { aspect-ratio: 4 / 3; max-height: 45vh; width: 100% }
.vietime-hw .vietime-strip { min-height: 3.1em }
.vietime-hw-pad { position: relative; aspect-ratio: 1; border-radius: .6em; overflow: hidden;
  background: color-mix(in srgb, CanvasText 3%, Canvas); border: 1px solid color-mix(in srgb, CanvasText 14%, Canvas) }
.vietime-hw-pad svg.grid, .vietime-hw-pad canvas { position: absolute; inset: 0; width: 100%; height: 100% }
.vietime-hw-pad svg.grid line { stroke: color-mix(in srgb, CanvasText 22%, Canvas); stroke-width: 1; stroke-dasharray: 4 4; vector-effect: non-scaling-stroke }
.vietime-hw-pad canvas { touch-action: none; cursor: crosshair }
.vietime-hw-pad canvas.fading { opacity: 0; transition: opacity ${FADE_MS}ms linear }
.vietime-hw-keys { position: absolute; left: .45em; right: .45em; display: flex; justify-content: space-between; align-items: center; pointer-events: none }
.vietime-hw-keys.top { top: .45em } .vietime-hw-keys.bottom { bottom: .45em }
.vietime-hw-keys > span { display: flex; gap: .35em }
.vietime-hw .vietime-key { pointer-events: auto; font-size: .92em; height: 2.3em; min-width: 2.45em }
.vietime-hw .vietime-key.space.ids { font-family: var(--vietime-font, sans-serif); font-size: 1.05em }   /* the option ids: the key shows ⿰⿱⿺… */
.vietime-hw .vietime-key.space { min-width: 4.5em } .vietime-hw .vietime-key.space i { display: inline-block; width: 1.5em; height: .4em; border: 1.5px solid currentColor; border-top: 0 }
.vietime-hw .vietime-key.pause.on { color: #fff; background: var(--vietime-remainder, #0d6efd); border-color: transparent }
.vietime-hw-status { position: absolute; inset: 3.1em 1em 3.1em; display: flex; align-items: center; justify-content: center; text-align: center; font-size: .82em; opacity: .7; pointer-events: none }`;
  const KEYBOARD = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M14 5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM2 4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><path d="M13 10.25a.25.25 0 0 1 .25-.25h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5a.25.25 0 0 1-.25-.25zm0-2a.25.25 0 0 1 .25-.25h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5a.25.25 0 0 1-.25-.25zm-5 0A.25.25 0 0 1 8.25 8h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5A.25.25 0 0 1 8 8.75zm2 0a.25.25 0 0 1 .25-.25h1.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-1.5a.25.25 0 0 1-.25-.25zm1 2a.25.25 0 0 1 .25-.25h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5a.25.25 0 0 1-.25-.25zm-5-2A.25.25 0 0 1 6.25 8h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5A.25.25 0 0 1 6 8.75zm-2 0A.25.25 0 0 1 4.25 8h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5A.25.25 0 0 1 4 8.75zm-2 0A.25.25 0 0 1 2.25 8h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5A.25.25 0 0 1 2 8.75zm11-2a.25.25 0 0 1 .25-.25h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5a.25.25 0 0 1-.25-.25zm-2 0a.25.25 0 0 1 .25-.25h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5a.25.25 0 0 1-.25-.25zm-2 0A.25.25 0 0 1 9.25 6h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5A.25.25 0 0 1 9 6.75zm-2 0A.25.25 0 0 1 7.25 6h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5A.25.25 0 0 1 7 6.75zm-2 0A.25.25 0 0 1 5.25 6h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5A.25.25 0 0 1 5 6.75zm-3 0A.25.25 0 0 1 2.25 6h1.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-1.5A.25.25 0 0 1 2 6.75zm0 4a.25.25 0 0 1 .25-.25h.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-.5a.25.25 0 0 1-.25-.25zm2 0a.25.25 0 0 1 .25-.25h5.5a.25.25 0 0 1 .25.25v.5a.25.25 0 0 1-.25.25h-5.5a.25.25 0 0 1-.25-.25z"/></svg>';

  let openPad = null;   // one pad open at a time on the page

  // ---- the engine, one for the page: the worker with the model, the frequencies, the readings and the words of the dictionary
  let engine = null;
  function getEngine() {
    if (engine) return engine;
    const freq = new Map(), parts = new Set(), readingOf = new Map(), sourceOf = new Map(), meaningOf = new Map(), words = new Set();
    const syllables = key => key.replace(/([^\s])(?=\p{Lu})/gu, '$1 ').toLowerCase();
    const data = Promise.all([
      fetch(FREQ).then(r => r.text()).then(txt => {
        for (const line of txt.split('\n')) {
          if (!line || line[0] === '#') continue;
          const [ch, n, kind] = line.split('\t'), cp = ch.codePointAt(0);
          if (kind === 'part') parts.add(cp); else freq.set(cp, +n);
        }
      }).catch(() => {}),
      fetch(DICT).then(r => r.json()).then(d => {
        for (const src of d.order || Object.keys(d.sources || {})) {
          const items = d.sources[src] && d.sources[src].items, defs = (d.sources[src] && d.sources[src].defs) || {};
          if (!items) continue;
          for (const it of items.split('|')) {
            const k = it.indexOf(':'); if (k < 0) continue;
            for (const glyphs of it.slice(k + 1).split(',')) {
              const n = Array.from(glyphs).length;
              if (n === 1) { if (!readingOf.has(glyphs)) { readingOf.set(glyphs, syllables(it.slice(0, k))); sourceOf.set(glyphs, src); const m = defs[it.slice(0, k) + glyphs]; if (m) meaningOf.set(glyphs, m); } }
              else if (n > 1 && n <= 4) words.add(glyphs);
            }
          }
        }
      }).catch(() => {}),
    ]);
    // the worker: from its file on chunom.org, on another site from a blob that loads it (a worker must be of the page's origin)
    const worker = new URL(WORKER).origin === location.origin ? new Worker(WORKER)
      : new Worker(URL.createObjectURL(new Blob([`self.WASM_URL = ${JSON.stringify(WASM)}; importScripts(${JSON.stringify(WORKER)});`], { type: 'text/javascript' })));
    const waiting = new Map();
    let id = 0, readyOk, readyFail;
    const ready = new Promise((ok, fail) => { readyOk = ok; readyFail = fail; });
    worker.onmessage = e => {
      const d = e.data;
      if (d.ready) { readyOk(); return; }
      const w = waiting.get(d.id); waiting.delete(d.id);
      if (w) w(d.results || []);
    };
    (async () => {
      if (!sealed) throw Object.assign(new Error('sealed.js is missing'), { code: 'format' });
      const bytes = await sealed.bytes(MODEL);
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      worker.postMessage({ model: buf }, [buf]);
    })().catch(err => { console.error(err); readyFail(err); });
    ready.catch(() => {});
    engine = {
      freq, parts, readingOf, sourceOf, meaningOf, words, data, ready,
      recognize: strokes => new Promise(ok => { const n = ++id; waiting.set(n, ok); worker.postMessage({ id: n, strokes, limit: POOL }); }),
    };
    return engine;
  }

  // ---- a pad for one VietIme (its field: ime.input, ime.target; writes with ime.replace, so undo works and input events are fired)
  function pad(ime) {
    if (!document.getElementById('vietime-hw-style')) {
      const s = document.createElement('style'); s.id = 'vietime-hw-style'; s.textContent = STYLE; document.head.append(s);   // after the style of ime.js
    }
    // the engine is made when first wanted: at once on opening, or (option handwritingLazy) at the first stroke, so that an open pad of a
    // page loads the model only when somebody writes
    let E = null;
    const engineFor = () => { if (!E) { E = getEngine(); watch(); } return E; };
    const inline = ime.options.handwritingHost || null;   // a place in the page: the pad is part of it (no box over the page)
    const field = ime.input, target = ime.target, plain = !field.replaceRange;   // plain: a real field (a preview in it is possible)
    const el = document.createElement('div');
    el.className = 'vietime vietime-hw' + (inline ? ' vietime-hw-inline' : ''); el.hidden = true;
    const keyboard = !!ime.options.candidates;   // the field also has the list of ime.js: a button back to typing
    el.innerHTML = `<div class="vietime-strip" role="listbox"></div>
      <div class="vietime-hw-pad">
        <svg class="grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="50" y1="0" x2="50" y2="100"/><line x1="0" y1="50" x2="100" y2="50"/><line x1="0" y1="0" x2="100" y2="100"/><line x1="100" y1="0" x2="0" y2="100"/></svg>
        <canvas></canvas>
        <div class="vietime-hw-status"></div>
        <div class="vietime-hw-keys top">
          <span><button type="button" class="vietime-key" data-k="left">←</button><button type="button" class="vietime-key" data-k="right">→</button></span>
          <button type="button" class="vietime-key space${ime.options.ids ? ' ids' : ''}" data-k="space">${ime.options.ids ? '⿰⿱⿺…' : '<i></i>'}</button>
          <button type="button" class="vietime-key" data-k="back">⌫</button>
        </div>
        <div class="vietime-hw-keys bottom">
          <button type="button" class="vietime-key pause" data-k="pause">⏸</button>
          ${keyboard ? `<button type="button" class="vietime-key" data-k="keyboard">${KEYBOARD}</button>` : ''}
        </div>
      </div>`;
    (inline || document.body).append(el);
    const cands = el.querySelector('.vietime-strip'), canvas = el.querySelector('canvas'), status = el.querySelector('.vietime-hw-status');
    const pauseBtn = el.querySelector('.pause'), ctx2 = canvas.getContext('2d');
    const titles = { left: ['Left', 'Sang trái'], right: ['Right', 'Sang phải'], space: ['Space (with strokes: take the character now)', 'Dấu cách (khi có nét: nhận chữ ngay)'],
      back: ['Backspace', 'Xoá lùi'], keyboard: ['Type with the keyboard', 'Gõ bằng bàn phím'] };
    for (const b of el.querySelectorAll('[data-k]')) if (titles[b.dataset.k]) b.title = t(...titles[b.dataset.k]);
    // the field keeps the focus: nothing in the box takes it
    el.addEventListener('mousedown', e => e.preventDefault());
    el.addEventListener('pointerdown', e => { if (!e.target.closest('.vietime-strip')) e.preventDefault(); });

    let isOpen = false, strokes = [], current = null, list = [], pending = null, taken = null, settle = false;   // settle: the space took it: the symbols come back
    let preview = null;   // { from, ch }: the first candidate written into the field, selected (no input event, no undo step)
    let asked = 0, answered = 0, busy = false, takeWhenAnswered = false, ours = false, savedMode = null;
    let typing = false;   // a tap on the field: the pad stays (in the page) but the keyboard is used until the next stroke

    // ---- the field
    const caret = () => preview ? preview.from : field.selectionStart;
    function dropPreview() {
      if (!preview) return;
      const { from, ch } = preview; preview = null;
      if (field.value.slice(from, from + ch.length) === ch) { field.setRangeText('', from, from + ch.length); field.setSelectionRange(from, from); }
      if (!quiet) previewed();
    }
    // the preview changes the field without an input event (no undo step): the event vietime-preview tells a page that follows the field (a search)
    let quiet = false;
    const previewed = () => target.dispatchEvent(new CustomEvent('vietime-preview', { detail: { preview: preview && preview.ch } }));
    function showPreview(ch) {
      if (!plain) return;
      const at = caret();
      quiet = true; dropPreview(); quiet = false;
      field.setRangeText(ch, at, at, 'select');
      preview = { from: at, ch };
      previewed();
    }
    function write(from, to, text) {   // a change the user can undo; the caret after it
      ours = true;
      if (document.activeElement !== target) target.focus({ preventScroll: true });
      if (!ime.input.replaceRange) field.setSelectionRange(from, to);
      ime.replace(from, to, text);
      if (!ime.input.replaceRange) field.setSelectionRange(from + text.length, from + text.length);
      ours = false;
    }
    const use = (cp, d) => { const n = (store.use[cp] || 0) + d; if (n > 0) store.use[cp] = n; else delete store.use[cp]; save(); };
    target.addEventListener('input', () => { if (!ours) { preview = null; taken = null; if (!strokes.length && list.length) { list = []; showCands(); } } });
    target.addEventListener('pointerdown', () => { if (isOpen && !typing) toTyping(); });
    const noKeyboard = () => { if (field.tagName === 'INPUT' || field.tagName === 'TEXTAREA') field.setAttribute('inputmode', 'none'); };
    const ownKeyboard = () => { if (field.tagName === 'INPUT' || field.tagName === 'TEXTAREA') { if (savedMode == null) field.removeAttribute('inputmode'); else field.setAttribute('inputmode', savedMode); } };
    // to the keyboard: the character written is taken, the pad emptied; blur and focus in this tap open the keyboard of a phone
    function toTyping() {
      if (strokes.length) { settle = true; take(); } else clearPad();
      list = []; taken = null; showCands();
      if (!inline) { close(); return; }
      typing = true; el.classList.add('typing');
      ownKeyboard();
      target.blur(); target.focus({ preventScroll: true });
      ime.refresh();
    }
    // back to the pad (the first stroke): the keyboard closes
    function toPad() {
      typing = false; el.classList.remove('typing');
      noKeyboard();
      ime.hide();
      target.blur(); target.focus({ preventScroll: true });
    }
    target.addEventListener('keydown', e => {
      if (!isOpen) return;
      // Esc: the strokes go, then the pad closes (a pad in the page only where a pen opens it again)
      if (e.key === 'Escape') { if (strokes.length) { e.preventDefault(); clearPad(); } else if (!inline || ime.options.handwriting === 'button') { e.preventDefault(); close(); } }
    });

    // ---- taking and replacing
    function take() {
      stopTimer();
      if (!strokes.length) return;
      if (answered !== asked || !pending) { takeWhenAnswered = true; return; }   // the answer to the last stroke is still coming
      const ch = pending.ch, at = caret();
      quiet = true; dropPreview(); quiet = false;   // the input event of write follows
      write(at, at, ch);
      use(ch.codePointAt(0), 1);
      taken = { at, ch };
      clearPad(!settle);
    }
    function replaceTaken(ch) {
      const { at } = taken, old = taken.ch;
      if (field.value.slice(at, at + old.length) !== old) { taken = null; showCands(); return; }
      write(at, at + old.length, ch);
      use(old.codePointAt(0), -1); use(ch.codePointAt(0), 1);
      taken.ch = ch; showCands();
    }
    function clearPad(keep) {
      strokes = []; current = null; pending = null; settle = false; asked++; answered = asked; takeWhenAnswered = false;
      dropPreview();
      if (!keep) { list = []; taken = null; }
      stopTimer(); draw(); showCands();
    }

    // ---- the timer
    let fadeTimer = 0, takeTimer = 0;
    function startTimer() {
      stopTimer();
      if (store.paused || !strokes.length) return;
      fadeTimer = setTimeout(() => canvas.classList.add('fading'), TAKE_MS - FADE_MS);
      takeTimer = setTimeout(take, TAKE_MS);
    }
    function stopTimer() { clearTimeout(fadeTimer); clearTimeout(takeTimer); canvas.classList.remove('fading'); }
    function showPause() {
      pauseBtn.classList.toggle('on', store.paused);
      pauseBtn.textContent = store.paused ? '▶' : '⏸';
      pauseBtn.title = store.paused ? t('Take automatically again', 'Tự động nhận lại') : t('Pause taking automatically', 'Tạm dừng tự động nhận');
    }
    showPause();

    // ---- recognition (only the newest strokes are computed)
    async function recognize() {
      if (!strokes.length) return;
      engineFor();
      const id = ++asked;
      if (busy) return;
      busy = true;
      let results;
      try { await E.ready; results = await E.recognize(strokes.slice()); } catch { busy = false; return; }
      busy = false;
      if (id !== asked) { if (strokes.length) recognize(); return; }
      if (!strokes.length) return;
      await E.data;
      // 爫 is the radical; the character làm is 𫜵 (U+2B735) since Unicode 13: offered right before it
      if (results.some(r => r[0] === 0x722B) && !results.some(r => r[0] === 0x2B735))
        results = results.flatMap(r => r[0] === 0x722B ? [[0x2B735, r[1]], r] : [r]);
      const scored = results.map(([cp, p]) => ({
        cp, ch: String.fromCodePoint(cp),
        s: Math.log(Math.max(p, 1e-30)) + FREQ_WEIGHT * Math.log((E.freq.get(cp) || 0) + FREQ_ALPHA + USE_COUNTS * (store.use[cp] || 0)) - (E.parts.has(cp) ? PART_PENALTY : 0),
      })).sort((a, b) => b.s - a.s);
      const at = caret(), before = Array.from(field.value.slice(Math.max(0, at - 8), at)).slice(-3);
      const ctx = c => { for (let n = before.length; n > 0; n--) if (E.words.has(before.slice(-n).join('') + c.ch)) return n; return 0; };
      const head = scored.slice(0, CONTEXT).map((c, i) => ({ c, i, n: ctx(c) })).sort((a, b) => b.n - a.n || a.i - b.i).map(x => x.c);
      list = head.concat(scored.slice(CONTEXT)).slice(0, SHOWN); taken = null;
      for (const c of list) c.reading = E.readingOf.get(c.ch) || '';
      pending = list[0] || null;
      answered = id;
      if (pending) showPreview(pending.ch);
      showCands();
      if (takeWhenAnswered) { takeWhenAnswered = false; take(); }
    }
    function showCands() {
      cands.textContent = '';
      list.forEach((c, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option');
        b.className = 'vietime-option' + ((strokes.length ? i === 0 : taken && c.ch === taken.ch) ? ' first' : '');
        const r = document.createElement('span'); r.className = 'vietime-reading';
        if (c.reading && window.Readings && Readings.fill) Readings.fill(r, c.reading); else r.textContent = c.reading || '\u00a0';
        const g = document.createElement('span'); g.className = 'vietime-glyph'; g.textContent = c.ch;
        const m = E.meaningOf.get(c.ch), mm = document.createElement('span'); mm.className = 'vietime-meaning'; mm.textContent = VietIme.brief(m) || '\u00a0';
        if (m) b.title = m;
        if (!VietIme.COMMON.has(E.sourceOf.get(c.ch))) b.classList.add('vietime-rare');   // in no source or only in a rare one
        b.append(r, g, mm);
        b.addEventListener('mousedown', e => e.preventDefault());
        b.addEventListener('click', () => {
          if (strokes.length) { pending = c; take(); return; }
          if (taken && c.ch !== taken.ch) replaceTaken(c.ch);
        });
        cands.append(b);
      });
      // the option ids of ime.js: the IDS characters first
      const symbols = ime.options.ids ? [...'⿰⿱⿺⿸⿹⿵⿶⿷⿴⿻⿲⿳'].concat(SYMBOLS.filter(ch => !/[⿰-⿻]/.test(ch))) : SYMBOLS;   // the common ones first (the owner)
      if (!list.length && !strokes.length && !current) for (const ch of symbols) {
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option'); b.className = 'vietime-option vietime-symbol';
        const r = document.createElement('span'); r.className = 'vietime-reading'; r.textContent = '\u00a0';
        const g = document.createElement('span'); g.className = 'vietime-glyph'; g.textContent = ch;
        const m = document.createElement('span'); m.className = 'vietime-meaning'; m.textContent = '\u00a0';
        b.append(r, g, m);
        b.addEventListener('mousedown', e => e.preventDefault());
        b.addEventListener('click', () => { write(field.selectionStart, field.selectionEnd, ch); taken = null; });
        cands.append(b);
      }
      cands.scrollLeft = 0;
    }

    // ---- the pad
    function size() {
      const r = canvas.getBoundingClientRect(), d = window.devicePixelRatio || 1;
      if (!r.width) return;
      canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d);
      draw();
    }
    function draw() {
      ctx2.clearRect(0, 0, canvas.width, canvas.height);
      const w = Math.max(2.5, canvas.width / 70);
      ctx2.lineWidth = w; ctx2.lineCap = 'round'; ctx2.lineJoin = 'round';
      ctx2.strokeStyle = ctx2.fillStyle = getComputedStyle(el).color;
      for (const s of current ? strokes.concat([current]) : strokes) {
        ctx2.beginPath();
        if (s.length === 2) { ctx2.arc(s[0], s[1], w / 2, 0, 2 * Math.PI); ctx2.fill(); continue; }
        ctx2.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) ctx2.lineTo(s[i], s[i + 1]); ctx2.stroke();
      }
    }
    const point = e => { const r = canvas.getBoundingClientRect(), d = canvas.width / r.width; return [(e.clientX - r.left) * d, (e.clientY - r.top) * d]; };
    canvas.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      e.preventDefault(); canvas.setPointerCapture(e.pointerId);
      if (typing) toPad();
      engineFor();   // the model is read now if not yet (handwritingLazy)
      stopTimer();
      if (!strokes.length && taken) { list = []; taken = null; }   // a new character: the candidates of the one before go
      current = point(e); draw();
      if (!list.length) showCands();   // the symbols go
    });
    canvas.addEventListener('pointermove', e => {
      if (!current) return;
      for (const ev of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) current.push(...point(ev));
      draw();
    });
    const up = () => { if (!current) return; strokes.push(current); current = null; draw(); recognize(); startTimer(); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    new ResizeObserver(size).observe(canvas);

    // ---- the keys
    const move = d => {
      take();
      const v = field.value; let p = field.selectionStart;
      if (d < 0 && p > 0) p -= /[\uDC00-\uDFFF]/.test(v[p - 1]) && p > 1 ? 2 : 1;
      if (d > 0 && p < v.length) p += /[\uD800-\uDBFF]/.test(v[p]) ? 2 : 1;
      if (!ime.input.replaceRange) field.setSelectionRange(p, p);
      taken = null; showCands();
    };
    const keys = {
      left: () => move(-1), right: () => move(1),
      space: () => {
        // with strokes: take the character now; with the candidates of a character taken: keep it; both times the symbols come back
        if (strokes.length) { settle = true; take(); return; }
        if (list.length) { list = []; taken = null; showCands(); return; }
        const at = field.selectionStart; write(at, field.selectionEnd, '　'); taken = null; showCands();
      },
      back: () => {
        if (strokes.length) { strokes.pop(); stopTimer(); if (!strokes.length) { clearPad(); return; } draw(); recognize(); startTimer(); return; }
        const v = field.value, to = field.selectionEnd; let from = field.selectionStart;
        if (from === to && from > 0) from -= /[\uDC00-\uDFFF]/.test(v[from - 1]) && from > 1 ? 2 : 1;
        if (from < to) write(from, to, '');
        taken = null; list = []; showCands();
      },
      keyboard: () => {   // back to typing: the pad closes, the keyboard of a phone comes back (blur and focus in this tap)
        close();
        target.blur(); target.focus({ preventScroll: true });
        ime.refresh();
      },
      pause: () => { store.paused = !store.paused; save(); showPause(); if (store.paused) stopTimer(); else startTimer(); },
    };
    for (const b of el.querySelectorAll('[data-k]')) b.addEventListener('click', () => keys[b.dataset.k]());

    // ---- open, close, place
    function place() {
      if (!isOpen || inline) return;
      const r = ime.caretRect ? ime.caretRect() : target.getBoundingClientRect(), f = target.getBoundingClientRect(), view = window.visualViewport;
      const vTop = view ? view.offsetTop : 0, vBottom = view ? view.offsetTop + view.height : innerHeight;
      const vLeft = view ? view.offsetLeft : 0, vRight = view ? view.offsetLeft + view.width : innerWidth;
      const w = el.offsetWidth, h = el.offsetHeight, gap = 12;
      let top = f.tagName === 'TEXTAREA' || field.tagName === 'TEXTAREA' ? r.bottom + 4 : f.bottom + 4;
      if (top + h > vBottom && f.top - h - 4 >= vTop) top = f.top - h - 4;
      const left = Math.max(vLeft + gap, Math.min(f.left, vRight - gap - w));
      el.style.left = `${left + scrollX}px`; el.style.top = `${top + scrollY}px`;
    }
    const onOutside = e => {
      if (!isOpen || el.contains(e.target) || target.contains(e.target)) return;
      if (e.target.closest && e.target.closest('.vietime-pen, [data-vietime-handwriting-for]')) return;
      close();
    };
    function open() {
      if (isOpen) return;
      if (openPad) openPad.close();
      isOpen = true; openPad = api;
      ime.hide();
      typing = false; el.classList.remove('typing');
      if (field.tagName === 'INPUT' || field.tagName === 'TEXTAREA') { savedMode = field.getAttribute('inputmode'); field.setAttribute('inputmode', 'none'); }
      if (document.activeElement !== target) target.focus({ preventScroll: true });
      el.style.setProperty('--vietime-font', ime.list.style.getPropertyValue('--vietime-font'));
      el.hidden = false; showCands(); size(); place();
      if (!inline) {
        document.addEventListener('pointerdown', onOutside, true);
        addEventListener('resize', place); addEventListener('scroll', place, true);
      }
      status.textContent = '';
      if (E) watch(); else if (!ime.options.handwritingLazy) engineFor();
      ime.handwritingChanged(true);
    }
    // the state of the model in the pad: loading, or why it cannot be used
    function watch() {
      E.ready.then(() => { status.textContent = ''; }, err => {
        status.textContent = err && err.code === 'login' ? t('Please sign in to use the recognition.', 'Hãy đăng nhập để dùng bộ nhận dạng.')
          : t('The recognition could not be loaded.', 'Không tải được bộ nhận dạng.');
      });
      let loading = true; E.ready.finally(() => { loading = false; });
      setTimeout(() => { if (loading && isOpen) status.textContent = t('Loading the recognition…', 'Đang tải bộ nhận dạng…'); }, 150);
    }
    function close() {
      if (!isOpen) return;
      if (strokes.length && pending && !store.paused) take(); else clearPad();
      list = []; taken = null; showCands();
      isOpen = false; typing = false; el.classList.remove('typing'); el.hidden = true; if (openPad === api) openPad = null;
      ownKeyboard();
      if (!inline) {
        document.removeEventListener('pointerdown', onOutside, true);
        removeEventListener('resize', place); removeEventListener('scroll', place, true);
      }
      ime.handwritingChanged(false);
    }
    const api = { open, close, get isOpen() { return isOpen; }, get typing() { return typing; } };
    return api;
  }

  window.VietImeHandwriting = { pad };
})();
