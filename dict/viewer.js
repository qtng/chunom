/*
	Viewer for scanned dictionaries: page images, headword search, contents, zoom.

	new DictionaryViewer(config, element)   config: see dictionaries.js
	URL hash = displayed page, e.g. #123 or #-3 (same as the old chunom.org pages), optionally with the box of a glyph: #123@x0,y0,x1,y1
	?q=<headword> (without a page in the hash): opens the page of that word, as the search does
	config.glyphs (Bonet): the characters found on the pages (data/bonet-chars.json.sealed, their readings data/bonet-readings.json.sealed, the readings
	that the IME does not have data/bonet-new.json.sealed: sealed files, read with js/sealed.js of qatt.org): every character is framed lightly on the scan (a click opens the detail popup of
	js/detail.js), the strip above the page lists them (instead of the headword range "Index: a → b"), and the search takes a character too
*/

import { COLLATORS } from './collate.js';
import { DICTIONARIES } from './dictionaries.js';

const SEALED = (() => { try { return Sealed.claim(); } catch { return null; } })();   // the reader of the sealed data files (js/sealed.js of qatt.org, loaded by navigation.js)
const ZOOMS = [1, 1.5, 2, 3, 4]; // steps of the zoom buttons
const ZOOM_MAX = 4;
const ZOOM_SNAP = 1.08; // a pinch that ends below this zoom returns to 1
const ZOOM_MS = 180; // animated zoom (buttons, double tap, snapping back)
const SEARCH_DELAY = 350;
// Browser (pinch) zoom above this factor: a drag pans the zoomed page instead of turning it
const PINCH_LIMIT = 1.15;
const EDGE_PX = 2; // tolerance for "the zoomed image touches the left / right edge"
const SWIPE_COMMIT = 80; // px a swipe must travel to turn the page
const SWIPE_DAMPING = 0.6; // the page follows the finger at this fraction
const SWIPE_MAX_TILT = 10; // degrees, reached once the finger has travelled the full page width
// How a page turn looks: the old page slides out and fades (out*), the new one slides in and fades in (in*).
// Travel is a fraction of the page width (capped at maxPx), tilt is in degrees.
const TURN_SWIPE = { outTravel: 0.6, outTilt: SWIPE_MAX_TILT, outMs: 260, inTravel: 0.35, inTilt: SWIPE_MAX_TILT / 2, inMs: 280 };
const TURN_FLIP = { outTravel: 0.12, outTilt: 0, outMs: 140, inTravel: 0.12, inTilt: 0, inMs: 200, maxPx: 70 }; // buttons, arrow keys
const WIDE = '(min-width: 1200px)'; // sidebar instead of tabs; keep in sync with dict.css
const isHan = ch => /[\p{Script=Han}\u{F0000}-\u{FFFFD}]/u.test(ch);
const t = (en, vi) => window.Lang ? Lang.t(en, vi) : en;
// the owner of the site (app_metadata.is_owner in the Supabase session of this browser, as navigation.js reads is_admin); only shows a link, the page behind it checks again
const isOwner = () => { try { return (JSON.parse(localStorage.getItem('sb-kfgqhhmdzboszpwsqkxt-auth-token')) || {}).user?.app_metadata?.is_owner === true; } catch { return false; } };

const store = {
	get(key) { try { return localStorage.getItem(`dict:${key}`); } catch { return null; } },
	set(key, value) { try { localStorage.setItem(`dict:${key}`, value); } catch { /* storage unavailable */ } }
};

// aria* props become aria-* attributes (property reflection is missing in older browsers)
function el(tag, props = {}, ...children) {
	const node = document.createElement(tag);
	for (const [key, value] of Object.entries(props)) {
		if (/^aria[A-Z]/.test(key)) node.setAttribute(key.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`), value);
		else node[key] = value;
	}
	node.append(...children);
	return node;
}

export class DictionaryViewer {
	constructor(config, root) {
		this.config = config;
		this.root = root;
		this.min = 1 - config.offset;
		this.max = config.lastImage - config.offset;
		this.page = null;
		this.zoom = Number(store.get('zoom')) || 1;
		this.night = store.get('night') == '1';
		this.words = [];
		this.keys = [];
		this.zoomFrame = 0;
		this.zoomTarget = 1; // where a running zoom animation is heading, so quick clicks add up
		this.loadToken = 0;
		this.enter = null; // the page turn the next loaded image has to slide in for ({ dir, ...style })
		this.turning = false; // a page turn is animating
		this.turnTarget = null; // page the turn is heading to while the old page is still sliding out
		this.pivot = { x: 0, y: 0 }; // where the finger holds the page (relative to the image); it tilts around this point
		this.searchTimer = null;
		this.query = this.hashPage() == null ? new URLSearchParams(location.search).get('q')?.trim() : null; // ?q=<headword>: open the page of a word (overview of the dictionaries), not when the address names a page
		this.mark = this.hashMark(); // the glyph to highlight ({ page, box }), from a link of the detail popup
		this.markScroll = true; // scroll the mark into view once, when its page is shown
		this.glyphs = null; // config.glyphs: { index: char -> places, byPage: page -> [{ ch, box, readings, read, isNew }] }
		this.found = null; // a character searched for: { ch, places, i }

		this.build();
		this.setZoom(this.zoom);
		this.setNight(this.night);
		this.setTelex(store.get('telex') != '0');
		this.bind();
		if (this.config.glyphs) this.loadGlyphs();
		this.loadIndex();
		this.showTab('pages');
		this.go(this.startPage(), 'replace');
		window.addEventListener('load', () => this.attachIme());
		if (window.VietIme) this.attachIme();
	}

	// ---------- UI ----------

	build() {
		const { config: c, root } = this;
		const ui = this.ui = {};

		// the header of the pages of qatt.org (.hero): the overview (dict/index.html) and the dictionaries as buttons (the open one red), title and subtitle
		const all = el('span', { textContent: 'All' });
		all.dataset.vi = 'Tất cả';
		const switcher = el('ul', { className: 'list-unstyled d-flex flex-wrap justify-content-center gap-2 mb-3 dict-switch' },
			el('li', {}, el('a', { className: 'btn btn-sm btn-pill btn-quiet', href: './', title: 'All dictionaries' }, el('i', { className: 'bi bi-grid me-1' }), all)),
			...Object.values(DICTIONARIES).filter(d => !d.hidden).map(d => el('li', {},
				el('a', { className: `btn btn-sm btn-pill ${d.id == c.id ? 'btn-cinnabar' : 'btn-quiet'}`, href: `${d.id}.html`, ...(d.id == c.id ? { ariaCurrent: 'page' } : {}), textContent: d.short }))));

		const header = el('header', { className: 'hero pt-3 pt-md-4 pb-3' }, el('div', { className: 'container text-center' }, switcher,
			el('h1', { className: 'mb-1', lang: c.titleLang || c.lang, textContent: c.title }),
			el('p', { className: 'lead mx-auto mb-0' },
				el('span', { lang: c.lang, textContent: c.subtitle }),
				c.note ? el('span', { lang: c.noteLang || c.lang, textContent: ` · ${c.note}` }) : '')));

		ui.search = el('input', {
			type: 'search', className: 'form-control', placeholder: 'Search', autocomplete: 'off', enterKeyHint: 'search',
			ariaLabel: 'Search headword', disabled: true
		});
		ui.telex = el('button', { type: 'button', className: 'btn btn-quiet dict-telex', title: 'Type Vietnamese with Telex (aa → â, ow → ơ, s → sắc)' },
			ui.telexIcon = el('i', { className: 'bi me-1' }), 'Telex');
		ui.searchForm = el('form', { className: 'input-group dict-search', role: 'search' }, ui.search, ui.telex,
			el('button', { type: 'submit', className: 'btn btn-cinnabar', ariaLabel: 'Go to headword' }, el('i', { className: 'bi bi-search' })));

		ui.prev = el('button', { type: 'button', className: 'btn btn-quiet', title: 'Previous page (←)', ariaLabel: 'Previous page' }, el('i', { className: 'bi bi-chevron-left' }));
		ui.next = el('button', { type: 'button', className: 'btn btn-quiet', title: 'Next page (→)', ariaLabel: 'Next page' }, el('i', { className: 'bi bi-chevron-right' }));
		ui.number = el('input', { type: 'text', inputMode: 'numeric', pattern: '-?[0-9]*', className: 'form-control text-center', size: 5, ariaLabel: 'Page number', autocomplete: 'off' });
		ui.pager = el('form', { className: 'input-group dict-pager' }, ui.prev, ui.number, ui.next);

		ui.zoomOut = el('button', { type: 'button', className: 'btn btn-quiet', title: 'Zoom out (−)', ariaLabel: 'Zoom out' }, el('i', { className: 'bi bi-zoom-out' }));
		ui.zoomIn = el('button', { type: 'button', className: 'btn btn-quiet', title: 'Zoom in (+)', ariaLabel: 'Zoom in' }, el('i', { className: 'bi bi-zoom-in' }));
		ui.zoomLabel = el('span', { className: 'btn btn-quiet disabled dict-zoom-label' });
		ui.night = el('button', { type: 'button', className: 'btn btn-quiet', title: 'Invert page colours (N)', ariaLabel: 'Invert page colours' }, el('i', { className: 'bi bi-moon-stars' }));
		ui.tools = el('div', { className: 'btn-group dict-tools' }, ui.zoomOut, ui.zoomLabel, ui.zoomIn, ui.night);
		// the owner (app_metadata.is_owner in the session of this browser): a link to the marking page of the admin area, on the page shown
		if (c.glyphs && isOwner()) {
			ui.markLink = el('a', { className: 'btn btn-quiet', title: 'Mark characters on this page (admin)', ariaLabel: 'Mark characters on this page (admin)' }, el('i', { className: 'bi bi-bounding-box-circles' }));
			ui.tools.append(ui.markLink);
		}
		if (c.glyphs) {
			ui.search.placeholder = 'Search a word or 字';
			ui.search.dataset.viPlaceholder = 'Tìm từ hoặc 字';
		}

		// the characters of the page as text (config.glyphs): a click frames one on the scan; in the toolbar, so it stays in view
		ui.onPage = el('div', { className: 'dict-onpage', hidden: true });
		const toolbar = el('div', { className: 'dict-toolbar' },
			el('div', { className: 'd-flex flex-wrap gap-2 align-items-center py-2' }, ui.searchForm, ui.pager, ui.tools), ui.onPage);

		ui.hint = el('div', { className: 'dict-hint text-secondary small', role: 'status', ariaLive: 'polite' });
		// a character searched for: where it is (1 of 3) and arrows to its other places
		ui.found = el('div', { className: 'dict-found small', hidden: true },
			ui.foundText = el('span'),
			ui.foundPrev = el('button', { type: 'button', className: 'btn btn-sm btn-quiet btn-pill', ariaLabel: 'Previous place' }, el('i', { className: 'bi bi-chevron-left' })),
			ui.foundNext = el('button', { type: 'button', className: 'btn btn-sm btn-quiet btn-pill', ariaLabel: 'Next place' }, el('i', { className: 'bi bi-chevron-right' })));

		ui.img = el('img', { className: 'dict-image', alt: '', draggable: false });
		ui.spinner = el('div', { className: 'dict-spinner spinner-border text-secondary', role: 'status' }, el('span', { className: 'visually-hidden', textContent: 'Loading…' }));
		ui.error = el('div', { className: 'dict-error alert alert-danger', hidden: true },
			el('div', { textContent: 'The page image could not be loaded.' }),
			ui.retry = el('button', { type: 'button', className: 'btn btn-sm btn-outline-danger mt-2', textContent: 'Try again' }));
		ui.mark = el('div', { className: 'dict-mark', hidden: true, ariaHidden: 'true' }); // the frame around a glyph (#page@x0,y0,x1,y1)
		ui.spots = el('div', { className: 'dict-spots' }); // the characters found on the page (config.glyphs)
		ui.sheet = el('div', { className: 'dict-sheet' }, ui.img, ui.spots, ui.mark); // the page at its zoomed width; the mark and the spots are placed in % of it
		ui.stage = el('div', { className: 'dict-stage' }, ui.sheet); // scrolls sideways when zoomed
		if (c.stageColor) ui.stage.style.setProperty('--dict-stage-bg', c.stageColor); // a little darker than this dictionary's paper
		ui.frame = el('div', { className: 'dict-frame' }, ui.stage, ui.spinner, ui.error); // does not scroll: the overlays stay centred on the visible part
		ui.stageBottom = el('div', { className: 'dict-pager-bottom d-flex justify-content-between my-3' },
			ui.prev2 = el('button', { type: 'button', className: 'btn btn-quiet btn-pill' }, el('i', { className: 'bi bi-chevron-left' }), ' Previous'),
			ui.next2 = el('button', { type: 'button', className: 'btn btn-quiet btn-pill' }, 'Next ', el('i', { className: 'bi bi-chevron-right' })));

		const tab = (name, icon, label) => {
			const button = el('button', { type: 'button', className: 'nav-link', role: 'tab', id: `dict-tab-${name}`, ariaControls: `dict-pane-${name}` },
				el('i', { className: `bi ${icon} me-1` }), label);
			button.dataset.tab = name;
			return el('li', { className: 'nav-item', role: 'presentation' }, button);
		};
		ui.tabs = el('ul', { className: 'nav nav-tabs dict-tabs', role: 'tablist' },
			tab('pages', 'bi-book', 'Pages'), tab('contents', 'bi-list-ul', 'Contents'));

		ui.panePages = el('div', { className: 'dict-pane', id: 'dict-pane-pages', role: 'tabpanel', ariaLabelledby: 'dict-tab-pages' },
			toolbar, ui.hint, ui.found, ui.frame, ui.stageBottom);
		ui.paneContents = el('div', { className: 'dict-pane', id: 'dict-pane-contents', role: 'tabpanel', ariaLabelledby: 'dict-tab-contents' },
			this.buildContents());

		// Wide screens show the contents as a sidebar next to the pages (see dict.css), narrow ones use the tabs
		// Edge hints while swiping: arrow plus the page the swipe leads to
		const swipeHint = (side, icon) => {
			const label = el('span', { className: 'dict-swipe-label' });
			const hint = el('div', { className: `dict-swipe dict-swipe-${side}`, ariaHidden: 'true' }, el('i', { className: `bi ${icon}` }), label);
			hint.label = label;
			return hint;
		};
		ui.hintPrev = swipeHint('prev', 'bi-chevron-left');
		ui.hintNext = swipeHint('next', 'bi-chevron-right');

		root.replaceChildren(header, el('div', { className: 'dict-wrap pt-3' }, ui.tabs,
			el('div', { className: 'dict-layout' }, ui.paneContents, ui.panePages)), ui.hintPrev, ui.hintNext);
	}

	buildContents() {
		const { config: c } = this;
		const ui = this.ui;
		ui.tocLinks = c.toc.map(([page, label, note, lang]) => {
			const a = el('a', { className: 'list-group-item list-group-item-action d-flex justify-content-between align-items-start gap-3', href: `#${page}` },
				el('span', {}, el('span', { lang: lang || c.lang, textContent: label }), note ? el('small', { className: 'text-secondary d-block', textContent: note }) : ''),
				el('span', { className: 'badge text-bg-secondary rounded-pill', textContent: `p. ${page}` }));
			a.dataset.page = page;
			return a;
		});
		const legend = el('dl', { className: 'row small mb-0' },
			...c.legend.flatMap(([symbol, text]) => [el('dt', { className: 'col-3 font-monospace', textContent: symbol }), el('dd', { className: 'col-9', textContent: text })]));
		const side = el('div', { className: 'col-md-5' },
			el('h2', { className: 'h6 text-uppercase text-secondary', textContent: 'Legend' }), legend);
		if (c.source) side.append(el('p', { className: 'small text-secondary mt-4 mb-0' }, 'Source: ', el('a', { href: c.source[1], textContent: c.source[0], target: '_blank', rel: 'noopener' })));
		return el('div', { className: 'row g-4 dict-contents' },
			el('div', { className: 'col-md-7' },
				el('h2', { className: 'h6 text-uppercase text-secondary', textContent: 'Contents' }),
				el('div', { className: 'list-group' }, ...ui.tocLinks)),
			side);
	}

	// ---------- Events ----------

	bind() {
		const ui = this.ui;
		ui.prev.onclick = ui.prev2.onclick = () => this.flip(-1);
		ui.next.onclick = ui.next2.onclick = () => this.flip(1);
		ui.retry.onclick = () => this.loadImage();
		ui.zoomIn.onclick = () => this.setZoom(ZOOMS.find(z => z > this.zoomTarget + 0.01) ?? ZOOM_MAX, { animate: true });
		ui.zoomOut.onclick = () => this.setZoom([...ZOOMS].reverse().find(z => z < this.zoomTarget - 0.01) ?? 1, { animate: true });
		ui.night.onclick = () => this.setNight(!this.night);
		ui.foundPrev.onclick = () => this.showFound(-1);
		ui.foundNext.onclick = () => this.showFound(1);
		ui.spots.addEventListener('click', e => {
			const spot = e.target.closest('.dict-spot');
			if (!spot) return;
			const g = this.glyphs.byPage.get(this.page)[spot.dataset.i];
			this.select(g, false);
			window.ChunomDetail?.open(g.ch);
		});
		ui.onPage.addEventListener('click', e => {
			const chip = e.target.closest('[data-i]');
			if (chip) this.select(this.glyphs.byPage.get(this.page)[chip.dataset.i], true);
		});
		ui.img.ondblclick = e => this.setZoom(this.zoom > 1.01 ? 1 : 2, { x: e.clientX, y: e.clientY, animate: true }); // zooms around the tapped point

		ui.pager.onsubmit = e => {
			e.preventDefault();
			const n = parseInt(ui.number.value, 10);
			if (Number.isNaN(n)) ui.number.value = this.page;
			else this.go(n, 'push');
			ui.number.blur();
		};
		ui.number.onfocus = () => ui.number.select();

		ui.searchForm.onsubmit = e => {
			e.preventDefault();
			clearTimeout(this.searchTimer);
			this.search(ui.search.value, 'push');
			if (matchMedia('(pointer: coarse)').matches) ui.search.blur(); // hide the on-screen keyboard
		};
		ui.search.oninput = () => {
			clearTimeout(this.searchTimer);
			if (ui.search.value.trim()) this.searchTimer = setTimeout(() => this.search(ui.search.value, 'replace'), SEARCH_DELAY);
		};
		ui.telex.onclick = () => this.setTelex(store.get('telex') == '0');

		ui.tabs.addEventListener('click', e => {
			const tab = e.target.closest('[data-tab]');
			if (tab) this.showTab(tab.dataset.tab);
		});
		ui.paneContents.addEventListener('click', e => {
			const link = e.target.closest('a[data-page]');
			if (!link) return;
			e.preventDefault();
			this.go(Number(link.dataset.page), 'push');
			this.showTab('pages');
		});

		addEventListener('hashchange', () => {
			const n = this.hashPage();
			const mark = this.hashMark();
			if (mark) { this.mark = mark; this.markScroll = true; }
			if (n != null && n != this.page) this.go(n, 'none');
			else if (mark) this.placeMark();
			if (n != null) this.showTab('pages');
		});
		addEventListener('keydown', e => this.onKey(e));
		matchMedia(WIDE).addEventListener('change', () => this.applyTabs());
		this.bindSwipe();
		this.bindPinch();
		this.bindMouseDrag();
		// touch-action is read when a finger lands, so keep the class current as soon as the zoom changes
		const syncPinch = () => this.ui.stage.classList.toggle('is-pinched', this.isPinched());
		window.visualViewport?.addEventListener('resize', syncPinch);
		syncPinch();
	}

	onKey(e) {
		if ((!matchMedia(WIDE).matches && this.tab != 'pages') || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select, [contenteditable]')) return;
		if (e.key == 'ArrowLeft') this.flip(-1);
		else if (e.key == 'ArrowRight') this.flip(1);
		else if (e.key == '/') { e.preventDefault(); this.ui.search.focus(); }
		else if (e.key == '+' || e.key == '=') this.ui.zoomIn.click();
		else if (e.key == '-') this.ui.zoomOut.click();
		else if (e.key == 'n' || e.key == 'N') this.ui.night.click();
	}

	/*
		Two fingers zoom the image, not the page: the browser's own pinch zoom is switched off on the viewer
		(touch-action in dict.css) and handled here. The image point under the fingers stays under them.
	*/
	bindPinch() {
		const { stage, img } = this.ui;
		let pinch = null;
		const distance = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
		const middle = t => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });

		const move = e => {
			if (!pinch || e.touches.length != 2) return;
			e.preventDefault();
			const m = middle(e.touches);
			this.applyZoom(pinch.z0 * distance(e.touches) / pinch.d0, m.x, m.y, pinch.anchor);
			this.zoomTarget = this.zoom;
		};
		const stop = () => {
			if (!pinch) return;
			pinch = null;
			document.removeEventListener('touchmove', move);
			if (this.zoom < ZOOM_SNAP) this.setZoom(1, { animate: true });
		};

		// On the document, not the image: the second finger may land outside the image and the gesture still
		// zooms the image. It counts as an image pinch as soon as one of the two fingers started on the image.
		document.addEventListener('touchstart', e => {
			if (e.touches.length != 2 || ![...e.touches].some(t => stage.contains(t.target))) return stop();
			cancelAnimationFrame(this.zoomFrame);
			const m = middle(e.touches), r = img.getBoundingClientRect();
			pinch = { d0: distance(e.touches), z0: this.zoom, anchor: { x: (m.x - r.left) / r.width, y: (m.y - r.top) / r.height } };
			document.addEventListener('touchmove', move, { passive: false }); // only while pinching: plain scrolling stays unblocked
		}, { passive: true });
		document.addEventListener('touchend', e => { if (e.touches.length < 2) stop(); }, { passive: true });
		document.addEventListener('touchcancel', stop, { passive: true });
	}

	// With the mouse the zoomed page is dragged like with a finger: sideways in the stage, vertically with the page.
	bindMouseDrag() {
		const { stage } = this.ui;
		let drag = null;
		stage.addEventListener('pointerdown', e => {
			if (e.pointerType != 'mouse' || e.button != 0 || this.zoom <= 1.01) return;
			drag = { x: e.clientX, y: e.clientY, left: stage.scrollLeft };
			stage.setPointerCapture(e.pointerId);
			stage.classList.add('is-dragging');
			e.preventDefault(); // no text or image selection while dragging
		});
		stage.addEventListener('pointermove', e => {
			if (!drag) return;
			stage.scrollLeft = drag.left - (e.clientX - drag.x);
			scrollBy(0, drag.y - e.clientY);
			drag.y = e.clientY;
		});
		const end = () => { drag = null; stage.classList.remove('is-dragging'); };
		stage.addEventListener('pointerup', end);
		stage.addEventListener('pointercancel', end);
	}

	/** Browser zoom (pinch): visualViewport.scale is 1 unzoomed, 1.15 at 15 % */
	isPinched() {
		return (window.visualViewport?.scale || 1) > PINCH_LIMIT;
	}

	// A horizontal swipe turns the page: the page follows the finger and an edge hint shows the target page.
	// Only while the page is not zoomed or pinched, so panning and pinch-zoom keep working.
	bindSwipe() {
		const { stage } = this.ui;
		let drag = null;
		const usable = () => !this.turning && !this.isPinched();

		stage.addEventListener('touchstart', e => {
			drag = null;
			if (e.touches.length != 1 || !usable()) return;
			// Decided when the finger lands: a zoomed image that already touches an edge may turn the page by a drag
			// outwards; otherwise the drag only moves the image (native scrolling). Unzoomed, both edges are "touched".
			const t = e.touches[0], r = this.ui.img.getBoundingClientRect(), max = stage.scrollWidth - stage.clientWidth;
			drag = { x: t.clientX, y: t.clientY, dx: 0, horizontal: null, atLeft: stage.scrollLeft <= EDGE_PX, atRight: stage.scrollLeft >= max - EDGE_PX };
			this.pivot = { x: t.clientX - r.left, y: t.clientY - r.top };
		}, { passive: true });
		stage.addEventListener('touchmove', e => {
			if (!drag) return;
			if (e.touches.length != 1 || !usable()) { this.swipeEnd(drag.dx, false); drag = null; return; }
			const dx = e.touches[0].clientX - drag.x, dy = e.touches[0].clientY - drag.y;
			if (drag.horizontal == null && Math.hypot(dx, dy) > 10) {
				drag.horizontal = Math.abs(dx) > Math.abs(dy) * 1.5 // else it is a scroll
					&& ((dx > 0 && drag.atLeft) || (dx < 0 && drag.atRight)); // else it only moves the zoomed image
			}
			if (!drag.horizontal) return;
			drag.dx = dx;
			this.swipeMove(dx);
		}, { passive: true });
		const finish = cancelled => {
			if (!drag) return;
			const { dx, horizontal } = drag;
			drag = null;
			if (!horizontal) return;
			const target = this.page + (dx < 0 ? 1 : -1);
			this.swipeEnd(dx, !cancelled && Math.abs(dx) >= SWIPE_COMMIT && target >= this.min && target <= this.max);
		};
		stage.addEventListener('touchend', () => finish(false), { passive: true });
		stage.addEventListener('touchcancel', () => finish(true), { passive: true });
	}

	swipeMove(dx) {
		const { ui } = this;
		const target = this.page + (dx < 0 ? 1 : -1);
		const valid = target >= this.min && target <= this.max;
		const damping = valid ? SWIPE_DAMPING : 0.2; // resists at the first and last page
		const tilt = this.reducedMotion() ? 0 : Math.max(-SWIPE_MAX_TILT, Math.min(SWIPE_MAX_TILT, dx / ui.stage.clientWidth * SWIPE_MAX_TILT * (valid ? 1 : 0.3)));
		ui.img.style.transition = 'none';
		ui.img.style.transformOrigin = `${this.pivot.x}px ${this.pivot.y}px`;
		ui.img.style.transform = `translateX(${dx * damping}px) rotate(${tilt}deg)`;
		for (const [hint, side] of [[ui.hintPrev, 1], [ui.hintNext, -1]]) {
			const active = valid && dx * side > 0;
			hint.style.opacity = active ? Math.min(1, Math.abs(dx) / SWIPE_COMMIT) : 0;
			hint.classList.toggle('is-ready', active && Math.abs(dx) >= SWIPE_COMMIT); // release now to turn
			if (active) hint.label.textContent = `p. ${target}`;
		}
	}

	reducedMotion() {
		return matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	/*
		Releasing a swipe: either spring back, or turn the page. Turning: the old page keeps moving in the
		swipe direction and fades out, stays invisible while the next image loads, and the new page then
		slides in from the opposite side. It never jumps back to the middle in between.
	*/
	swipeEnd(dx, commit) {
		const { ui } = this;
		for (const hint of [ui.hintPrev, ui.hintNext]) {
			hint.style.opacity = 0;
			hint.classList.remove('is-ready');
		}
		ui.img.style.transition = ''; // back to the stylesheet transition
		if (!commit) { ui.img.style.transform = ''; return; } // spring back
		const dir = dx < 0 ? 1 : -1;
		if (this.reducedMotion()) {
			ui.img.style.transform = '';
			this.go(this.page + dir, 'replace', { keepScroll: true });
			return;
		}
		this.slideOut(dir, TURN_SWIPE);
	}

	/** Prev / next buttons and arrow keys: the same page turn as a swipe, only shorter and without tilt */
	flip(dir) {
		if (this.turnTarget != null) { // the old page is still sliding out: queue one more page
			this.turnTarget = Math.max(this.min, Math.min(this.max, this.turnTarget + dir));
			return;
		}
		const target = this.page + dir;
		if (target < this.min || target > this.max) return;
		if (this.reducedMotion() || this.turning) this.go(target, 'replace', { keepScroll: true }); // no animation; a running one just continues with the new image
		else this.slideOut(dir, TURN_FLIP);
	}

	/**
		The old page keeps moving in the turn direction and fades out. It stays invisible while the next image
		loads (see loadImage), then the new page slides in from the opposite side. Nothing jumps back in between.
	*/
	slideOut(dir, turn) {
		const { ui } = this;
		const distance = Math.min(ui.stage.clientWidth * turn.outTravel, turn.maxPx ?? Infinity);
		this.turning = true;
		this.turnTarget = this.page + dir;
		ui.img.style.transition = `transform ${turn.outMs}ms ease-in, opacity ${turn.outMs}ms ease-in`;
		ui.img.style.transform = `translateX(${-dir * distance}px) rotate(${-dir * turn.outTilt}deg)`;
		ui.img.style.opacity = '0';
		setTimeout(() => {
			const target = this.turnTarget;
			this.turnTarget = null;
			if (target == this.page) { // queued flips cancelled each other out: bring the page back
				ui.img.style.transition = ui.img.style.transform = ui.img.style.opacity = '';
				this.turning = false;
				return;
			}
			this.enter = { dir, ...turn };
			this.go(target, 'replace', { keepScroll: true });
		}, turn.outMs);
	}

	/** Called when the next image is ready after a page turn: place it on the far side, then glide to the middle */
	slideIn({ dir, inTravel, inTilt, inMs, maxPx }) {
		const { ui } = this;
		const distance = Math.min(ui.stage.clientWidth * inTravel, maxPx ?? Infinity);
		ui.img.style.transition = 'none';
		ui.img.style.transform = `translateX(${dir * distance}px) rotate(${dir * inTilt}deg)`;
		ui.img.style.opacity = '0';
		return () => { // call after the new src is set
			ui.img.offsetWidth; // commit the start position
			ui.img.style.transition = `transform ${inMs}ms ease-out, opacity ${inMs}ms ease-out`;
			ui.img.style.transform = '';
			ui.img.style.opacity = '';
			setTimeout(() => { ui.img.style.transition = ''; this.turning = false; }, inMs);
		};
	}

	showTab(name) {
		const { ui } = this;
		this.tab = name;
		this.applyTabs();
		for (const button of ui.tabs.querySelectorAll('[data-tab]')) {
			const on = button.dataset.tab == name;
			button.classList.toggle('active', on);
			button.setAttribute('aria-selected', String(on));
		}
		scrollTo(0, 0);
	}

	// Panes are hidden with the hidden attribute from here, not with CSS classes: a stylesheet that is
	// cached from an older deployment (GitHub Pages caches for hours) must not leave both panes visible.
	applyTabs() {
		const { ui } = this;
		const wide = matchMedia(WIDE).matches;
		ui.tabs.hidden = wide;
		ui.panePages.hidden = !wide && this.tab != 'pages';
		ui.paneContents.hidden = !wide && this.tab != 'contents';
	}

	// ---------- Navigation ----------

	hashPage() {
		const m = location.hash.match(/^#(-?\d+)(?:@\d+,\d+,\d+,\d+)?$/); // @x0,y0,x1,y1: the box of a glyph, see hashMark
		return m ? Number(m[1]) : null;
	}

	/** #page@x0,y0,x1,y1 (a link of the detail popup): the box of a glyph in pixels of the page image, to be highlighted */
	hashMark() {
		const m = location.hash.match(/^#(-?\d+)@(\d+),(\d+),(\d+),(\d+)$/);
		return m ? { page: Number(m[1]), box: m.slice(2).map(Number) } : null;
	}

	/** Shows the mark when its page is shown (size of the page image from loadImage); the first time it is scrolled into the middle of the screen. */
	placeMark() {
		const { ui, mark, imageSize: size } = this;
		if (!mark || mark.page != this.page || !size) { ui.mark.hidden = true; return; }
		const [x0, y0, x1, y1] = mark.box, pad = (x1 - x0) * 0.3;
		Object.assign(ui.mark.style, {
			left: `${(x0 - pad) / size.w * 100}%`, top: `${(y0 - pad) / size.h * 100}%`,
			width: `${(x1 - x0 + 2 * pad) / size.w * 100}%`, height: `${(y1 - y0 + 2 * pad) / size.h * 100}%`
		});
		ui.mark.hidden = false;
		ui.mark.classList.remove('is-new');
		if (!this.markScroll) return;
		this.markScroll = false;
		void ui.mark.offsetWidth; // restart the pulse
		ui.mark.classList.add('is-new');
		requestAnimationFrame(() => ui.mark.scrollIntoView({ block: 'center', inline: 'center', behavior: this.reducedMotion() ? 'auto' : 'smooth' }));
	}

	startPage() {
		const saved = parseInt(store.get(`${this.config.id}:page`), 10);
		return this.hashPage() ?? (Number.isNaN(saved) ? 1 : saved);
	}

	/** mode: 'push' adds a history entry, 'replace' rewrites it, 'none' leaves the URL alone */
	go(page, mode, { keepScroll = false } = {}) { // keepScroll: a page turn leaves the scroll position alone, jumps start at the top
		page = Math.max(this.min, Math.min(this.max, Math.round(page)));
		const changed = page != this.page;
		this.page = page;
		const { ui, config: c } = this;

		ui.number.value = page;
		if (ui.markLink) ui.markLink.href = `https://qatt.org/admin/view.html?f=dict-index&p=admin/mark.html#${page}`;
		ui.prev.disabled = ui.prev2.disabled = page <= this.min;
		ui.next.disabled = ui.next2.disabled = page >= this.max;
		document.title = `${c.short} · p. ${page} | Chunom.org`;
		this.updateHint();
		let current = null;
		for (const a of ui.tocLinks) {
			if (Number(a.dataset.page) <= page) current = a;
			a.classList.remove('active');
		}
		current?.classList.add('active');

		store.set(`${c.id}:page`, page);
		if (mode != 'none' && this.hashPage() != page) history[mode == 'push' ? 'pushState' : 'replaceState'](null, '', `#${page}`);
		if (changed || !ui.img.src) {
			ui.mark.hidden = true; // until the new page is there
			ui.spots.replaceChildren();
			ui.onPage.hidden = true;
			this.loadImage();
			if (!keepScroll && !(this.mark?.page == page && this.markScroll)) scrollTo(0, 0); // a page with a new mark scrolls to it instead
		}
	}

	updateHint(extra = '') {
		const i = this.page - 1;
		const range = !this.config.glyphs && i >= 0 && i < this.words.length // Bonet: the characters of the page instead (ui.onPage)
			? `${i ? `${this.words[i - 1]} → ` : ''}${this.words[i]}`
			: '';
		this.ui.hint.textContent = [extra, range && `Index: ${range}`].filter(Boolean).join(' · ') || ' ';
		this.ui.hint.classList.toggle('is-empty', !extra && !range);
	}

	loadImage() {
		const { ui, config: c } = this;
		const file = this.page + c.offset;
		const url = c.pageUrl(file);
		const token = ++this.loadToken;
		ui.stage.classList.add('is-loading');
		ui.error.hidden = true;
		const probe = new Image();
		probe.onload = () => {
			if (token != this.loadToken) return;
			const turn = this.enter;
			this.enter = null;
			const glide = turn ? this.slideIn(turn) : null; // after a page turn: the new page slides in from the far side
			if (!turn) { // a plain jump: show the image as it is, whatever a turn left behind
				ui.img.style.transition = ui.img.style.transform = ui.img.style.opacity = '';
				this.turning = false;
			}
			// the boxes of the index are in the pixels of a page coordWidth wide (Bonet: 1422, the first scans); the images may be larger
			const cw = c.coordWidth || probe.naturalWidth;
			this.imageSize = { w: cw, h: probe.naturalHeight * cw / probe.naturalWidth };
			ui.img.onload = () => { this.renderGlyphs(); this.placeMark(); }; // after the layout, so that the scroll to the mark finds its place
			ui.img.src = url;
			ui.img.alt = `${c.short}, page ${this.page}`;
			if (turn) ui.stage.scrollLeft = turn.dir > 0 ? 0 : ui.stage.scrollWidth; // zoomed: next page starts at its left edge, previous page at its right edge
			ui.stage.classList.remove('is-loading');
			glide?.();
			// preload the neighbours; keep the objects so the browser does not drop the requests
			this.preloaded = [this.page + 1, this.page - 1].filter(n => n >= this.min && n <= this.max)
				.map(n => Object.assign(new Image(), { src: c.pageUrl(n + c.offset) }));
		};
		probe.onerror = () => {
			if (token != this.loadToken) return;
			ui.stage.classList.remove('is-loading');
			ui.error.hidden = false;
			// leave nothing half-animated behind
			this.enter = null;
			this.turnTarget = null;
			this.turning = false;
			ui.img.style.transition = ui.img.style.transform = ui.img.style.opacity = '';
		};
		probe.src = url;
	}

	// ---------- Search ----------

	async loadIndex() {
		const { config: c, ui } = this;
		try {
			const r = await fetch(new URL(`data/${c.id}.json`, import.meta.url));
			if (!r.ok) throw new Error(r.status);
			this.words = await r.json();
			const collate = COLLATORS[c.id];
			this.keys = this.words.map(collate);
			this.collate = collate;
			ui.search.disabled = false;
			this.updateHint();
			if (this.query) {
				ui.search.value = this.query;
				this.search(this.query, 'replace');
				this.query = null;
			}
		} catch {
			ui.search.placeholder = 'Search unavailable';
		}
	}

	/** First page whose last headword is not before the query (same rule as the old site); a character (config.glyphs): its first place */
	search(query, mode) {
		query = query.trim();
		const han = Array.from(query).find(isHan);
		if (han && this.config.glyphs) return this.searchGlyph(han);
		this.found = null;
		this.ui.found.hidden = true;
		if (!query || !this.keys.length) return;
		const q = this.collate(query);
		let n = this.keys.findIndex(key => q <= key);
		if (n < 0) return this.updateHint(`“${query}” is after the last headword`);
		if (n == this.keys.length - 1) n--;
		this.go(n + 1, mode);
		this.updateHint(`“${query}”`);
	}

	attachIme() {
		if (this.ime || !window.VietIme) return;
		// with config.glyphs the Chữ Nôm candidates too: a reading becomes a character, which is then searched for
		const glyphs = this.config.glyphs && {
			// the characters found in Bonet first, marked with the number of their places; the others muted
			candidateHook: items => {
				const index = this.glyphs?.index;
				return index ? [...items.filter(it => index[it.glyph]), ...items.filter(it => !index[it.glyph])] : items;
			},
			renderItem: (item, i, entry) => {
				if (!item) return;
				const places = this.glyphs?.index[item.glyph];
				if (!places) return entry.classList.add('dict-cand-other'), entry;
				entry.append(el('span', { className: 'dict-cand-badge', textContent: places.length > 1 ? t(`Bonet ×${places.length}`, `Bonet ×${places.length}`) : 'Bonet',
					title: t(`In Bonet: page ${places.map(p => p[0]).join(', ')}`, `Trong Bonet: trang ${places.map(p => p[0]).join(', ')}`) }));
				return entry;
			}
		};
		this.ime = new VietIme(this.ui.search, { candidates: !!this.config.glyphs, defer: true, telex: store.get('telex') != '0', ...glyphs });
		this.setTelex(store.get('telex') != '0');
	}

	setTelex(on) {
		store.set('telex', on ? '1' : '0');
		this.ui.telex.classList.toggle('active', on);
		this.ui.telex.setAttribute('aria-pressed', String(on));
		this.ui.telexIcon.className = `bi me-1 ${on ? 'bi-check-square-fill' : 'bi-square'}`;
		this.ime?.update({ telex: on });
	}

	// ---------- The characters found (config.glyphs) ----------

	async loadGlyphs() {
		const get = name => SEALED ? SEALED.json(new URL(`data/${name}.json.sealed`, import.meta.url)).catch(() => null) : Promise.resolve(null);
		const [index, readings, fresh] = await Promise.all([get('bonet-chars'), get('bonet-readings'), get('bonet-new')]);
		if (!index) return;
		const isNew = new Set((fresh?.readings || []).flatMap(r => r.places.map(p => `${r.char}@${p.join(',')}`)));
		const at = (kind, ch, page) => (readings?.[kind]?.[ch] || []).find(p => p[0] == page)?.slice(1) || [];
		const byPage = new Map();
		for (const [ch, places] of Object.entries(index)) for (const [page, ...box] of places) {
			const read = at('read', ch, page);
			const g = { ch, page, box, read: read.length > 0, readings: read.length ? read : at('derived', ch, page), isNew: isNew.has(`${ch}@${page},${box.join(',')}`) };
			if (!byPage.has(page)) byPage.set(page, []);
			byPage.get(page).push(g);
		}
		// reading order: the left column, then the right one (the middle of the page image), each from the top
		for (const list of byPage.values()) list.sort((a, b) => (a.box[0] > 711) - (b.box[0] > 711) || a.box[1] - b.box[1]);
		this.glyphs = { index, byPage };
		this.renderGlyphs();
		if (this.ui.search.value && Array.from(this.ui.search.value).some(isHan)) this.search(this.ui.search.value, 'replace');
	}

	/** the spots on the scan and the strip "On this page", once the image and the index are there */
	renderGlyphs() {
		const { ui, glyphs, imageSize: size } = this;
		if (!glyphs || !size || !ui.img.complete) return;
		const list = glyphs.byPage.get(this.page) || [];
		ui.spots.replaceChildren(...list.map((g, i) => {
			const [x0, y0, x1, y1] = g.box, pad = (x1 - x0) * 0.12;
			const tip = `${g.ch} ${g.readings.join(' / ')}`.trim();
			const spot = el('button', { type: 'button', className: 'dict-spot' + (g.isNew ? ' is-new' : ''), ariaLabel: tip });
			spot.dataset.i = i;
			spot.dataset.tip = g.isNew ? `${tip} · ${t('new reading', 'âm đọc mới')}` : tip;
			Object.assign(spot.style, {
				left: `${(x0 - pad) / size.w * 100}%`, top: `${(y0 - pad) / size.h * 100}%`,
				width: `${(x1 - x0 + 2 * pad) / size.w * 100}%`, height: `${(y1 - y0 + 2 * pad) / size.h * 100}%`
			});
			return spot;
		}));
		ui.onPage.hidden = !list.length;
		if (!list.length) return;
		ui.onPage.replaceChildren(
			...list.map((g, i) => {
				const kind = g.isNew ? t('A reading that the input method does not have', 'Âm đọc mà bộ gõ chưa có') : (g.read ? t('Read from the scan', 'Đọc từ bản quét') : t('Derived from the headwords of the page', 'Suy ra từ các mục từ của trang'));
				const chip = el('button', { type: 'button', className: 'dict-chip' + (g.isNew ? ' is-new' : ''), title: [g.readings.join(' / '), kind].filter(Boolean).join(' · ') }, // the whole reading too: on a phone it is cut short
					el('span', { className: 'han', textContent: g.ch }),
					g.readings.length ? el('span', { className: 'rd' + (g.read ? '' : ' derived'), textContent: g.readings.join(' / ') }) : '');
				chip.dataset.i = i;
				return chip;
			}));
	}

	/** frame a character on the scan (and in the address, to share it); scroll: bring it into view */
	select(g, scroll) {
		this.mark = { page: g.page, box: g.box };
		this.markScroll = scroll;
		if (g.page == this.page) this.placeMark();
		else this.go(g.page, 'push');
		history.replaceState(null, '', `#${g.page}@${g.box.join(',')}`);
	}

	searchGlyph(ch) {
		const { ui } = this;
		if (!this.glyphs) { ui.found.hidden = true; return; } // searched again once the index is loaded
		const places = this.glyphs.index[ch] || [];
		this.found = places.length ? { ch, places, i: 0 } : null;
		ui.found.hidden = false;
		ui.foundPrev.hidden = ui.foundNext.hidden = places.length < 2;
		if (!places.length) { ui.foundText.textContent = t(`${ch} is not in the index (yet).`, `${ch} chưa có trong chỉ mục.`); return; }
		this.showFound(0);
	}

	/** the next (1), previous (-1) or same (0) place of the character searched for */
	showFound(step) {
		const f = this.found;
		if (!f) return;
		f.i = (f.i + step + f.places.length) % f.places.length;
		const [page, ...box] = f.places[f.i];
		this.ui.foundText.textContent = f.places.length > 1
			? t(`${f.ch}: place ${f.i + 1} of ${f.places.length}, page ${page}`, `${f.ch}: chỗ ${f.i + 1} / ${f.places.length}, trang ${page}`)
			: t(`${f.ch}: page ${page}`, `${f.ch}: trang ${page}`);
		this.select({ page, box }, true);
	}

	// ---------- View settings ----------

	/**
		Zoom the image. (x, y) is the point on the screen that stays put, default the middle of the screen.
		animate: glide to the new zoom instead of jumping.
	*/
	setZoom(zoom, { x, y, animate = false } = {}) {
		zoom = Math.max(1, Math.min(ZOOM_MAX, zoom));
		this.zoomTarget = zoom;
		cancelAnimationFrame(this.zoomFrame);
		if (!animate || this.reducedMotion() || !this.ui.img.naturalWidth) return this.applyZoom(zoom, x, y);
		const from = this.zoom, t0 = performance.now();
		const step = now => {
			const t = Math.min(1, (now - t0) / ZOOM_MS);
			this.applyZoom(from + (zoom - from) * (1 - (1 - t) ** 3), x, y); // ease-out
			if (t < 1) this.zoomFrame = requestAnimationFrame(step);
		};
		this.zoomFrame = requestAnimationFrame(step);
	}

	/** anchor: the point of the image (0..1) that should end up under (x, y); default: the one that is there now */
	applyZoom(zoom, x = innerWidth / 2, y = innerHeight / 2, anchor = null) {
		const { ui } = this;
		zoom = Math.max(1, Math.min(ZOOM_MAX, zoom));
		const before = ui.img.getBoundingClientRect();
		const at = anchor || { x: (x - before.left) / before.width, y: (y - before.top) / before.height };

		this.zoom = zoom;
		store.set('zoom', Math.round(zoom * 100) / 100);
		ui.stage.style.setProperty('--zoom', zoom);
		ui.stage.classList.toggle('is-zoomed', zoom > 1.01);
		ui.zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
		ui.zoomOut.disabled = zoom <= 1.01;
		ui.zoomIn.disabled = zoom >= ZOOM_MAX - 0.01;

		if (before.width && before.height && ui.img.naturalWidth) { // scroll so that the anchor point is under (x, y) again
			const after = ui.img.getBoundingClientRect();
			ui.stage.scrollLeft += after.left + at.x * after.width - x;
			// instant: Bootstrap makes the page scroll smoothly, then the page lagged behind the fingers and the image drifted up
			scrollBy({ top: after.top + at.y * after.height - y, behavior: 'instant' });
		}
	}

	setNight(on) {
		this.night = on;
		store.set('night', on ? '1' : '0');
		this.ui.stage.classList.toggle('is-inverted', on);
		this.ui.night.classList.toggle('active', on);
		this.ui.night.setAttribute('aria-pressed', String(on));
	}
}
