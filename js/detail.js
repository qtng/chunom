/*
The detail popup of a character (readings, glyphs, related characters, the pages in the Bonet dictionary (dict/data/bonet-checked.json.sealed), the pages in further dictionaries (dict-refs.json), the "Add to deck" button), shared by the pages of chunom.org.

  <script src="…/chunom/js/detail.js"></script>       the popup builds itself when it is first opened
  ChunomDetail.open('生日');                              opens it (loads the dictionary and Bootstrap on demand)
  ChunomDetail.open('熾', null, null, 'xảy');           with the reading shown big in the head (if the character has it; e.g. from ?r= of a link)
  ChunomDetail.get().configure({ urlFor, onQattClick, onClose })
      urlFor(nom, reading)  address of the history entry of the open popup, with its main reading (default: the address of the page, unchanged)
      onQattClick(text) a click on a glyph in the popup (default: search for it in the dictionary, index.html)
      onClose()         the popup was closed by the back button
  document 'chunom:deckchange' ({ deckId, nom, added }) after a character was added to or removed from a deck
*/
(() => {
const BASE = new URL('./', document.currentScript?.src || location.href); // the folder js/ of chunom
const SITE = new URL('../../', BASE).href; // the root of the Chunom site, also when a page of another site loads this script
// the dictionary: written by the sync from the database to cdn.qatt.org/dict/ (sealed, fixed names): dict-entries.json.sealed (the former dict.csv), dict-meanings.json.sealed
const CDN_DICT = 'https://cdn.qatt.org/dict/';
// an admin (app_metadata.is_admin in the Supabase session of this browser) sees the entries changed in the table dict_entries at once (the
// visitors after the next sync) and a pencil that opens /chunom/admin/entry.html
const SB_URL = 'https://kfgqhhmdzboszpwsqkxt.supabase.co', SB_KEY = 'sb_publishable_99iUsu3_BQ6mp1TbZUEWlw_iVhDJhPi';
const adminSession = () => {
  try { const s = JSON.parse(localStorage.getItem('sb-kfgqhhmdzboszpwsqkxt-auth-token')); return s?.user?.app_metadata?.is_admin === true ? s : null; } catch { return null; }
};
// the characters in scanned Nôm books: chars/<code>.json ({ c, n, works: { work: places }, sheets: [[[work, page, box, sure, star], …], …] }), one sprite a sheet
// (chars/<code>-<1…>.webp, cells of 64 px, 10 a row), works.json (titles, ids of the catalogue), page = canvas of the copy, box in 1/10000; <code> = the code points in hex, joined by "-"; no file = no finds
const CDN_SCANS = 'https://cdn.qatt.org/nom-index/';
const BONET_OFFSET = 39, BONET_WIDTH = 1422;   // as in dict/dictionaries.js: image number = page + offset; the boxes of bonet-checked.json are in pixels of a page 1422 wide
// the dictionaries whose page of a character is shown as a link (no picture of the page): key of dict-refs.json (the sync, from the database) -> name and address
const DICTIONARIES = {
  gdnhv: { name: 'Giúp đọc Nôm và Hán Việt', url: page => `https://archive.org/details/giupdocnomvahanviet/page/${page}/mode/1up` },
};
// the reader of the sealed data files (Bonet), js/sealed.js (navigation.js loads it); claimed now, while this script runs; null without it
const SEALED = (() => { try { return window.Sealed ? Sealed.claim() : null; } catch { return null; } })();
const sealedJson = url => SEALED ? SEALED.json(url).catch(() => ({})) : Promise.resolve({});
const BOOTSTRAP_JS = new URL('../vendor/bootstrap/js/bootstrap.bundle.min.js', BASE).href;   // next to this script: also from a page of qatt.org
const ICONS_CSS = new URL('../vendor/bootstrap-icons/bootstrap-icons.min.css', BASE).href;

// Small DOM helper: el('div', { className: 'x', 'data-copy': '…' }, child, 'text', [more]).
// Texts become text nodes, never HTML; known properties directly, everything else (data-*, aria-*, role) with setAttribute.
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key.includes('-') || !(key in node)) node.setAttribute(key, value); else node[key] = value;
  }
  node.append(...children.flat(Infinity).filter(child => child != null && child !== false && child !== ''));
  return node;
}

// The stroke order (js/stroke-order.js) is loaded when a popup shows a single character: resolves to window.StrokeOrder, null when it cannot be loaded
let strokeOrderScript = null;
function loadStrokeOrder() {
  if (window.StrokeOrder) return Promise.resolve(window.StrokeOrder);
  strokeOrderScript ||= new Promise(resolve => {
    const script = el('script', { src: new URL('stroke-order.js', BASE).href });
    script.onload = () => resolve(window.StrokeOrder || null);
    script.onerror = () => resolve(null);
    document.head.append(script);
  });
  return strokeOrderScript;
}

// The presentation of a character (js/present.js), loaded on the first click on its button: resolves to window.Present, null when it cannot be loaded
let presentScript = null;
const loadPresent = () => presentScript ||= ChunomDetail.loadScript(new URL('present.js', BASE).href, () => window.Present).then(() => window.Present || null)
  .catch(() => { presentScript = null; return null; });

const NOM_CHAR = /[一-鿿㐀-䶿\u{20000}-\u{323af}]/u;

// The look of the popup: the colours come from the variables of the page (--ink, --cinnabar, … of qatt.org and its themes; the values after the comma are the
// classic look for pages without them), its buttons are btn-cinnabar / btn-quiet of the theme. The rules that only colour start with :where(#detailModal)
// (no weight beyond Bootstrap's own), so that the rules of a theme (html[data-theme] .modal-content, …) win; Canvas is white, dark in a dark theme.
const STYLE = `
#copy-toast { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); background: #2b2118; color: #fff; padding: 8px 16px;
  border-radius: 20px; font-size: .85rem; z-index: 9999; display: none; border: 1px solid #2b2118; }
#detailModal { --dm-ink: var(--ink, #2b2118); --dm-cinnabar: var(--cinnabar, #a8362a); --dm-paper: var(--paper, #f7efdc); --dm-line: var(--line, #e4d9c0);
  --dm-field: var(--field, #cdbf9f); --dm-muted: var(--muted, #7b6c58); --dm-bg: color-mix(in srgb, var(--dm-paper) 15%, Canvas); }
:where(#detailModal) .modal-content { background: var(--dm-bg); color: var(--dm-ink); border-radius: 1rem; border: 1px solid var(--dm-line); }
:where(#detailModal) .modal-header, :where(#detailModal) .modal-footer { border-color: var(--dm-line); }
:where(#detailModal) .modal-title { font-family: Georgia, "Times New Roman", serif; font-weight: 400; }
#detailModal .text-secondary { color: var(--dm-muted) !important; }
#detailModal .font-serif { font-family: var(--font-cjk, "Pen"), serif; }   /* --font-cjk of /chunom/css/site.css; the name for a page without it */
#detailModal .font-monospace { font-family: var(--font-cjk, "Pen"), monospace; }
#detailModal .lh-sm { line-height: 1.1; }
#detailModal .list-group { border-top: 1px solid var(--dm-line) !important; }
#detailModal .list-group-item { background: transparent !important; border: 0 !important; border-bottom: 1px solid var(--dm-line) !important; border-radius: 0 !important; margin: 0 !important; color: var(--dm-ink); }
#detailModal .list-group-item:last-child { border-bottom: 0 !important; }
#detailModal .list-group-item-action:hover { background: color-mix(in srgb, var(--dm-paper) 60%, transparent) !important; }
#detailModal .glyph-box { min-width: 120px; height: 160px; flex-shrink: 0; cursor: pointer; border-color: var(--dm-line) !important; position: relative; }
#detailModal .so-play { margin-top: .4rem; padding: .15rem .7rem; border-radius: 999px; display: inline-flex; align-items: center; gap: .3rem; font-size: .8rem; line-height: 1.2;
  border: 1px solid var(--dm-line); background: transparent; color: var(--dm-muted); }
#detailModal .so-play i { font-size: 1rem; }
#detailModal .so-play[hidden] { display: none; }
#detailModal .so-play:hover { color: var(--dm-ink); }
#detailModal .glyph-box.so-playing > :not(.so-overlay) { visibility: hidden !important; }   /* whatever the box shows (the animated gif, an svg, the character as text) is hidden while the animation plays; !important: the image has an inline visibility of its own */
#detailModal .so-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; --so-done: CanvasText; }   /* the stroke being drawn is in the ink of the player (cinnabar), it turns black once drawn (white in a dark theme, where Canvas is dark) */
#detailModal .so-overlay .so-svg { width: auto; height: 100%; aspect-ratio: 1; --so-still: var(--dm-ink); }
#detailModal .present-box { height: calc(min(86vw, 62vh, 28rem) + 2.6rem); background: #000; }   /* the stage of js/present.js, across the popup below its head */
#detailModal .badge-rank { font-weight: 400; border: 1px solid var(--dm-field); color: var(--dm-muted); font-size: .65rem; background: transparent; }
#detailModal .clickable-meta { cursor: pointer; transition: opacity .2s; }
#detailModal .clickable-meta:hover { opacity: 1 !important; text-decoration: underline; }
#detailModal .nom-char { cursor: pointer; }
#detailModal .nom-char, #detailModal .nom-char img { border-radius: .25rem; transition: background-color .15s, box-shadow .15s; }
#detailModal .nom-char:hover img, #detailModal .nom-char:not(:has(img)):hover { background-color: color-mix(in srgb, #2fa4d6 25%, transparent); box-shadow: 0 0 0 .2rem color-mix(in srgb, #2fa4d6 25%, transparent); }
#detailModal :is(qatt-code, .qatt-glyph) { cursor: pointer; vertical-align: sub; transition: filter .2s; }
#detailModal :is(qatt-code, .qatt-glyph):hover { filter: brightness(1.3); }
.qatt-font { font-size: 1.6em; line-height: 1; font-weight: 400; font-style: normal; }   /* the glyphs of a font (option qattFont), as big as the SVG */
#detailModal qatt-code svg { stroke: currentColor; stroke-linecap: round; fill: transparent; vertical-align: baseline; display: inline-block; height: 2em; position: relative; top: -.25em; }
#detailModal .deck-toggle { display: inline-flex; align-items: center; gap: .35rem; white-space: nowrap; }   /* btn-quiet, btn-cinnabar when the character is in a deck */
#detailModal .ipa-box { color: #4f9a5a; font-size: 1.05rem; line-height: 1.35; }
#detailModal .ipa-box sup { font-size: .65em; }
#detailModal .other-readings .rd-other { border: 0; background: none; padding: 0; color: inherit; text-decoration: underline dotted; text-underline-offset: .2em; }
#detailModal .other-readings .rd-other:hover { color: var(--dm-cinnabar); }
#detailModal .other-readings .rd-other.unsure { opacity: .55; }
#detailModal .compounds .cp-list { display: flex; flex-wrap: wrap; gap: .35rem .5rem; }
#detailModal .compounds .cp { border: 1px solid var(--bs-border-color); background: none; border-radius: 999px; padding: .1rem .6rem; color: inherit; line-height: 1.5; }
#detailModal .compounds .cp:hover { border-color: var(--dm-cinnabar); color: var(--dm-cinnabar); }
#detailModal .compounds .cp .n { font-family: var(--font-cjk, "Pen"), serif; margin-right: .35em; }
#detailModal .compounds .cp-more { border: 0; background: none; padding: 0 .2rem; color: var(--bs-secondary-color); text-decoration: underline dotted; }
#detailModal .bonet-box { display: flex; align-items: center; gap: .75rem; }
#detailModal .bonet-box a:hover, #detailModal .refs-box a:hover { color: var(--dm-cinnabar) !important; }
#detailModal .scans-box .s-list { display: flex; flex-wrap: wrap; gap: .3rem; }
#detailModal .scans-box .s-item { display: block; width: 48px; height: 48px; border: 1px solid var(--dm-line); border-radius: .3rem; background-color: #fff; background-repeat: no-repeat; }
#detailModal .scans-box .s-item:hover, #detailModal .scans-box .s-item:focus-visible { border-color: var(--dm-cinnabar); }
#detailModal .scans-box .s-item.unsure { border-style: dashed; opacity: .75; }
#detailModal .scans-box .s-item.star { border: 2px solid var(--dm-cinnabar); }
#detailModal .scans-box .s-all { max-height: 24rem; overflow-y: auto; }
#detailModal .variants-box .v-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(4rem, 1fr)); gap: .4rem; }
#detailModal .variants-box .v-item { display: flex; flex-direction: column; align-items: center; min-width: 0; background: none; border: 0; padding: .1rem; color: inherit; }
#detailModal .variants-box .v-more { grid-column: 1 / -1; justify-self: start; }
#detailModal .variants-box .v-item:hover .v-r { color: var(--dm-cinnabar); }
#detailModal .variants-box .v-ids { display: block; width: 28px; height: 28px; margin: 1.4px 0; font-size: 9px; line-height: 1; overflow: hidden; }
#detailModal .variants-box .v-ids svg { width: 100%; height: 100%; display: block; }
#detailModal .variants-box .v-r { font-size: .75rem; line-height: 1.2; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#detailModal .bonet-cut { display: block; flex: none; position: relative; width: 56px; height: 56px; overflow: hidden; border: 1px solid var(--dm-line); border-radius: .3rem; background: #fff; }
#detailModal .bonet-cut:hover { border-color: var(--dm-cinnabar); }
#detailModal .bonet-cut img { position: absolute; max-width: none; }
#detailModal .speak-btn { width: 2.2rem; height: 2.2rem; padding: 0; border: 1.5px solid var(--dm-cinnabar); border-radius: 50%; background: Canvas; display: inline-flex; align-items: center; justify-content: center; font-size: 1.05rem; flex: none; }
#detailModal .speak-btn:hover { background: var(--dm-cinnabar); color: #fff; opacity: 1; }
#detailModal .edit-entry { color: var(--dm-cinnabar); font-size: 1rem; text-decoration: none; opacity: .7; }
#detailModal .edit-entry:hover { opacity: 1; }
.speak-btn { border: 0; background: none; color: var(--cinnabar, #a8372b); padding: 0 .35rem; line-height: 1; font-size: 1.2rem; cursor: pointer; }
.speak-btn:hover, .speak-btn:focus-visible { opacity: .7; }
#deck-sheet { position: fixed; inset: 0; z-index: 5; display: flex; align-items: flex-end; justify-content: center; background: rgba(43, 33, 24, .45); opacity: 0; visibility: hidden; transition: opacity .2s, visibility .2s; }
#deck-sheet.open { opacity: 1; visibility: visible; }
#deck-sheet .sheet { width: min(100%, 32rem); max-height: 80vh; overflow-y: auto; background: var(--dm-bg); color: var(--dm-ink); border-radius: 1.2rem 1.2rem 0 0; padding: .8rem 1.2rem 1.4rem; transform: translateY(100%); transition: transform .25s ease-out; }
#deck-sheet.open .sheet { transform: none; }
#deck-sheet .sheet-title { font: 400 1.15rem Georgia, "Times New Roman", serif; }
#deck-sheet .deck-line { display: flex; align-items: center; border-bottom: 1px solid var(--dm-line); }
#deck-sheet .deck-line:hover { background: color-mix(in srgb, var(--dm-cinnabar) 6%, transparent); }
#deck-sheet .deck-row { display: flex; align-items: center; gap: .8rem; flex: 1; min-width: 0; padding: .65rem .3rem; border: 0; background: none; color: var(--dm-ink); text-align: left; }
#deck-sheet .deck-row .bi { font-size: 1.25rem; color: var(--dm-cinnabar); }
#deck-sheet .deck-open { flex: none; padding: .65rem .8rem; color: var(--dm-muted); text-decoration: none; }
#deck-sheet .deck-open:hover, #deck-sheet .deck-open:focus-visible { color: var(--dm-cinnabar); }
#deck-sheet .text-secondary { color: var(--dm-muted) !important; }`;

const MODAL = `
<div class="modal fade" id="detailModal" tabindex="-1" aria-hidden="true" aria-labelledby="modalTitle">
  <div class="modal-dialog modal-dialog-centered modal-lg">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title" id="modalTitle" data-vi="Chi tiết">Details</h5>
        <div class="d-flex align-items-center ms-auto">
          <button type="button" class="btn btn-sm btn-quiet deck-toggle"><i class="bi bi-plus-lg"></i> <span data-vi="Thêm vào bộ thẻ">Add to deck</span></button>
          <button type="button" class="ms-4 btn-close" data-bs-dismiss="modal" aria-label="Close" data-vi-aria-label="Đóng"></button>
        </div>
      </div>
      <div class="modal-body" id="modalBody"></div>
      <div class="modal-footer">
        <button type="button" class="btn btn-quiet deck-toggle"><i class="bi bi-plus-lg"></i> <span data-vi="Thêm vào bộ thẻ">Add to deck</span></button>
        <button type="button" class="btn btn-quiet" data-bs-dismiss="modal" data-vi="Đóng">Close</button>
      </div>
      <!-- Bottom sheet: add the character to one of the decks (inside the popup, so that the focus trap of Bootstrap does not interfere) -->
      <div id="deck-sheet" role="dialog" aria-modal="true" aria-labelledby="deck-sheet-title" aria-hidden="true">
        <div class="sheet">
          <div class="d-flex align-items-center mb-2">
            <div id="deck-sheet-title" class="sheet-title flex-grow-1 text-center ps-4" data-vi="Thêm vào bộ thẻ">Add to deck</div>
            <button type="button" id="deck-sheet-close" class="btn-close" aria-label="Close" data-vi-aria-label="Đóng"></button>
          </div>
          <div id="deck-sheet-body"></div>
        </div>
      </div>
    </div>
  </div>
</div>`;

class ChunomDetail {
  static #instance;
  static #data;
  static #audio;
  static #sound;
  static #bonet;
  static #refs;
  static #bonetNew;
  static #meanings;
  static #csv;
  static #variants;
  // Whether the CJK font of the site has a glyph for ch: drawn on a canvas with two different fallbacks, the same picture (not empty, not the box of a missing glyph) means the
  // font drew it (the slices of fonts.js cover ranges, not every code point of them)
  static async hasGlyph(ch) {
    const fam = getComputedStyle(document.documentElement).getPropertyValue('--font-cjk').trim() || '"Pen"';
    try { await document.fonts.load(`32px ${fam}`, ch); } catch { return true; }
    const pic = (fallback, c = ch) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 40; const g = cv.getContext('2d', { willReadFrequently: true });
      g.font = `32px ${fam}, ${fallback}`; g.textBaseline = 'top'; g.fillText(c, 2, 2);
      return g.getImageData(0, 0, 40, 40).data.join();
    };
    const a = pic('monospace');
    return a === pic('serif') && /[^0,]/.test(a) && a !== pic('monospace', '\u{10FFFD}');   // not the box of a missing glyph
  }

  static get() { return ChunomDetail.#instance ??= new ChunomDetail(); }

  /** Opens the popup for a character or word (Nôm). */
  // Pronounce Vietnamese text: the browser voice if there is one, else Google TTS through audiomanager.js
  static async speak(text) {
    if (text) return (await ChunomDetail.#audioManager()).speak(text, 'auto');
  }
  static async #audioManager() {
    if (!ChunomDetail.#audio) {
      await ChunomDetail.loadScript(new URL('../decks/audiomanager.js', BASE).href, () => typeof AudioManager !== 'undefined' && AudioManager);
      ChunomDetail.#audio ??= new AudioManager(new Audio(), {});
    }
    return ChunomDetail.#audio;
  }
  // The speech of a text without a recording as the bytes of an MP3 (Google TTS), not played; null when there is none
  static async speech(text) {
    const content = await (await ChunomDetail.#audioManager()).cloudAudio(text);
    return content ? Uint8Array.from(atob(content), c => c.charCodeAt(0)).buffer : null;
  }
  // A small speaker button for a reading
  static speakButton(text) {
    ChunomDetail.addStyle(); // the button is also used outside the popup (deck page), before the popup was opened
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'speak-btn';
    b.title = 'Pronounce';
    b.setAttribute('aria-label', 'Pronounce');
    b.innerHTML = '<i class="bi bi-volume-up-fill"></i>';
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); ChunomDetail.speak(text); });
    return b;
  }

  static addStyle() {
    if (!document.getElementById('chunom-detail-style')) document.head.append(el('style', { id: 'chunom-detail-style', textContent: STYLE }));
  }

  // Characters in lists and overviews: font (default) or the images of chunom-assets. ?nomimages=1 / 0 in the address sets it, the switch of the search page too;
  // kept in localStorage.nomImages. The characters shown for learning (practice, immersive) are always images.
  static nomImages() {
    try {
      const q = new URLSearchParams(location.search).get('nomimages');
      if (q === '1' || q === '0') localStorage.nomImages = q;
      return localStorage.nomImages === '1';
    } catch { return false; }
  }

  static open(nom, clickedId = null, row = null, reading = null) { return ChunomDetail.get().open(nom, clickedId, row, reading); }

  /** A sealed file of the dictionary on cdn.qatt.org/dict/ (fixed names, a few minutes in the cache; written by the sync). When it cannot be opened
   *  (e.g. a copy in the cache whose key the database no longer has after two syncs in a row) it is fetched once more, past the cache. */
  static dictFile(name) {
    if (!SEALED) return Promise.reject(new Error('sealed.js is missing'));
    return SEALED.json(CDN_DICT + name).catch(() => SEALED.json(CDN_DICT + name, { cache: 'reload' }));
  }

  /** The entries of the dictionary as CSV text (the format of the former dict.csv: reading, nom, meaning, level, strokes, rank, hex, standard):
   *  dict-entries.json.sealed (loaded once). */
  static entriesCsv() {
    return ChunomDetail.#csv ??= ChunomDetail.dictFile('dict-entries.json.sealed')
      .then(d => typeof d.csv === 'string' ? d.csv : Promise.reject(new Error('the file has no entries')))
      .catch(err => { ChunomDetail.#csv = null; throw err; });
  }

  /** The forms without a code point of Unicode that have a code of the dictionary (js/ids_forms.json: { "IDS-0001": [sequence, [reading, …]] }), loaded once:
   *  { byIds: Map sequence -> { code, ids, readings }, byCode: Map code -> the same }. Their main character is in js/glyph_relations.json (key: the sequence). */
  static #forms = null;
  static #render = null;   // js/ids-render.js, loaded once
  static #formMaps = { byIds: new Map(), byCode: new Map() };
  static loadForms() {
    return ChunomDetail.#forms ??= fetch(new URL('ids_forms.json', BASE))
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(list => {
        for (const [code, [ids, readings]] of Object.entries(list)) {
          const form = { code, ids, readings };
          ChunomDetail.#formMaps.byIds.set(ids, form); ChunomDetail.#formMaps.byCode.set(code, form);
        }
        return ChunomDetail.#formMaps;
      })
      .catch(err => { ChunomDetail.#forms = null; console.error('Forms without a code point not available', err); return ChunomDetail.#formMaps; });
  }
  /** The form of a sequence or a code (IDS-0001), null for everything else (and before loadForms is through). */
  static form(text) { return ChunomDetail.#formMaps.byIds.get(text) || ChunomDetail.#formMaps.byCode.get(String(text || '').trim().toUpperCase()) || null; }
  /** The main characters { variant: [kind, main] } (js/glyph_relations.json), loaded once. */
  static #relations = null;
  static loadRelations() {
    return ChunomDetail.#relations ??= fetch(new URL('glyph_relations.json', BASE))
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .catch(err => { ChunomDetail.#relations = null; throw err; });
  }

  /** The rows of the dictionary [reading, nom, meaning, …, rank] (loaded once; for an admin with the entries changed since the sync). */
  static loadData() {
    return ChunomDetail.#data ??= ChunomDetail.entriesCsv()
      .then(text => ChunomDetail.get().parseCSV(text))
      .then(rows => ChunomDetail.adminRows(rows))
      .catch(err => { ChunomDetail.#data = null; throw err; });
  }

  /** For an admin: the rows of the dictionary entries with the entries changed in the database (dict_entries, updated_at set): a changed row in its place
   * (pos = its line), a new one at the end. For everybody else (or when the session has expired) the rows as they are. */
  static async adminRows(rows) {
    const session = adminSession();
    if (!session || session.expires_at * 1000 < Date.now()) return rows;
    try {
      const res = await fetch(`${SB_URL}/rest/v1/dict_entries?select=pos,reading,nom,meaning,level,strokes,rank,hex,standard,n_fields&updated_at=not.is.null&origin=eq.curated`,
        { headers: { apikey: SB_KEY, Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
      if (!res.ok) return rows;
      for (const e of await res.json()) {
        const row = [e.reading, e.nom, e.meaning, e.level ?? '0', e.strokes ?? '', e.rank ?? '', e.hex ?? '', e.standard ?? ''].slice(0, e.n_fields || 6);
        if (e.pos === null) rows.push(row);
        else if (rows[e.pos]) rows[e.pos] = row;
      }
    } catch { /* the rows of the file */ }
    return rows;
  }

  /** The pencil of an admin: a link to the edit page of the entry (reading) of the character, else nothing. */
  static editLink(nom, reading) {
    if (!adminSession()) return null;
    const url = new URL('chunom/admin/entry.html', SITE);
    url.searchParams.set('c', nom);
    if (reading) url.searchParams.set('r', reading);
    const link = el('a', { className: 'edit-entry', href: url.href, title: window.Lang ? Lang.t('Edit entry', 'Sửa mục từ') : 'Edit entry', 'aria-label': 'Edit entry' },
      el('i', { className: 'bi bi-pencil', 'aria-hidden': 'true' }));
    link.addEventListener('click', e => e.stopPropagation());   // not the row below it
    return link;
  }

  /** The pages of further dictionaries per character (cdn.qatt.org/dict/dict-refs.json, loaded once): { dictionary: { glyph: [[reading, page, 1?]] } }; {} when it cannot
   *  be loaded. */
  static loadRefs() {
    return ChunomDetail.#refs ??= fetch(`${CDN_DICT}dict-refs.json`).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  }

  /** The places of the Bonet dictionary (dict/data/bonet-checked.json.sealed, loaded once): every frame on the scan with its character and reading, all
   *  checked by hand ({ rows: [[page, [x0, y0, x1, y1], char or null, reading or null, et or null], …] }; et: the further glyphs of a headword "A et B",
   *  which have no frame of their own: they point to the frame of A). Gives { rows, index: { char: [[page, x0, y0, x1, y1], …] }, readings: { char: [reading, …] }
   *  in the order of its places, et: { char: [true when the place is the frame of A, …] } } ({} parts when it cannot be loaded). */
  static loadBonet() {
    return ChunomDetail.#bonet ??= sealedJson(new URL('../dict/data/bonet-checked.json.sealed', BASE)).then(data => {
      const index = {}, readings = {}, et = {};
      for (const [page, box, ch, reading, more] of data?.rows || [])
        [ch, ...(more || [])].forEach((c, i) => {
          if (!c) return;
          (index[c] ??= []).push([page, ...box]);
          (readings[c] ??= []).push(reading || '');
          (et[c] ??= []).push(i > 0);
        });
      return { rows: data?.rows || [], index, readings, et };
    });
  }

  /** The readings of Bonet that the IME does not have for the character (once the IME is loaded): [{ char, reading, known: [the readings of the IME],
   *  places: [[page, x0, y0, x1, y1], …] }] in the order of the rows, and keys: Set of "page@x0,y0,x1,y1" of those places. Single characters only (an IDS
   *  sequence is never in the IME); not the same reading in another spelling (tone mark, i / y), nor ONLY_SPELLING. */
  static bonetNew() {
    const ONLY_SPELLING = new Set(['姉 tĩ']);   // = tỹ
    return ChunomDetail.#bonetNew ??= Promise.all([ChunomDetail.loadBonet(), ChunomDetail.loadIme()]).then(([{ rows = [] }]) => {
      if (!window.VietIme) return { list: [], keys: new Set() };
      const known = ch => [...new Set(VietIme.lookupGlyph(ch).filter(e => e.glyph === ch).map(e => e.reading.toLowerCase()))];
      // the same reading in another spelling (the owner, 2026-12-12): the tone mark on another vowel (hoá / hóa) or i for y (huỳnh / huình)
      const spelling = r => { const d = r.toLowerCase().normalize('NFD'), tone = d.replace(/[^\u0300\u0301\u0303\u0309\u0323]/g, '');
        return d.replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '').normalize('NFC').replace(/y/g, 'i') + tone; };
      const found = new Map(), keys = new Set();
      for (const [page, box, ch, reading] of rows) {
        if (!ch || !reading || [...ch].length !== 1 || ONLY_SPELLING.has(`${ch} ${reading}`)) continue;
        const k = known(ch);
        if (k.map(spelling).includes(spelling(reading))) continue;
        const key = `${ch} ${reading}`;
        if (!found.has(key)) found.set(key, { char: ch, reading, known: k, places: [] });
        found.get(key).places.push([page, ...box]);
        keys.add(`${page}@${box.join(',')}`);
      }
      return { list: [...found.values()], keys };
    });
  }

  /** For the variants of the popup (admins): the IDS table (js/ids-resolve.js), js/variants.js, its classes and js/form_pairs.json; null when not available. */
  static loadVariants() {
    return ChunomDetail.#variants ??= Promise.all([
      ChunomDetail.loadScript(new URL('ids-resolve.js', BASE).href, () => window.IdsResolve).then(() => IdsResolve.load()),
      ChunomDetail.loadScript(new URL('variants.js', BASE).href, () => window.ChunomVariants),
      fetch(new URL('variant_classes.json', BASE)).then(r => r.json()),
      fetch(new URL('form_pairs.json', BASE)).then(r => r.ok ? r.json() : []).catch(() => []),
      // the forms without a code point that the texts have (Bookshelf, Durand; the database, admins): { sequence: [uses, [[reading, n], …], [item, work, page, line]] }
      fetch(`${SB_URL}/rest/v1/rpc/text_ids_forms`, { method: 'POST', body: '{}',
        headers: { apikey: SB_KEY, Authorization: `Bearer ${adminSession()?.access_token}`, 'Content-Type': 'application/json' } })
        .then(r => r.ok ? r.json() : {}).catch(() => ({}))])
      .then(([, , classes, pairs, texts]) => {
        const forms = new Map();   // the pairs of simplified and traditional forms: variants too (sure)
        for (const pair of pairs) { const [a, b] = Array.from(pair); for (const [x, y] of [[a, b], [b, a]]) (forms.get(x) || forms.set(x, []).get(x)).push(y); }
        const attested = new Map(Object.keys(texts || {}).map(seq => [ChunomVariants.key(seq), seq]));
        return { classes, forms, texts: texts || {}, attested };
      })
      .catch(err => { console.error('Variants not available', err); return null; });
  }

  /** The meanings of the dictionary { "glyph|reading": { vi: [...], en: [...] } } (the curated ones and the compounds checked by AI; loaded once; {} when it cannot be loaded). */
  // the meanings: the sealed file cdn.qatt.org/dict/dict-meanings.json.sealed
  static loadMeanings() {
    return ChunomDetail.#meanings ??= ChunomDetail.dictFile('dict-meanings.json.sealed').then(d => d.words || {}).catch(() => ({}));
  }

  /** The meaning of a compound for a list (popup and search): its senses in the language of the page (else the other), without a leading "(…)",
   *  each part once (the sources often say the same), at most `max` of them (search: four, popup: all); '' without meanings. */
  static compoundBrief(m, max = 4) {
    if (!m) return '';
    const vi = (typeof Lang !== 'undefined' ? Lang.current : document.documentElement.lang) === 'vi';
    const list = (vi ? m.vi || m.en : m.en || m.vi) || [];
    const sep = list === m.en ? /[;,]\s*/ : /;\s*/;   // English lists synonyms with commas, Vietnamese writes sentences
    const seen = new Set(), parts = [];
    for (const g of list) for (let t of g.replace(/^\([^)]*\)\s*/, '').split(sep)) {
      t = t.trim().replace(/[.;]$/, '');
      const k = t.toLowerCase().replace(/^to /, '').replace(/[\s,]+/g, ' ');
      if (t && !seen.has(k)) { seen.add(k); parts.push(t); }
    }
    return parts.slice(0, max).join('; ');
  }

  static loadScript(src, ready) {
    if (ready()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      document.head.append(el('script', { src, onload: resolve, onerror: () => reject(new Error(`${src} not loaded`)) }));
    });
  }

  /** The Telex input method with the dictionaries of its candidates; they hold characters that are not in the csv. */
  static loadIme() {
    return ChunomDetail.loadScript(new URL('ime.js', BASE).href, () => window.VietIme)
      .then(() => window.VietIme.load())
      .catch(err => console.error('Input method dictionaries not available', err));
  }

  constructor() {
    this.options = {};
    this.data = [];
    this.deckIds = new Set();
    this.relatedBox = el('div', { className: 'related mt-2 text-center' });
  }

  // the decoding of the glyphs (parser.js), created when it is first needed
  get parser() {
    return this._parser ??= typeof VietnameseParser == 'undefined' ? null : new VietnameseParser();
  }

  /** urlFor(nom), onQattClick(text), onClose(): see above */
  configure(options) {
    Object.assign(this.options, options);
    return this;
  }

  // The popup is built when it is needed: styles, Bootstrap, the dictionary, the elements.
  setup() {
    return this.ready ??= (async () => {
      ChunomDetail.addStyle();
      if (!document.querySelector('link[href*="bootstrap-icons"]')) document.head.append(el('link', { rel: 'stylesheet', href: ICONS_CSS }));
      await ChunomDetail.loadScript(BOOTSTRAP_JS, () => window.bootstrap);
      if (typeof Qatt != 'undefined') new Qatt().observe('qatt-code'); // draws the glyphs of the popup (an element is drawn only once)
      [this.data] = await Promise.all([ChunomDetail.loadData(), ChunomDetail.loadForms()]);
      await ChunomDetail.loadScript(new URL('ipa.js', BASE).href, () => window.ChunomIpa).catch(() => {}); // the IPA is optional
      document.body.insertAdjacentHTML('beforeend', MODAL);
      this.toast = document.getElementById('copy-toast') || document.body.appendChild(el('div', { id: 'copy-toast' }));
      const modalEl = document.getElementById('detailModal');
      this.modal = new bootstrap.Modal(modalEl);
      this.modalBody = document.getElementById('modalBody');
      this.initRelations();
      this.initDecks();
      this.initHistoryHandler(modalEl);
      this.initClickHandler();
    })().catch(err => { this.ready = null; throw err; });
  }

  async open(nom, clickedId = null, row = null, reading = null) {
    await this.setup();
    this.showDetails(clickedId, nom, row, reading);
  }

  hide() {
    this.modal?.hide();
  }

  // The address of the history entry of the open popup: a link to share on the dictionary page, unchanged elsewhere
  urlFor(nom, reading) {
    return this.options.urlFor ? this.options.urlFor(nom, reading) : location.href;
  }

  initHistoryHandler(modalEl) {
    window.addEventListener('popstate', () => {
      this.modal.hide();
      this.options.onClose?.();
    });
    // After closing back to the element that opened the popup, so that the keyboard goes on from there
    modalEl.addEventListener('show.bs.modal', () => { this.returnFocus = document.activeElement; });
    modalEl.addEventListener('hidden.bs.modal', () => {
      if (history.state && history.state.modalOpen) history.back();
      this.returnFocus?.focus();
    });
    modalEl.addEventListener('hide.bs.modal', () => this.stopPresentation());
  }

  // Capture: these clicks win over the clickable row or tile below them
  initClickHandler() {
    document.addEventListener('click', e => {
      if (!e.target.closest('#detailModal')) return;
      const glyph = e.target.closest('qatt-code, .qatt-glyph');
      if (glyph?.title) {
        e.stopPropagation();
        const query = glyph.title.toLowerCase();
        if (this.options.onQattClick) this.options.onQattClick(query);
        else location.href = `${new URL('../index.html', BASE).href}?search=${encodeURIComponent(query)}`;
        return;
      }
      const nomChar = e.target.closest('.nom-char');
      if (nomChar) {
        e.stopPropagation();
        this.showDetails(null, nomChar.dataset.char);
        return;
      }
      if (e.target.closest('.so-play, .so-overlay')) return;   // the play button and the animation on the glyph are no clicks to copy it
      const copy = e.target.closest('[data-copy]');
      if (copy) this.copyText(copy.dataset.copy, copy);
    }, true);
  }

  initRelations() {
    ChunomDetail.loadRelations()
      .then(relations => {
        this.mainOf = relations;
        this.variantsOf = {};
        for (const [variant, [kind, main]] of Object.entries(relations)) (this.variantsOf[main] ??= []).push([variant, kind]);
        // Popup schon offen: Abschnitt nachtragen
        if (this.currentNom) this.renderRelated(this.currentNom);
      })
      .catch(err => console.error('Related characters not available', err));
  }

  // Das Hauptzeichen und alle seine Formen, ohne das Zeichen selbst

  renderRelated(nom) {
    const KINDS = { v: 'Variant', s: 'Simplified', t: 'Traditional' };
    const main = this.mainOf?.[nom]?.[1] || nom;
    const items = [];
    if (main !== nom) items.push([main, 'Standard form']);
    for (const [variant, kind] of this.variantsOf?.[main] || []) if (variant !== nom) items.push([variant, KINDS[kind]]);
    this.relatedBox.replaceChildren(...(items.length ? [
      el('div', { className: 'small text-secondary mb-1', textContent: 'Related' }),
      el('div', { className: 'd-flex flex-wrap justify-content-center gap-2' }, items.map(([ch, title]) => {
        const link = el('button', { type: 'button', className: 'btn btn-link text-reset p-0 border-0 text-decoration-none', title: `${title}: ${ChunomDetail.form(ch)?.code || ch}`, 'aria-label': `${title}: ${ChunomDetail.form(ch)?.code || ch}` }, this.nomChars(ch, 32));
        link.addEventListener('click', () => this.showDetails(null, ch));
        return link;
      }))
    ] : []));
  }

  // Decks: das Zeichen im Popup einem Deck der Flashcards zuordnen (Daten in Supabase, angemeldet)

  initDecks() {
    this.deckToggles = [...document.querySelectorAll('.deck-toggle')]; // in the header and in the footer of the popup
    this.deckSheet = document.getElementById('deck-sheet');
    this.deckSheetBody = document.getElementById('deck-sheet-body');
    for (const toggle of this.deckToggles) toggle.addEventListener('click', () => {
      this.openDeckSheet();
      toggle.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
    });
    this.deckSheet.addEventListener('click', e => { if (e.target === this.deckSheet) this.closeDeckSheet(); });
    document.getElementById('deck-sheet-close').addEventListener('click', () => this.closeDeckSheet());
    this.deckSheet.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      this.closeDeckSheet();
    });
    document.getElementById('detailModal').addEventListener('hidden.bs.modal', () => this.closeDeckSheet());
    // Der Login-Dialog liegt außerhalb des Popups; Bootstraps Fokus-Trap würde ihm den Fokus (E-Mail-Feld) wegnehmen
    window.addEventListener('focusin', e => {
      if (e.target.closest?.('dialog.qatt-login')) e.stopImmediatePropagation();
    }, true);
  }

  showToast(text) {
    this.toast.textContent = text;
    this.toast.style.display = 'block';
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { this.toast.style.display = 'none'; }, 2500);
  }

  signedIn() {
    return !!this.sp?.user && !this.sp.isAnonymous;
  }

  // true, wenn angemeldet; sonst öffnet sich der Login-Dialog (der Dienst wird erst jetzt gestartet, damit Besucher nicht anonym angelegt werden)

  async ensureSignedIn() {
    if (typeof SupabaseService === 'undefined' || typeof QattLogin === 'undefined') {
      this.showToast('Decks are not available right now.');
      return false;
    }
    this.sp ??= new SupabaseService();
    if (!this.sp.client) await this.sp.init();
    if (this.signedIn()) return true;
    QattLogin.open(this.sp, (window.Lang ? Lang.t('Sign in to save characters to your decks.', 'Đăng nhập để lưu chữ vào bộ thẻ của bạn.') : 'Sign in to save characters to your decks.'));
    return false;
  }

  // "Added" mit Haken auf gefülltem Button, wenn das Zeichen in einem eigenen Deck liegt

  updateDeckUi() {
    const inDeck = this.deckIdsNom === this.currentNom && this.deckIds.size > 0;
    for (const toggle of this.deckToggles) {
      toggle.classList.toggle('in-deck', inDeck);
      toggle.classList.toggle('btn-cinnabar', inDeck); // the button of the theme: red when the character is in a deck
      toggle.classList.toggle('btn-quiet', !inDeck);
      toggle.querySelector('i').className = `bi ${inDeck ? 'bi-check-lg' : 'bi-plus-lg'}`;
      const label = toggle.querySelector('span');
      label.dataset.vi = inDeck ? 'Đã thêm' : 'Thêm vào bộ thẻ';
      label.textContent = inDeck ? 'Added' : 'Add to deck';
    }
  }

  async loadDeckIds() {
    const nom = this.currentNom;
    const ids = await this.sp.getDeckIdsWithWord(nom);
    if (nom !== this.currentNom) return;
    this.deckIds = new Set(ids);
    this.deckIdsNom = nom;
    this.updateDeckUi();
  }

  async openDeckSheet() {
    if (!await this.ensureSignedIn()) return;
    this.deckSheet.classList.add('open');
    this.deckSheet.setAttribute('aria-hidden', 'false');
    this.deckSheetBody.replaceChildren(el('div', { className: 'text-center text-secondary py-4' }, el('div', { className: 'spinner-border spinner-border-sm' })));
    const [decks] = await Promise.all([this.sp.getDecks(), this.loadDeckIds()]);
    this.decks = decks;
    this.renderDeckSheet();
  }

  closeDeckSheet() {
    this.deckSheet.classList.remove('open');
    this.deckSheet.setAttribute('aria-hidden', 'true');
  }

  renderDeckSheet(creating = false) {
    const rows = this.decks.map(deck => {
      const has = this.deckIds.has(deck.id);
      const row = el('button', { type: 'button', className: 'deck-row', 'aria-pressed': has },
        el('i', { className: `bi ${has ? 'bi-check-circle-fill' : 'bi-circle'}` }),
        el('span', { className: 'flex-grow-1' }, el('span', { className: 'd-block fw-semibold', textContent: deck.title }),
          el('small', { className: 'text-secondary', textContent: `${deck.count || 0} items` })));
      row.addEventListener('click', () => this.toggleInDeck(deck, row));
      const open = el('a', { className: 'deck-open', href: `decks/deck.html?id=${deck.id}`, title: 'Open the deck', 'aria-label': `Open the deck ${deck.title}` }, el('i', { className: 'bi bi-box-arrow-up-right' }));
      return el('div', { className: 'deck-line' }, row, open);
    });
    const nameInput = el('input', { type: 'text', className: 'form-control', placeholder: 'Deck title', maxLength: 80, 'aria-label': 'Deck title' });
    const create = () => this.createDeck(nameInput.value);
    nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') create(); });
    const createBtn = el('button', { type: 'button', className: 'btn btn-cinnabar fw-bold px-4', textContent: 'Create' });
    createBtn.addEventListener('click', create);
    const newBtn = el('button', { type: 'button', className: 'btn btn-cinnabar w-100 py-2 fw-bold', textContent: 'New deck' });
    newBtn.addEventListener('click', () => this.renderDeckSheet(true));
    this.deckSheetBody.replaceChildren(
      el('div', { className: 'd-flex align-items-center gap-3 mb-2' },
        el('span', {}, this.nomChars(this.currentNom, 32)),
        el('span', { className: 'text-secondary', lang: 'vi', textContent: this.currentQn })),
      ...(rows.length ? rows : [el('p', { className: 'text-secondary small my-3', textContent: 'You have no decks yet.' })]),
      el('div', { className: 'mt-3' }, creating ? el('div', { className: 'd-flex gap-2' }, nameInput, createBtn) : newBtn));
    if (creating) nameInput.focus();
  }

  // Tells the page that a deck changed (a character added or removed, a deck created), so that it can show the new state
  announceDeckChange(deckId, added) {
    document.dispatchEvent(new CustomEvent('chunom:deckchange', { detail: { deckId, nom: this.currentNom, added } }));
  }

  async toggleInDeck(deck, row) {
    const nom = this.currentNom, qn = this.currentQn;
    const add = !this.deckIds.has(deck.id);
    row.disabled = true;
    const { error } = await this.sp.setWordInDeck(deck.id, { n: nom, qn }, add);
    if (error) {
      this.showToast('Could not save, please try again.');
      row.disabled = false;
      return;
    }
    this.announceDeckChange(deck.id, add);
    if (nom !== this.currentNom) return;
    this.deckIds[add ? 'add' : 'delete'](deck.id);
    deck.count = Math.max(0, (deck.count || 0) + (add ? 1 : -1));
    this.updateDeckUi();
    this.showToast(add ? `Added to “${deck.title}”` : `Removed from “${deck.title}”`);
    // after adding the sheet closes by itself; after removing it stays open for further changes
    if (add) this.closeDeckSheet(); else this.renderDeckSheet();
  }

  async createDeck(title) {
    title = title.trim();
    if (!title) return this.deckSheetBody.querySelector('input')?.focus();
    const nom = this.currentNom;
    this.deckSheetBody.querySelectorAll('input, button').forEach(node => { node.disabled = true; });
    const { error } = await this.sp.saveDeck({ id: crypto.randomUUID(), title, words: [{ n: nom, qn: this.currentQn }] });
    if (error) {
      this.showToast('Could not create the deck, please try again.');
      return this.renderDeckSheet(true);
    }
    this.announceDeckChange(null, true);
    this.closeDeckSheet();
    this.showToast(`Added to “${title}”`);
    if (nom === this.currentNom) this.loadDeckIds();
  }

  makeActivatable(el, action) {
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.addEventListener('click', action);
    el.addEventListener('keydown', (e) => {
      if (e.target === el && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        action();
      }
    });
  }

  parseCSV(text) {
    const rows = [];
    const lines = text.split(/\r?\n/);
    for (let line of lines) {
      if (!line.trim()) continue;
      const row = [];
      let cell = '', inQuotes = false;
      for (let char of line) {
        if (char === '"') inQuotes = !inQuotes;
        else if (char === ',' && !inQuotes) {
          row.push(cell.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
          cell = '';
        } else cell += char;
      }
      row.push(cell.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
      if (row.length >= 2) rows.push(row);
    }
    return rows;
  }

  // The glyphs of a Quốc Ngữ text, one element per syllable. With the option qattFont (a family of js/fonts.js, e.g. 'Pen'; the page loads qatt-text.js and
  // fonts.js) they are text of that font (QattText.word, as the editor does it; a syllable without a glyph is left out), else <qatt-code> elements that qatt.js draws as SVG.
  qattCodes(quocNgu, fontSize = 'inherit') {
    const codes = [], font = this.options.qattFont;
    for (const word of (quocNgu && this.parser ? quocNgu.split(/\s+/) : [])) {
      const parsed = word && this.parser.parse(word);
      // the glyph after the rhyme table of the decoding; a syllable without a glyph is left out
      if (!parsed?.qatt) continue;
      if (!font) { codes.push(' ', el('qatt-code', { title: word, style: `font-size: ${fontSize}`, textContent: parsed.qatt })); continue; }
      const text = typeof QattText != 'undefined' ? QattText.word(word, this.parser) : null;
      // the outer span has the size of the place, the inner one makes the glyph as big as the SVG was (1.6 em)
      if (text) codes.push(' ', el('span', { className: 'qatt-glyph', title: word, style: `font-size: ${fontSize}` }, el('span', { className: 'qatt-font', style: `font-family: "${font}", sans-serif`, textContent: text })));
    }
    return codes.slice(1);
  }

  // The reading of a dictionary entry: the readings chosen for the whole site (Readings of navigation.js: PA, QATT, Quốc Ngữ, any of them, or none);
  // only the entries of the list, not the head of the popup with the readings of the character itself. Drawn again when the choice changes.
  reading(qn) {
    const span = el('span', { className: 'text-secondary fw-bold fs-5 entry-reading', lang: 'vi', 'data-qn': qn });
    this.fillReading(span);
    if (!this.readingsHooked && window.Readings) {
      this.readingsHooked = true;
      document.addEventListener('readingschange', () => this.modalBody?.querySelectorAll('.entry-reading').forEach(e => this.fillReading(e)));
    }
    return span;
  }

  // The reading next to an entry without PA: PA is already drawn as ruby over the Chữ Nôm (entryNom), so it is left out here
  fillReading(span) {
    const qn = span.dataset.qn;
    if (!window.Readings) return span.textContent = qn;
    const kinds = Readings.shown().filter(k => k !== 'pa');
    if (!kinds.length) return span.replaceChildren();
    if (!kinds.includes('qatt')) return span.replaceChildren(...[kinds.includes('qn') ? qn : null].filter(Boolean));
    Readings.ready().then(() => {
      if (span.dataset.qn !== qn) return;
      span.replaceChildren(...kinds.map(k => { const s = document.createElement('span'); s.className = 'rd-' + k; s.textContent = Readings.text(qn, k); return s; }));
    }, () => span.textContent = qn);
  }

  // The Chữ Nôm of a dictionary entry. With PA chosen in the readings, every character gets its PA syllable as ruby: the PA text directly behind the
  // character with U+F00B0 between them, no tag in between (the font puts the PA over the character). Without PA, or if the syllables do not match
  // the characters, the usual images. Drawn again when the choice changes.
  entryNom(nom, qn) {
    const span = el('span', { className: 'fs-3 me-2 entry-nom', 'data-nom': nom, 'data-qn': qn });
    this.fillNom(span);
    if (!this.nomHooked && window.Readings) {
      this.nomHooked = true;
      document.addEventListener('readingschange', () => this.modalBody?.querySelectorAll('.entry-nom').forEach(e => this.fillNom(e)));
    }
    return span;
  }

  fillNom(span) {
    const nom = span.dataset.nom, qn = span.dataset.qn || '';
    const plain = () => span.replaceChildren(...this.nomChars(nom));
    if (!window.Readings || !Readings.state.pa) return plain();
    const chars = [...nom], syl = qn.trim().split(/\s+/);
    if (chars.length !== syl.length) return plain();
    plain();
    Readings.ready().then(() => {
      if (!Readings.state.pa || span.dataset.nom !== nom) return;
      const parts = chars.map((ch, i) => {
        const pa = NOM_CHAR.test(ch) ? Readings.text(syl[i], 'pa') : null;
        if (!pa || pa === syl[i]) return null;
        return el('span', { className: 'nom-char nom-ruby', 'data-char': ch, style: 'font-family: var(--font-cjk, "Pen"), serif; font-size: 52px; line-height: 1.4' }, ch + String.fromCodePoint(0xF00B0) + pa);
      });
      if (parts.every(Boolean)) span.replaceChildren(...parts);
    }, () => {});
  }

  // Nôm-Zeichen als Bild aus chunom-assets (Schrift als Ersatz), einzeln anklickbar

  // a form without a code point (its style is on the element: lists show it before the popup and its styles exist): drawn from its IDS (js/ids-render.js), its sequence as text until then or when it cannot be drawn
  formGlyph(form, size, opens = true) {   // opens: a click opens its details (not the big glyph of the popup, which is copied)
    const span = el('span', { className: opens ? 'nom-char ids-form' : 'ids-form', 'data-char': form.ids, title: form.code, style: `display: inline-block; vertical-align: middle; line-height: 1.1; overflow: hidden; width: ${size}px; height: ${size}px; font-size: ${Math.max(9, Math.round(size / 5))}px` }, form.ids);
    (ChunomDetail.#render ??= ChunomDetail.loadScript(new URL('ids-render.js', BASE).href, () => window.IdsRender))
      .then(() => IdsRender.draw(form.ids, { size: '100%', title: form.code }))
      .then(r => { if (r?.svg && !r.missing) { span.innerHTML = r.svg; Object.assign(span.firstChild.style, { display: 'block', width: '100%', height: '100%' }); } }).catch(() => {});
    return span;
  }

  nomChars(text, size) {
    const form = ChunomDetail.form(text);
    if (form) return [this.formGlyph(form, size || 32)];
    const asImage = ChunomDetail.nomImages();
    return [...(text || '')].map(ch => {
      if (!NOM_CHAR.test(ch)) return ch;
      if (!size) size = 32;
      if (!asImage) return el('span', { className: 'font-serif nom-char', 'data-char': ch, style: `font-size: ${size}px; line-height: 1.1` }, ch);
      const assetSize = size > 40 ? 160 : 32;
      const hex = ch.codePointAt(0).toString(16).toUpperCase();
      return el('span', { className: 'font-serif nom-char', 'data-char': ch },
        this.image([`${SITE}chunom-assets/generated/${assetSize}/${hex}.webp`], { alt: ch, width: size, height: size, loading: 'lazy', style: 'vertical-align: middle' }, () => ch));
    });
  }

  // Bild mit Ersatzquellen; scheitern alle, ersetzt fallback() das Bild. onError läuft bei jedem Fehlschlag.

  image(sources, attrs, fallback, onError) {
    if (!sources.length) return fallback();
    const img = el('img', attrs);
    let i = 0;
    img.addEventListener('error', () => {
      onError?.(img);
      if (++i < sources.length) img.src = sources[i]; else img.replaceWith(fallback());
    });
    img.src = sources[0];
    return img;
  }

  // A button under the big glyph (when there is a stroke order for it) plays the animation over the glyph and turns into a stop button meanwhile; a stop leaves the character of
  // the font (Pen) in its place. Exact lines (q 1) start by themselves (not with reduced motion), approximate ones on a click; both play once, then the character of the font stays.
  async attachStrokeOrder(box, nom) {
    const SO = await loadStrokeOrder();
    const record = SO && await SO.load(nom);
    if (!record || !box.isConnected) return;
    const exact = record.q === 1;
    const icon = el('i', { className: 'bi bi-play-fill' }), text = el('span', { textContent: 'Stroke order', 'data-vi': 'Thứ tự nét' });
    const button = el('button', { type: 'button', className: 'so-play' }, icon, text);
    box.after(button);
    let overlay = null, player = null;
    const playing = on => {
      icon.className = on ? 'bi bi-stop-fill' : 'bi bi-play-fill';
      text.textContent = on ? 'Stop' : 'Stroke order';
      text.dataset.vi = on ? 'Dừng' : 'Thứ tự nét';
    };
    const stop = () => {   // the character of the font instead of the animation
      player?.stop(); player = null;
      if (overlay) overlay.replaceChildren(SO.still(record));
      playing(false);
    };
    this.stopStrokes = () => { if (player) stop(); };
    const start = () => {
      this.stopPresentation();   // never both at once
      if (!overlay) {
        overlay = el('div', { className: 'so-overlay' });
        overlay.addEventListener('click', ev => ev.stopPropagation());
        box.append(overlay);
        box.classList.add('so-playing');
      }
      player?.stop();
      player = SO.play(overlay, record, { onEnd: () => { if (box.isConnected) stop(); } });
      playing(true);
    };
    button.addEventListener('click', event => {
      event.stopPropagation();   // not a click to copy the glyph
      if (player) stop(); else start();
    });
    if (exact && !this.presentation && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) start();
  }

  // The button "Animation" under the big glyph: plays the presentation of the character (js/present.js) with the main reading on a stage at the top of the popup;
  // what() gives { reading, meaning } at the time of the start. Once opened, the presentation starts by itself for every character (autoPresent, kept in
  // localStorage.presentAuto) until it is closed by hand: the close button of the stage or this button. Closing the popup only ends the one that is playing.
  presentButton(nom, what) {
    const icon = el('i', { className: 'bi bi-stars' }), text = el('span', { textContent: 'Animation', 'data-vi': 'Hoạt hình' });
    const button = el('button', { type: 'button', className: 'so-play' }, icon, text);
    button.addEventListener('click', () => {
      const on = !this.presentation;
      ChunomDetail.autoPresent(on);
      if (on) this.startPresentation(nom, what, button); else this.stopPresentation();
    });
    return button;
  }

  async startPresentation(nom, what, button) {
    this.stopStrokes?.();
    const audio = ChunomDetail.sound();
    const box = el('div', { className: 'present-box' }), mine = this.presentation = { box, player: null };
    this.modalBody.before(box);
    this.modalBody.closest('.modal').scrollTo({ top: 0, behavior: 'smooth' });
    const Present = await loadPresent();
    if (this.presentation !== mine) return;
    if (!Present) return this.stopPresentation();
    mine.player = Present.play(box, { char: nom, ...what(), script: this.presentScript(), onScript: kind => window.Readings?.set(kind), audio, speech: ChunomDetail.speech, speak: ChunomDetail.speak,
      onClose: err => { if (!err) ChunomDetail.autoPresent(false); this.stopPresentation(); button.focus(); } });
  }

  // Starts it by itself when it was left open: once the popup is on the screen (the drawing has to be measured) and its character is still the same
  startLeftOpen(nom, what, button) {
    const start = () => { if (this.currentNom === nom && button.isConnected && !this.presentation && ChunomDetail.autoPresent()) this.startPresentation(nom, what, button); };
    const modalEl = this.modalBody.closest('.modal');
    if (modalEl.classList.contains('show') && !this.modal._isTransitioning) setTimeout(start); else modalEl.addEventListener('shown.bs.modal', start, { once: true });
  }

  // Whether the presentation starts by itself; with a value: sets it
  static autoPresent(on) {
    try {
      if (on !== undefined) { if (on) localStorage.presentAuto = '1'; else localStorage.removeItem('presentAuto'); }
      return localStorage.presentAuto === '1';
    } catch { return false; }
  }

  // The AudioContext of the presentation: some browsers open it only in a click itself (below: every click, while the presentation starts by itself)
  static sound() {
    const audio = ChunomDetail.#sound ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume();
    return audio;
  }

  // 'qn', 'pa' or 'qatt', the reading chosen for the whole site; a presentation that is open follows a change of it
  presentScript() {
    if (!this.presentHooked && window.Readings) {
      this.presentHooked = true;
      document.addEventListener('readingschange', () => this.presentation?.player?.setScript(this.presentScript()));
    }
    return window.Readings?.shown()[0] || 'qn';
  }

  stopPresentation() {
    const { box, player } = this.presentation || {};
    this.presentation = null;
    player?.stop();
    box?.remove();
  }

  async copyText(text, target) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (err) {
      return console.error('Copy failed', err);
    }
    if (target?.classList.contains('glyph-box')) {
      target.classList.add('border-info');
      setTimeout(() => target.classList.remove('border-info'), 1000);
    }
    this.showToast(`Copied: ${text}`);
  }

  // The compound words of the IME dictionaries (ime.js, not those without a known source) that contain the character and are not entries
  // of the dictionary entries: the glyphs and the reading, a click opens their details; the first 24, the rest behind "Show all"
  // The variants of a character and similar characters (admins only for now): found from its IDS by js/variants.js. Sure ones are variants;
  // the likely and possible ones are "similar characters", the readings most alike first (the readings of the dictionary entries and the IME).
  /** The character in the scanned Nôm books: a few places (marked ones first, then one of each book in turn), a button shows all, by book; a click opens the page in the scan viewer (catalog/view.html). */
  static #scanWorks = null;
  async renderScans(box, mainNom, text) {
    const code = [...text].map(c => c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join('-');
    const get = path => fetch(CDN_SCANS + path).then(r => r.ok ? r.json() : null).catch(() => null);
    const d = await get(`chars/${code}.json`);
    if (!d || this.currentNom !== mainNom) return;
    const works = await (ChunomDetail.#scanWorks ??= get('works.json').then(w => w || (ChunomDetail.#scanWorks = null, {})));
    if (this.currentNom !== mainNom) return;
    const t = (en, vi) => window.Lang ? Lang.t(en, vi) : en, SIZE = 46, SHOWN = 8;   // SIZE: a cell of the sprite as shown (inside the border)
    const places = d.sheets.flatMap((sheet, s) => sheet.map(([work, page, at, sure, star], i) => ({ work, page, at, sure, star, i, sheet: s + 1, cols: Math.min(10, sheet.length) })));
    const name = key => { const w = works[key]; return w ? w.title + (w.year ? `, ${w.year}` : '') : key; };
    const link = ({ work, page, at }) => { const w = works[work]; return w && page ? `${SITE}chunom/catalog/view.html?work=${w.work}&item=${w.item}#p=${page}&at=${at.join(',')}` : null; };
    const item = p => el('a', {
      className: `s-item${p.sure ? '' : ' unsure'}${p.star ? ' star' : ''}`, href: link(p),
      title: `${name(p.work)}${p.sure ? '' : ` (${t('uncertain', 'chưa chắc')})`}`, 'aria-label': `${text}: ${name(p.work)}`,
      style: `background-image:url("${CDN_SCANS}chars/${code}-${p.sheet}.webp");background-size:${p.cols * SIZE}px auto;background-position:${-(p.i % 10) * SIZE}px ${-Math.floor(p.i / 10) * SIZE}px`,
    });
    const byWork = new Map(Object.keys(d.works).map(k => [k, places.filter(p => p.work === k)]));
    const few = places.filter(p => p.star).slice(0, SHOWN);
    for (const sure of [1, 0]) {   // one of each book in turn, the sure places first
      const rows = [...byWork.values()].map(x => x.filter(p => !p.star && p.sure === sure));
      for (let i = 0; few.length < SHOWN && rows.some(x => x[i]); i++) for (const x of rows) if (x[i] && few.length < SHOWN) few.push(x[i]);
    }
    const list = el('div', { className: 's-list' }, few.map(item));
    const more = places.length > few.length && el('button', { type: 'button', className: 'btn btn-link btn-sm p-0 align-self-start', 'aria-expanded': 'false' });
    let open = false;
    const draw = () => {
      if (!more) return;
      more.textContent = open ? t('Show fewer', 'Thu gọn') : `${t('Show all books', 'Xem tất cả sách')} (${byWork.size})`;
      more.setAttribute('aria-expanded', String(open));
      list.className = open ? 's-all d-flex flex-column gap-2' : 's-list';
      list.replaceChildren(...(open
        ? [...byWork].filter(([, x]) => x.length).map(([key, x]) => el('div', {},
          el('div', { className: 'small text-secondary' }, el('span', { lang: 'vi', textContent: name(key) }), ` · ${x.length < d.works[key] ? `${x.length} / ` : ''}${d.works[key]}`),
          el('div', { className: 's-list' }, x.map(item))))
        : few.map(item)));
    };
    if (more) more.addEventListener('click', () => { open = !open; draw(); });
    draw();
    box.hidden = false;
    box.replaceChildren(...[
      el('div', { className: 'small text-secondary', textContent: `${t('In old books', 'Trong sách cổ')} · ${d.n}` }), list, more,
      el('div', { className: 'small text-secondary fst-italic', textContent: t('Mostly recognised by machine, not checked', 'Phần lớn do máy nhận dạng, chưa kiểm tra') })].filter(Boolean));
  }

  async renderVariants(box, mainNom, readings) {
    const v = await ChunomDetail.loadVariants();
    if (!v || this.currentNom !== mainNom) return;
    const found = ChunomVariants.find(mainNom, v.classes, window.IdsResolve, v.attested);
    for (const c of v.forms.get(mainNom) || []) found.set(c, { grade: 'sure', why: '' });
    const readingsOf = c => {
      if (ChunomVariants.isIds(c)) return (v.texts[c]?.[1] || []).map(([r]) => r);   // a form of the texts: its readings there, the most frequent first
      const out = new Set(this.data.filter(r => r[1] === c).map(r => r[0].trim().toLowerCase()));
      for (const e of window.VietIme?.lookupGlyph?.(c) || []) if (e.glyph === c) out.add(e.reading.toLowerCase());
      return [...out].filter(Boolean);
    };
    const t = (en, vi) => window.Lang ? Lang.t(en, vi) : en;
    const items = [...found].map(([c, info]) => {
      // the reading shown: the one most like a reading of the character
      const rs = readingsOf(c).map(r => [r, ChunomVariants.readingScore(readings, [r])]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
      return { c, ...info, rs, score: ChunomVariants.readingScore(readings, rs) };
    });
    const sure = items.filter(x => x.grade === 'sure').sort((a, b) => b.score - a.score);
    const similar = items.filter(x => x.grade !== 'sure')
      .sort((a, b) => b.score - a.score || ChunomVariants.RANK[a.grade] - ChunomVariants.RANK[b.grade] || a.c.codePointAt(0) - b.c.codePointAt(0));
    const item = x => {
      if (ChunomVariants.isIds(x.c)) {   // a form without a code point (its style is on the element: lists show it before the popup and its styles exist): drawn from its IDS (js/ids-render.js), a link to its first place in the texts
        const [item, work, page, line] = v.texts[x.c]?.[2] || [];
        const href = !item ? null : item.startsWith('shelf-') ? `${SITE}chunom/shelf/?w=${item.slice(6)}#l${page}-${line}`
          : `${SITE}chunom/reader/?work=${encodeURIComponent(work)}&item=${encodeURIComponent(item)}#p=${page}`;
        const glyph = el('span', { className: 'v-ids', 'aria-hidden': 'true' });
        ChunomDetail.loadScript(new URL('ids-render.js', BASE).href, () => window.IdsRender)
          .then(() => IdsRender.draw(x.c)).then(r => { if (r?.svg) glyph.innerHTML = r.svg; else glyph.textContent = x.c; })
          .catch(() => { glyph.textContent = x.c; });
        return el('a', { className: 'v-item text-decoration-none', href, title: x.c }, glyph, el('span', { className: 'v-r', lang: 'vi', textContent: x.rs[0] || '—' }));
      }
      const glyph = this.nomChars(x.c, 28);
      ChunomDetail.hasGlyph(x.c).then(ok => {   // a character that the CJK font lacks: drawn from its IDS
        const ids = !ok && window.IdsResolve?.idsCached?.(x.c)?.[0];
        if (!ids) return;
        return ChunomDetail.loadScript(new URL('ids-render.js', BASE).href, () => window.IdsRender).then(() => IdsRender.draw(ids, { size: '100%', title: x.c }))
          .then(r => { if (r?.svg) glyph[0].replaceWith(el('span', { className: 'v-ids', 'aria-hidden': 'true', innerHTML: r.svg })); });
      }).catch(() => {});
      const button = el('button', { type: 'button', className: 'v-item', title: x.c },
        glyph,
        el('span', { className: 'v-r', lang: 'vi', textContent: x.rs[0] || '—' }));
      button.addEventListener('click', () => this.showDetails(null, x.c));
      return button;
    };
    const MAX = 12;
    const list = (title, vi, xs) => {
      if (!xs.length) return null;
      const box = el('div', { className: 'v-list' }, xs.slice(0, MAX).map(item));
      if (xs.length > MAX) {
        const more = el('button', { type: 'button', className: 'btn btn-link btn-sm p-0 v-more', textContent: `${t('All', 'Tất cả')} (${xs.length})` });
        more.addEventListener('click', () => box.replaceChildren(...xs.map(item)));
        box.append(more);
      }
      return el('div', {}, el('div', { className: 'small text-secondary mb-1' }, el('span', { 'data-vi': vi, textContent: title })), box);
    };
    const parts = [list('Variants', 'Biến thể', sure), list('Similar characters', 'Chữ tương tự', similar)].filter(Boolean);
    box.hidden = !parts.length;
    box.replaceChildren(...parts);
  }

  async renderCompounds(box, mainNom, listed) {
    const seen = new Set(listed), words = [];
    const meanings = await ChunomDetail.loadMeanings();
    if (this.currentNom !== mainNom) return;
    for (const r of window.VietIme?.lookupGlyph?.(mainNom) || []) {
      if (r.source === 'legacy' || [...r.glyph].length < 2 || seen.has(r.glyph)) continue;
      seen.add(r.glyph);
      words.push(r);
    }
    box.hidden = !words.length;
    if (!words.length) return box.replaceChildren();
    // the compounds with meanings (checked by AI) as rows, glyph, reading and the senses in the language of the page (else the other)
    const vi = (typeof Lang !== 'undefined' ? Lang.current : document.documentElement.lang) === 'vi';
    // the order (the owner, 2026-12-06): the entries of the dictionary entries above (by rank), then these by the alphabet
    const abc = new Intl.Collator('vi');
    const meant = words.filter(w => meanings[`${w.glyph}|${w.reading}`]).sort((a, b) => abc.compare(a.reading, b.reading) || abc.compare(a.glyph, b.glyph));
    const rest = words.filter(w => !meanings[`${w.glyph}|${w.reading}`]);
    // they go into the list of the entries of the dictionary entries, in the same look (after them: they have no rank)
    const item = w => {
      const senses = ChunomDetail.compoundBrief(meanings[`${w.glyph}|${w.reading}`], Infinity);
      const it = el('div', { className: 'list-group-item list-group-item-action py-3 px-0 cp-entry' },
        el('div', { className: 'd-flex align-items-center justify-content-between mb-1' },
          el('div', { className: 'd-flex align-items-center flex-wrap' }, this.entryNom(w.glyph, w.reading), this.reading(w.reading))),
        el('div', { className: 'd-flex justify-content-between align-items-center w-100' },
          el('div', { className: 'text-secondary small flex-grow-1', textContent: senses })));
      this.makeActivatable(it, () => this.showDetails(null, w.glyph, [w.reading, w.glyph, senses]));
      return it;
    };
    const parts = [];
    if (meant.length) {
      let group = box.parentElement?.querySelector(':scope > .list-group');
      if (!group) { group = el('div', { className: 'list-group list-group-flush border-top' }); box.before(group); }
      group.querySelectorAll('.cp-entry').forEach(e => e.remove());
      group.append(...meant.map(item));
    }
    box.hidden = !rest.length;
    if (!rest.length) return box.replaceChildren(...parts);
    words.splice(0, words.length, ...rest);
    const FIRST = 24;
    const chip = w => {
      const b = el('button', { type: 'button', className: 'cp', lang: 'vi' }, el('span', { className: 'n', textContent: w.glyph }), w.reading);
      b.addEventListener('click', () => this.showDetails(null, w.glyph, [w.reading, w.glyph, w.definition || '']));
      return b;
    };
    const list = el('div', { className: 'cp-list' }, ...words.slice(0, FIRST).map(chip));
    if (words.length > FIRST) {
      const more = el('button', { type: 'button', className: 'cp-more small' },
        el('span', { 'data-vi': 'Xem tất cả', textContent: 'Show all' }), ` (${words.length})`);
      more.addEventListener('click', () => { more.remove(); list.append(...words.slice(FIRST).map(chip)); });
      list.append(more);
    }
    box.replaceChildren(...parts, el('div', { className: 'small text-secondary mb-2' },
      meant.length ? el('span', { 'data-vi': 'Từ ghép khác', textContent: 'Other compound words' }) : el('span', { 'data-vi': 'Từ ghép', textContent: 'Compound words' }),
      ` (${words.length})`), list);
  }

  showDetails(clickedId, mainNom, row, wanted = null) {
    const form = ChunomDetail.form(mainNom);   // a form without a code point (by its sequence or its code): no Unicode, no strokes, no deck
    if (form) mainNom = form.ids;
    let related = this.data.filter(row => row[1] && row[1].includes(mainNom));
    // the row clicked in the search (also a hit of the IME, which is not in the csv): its reading is the main reading of the head
    if (row?.[0] && !related.includes(row)) related.unshift(row);
    const seenEntries = new Set();
    related = related.filter(r => {
      const key = `${r[0].trim().toLowerCase()}|${r[1].trim()}|${r[2].trim()}`;
      if (seenEntries.has(key)) return false;
      seenEntries.add(key);
      return true;
    });

    const sortedRelated = related.sort((a, b) => {
        const aIsExact = (a[1] === mainNom);
        const bIsExact = (b[1] === mainNom);
        if (aIsExact !== bIsExact) return aIsExact ? -1 : 1;
        const aIsCompound = a[0].trim().includes(' ');
        const bIsCompound = b[0].trim().includes(' ');
        if (aIsCompound !== bIsCompound) return aIsCompound ? 1 : -1;
        const aRank = parseInt(a[5]) || Infinity;
        const bRank = parseInt(b[5]) || Infinity;
        return aRank - bRank;
    });

    // Eigener Verlaufseintrag mit ?detail= (und der Hauptlesung, ?r=, renderHead), Wechsel innerhalb des offenen Popups ersetzt ihn
    if (!history.state || !history.state.modalOpen) history.pushState({ modalOpen: true }, "", location.href);

    if (mainNom !== this.currentNom) this.deckIds = new Set();
    this.stopPresentation();
    this.stopStrokes = null;
    this.currentNom = mainNom;
    this.closeDeckSheet();
    this.updateDeckUi();
    this.deckToggles?.forEach(t => t.classList.toggle('d-none', !!form));
    const mainEntry = sortedRelated.find(r => r[1] === mainNom && !r[0].trim().includes(' '));
    const codes = [...mainNom].map(c => c.codePointAt(0).toString(16).toUpperCase());
    // Bilder gibt es nur für Einzelzeichen; der Codepunkt kommt direkt vom Zeichen, nicht aus der CSV
    const hex = codes.length === 1 ? codes[0] : '';
    const strokes = mainEntry ? mainEntry[4] : (related.find(r => r[4])?.[4] || '');
    const rank = clickedId || (mainEntry ? mainEntry[5] : null);
    this.renderRelated(mainNom);
    // Ist der Nutzer schon angemeldet, zeigt das Herz gleich, ob das Zeichen in einem Deck liegt
    if (this.signedIn() && this.deckIdsNom !== mainNom) this.loadDeckIds();

    // The readings: one main reading in the head (the one clicked, else the first of the csv, else the first that Bonet or the IME has),
    // all others small in one line ("Other readings"); a click on one makes it the main reading. Bonet (read from the scan) comes before
    // the IME, readings of the IME without a known source (legacy) come last and muted.
    const norm = r => r.trim().normalize('NFC');
    const csvReadings = sortedRelated.filter(r => r[1] === mainNom).map(r => norm(r[0])).filter(Boolean);
    const readings = [];   // [{ reading, unsure }]
    // the same reading whatever letter the tone mark stands on (hoà, hòa)
    const same = r => { const d = r.toLowerCase().normalize('NFD'), tone = /[\u0300\u0301\u0303\u0309\u0323]/g; return d.replace(tone, '') + (d.match(tone) || []).join(''); };
    const addReading = (reading, unsure = false) => {
      reading = norm(reading || '');
      if (reading && !readings.some(r => same(r.reading) === same(reading))) readings.push({ reading, unsure });
    };
    // the main reading asked for (the row clicked, else ?r= of the link); it is taken as soon as one of the sources has it
    if (row?.[1] === mainNom) wanted = row[0];
    wanted = wanted && norm(wanted).toLowerCase();
    const pick = () => { const hit = wanted && readings.find(r => r.reading.toLowerCase() === wanted); if (hit) main = hit.reading; };
    if (row?.[1] === mainNom) addReading(row[0]);
    csvReadings.forEach(r => addReading(r));
    form?.readings.forEach(r => addReading(r));
    let main = readings[0]?.reading || '';
    const head = el('div', { className: 'd-flex flex-column w-100' });
    const meta = el('div', { className: 'd-flex flex-column gap-1 mt-3 small text-secondary' });
    const others = el('div', { className: 'other-readings small' });
    // the presentation: only a single character with a reading; the meaning (English, short) of the entry with the main reading, on the English page only
    const presented = () => {
      const vi = (typeof Lang !== 'undefined' ? Lang.current : document.documentElement.lang) === 'vi';
      const text = vi ? '' : (sortedRelated.find(r => r[1] === mainNom && same(norm(r[0])) === same(main) && (r[2] || '').trim())?.[2] || '').trim();
      // the first senses, as many as stay legible, without the brackets of a bound word
      const senses = text.replace(/^\[(.*)\]$/, '$1').split(/[;,]\s*/).filter(Boolean);
      let meaning = senses[0] || '';
      for (const sense of senses.slice(1)) { if (`${meaning}, ${sense}`.length > 20) break; meaning += `, ${sense}`; }
      return { reading: main, meaning };
    };
    const presentButton = hex && this.presentButton(mainNom, presented);
    let leftOpen = ChunomDetail.autoPresent();   // still to be started: as soon as the main reading is known
    const renderHead = (all = false) => {   // all: every source of readings has been asked
      pick();
      if (presentButton) presentButton.hidden = !main;
      if (presentButton && leftOpen && main && (all || !wanted || main.toLowerCase() === wanted)) { leftOpen = false; this.startLeftOpen(mainNom, presented, presentButton); }
      this.currentQn = main;
      if (this.currentNom === mainNom && history.state?.modalOpen) history.replaceState(history.state, '', this.urlFor(form?.code || mainNom, main));
      head.replaceChildren(main
        ? el('span', { className: 'fs-2 fw-bold lh-sm d-flex justify-content-between align-items-center' }, el('span', { lang: 'vi', textContent: main }),
          el('span', { className: 'd-flex align-items-center gap-2' }, form ? null : ChunomDetail.editLink(mainNom, main), ChunomDetail.speakButton(main)))
        : el('span', { className: 'fs-2 lh-sm text-secondary opacity-50', title: 'No reading known', 'data-vi-title': 'Chưa rõ cách đọc', textContent: '–' }));   // no reading (yet): a muted dash, also when none of the sources has one
      const qatt = main ? this.qattCodes(main) : [];
      const ipa = main && window.ChunomIpa ? ChunomIpa.fromQuocNgu(main) : {};
      meta.replaceChildren(...[
        qatt.length > 0 && el('div', {}, 'Quốc Âm Tân Tự: ', qatt),
        ipa.north && el('div', { className: 'd-flex align-items-baseline gap-2' }, 'IPA:', el('div', { className: 'ipa-box' },
          el('div', {}, `[ ${ipa.north} ] `, el('sup', { textContent: 'north' })), el('div', {}, `[ ${ipa.south} ] `, el('sup', { textContent: 'south' })))),
        el('div', {},
          form ? el('span', { className: 'clickable-meta border-bottom', title: window.Lang ? Lang.t('A code of this dictionary: the character is not in Unicode', 'Mã riêng của từ điển này: chữ chưa có trong Unicode') : '', 'data-copy': form.code, textContent: form.code })
            : el('span', { className: 'clickable-meta border-bottom', title: 'Click to copy hex code', 'data-copy': codes.join(' '), textContent: `Unicode: ${codes.map(c => `U+${c}`).join(' ')}` }),
          ' - ',
          el('span', { className: 'clickable-meta border-bottom font-serif', title: 'Click to copy', 'data-copy': mainNom, textContent: mainNom })),
        strokes && el('div', { textContent: `Strokes: ${strokes}` }),
        rank && el('div', {}, 'Rank: ', el('span', { className: 'badge badge-rank', textContent: `#${rank}` }))
      ].filter(Boolean));
      const rest = readings.filter(r => r.reading !== main);
      others.hidden = !rest.length;
      const unknown = window.Lang ? Lang.t('Source unknown', 'Không rõ nguồn') : 'Source unknown';
      others.replaceChildren(el('span', { className: 'text-secondary', 'data-vi': 'Âm đọc khác', textContent: 'Other readings' }), ': ',
        ...rest.flatMap((r, i) => {
          const button = el('button', { type: 'button', className: 'rd-other' + (r.unsure ? ' unsure' : ''), lang: 'vi', title: r.unsure ? unknown : '', textContent: r.reading });
          button.addEventListener('click', () => { main = r.reading; wanted = main.toLowerCase(); renderHead(); });
          return [i ? ', ' : '', button].filter(Boolean);
        }));
    };
    renderHead();

    // Großes Bild: Animation, dann zwei SVG-Varianten, sonst das Zeichen als Schrift
    const glyph = form ? this.formGlyph(form, 130, false) : this.image(
      hex ? ['animations/anim-' + hex + '.gif', 'glyph-composer/new/' + hex + '.svg', 'glyph-composer/svg/' + hex + '.svg'].map(path => `${SITE}chunom-assets/${path}`) : [],
      { style: 'height:150px;width:150px' },
      () => el('div', { className: 'text-center' },
        el('div', { className: 'display-1 font-serif text-nowrap', textContent: mainNom }),
        hex && el('div', { className: 'small text-secondary font-monospace', textContent: `U+${hex}` })),
      img => Object.assign(img.style, { visibility: 'hidden', marginTop: '-32px', height: '160px' }));
    glyph.addEventListener('load', () => { glyph.style.visibility = 'visible'; });
    const glyphBox = el('div', { className: 'd-flex align-items-center justify-content-center rounded border glyph-box px-2', title: 'Click to copy glyph', 'data-copy': mainNom }, glyph);

    if (hex) this.attachStrokeOrder(glyphBox, mainNom);   // only for a single character, not for a compound
    // The character in the scanned Bonet dictionary (1899): one glyph cut from the scan (the page image, scaled and moved in a small box; all places
    // show the same printed glyph), beside it the readings of its places, each once, a link to the first place with it; a click opens the page with
    // the glyph framed (#<page>@x0,y0,x1,y1). A glyph B of "A et B" has the frame of A: it is linked, but not cut from the scan.
    const bonetBox = el('div', { className: 'bonet-box', hidden: true });
    const scansBox = el('div', { className: 'scans-box d-flex flex-column gap-1', hidden: true });
    if (hex || form || /^[⿰-⿻]/.test(mainNom)) this.renderScans(scansBox, mainNom, form?.ids || mainNom);
    const variantsBox = el('div', { className: 'variants-box d-flex flex-column gap-2', hidden: true });
    // the pages of further dictionaries (DICTIONARIES): the name, below it every reading of the book as a link to its page (Nôm upright, purely Hán-Việt italic)
    const refsBox = el('div', { className: 'refs-box d-flex flex-column gap-1', hidden: true });
    if (hex) ChunomDetail.loadRefs().then(refs => {
      if (this.currentNom !== mainNom) return;
      const vi = (typeof Lang !== 'undefined' ? Lang.current : document.documentElement.lang) === 'vi';
      const lines = Object.entries(DICTIONARIES).flatMap(([key, { name, url }]) => {
        const places = refs[key]?.[mainNom];   // [[reading, page, 1 = Hán-Việt only], …] (a file of before: [page, …])
        if (!places) return [];
        const links = places.flatMap((place, i) => {
          const [reading, page, han] = Array.isArray(place) ? place : ['', place], where = `${vi ? 'tr.' : 'p.'} ${page}`;
          return [i ? ', ' : '', el('a', { className: `text-reset${han ? ' fst-italic' : ''}`, href: url(page), target: '_blank', rel: 'noopener', title: `${name}, ${where}`, textContent: reading || where })];
        });
        return el('div', {}, el('div', { className: 'small text-secondary', lang: 'vi', textContent: name }), el('div', { lang: 'vi' }, ...links.filter(Boolean)));
      });
      refsBox.hidden = !lines.length;
      refsBox.replaceChildren(...lines);
    });
    const bonet = hex ? ChunomDetail.loadBonet() : Promise.resolve({});
    bonet.then(({ index = {}, readings: bonetReadings = {}, et = {} }) => {
      if (this.currentNom !== mainNom) return;
      const places = index[mainNom] || [], each = bonetReadings[mainNom] || [], isEt = et[mainNom] || [];
      if (!places.length) return;
      const href = ([page, ...box]) => `${SITE}chunom/dict/bonet.html#${page}@${box.join(',')}`;
      const first = new Map();   // reading -> its first place
      places.forEach((place, i) => each[i] && (first.has(each[i]) || first.set(each[i], place)));
      const shown = places.find((p, i) => !isEt[i]);   // the glyph: its first own frame (none when it is only ever the B of "A et B")
      let cut = '';
      if (shown) {
        const [page, x0, y0, x1, y1] = shown;
        const SIZE = 56, MARGIN = 6;   // the box on the page, in pixels of the coordinates (BONET_WIDTH wide)
        const f = SIZE / Math.max(x1 - x0 + 2 * MARGIN, y1 - y0 + 2 * MARGIN);
        cut = el('a', { className: 'bonet-cut', href: href(shown), title: `Bonet 1899, page ${page}` },
          el('img', { src: `${SITE}chunom-dicts/bonet/${page + BONET_OFFSET}.webp`, alt: mainNom,   // not loading="lazy": the big image lies mostly outside its box, the browser takes it for hidden
            style: `width:${BONET_WIDTH * f}px;left:${-(x0 - MARGIN) * f}px;top:${-(y0 - MARGIN) * f}px` }));
      }
      bonetBox.hidden = false;
      bonetBox.replaceChildren(cut,
        el('div', {},
          el('div', { className: 'small text-secondary', textContent: 'Bonet 1899' }),
          el('div', { lang: 'vi' }, ...[...first].flatMap(([reading, place], i) => [i ? ', ' : '',
            el('a', { className: 'text-reset', href: href(place), title: `Bonet 1899, page ${place[0]}`, textContent: reading })]).filter(Boolean))));
      // order: clicked, csv, then Bonet, then the IME
      const before = readings.length;
      first.forEach((place, r) => addReading(r));
      if (readings.length > before) { if (!main) main = readings[0].reading; renderHead(); }
    });
    // the readings of the IME (all its dictionaries), once it is loaded completely: after Bonet, then those of the further dictionaries (DICTIONARIES),
    // those without a known source (legacy) last
    Promise.all([ChunomDetail.loadIme(), bonet, hex ? ChunomDetail.loadRefs() : {}]).then(([, , refs]) => {
      if (this.currentNom !== mainNom) return;
      const rows = (window.VietIme?.lookupGlyph?.(mainNom) || []).filter(entry => entry.glyph === mainNom);
      rows.filter(r => r.source !== 'legacy').forEach(r => addReading(r.reading));
      Object.keys(DICTIONARIES).forEach(key => (refs[key]?.[mainNom] || []).forEach(place => Array.isArray(place) && addReading(place[0])));
      rows.filter(r => r.source === 'legacy').forEach(r => addReading(r.reading, true));
      if (!main && readings.length) main = readings[0].reading;
      renderHead(true);
      this.renderCompounds(compounds, mainNom, new Set(entries.map(r => r[1])));
      if (hex && adminSession()) this.renderVariants(variantsBox, mainNom, readings.map(r => r.reading));
    });

    // the entries of the dictionary: compounds and the entries with a meaning (an entry with no meaning is only its reading, which is above)
    const entries = sortedRelated.filter(r => r[1] !== mainNom || (r[2] || '').trim());
    // the words of the IME dictionaries that contain the character and are not in the dictionary entries: readings only, no meaning (filled when the IME is loaded)
    const compounds = el('div', { className: 'compounds px-2 mt-3', hidden: true });
    this.modalBody.replaceChildren(
      el('div', { className: 'd-flex align-items-start gap-4 mb-3 p-2' },
        el('div', { className: 'd-flex flex-column align-items-center' },
          glyphBox,
          presentButton,
          this.relatedBox),
        el('div', { className: 'flex-grow-1' }, head, meta)),
      el('div', { className: 'px-2 mb-3 d-flex flex-column gap-3' }, others, bonetBox, scansBox, refsBox, variantsBox),
      !entries.length ? '' : el('div', { className: 'list-group list-group-flush border-top' }, entries.map(r => {
        const item = el('div', { className: `list-group-item ${r[1] !== mainNom ? 'list-group-item-action' : ''} py-3 px-0` },
          el('div', { className: 'd-flex align-items-center justify-content-between mb-1' },
            el('div', { className: 'd-flex align-items-center flex-wrap' },
              this.entryNom(r[1], r[0]),
              this.reading(r[0])),
            ChunomDetail.editLink(r[1], r[0].trim())),
          el('div', { className: 'd-flex justify-content-between align-items-center w-100' },
            el('div', { className: 'text-secondary small flex-grow-1', textContent: r[2] || 'No description' }),
            r[5] && el('span', { className: 'badge badge-rank ms-2', textContent: `#${r[5]}` })));
        // Zeilen anderer Einträge (Komposita) öffnen deren Details
        if (r[1] !== mainNom) this.makeActivatable(item, () => this.showDetails(r[5], r[1], r));
        return item;
      })),
      compounds);
    // Wechsel innerhalb des offenen Popups: nach oben und Fokus zurück ins Popup
    const modalEl = this.modalBody.closest('.modal');
    if (modalEl.classList.contains('show')) {
      modalEl.scrollTop = 0;
      modalEl.focus();
    }
    this.modal.show();
  }
}

document.addEventListener('click', () => { if (ChunomDetail.autoPresent()) ChunomDetail.sound(); }, true);
window.ChunomDetail = ChunomDetail;
})();
