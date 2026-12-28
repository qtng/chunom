/*
	ChunomReview – the popup in which signed-in users judge places of a review project: correct, wrong, unreadable (one place at a time); Skip goes on without an answer. Bootstrap and Bootstrap Icons of the page are used (the icons are loaded when the page has none).

	Usage (any page of the Chunom site or of qatt.org):
		<script src="https://chunom.org/chunom/js/review.js"></script>          (on the Chunom site: /chunom/js/review.js)
		<button onclick="ChunomReview.open({ batch: 10 })">Help</button>
		ChunomReview.open({ project, batch })   project: the id of a project (else one is chosen at random); batch: the number of places after which
		                                        the thanks come (else until "Finish"). The popup closes after the thanks.
		ChunomReview.open({ overview: true })   the list of the projects in the popup
		await ChunomReview.projects()           the active projects (for a page that lists them): [{ id, title_en, title_vi, items, judged, mine, … }]
		await ChunomReview.progress()           how far every project is: [{ id, items, fixed, confirmed, wrong, unreadable, disputed, in_progress, open, depth, answers, helpers }]
		ChunomReview.board(element, { projects: ['bonet-char'], compact: true })   the progress of the projects with their Start buttons (the review page;
		                                        compact: rows for a box of a project's own page) and the cards of the projects' pages (info of review_projects)
	A project with show_box off hides the box of the place under a blur (the character is not seen: a reading is judged by itself).

	The data is in the Supabase project ChunomApp (review_projects, review_items, review_votes; the functions review_projects(), review_next(), review_vote();
	private repository qtng/chunom-private). A project with corrections asks for the right value after "wrong"; without one nothing is stored.
	It loads what it needs when first opened: supabase.min.js, supabase.js and login.js (next to this script), ime.js of the Chunom site (Telex in the field of
	a correction). The texts follow Lang of navigation.js (English, Vietnamese).
*/
(() => {
	'use strict';
	if (window.ChunomReview) return;
	const SCRIPT = document.currentScript && document.currentScript.src || 'https://chunom.org/chunom/js/review.js';
	const SITE = new URL('../../', SCRIPT).href;   // the root of the Chunom site
	const QATT = new URL('../', SCRIPT).href;   // /chunom/: the shared files (vendor/, js/) of chunom.org
	const T = (en, vi) => (window.Lang && typeof Lang.t === 'function' ? Lang.t(en, vi) : en);
	const RESUME = 'chunomReviewResume';   // sessionStorage: the options of an open() that had to sign in first (the sign-in reloads the page)

	const STYLE = `
dialog.crv { border: 0; padding: 0; width: min(40rem, 100vw); max-width: 100vw; max-height: 100dvh; border-radius: 1rem; color: var(--ink, CanvasText);
	background: var(--paper, Canvas); box-shadow: 0 1.2rem 3.5rem rgba(0, 0, 0, .35); font-family: system-ui, -apple-system, "Segoe UI", sans-serif; overflow: hidden }
dialog.crv::backdrop { background: rgba(20, 15, 10, .55) }
.crv-in { position: relative; display: flex; flex-direction: column; max-height: calc(100dvh - 2rem) }
/* the progress of a batch, below the head */
.crv-prog { height: .3rem; background: color-mix(in srgb, currentColor 10%, transparent) }
.crv-prog[hidden] { display: none }
.crv-prog i { display: block; height: 100%; width: 0; background: #2f9e44; transition: width .35s ease }
/* the counter jumps at every answer; a "+1" flies up from the button that was pressed */
.crv-count.bump { animation: crv-bump .45s ease }
@keyframes crv-bump { 0% { transform: scale(1) } 35% { transform: scale(1.45); color: #2f9e44 } 100% { transform: scale(1) } }
.crv-plus { position: absolute; z-index: 5; pointer-events: none; font-weight: 800; font-size: 1.3rem; line-height: 1; padding: .3rem .7rem; border-radius: 2rem;
	color: #fff; background: var(--c, #2f9e44); box-shadow: 0 .3rem .8rem rgba(0, 0, 0, .25);
	transform: translate(-50%, -50%); animation: crv-fly .8s ease-out forwards }
@keyframes crv-fly { 0% { opacity: 0; transform: translate(-50%, -30%) scale(.7) } 20% { opacity: 1; transform: translate(-50%, -60%) scale(1.15) } 100% { opacity: 0; transform: translate(-50%, -260%) scale(1) } }
@media (prefers-reduced-motion: reduce) { .crv-plus, .crv-count.bump { animation-duration: .01s } }
.crv-head { display: flex; align-items: center; gap: .6rem; padding: .7rem 1rem; border-bottom: 1px solid color-mix(in srgb, currentColor 14%, transparent) }
.crv-head h2 { flex: 1; margin: 0; font-weight: 600; font-size: 1rem; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.crv-count { font-size: .85rem; opacity: .7; white-space: nowrap }
.crv-about { color: inherit; opacity: .6; font-size: 1.05rem; line-height: 1; text-decoration: none }
.crv-about:hover { opacity: 1; color: var(--accent, #a8362a) }
.crv-about[hidden] { display: none }
.crv-x { border: 0; background: none; color: inherit; font-size: 1.6rem; line-height: 1; padding: 0 .2rem; cursor: pointer; opacity: .7 }
.crv-x:hover { opacity: 1 }
.crv-body { padding: 1rem; overflow-y: auto }
.crv-q { margin: 0 0 .8rem; text-align: center }
.crv-q p { margin: 0; font-size: 1rem; line-height: 1.4; opacity: .85 }
/* the claim large, on a line of its own: easy to read, hard to misread */
.crv-claim { display: block; margin-top: .15rem; font-weight: 600; font-size: 2.1rem; line-height: 1.2; letter-spacing: .01em; color: var(--accent, #a8362a) }
.crv-claimrow { display: flex; justify-content: center; align-items: baseline; gap: .9rem; flex-wrap: wrap }
.crv-qn { font-size: 1.5rem; opacity: .85 }
.crv-pre { display: flex; justify-content: center; align-items: center; gap: .45rem; margin-top: .2rem }
.crv-pre .cjk { font-family: var(--font-cjk, "Pen"), serif; font-size: 1.6rem; line-height: 1.1 }
.crv-pre .cjk svg { display: block; width: 1em; height: 1em }
.crv-pre small { opacity: .7 }
.crv-at { display: flex; justify-content: center; gap: .3rem 1.1rem; flex-wrap: wrap; margin-top: .6rem; font-size: .9rem }
.crv-note { margin: .5rem auto 0; max-width: 30rem; font-size: .85rem; line-height: 1.35; opacity: .8; text-align: center }
.crv-more { display: block; margin: .8rem auto 0; font-size: .9rem }
.crv-fix.crv-three { background: color-mix(in srgb, currentColor 6%, transparent) }
.crv-typing .crv-q > p, .crv-typing .crv-pre, .crv-typing .crv-note, .crv-typing .crv-at { display: none }
.crv-typing .crv-claim.cjk { font-size: 1.8rem }
.crv-fix.crv-three { margin-top: .7rem; padding: .7rem .8rem }
.crv-three .crv-f + .crv-f { margin-top: .6rem }
.crv-fix.crv-three .crv-mine small { width: auto }
.crv-fix.crv-three .crv-mine { margin-bottom: .35rem }
.crv-fix.crv-three .crv-mine button { font-size: 1.5rem; min-width: 2.5rem; min-height: 2.5rem; padding: .25rem .4rem }
.crv-fix.crv-three label { margin-bottom: .2rem }
.crv-fix.crv-three input { font-size: 1.25rem; padding: .25rem .6rem }
.crv-three label b { font-weight: 600 } .crv-three label small { opacity: .75 }
.crv-page[hidden] { display: none }
.crv-page { display: block; width: fit-content; margin: .5rem auto 0; font-size: .9rem }
.crv-claim.cjk { font-family: var(--font-cjk, "Pen"), serif; font-weight: 400; font-size: 3rem; line-height: 1.1 }
.crv-win { position: relative; overflow: hidden; margin: 0 auto; max-width: 100%; background: #fff; border-radius: .5rem; box-shadow: 0 0 0 1px color-mix(in srgb, currentColor 15%, transparent) }
.crv-win canvas, .crv-win .crv-frame { transition: opacity .15s }
.crv-win.veil canvas, .crv-win.veil .crv-frame { opacity: 0 }   /* the scan is shown half a second after the question and the buttons */
.crv-win canvas { position: absolute; left: 0; top: 0; pointer-events: none; user-select: none }   /* the part of the scan, cut and sharpened in a canvas (cut(): no big image, no CSS filter) */
.crv-win .crv-frame { position: absolute; outline: 2px solid var(--accent, #a8362a); outline-offset: 3px; border-radius: 1px; pointer-events: none }
.crv-win .crv-frame.mask { outline: 0; border-radius: .6rem; background: rgba(255, 255, 255, .35); -webkit-backdrop-filter: blur(var(--crv-blur)); backdrop-filter: blur(var(--crv-blur)) }   /* the character hidden under a soft blur (the box and a margin) */
.crv-win .crv-wait { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 0 1rem; text-align: center; color: #777; font-size: .9rem; background: #fff }
.crv-btns { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: .5rem; margin-top: 1rem }
.crv-b { border: 1px solid transparent; border-radius: 2rem; padding: .75rem .5rem; font-weight: 600; font-size: 1rem; line-height: 1.2; cursor: pointer; color: #fff; touch-action: manipulation }
.crv-b:disabled { opacity: .5; cursor: default }
.crv-b.wrong { background: #c92a2a } .crv-b.wrong:hover { background: #a61e1e }
.crv-b.ok { background: #2b8a3e } .crv-b.ok:hover { background: #237032 }
.crv-b.unsure, .crv-b.quiet { background: none; color: inherit; border-color: color-mix(in srgb, currentColor 30%, transparent) }
.crv-b.unsure:hover, .crv-b.quiet:hover { background: color-mix(in srgb, currentColor 8%, transparent) }
.crv-b.main { background: var(--accent, #a8362a) }
/* the three verdicts: tinted tiles in their colour, a large sign above the word */
.crv-v { --c: #868e96; position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .15rem; min-height: 5rem;
	padding: .6rem .4rem; border-radius: 1rem; border: 2px solid color-mix(in srgb, var(--c) 45%, transparent); background: color-mix(in srgb, var(--c) 10%, transparent);
	color: inherit; font-weight: 600; font-size: .95rem; line-height: 1.2; cursor: pointer; touch-action: manipulation; transition: background .12s, border-color .12s, transform .08s }
.crv-v:hover { background: color-mix(in srgb, var(--c) 18%, transparent); border-color: var(--c) }
.crv-v:active { transform: scale(.97) }
.crv-v:focus-visible { outline: 3px solid color-mix(in srgb, var(--c) 50%, transparent); outline-offset: 2px }
.crv-v:disabled { opacity: .5; cursor: default; transform: none }
.crv-v .sign { font-size: 1.7rem; line-height: 1; color: var(--c) }
/* the colours of Bootstrap (a theme that sets them changes the buttons too); unreadable in amber: white on the yellow of Bootstrap is hard to read */
.crv-v.wrong { --c: var(--bs-danger, #dc3545) } .crv-v.ok { --c: var(--bs-success, #198754) } .crv-v.unsure { --c: #e67700 }
/* wrong and correct in their full colour, white sign and word; unreadable in amber, an answer of its own */
.crv-v.wrong, .crv-v.ok, .crv-v.unsure { background: var(--c); border-color: var(--c); color: #fff; box-shadow: 0 .25rem .7rem color-mix(in srgb, var(--c) 35%, transparent) }
.crv-v.wrong .sign, .crv-v.ok .sign, .crv-v.unsure .sign { color: #fff }
.crv-v.wrong:hover, .crv-v.ok:hover, .crv-v.unsure:hover { background: color-mix(in srgb, var(--c) 85%, #000); border-color: color-mix(in srgb, var(--c) 85%, #000) }
.crv-fix { margin-top: 1rem; padding: .8rem; border-radius: .7rem; background: color-mix(in srgb, #c92a2a 8%, transparent) }
.crv-fix { position: relative }
.crv-fix .crv-back { position: absolute; top: .15rem; right: .15rem; width: 2.6rem; height: 2.6rem; border: 0; background: none; color: inherit; opacity: .75; font-size: 1.05rem; line-height: 1; cursor: pointer }
.crv-fix .crv-back:hover { opacity: 1 }
.crv-fix > .crv-back + * { padding-right: 2.2rem }
.crv-fix > .crv-mine[hidden] + label { padding-right: 2.2rem }
.crv-fix label { display: block; font-size: .9rem; margin-bottom: .4rem }
.crv-fix input { width: 100%; box-sizing: border-box; font-size: 1.4rem; padding: .35rem .6rem; border-radius: .5rem; border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
	background: var(--paper, Canvas); color: inherit }
.crv-fix input.cjk { font-family: var(--font-cjk, "Pen"), serif }
.crv-fix .crv-row { display: flex; gap: .5rem; margin-top: .6rem; justify-content: flex-end }
.crv-fix .crv-in-row { display: flex; align-items: center; gap: .5rem }
.crv-fix .crv-prev { font-size: 1.8rem; line-height: 1; min-width: 1em }
.crv-fix .crv-prev svg { width: 1em; height: 1em }
.crv-fix .crv-as { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .3rem 1rem; font-size: .85rem; margin-top: .5rem }
.crv-fix .crv-as .links { display: inline-flex; gap: .8rem }
.crv-fix .crv-mine { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; margin-bottom: .6rem }
.crv-fix .crv-mine small { width: 100%; opacity: .75 }
.crv-fix .crv-mine button { font-size: 1.8rem; line-height: 1; min-width: 2.8rem; min-height: 2.8rem; padding: .35rem .5rem; border-radius: .5rem; border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
	background: var(--paper, Canvas); color: inherit; cursor: pointer; font-family: var(--font-cjk, "Pen"), serif }
.crv-fix .crv-mine button:hover { border-color: currentColor }
.crv-fix .crv-mine button svg { display: block; width: 1em; height: 1em; margin: auto }
.crv-fix .crv-hide { display: block; margin: .6rem auto 0; font-size: .85rem }
.crv-ask p { margin: 0 0 .2rem; font-weight: 600 }
.crv-offer { margin-top: .7rem; font-size: .85rem; text-align: center; opacity: .85 }
.crv-offer .crv-link { margin-left: .4rem }
.crv-claim svg { width: 1em; height: 1em; vertical-align: -.12em }
.crv-fix .crv-b { padding: .5rem 1.2rem }
/* Skip: no answer, the next place (a normal secondary button below the three answers) */
/* Skip in the middle, Undo (back to the place answered before, up to UNDO places) left of it with some space; the third column keeps Skip centred */
.crv-skipline { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; margin-top: 1.6rem }
.crv-skipline .crv-undo { justify-self: end; margin-right: 1.4rem; display: inline-flex; align-items: center; gap: .3rem; white-space: nowrap }
.crv-skipline .crv-undo:disabled { opacity: .3; cursor: default; text-decoration: none }
.crv-foot { display: flex; justify-content: space-between; align-items: center; gap: .5rem; margin-top: .9rem; font-size: .85rem }
.crv-link { border: 0; background: none; color: inherit; opacity: .75; text-decoration: underline; cursor: pointer; padding: 0; font: inherit }
.crv-link:hover { opacity: 1 }
.crv-msg { color: #c92a2a; font-size: .9rem; min-height: 1.2rem; margin-top: .4rem }
.crv-list { display: grid; gap: .5rem; margin: .6rem 0 0 }
.crv-p { display: flex; align-items: center; gap: .8rem; padding: .7rem .8rem; border-radius: .7rem; border: 1px solid color-mix(in srgb, currentColor 15%, transparent) }
.crv-p .t { flex: 1; min-width: 0 } .crv-p .t b { display: block } .crv-p .t small { opacity: .7 }
.crv-bar { height: .3rem; border-radius: 1rem; margin-top: .35rem; background: color-mix(in srgb, currentColor 12%, transparent); overflow: hidden }
.crv-bar i { display: block; height: 100%; background: #2b8a3e }
.crv-p .crv-b { padding: .45rem 1rem; font-size: .9rem }
.crv-thanks { text-align: center; padding: .5rem 0 }
.crv-thanks h3 { font: 400 1.7rem Georgia, "Times New Roman", serif; margin: .2rem 0 .6rem }
.crv-thanks .sum { display: flex; justify-content: center; gap: 1.2rem; margin: .8rem 0 1rem; flex-wrap: wrap }
.crv-thanks .sum div { min-width: 4.5rem } .crv-thanks .sum b { display: block; font-size: 1.6rem }
.crv-thanks .crv-row { display: flex; flex-wrap: wrap; gap: .5rem; justify-content: center }
.crv-thanks .crv-b { padding: .55rem 1.2rem; font-size: .95rem }
/* a theme may draw its headings with a line below (boho: dashed): not in the head of the popup, the head has its own line */
dialog.crv .crv-head h2 { border: 0; padding: 0 }
@media (max-width: 575.98px) {
	dialog.crv { width: calc(100vw - 1.5rem); max-height: calc(100dvh - 1.5rem); margin: auto }
	.crv-in { max-height: calc(100dvh - 1.5rem) }
	.crv-body { padding: .8rem }
	.crv-b { padding: .9rem .3rem }
	.crv-v { min-height: 4.6rem }
	.crv-claim { font-size: 1.9rem } .crv-claim.cjk { font-size: 2.6rem }
}`;

	const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
	const load = src => new Promise((ok, fail) => {
		if ([...document.scripts].some(s => s.src === src)) { const wait = () => ok(); return setTimeout(wait, 0); }
		document.head.append(el('script', { src, onload: ok, onerror: () => fail(new Error('could not load ' + src)) }));
	});
	const until = async test => { for (let i = 0; i < 200 && !test(); i++) await new Promise(r => setTimeout(r, 25)); return test(); };

	// ---------- Supabase ----------
	let sp = null, ready = null;
	function connect() {
		ready ||= (async () => {
			if (typeof supabase === 'undefined') await load(QATT + 'vendor/supabase/supabase.min.js');
			if (typeof SupabaseService === 'undefined') await load(QATT + 'js/supabase.js');
			if (typeof QattLogin === 'undefined') await load(QATT + 'js/login.js');
			await until(() => typeof supabase !== 'undefined' && typeof SupabaseService !== 'undefined' && typeof QattLogin !== 'undefined');
			sp = new SupabaseService();
			await sp.init();
			return sp;
		})();
		return ready;
	}
	async function rpc(name, args) {
		const { data, error } = await sp.client.rpc(name, args);
		if (error) throw Object.assign(new Error(error.message || String(error)), { code: error.code });
		return data;
	}
	async function projects() { await connect(); return rpc('review_projects', {}); }
	async function projectProgress() { await connect(); return rpc('review_progress', {}); }   // per project: items, fixed, confirmed, wrong, unreadable, disputed, in_progress, open, depth [0..4, 5+], answers, helpers

	// ---------- the dialog ----------
	let dlg = null, body = null, title = null, count = null, prog = null, about = null;
	function dialog() {
		if (dlg) return dlg;
		if (!document.getElementById('crv-style')) document.head.append(el('style', { id: 'crv-style', textContent: STYLE }));
		if (![...document.styleSheets].some(x => /bootstrap-icons/.test(x.href || '')) && !document.querySelector('link[href*="bootstrap-icons"]'))
			document.head.append(el('link', { rel: 'stylesheet', href: QATT + 'vendor/bootstrap-icons/bootstrap-icons.min.css' }));
		title = el('h2'); count = el('span', { className: 'crv-count' });
		// ⓘ: the page of the project (info.url of review_projects), in a new tab (the answers are saved, the popup stays)
		about = el('a', { className: 'crv-about', target: '_blank', rel: 'noopener', hidden: true }, el('i', { className: 'bi bi-info-circle', ariaHidden: 'true' }));
		const x = el('button', { type: 'button', className: 'crv-x', textContent: '×', ariaLabel: T('Close', 'Đóng'), onclick: () => close() });
		body = el('div', { className: 'crv-body' });
		prog = el('div', { className: 'crv-prog', hidden: true }, el('i'));
		dlg = el('dialog', { className: 'crv' }, el('div', { className: 'crv-in' }, el('div', { className: 'crv-head' }, title, about, count, x), prog, body));
		dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
		document.body.append(dlg);
		return dlg;
	}
	function close() { if (dlg && dlg.open) dlg.close(); state = null; }
	const head = (t, c = '') => {
		title.textContent = t; count.textContent = c;
		if (!state || !state.batch || !state.item) prog.hidden = true;
		const url = state && state.project.info && state.project.info.url, href = url && new URL(url, SITE).href;
		about.hidden = !href || location.href.split('#')[0] === href;   // not on that page itself
		if (href) { about.href = href; about.title = about.ariaLabel = T('About this project', 'Về dự án này'); }
	};
	function showProgress() {
		const s = state;
		prog.hidden = !s.batch;
		if (s.batch) prog.firstChild.style.width = `${Math.min(100, s.n / s.batch * 100)}%`;
	}
	const msg = text => el('div', { className: 'crv-msg', role: 'status', textContent: text || '' });

	// ---------- the optional correction (2026-12-13) ----------
	// after "Wrong" in a project with a correction: the first time a question (Yes: the field from then on; No: "Wrong" counts at once, and a line under
	// the buttons offers the field again); the choice is kept in the browser for every project. The name or "anonymously" as on the corrections page.
	const PREF = 'chunomReview1', ANON = 'chunomSuggestAnon';
	const getFix = () => { try { return (JSON.parse(localStorage.getItem(PREF) || '{}') || {}).fix; } catch { return undefined; } };
	const setFix = v => { try { const o = JSON.parse(localStorage.getItem(PREF) || '{}') || {}; o.fix = v; localStorage.setItem(PREF, JSON.stringify(o)); } catch {} };
	const getAnon = () => { try { return localStorage.getItem(ANON) === '1'; } catch { return false; } };
	const setAnon = v => { try { localStorage.setItem(ANON, v ? '1' : '0'); } catch {} };
	let myName;   // the user name of the account (undefined: not asked yet)
	const nameOf = async () => { if (myName === undefined) { try { myName = (await sp.getProfile() || {}).name || null; } catch { myName = null; } } return myName; };
	// an IDS (a claim or a correction) drawn by js/ids-render.js
	const isIds = v => /^[⿰-⿿㇯]/.test(v || '');
	const IDS_ARITY = { '⿰': 2, '⿱': 2, '⿲': 3, '⿳': 3, '⿴': 2, '⿵': 2, '⿶': 2, '⿷': 2, '⿸': 2, '⿹': 2, '⿺': 2, '⿻': 2, '⿼': 2, '⿽': 2, '⿾': 1, '⿿': 1, '㇯': 2, '〾': 1 };
	function idsComplete(v) {
		const cs = [...(v || '').replace(/\s+/g, '')];
		if (!IDS_ARITY[cs[0]]) return false;
		let need = 1;
		for (const c of cs) { if (need <= 0) return false; need += (IDS_ARITY[c] || 0) - 1; }
		return need === 0;
	}
	let idsLib = null;
	// parts: from the parts as typed, also when the whole sequence is a character of Unicode (its glyph may have another form of a part: ⿰礻少 = U+25624 with 示)
	async function drawIds(box, v, parts = false) {
		idsLib ||= window.IdsRender ? Promise.resolve() : load(QATT + 'js/ids-render.js');
		try { await idsLib; const r = await IdsRender.draw(v, { size: '1em', wholeChar: !parts }); if (r && r.svg && box.isConnected !== false) { box.innerHTML = r.svg; box.title = v; } } catch { /* the IDS as text */ }
	}

	// ---------- a session ----------
	// state: { project, batch, n, ok, wrong, unsure, item, next, busy, fixing }
	let state = null, list = [];
	const titleOf = p => T(p.title_en, p.title_vi);

	async function open(opts = {}) {
		dialog();
		if (!dlg.open) dlg.showModal();
		head(T('Help check the dictionaries', 'Giúp kiểm tra các từ điển'));
		body.replaceChildren(el('p', { textContent: T('Loading…', 'Đang tải…') }));
		try { await connect(); } catch (e) { body.replaceChildren(msg(T('Could not connect. Please try again later.', 'Không kết nối được. Vui lòng thử lại sau.'))); return; }
		if (!sp.user) { signIn(opts); return; }
		try { list = (await rpc('review_projects', {})).filter(p => p.running !== false); } catch (e) { body.replaceChildren(msg(e.message)); return; }   // not the projects of a finished group
		if (!list.length) { body.replaceChildren(el('p', { textContent: T('There is nothing to check at the moment.', 'Hiện không có gì để kiểm tra.') })); return; }
		if (opts.overview) { overview(); return; }
		let p = list.find(x => x.id === opts.project);
		if (p && p.typed) { location.href = writePage(p); return; }   // a typed project: the input page
		if (!p) {   // at random, weighted by what is left to judge (not the typed projects: they have the input page)
			const judged = list.filter(x => !x.typed);
			if (!judged.length) { body.replaceChildren(el('p', { textContent: T('There is nothing to check at the moment.', 'Hiện không có gì để kiểm tra.') })); return; }
			const open_ = judged.filter(x => x.mine < x.items);
			const pool = open_.length ? open_ : judged;
			let r = Math.random() * pool.reduce((s, x) => s + Math.max(1, x.items - x.judged), 0);
			p = pool.find(x => (r -= Math.max(1, x.items - x.judged)) < 0) || pool[0];
		}
		start(p, opts.batch);
	}

	const writePage = p => `${SITE}chunom/review/write/?p=${encodeURIComponent(p.id)}`;

	function signIn(opts) {
		head(T('Help check the dictionaries', 'Giúp kiểm tra các từ điển'));
		const b = el('button', { type: 'button', className: 'crv-b main', textContent: T('Sign in', 'Đăng nhập') });
		b.addEventListener('click', () => {
			try { sessionStorage.setItem(RESUME, JSON.stringify(opts)); } catch {}
			close();
			QattLogin.open(sp, { en: 'Sign in to help check the dictionaries.', vi: 'Đăng nhập để giúp kiểm tra các từ điển.' });
		});
		body.replaceChildren(
			el('p', { textContent: T('You see one place of a scanned dictionary at a time and say whether the computer read it right. Every answer helps. Please sign in first, so that your answers can be counted.',
				'Mỗi lần bạn xem một chỗ trong từ điển đã quét và cho biết máy đọc có đúng không. Mỗi câu trả lời đều có ích. Vui lòng đăng nhập trước để câu trả lời của bạn được tính.') }),
			el('div', { className: 'crv-row', style: 'display:flex;justify-content:center' }, b));
	}

	function overview() {
		head(T('Projects', 'Dự án'));
		const rows = list.map(p => {
			const go = el('button', { type: 'button', className: 'crv-b main', textContent: T('Start', 'Bắt đầu') });
			go.addEventListener('click', () => start(p, state?.batch));
			const pct = p.items ? Math.round(p.judged / p.items * 100) : 0;
			return el('div', { className: 'crv-p' },
				el('div', { className: 't' }, el('b', { textContent: titleOf(p) }),
					el('small', { textContent: `${p.judged.toLocaleString()} / ${p.items.toLocaleString()} ${T('checked', 'đã kiểm tra')}${p.mine ? ` · ${T('by you', 'của bạn')}: ${p.mine}` : ''}` }),
					el('div', { className: 'crv-bar' }, el('i', { style: `width:${pct}%` }))),
				go);
		});
		const any = el('button', { type: 'button', className: 'crv-b quiet', textContent: T('Any project', 'Dự án bất kỳ') });
		any.addEventListener('click', () => open({ batch: state?.batch }));
		body.replaceChildren(el('div', { className: 'crv-list' }, ...rows), el('div', { className: 'crv-foot' }, el('span'), any));
	}

	function start(p, batch) {
		state = { project: p, batch: batch > 0 ? Math.floor(batch) : 0, n: 0, ok: 0, wrong: 0, unsure: 0, item: null, next: null, hist: [], queue: [], busy: false, fixing: false };
		nextItem();
	}

	// the page images, loaded in the background (one promise per address: the image when loaded, null when it failed); crossOrigin: the canvas
	// that shows the part must stay readable (the scans are served with Access-Control-Allow-Origin: *)
	const images = new Map();
	// data.tiles = { w, h, size }: data.image is an image service with ready-made tiles only (IIIF level 0); the tiles under the place are put together,
	// ox, oy: where the part begins in the whole page
	async function fromTiles(d) {
		const z = d.tiles.size, m = (d.box[2] - d.box[0]) * .4, k = d.tiles.w / d.w, lo = v => Math.max(0, Math.floor((v - m) * k / z)), hi = (v, n) => Math.min(Math.ceil(n / z) - 1, Math.floor((v + m) * k / z));
		const x0 = lo(d.box[0]), y0 = lo(d.box[1]), x1 = hi(d.box[2], d.tiles.w), y1 = hi(d.box[3], d.tiles.h);
		const cv = el('canvas', { width: (x1 - x0 + 1) * z, height: (y1 - y0 + 1) * z }), ctx = cv.getContext('2d'), all = [];
		for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
			const w = Math.min(z, d.tiles.w - x * z), h = Math.min(z, d.tiles.h - y * z);
			all.push(preload({ image: `${d.image}/${x * z},${y * z},${w},${h}/${w},/0/default.jpg` }).then(i => { if (!i) return false; ctx.drawImage(i, (x - x0) * z, (y - y0) * z); return true; }));
		}
		return (await Promise.all(all)).every(Boolean) ? Object.assign(cv, { naturalWidth: d.tiles.w, naturalHeight: d.tiles.h, ox: x0 * z, oy: y0 * z }) : null;
	}
	function preload(d) {
		if (d.tiles) return fromTiles(d);
		const src = d.image;
		if (!images.has(src)) images.set(src, new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => ok(i)); i.onerror = () => ok(null); i.src = src; }));
		if (images.size > 40) images.delete(images.keys().next().value);
		return images.get(src);
	}

	// the next item (fetched ahead while the current one is shown)
	// the places skipped in this session (per project): not given again while the popup is open
	const skipped = new Map();
	const isSkipped = it => !!it && (skipped.get(state.project.id) || new Set()).has(it.item);
	async function fetchItem(avoid) {
		let it = null;
		const no = [...new Set([...(skipped.get(state.project.id) || []), ...(avoid ? [avoid] : [])])];
		if (no.length) {   // a project with a fixed order would give the same place again
			it = await rpc('review_next', { p_project: state.project.id, p_skip: no });
			if (it) return it;
		}
		for (let i = 0; i < 6; i++) {
			it = await rpc('review_next', { p_project: state.project.id });
			if (!it || (it.item !== avoid && !isSkipped(it))) return it;
		}
		return it && it.item !== avoid ? it : null;   // only skipped places are left: one of them again
	}
	async function nextItem() {
		const s = state;
		if (s.batch && s.n >= s.batch) { thanks(); return; }
		head(titleOf(s.project), progress());
		// the places brought back by Undo come first, in their order; then the one fetched ahead
		let it = s.queue.shift();
		if (!it) { it = s.next; s.next = null; }
		if (!it || it.item === s.item?.item || isSkipped(it)) {
			body.replaceChildren(el('p', { textContent: T('Loading…', 'Đang tải…') }));
			try { it = await fetchItem(s.item?.item); } catch (e) { body.replaceChildren(msg(e.message)); return; }
		}
		if (state !== s) return;
		if (!it) { thanks(true); return; }
		// the question and the buttons only once the scan is loaded (so that the scan can follow them at a fixed time)
		const slow = setTimeout(() => { if (state === s) body.replaceChildren(el('p', { textContent: T('Loading the scan…', 'Đang tải bản quét…') })); }, 250);
		const loaded = await preload(it.data);
		clearTimeout(slow);
		if (state !== s) return;
		s.item = it; s.fixing = false;
		card(loaded);
		if (s.next) return;   // still the one fetched ahead before an Undo
		fetchItem(it.item).then(n => { if (state === s && s.item === it) { s.next = n; if (n) preload(n.data); } }).catch(() => {});
	}
	const progress = () => state.batch ? `${state.n} / ${state.batch}` : (state.n ? String(state.n) : '');

	// the part of the scan: cut from the page image into a canvas of the size shown (an enlarged whole page with a filter was blank on phones,
	// 2026-12-01), sharpened a little (unsharp mask) and with a little more contrast, both weaker than the CSS filter before;
	// blank: the canvas shows nothing (the device could not draw the image): the answers are greyed out
	const SHARP = .4, CONTRAST = 1.2, BRIGHT = 1.03;
	function cut(cv, image, d, x0, y0, x1, y1, w, h) {
		const dpr = Math.min(3, devicePixelRatio || 1), W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr)), k = image.naturalWidth / d.w;
		cv.width = W; cv.height = H; cv.style.width = `${w}px`; cv.style.height = `${h}px`;
		const ctx = cv.getContext('2d', { willReadFrequently: true });
		ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
		// the source rectangle inside the image (a part beyond the edge stays white)
		const sx = Math.max(0, x0 * k), sy = Math.max(0, y0 * k), ex = Math.min(image.naturalWidth, x1 * k), ey = Math.min(image.naturalHeight, y1 * k);
		if (ex <= sx || ey <= sy) return false;
		const f = W / ((x1 - x0) * k);
		try { ctx.drawImage(image, sx - (image.ox || 0), sy - (image.oy || 0), ex - sx, ey - sy, (sx - x0 * k) * f, (sy - y0 * k) * f, (ex - sx) * f, (ey - sy) * f); } catch { return false; }
		let px;
		try { px = ctx.getImageData(0, 0, W, H); } catch { return true; }   // not readable: shown as it is, not checked
		const a = px.data;
		// something to see: the lightness must vary (paper and ink); an image the device did not draw is all white (or transparent)
		let lo = 255, hi = 0;
		for (let i = 0, step = 4 * Math.max(1, Math.floor(a.length / 4 / 4000)); i < a.length; i += step) { const l = (a[i] + a[i + 1] + a[i + 2]) / 3; if (a[i + 3] > 200) { if (l < lo) lo = l; if (l > hi) hi = l; } }
		if (hi - lo < 25) return false;
		// a blurred copy (scaled down and up again, smoothed by the browser), then src + SHARP × (src − blur), then contrast and lightness
		const bw = Math.max(1, Math.round(W / 5)), bh = Math.max(1, Math.round(H / 5));
		const t = document.createElement('canvas'); t.width = bw; t.height = bh;
		const tc = t.getContext('2d'); tc.imageSmoothingQuality = 'high'; tc.drawImage(cv, 0, 0, bw, bh);
		const u = document.createElement('canvas'); u.width = W; u.height = H;
		const uc = u.getContext('2d', { willReadFrequently: true }); uc.imageSmoothingQuality = 'high'; uc.drawImage(t, 0, 0, W, H);
		let b;
		try { b = uc.getImageData(0, 0, W, H).data; } catch { return true; }
		for (let i = 0; i < a.length; i += 4) for (let c = 0; c < 3; c++) {
			const v = a[i + c] + SHARP * (a[i + c] - b[i + c]);
			a[i + c] = ((v - 128) * CONTRAST + 128) * BRIGHT;   // clamped by the array
		}
		ctx.putImageData(px, 0, 0);
		return true;
	}

	function windowOf(d, showBox, image) {
		const win = el('div', { className: 'crv-win' });
		const place = () => {
			const width = (win.parentElement && win.parentElement.clientWidth) || Math.min(innerWidth - 32, 600);
			// with the box shown: only the box and a narrow margin (the headword must not be seen, only the character), enlarged up to a part of the screen height;
			// with the box hidden: the view of the item (the headword and the box painted black)
			const m = (d.box[2] - d.box[0]) * (d.pad ?? .18);   // data.pad: more of the surroundings
			const [x0, y0, x1, y1] = showBox === false ? d.view : [d.box[0] - m, d.box[1] - m, d.box[2] + m, d.box[3] + m];
			const s = showBox === false ? Math.min(2.4, width / (x1 - x0)) : Math.min(4, width / (x1 - x0), (win.small ? Math.min(150, innerHeight * .2) : win.medium ? Math.min(230, innerHeight * .27) : Math.min(320, innerHeight * .4)) / (y1 - y0));
			// the window as wide as the part shown, centred (nothing beside it: with the box shown not even the headword)
			const w = Math.round((x1 - x0) * s), h = Math.round((y1 - y0) * s);
			win.style.height = `${h}px`;
			win.style.width = `${w}px`;
			if (image && (cv.dataset.w !== String(w) || cv.dataset.h !== String(h))) {
				cv.dataset.w = w; cv.dataset.h = h;
				win.blank = !cut(cv, image, d, x0, y0, x1, y1, w, h);
				wait.hidden = !win.blank; frame.hidden = win.blank;
				if (win.blank) wait.textContent = T('The scan cannot be shown on this device. Please skip this place.', 'Không hiển thị được bản quét trên thiết bị này. Vui lòng bỏ qua chỗ này.');
				if (win.onblank) win.onblank(win.blank);
			}
			// the box hidden: grown by a quarter of its width on every side (a box is often a little off the character), blurred
			const g = showBox === false ? (d.box[2] - d.box[0]) * .25 : 0;
			Object.assign(frame.style, { left: `${(d.box[0] - g - x0) * s}px`, top: `${(d.box[1] - g - y0) * s}px`, width: `${(d.box[2] - d.box[0] + 2 * g) * s}px`, height: `${(d.box[3] - d.box[1] + 2 * g) * s}px` });
			frame.style.setProperty('--crv-blur', `${Math.round((d.box[2] - d.box[0]) * s * .18)}px`);
		};
		const cv = el('canvas'), frame = el('div', { className: showBox === false ? 'crv-frame mask' : 'crv-frame' });
		const wait = el('div', { className: 'crv-wait', textContent: T('The scan could not be loaded. Please skip this place.', 'Không tải được bản quét. Vui lòng bỏ qua chỗ này.') });
		wait.hidden = !!image; frame.hidden = !image;
		win.blank = !image;
		win.classList.add('veil');
		win.reveal = () => win.classList.remove('veil');
		win.append(cv, frame, wait);
		requestAnimationFrame(place);
		win.place = place;
		return win;
	}

	// data.pre = [[character, probability], …], the best first: what a machine read at this place; the first one under the claim, all of them after "Wrong"
	function preLine(pre) {
		const c = el('span', { className: 'cjk', lang: 'zh-Hant', textContent: pre[0][0] });
		if (isIds(pre[0][0])) { c.title = pre[0][0]; drawIds(c, pre[0][0]); }
		return el('div', { className: 'crv-pre' }, el('span', { textContent: T('The index says', 'Chỉ mục ghi') }), c, el('small', { textContent: `${Math.max(1, Math.round(pre[0][1] * 100))} %` }));
	}
	const GETA = '〓';
	function question(p, claim, qn, modern, pre, qnOpen) {   // qnOpen (data.qn_open): the reading is only expected, nobody checked it
		// an empty claim: the frame holds no character according to the transcription
		if (!claim) return el('div', { className: 'crv-q' }, el('p', { textContent: T('Is there no character in the frame?', 'Trong khung không có chữ nào?') }));
		const label = open => open ? T('Expected reading, not checked', 'Âm đọc dự kiến, chưa kiểm tra') : T('Confirmed reading', 'Âm đọc đã xác nhận');
		// 〓: the character is not known, there is nothing to confirm; the field is open at once (card)
		if (claim === GETA) return el('div', { className: 'crv-q' }, el('p', { textContent: T('Which character is in the frame?', 'Chữ trong khung là chữ nào?') }),
			qn ? el('div', { className: 'crv-claimrow' }, el('span', { className: 'crv-qn', lang: 'vi', textContent: qn + (qnOpen ? ' ?' : ''), title: label(qnOpen) })) : '');
		const q = T(p.question_en, p.question_vi), [a, b] = q.split('{claim}');
		// the sentence with "…" in the place of the claim, the claim itself large below it (an IDS drawn)
		const c = el('span', { className: `crv-claim${p.claim_kind === 'cjk' ? ' cjk' : ''}`, textContent: claim, lang: p.claim_kind === 'cjk' ? 'zh-Hant' : 'vi' });
		if (isIds(claim)) { c.title = claim; drawIds(c, claim); }
		// the reading confirmed for this place (the transcription's own checked reading) beside the character
		const row = qn ? el('div', { className: 'crv-claimrow' }, c, el('span', { className: 'crv-qn', lang: 'vi', textContent: qn + (qnOpen ? ' ?' : ''), title: label(qnOpen) }),
			modern ? el('span', { className: 'crv-qn', lang: 'vi', textContent: `(${modern})`, title: T('Modern spelling', 'Chính tả hiện nay') }) : null) : c;
		return el('div', { className: 'crv-q' }, el('p', { textContent: a + '…' + (b ?? '') }), row, pre && pre.length ? preLine(pre) : '');
	}

	// the original page: a link to the reader on the page of the place (data.ref = { item, page }; reader/texts.json says which canvas the page is)
	let readerTexts = null;
	const readerIndex = () => readerTexts ||= fetch(SITE + 'chunom/reader/texts.json').then(r => r.json()).then(j => j.texts || []).catch(() => []);
	// the address of a page of a work in the reader, the place marked: item = the item of the work (data.ref.item), page = data.ref.page, key = "page@x0,y0,x1,y1"
	// (the box in ten-thousandths); null when the reader does not know the item
	function readerUrl(item, page, key) {
		if (!item || page == null) return Promise.resolve(null);
		const m = /@(\d+),(\d+),/.exec(key || ''), t0 = m ? `${m[1]},${m[2]}` : '';
		return readerIndex().then(list => {
			const e = list.find(x => x.copies && x.copies[item] != null);
			return e ? `${SITE}chunom/reader/?work=${encodeURIComponent(e.work)}&item=${encodeURIComponent(item)}#p=${+page + e.copies[item]}${t0 ? '&t=' + t0 : ''}` : null;
		});
	}
	// the place in the reader, marked there; stays hidden when the reader does not have the text
	function placeInReader(ref, key) {
		if (!ref) return '';
		const a = el('a', { className: 'crv-link', target: '_blank', rel: 'noopener', hidden: true, textContent: T('Reader', 'Trình đọc') });
		readerUrl(ref.item, ref.page, key).then(href => { if (href) { a.href = href; a.hidden = false; } });
		return a;
	}
	function pageLink(d, key) {
		const ref = d.ref;
		// data.at = { verse, pos, page, scan: '<work>/<item>' of the catalogue }: where one is and what is left; the page number leads to the scan
		if (d.at) {
			const p = state.project, [work, item] = d.at.scan.split('/'), left = Math.max(1, p.items - p.mine);
			return el('div', { className: 'crv-at' }, el('span', { textContent: T('Verse ', 'Câu ') + d.at.verse + T(', character ', ', chữ ') + d.at.pos }),
				el('a', { className: 'crv-link', target: '_blank', rel: 'noopener', href: `${SITE}chunom/catalog/view.html?work=${encodeURIComponent(work)}&item=${encodeURIComponent(item)}#p=${d.at.page}`, textContent: T('Page ', 'Trang ') + d.at.page }),
				placeInReader(ref, key), el('span', { textContent: T('left: ', 'còn: ') + left }));
		}
		if (!ref || !ref.item || ref.page == null) return '';
		const a = el('a', { className: 'crv-link crv-page', target: '_blank', rel: 'noopener', hidden: true, title: T('Open this page in the reader', 'Mở trang này trong trình đọc') },
			el('i', { className: 'bi bi-box-arrow-up-right me-1', ariaHidden: 'true' }), el('span', { textContent: T('Original page', 'Trang gốc') + ' (' + T('p. ', 'tr. ') + ref.page + ')' }));
		readerUrl(ref.item, ref.page, key).then(href => { if (href) { a.href = href; a.hidden = false; } });
		return a;
	}

	const REVEAL = 500;   // ms between the question with its buttons and the scan
	function card(image) {
		const s = state, p = s.project, d = s.item.data, it = s.item;
		const win = windowOf(d, p.show_box, image);
		win.medium = d.claim === GETA;   // room for the field below
		const b = (cls, icon, en, vi, v) => {
			const btn = el('button', { type: 'button', className: `crv-v ${cls}` }, el('i', { className: `sign bi ${icon}`, ariaHidden: 'true' }), el('span', { textContent: T(en, vi) }));
			btn.addEventListener('click', () => answer(v));
			return btn;
		};
		const geta = d.claim === GETA && p.correction && !p.fields, unsure = b('unsure', 'bi-eye-slash', 'Unreadable', 'Không đọc được', 0);
		s.btns = el('div', { className: 'crv-btns' }, ...(geta ? [unsure] : [b('wrong', 'bi-x-lg', 'Wrong', 'Sai', -1), unsure, b('ok', 'bi-check-lg', 'Correct', 'Đúng', 1)]));
		// the field switched off: a line under the buttons offers it again
		let offer = null;
		if (p.correction && !geta && getFix() === 'no') {
			const yes = el('button', { type: 'button', className: 'crv-link crv-offer-yes', textContent: T('Yes', 'Có') });
			yes.addEventListener('click', () => { setFix('yes'); offer.remove(); });
			offer = el('div', { className: 'crv-offer' }, el('span', { textContent: T('Enter a correction after Wrong?', 'Nhập chữ đúng sau khi chọn Sai?') }), yes);
		}
		s.msg = msg();
		const finish = el('button', { type: 'button', className: 'crv-link', textContent: T('Finish', 'Kết thúc') });
		finish.addEventListener('click', () => thanks());
		const projects_ = el('button', { type: 'button', className: 'crv-link', textContent: T('Other projects', 'Dự án khác') });
		projects_.addEventListener('click', toProjects);
		const skip = el('button', { type: 'button', className: 'btn btn-secondary btn-sm px-5', textContent: T('Skip', 'Bỏ qua') });
		skip.addEventListener('click', () => skipItem());
		// Undo: the place answered last comes back; the new answer replaces the old one (review_vote replaces a vote); up to UNDO places back
		const undo = el('button', { type: 'button', className: 'crv-link crv-undo', disabled: !s.hist.length },
			el('i', { className: 'bi bi-arrow-counterclockwise', ariaHidden: 'true' }), el('span', { textContent: T('Undo', 'Hoàn tác') }));
		undo.addEventListener('click', undoLast);
		// a project with three fields: the character may be right, the usual form or the reading not
		let more = null;
		if (p.fields) {
			more = el('button', { type: 'button', className: 'crv-link crv-more', textContent: T('Enter the usual form or change the reading', 'Nhập chữ thông dụng hoặc sửa âm đọc') });
			more.addEventListener('click', () => { if (!s.busy && !win.blank) { s.clickAt = performance.now(); askThree(d.claim); } });
		}
		s.more = more; body.classList.remove('crv-typing');
		const note = d.note ? el('p', { className: 'crv-note', textContent: T(d.note.en, d.note.vi || d.note.en) }) : '';
		body.replaceChildren(question(p, d.claim, d.qn, d.qn_modern, d.pre_rest ? null : d.pre, d.qn_open), win, pageLink(d, it.item), note, s.btns, offer ?? '', more ?? '', el('div', { className: 'crv-skipline' }, undo, skip, el('span')), s.msg, el('div', { className: 'crv-foot' }, projects_, finish));
		s.win = win;
		if (geta) askFix(true);
		// nothing to see (not loaded, or the device could not draw it): the answers greyed out, Skip stays
		const grey = blank => { s.btns.querySelectorAll('button').forEach(b => { b.disabled = blank || s.busy; }); if (s.btns.sync) s.btns.sync(); };
		win.onblank = grey; grey(win.blank);
		showProgress();
		// the times of the answer: from the moment the scan is shown (negative: answered before it was there; null: the scan could not be loaded)
		s.cardAt = performance.now(); s.shownAt = null; s.clickAt = null;
		setTimeout(() => { if (state === s && s.item === it) { win.reveal(); if (!win.blank) s.shownAt = performance.now(); } }, REVEAL);
	}

	async function answer(v, correction, extra) {
		const s = state;
		if (!s || s.busy || !s.item || (s.win && s.win.blank)) return;
		if (correction === undefined) s.clickAt = performance.now();   // a correction keeps the time of its click on "wrong"
		if (v === -1 && s.project.fields && correction === undefined) { askThree(''); return; }
		if (v === -1 && s.project.correction && correction === undefined) {   // the optional correction: asked once, then as chosen
			const f = getFix();
			if (f === 'yes') { askFix(); return; }
			if (f !== 'no') { askWhether(); return; }
			correction = null;
		}
		const at = s.clickAt ?? performance.now();
		const ms = s.shownAt != null && at >= s.shownAt ? Math.round(at - s.shownAt) : s.shownAt == null && s.item && at - s.cardAt < REVEAL ? -Math.max(1, Math.round(REVEAL - (at - s.cardAt))) : null;
		s.item.last = s.project.fields && (extra || correction) ? { glyph: correction || s.item.data.claim, modern: extra?.modern || '', qn: extra?.qn || s.item.data.qn } : null;   // for Undo, and when the answer could not be saved
		s.busy = true;
		fly(v);
		s.btns.querySelectorAll('button').forEach(b => b.disabled = true);
		try {
			const r = await rpc(s.project.fields ? 'review_vote_full' : 'review_vote', { p_project: s.project.id, p_item: s.item.item, p_verdict: v, p_correction: correction ?? null, p_ms: ms, p_anon: !!correction && (getAnon() || !myName),
				...(s.project.fields ? { p_modern: extra?.modern || null, p_qn: extra?.qn || null } : {}) });
			s.project.mine = r.mine;
		} catch (e) {
			s.busy = false;
			s.btns.querySelectorAll('button').forEach(b => b.disabled = false); if (s.btns.sync) s.btns.sync();
			s.msg.textContent = T('Not saved: ', 'Chưa lưu: ') + (e.code === '42501' ? T('please sign in again.', 'vui lòng đăng nhập lại.') : e.message);
			return;
		}
		s.busy = false;
		s.n++; s[v === 1 ? 'ok' : v === -1 ? 'wrong' : 'unsure']++;
		s.hist.push({ item: s.item, v }); if (s.hist.length > UNDO) s.hist.shift();   // for Undo
		count.textContent = progress(); count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump');
		showProgress();
		nextItem();
	}

	// a "+1" that flies up from the button of the answer (in its colour)
	function fly(v) {
		const s = state, btn = s && s.btns && s.btns.querySelector(v === 1 ? '.ok' : v === -1 ? '.wrong' : '.unsure');
		if (!btn || !dlg || !btn.offsetParent) return;   // hidden while a correction is typed
		const box = dlg.firstChild.getBoundingClientRect(), r = btn.getBoundingClientRect();
		const plus = el('span', { className: 'crv-plus', textContent: '+1', ariaHidden: 'true' });
		plus.style.left = `${r.left + r.width / 2 - box.left}px`; plus.style.top = `${r.top - box.top}px`;   // from the top edge of the button
		plus.style.setProperty('--c', v === 1 ? '#2f9e44' : v === -1 ? '#e03131' : '#868e96');
		dlg.firstChild.append(plus);
		setTimeout(() => plus.remove(), 900);
	}

	// the × of the box after "Wrong" (a click on "Wrong" by mistake): the box goes, the three answers are back, nothing is stored
	function cancelFix(box) {
		const s = state;
		const x = el('button', { type: 'button', className: 'crv-back', title: T('Back to the answers', 'Quay lại các câu trả lời'), ariaLabel: T('Back to the answers', 'Quay lại các câu trả lời') }, el('i', { className: 'bi bi-x-lg', ariaHidden: 'true' }));
		x.addEventListener('click', () => { document.activeElement?.blur(); box.remove(); s.fixing = false; s.clickAt = null; s.btns.hidden = false; if (s.more) { s.more.hidden = false; small(false); } });
		box.prepend(x);
	}

	// the question after the first "Wrong": Yes shows the field (and keeps it), No sends "Wrong" (and keeps that)
	function askWhether() {
		const s = state;
		if (s.fixing) return;
		s.fixing = true;
		const yes = el('button', { type: 'button', className: 'crv-b main crv-ask-yes', textContent: T('Yes', 'Có') });
		const no = el('button', { type: 'button', className: 'crv-b quiet crv-ask-no', textContent: T('No', 'Không') });
		const box = el('div', { className: 'crv-fix crv-ask' },
			el('p', { textContent: T('Do you want to enter a correction?', 'Bạn có muốn nhập chữ đúng không?') }),
			el('label', { textContent: T('You can change this later.', 'Bạn có thể đổi lại sau.') }),
			el('div', { className: 'crv-row' }, no, yes));
		yes.addEventListener('click', () => { setFix('yes'); box.remove(); s.fixing = false; askFix(); });
		no.addEventListener('click', () => { setFix('no'); box.remove(); s.fixing = false; s.btns.hidden = false; answer(-1, null); });
		s.btns.hidden = true;
		cancelFix(box);
		s.btns.after(box);
		yes.focus();
	}

	// the field of the correction (optional): Save with the value, Continue without it, Hide the input field (from then on "Wrong" counts at once)
	// geta: the character is not known (〓): the field is part of the card, without the keyboard opening by itself, and the only answer beside it is Unreadable
	function askFix(geta) {
		const s = state, p = s.project;
		if (s.fixing) return;
		s.fixing = true;
		const cjk = p.claim_kind === 'cjk';
		const input = el('input', { type: 'text', className: cjk ? 'cjk' : '', autocomplete: 'off', spellcheck: false, autocapitalize: 'off', maxLength: 100, lang: cjk ? '' : 'vi' });
		const prev = el('span', { className: 'crv-prev' });
		const save = el('button', { type: 'button', className: 'crv-b wrong crv-save', textContent: T('Save', 'Lưu'), disabled: true });
		const without = el('button', { type: 'button', className: 'crv-b quiet crv-without', textContent: T('Continue without', 'Tiếp tục không nhập') });
		const hide = el('button', { type: 'button', className: 'crv-link crv-hide', textContent: T('Hide the input field', 'Ẩn ô nhập') });
		const as = el('div', { className: 'crv-as' });
		const link = (en, vi, f) => { const b = el('button', { type: 'button', className: 'crv-link', textContent: T(en, vi) }); b.addEventListener('click', f); return b; };
		const drawAs = () => {
			const anon = getAnon() || !myName;
			const rename = link(myName ? 'Change user name' : 'Choose a user name', myName ? 'Đổi tên người dùng' : 'Chọn tên người dùng', async () => {
				const n = await QattLogin.chooseName(sp, { current: myName || '' });
				if (n) { myName = n; setAnon(false); }
				drawAs();
			});
			const toggle = myName ? link(getAnon() ? 'Post with my name' : 'Post anonymously', getAnon() ? 'Gửi với tên của tôi' : 'Gửi ẩn danh', () => { setAnon(!getAnon()); drawAs(); }) : null;
			as.replaceChildren(anon ? el('span', { textContent: T('Posted anonymously.', 'Gửi ẩn danh.') }) : el('span', {}, T('Post as ', 'Gửi với tên '), el('b', { textContent: myName })),
				el('span', { className: 'links' }, rename, toggle));
		};
		drawAs();
		nameOf().then(() => { if (as.isConnected) drawAs(); });
		// the caller's own earlier corrections for this word (review_my_corrections): a click fills the field, Save stores it
		const mine = el('div', { className: 'crv-mine', hidden: true });
		const read = el('div', { className: 'crv-mine crv-read', hidden: true });   // what the machine read (data.pre)
		const box = el('div', { className: 'crv-fix' }, read, mine,
			el('label', { textContent: cjk ? T('What is the right character? (a character or an IDS)', 'Chữ đúng là chữ nào? (một chữ hoặc IDS)') : T('How is it written? (Telex: aa → â, ow → ơ, s → sắc)', 'Viết thế nào? (Telex: aa → â, ow → ơ, s → sắc)') }),
			el('div', { className: 'crv-in-row' }, input, prev), p.owner_only ? '' : as, el('div', { className: 'crv-row' }, geta ? '' : without, save), geta ? '' : hide);
		input.addEventListener('input', () => {
			const v = input.value.trim(); save.disabled = !v; prev.textContent = '';
			if (cjk && idsComplete(v)) drawIds(prev, v, true).then(() => { if (input.value.trim() !== v) prev.textContent = ''; });
		});
		input.addEventListener('keydown', e => { if (e.key === 'Enter' && input.value.trim() && !document.querySelector('.vietime:not([hidden])')) { e.preventDefault(); save.click(); } e.stopPropagation(); });
		const done = c => { if (geta) { s.clickAt = performance.now(); if (!s.busy) answer(-1, c); return; } box.remove(); s.fixing = false; s.btns.hidden = false; answer(-1, c); };
		save.addEventListener('click', () => { const v = input.value.trim(); if (v) done(cjk ? v : v.toLowerCase()); });
		without.addEventListener('click', () => done(null));
		hide.addEventListener('click', () => { setFix('no'); done(null); });
		if (geta) s.btns.before(box);
		else {
			s.btns.hidden = true;
			cancelFix(box);
			s.btns.after(box);
			input.focus();
		}
		const offerValues = (row, label, values) => {
			row.append(el('small', { textContent: label }), ...values.map(v => {
				const b = el('button', { type: 'button', textContent: v, title: v });
				// the input leaves: the candidate bar of ime.js would cover Save
				b.addEventListener('click', () => { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); input.blur(); save.focus(); });
				if (isIds(v)) { b.setAttribute('aria-label', v); drawIds(b, v, true); }
				return b;
			}));
			row.hidden = false;
		};
		const pre = (s.item.data.pre || []).map(x => x[0]).filter(v => v !== s.item.data.claim);
		if (pre.length) offerValues(read, T('The index says:', 'Chỉ mục ghi:'), pre);
		rpc('review_my_corrections', { p_project: p.id, p_item: s.item.item }).then(values => {
			if (box.isConnected && values && values.length) offerValues(mine, T('You entered for this word:', 'Bạn đã nhập cho chữ này:'), values);
		}, () => {});   // no suggestions: the field as before
		// Telex (and, for a character, the candidates and the IDS of ime.js) of the Chunom site
		(window.VietIme ? Promise.resolve() : load(SITE + 'chunom/js/ime.js')).then(() => until(() => window.VietIme))
			.then(ok => { if (ok && input.isConnected) new VietIme(input, cjk ? { candidates: true, defer: true, ids: true, idsResolve: true } : { candidates: false, defer: true }); }).catch(() => {});
	}

	const small = on => { body.classList.toggle('crv-typing', on); state.win.small = on; state.win.place(); };   // the scan smaller while the three fields are open
	// three fields (review_projects.fields): the printed form, the usual character it stands for (empty: the same), the reading. glyph: what the first field holds
	function askThree(glyph) {
		const s = state, d = s.item.data;
		if (s.fixing) return;
		s.fixing = true;
		const last = s.item.last;   // what was entered before an Undo
		const save = el('button', { type: 'button', className: 'crv-b main crv-save', textContent: T('Save', 'Lưu') });
		const field = (cls, en, vi, small, cjk, value) => {
			const input = el('input', { type: 'text', className: `${cls}${cjk ? ' cjk' : ''}`, value: value || '', autocomplete: 'off', spellcheck: false, autocapitalize: 'off', maxLength: cjk ? 100 : 20, lang: cjk ? '' : 'vi' });
			const prev = el('span', { className: 'crv-prev' }), offers = el('div', { className: 'crv-mine', hidden: true });
			const draw = () => {
				const v = input.value.trim(); prev.textContent = '';
				if (cjk && idsComplete(v)) drawIds(prev, v, true).then(() => { if (input.value.trim() !== v) prev.textContent = ''; });
			};
			input.addEventListener('input', () => { draw(); sync(); });
			input.addEventListener('keydown', e => { if (e.key === 'Enter' && !save.disabled && !document.querySelector('.vietime:not([hidden])')) { e.preventDefault(); save.click(); } e.stopPropagation(); });
			const offer = (label, values) => {
				offers.append(el('small', { textContent: label }), ...values.map(v => {
					const b = el('button', { type: 'button', textContent: v, title: v });
					b.addEventListener('click', () => { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); input.blur(); });
					if (isIds(v)) { b.setAttribute('aria-label', v); drawIds(b, v, true); }
					return b;
				}));
				offers.hidden = false;
			};
			const f = { input, draw, offer, cjk, box: el('div', { className: 'crv-f' }, el('label', {}, el('b', { textContent: T(en, vi) }), small ? el('small', { textContent: ' ' + small }) : ''), offers, el('div', { className: 'crv-in-row' }, input, prev)) };
			return f;
		};
		const shape = field('crv-in-shape', 'Printed form', 'Dạng chữ in', T('(a character or an IDS)', '(một chữ hoặc IDS)'), true, last ? last.glyph : glyph);
		const usual = field('crv-in-usual', 'Usual character', 'Chữ thông dụng', T('(empty: the same)', '(để trống: giống trên)'), true, last ? last.modern : d.modern);
		const read = field('crv-in-qn', 'Reading', 'Âm đọc', '', false, last ? last.qn : d.qn);
		// the character of the text is offered as the usual one; it is filled in by itself when the printed form is a known variant of it (data.forms) or the text
		// differs from the print on purpose (data.keep), until the field is touched
		let touched = !!(last && last.modern) || !!d.modern;
		usual.input.addEventListener('input', () => { touched = true; });
		const known = v => v !== d.claim && (d.keep || (d.forms || []).includes(v));
		const sync = () => {
			const v = shape.input.value.trim();
			if (!touched) { usual.input.value = v && known(v) ? d.claim : ''; usual.draw(); }
			save.disabled = !v || (!!d.qn && !read.input.value.trim());
		};
		const box = el('div', { className: 'crv-fix crv-three' }, shape.box, usual.box, read.box, el('div', { className: 'crv-row' }, save));
		save.addEventListener('click', () => {
			const g = shape.input.value.trim(), m = usual.input.value.trim(), q = read.input.value.trim().toLowerCase().normalize('NFC');
			box.remove(); s.fixing = false; s.btns.hidden = false;
			const same = g === d.claim;
			small(false);
			answer(same ? 1 : -1, same ? null : g, { modern: m && m !== g ? m : null, qn: q && q !== d.qn ? q : null });
		});
		s.btns.hidden = true; s.more.hidden = true;
		small(true);
		cancelFix(box);
		s.btns.after(box);
		const pre = (d.pre || []).map(x => x[0]).filter(v => v !== d.claim);
		if (pre.length) shape.offer(T('The index says:', 'Chỉ mục ghi:'), pre);
		if (d.claim && !NO_CHAR.has(d.claim)) usual.offer(T('In the text so far:', 'Trong văn bản hiện nay:'), [d.claim]);
		rpc('review_my_corrections', { p_project: s.project.id, p_item: s.item.item }).then(all => { const v = (all || []).filter(x => !pre.includes(x)); if (box.isConnected && v.length) shape.offer(T('You entered for this word:', 'Bạn đã nhập cho chữ này:'), v); }, () => {});
		shape.draw(); usual.draw(); sync();
		(glyph && !last ? usual : shape).input.focus();
		(window.VietIme ? Promise.resolve() : load(SITE + 'chunom/js/ime.js')).then(() => until(() => window.VietIme))
			.then(ok => { if (ok) for (const f of [shape, usual, read]) if (f.input.isConnected) new VietIme(f.input, f.cjk ? { candidates: true, defer: true, ids: true, idsResolve: true } : { candidates: false, defer: true }); }).catch(() => {});
	}
	const NO_CHAR = new Set(['〓', '□']);

	// "Other projects": the review page with all projects (every answer is already saved); on that page itself the popup just closes
	const REVIEW_PAGE = SITE + 'chunom/review/';
	function toProjects() {
		if (location.href.startsWith(REVIEW_PAGE)) { close(); return; }
		location.href = REVIEW_PAGE;
	}

	function thanks(empty) {
		const s = state;
		if (!s) { close(); return; }
		head(titleOf(s.project));
		const n = (v, en, vi) => el('div', {}, el('b', { textContent: v }), T(en, vi));
		const more = el('button', { type: 'button', className: 'crv-b main', textContent: T('Continue', 'Tiếp tục') });
		more.addEventListener('click', () => start(s.project, s.batch));
		const other = el('button', { type: 'button', className: 'crv-b quiet', textContent: T('Other projects', 'Dự án khác') });
		other.addEventListener('click', toProjects);
		const done = el('button', { type: 'button', className: 'crv-b quiet', textContent: T('Close', 'Đóng') });
		done.addEventListener('click', () => close());
		body.replaceChildren(el('div', { className: 'crv-thanks' },
			el('h3', { textContent: T('Thank you!', 'Cảm ơn bạn!') }),
			el('p', { textContent: empty ? T('You have checked every place of this project.', 'Bạn đã kiểm tra mọi chỗ của dự án này.')
				: s.n ? T('Your answers are saved. See you next time!', 'Câu trả lời của bạn đã được lưu. Hẹn gặp lại lần sau!') : T('See you next time!', 'Hẹn gặp lại lần sau!') }),
			s.n ? el('div', { className: 'sum' }, n(s.n, 'this time', 'lần này'), n(s.ok, 'correct', 'đúng'), n(s.wrong, 'wrong', 'sai'), n(s.unsure, 'unreadable', 'không đọc được'),
				n(s.project.mine, 'in all', 'tổng cộng')) : null,
			el('div', { className: 'crv-row' }, empty ? null : more, other, done)));
		s.item = null; s.next = null; s.queue = [];
	}

	// Skip: no answer; the place is not given again in this session
	// back to the place answered last (again and again, up to UNDO places): its answer no longer counts in this round; the place shown now and
	// the ones undone before come again after it, in their order
	const UNDO = 50;
	async function undoLast() {
		const s = state;
		if (!s || s.busy || !s.hist.length) return;
		const prev = s.hist.pop();
		s.n--; s[prev.v === 1 ? 'ok' : prev.v === -1 ? 'wrong' : 'unsure']--;
		count.textContent = progress();
		showProgress();
		if (s.item && s.item.item !== prev.item.item) s.queue.unshift(s.item);
		s.busy = true;
		// the answer is taken back at once (with its correction as a suggestion, unless others voted on it): leaving the place after Undo leaves no answer
		const back = rpc('review_unvote', { p_project: s.project.id, p_item: prev.item.item }).then(r => { if (r && typeof r.mine === 'number') s.project.mine = r.mine; }, () => {});
		const image = await preload(prev.item.data);
		await back;
		s.busy = false;
		if (state !== s) return;
		s.item = prev.item; s.fixing = false;
		card(image);
	}
	function skipItem() {
		const s = state;
		if (!s || !s.item || s.busy) return;
		const id = s.project.id;
		if (!skipped.has(id)) skipped.set(id, new Set());
		skipped.get(id).add(s.item.item);
		nextItem();
	}

	addEventListener('resize', () => { if (state && state.win && state.win.isConnected) state.win.place(); });

	// ---------- the progress of the projects on a page (the review page, a project's own page) ----------
	const BOARD_STYLE = `
.crb { --crb-muted: var(--muted, color-mix(in srgb, currentColor 62%, transparent)) }
.crb .project h2 { font-size: 1.15rem; margin: 0 }
/* the groups: one accordion, newest first, only the first open; the head shows the title and whether the group is running or finished */
.crb .group { margin: 0 0 1rem }
.crb .group[open] { margin-bottom: 2.2rem }
.crb .group > summary { display: flex; flex-wrap: wrap; align-items: baseline; gap: .2rem .9rem; list-style: none; cursor: pointer; margin: 0 }
.crb .group > summary::-webkit-details-marker { display: none }
.crb .group > summary .t { flex: 1 1 auto; font-family: Georgia, "Times New Roman", serif; font-size: 1.35rem }
.crb .group > summary .st { font-size: .88rem; color: var(--crb-muted); white-space: nowrap }
.crb .group > summary .st.live { color: var(--bs-success, #198754); font-weight: 600 }
.crb .group > summary::after { content: ""; align-self: center; width: .55rem; height: .55rem; margin: 0 .2rem 0 .2rem; border: solid currentColor; border-width: 0 2px 2px 0;
	transform: rotate(45deg) translateY(-25%); transition: transform .15s; opacity: .6 }
.crb .group[open] > summary::after { transform: rotate(-135deg) translateY(-25%) }
.crb .group[open] > summary { margin-bottom: 1rem }
/* a group is one panel: the head, then the cards of the group as sections of it (a hairline between them) */
.crb .group.card-box { padding: 0; overflow: hidden }
.crb .group > summary { padding: 1rem 1.3rem }
.crb .group[open] > summary { margin-bottom: 0 }
.crb .group > .gbody { padding: 0 1.3rem 1.3rem }
.crb .group .gbody > * { margin: 0 }
.crb .group .gbody :where(.card-box:not(.story)) { background: none; border-width: 0; box-shadow: none; border-radius: 0; padding: 0 }
.crb .group .gbody > * + * { margin-top: 1.2rem; padding-top: 1.2rem; border: 0 solid var(--crb-line, rgba(0, 0, 0, .1)); border-top-width: 1px }
.crb .group .gbody > .story { background: color-mix(in srgb, currentColor 4%, transparent); border-radius: .7rem; box-shadow: none; border: 0; margin-top: 1.2rem }
.crb .group .gbody > .story:hover { background: color-mix(in srgb, currentColor 7%, transparent) }
.crb .group .gbody > .story + *, .crb .group .gbody > * + .story, .crb .group .gbody > .res-hero + *, .crb .group .gbody > .prelim + *, .crb .group .gbody > .res-sum + * { border-top-width: 0 }
.crb .group .gbody > .story + *, .crb .group .gbody > .res-hero + *, .crb .group .gbody > .prelim + *, .crb .group .gbody > .res-sum + * { padding-top: 0 }
.crb .group .project > .fix-foot { margin: .8rem 0 0; border: 1px solid var(--crb-line, rgba(0, 0, 0, .1)); border-radius: .6rem }
.crb .group .gbody > .thanks-slot:empty { display: none }
.crb .group .thanks { margin: 0 }
/* the results of a finished group: a large button at the top; of a running one (owner) a small link */
.crb .res-hero { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .8rem 1.5rem; padding: 1rem 1.2rem; border-radius: .8rem;
	background: color-mix(in srgb, var(--accent, #a8362a) 9%, transparent); border: 1px solid color-mix(in srgb, var(--accent, #a8362a) 28%, transparent) }
.crb .res-hero .tx { flex: 1 1 14rem; min-width: 0 }
.crb .res-hero b { display: block; font-family: Georgia, "Times New Roman", serif; font-weight: 400; font-size: 1.25rem }
.crb .res-hero span { font-size: .9rem; color: var(--crb-muted) }
.crb .res-hero .btn { white-space: nowrap }
.crb .group .gbody > .res-hero { margin-top: .4rem; padding-top: 1rem; border: 1px solid color-mix(in srgb, var(--accent, #a8362a) 28%, transparent) }
.crb .prelim { text-align: right; font-size: .85rem }
.crb .g-links { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; padding: .8rem 0 .2rem }
.crb .g-links .arch { margin-left: auto }
@media (max-width: 480px) { .crb .g-links .btn { padding: .35rem .6rem; font-size: .85rem } }
.crb .show-arch { text-align: center; margin: 1.2rem 0 }
.crb .prelim a { color: var(--crb-muted); text-decoration: none; border-bottom: 1px dotted currentColor }
.crb .group .gbody > .prelim { margin-top: .8rem }
.crb .res-sum { display: grid; grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr)); gap: .6rem }
.crb .res-sum div { text-align: center }
.crb .res-sum b { display: block; font-family: Georgia, "Times New Roman", serif; font-weight: 400; font-size: 1.5rem; line-height: 1.15 }
.crb .res-sum span { font-size: .8rem; color: var(--crb-muted) }
.crb .group .gbody > .res-sum { border-top: 0; padding-top: 0; margin-top: 1rem }
.crb .project .head small { color: var(--crb-muted) }
.crb .project h3 { font-size: .8rem; font-weight: 600; text-transform: uppercase; letter-spacing: .06em; color: var(--crb-muted); margin: .7rem 0 .3rem }
.crb .card-box { margin: 0 0 1rem }
/* the state of every place: one stacked bar (the states exclude each other), 2px gaps between the parts */
.crb .stack { display: flex; gap: 2px; height: 1rem; border-radius: 4px; overflow: hidden; background: color-mix(in srgb, currentColor 9%, transparent) }
.crb .stack.thin { height: .6rem }
.crb .stack i { display: block; height: 100%; min-width: 0; background: var(--c); cursor: default }
.crb .stack i.open { background: transparent }
/* in progress: hatched in a light green (on the way to confirmed) */
.crb .stack i.progress { background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--bs-success, #198754) 30%, transparent) 0 3px, color-mix(in srgb, var(--bs-success, #198754) 12%, transparent) 3px 7px) }
.crb .legend { display: grid; grid-template-columns: 1fr; max-width: 24rem; gap: .15rem .9rem; margin-top: .45rem; font-size: .85rem }
.crb .legend div { display: flex; align-items: center; gap: .4rem; min-width: 0 }
.crb .legend .sw { flex: none; width: .8rem; height: .8rem; border-radius: 3px; background: var(--c) }
.crb .legend .sw.open { background: color-mix(in srgb, currentColor 9%, transparent) }
.crb .legend .sw.progress { background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--bs-success, #198754) 30%, transparent) 0 2px, color-mix(in srgb, var(--bs-success, #198754) 12%, transparent) 2px 4px) }
.crb .legend .l { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.crb .legend .n { font-variant-numeric: tabular-nums; color: var(--crb-muted) }
/* the card: the title with its line and the button side by side, the bar and the folded details below */
.crb .project { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "head go" "bar bar" "thanks thanks" "more more" "foot foot"; column-gap: 1rem; align-items: center }
.crb .project .head { grid-area: head; margin-bottom: .6rem; min-width: 0 }
.crb .project .go { grid-area: go; align-self: start }
.crb .project > .stack { grid-area: bar; margin-top: .2rem }
.crb .project > .more { grid-area: more }
.crb .project > .fix-foot { grid-area: foot; display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .8rem; margin: .8rem -1rem -1rem; padding: .6rem 1rem; border-top: 1px solid var(--crb-line, rgba(0, 0, 0, .1)); border-radius: 0 0 .7rem .7rem; background: rgba(0, 0, 0, .025) }
.crb .project > .fix-foot .note { font-size: .82rem; color: var(--crb-muted) }
.crb .project > .fix-foot.locked { opacity: .55 }   /* not opened yet: below 90 % decided */
.crb .project > .fix-foot.all-done { flex-direction: column; justify-content: center; text-align: center; gap: .2rem; padding: .9rem 1rem .8rem; color: var(--bs-success, #198754) }
.crb .project > .fix-foot.all-done .bi { font-size: 2.6rem; line-height: 1 }
.crb .project > .fix-foot.all-done p { margin: 0; font-size: .95rem }
.crb .project > .fix-foot.all-done .see { font-size: .88rem; color: inherit; margin-bottom: .35rem }
@media (max-width: 575.98px) { .crb .project > .fix-foot { flex-direction: column; justify-content: center; text-align: center } }   /* the phone: everything in the foot centred */
.crb .project .done-mark { display: inline-flex; align-items: center; gap: .4rem; color: var(--bs-success, #198754); font-weight: 600; font-size: 1.05rem; padding: .35rem .2rem }
.crb .project .done-mark .bi { font-size: 1.6rem; line-height: 1 }
.crb .project .done-mark.closed { color: var(--crb-muted) }
.crb.compact .project .done-mark { font-size: .95rem } .crb.compact .project .done-mark .bi { font-size: 1.25rem }
.crb .project > .done-line { grid-area: thanks; margin: .55rem 0 0; color: var(--bs-success, #198754); font-size: .92rem }
.crb .project .line .nw { white-space: nowrap }   /* each number with its word: wrapped as a whole */
/* compact (inside a box of another page): rows without a card of their own, no details, a smaller button */
.crb.compact .project { padding: .7rem 0; border-top: 1px solid color-mix(in srgb, currentColor 12%, transparent) }
.crb.compact .project:first-child { border-top: 0; padding-top: .2rem }
.crb.compact .project h2 { font-size: 1.02rem }
.crb.compact .project .head { margin-bottom: .45rem }
.crb.compact .project .go { font-size: .95rem; padding: .35rem 1.1rem }
.crb.compact .stack { height: .75rem }
@media (max-width: 575.98px) {   /* the button beside the text as on the desktop, smaller */
	.crb .project { column-gap: .6rem }
	.crb .project .go { font-size: .9rem !important; padding: .35rem .9rem !important }
	.crb .project .go:not(.done-mark) .bi { display: none }
}
.crb .more { margin-top: .6rem }
/* the numbers on the left, "▸ Details" on the right (the marker drawn before the word, not before the numbers) */
.crb .more summary { display: flex; justify-content: space-between; gap: 1rem; list-style: none; cursor: pointer; font-size: .85rem; color: var(--crb-muted) }
.crb .more summary::-webkit-details-marker { display: none }
.crb .more summary .lbl { white-space: nowrap }
.crb .more summary .lbl::before { content: ""; display: inline-block; margin-right: .4em; border-style: solid; border-width: .3em 0 .3em .5em; border-color: transparent transparent transparent currentColor; transition: transform .15s }
.crb .more[open] summary .lbl::before { transform: rotate(90deg) }
.crb-tip { position: fixed; z-index: 1080; pointer-events: none; padding: .25rem .55rem; border-radius: .4rem; background: #2b2118; color: #fff; font-size: .8rem; white-space: nowrap;
	box-shadow: 0 .2rem .6rem rgba(0, 0, 0, .25) }
.crb-tip[hidden] { display: none }
/* the card of a project's page (info of review_projects): a piece of a scan, a line, the title, a sentence, the link */
.crb .story { display: grid; grid-template-columns: 9.5rem minmax(0, 1fr); gap: 1rem; align-items: center; margin-top: 1.4rem; padding: .8rem;
	color: var(--bs-body-color); text-decoration: none; transition: transform .15s, box-shadow .15s }
.crb .story:hover, .crb .story:focus-visible { transform: translateY(-2px); color: var(--bs-body-color) }
.crb .story .scan { position: relative; overflow: hidden; border-radius: .45rem; background: #fff; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .08) }
.crb .story .scan img { position: absolute; max-width: none; filter: sepia(.25) }
.crb .story .scan .hit { position: absolute; border: 2px solid var(--accent, #a8362a); border-radius: .25rem }
.crb .story .scan .yr { position: absolute; right: .3rem; bottom: .25rem; font: italic .75rem Georgia, serif; color: #7b6c58; background: rgba(255, 255, 255, .85); padding: 0 .3rem; border-radius: .2rem }
.crb .story .kicker { font-size: .72rem; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; color: var(--accent, #a8362a) }
.crb .story h2 { font-family: Georgia, "Times New Roman", serif; font-weight: 400; font-size: 1.25rem; margin: .1rem 0 .3rem }
.crb .story p { margin: 0 0 .35rem; font-size: .9rem; line-height: 1.4; color: var(--bs-body-color) }
.crb .story .more-link { font-size: .88rem; font-weight: 600; color: var(--accent, #a8362a); white-space: nowrap }
.crb .story .more-link .bi { display: inline-block; transition: transform .15s }
.crb .story:hover .more-link .bi { transform: translateX(3px) }
@media (max-width: 575.98px) {
	.crb .story { grid-template-columns: 6.5rem minmax(0, 1fr); gap: .75rem }
	.crb .story h2 { font-size: 1.1rem }
	.crb .story p { font-size: .82rem }
}
/* the thanks: one bubble per helper (the first letter of the name), its size from the answers, packed around the largest; the own one ringed */
.crb .thanks { margin-top: 1.4rem; padding: 1rem 1.1rem 1.1rem }
.crb .thanks .kicker { font-size: .72rem; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; color: var(--accent, #a8362a) }
.crb .thanks h2 { font-family: Georgia, "Times New Roman", serif; font-weight: 400; font-size: 1.25rem; margin: .1rem 0 .6rem }
.crb .thanks .cloud { position: relative; margin: 0 auto }
.crb .thanks .h { position: absolute; display: flex; align-items: center; justify-content: center; border-radius: 50%; color: #fff; font-weight: 700; line-height: 1;
	background: var(--c); box-shadow: 0 .15rem .4rem rgba(60, 40, 20, .18); transform: translate(-50%, -50%) }
.crb .thanks .h.anon { background: color-mix(in srgb, currentColor 22%, transparent); color: inherit }
.crb .thanks .h.me { outline: 3px solid var(--accent, #a8362a); outline-offset: 2px; z-index: 1 }
.crb .thanks .foot { margin: .9rem 0 0; font-size: .9rem; color: var(--bs-body-color); text-align: center }
.crb .thanks .mine { display: block; font-weight: 700; color: var(--accent, #a8362a) }
.crb .thanks .mine .dot { display: inline-flex; align-items: center; justify-content: center; width: 1.4rem; height: 1.4rem; border-radius: 50%; background: var(--c); color: #fff;
	font-size: .75rem; vertical-align: -.25rem; outline: 2px solid var(--accent, #a8362a); outline-offset: 1px; margin-right: .3rem }
.crb .thanks .mine .dot.anon { background: color-mix(in srgb, currentColor 22%, transparent); color: inherit }`;
	// the states of a place, in the order of the bar (red and green apart; the colours of the answers of the popup, Bootstrap's where it has them)
	const STATES = [
		['confirmed', 'var(--bs-success, #198754)', 'Confirmed', 'Đã xác nhận', 'decided: "correct" given most', 'đã quyết: "đúng" được chọn nhiều nhất'],
		['fixed', '#1c7ed6', 'Done (editor)', 'Đã biên tập', 'checked and corrected by the editor', 'biên tập viên đã kiểm tra và sửa'],
		['wrong', 'var(--bs-danger, #dc3545)', 'Wrong', 'Sai', 'decided: "wrong" given most', 'đã quyết: "sai" được chọn nhiều nhất'],
		['disputed', '#8f8679', 'Disputed', 'Còn tranh cãi', 'enough answers, but a tie', 'đủ câu trả lời nhưng bằng nhau'],
		['unreadable', '#e67700', 'Unreadable', 'Không đọc được', 'decided: "unreadable" given most', 'đã quyết: "không đọc được" được chọn nhiều nhất'],
		['in_progress', '', 'In progress', 'Đang kiểm tra', 'answered, too few answers yet', 'đã có câu trả lời, chưa đủ số câu'],
		['open', '', 'Open', 'Chưa kiểm tra', 'no answer yet', 'chưa có câu trả lời']];
	// how many answers the places have: one hue, light to dark
	const DEPTH = ['0', '1', '2', '3', '4', '5+'];
	const depthColour = i => i === 0 ? '' : `color-mix(in srgb, #1c7ed6 ${20 + i * 16}%, transparent)`;
	const L = o => o ? T(o.en || '', o.vi || o.en || '') : '';   // { en, vi } of the info of a project

	/* ChunomReview.board(element, { projects, compact, info })
	   Without projects and compact (the review page): the groups of review_groups() as one accordion (newest first, the first open; in each its
	   projects, the card of its page and the thanks to its helpers; projects without a group are not shown).
	   projects: the ids to show (else all active ones; in a compact box the running ones); compact: rows for a box of another page (no details); info: false leaves out the cards of the
	   projects' pages (info.url of review_projects; one card per page, below its projects); thanks: false leaves out the thanks to the helpers (a cloud of
	   their first letters, review_helpers(); never in a compact box). Redrawn on langchange. */
	async function board(box, opts = {}) {
		if (!document.getElementById('crb-style')) document.head.append(el('style', { id: 'crb-style', textContent: BOARD_STYLE }));
		box.classList.add('crb');
		box.classList.toggle('compact', !!opts.compact);
		let tip = document.querySelector('.crb-tip');
		if (!tip) document.body.append(tip = el('div', { className: 'crb-tip', hidden: true }));
		const num = n => n.toLocaleString(document.documentElement.lang === 'vi' ? 'vi' : 'en');
		const show = (e, text) => { tip.textContent = text; tip.hidden = false; tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${e.clientY + 14}px`; };
		function segment(cls, colour, n, total, text) {
			const i = el('i', { className: cls });
			if (colour) i.style.setProperty('--c', colour);
			i.style.flex = `${n} 1 0`;
			const t = `${text}: ${num(n)} (${total ? (n / total * 100).toFixed(n && n / total < .01 ? 2 : 1) : 0} %)`;
			i.addEventListener('pointermove', e => show(e, t)); i.addEventListener('pointerleave', () => { tip.hidden = true; });
			return i;
		}
		function legendItem(cls, colour, label, n, total, title) {
			const sw = el('span', { className: `sw ${cls}` });
			if (colour) sw.style.setProperty('--c', colour);
			return el('div', { title }, sw, el('span', { className: 'l', textContent: label }), el('span', { className: 'n', textContent: `${num(n)}${total && n ? ` · ${(n / total * 100).toFixed(n / total < .01 ? 2 : 1)} %` : ''}` }));
		}

		// the whole page (no projects named, not compact): the groups (review_groups()) as one accordion; else the projects named, or the running
		// ones in a compact box
		const grouped = !opts.compact && !opts.projects;
		let list, prog, groups = null, helpers = null;
		try { [list, prog, groups, helpers] = await Promise.all([projects(), projectProgress(), grouped ? connect().then(() => rpc('review_groups', {})) : null,
			grouped || opts.compact || opts.thanks === false ? null : connect().then(() => rpc('review_helpers', {})).catch(() => null)]); }
		catch (e) { box.replaceChildren(el('p', { textContent: T('The projects could not be loaded.', 'Không tải được các dự án.') })); return; }
		if (opts.projects) list = opts.projects.map(id => list.find(p => p.id === id)).filter(Boolean);
		else if (opts.compact) list = list.filter(p => p.running !== false);
		const byId = new Map(prog.map(x => [x.id, x]));
		const opened = new Set();   // the projects whose details are open (kept when the language is switched)

		const finished_ = p => { const g = byId.get(p.id); return !!g && g.items > 0 && !g.in_progress && !g.open; };
		function project(p) {
			const g = byId.get(p.id) || { items: p.items, open: p.items, depth: [p.items, 0, 0, 0, 0, 0], answers: 0, helpers: 0 };
			const total = g.items;
			// a finished project (no place in progress or open): a check mark instead of the start button, and a line of thanks under the bar
			const finished = finished_(p);
			let start;
			if (finished) start = el('span', { className: 'go done-mark', title: T('Every place has been checked', 'Mọi chỗ đã được kiểm tra') }, el('span', { textContent: T('Review done', 'Đã kiểm tra xong') }));   // the check mark is in the foot
			else if (p.running === false) start = el('span', { className: 'go done-mark closed', textContent: T('Review closed', 'Đã đóng') });   // a finished group with places left: no Start
			else if (p.typed) start = el('a', { className: `btn btn-cinnabar btn-pill go${opts.compact ? '' : ' btn-lg px-4'}`, href: writePage(p) }, el('i', { className: 'bi bi-play-fill me-1' }), T('Start', 'Bắt đầu'));   // the input page
			else {
				start = el('button', { type: 'button', className: `btn btn-cinnabar btn-pill go${opts.compact ? '' : ' btn-lg px-4'}` }, el('i', { className: 'bi bi-play-fill me-1' }), T('Start', 'Bắt đầu'));
				start.addEventListener('click', () => open({ project: p.id }));
			}
			const shown = STATES.filter(([k]) => g[k]);
			const decided = (g.confirmed || 0) + (g.wrong || 0) + (g.unreadable || 0) + (g.disputed || 0) + (g.fixed || 0), answered = total - (g.open || 0);
			const pct = n => !total || !n ? '0 %' : n / total < .001 ? '< 0.1 %' : `${(n / total * 100).toFixed(n / total < .01 ? 1 : 0)} %`;
			let details = null;
			if (!opts.compact) {
				details = el('details', { className: 'more', open: opened.has(p.id) },
					el('summary', {},
						el('span', { className: 'sum', textContent: `${num(total)} ${T('places', 'chỗ')} · ${num(g.answers)} ${T('answers', 'câu trả lời')}` }),
						el('span', { className: 'lbl', textContent: T('Details', 'Chi tiết') })),
					el('div', { className: 'legend' }, ...STATES.map(([k, c, en, vi, den, dvi]) => legendItem(k === 'in_progress' ? 'progress' : k === 'open' ? 'open' : '', c, T(en, vi), g[k] || 0, total, T(den, dvi)))),
					el('h3', { textContent: T('Answers per place', 'Số câu trả lời mỗi chỗ') + ` (${T('decided from', 'quyết từ')} ${g.min_answers || 5})` }),
					el('div', { className: 'stack thin', role: 'img', ariaLabel: DEPTH.map((d, i) => `${d}: ${num(g.depth[i])}`).join(', ') },
						...DEPTH.map((d, i) => g.depth[i] ? segment(i ? '' : 'open', depthColour(i), g.depth[i], total, `${d} ${T(i === 1 ? 'answer' : 'answers', 'câu trả lời')}`) : null)),
					el('div', { className: 'legend' }, ...DEPTH.map((d, i) => legendItem(i ? '' : 'open', depthColour(i), `${d} ${T(i === 1 ? 'answer' : 'answers', 'câu trả lời')}`, g.depth[i], total))));
				details.addEventListener('toggle', () => { if (details.open) opened.add(p.id); else opened.delete(p.id); });
			}
			return el('section', { className: opts.compact ? 'project' : 'card-box project' },
				el('div', { className: 'head' },
					el('h2', { textContent: titleOf(p) }),
					el('small', { className: 'line' }, ...[`${pct(decided)} ${T('decided', 'đã quyết')}`, `${pct(answered)} ${T('answered', 'đã trả lời')}`, `${num(g.helpers)} ${T(g.helpers === 1 ? 'helper' : 'helpers', 'người giúp')}`]
						.flatMap((t, i) => [i ? ' · ' : null, el('span', { className: 'nw', textContent: t })]).filter(Boolean))),
				start,
				el('div', { className: 'stack', role: 'img', ariaLabel: shown.map(([k, , en, vi]) => `${T(en, vi)} ${num(g[k])}`).join(', ') },
					...shown.map(([k, c, en, vi, den, dvi]) => segment(k === 'in_progress' ? 'progress' : k === 'open' ? 'open' : '', c, g[k], total, `${T(en, vi)} (${T(den, dvi)})`))),
				details, opts.compact || p.typed ? null : fixFoot(p, total ? decided / total : 0, finished && !g.wrong && !g.disputed));
		}

		// the foot of a card: "Enter corrections" leads to the page of suggestions (/chunom/review/fixes/); locked (greyed out, the button off)
		// until 90 % of the places are decided
		function fixFoot(p, share, done) {
			// all decided and nothing left to correct: no button, a large check mark in the middle and the thanks under it
			if (done) return el('div', { className: 'fix-foot all-done' },
				el('p', { textContent: T('Finished. Thank you to everyone who helped!', 'Đã xong. Cảm ơn mọi người đã giúp!') }),
				el('a', { className: 'see', href: `/chunom/review/fixes/#${encodeURIComponent(p.id)}/done`, textContent: T('See the corrections', 'Xem các sửa lỗi') }),
				el('i', { className: 'bi bi-check-circle-fill' }));
			const open = share >= .9;
			const label = [el('i', { className: 'bi bi-pencil-square me-1' }), T('Enter corrections', 'Nhập sửa lỗi')];
			const go = open ? el('a', { className: 'btn btn-sm btn-pill btn-quiet', href: `/chunom/review/fixes/#${encodeURIComponent(p.id)}` }, ...label)
				: el('button', { type: 'button', className: 'btn btn-sm btn-pill btn-quiet', disabled: true }, ...label);
			return el('div', { className: `fix-foot${open ? '' : ' locked'}` }, go,
				el('span', { className: 'note', textContent: open ? T('Suggest the right value of the wrong places.', 'Đề xuất giá trị đúng cho những chỗ sai.')
					: T(`Opens when 90 % are decided (now ${Math.floor(share * 100)} %).`, `Mở khi đã quyết 90 % (hiện ${Math.floor(share * 100)} %).`) }));
		}

		// the card of a project's page: info = { url, image, size: [w, h], focus: [x0, y0, x1, y1], box: [x0, y0, x1, y1], badge, kicker, title, text, link }
		function story(info) {
			const kids = [];
			if (info.image && info.size && info.focus) {
				const [w, h] = info.size, [x0, y0, x1, y1] = info.focus, fw = x1 - x0, fh = y1 - y0, pc = v => `${v * 100}%`;
				const scan = el('div', { className: 'scan', ariaHidden: 'true' });
				scan.style.aspectRatio = `${fw} / ${fh}`;
				const img = el('img', { src: new URL(info.image, SITE).href, alt: '', loading: 'lazy' });
				Object.assign(img.style, { width: pc(w / fw), left: pc(-x0 / fw), top: pc(-y0 / fh) });
				scan.append(img);
				if (info.box) { const [a, b, c, d] = info.box, hit = el('span', { className: 'hit' }); Object.assign(hit.style, { left: pc((a - x0) / fw), top: pc((b - y0) / fh), width: pc((c - a) / fw), height: pc((d - b) / fh) }); scan.append(hit); }
				if (info.badge) scan.append(el('span', { className: 'yr', textContent: info.badge }));
				kids.push(scan);
			}
			kids.push(el('div', {},
				info.kicker ? el('div', { className: 'kicker', textContent: L(info.kicker) }) : null,
				el('h2', { textContent: L(info.title) }),
				info.text ? el('p', { textContent: L(info.text) }) : null,
				el('span', { className: 'more-link' }, el('span', { textContent: L(info.link) || T('Read more', 'Đọc thêm') }), ' ', el('i', { className: 'bi bi-arrow-right' }))));
			const url = new URL(info.url, SITE);   // only web addresses (the admins write info)
			const a = el('a', { className: 'card-box story', href: /^https?:$/.test(url.protocol) ? url.href : SITE }, ...kids);
			if (!info.image) a.style.gridTemplateColumns = '1fr';
			return a;
		}

		// the thanks (not in a compact box): review_helpers() = { helpers: [{ l, n, me }], answers }
		const PAL = ['#b5543c', '#4f7c6b', '#c08a2e', '#6b6aa8', '#3f7fa0', '#9a5b8a', '#7a8b3c'];
		function thanks(helpers) {
			const hs = helpers && helpers.helpers || [];
			if (!hs.length) return null;
			const cloud = el('div', { className: 'cloud' }), mine = hs.findIndex(h => h.me);
			const foot = el('p', { className: 'foot' });
			if (mine >= 0) {
				const h = hs[mine];
				foot.append(el('span', { className: 'mine' }, el('span', { className: `dot${h.l ? '' : ' anon'}`, style: `--c:${PAL[mine % PAL.length]}`, textContent: h.l || '•' }),
					T(`You: ${num(h.n)} ${h.n === 1 ? 'answer' : 'answers'}, thank you!`, `Bạn: ${num(h.n)} câu trả lời, cảm ơn bạn!`)));
			}
			foot.append(T(`${num(helpers.answers)} answers in all.`, `Tổng cộng ${num(helpers.answers)} câu trả lời.`));
			const card = el('section', { className: 'card-box thanks' },
				el('div', { className: 'kicker', textContent: T('Thank you', 'Cảm ơn') }),
				el('h2', { textContent: hs.length === 1 ? T('1 helper has checked the dictionaries so far', 'Đã có 1 người giúp kiểm tra các từ điển')
					: T(`${num(hs.length)} helpers have checked the dictionaries so far`, `Đã có ${num(hs.length)} người giúp kiểm tra các từ điển`) }),
				cloud, foot);
			// the layout: the bubbles by size, each at the first free place on a spiral around the centre (wider than high), then fitted to the width;
			// the diameter half and half: the area in proportion to the answers (5rem × √(answers / most answers), at least 1.4rem) and a gentler
			// scale (1.5rem + 2.4rem × (answers / most answers)^0.4): the most active stand out, the others stay visible. The same numbers give the same picture.
			const place = () => {
				const W = cloud.clientWidth; if (!W) return;
				const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, max = Math.max(...hs.map(h => h.n), 1), gap = 4, done = [];
				for (const [i, h] of hs.entries()) {
					const f = h.n / max, r = (.5 * Math.max(1.4, 5 * Math.sqrt(f)) + .5 * (1.5 + 2.4 * Math.pow(f, .4))) * rem / 2;
					for (let t = 0; t < 400; t += .05) {
						const x = Math.cos(t) * 3 * t * 1.6, y = Math.sin(t) * 3 * t;
						if (done.every(p => Math.hypot(p.x - x, p.y - y) >= p.r + r + gap)) { done.push({ i, h, r, x, y }); break; }
					}
				}
				const x0 = Math.min(...done.map(p => p.x - p.r)), x1 = Math.max(...done.map(p => p.x + p.r)), y0 = Math.min(...done.map(p => p.y - p.r)), y1 = Math.max(...done.map(p => p.y + p.r));
				const k = Math.min(1, (W - 8) / (x1 - x0)), ox = (W - (x1 - x0) * k) / 2;
				cloud.style.height = `${(y1 - y0) * k + 8}px`;
				cloud.replaceChildren(...done.map(({ i, h, r, x, y }) => el('span', { className: `h${h.l ? '' : ' anon'}${h.me ? ' me' : ''}`, textContent: h.l || '•',
					style: `--c:${PAL[i % PAL.length]};left:${ox + (x - x0) * k}px;top:${4 + (y - y0) * k}px;width:${2 * r * k}px;height:${2 * r * k}px;font-size:${Math.max(11, r * k * .84)}px` })));
			};
			requestAnimationFrame(place);
			let w = 0;
			new ResizeObserver(() => { if (cloud.clientWidth !== w) { w = cloud.clientWidth; place(); } }).observe(cloud);
			return card;
		}

		// a group: its projects, the card of its page (info of review_groups) and the thanks to the helpers of its projects (review_helpers(group),
		// loaded when the group is first opened)
		// archived groups (archived_on) are left out until one asks for them; #<group> in the address opens that group, archived or not
		const asked = grouped ? decodeURIComponent(location.hash.slice(1)) : '', askedGroup = (groups || []).find(g => g.id === asked);
		let showArchived = !!(askedGroup && askedGroup.archived_on);
		const firstOpen = askedGroup || (groups || []).find(g => !g.archived_on);
		const openGroups = new Set(firstOpen ? [firstOpen.id] : []), helpersOf = new Map();
		// from a group to its text: the reader (reader/texts.json: by the item or by the copy of the catalogue) and the Bookshelf; the owner also puts it into the archive
		function groupLinks(gr, owner) {
			const row = el('div', { className: 'g-links' }), link = (href, icon, en, vi) => el('a', { className: 'btn btn-sm btn-pill btn-quiet', href }, el('i', { className: `bi ${icon} me-1`, ariaHidden: 'true' }), T(en, vi));
			for (const x of gr.texts || []) {
				const slot = el('span', { hidden: true });
				row.append(slot);
				readerIndex().then(list => {
					const e = list.find(t => t.copies && t.copies[x.item] != null) || (x.scan && list.find(t => t.copies && t.copies[x.scan] != null));
					if (e) slot.replaceWith(link(`${SITE}chunom/reader/?work=${encodeURIComponent(e.work)}&item=${encodeURIComponent(e.copies[x.item] != null ? x.item : x.scan)}`, 'bi-book', 'Reader', 'Trình đọc')); else slot.remove();
				});
				if (x.shelf != null) row.append(link(`${SITE}chunom/shelf/?w=${x.shelf}`, 'bi-bookshelf', 'Bookshelf', 'Tủ sách'));
			}
			if (owner) {
				const b = el('button', { type: 'button', className: 'btn btn-sm btn-pill btn-quiet arch' }, el('i', { className: `bi ${gr.archived_on ? 'bi-arrow-counterclockwise' : 'bi-archive'} me-1`, ariaHidden: 'true' }),
					gr.archived_on ? T('Take out of the archive', 'Đưa ra khỏi lưu trữ') : T('Archive', 'Lưu trữ'));
				b.addEventListener('click', async () => {
					b.disabled = true;
					try {
						gr.archived_on = await rpc('review_archive', { p_group: gr.id, p_on: !gr.archived_on });
						list = await rpc('review_projects', {});
						draw();
					} catch (e) { b.disabled = false; b.title = e.message; b.classList.add('text-danger'); }
				});
				row.append(b);
			}
			return row.childNodes.length ? row : null;
		}
		function group(gr) {
			const d = el('details', { className: 'group card-box', open: openGroups.has(gr.id) });
			d.dataset.id = gr.id;
			const state = gr.archived_on ? el('span', { className: 'st', textContent: T(`Archived ${gr.archived_on}`, `Đã lưu trữ ${gr.archived_on}`) })
				: gr.finished_on ? el('span', { className: 'st', textContent: T(`Finished ${gr.finished_on}`, `Đã xong ${gr.finished_on}`) })
				: el('span', { className: 'st live', textContent: T(`Running since ${gr.started_on}`, `Đang chạy từ ${gr.started_on}`) });
			const ps = gr.projects.map(id => list.find(p => p.id === id)).filter(Boolean);
			const slot = el('div', { className: 'thanks-slot' });
			const fill = () => slot.replaceChildren(...[opts.thanks === false ? null : thanks(helpersOf.get(gr.id))].filter(Boolean));
			const load = () => {
				if (helpersOf.has(gr.id) || opts.thanks === false || (gr.finished_on && gr.adopted)) return;
				helpersOf.set(gr.id, null);
				connect().then(() => rpc('review_helpers', { p_group: gr.id })).then(h => { helpersOf.set(gr.id, h); fill(); }, () => {});
			};
			// the results page: a finished group has a large button at the top; the owner also sees a small link while it runs (the preview)
			const owner = (() => { try { return JSON.parse(localStorage.getItem('sb-kfgqhhmdzboszpwsqkxt-auth-token'))?.user?.app_metadata?.is_owner === true; } catch { return false; } })();
			const href = `${SITE}chunom/review/results/?g=${encodeURIComponent(gr.id)}`;
			const adopted = !!gr.finished_on && !!gr.adopted;   // the review is in the sources: the results are the centre, the rest is a short summary
			const sumSlot = adopted ? el('div', { className: 'res-sum' }) : null;
			if (adopted) connect().then(() => rpc('review_group_results', { p_group: gr.id })).then(r => {
				const hs = (r.helpers || []).length, places = (r.projects || []).reduce((a, q) => a + q.items, 0), f = r.found || {};
				const tile = (n, en, vi) => el('div', {}, el('b', { textContent: num(n) }), el('span', { textContent: T(en, vi) }));
				sumSlot.replaceChildren(tile(hs, 'helpers', 'người giúp'), tile(places, 'places', 'chỗ'), tile(r.answers, 'answers', 'câu trả lời'),
					...(f.pairs ? [tile(f.n_chars, 'new characters', 'chữ mới'), tile(f.n_readings, 'new readings', 'âm đọc mới')] : []));
			}).catch(() => sumSlot.remove());
			const top = gr.finished_on && opts.compact !== true
				? el('div', { className: 'res-hero' },
					el('div', { className: 'tx' }, el('b', { textContent: T('The review is finished', 'Đợt kiểm tra đã xong') }),
						el('span', { textContent: adopted ? T('See what the helpers brought to the dictionary.', 'Xem người giúp đã mang lại gì cho từ điển.') : T('See what the helpers decided.', 'Xem người giúp đã quyết định gì.') })),
					el('a', { className: 'btn btn-cinnabar btn-pill btn-lg px-4', href }, el('i', { className: 'bi bi-bar-chart-line me-2', ariaHidden: 'true' }), T('Results', 'Kết quả')))
				: owner && opts.compact !== true
					? el('p', { className: 'prelim' }, el('a', { href }, el('i', { className: 'bi bi-bar-chart-line me-1', ariaHidden: 'true' }), T('Preliminary results', 'Kết quả tạm thời'))) : null;
			const body = el('div', { className: 'gbody' }, top, sumSlot, groupLinks(gr, owner),
				...(adopted ? [] : ps.filter(p => !finished_(p)).concat(ps.filter(finished_)).map(project)),   // the finished projects after the open ones
				gr.info && gr.info.url && opts.info !== false ? story(gr.info) : null, adopted ? null : slot);
			fill();
			d.append(el('summary', {}, el('span', { className: 't', textContent: T(gr.title_en, gr.title_vi) }), state), body);
			d.addEventListener('toggle', () => { if (d.open) { openGroups.add(gr.id); load(); } else openGroups.delete(gr.id); });
			if (d.open) load();
			return d;
		}

		const draw = () => {
			if (grouped) {
				const put = groups.filter(g => g.archived_on), rest = groups.filter(g => !g.archived_on), kids = rest.map(group);
				if (!put.length) showArchived = false;
				if (put.length) {
					const b = el('button', { type: 'button', className: 'btn btn-sm btn-pill btn-quiet', ariaExpanded: String(showArchived) }, el('i', { className: 'bi bi-archive me-1', ariaHidden: 'true' }),
						showArchived ? T('Hide the archived reviews', 'Ẩn các đợt đã lưu trữ') : T(`Show archived (${put.length})`, `Hiện mục đã lưu trữ (${put.length})`));
					b.addEventListener('click', () => { showArchived = !showArchived; draw(); });
					if (!rest.length) kids.push(el('p', { className: 'how', textContent: T('No reviews are running.', 'Hiện không có đợt kiểm tra nào.') }));
					kids.push(el('div', { className: 'show-arch' }, b));
					if (showArchived) kids.push(...put.map(group));
				}
				box.replaceChildren(...(kids.length ? kids : [el('p', { className: 'how', textContent: T('There are no reviews yet.', 'Chưa có đợt kiểm tra nào.') })]));
				return;
			}
			const out = [];
			const order = list.filter(p => !finished_(p)).concat(list.filter(finished_));   // the finished projects after the open ones
			order.forEach((p, i) => {
				out.push(project(p));
				// the card of a page after the last project that links it
				const url = p.info && p.info.url;
				if (url && opts.info !== false && !order.slice(i + 1).some(q => q.info && q.info.url === url)) out.push(story(p.info));
			});
			if (!opts.compact && opts.thanks !== false) out.push(thanks(helpers));
			box.replaceChildren(...out.filter(Boolean));
		};
		draw();
		if (askedGroup) box.querySelector(`details.group[data-id="${askedGroup.id}"]`)?.scrollIntoView({ block: 'start' });
		document.addEventListener('langchange', draw);
	}

	window.ChunomReview = { open, projects, progress: projectProgress, board, readerUrl, call: async (name, args) => { await connect(); return rpc(name, args); }, drawIds };

	// back from the sign-in (the page was reloaded): open again with the same options
	let resume = null;
	try { resume = JSON.parse(sessionStorage.getItem(RESUME) || 'null'); sessionStorage.removeItem(RESUME); } catch {}
	if (resume) {
		const go = () => connect().then(s => { if (s.user) open(resume); }).catch(() => {});
		if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
	}
})();
