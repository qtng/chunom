/* The results page of a group of review projects (/chunom/review/results/?g=<group>): what the helpers did and what the review brought to the character
   sources. Everything comes from one call, review_group_results(group) (a finished group for everybody, a running one for the owner alone; sums only).
   Needs js/review.js (ChunomReview.call, .drawIds) and js/navigation.js. */
(() => {
	'use strict';
	const G = new URLSearchParams(location.search).get('g') || '';
	const T = (en, vi) => (window.Lang && typeof Lang.t === 'function' ? Lang.t(en, vi) : en);
	const L = o => (o && typeof o === 'object') ? (document.documentElement.lang === 'vi' ? (o.vi || o.en) : (o.en || o.vi)) || '' : o || '';
	const num = n => (n ?? 0).toLocaleString(document.documentElement.lang === 'vi' ? 'vi' : 'en');
	const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
	const svg = (tag, attrs = {}, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids.filter(k => k != null)); return n; };
	const $ = id => document.getElementById(id);
	const SITE = new URL('../../', document.currentScript && document.currentScript.src || 'https://chunom.org/chunom/js/review-results.js').href;
	let data = null, tab = 'chars';

	// ---------- the key figures ----------
	function sums(d) {
		const ps = d.projects || [], total = ps.reduce((a, p) => a + p.items, 0);
		const right = ps.reduce((a, p) => a + p.confirmed + p.owner_correct, 0), changed = ps.reduce((a, p) => a + p.owner_changed + p.wrong, 0);
		const open = ps.reduce((a, p) => a + p.progress + p.open, 0);
		return { total, right, changed, open, decided: total - open - ps.reduce((a, p) => a + p.disputed, 0) };
	}
	function kpis(d) {
		const s = sums(d), h = d.helpers || [];
		const tile = (n, label, sub) => el('div', { className: 'kpi' }, el('b', { textContent: n }), el('span', { textContent: label }), sub ? el('i', { textContent: sub }) : null);
		const big = h.filter(x => x.n >= 100).length;
		const out = [tile(num(h.length), T('helpers', 'người giúp'), big ? T(`${num(big)} gave 100+ answers`, `${num(big)} người trả lời 100+ lần`) : null),
			tile(num(s.total), T('places', 'chỗ'), T(`${num((d.projects || []).length)} projects`, `${num((d.projects || []).length)} dự án`)),
			tile(num(d.answers), T('answers', 'câu trả lời'), s.total ? T(`about ${(d.answers / s.total).toFixed(1)} per place`, `khoảng ${(d.answers / s.total).toFixed(1)} mỗi chỗ`) : null),
			tile(s.total ? `${Math.round(s.decided / s.total * 100)} %` : '–', T('of the places decided', 'số chỗ đã quyết'), T(`${num(s.open)} still open`, `còn ${num(s.open)} chỗ`))];
		if (d.ms) out.push(tile(`${(d.ms / 1000).toFixed(1)} s`, T('median time per answer', 'thời gian trung vị mỗi câu')));
		return el('div', { className: 'kpis' }, ...out);
	}

	// ---------- the outcome: one bar per project ----------
	const PARTS = [['right', '#4f7c6b', 'Right as it stood', 'Đúng như cũ'], ['changed', '#c08a2e', 'Changed', 'Đã sửa'], ['unreadable', '#e67700', 'Unreadable', 'Không đọc được'],
		['disputed', '#8f8679', 'Disputed', 'Còn tranh cãi'], ['open', '#e2d9c6', 'Open', 'Chưa xong']];
	function outcome(d) {
		const card = el('section', { className: 'card-box' }, el('div', { className: 'kicker', textContent: T('Outcome', 'Kết quả') }), el('h2', { textContent: T('What was decided', 'Đã quyết định gì') }));
		for (const p of d.projects || []) {
			const v = { right: p.confirmed + p.owner_correct, changed: p.owner_changed + p.wrong, unreadable: p.unreadable, disputed: p.disputed, open: p.progress + p.open };
			const bar = el('div', { className: 'bar' });
			for (const [k, c, en, vi] of PARTS) if (v[k]) {
				const i = el('i', { title: `${T(en, vi)}: ${num(v[k])} (${(v[k] / p.items * 100).toFixed(1)} %)` }); i.style.flex = `${v[k]} 1 0`; i.style.background = c; bar.append(i);
			}
			card.append(el('div', { className: 'lbl' }, L({ en: p.title_en, vi: p.title_vi }), ' ', el('small', { textContent: T(`${num(p.items)} places`, `${num(p.items)} chỗ`) })), bar);
		}
		card.append(el('div', { className: 'legend' }, ...PARTS.map(([, c, en, vi]) => el('span', {}, Object.assign(el('i'), { style: `background:${c}` }), T(en, vi)))));
		return card;
	}

	// ---------- answers per day ----------
	function days(d) {
		const ds = d.days || [];
		if (ds.length < 2) return null;
		const W = 400, H = 170, l = 30, b = 20, t = 8, r = 6, mx = Math.max(...ds.map(x => x.n)), bw = (W - l - r) / ds.length, tot = ds.reduce((a, x) => a + x.n, 0);
		const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
		for (let g = 0; g <= 3; g++) {
			const y = t + (H - t - b) * (1 - g / 3);
			s.append(svg('line', { x1: l, x2: W - r, y1: y, y2: y, stroke: '#e2d6c1' }), Object.assign(svg('text', { x: l - 4, y: y + 3, 'font-size': 9, 'text-anchor': 'end', fill: '#7a6b58' }), { textContent: Math.round(mx * g / 3) }));
		}
		ds.forEach((x, i) => { const h = (H - t - b) * x.n / mx; s.append(svg('rect', { x: l + i * bw + 1, y: H - b - h, width: Math.max(1, bw - 2), height: h, fill: x.n === mx ? '#a8362a' : '#c08a2e', rx: 1.5 }, Object.assign(svg('title'), { textContent: `${x.d}: ${num(x.n)}` }))); });
		let c = 0;
		s.append(svg('polyline', { points: ds.map((x, i) => `${l + i * bw + bw / 2},${H - b - (H - t - b) * (c += x.n) / tot}`).join(' '), fill: 'none', stroke: '#4f7c6b', 'stroke-width': 2 }));
		s.append(Object.assign(svg('text', { x: l, y: H - 5, 'font-size': 9, fill: '#7a6b58' }), { textContent: ds[0].d }), Object.assign(svg('text', { x: W - r, y: H - 5, 'font-size': 9, 'text-anchor': 'end', fill: '#7a6b58' }), { textContent: ds[ds.length - 1].d }));
		const peak = ds.find(x => x.n === mx);
		return el('section', { className: 'card-box' }, el('div', { className: 'kicker', textContent: T('Over time', 'Theo thời gian') }), el('h2', { textContent: T('Answers per day', 'Câu trả lời mỗi ngày') }), s,
			el('p', { className: 'tip', textContent: T(`Busiest day: ${peak.d}, ${num(peak.n)} answers.`, `Ngày đông nhất: ${peak.d}, ${num(peak.n)} câu trả lời.`) }));
	}

	// ---------- the pages: where it was hard ----------
	function pages(d) {
		const ps = d.pages || [];
		if (ps.length < 2) return null;
		const mx = Math.max(...ps.map(p => p.bad / p.n), .001), strip = el('div', { className: 'strip' });
		for (const p of ps) {
			const v = p.bad / p.n / mx;
			strip.append(el('div', { textContent: p.p, title: T(`Page ${p.p}: ${num(p.bad)} of ${num(p.n)} places corrected or unsettled`, `Trang ${p.p}: ${num(p.bad)}/${num(p.n)} chỗ đã sửa hoặc chưa xong`),
				style: `background:color-mix(in srgb, #a8362a ${Math.round(v * 100)}%, #e8dcc4);color:${v > .55 ? '#fff' : 'rgba(0,0,0,.5)'}` }));
		}
		return el('section', { className: 'card-box' }, el('div', { className: 'kicker', textContent: T('Where it was hard', 'Chỗ khó') }), el('h2', { textContent: T('The pages', 'Các trang') }), strip,
			el('div', { className: 'legend' }, el('span', {}, Object.assign(el('i'), { style: 'background:#e8dcc4' }), T('few corrections', 'ít chỗ sửa')), el('span', {}, Object.assign(el('i'), { style: 'background:#a8362a' }), T('many', 'nhiều'))));
	}

	// ---------- what the review brought to the sources ----------
	// the place of a pair (char_pairs.ref): { i: work item, p: page, k: item key } = the page of a text in the reader, the place marked; { d: 'bonet', p, k } = the page of a
	// dictionary in its viewer; no ref, no link
	function placed(tag, ref, props, ...kids) {
		const n = el(ref ? 'a' : tag, props, ...kids);
		if (!ref) return n;
		const set = h => { if (h) { n.href = h; n.target = '_blank'; n.rel = 'noopener'; n.classList.add('lnk'); n.title = T('Show the place', 'Xem chỗ này'); } };
		if (ref.d && /^[a-z]+$/.test(ref.d)) set(`${SITE}chunom/dict/${ref.d}.html#${ref.k}`);
		else if (window.ChunomReview) ChunomReview.readerUrl(ref.i, ref.p, ref.k).then(set);
		return n;
	}
	function glyph(g) {
		const c = el('div', { className: 'c', textContent: g });
		if (/^[⿰-⿿㇯]/.test(g) && window.ChunomReview) ChunomReview.drawIds(c, g);
		return c;
	}
	function found(d) {
		const f = d.found;
		if (!f || !f.pairs) return null;
		const card = el('section', { className: 'card-box' }, el('div', { className: 'kicker', textContent: T('New to the system', 'Mới với hệ thống') }),
			el('h2', { textContent: T('Characters and readings the sources did not have', 'Chữ và âm đọc mà các nguồn chưa có') }),
			el('p', { className: 'sum' }, T(`${num(f.pairs)} pairs of character and reading, ${num(f.known)} of them were known already. `, `${num(f.pairs)} cặp chữ và âm đọc, trong đó ${num(f.known)} cặp đã có.`),
				el('b', { textContent: T(`${num(f.n_chars)} new characters`, `${num(f.n_chars)} chữ mới`) }), ' · ', el('b', { textContent: T(`${num(f.n_readings)} new readings of known characters`, `${num(f.n_readings)} âm đọc mới của chữ đã có`) })));
		const tabs = el('div', { className: 'tabs' });
		const body = el('div');
		const draw = () => {
			tabs.replaceChildren(...[['chars', T(`New characters (${num(f.n_chars)})`, `Chữ mới (${num(f.n_chars)})`)], ['readings', T(`New readings (${num(f.n_readings)})`, `Âm đọc mới (${num(f.n_readings)})`)]]
				.map(([k, t]) => el('button', { type: 'button', className: tab === k ? 'on' : '', textContent: t, onclick: () => { tab = k; draw(); } })));
			if (tab === 'chars') {
				body.replaceChildren(...[f.chars.length ? el('div', { className: 'glyphs' }, ...f.chars.map(x => placed('div', x.ref, { className: 'g' }, glyph(x.g), el('div', { className: 'p', textContent: x.r.join(', ') }),
					x.n ? el('div', { className: 'n', textContent: `×${num(x.n)}` }) : null))) : el('p', { className: 'tip', textContent: T('None.', 'Không có.') }),
					f.n_chars > f.chars.length ? el('p', { className: 'tip', textContent: T(`The first ${num(f.chars.length)} of ${num(f.n_chars)}.`, `${num(f.chars.length)} chữ đầu trong ${num(f.n_chars)}.`) }) : null].filter(Boolean));
			} else {
				const tb = el('table', {}, el('thead', {}, el('tr', {}, ...[T('Character', 'Chữ'), T('Reading', 'Âm đọc'), T('Known readings', 'Âm đã biết'), T('Places', 'Chỗ')].map(h => el('th', { textContent: h })))),
					el('tbody', {}, ...f.readings.map(x => el('tr', {}, el('td', {}, glyph(x.g)), el('td', {}, placed('b', x.ref, { textContent: x.r })), el('td', { textContent: (x.known || []).join(', ') }), el('td', { textContent: x.n ? num(x.n) : '' })))));
				body.replaceChildren(...[f.readings.length ? tb : el('p', { className: 'tip', textContent: T('None.', 'Không có.') }),
					f.n_readings > f.readings.length ? el('p', { className: 'tip', textContent: T(`The first ${num(f.readings.length)} of ${num(f.n_readings)}.`, `${num(f.readings.length)} âm đầu trong ${num(f.n_readings)}.`) }) : null].filter(Boolean));
			}
		};
		draw();
		card.append(tabs, body);
		return card;
	}

	// ---------- the helpers (the bubbles of the review page) and the hints ----------
	const PAL = ['#b5543c', '#4f7c6b', '#c08a2e', '#6b6aa8', '#3f7fa0', '#9a5b8a', '#7a8b3c'];
	function thanks(d) {
		const hs = d.helpers || [];
		if (!hs.length) return null;
		const cloud = el('div', { className: 'cloud' });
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
			cloud.replaceChildren(...done.map(({ i, h, r, x, y }) => el('span', { className: `h${h.l ? '' : ' anon'}${h.me ? ' me' : ''}`, textContent: h.l || '•', title: T(`${num(h.n)} answers`, `${num(h.n)} câu trả lời`),
				style: `--c:${PAL[i % PAL.length]};left:${ox + (x - x0) * k}px;top:${4 + (y - y0) * k}px;width:${2 * r * k}px;height:${2 * r * k}px;font-size:${Math.max(11, r * k * .84)}px` })));
		};
		requestAnimationFrame(place);
		let w = 0;
		new ResizeObserver(() => { if (cloud.clientWidth !== w) { w = cloud.clientWidth; place(); } }).observe(cloud);
		return el('section', { className: 'card-box thanks' }, el('div', { className: 'kicker', textContent: T('Thank you', 'Cảm ơn') }),
			el('h2', { textContent: T(`${num(hs.length)} helpers`, `${num(hs.length)} người giúp`) }), cloud, el('p', { className: 'foot', textContent: T(`${num(d.answers)} answers in all.`, `Tổng cộng ${num(d.answers)} câu trả lời.`) }));
	}
	function hints(d) {
		const h = d.hints || {}, tot = (h.modern || 0) + (h.error || 0) + (h.other || 0);
		if (!tot) return null;
		const parts = [['modern', '#6b6aa8', 'Modern spelling', 'Chính tả hiện đại'], ['error', '#a8362a', 'Typo', 'Lỗi chính tả'], ['other', '#b9ad99', 'Other', 'Khác']].filter(p => h[p[0]]);
		const bar = el('div', { className: 'bar' });
		for (const [k, c, en, vi] of parts) { const i = el('i', { textContent: num(h[k]), title: `${T(en, vi)}: ${num(h[k])}` }); i.style.flex = `${h[k]} 1 0`; i.style.background = c; bar.append(i); }
		return el('section', { className: 'card-box' }, el('div', { className: 'kicker', textContent: T('Hints', 'Gợi ý') }), el('h2', { textContent: T('What the helpers pointed out', 'Người giúp đã chỉ ra') }), bar,
			el('div', { className: 'legend' }, ...parts.map(([, c, en, vi]) => el('span', {}, Object.assign(el('i'), { style: `background:${c}` }), T(en, vi)))));
	}

	// the spellings the helpers pointed out, each once (with how often), linked to a place
	function spellings(d) {
		const hl = d.hint_list || [];
		if (!hl.length) return null;
		const col = (k, en, vi, c) => {
			const xs = hl.filter(x => x.k === k);
			return xs.length ? el('div', {}, el('h3', { textContent: `${T(en, vi)} (${num(xs.length)})` }),
				el('div', { className: 'chips' }, ...xs.map(x => placed('span', x.ref, { className: 'chip', style: `--c:${c}` }, x.t, x.n > 1 ? el('i', { textContent: `×${num(x.n)}` }) : null)))) : null;
		};
		return el('section', { className: 'card-box' }, el('div', { className: 'kicker', textContent: T('Spellings', 'Chính tả') }), el('h2', { textContent: T('Modern spellings and typos', 'Chính tả hiện đại và lỗi chính tả') }),
			el('div', { className: 'two' }, ...[col('modern', 'Modern spellings', 'Chính tả hiện đại', '#6b6aa8'), col('error', 'Typos', 'Lỗi chính tả', '#a8362a')].filter(Boolean)));
	}

	// ---------- the text (info.url of the group) ----------
	function text(d) {
		const i = d.group.info;
		if (!i || !i.url) return null;
		const url = new URL(i.url, SITE);
		if (!/^https?:$/.test(url.protocol)) return null;
		return el('a', { className: 'card-box story', href: url.href },
			el('div', {}, el('div', { className: 'kicker', textContent: L(i.kicker) || T('The text', 'Văn bản') }), el('h2', { textContent: L(i.title) || T('The text', 'Văn bản') }),
				i.text ? el('p', { className: 'tip', textContent: L(i.text) }) : null,
				el('span', { className: 'more', textContent: L(i.link) || T('Open', 'Mở') + ' →' })));
	}

	function draw() {
		const d = data, g = d.group;
		$('title').replaceChildren(L({ en: g.title_en, vi: g.title_vi }));
		document.title = `${L({ en: g.title_en, vi: g.title_vi })} | Chunom.org`;
		$('state').textContent = g.finished_on ? T(`Finished ${g.finished_on}`, `Đã xong ${g.finished_on}`) : T('Running (only you see this page)', 'Đang chạy (chỉ bạn thấy trang này)');
		const two = [hints(d), spellings(d)].filter(Boolean);
		$('out').replaceChildren(...[kpis(d), outcome(d), el('div', { className: 'two' }, ...[days(d), pages(d)].filter(Boolean)), found(d), thanks(d), ...two, text(d)].filter(Boolean));
	}
	addEventListener('DOMContentLoaded', async () => {
		try {
			data = await ChunomReview.call('review_group_results', { p_group: G });
			draw();
			document.addEventListener('langchange', draw);
		} catch (e) {
			$('out').replaceChildren(el('p', { className: 'how', textContent: e.code === 'P0002' ? T('There is no such group.', 'Không có nhóm này.')
				: e.code === '42501' ? T('The results are shown when the review is finished.', 'Kết quả được hiển thị khi đợt kiểm tra đã xong.') : T('Not loaded: ', 'Không tải được: ') + e.message }));
		}
	});
})();
