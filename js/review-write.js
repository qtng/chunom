/* The input page of a typed review project (/chunom/review/write/?p=<project>): the places in the order of the text as a band of tiles, each the
   character with the reading under it (a window onto the scan); the current one large with the field. Space or Enter stores the word (in the
   background, three tries) and goes to the next gap; an empty field stores nothing; Backspace in an empty field goes back; an earlier input cleared
   is taken back. Long finished stretches are folded (the first and last three places stay). Only the own inputs are shown.
   The database: review_write_next, review_write_rows, review_vote, review_unvote, review_projects. The position: localStorage.reviewWrite1 = { [project]: seq }. */
(() => {
	const P = new URLSearchParams(location.search).get('p') || '';
	const KEY = 'reviewWrite1', NEAR = 20, CHUNK = 400;
	const $ = id => document.getElementById(id);
	const T = (en, vi) => (window.Lang && Lang.t) ? Lang.t(en, vi) : en;
	const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const k of kids) if (k != null) e.append(k); return e; };
	const wide = () => matchMedia('(min-width: 768px)').matches;

	let sp = null, total = 0, cur = null, mineCount = null, openCount = null, finished = false;   // openCount: the places open for the caller (from the database, then counted along)
	const rows = new Map(), tiles = new Map();   // seq → { seq, item, state: gap | mine | done, mine?, data? }; seq → tile element
	const pending = new Set(), failed = new Map();   // seq of the saves on their way; seq → value of the saves that failed

	async function rpc(name, args) {
		const { data, error } = await sp.client.rpc(name, args);
		if (error) throw Object.assign(new Error(error.message || String(error)), { code: error.code });
		return data;
	}
	const kept = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
	const keep = seq => { const k = kept(); k[P] = seq; try { localStorage.setItem(KEY, JSON.stringify(k)); } catch {} };
	const state = text => $('state').replaceChildren(text);
	const showOpen = () => { if (openCount != null) state(T(`${Math.max(0, openCount).toLocaleString()} places open`, `còn ${Math.max(0, openCount).toLocaleString()} chỗ`)); };
	const counter = () => { if (mineCount == null) return; $('count').hidden = false; $('count').replaceChildren(T('Your inputs: ', 'Bạn đã gõ: '), el('b', { textContent: mineCount.toLocaleString() })); };

	// ---------- the rows ----------
	const loaded = () => [...rows.keys()].sort((a, b) => a - b);
	async function fetchRows(from, to, full = false) {
		from = Math.max(1, from); if (total) to = Math.min(total, to);
		if (to < from) return;
		const r = await rpc('review_write_rows', { p_project: P, p_from: from, p_to: to, p_full: full });
		total = r.total;
		for (const x of r.rows || []) {
			const old = rows.get(x.seq);
			if (old && (old.state === 'mine' || pending.has(x.seq) || failed.has(x.seq))) { if (x.data) old.data ||= x.data; continue; }   // the own input of this visit wins
			if (old && old.data && !x.data) x.data = old.data;
			rows.set(x.seq, x);
		}
	}
	async function more(near) {   // more rows when the current place is close to an end of what is loaded
		const s = loaded(); if (!s.length) return;
		const lo = s[0], hi = s[s.length - 1];
		let changed = false;
		if (hi < total && near > hi - NEAR) { await fetchRows(hi + 1, hi + CHUNK); changed = true; }
		if (lo > 1 && near < lo + NEAR) { await fetchRows(lo - CHUNK, lo - 1); changed = true; }
		if (changed) render();
	}

	// ---------- the scans ----------
	const images = new Map();
	function image(src) {
		if (!images.has(src)) images.set(src, new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
		if (images.size > 12) images.delete(images.keys().next().value);
		return images.get(src);
	}
	async function draw(t) {
		const d = rows.get(+t.dataset.seq)?.data; if (!d || t.drawn) return;
		t.drawn = true;
		const im = await image(d.image), cv = t.querySelector('canvas');
		if (!im) { t.drawn = false; return; }
		const [x0, y0, x1, y1] = d.view, k = im.naturalWidth / d.w, W = 300, H = Math.round(W * (y1 - y0) / (x1 - x0));
		cv.width = W; cv.height = H;
		const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
		try { g.drawImage(im, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, 0, 0, W, H); } catch {}
	}
	const seen = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) draw(e.target); }), { rootMargin: '400px' }) : null;

	// ---------- the link to the reader ----------
	// the reader's address: ?work=<work>&item=<copy>#p=<canvas of the copy> = the page of the transcription + the sheets in front of it (reader/texts.json: copies)
	let readerTexts = null;
	const readerIndex = fetch('/chunom/reader/texts.json').then(r => r.json()).then(j => { readerTexts = j.texts || []; }).catch(() => { readerTexts = []; });
	function linkPage(a) {
		const e = (readerTexts || []).find(x => x.copies && x.copies[a.dataset.item] != null);
		if (e) a.href = `/chunom/reader/?work=${encodeURIComponent(e.work)}&item=${encodeURIComponent(a.dataset.item)}#p=${+a.dataset.page + e.copies[a.dataset.item]}${/@(\d+),(\d+),/.test(a.dataset.key) ? '&t=' + a.dataset.key.replace(/^.*@(\d+),(\d+),.*$/, '$1,$2') : ''}`;
	}

	// ---------- the band ----------
	function tile(r) {
		let t = tiles.get(r.seq);
		if (!t) {
			const [x0, y0, x1, y1] = r.data.view;
			const win = el('div', { className: 'win' }, el('canvas'));
			if (r.data.ref && r.data.ref.page != null) {   // the page number: a link to the reader on that page (as soon as reader/texts.json is there)
				const a = el('a', { className: 'pg', textContent: T('p. ', 'tr. ') + r.data.ref.page, title: T('Open this page in the reader', 'Mở trang này trong trình đọc'), target: '_blank', rel: 'noopener' });
				a.addEventListener('click', e => e.stopPropagation());   // not the click on the tile
				a.dataset.item = r.data.ref.item || ''; a.dataset.page = r.data.ref.page; a.dataset.key = r.item || '';
				readerIndex.then(() => linkPage(a));
				win.append(a);
			}
			win.style.aspectRatio = `${x1 - x0} / ${y1 - y0}`;
			t = el('div', { className: 'tile' }, win, el('span', { className: 'mine', lang: 'vi' }));
			t.dataset.seq = r.seq;
			t.addEventListener('click', () => { if (cur !== r.seq && !moving) go(r.seq); });
			tiles.set(r.seq, t);
			if (seen) seen.observe(t); else draw(t);
		}
		t.classList.toggle('done', r.state === 'done');
		t.classList.toggle('hashint', !!r.hint);
		t.querySelector('.mine').textContent = r.mine || '';
		return t;
	}
	function fold(a, b) {
		const n = b - a + 1;
		const f = el('button', { type: 'button', className: 'fold', textContent: T(`… ${n} ${n === 1 ? 'place' : 'places'} done …`, `… ${n} chỗ đã xong …`) });
		f.addEventListener('click', async () => {
			f.disabled = true;
			try { for (let s = a; s <= b; s += CHUNK) await fetchRows(s, Math.min(b, s + CHUNK - 1), true); } catch (e) { f.disabled = false; state(T('Not loaded: ', 'Không tải được: ') + e.message); return; }
			render(); show();
		});
		return f;
	}
	function render() {
		const kids = [];
		let run = null;
		for (const s of loaded()) {
			const r = rows.get(s);
			if (!r.data) { run ? run[1] = s : run = [s, s]; continue; }
			if (run) { kids.push(fold(...run)); run = null; }
			kids.push(tile(r));
		}
		if (run) kids.push(fold(...run));
		const focused = document.activeElement === input;
		$('band').replaceChildren(...kids);
		if (cur != null) mark();
		if (focused) input.focus({ preventScroll: true });
	}

	// ---------- the hint ----------
	// a hint at the place (the caller's own, review_items.data.hints; { reason, text }): collected for a later evaluation, no answer; folded away until it is opened
	const REASONS = [['modern', 'Modern spelling is …', 'Chính tả hiện đại là …'], ['error', 'Typo! Should be …', 'Gõ nhầm! Phải là …'], ['other', 'Other', 'Khác']];

	// ---------- the field ----------
	const input = el('input', { type: 'text', lang: 'vi', autocomplete: 'off', spellcheck: false, enterKeyHint: 'next', ariaLabel: T('Reading', 'Âm đọc') });
	input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocorrect', 'off'); input.setAttribute('spellcheck', 'false');
	const nextBtn = el('button', { type: 'button', className: 'btn btn-cinnabar btn-pill next', title: T('Next place', 'Chỗ tiếp theo'), ariaLabel: T('Next place', 'Chỗ tiếp theo') },
		el('i', { className: 'bi bi-arrow-right', ariaHidden: 'true' }));
	const whole = el('button', { type: 'button', className: 'whole', textContent: T('Whole page', 'Cả trang') });
	// the reading of the index (the placeholder) taken over as the input: stored marked as taken (review_votes.taken; it counts like a typed one)
	const take = el('button', { type: 'button', className: 'take', textContent: T('Use suggestion', 'Dùng gợi ý') });
	const hintBtn = el('button', { type: 'button', className: 'hintlink', textContent: T('Hint', 'Lưu ý') });
	const hintSel = el('select', { className: 'form-select form-select-sm', ariaLabel: T('Reason', 'Lý do') }, ...REASONS.map(([v, en, vi]) => el('option', { value: v, textContent: T(en, vi) })));
	const hintTxt = el('input', { type: 'text', lang: 'vi', maxLength: 300, autocomplete: 'off', placeholder: T('Hint', 'Lưu ý'), ariaLabel: T('Hint', 'Lưu ý') });
	const hintbox = el('div', { className: 'hintbox', hidden: true }, hintSel, hintTxt);
	const field = el('div', { className: 'field' }, el('div', { className: 'row1' }, input, nextBtn),
		el('span', { className: 'hint', textContent: T('Space or Enter: next place', 'Phím cách hoặc Enter: chỗ tiếp theo') }), el('div', { className: 'links' }, whole, hintBtn, take), hintbox);
	field.addEventListener('click', e => e.stopPropagation());
	// Telex of the Chunom site (js/ime.js; no candidates): diacritics without a Vietnamese keyboard; the switch is kept in localStorage.reviewWriteTelex
	const telexOn = () => { try { return localStorage.getItem('reviewWriteTelex') !== '0'; } catch { return true; } };
	let ime = null;
	function telex() {
		const box = $('telex'); box.checked = telexOn();
		if (window.VietIme && !ime) ime = new VietIme(input, { telex: box.checked, candidates: false, handwriting: false });
		box.addEventListener('change', () => { try { localStorage.setItem('reviewWriteTelex', box.checked ? '1' : '0'); } catch {} if (ime) ime.update({ telex: box.checked }); input.focus({ preventScroll: true }); });
	}
	input.addEventListener('keydown', e => {
		if (e.isComposing) return;
		if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); }
		else if (e.key === 'Backspace' && !input.value) { e.preventDefault(); prev(); }
	});
	// a phone keyboard may send no key for the space: the space arrives in the text
	input.addEventListener('input', () => { if (/\s/.test(input.value)) { input.value = input.value.trimStart().split(/\s/)[0]; next(); } });
	nextBtn.addEventListener('click', () => { next(); input.focus({ preventScroll: true }); });
	whole.addEventListener('click', () => { const d = rows.get(cur)?.data; if (d) zoom(d); });
	take.addEventListener('click', () => { const r = rows.get(cur); if (!r?.index || moving) return; input.value = r.index; r.taken = r.index; next(); input.focus({ preventScroll: true }); });

	function saveHint() {
		const r = rows.get(cur); if (!r) return;
		const text = hintTxt.value.trim(), reason = hintSel.value;
		if (!text && !r.hint) return;
		if (r.hint && r.hint.text === text && r.hint.reason === reason) return;
		r.hint = text ? { reason, text } : undefined;
		hintBtn.classList.toggle('has', !!r.hint); tile(r);
		retry(() => rpc('review_hint', { p_project: P, p_item: r.item, p_reason: reason, p_text: text }))
			.catch(e => state(T('Hint not saved: ', 'Chưa lưu lưu ý: ') + e.message));
	}
	hintSel.addEventListener('change', saveHint);
	hintTxt.addEventListener('change', saveHint);
	hintTxt.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveHint(); input.focus({ preventScroll: true }); } });
	hintBtn.addEventListener('click', () => { hintbox.hidden = !hintbox.hidden; show(); if (!hintbox.hidden) hintTxt.focus({ preventScroll: true }); else input.focus({ preventScroll: true }); });

	function mark() {
		tiles.forEach(t => t.classList.remove('cur'));
		const t = tiles.get(cur); if (!t) return;
		t.classList.add('cur');
		t.append(field);
	}
	// phone: a tall scan makes a tall tile. What is too tall to fit the whole tile (scan, field, links) into the visible area (above the screen
	// keyboard) is cut off the scan (top and bottom, object-fit: cover); "Whole page" shows all of it
	// below the fixed menu bar and the sticky bar of the two numbers (as they are when the page is scrolled)
	const topEdge = () => { const bar = document.querySelector('.navbar.fixed-top'); return (bar ? bar.getBoundingClientRect().bottom : 0) + $('sticky').offsetHeight; };
	const setBar = () => { const bar = document.querySelector('.navbar.fixed-top'); document.documentElement.style.setProperty('--bar', (bar ? bar.getBoundingClientRect().height : 0) + 'px'); };
	setBar(); addEventListener('resize', setBar); addEventListener('load', setBar);
	function fit(t) {
		const win = t.querySelector('.win');
		win.style.removeProperty('--win-max');
		if (wide()) return;
		const vv = window.visualViewport, bar = document.querySelector('.navbar.fixed-top'), px = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
		const avail = (vv ? vv.height : innerHeight) - topEdge() - 12;
		win.style.setProperty('--win-max', `${Math.max(6 * px, avail - field.offsetHeight - 4)}px`);
	}
	// the current tile: in the middle of the band; on the phone the band at the top of the visible area (above the screen keyboard)
	function show() {
		const t = tiles.get(cur); if (!t) return;
		const place = () => {
			if (tiles.get(cur) !== t) return;
			setBar();
			const band = $('band');
			band.scrollTo({ left: t.offsetLeft - band.clientWidth / 2 + t.offsetWidth / 2 });
			const r = band.getBoundingClientRect();
			if (wide()) { if (r.top < 0 || r.bottom > innerHeight) band.scrollIntoView({ block: 'nearest' }); }
			else {   // below the fixed menu bar of navigation.js
				const vv = window.visualViewport;
				scrollBy({ top: r.top - Math.max(vv ? vv.offsetTop : 0, topEdge()) - 4 });
				fit(t);
				// at every change: if the input row is still not visible (above the screen keyboard), scroll on until it is
				const row = t.querySelector('.row1').getBoundingClientRect(), end = vv ? vv.offsetTop + vv.height : innerHeight;
				if (row.bottom > end - 6) scrollBy({ top: row.bottom - end + 10 });
			}
		};
		requestAnimationFrame(place);
		setTimeout(place, 200);   // again once the tiles have their width (transition of .15 s)
	}
	if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (!wide()) show(); });

	// ---------- storing ----------
	const retry = (fn, n = 3) => (async () => { for (let k = 0; ; k++) { try { return await fn(); } catch (e) { if (k >= n - 1) throw e; await new Promise(ok => setTimeout(ok, 1000 * (k + 1))); } } })();
	function send(r, v) {
		const taken = !!v && r.taken === v;
		const t = tiles.get(r.seq);
		pending.add(r.seq); failed.delete(r.seq); listFailed();
		if (t) { t.classList.add('saving'); t.classList.remove('saved'); }
		r.chain = (r.chain || Promise.resolve()).then(() => retry(() => v ? rpc('review_vote', { p_project: P, p_item: r.item, p_verdict: 1, p_correction: v, p_ms: null, ...(taken ? { p_taken: true } : {}) })
			: rpc('review_unvote', { p_project: P, p_item: r.item })))
			.then(res => { if (res && typeof res.mine === 'number') { mineCount = res.mine; counter(); } if (t) t.classList.add('saved'); },
				() => { failed.set(r.seq, v); })
			.finally(() => { pending.delete(r.seq); if (t) t.classList.remove('saving'); listFailed(); });
	}
	function listFailed() {
		const box = $('failed');
		box.hidden = !failed.size;
		if (!failed.size) return box.replaceChildren();
		const b = el('button', { type: 'button', className: 'btn btn-sm btn-pill btn-quiet', textContent: T('Retry', 'Thử lại') });
		b.addEventListener('click', () => [...failed].forEach(([s, v]) => send(rows.get(s), v)));
		box.replaceChildren(T('Not saved: ', 'Chưa lưu: '), [...failed].map(([s, v]) => `${s}: ${v || '—'}`).join(', '), b);
	}
	addEventListener('beforeunload', e => { if (pending.size || failed.size) { e.preventDefault(); e.returnValue = ''; } });

	// the field into the row of the current place: a new value is stored, a cleared one taken back
	function commit() {
		const r = rows.get(cur); if (!r) return;
		const v = input.value.trim(), old = r.mine || '';
		if (v === old) return;
		if (openCount != null) { if (v && r.state === 'gap') openCount--; else if (!v && old) openCount++; showOpen(); }   // the places open: counted along
		if (r.taken !== v) delete r.taken;   // typed (or changed after taking it): not taken
		if (v) { r.mine = v; r.state = 'mine'; } else { delete r.mine; r.state = 'gap'; }
		tile(r);
		send(r, v);
	}

	// ---------- moving ----------
	// committed: next() has stored the field already and emptied it; what was typed since then belongs to the new place
	async function go(seq, committed = false) {
		if (cur != null && !committed) commit();
		cur = seq; keep(seq);
		const r = rows.get(seq);
		if (!(committed && input.value)) input.value = r?.mine || '';
		input.placeholder = r?.index || '';
		hintSel.value = r?.hint?.reason || 'modern'; hintTxt.value = r?.hint?.text || '';
		hintbox.hidden = !r?.hint; hintBtn.classList.toggle('has', !!r?.hint);
		take.hidden = !r?.index;   // the reading of the index (not confirmed): only a help, an empty field still skips
		mark(); show();
		input.focus({ preventScroll: true });
		more(seq).catch(() => {});
	}
	const gapAfter = s => loaded().find(x => x > s && rows.get(x).state === 'gap' && rows.get(x).data);
	let moving = false;
	async function next() {
		if (moving || cur == null) return;
		moving = true;
		try {
			commit();
			input.placeholder = '';
			input.value = '';   // the next word may be typed at once, while the next place is still being fetched
			let s = gapAfter(cur);
			if (s == null) {   // nothing loaded ahead: the database knows (the rest of the text, then from the start)
				const hi = loaded().pop();
				if (hi < total) { await fetchRows(hi + 1, hi + CHUNK); render(); s = gapAfter(cur); }
				if (s == null) {
					const n = await rpc('review_write_next', { p_project: P, p_after: cur });
					if (n.seq == null) { done(); return; }
					if (!rows.get(n.seq)?.data) { await fetchRows(n.seq - 60, n.seq + CHUNK - 61); render(); }
					if (n.wrapped) state(T('From the start: the places that are left.', 'Từ đầu: những chỗ còn lại.'));
					s = n.seq;
				}
			}
			if (s === cur) { if (!input.value) input.value = rows.get(cur).mine || ''; return; }
			await go(s, true);
		} catch (e) { if (!input.value) input.value = rows.get(cur)?.mine || ''; state(T('Not loaded: ', 'Không tải được: ') + e.message); }
		finally { moving = false; }
	}
	async function prev() {
		if (moving || cur == null) return;
		const s = loaded().filter(x => x < cur && rows.get(x).data).pop();
		if (s == null) return;
		await go(s);
	}
	function done() {
		state(T('Every place has its inputs. Thank you!', 'Mọi chỗ đã có đủ âm đọc. Cảm ơn!'));
	}

	// the whole page with the place framed; a click closes it
	function zoom(d) {
		const img = el('img', { src: d.image, alt: '' }), frame = el('div', { className: 'frame' });
		const [a, b, c, e] = d.box, pc = (v, w) => `${v / w * 100}%`;
		img.addEventListener('load', () => { const h = d.w * img.naturalHeight / img.naturalWidth; Object.assign(frame.style, { left: pc(a, d.w), top: pc(b, h), width: pc(c - a, d.w), height: pc(e - b, h) }); });
		const z = el('div', { className: 'zoom' }, el('div', { className: 'pg' }, img, frame));
		z.addEventListener('click', () => { z.remove(); input.focus({ preventScroll: true }); });
		document.body.append(z);
	}

	// ---------- the start ----------
	addEventListener('DOMContentLoaded', async () => {
		sp = new SupabaseService();
		await sp.init();
		if (!sp.user) {
			const b = el('button', { type: 'button', className: 'btn btn-cinnabar btn-pill', textContent: T('Sign in', 'Đăng nhập') });
			b.addEventListener('click', () => QattLogin.open(sp, { en: 'Sign in to type the readings.', vi: 'Đăng nhập để gõ âm đọc.' }));
			state(b);
			return;
		}
		telex();
		try {
			const p = (await rpc('review_projects', {}) || []).find(x => x.id === P);
			if (p) { $('title').replaceChildren(T(p.title_en, p.title_vi || p.title_en)); mineCount = p.mine ?? null; counter(); }
			const n = await rpc('review_write_next', { p_project: P, p_after: kept()[P] || 0 });
			if (n.seq == null) { done(); return; }
			await fetchRows(n.seq - 60, n.seq + CHUNK - 61);
			openCount = n.open;
			if (n.wrapped) state(T('From the start: the places that are left.', 'Từ đầu: những chỗ còn lại.')); else showOpen();
			render();
			await go(n.seq);
		} catch (e) {
			state(e.code === 'P0002' ? T('This project is not open.', 'Dự án này không mở.') : T('Not loaded: ', 'Không tải được: ') + e.message);
		}
	});
})();
