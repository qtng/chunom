/*
The writer: a text field in which Quốc Ngữ becomes Quốc Âm Tân Tự (QATT) and/or Chữ Nôm. One editor for both sites: qatt.org/editor.html and chunom.org/chunom/writer.html
(the pages load it from chunom.org: /chunom/js/qatt-writer.js, from qatt.org https://chunom.org/chunom/js/qatt-writer.js). The pages only give the header and the texts around the card.

  <div id="writer" class="card-box writer"></div>
  QattWriter.mount(document.getElementById('writer'), { switch: 'qatt', storage: 'chunom_writer_' })

  switch  'qatt'  the Chunom writer: Chữ Nôm candidates are always on, the switch "Quốc Âm Tân Tự" turns QATT on and off (off at the start)
          'nom'   the QATT editor: QATT is always on, the switch "Chữ Nôm" turns the candidate list on and off (off at the start)
  storage the prefix of the keys in localStorage (the size and the switch are kept)

  QattWriter.attach(textarea)   QATT in a single text field (admin/admin-slides.html): Telex always on, Enter converts the word before the cursor, no bar, no switches

Needs (loaded before) js/parser.js, js/qatt-text.js, js/fonts.js (the fonts of the list) and, for Telex and the Nôm candidates, ime.js of the Chunom site (VietIme). The page
may put an element with the class `qatt-only` anywhere: it is shown while QATT is on (the class `qatt-on` on <body>).
*/
const QattWriter = (() => {
  const BASE = document.currentScript && document.currentScript.src;   // js/pa-text.js is loaded from next to this file when the page has not loaded it
  const CSS = `
    .writer { padding: 0; overflow: hidden; }
    .writer-pad { padding: .25rem; }
    #field { display: block; width: 100%; min-height: 11.4rem; padding: .75rem .9rem; font-size: 1.5rem; line-height: 1.5; border: none; outline: none; background: transparent;
      color: var(--ink); resize: none; font-family: var(--qfont), var(--pafont, "PA"), system-ui, sans-serif; }
    #field.vertical { writing-mode: vertical-rl; height: 24rem; min-height: 0; resize: horizontal; overflow: auto; }   /* vertical, lines from right to left */
    .writer-bar { display: flex; flex-direction: column; align-items: center; gap: 1.3rem; padding: .7rem .6rem; border-top: 1px solid var(--line);
      background: color-mix(in srgb, currentColor 3%, transparent); }   /* a tint of the text colour: light on a light theme, dark on a dark one */
    @media (min-width: 768px) { .writer-bar { flex-direction: row; justify-content: space-between; } .opts { order: 1; } .bar-buttons { order: 2; } }   /* wide: the switches on the left, the buttons on the right */
    .writer-bar .btn { font-size: .85rem; padding: .25rem .8rem; }
    /* the QATT toolbar above the card, centred: everything about QATT (reading, font, convert); the font is always there, the rest while QATT is on (the space stays, so the card does not move),
       it never wraps, the dropdowns give way */
    .qatt-bar { display: flex; flex-wrap: nowrap; justify-content: center; align-items: center; margin: 0 0 .6rem; min-height: 1.9rem; font-size: .78rem; }
    body:not(.qatt-on) .qatt-bar .group > :not(#font) { visibility: hidden; }   /* the font is always there, the rest only while QATT is on */
    body.pa-site .qatt-bar .group > :not(#font) { visibility: visible; }   /* the Chunom writer: Convert and the PA button are always there, also with PA off */
    .pa-help { display: block; width: fit-content; margin-top: -.1rem; font-size: .72rem; line-height: 1.2; color: var(--muted); text-decoration: underline; text-underline-offset: 2px; white-space: nowrap; }   /* under the switch Phonetic annotation */
    .pa-help[hidden] { display: none; }
    .qatt-bar #pa-btn, html .qatt-bar #pa-btn, html[data-theme] .qatt-bar #pa-btn { font-family: var(--pafont, "PA"), system-ui, sans-serif !important; font-size: 1.1rem; line-height: 1.2; padding: 0 .5rem; min-width: 2.4rem; min-height: 1.9rem; display: inline-flex; align-items: center; justify-content: center; letter-spacing: 0; text-transform: none; }   /* the preview is a PA cell, as high as the Convert button */
    .qatt-bar .group { display: flex; flex: 0 1 auto; align-items: center; gap: .4rem; white-space: nowrap; min-width: 0; }
    .qatt-bar select { flex: 0 1 auto; font-size: .78rem; padding-top: .1rem; padding-bottom: .1rem; min-width: 4.2rem; text-overflow: ellipsis; }
    .qatt-bar .btn { flex: none; font-size: .78rem; padding: .1rem .6rem; }
    .qatt-bar .variants { display: inline-flex; flex: none; gap: .2rem; }
    .qatt-bar .variants .btn, html .qatt-bar .variants .btn, html[data-theme] .qatt-bar .variants .btn { font-family: var(--qfont), system-ui, sans-serif !important; font-size: 1.1rem; line-height: 1.2; padding: 0 .45rem; min-width: 2.1rem; letter-spacing: 0; text-transform: none; }   /* the preview of the variant is a QATT character: larger than the text of the bar */
    /* the buttons of the toolbar are the same in every theme: square with a little rounding (some themes give buttons slanted corners or cut edges) */
    html .qatt-bar .btn, html[data-theme] .qatt-bar .btn { border-radius: .35rem !important; clip-path: none !important; }
    /* the size, in the card above the field */
    .size-bar { display: flex; justify-content: center; padding: .5rem .6rem 0; font-size: .78rem; }
    .size-bar label { display: flex; align-items: center; gap: .3rem; white-space: nowrap; margin: 0; flex: 1 1 8rem; max-width: 15rem; }
    .size-bar input[type=range] { flex: 1 1 auto; width: 0; min-width: 4rem; accent-color: var(--accent); }
    @media (max-width: 419.98px) { #convert-btn .lbl { display: none; } }   /* on a very narrow screen the button is only its symbol */
    #size-label { min-width: 2.6em; color: var(--muted); }
    .qatt-only, .pa-only { display: none; }
    .qatt-on li.qatt-only { display: list-item; }
    .pa-on .pa-only { display: block; }
    .bar-buttons, .opts { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: .5rem; }
    .opts { gap: .2rem 1.5rem; align-items: flex-start; }   /* the switches at one height (the PA switch has its link below) */
    .opts .form-check { margin: 0; }
    @media (max-width: 575.98px) {   /* on a phone the switches are a little tighter, and in one row from 360 px on */
      .opts { gap: .2rem .8rem; }
      .opts .form-check { white-space: nowrap; font-size: .85rem; padding-left: 2.2em; }
      .opts .form-check-input { margin-left: -2.2em; }
    }
    @media (min-width: 360px) and (max-width: 575.98px) { .opts { flex-wrap: nowrap; } }
    .opts .form-check-input:checked { background-color: var(--accent); border-color: var(--accent); }
    .status { padding: 0 .9rem .7rem; text-align: center; font-size: .9rem; color: var(--muted); }
    .status b { color: var(--ink); font-weight: 600; }
    /* floating candidate list: ime.js draws it under the caret, the page only sets its colours */
    :root { --vietime-color: var(--ink); --vietime-border: 1px solid var(--line); --vietime-active: rgba(168, 54, 42, .10); --vietime-ring: rgba(168, 54, 42, .45); --vietime-remainder: var(--accent); }
    .vietime { box-shadow: 0 .6rem 1.6rem rgba(60, 40, 20, .22); }
    @media (max-width: 575.98px) { #field { min-height: 14rem; } }
    @media (min-width: 576px) { #field { min-height: 21.6rem; font-size: 1.7rem; } }   /* twice as high on a wide screen */`;

  // the toolbar stands above the card, centred, so that the card is always the same
  const BAR = `
      <div class="group">
        <select id="font" autocomplete="off" class="form-select form-select-sm w-auto" aria-label="Font"></select>
        <select id="decoding" autocomplete="off" class="form-select form-select-sm w-auto" aria-label="Rhyme table" data-vi-aria-label="Bảng vần" title="Rhyme table" data-vi-title="Bảng vần"></select>
        <a class="btn btn-quiet" id="style-link" href="https://qatt.org/style-guide.html" target="_blank" rel="noopener" aria-label="What is the style guide?" data-vi-aria-label="Sổ tay chính tả là gì?" title="What is the style guide?" data-vi-title="Sổ tay chính tả là gì?"><i class="bi bi-info-circle"></i></a>
        <button type="button" class="btn btn-quiet" id="convert-btn" title="If the field has QATT characters, convert them to Quốc Ngữ; else convert every Quốc Ngữ word to QATT"><i class="bi bi-arrow-repeat"></i> <span class="lbl" data-vi="Chuyển QATT">Convert QATT</span></button>
        <button type="button" class="btn btn-quiet" id="pa-btn" hidden disabled>·</button>
        <span class="variants" id="variants" role="group" aria-label="Variants of the characters before the cursor" data-vi-aria-label="Biến thể của các ký tự trước con trỏ"><button type="button" class="btn btn-quiet" disabled>·</button><button type="button" class="btn btn-quiet" disabled>·</button></span>
      </div>
`;

  const HTML = `
    <div class="size-bar">
      <label><input type="range" id="size" min="50" max="400" step="10" value="100" autocomplete="off" aria-label="Size"><span id="size-label">100%</span></label>
    </div>
    <div class="writer-pad">
      <textarea id="field" lang="vi" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Text" placeholder="Type here…" data-vi-placeholder="Gõ ở đây…"></textarea>
    </div>
    <div class="writer-bar">
      <div class="bar-buttons">
        <button type="button" class="btn btn-quiet" id="example-btn"><i class="bi bi-magic"></i> <span data-vi="Mẫu">Sample</span></button>
        <button type="button" class="btn btn-quiet" id="clear-btn"><i class="bi bi-x-lg"></i> <span data-vi="Xóa">Clear</span></button>
        <button type="button" class="btn btn-quiet" id="copy-btn"><span data-vi="Sao chép">Copy</span></button>
      </div>
      <div class="opts">
        <div class="form-check form-switch">
          <input class="form-check-input" type="checkbox" role="switch" id="mode-select" autocomplete="off">
          <label class="form-check-label" for="mode-select" id="mode-label" ></label>
          <a id="pa-help" class="pa-help" href="https://chunom.org/chunom/pa/" target="_blank" rel="noopener" hidden data-vi="PA là gì?">what is PA?</a>
        </div>
        <div class="form-check form-switch">
          <input class="form-check-input" type="checkbox" role="switch" id="telex-select" autocomplete="off" checked>
          <label class="form-check-label" for="telex-select">Telex</label>
        </div>
        <div class="form-check form-switch">
          <input class="form-check-input" type="checkbox" role="switch" id="vertical-select" autocomplete="off">
          <label class="form-check-label" for="vertical-select" data-vi="Dọc">Vertical</label>
        </div>
      </div>
    </div>
    <div id="status" class="status mt-4"></div>`;

  const NOT_LETTER = /[^\p{Script=Latin}\p{M}]/u, WORD_END = /[\p{Script=Latin}\p{M}]+$/u;   // Han characters are letters too, but no Quốc Ngữ
  const LETTER = c => c >= 0xF0000 && c <= 0xF0099, JOINER = 0xF009A, COMBINER = 0xF009B;   // a cell is what the font draws as one square: a letter of the block, a joiner or combiner with another letter, and the tone marks after it
  const PA_J = 0xF00D0, PA_K = 0xF00D1, PA_ONSET = c => c >= 0xF00D2 && c <= 0xF00E8, PA_NUC = c => c >= 0xF00E9 && c <= 0xF00FE, PA_END = c => c >= 0xF00FF && c <= 0xF010E;   // the code points of PA (js/pa-text.js)
  const RUBY_OVER = 0xF00B0, RUBY_UNDER = 0xF00B1, RUBY_BASE = c => (c >= 0x2E80 && c <= 0xD7FF) || (c >= 0xF900 && c <= 0xFAFF) || (c >= 0x20000 && c <= 0x3FFFF);   // the annotation controls (shared by PA and QATT); the base is a CJK character (not the private use area)
  const IS_LINK = s => /^[\u{F009A}\u{F009B}\u{F00D0}\u{F00D1}]$/u.test(s);   // a joiner or combiner (QATT or PA)
  const WINDOW = 64;
  // the cells of all scripts (QATT, and PA when js/pa-text.js is there)
  // a CJK character that is annotated (the ruby control behind it and one syllable: a PA stem with its coda, or a QATT cell) is one unit like a cell
  const RUBY_BASE_RE = '[\\u{2E80}-\\u{D7FF}\\u{F900}-\\u{FAFF}\\u{20000}-\\u{3FFFF}]', RUBY_START = new RegExp('^' + RUBY_BASE_RE + '[\\u{F00B0}\\u{F00B1}]', 'u');
  const rubyUnit = () => RUBY_BASE_RE + '[\\u{F00B0}\\u{F00B1}](?:' + (typeof PaText === 'undefined' ? '' : PaText.CELL.source + '(?:[\\u{F00FF}-\\u{F0108}][\\u{F0109}-\\u{F010E}]?)?|') + QattText.CELL.source + ')';
  const cellAny = () => new RegExp(rubyUnit() + '|' + QattText.CELL.source + '|' + (typeof PaText === 'undefined' ? '' : PaText.CELL.source + '|') + '[\\u{F009A}-\\u{F00A3}]+|[\\u{F00D0}\\u{F00D1}]|[^]', 'gu');


  // The behaviour of QATT in a text field (the editor and every field of `attach`): the word before the cursor becomes QATT characters, the cells stay whole (the cursor does not
  // go inside one, Backspace and Delete remove a whole cell, joiners that join nothing go).
  //   o.parser     the VietnameseParser (decoding)
  //   o.on()       whether QATT is on now
  //   o.refresh()  called after every change
  //   o.converted() called when a word became QATT (the editor hides its Nôm candidates)
  //   o.convertOn  'any' (the default): a space, any other character that is no letter, and Enter convert the word before it; 'enter': Enter only
  //   o.keys()     { space, enter }: what each converts the word before the cursor to ('qatt', 'pa', or 'nom' / 'none': nothing here); instead of convertOn
  //   o.paOptions() the options of PaText.word (stacked)
  function wire(typer, o) {
    const { parser } = o;
    const keys = () => o.keys ? o.keys() : { space: o.convertOn === 'enter' ? 'none' : 'qatt', enter: 'qatt' };
    // whether the PA syllable `text`, which comes at `start`, is an annotation: one syllable right behind a CJK character
    const annotates = (start, text) => {
      if (typeof PaText === 'undefined' || !new RegExp('^(?:' + PaText.SYL.source + ')$', 'u').test(text)) return false;
      const before = Array.from(typer.value.slice(Math.max(0, start - 2), start)).pop();
      return !!before && RUBY_BASE(before.codePointAt(0));
    };
    // the word that ends right before `end` becomes the characters of a script (if there are any)
    const convertBefore = (end, script = 'qatt') => {
      const m = WORD_END.exec(typer.value.slice(0, end));
      const text = m && (script === 'pa' ? (typeof PaText !== 'undefined' && PaText.word(m[0], parser, o.paOptions ? o.paOptions() : {})) : QattText.word(m[0], parser));
      if (!text) return false;
      const start = end - m[0].length, caret = typer.selectionStart;
      const lead = script === 'pa' && annotates(start, text) ? String.fromCodePoint(RUBY_OVER) : '';   // PA behind a CJK character: at once an annotation (Escape behind it makes it normal text again)
      typer.setRangeText(lead + text, start, end, 'end');
      const at = caret + lead.length + text.length - m[0].length;
      typer.setSelectionRange(at, at);
      return true;
    };

    // ----- keeping the cells whole -----
    // the cell that ends after the position ('before'), starts before it ('after') or contains it (no `which`): {start, end}
    const cellAt = (text, pos, which) => {
      const from = Math.max(0, pos - WINDOW), part = text.slice(from, pos + WINDOW);
      for (const m of part.matchAll(cellAny())) {
        const start = from + m.index, end = start + m[0].length;
        if (which === 'before' ? (start < pos && pos <= end) : which === 'after' ? (start <= pos && pos < end) : (start < pos && pos < end)) return { start, end };
      }
      return null;
    };
    // removes the joiners and combiners that join nothing: a joiner needs a letter that is still an onset before it and a letter after it, a combiner a letter on both sides
    const tidy = () => {
      const text = typer.value, caret = typer.selectionStart, end = typer.selectionEnd;
      const cps = Array.from(text, ch => ch.codePointAt(0));
      let out = '', open = false, prev = 0, i = 0, dropBeforeStart = 0, dropBeforeEnd = 0;
      cps.forEach((c, k) => {
        const next = cps[k + 1], len = c > 0xFFFF ? 2 : 1;
        let keep = true;
        if (LETTER(c)) open = prev !== JOINER && prev !== COMBINER;
        else if (c === JOINER) { keep = open && LETTER(next); open = false; }
        else if (c === COMBINER) { keep = LETTER(prev) && LETTER(next); open = false; }
        else if (c === RUBY_OVER || c === RUBY_UNDER) { keep = RUBY_BASE(prev) && (PA_ONSET(next) || LETTER(next)); open = false; }   // annotation over / under: a CJK character before it, a PA or QATT syllable after it
        else if (c === PA_J) { keep = PA_ONSET(prev) && PA_NUC(next); open = false; }   // PA: a joiner sits between an onset and a nucleus, a combiner between a stem and a coda or tone
        else if (c === PA_K) { keep = PA_NUC(prev) && PA_END(next); open = false; }
        else open = false;
        if (keep) { out += String.fromCodePoint(c); prev = c; }
        else { if (i < caret) dropBeforeStart += len; if (i < end) dropBeforeEnd += len; }
        i += len;
      });
      if (out === text) return;
      typer.value = out;
      typer.setSelectionRange(caret - dropBeforeStart, end - dropBeforeEnd);
    };

    // a deletion that cut a cell (QATT, PA, an annotated character) in two becomes the deletion of the whole cell: { value, caret } or null (as QattText.repairDeletion, for the cells of all scripts)
    const repairCut = (was, now, caret) => {
      const length = was.length - now.length;
      if (length <= 0 || caret < 0 || caret + length > was.length || was.slice(0, caret) + was.slice(caret + length) !== now) return null;
      let start = caret, end = caret + length;
      for (const m of was.matchAll(cellAny())) {
        const a = m.index, z = a + m[0].length;
        if (a < caret && caret < z) start = a;
        if (a < caret + length && caret + length < z) end = z;
      }
      return start === caret && end === caret + length ? null : { value: was.slice(0, start) + was.slice(end), caret: start };
    };
    // the text as it was before the last edit, to repair a deletion that cut a cell in two (keyboards that bypass the Backspace handler below)
    let before = '';
    typer.addEventListener('beforeinput', () => { before = typer.value; });
    const repairDeletion = () => {
      const fixed = repairCut(before, typer.value, typer.selectionStart);
      if (!fixed) return;
      typer.value = fixed.value;
      typer.setSelectionRange(fixed.caret, fixed.caret);
    };

    // Backspace and Delete remove a whole cell
    typer.addEventListener('beforeinput', e => {
      if (!o.on() || e.isComposing || (e.inputType !== 'deleteContentBackward' && e.inputType !== 'deleteContentForward')) return;
      const pos = typer.selectionStart;
      if (pos !== typer.selectionEnd) return;
      const cell = cellAt(typer.value, pos, e.inputType === 'deleteContentBackward' ? 'before' : 'after');
      if (!cell || (typer.value.codePointAt(cell.start) < 0xF0000 && !RUBY_START.test(typer.value.slice(cell.start, cell.end)))) return;   // other text: as usual
      if (e.inputType === 'deleteContentBackward' && cell.end === pos && RUBY_START.test(typer.value.slice(cell.start, cell.end))) {   // Backspace behind an annotation: first only the ruby control goes, the syllable is normal text
        e.preventDefault();
        dissolve(cell, pos);
        return;
      }
      e.preventDefault();
      // the joiners and combiners around the cell go with it (also when they stand next to it alone)
      const text = typer.value;
      let from = cell.start, to = cell.end;
      while (from >= 2 && IS_LINK(text.slice(from - 2, from))) from -= 2;
      while (to < text.length && IS_LINK(text.slice(to, to + 2))) to += 2;
      typer.setRangeText('', from, to, 'end');
      typer.setSelectionRange(from, from);
      tidy();
      o.refresh();
    });

    // an annotation becomes normal text: the ruby control behind the CJK character goes (the cursor stays behind the syllable); Escape and Backspace do it
    const dissolve = (cell, pos) => {
      const control = cell.start + Array.from(typer.value.slice(cell.start, cell.end))[0].length;
      typer.setRangeText('', control, control + 2, 'end');   // the control is one character outside the BMP: two units
      typer.setSelectionRange(pos - 2, pos - 2);
      lastPos = pos - 2;
      o.refresh();
    };
    // Escape right behind an annotated character dissolves the annotation
    typer.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || !o.on()) return;
      const pos = typer.selectionStart;
      if (pos !== typer.selectionEnd) return;
      const cell = cellAt(typer.value, pos, 'before');
      if (!cell || cell.end !== pos || !RUBY_START.test(typer.value.slice(cell.start, cell.end))) return;
      e.preventDefault();
      dissolve(cell, pos);
    });

    // the cursor (and the ends of a selection) never sit inside a cell: it jumps to the end of the cell when it moved forward, else to its start
    let lastPos = 0;
    const snap = () => {
      if (!o.on() || document.activeElement !== typer) return;
      let a = typer.selectionStart, b = typer.selectionEnd;
      if (a === b) {
        const cell = cellAt(typer.value, a);
        if (cell) a = b = a > lastPos ? cell.end : cell.start;
      } else {
        a = cellAt(typer.value, a)?.start ?? a;
        b = cellAt(typer.value, b)?.end ?? b;
      }
      if (a !== typer.selectionStart || b !== typer.selectionEnd) typer.setSelectionRange(a, b, typer.selectionDirection);
      lastPos = typer.selectionStart;
    };

    // The character just typed ends the word before it. Space and Enter are swallowed when the word was converted (the cells are squares,
    // there is no space between them); any other character stays.
    const flush = (length, swallow, script = 'qatt') => {
      if (script !== 'qatt' && script !== 'pa') return;   // 'nom' (the candidates of ime.js) and 'none' convert nothing here
      const pos = typer.selectionStart;
      if (pos !== typer.selectionEnd || pos < length) return;
      if (!NOT_LETTER.test(typer.value.slice(pos - length, pos)) || !convertBefore(pos - length, script)) return;
      o.converted();   // the word is QATT now: no Nôm candidates
      if (!swallow) return;
      const at = typer.selectionStart;
      typer.setRangeText('', at - length, at, 'end');
    };
    typer.addEventListener('input', e => {
      if (!o.on()) return;
      repairDeletion();
      if (!e.isComposing && (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph')) flush(1, true, keys().enter);
      else if (!e.isComposing && e.inputType === 'insertText' && e.data && NOT_LETTER.test(e.data)) flush(e.data.length, /^\s+$/.test(e.data), keys().space);
      if (!e.isComposing) tidy();
      o.refresh();
    });
    // keyboards that compose whole words (Android): the space comes with the end of the composition
    typer.addEventListener('compositionend', e => setTimeout(() => {
      if (!o.on()) return;
      if (e.data && NOT_LETTER.test(e.data.slice(-1))) flush(1, /\s/.test(e.data.slice(-1)), keys().space);
      tidy();
      o.refresh();
    }, 0));


    document.addEventListener('selectionchange', snap);
    return { convertBefore, tidy };
  }

  function mount(root, options = {}) {
    const mode = options.switch === 'nom' ? 'nom' : 'qatt';
    const prefix = options.storage || 'qatt_writer_';
    if (!document.getElementById('qatt-writer-style')) {
      const style = document.createElement('style'); style.id = 'qatt-writer-style'; style.textContent = CSS; document.head.append(style);
    }
    const wrap = document.createElement('div'), bar = document.createElement('div');
    bar.className = 'qatt-bar'; bar.innerHTML = BAR;
    root.before(wrap); wrap.append(bar, root);
    root.innerHTML = HTML;
    const $ = id => wrap.querySelector('#' + id);
    const typer = $('field'), status = $('status');
    const store = {
      get(key, fallback) { try { const v = localStorage.getItem(prefix + key); return v === null ? fallback : v; } catch { return fallback; } },
      set(key, value) { try { localStorage.setItem(prefix + key, value); } catch { /* storage may be blocked */ } }
    };

    const parser = typeof VietnameseParser !== 'undefined' ? new VietnameseParser(VietnameseParser.DEFAULT) : null;
    const haveQatt = !!parser && typeof QattText !== 'undefined', haveIme = typeof VietIme !== 'undefined';
    let havePa = !!parser && typeof PaText !== 'undefined';
    // The two sites differ in the switch. qatt.org (switch 'nom'): QATT is always on (Space and Enter convert the word before the cursor), the switch "Chữ Nôm" turns the list of
    // candidates on (Enter picks the first one). The Chunom writer (switch 'qatt'): there is no QATT; the Nôm candidates are always on and the switch "Phonetic annotation" turns PA on: Space
    // converts the word before the cursor to PA (js/pa-text.js, loaded from next to this file when the page has not loaded it), Enter picks the first candidate. The address
    // writer.html?pa=1 has it on from the start (?pa=0 off).
    const paSite = mode === 'qatt';
    const modeBox = $('mode-select'), paBtn = $('pa-btn');
    $('mode-label').innerHTML = paSite ? 'Phonetic annotation' : 'Chữ Nôm';
    if (paSite) $('mode-label').setAttribute('data-vi', 'Phiên âm');
    if (paSite ? !havePa : !haveIme) modeBox.closest('.form-check').hidden = true;   // the PA switch is shown when js/pa-text.js has arrived
    if (!haveIme) $('telex-select').closest('.form-check').hidden = true;
    const keys = { space: 'none', enter: 'none' };
    let qatt = false, pa = false, nom = false;   // what is on now
    const apply = () => {
      if (paSite) { pa = havePa && modeBox.checked; qatt = false; nom = haveIme; keys.space = pa ? 'pa' : 'nom'; keys.enter = 'nom'; }
      else { qatt = haveQatt; pa = false; nom = haveIme && modeBox.checked; keys.space = 'qatt'; keys.enter = 'qatt'; }
    };

    // Enter picks the first Nôm character; Space does too, except with QATT or PA on, where it converts
    // options.handwriting ('button'): the pen of ime.js at the edge of the field opens its handwriting pad (the Chunom writer)
    const imeOptions = () => ({ telex: $('telex-select').checked, candidates: nom, returnSelect: nom, spaceSelect: nom && !qatt && !pa, handwriting: options.handwriting || false });
    const ime = haveIme ? new VietIme(typer, imeOptions()) : null;
    $('telex-select').addEventListener('change', () => ime && ime.update(imeOptions()));

    // ---------- QATT ----------
    // the fonts of the list of qatt.org (js/fonts.js defines their @font-face rules; admins also get the fonts marked admin; the Chunom writer shows only the fonts marked cjk, those that also have Chữ Nôm)
    const admin = () => typeof isAdmin === 'function' && isAdmin();
    const FONTS = typeof QATT_FONTS !== 'undefined' ? QATT_FONTS.filter(f => (!f.admin || admin()) && (mode === 'nom' || f.cjk)).map(f => [f.family, f.label]) : [];
    const DEFAULT_FONT = FONTS.some(([family]) => family === options.font) ? options.font : 'Pen';   // options.font: the font chosen at the start (the Chunom writer: KhaiPhong)
    const decoding = $('decoding'), font = $('font'), size = $('size');
    for (const [name, label, vi, hidden] of VietnameseParser.TABLES) { if (hidden) continue; const o = new Option(label, name, name === VietnameseParser.DEFAULT, name === VietnameseParser.DEFAULT); o.setAttribute('data-vi', vi); decoding.append(o); }
    for (const [family, label] of FONTS) font.append(new Option(label, family, family === DEFAULT_FONT, family === DEFAULT_FONT));
    const heading = (select, label, vi) => { const value = select.value, g = document.createElement('optgroup'); g.label = label; g.setAttribute('data-vi-label', vi); g.append(...select.options); select.append(g); select.value = value; };
    heading(decoding, 'Choose rhyme table', 'Lựa chọn bảng vần');
    // ?table=qt2: start with that table (the end page of a level of the course links here); not stored
    const askedName = new URLSearchParams(location.search).get('table'), askedTable = (askedName && VietnameseParser.ALIASES[askedName]) || askedName;   // old names (qt3) too
    if (parser && askedTable && [...decoding.options].some(o => o.value === askedTable)) { decoding.value = askedTable; parser.setDecoding(askedTable); }
    heading(font, 'Choose QATT font', 'Lựa chọn phông chữ');


    // QATT characters are in the private use area: the field needs a QATT font in front of the Nôm fonts, also with QATT off (existing QATT characters keep their look)
    function applyFont() {
      document.documentElement.style.setProperty('--qfont', `"${font.value}"`);
      document.documentElement.style.setProperty('--pafont', paFontStack(font.value).map(f => `"${f}"`).join(', '));   // the PA font of the same style (js/fonts.js)
      if (ime) ime.update({ fontList: [font.value, ...(paSite ? paFontStack(font.value) : [])] });   // ime.js sets the font of the field: the QATT font, then the PA font of its style
      typer.style.fontSize = Math.round(size.value * 0.363) + 'px';   // 100% is 36 pixels
      $('size-label').textContent = size.value + '%';
    }
    // another table: every QATT cell is read with the old table and written with the new one, other text stays as it is
    decoding.addEventListener('change', () => {
      if (window.QattStats) QattStats.event('decoding_switch', decoding.value);
      typer.value = QattText.recode(typer.value, parser, new VietnameseParser(decoding.value));
      parser.setDecoding(decoding.value);
      if (ime) ime.hide();
      refresh();
    });
    font.addEventListener('change', applyFont);   // the font is not stored: every visit starts with Pen
    size.addEventListener('input', () => { store.set('size', size.value); applyFont(); });
    $('vertical-select').addEventListener('change', () => { typer.classList.toggle('vertical', $('vertical-select').checked); typer.focus(); });

    function setState() {
      apply();
      document.body.classList.toggle('qatt-on', qatt || pa);
      document.body.classList.toggle('pa-on', pa);
      document.body.classList.toggle('pa-site', paSite);
      paBtn.hidden = $('pa-help').hidden = !paSite;
      $('decoding').hidden = !qatt;
      $('variants').hidden = !qatt;
      status.innerHTML = paSite ? (pa ? '<b>Space</b> converts PA, <b>Enter</b> picks first Hán Nôm' : '<b>Space</b> and <b>Enter</b> pick first Hán Nôm')
        : qatt && nom ? '<b>Space</b> converts QATT, <b>Enter</b> picks first Hán Nôm'
        : nom ? '<b>Space</b> and <b>Enter</b> pick first Hán Nôm'
        : qatt ? '<b>Space</b> and <b>Enter</b> convert QATT'
        : '';
      if (ime) { ime.update(imeOptions()); if (!nom) ime.hide(); }
      applyFont();
      refresh();
    }
    modeBox.addEventListener('change', () => { store.set(paSite ? 'pa' : 'on', modeBox.checked); setState(); });   // kept only when somebody chose it (not from the address)

    wire(typer, { parser, on: () => qatt || pa, keys: () => keys, paOptions: () => ({ stacked: true }), refresh: () => refresh(), converted: () => ime && ime.hide() });

    // what depends on the text and the cursor: the dropdown of the variants
    function refresh() { showVariants(); showPaPreview(); }
    // The PA button (the Chunom writer, always there, also with PA off): the word before the cursor as a PA cell, live; a click puts it in the place of the word
    const paWord = () => {
      if (!paSite || !havePa || typer.selectionStart !== typer.selectionEnd) return null;
      const at = typer.selectionStart, next = typer.value.charAt(at);
      if (next && !NOT_LETTER.test(next)) return null;   // not in the middle of a word
      const m = WORD_END.exec(typer.value.slice(0, at));
      const text = m && PaText.word(m[0], parser, { stacked: true });
      return text ? { text, start: at - m[0].length, end: at } : null;
    };
    let shownPa = null;
    function showPaPreview() {
      const w = paWord(), key = w ? w.text : '';
      if (key === shownPa) return;
      shownPa = key;
      paBtn.disabled = !w;
      paBtn.textContent = w ? w.text : '·';
      paBtn.title = w ? (window.Lang && Lang.t ? Lang.t('Insert as PA', 'Chèn phiên âm') : 'Insert as PA') : '';
      if (w) paBtn.setAttribute('aria-label', paBtn.title); else paBtn.removeAttribute('aria-label');
    }
    paBtn.addEventListener('mousedown', e => e.preventDefault());   // the field keeps the focus
    paBtn.addEventListener('click', () => {
      const w = paWord();
      if (!w) return;
      typer.focus({ preventScroll: true });
      typer.setRangeText(w.text, w.start, w.end, 'end');
      if (ime) ime.hide();
      shownPa = null;
      refresh();
    });
    document.addEventListener('langchange', () => { shownPa = null; showPaPreview(); });
    // Variants (the dropdown next to Convert): what can be done to the characters before the cursor, offered in this order (the dropdown is on when there is something, else off):
    // Tham Thư (stack): the cursor stands behind two letters of QATT (U+F0000..U+F0099) whose second is a single letter (a letter after a joiner is the rhyme of a pair, so it does not
    //   count); the tone marks of the second one may stand between it and the cursor. The first can be a single letter or the end of a pair, but not the upper part of a stack.
    //   It puts the combiner U+F009B between the two letters.
    // Neutral tone: the cursor stands right behind a letter, so the cell has no tone mark yet; the mark of ngang U+F009C is put behind it.
    // Unmarked: the letter before the cursor (behind its tone marks) is the form with marking stroke 1 (ông) standing alone; it becomes the unmarked form (code point - 1), so the bare consonant can have a tone.
    // The cursor stays behind the same characters.
    const NEUTRAL = 0xF009C, variantBtns = Array.from(document.querySelectorAll('#variants .btn'));
    const utf16 = c => c > 0xFFFF ? 2 : 1;
    const variants = () => {
      if (!qatt || typer.selectionStart !== typer.selectionEnd) return [];
      const at = typer.selectionStart, before = Array.from(typer.value.slice(0, at), ch => ch.codePointAt(0)), after = typer.value.codePointAt(at);
      if (after === JOINER || after === COMBINER) return [];   // the cursor is inside a cell
      let j = before.length - 1;
      while (j >= 0 && before[j] >= 0xF009C && before[j] <= 0xF00A3) j--;
      const pos = i => before.slice(0, i).reduce((n, c) => n + utf16(c), 0);   // the position of before[i] in the text
      const edit = (from, length, text, caret) => {
        typer.setRangeText(text, from, from + length, 'preserve');
        typer.focus({ preventScroll: true });   // the cursor stays in the field (the dropdown does not keep the focus)
        typer.setSelectionRange(caret, caret);
        refresh();
      };
      const list = [], str = (...cps) => String.fromCodePoint(...cps);   // `view`: the characters as they will stand, shown on the button
      // the cell that ends at index k: a letter, or a pair (letter + joiner + letter) with the letter before the joiner
      const cellEnding = k => before.slice(before[k - 1] === JOINER && k >= 2 && LETTER(before[k - 2]) ? k - 2 : k, k + 1);
      const tones = before.slice(j + 1);   // the tone marks between the letter and the cursor stand in the preview too
      if (j >= 1 && LETTER(before[j]) && (before[j] - 0xF0000) % 7 !== 1 && LETTER(before[j - 1]) && before[j - 2] !== COMBINER)   // not when the second letter is the form with stroke 1
        list.push({ id: 'tham', en: 'Tham Thư', vi: 'Tham Thư', view: str(...cellEnding(j - 1), COMBINER, before[j], ...tones), run: () => edit(pos(j), 0, str(COMBINER), at + 2) });   // before the second letter
      if (j >= 0 && LETTER(before[j]) && (before[j] - 0xF0000) % 7 === 1 && before[j - 1] !== JOINER && before[j - 1] !== COMBINER)   // the form with stroke 1 (ông) alone: the unmarked form, e.g. to give the bare consonant a tone
        list.push({ id: 'plain', en: 'Unmarked', vi: 'Dạng không đánh dấu', view: str(before[j] - 1, ...tones), run: () => edit(pos(j), 2, str(before[j] - 1), at) });
      if (j === before.length - 1 && j >= 0 && LETTER(before[j]))
        list.push({ id: 'neutral', en: 'Neutral tone', vi: 'Thanh ngang', view: str(...cellEnding(j), NEUTRAL), run: () => edit(at, 0, str(NEUTRAL), at + 2) });
      return list;
    };
    // two small buttons with a place of their own each (neutral tone, Tham Thư or unmarked): a middot and off, or a preview of the result (a click does it; the mouse does not take the focus from the field)
    const SLOTS = ['neutral', 'tham'];   // the second button is Tham Thư, or Unmarked when the letter before the cursor is the form with stroke 1 (Tham Thư is never possible then)
    let shownVariants = null;
    const slotted = () => { const list = variants(); return SLOTS.map(id => list.find(v => v.id === id) || (id === 'tham' ? list.find(v => v.id === 'plain') : undefined)); };
    function showVariants() {
      const slots = slotted(), key = slots.map(v => v ? v.id + v.view : '').join();
      if (key === shownVariants) return;
      shownVariants = key;
      variantBtns.forEach((btn, i) => {
        const v = slots[i];
        btn.disabled = !v;
        btn.textContent = v ? v.view : '·';
        btn.title = v ? (window.Lang && Lang.t ? Lang.t(v.en, v.vi) : v.en) : '';
        if (v) btn.setAttribute('aria-label', btn.title); else btn.removeAttribute('aria-label');
      });
    }
    variantBtns.forEach((btn, i) => {
      btn.addEventListener('mousedown', e => e.preventDefault());
      btn.addEventListener('click', () => { const v = slotted()[i]; if (v) v.run(); });
    });
    document.addEventListener('langchange', () => { shownVariants = null; showVariants(); });
    document.addEventListener('selectionchange', () => { if (document.activeElement === typer) refresh(); });

    // Tham Thư is treated apart, as if the combiner were not there: the two parts of a stack are read one by one and the combiner becomes the IDS character for "above and below"
    // (U+2FF1) between their readings; the other way round such an IDS character between two QATT cells becomes the combiner again
    const IDS_STACK = '\u2FF1', COMBINER_CHAR = String.fromCodePoint(COMBINER), NEUTRAL_CHAR = String.fromCodePoint(NEUTRAL);
    // the QATT characters of a text read as Quốc Ngữ: every cell by its reading, separated by spaces; other text as it is
    // the orthography qt2 (Advanced) writes a stack of three: there a stack is one syllable and is read whole (qt1 has no stacks)
    const stacks = text => parser.simple || parser.hybrid ? [text] : text.split(COMBINER_CHAR);
    const readAsQuocNgu = text => stacks(text).map(piece => {
      let out = '', afterCell = false;
      for (const [part] of piece.matchAll(QattText.CELL_ANY)) {
        const read = /^[\u{F0000}-\u{F0099}]/u.test(part) ? QattText.reading(part, parser) : '?';
        const isCell = read !== '?';   // a cell without a reading (e.g. a pair with a letter of stroke 1) stays as it is, like any other character
        if (isCell) out += (afterCell ? ' ' : '') + read + (part.endsWith(NEUTRAL_CHAR) && !(parser.simple && parser.simple.separate) ? NEUTRAL_CHAR : '');   // the mark of the neutral tone stays behind the word
        else out += (afterCell && /[\p{L}\p{N}]/u.test(part) ? ' ' : '') + part;
        afterCell = isCell;
      }
      return out;
    }).join(IDS_STACK);
    // every Quốc Ngữ word becomes QATT; an IDS stack character right behind and before QATT characters becomes the combiner
    const toQatt = text => text.replace(/[\p{Script=Latin}\p{M}]+/gu, w => QattText.word(w, parser) ?? w)
      .replace(/(?<=[\u{F0000}-\u{F00A3}])\u2FF1(?=[\u{F0000}-\u{F0099}])/gu, COMBINER_CHAR);
    // Convert: with QATT characters that have a reading in the field they become Quốc Ngữ, else every Quốc Ngữ word becomes QATT; both after the table chosen (the style guide at the start)
    // (the parts of a stack are cells of their own; a cell without a reading, such as a pair with a letter of stroke 1, does not count: it stays as it is, and the field can still be converted back)
    const readable = text => paSite ? havePa && new RegExp(PaText.SYL.source, 'u').test(text)
      : stacks(text).some(piece => QattText.cells(piece).some(c => QattText.reading(c.cell, parser) !== '?'));
    if (paSite) {   // Convert reads and writes PA
      const lbl = $('convert-btn').querySelector('.lbl');
      lbl.textContent = 'Convert PA'; lbl.setAttribute('data-vi', 'Chuyển phiên âm');
      $('convert-btn').title = 'If the field has PA characters, convert them to Quốc Ngữ; else convert every Quốc Ngữ word to PA';
    }
    $('convert-btn').addEventListener('click', () => {   // no focus: the keyboard of a phone stays closed
      const v = typer.value;
      typer.value = paSite ? (readable(v) ? PaText.read(v, parser) : PaText.convert(v, parser, { stacked: true })) : (readable(v) ? readAsQuocNgu(v) : toQatt(v));
      refresh();
    });
    // Sample: one of the texts at random (not the one shown last), written in what is chosen: QATT after the table chosen, PA, else (the Chunom writer without PA) Quốc Ngữ
    const SAMPLES = [
      'Cây trong rừng kia ai trồng mặt trời ai lấy làm lồng cho kim ô',
      'Khi lên bảy lên tám tuổi chơi nghịch đã có khí tướng người đứng đầu',
      'Đêm xuân trời trong mây lặng ở nhà trọ nơi đất khách tôi tỉnh giấc giữa canh khuya',
      'Tôi sẽ bước lên cung trăng kết duyên được với Hằng Nga mới thôi',
      'Thắp ngọn đèn lên thấy trắng phau con cò mấp máy suốt đêm thâu',
      'Mây tan mưa tạnh liễu xanh om qua mái thuyền quan mắt ghẻ nhòm'
    ];
    let lastSample = -1;
    $('example-btn').addEventListener('click', () => {
      let i;
      do i = Math.floor(Math.random() * SAMPLES.length); while (i === lastSample);
      lastSample = i;
      const text = SAMPLES[i];
      typer.value = paSite ? (pa ? PaText.convert(text, parser, { stacked: true }) : text) : QattText.convert(text, parser).replace(/\s+/g, '');   // QATT without the spaces
      refresh();
    });

    // ---------- buttons ----------
    const copyBtn = $('copy-btn');
    copyBtn.addEventListener('click', async () => {
      const label = copyBtn.innerHTML;
      try { await navigator.clipboard.writeText(typer.value); }
      catch { typer.select(); document.execCommand('copy'); }
      copyBtn.textContent = 'Copied';
      setTimeout(() => { copyBtn.innerHTML = label; }, 1400);
    });
    $('clear-btn').addEventListener('click', () => {
      typer.value = '';
      typer.dispatchEvent(new Event('input', { bubbles: true }));
      typer.focus();
    });

    font.value = DEFAULT_FONT;
    size.value = store.get('size', '100');
    modeBox.checked = store.get(paSite ? 'pa' : 'on', 'false') === 'true';   // off at the start on both sites
    const asked = new URLSearchParams(location.search).get('pa');   // writer.html?pa=1: PA on (the Chunom writer)
    if (paSite && asked !== null) modeBox.checked = !['0', 'off', 'false', 'no'].includes(asked.toLowerCase());
    setState();
    // js/pa-text.js next to this file, when the page has not loaded it: PA is there from the moment it has arrived
    if (!havePa && BASE && parser) {   // also in the editor of qatt.org: the cells of PA stay whole there too
      const arrived = () => { havePa = typeof PaText !== 'undefined'; if (havePa && paSite) { modeBox.closest('.form-check').hidden = false; setState(); } };
      if (window.Readings && Readings.ready) Readings.ready().then(arrived, () => {});   // navigation.js loads it once (it may be loading it for the readings at this moment: a second copy would declare PaText again)
      else {
        const tag = document.createElement('script');
        tag.src = new URL('pa-text.js', BASE).href;
        tag.onload = arrived;
        document.head.append(tag);
      }
    }
    return { field: typer };
  }
  // QATT in any text field, without the editor around it: Telex is always on, Enter turns the word before the cursor into QATT characters (a space stays a space), the
  // cells stay whole. The field gets a font for the QATT characters. Needs the same scripts as mount() (ime.js of the Chunom site for Telex).
  //   QattWriter.attach(document.querySelector('textarea'))   (also an <input>: there Enter converts the word before the cursor and does not send the form)
  function attach(field, options = {}) {
    if (!field || typeof VietnameseParser === 'undefined' || typeof QattText === 'undefined') return null;
    const parser = new VietnameseParser(VietnameseParser.DEFAULT);
    const ime = typeof VietIme !== 'undefined' ? new VietIme(field, { telex: true, candidates: false, returnSelect: false, spaceSelect: false }) : null;
    field.style.fontFamily = 'system-ui, "Pen Medium", sans-serif';   // the QATT font after the text font (before a generic family, or it is never used)
    const core = wire(field, { parser, on: () => true, refresh: () => {}, converted: () => ime && ime.hide(), convertOn: options.convertOn || 'enter' });
    // a one-line field has no line break to convert on, and Enter would send the form: Enter converts the word before the cursor, and only without one it goes on as usual
    if (field.tagName === 'INPUT') field.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || field.selectionStart !== field.selectionEnd) return;
      if (!core.convertBefore(field.selectionStart)) return;
      e.preventDefault();
      if (ime) ime.hide();
      core.tidy();
    });
    return { field };
  }
  return { mount, attach };
})();
