/*
	ChunomVariants – the variants and similar characters of a character, found from its IDS (no list of pairs): parts of its sequence are
	exchanged by the classes of js/variant_classes.json and every new sequence is looked up in the IDS table of IdsResolve
	(https://qatt.org/js/ids-resolve.js, the BabelStone data on cdn.qatt.org). One step per candidate, inside the parts down to two levels.
	  same  (sure)            two forms of one part (訁 言 讠): the candidates are variants
	  add   (likely/possible) a part before or above the character (呢 = 口 + 尼), or taken away
	  swap  (by its grade)    parts that writers exchanged (扌 忄)
	Usage: ChunomVariants.find(ch, classes, R, attested) after IdsResolve.load(): Map character -> { grade, why } (grade 'sure' | 'likely' | 'possible').
	attested (optional): Map ChunomVariants.key(sequence) -> sequence of the forms without a code point that the texts have (Bookshelf, Durand): a new
	sequence of the character that is one of them is a candidate too (the sequence itself; the same with ⿳ ⿲ written as ⿱ ⿰ of two).
	The order of the similar ones (by the readings) is left to the page: ChunomVariants.readingScore(readingsA, readingsB).
*/
(function (root) {
	'use strict';
	const RANK = { sure: 0, likely: 1, possible: 2 };
	let prepared = null, preparedFrom = null;

	// part -> [[other part, grade, label]]
	function prepare(classes) {
		if (preparedFrom === classes) return prepared;
		const alt = new Map(), add = new Map();
		const put = (a, b, grade, why) => { if (a === b) return; const l = alt.get(a) || []; if (!l.some(x => x[0] === b && RANK[x[1]] <= RANK[grade])) l.push([b, grade, why]); alt.set(a, l); };
		for (const group of classes.same || []) { const g = [...group]; for (const a of g) for (const b of g) put(a, b, 'sure', `${a}→${b}`); }
		for (const [grade, groups] of Object.entries(classes.swap || {})) for (const group of groups) { const g = [...group]; for (const a of g) for (const b of g) put(a, b, grade, `${a}↔${b}`); }
		for (const [grade, parts] of Object.entries(classes.add || {})) for (const p of [...parts]) add.set(p, grade);
		preparedFrom = classes;
		return (prepared = { alt, add, parts: new Set(classes.parts || '') });
	}
	const str = n => typeof n === 'string' ? n : n.op + n.args.map(str).join('');
	// the key of a sequence for the forms of the texts: ⿳abc = ⿱a⿱bc, ⿲abc = ⿰a⿰bc
	const flat = n => typeof n === 'string' ? n : n.op === '⿳' || n.op === '⿲' ? { op: n.op === '⿳' ? '⿱' : '⿰', args: [flat(n.args[0]), { op: n.op === '⿳' ? '⿱' : '⿰', args: [flat(n.args[1]), flat(n.args[2])] }] } : { op: n.op, args: n.args.map(flat) };
	const isIds = c => /^[\u2FF0-\u2FFF]/.test(c);
	const leaves = (n, path = []) => typeof n === 'string' ? [[n, path]] : n.args.flatMap((a, i) => leaves(a, [...path, i]));
	const replace = (n, path, v) => !path.length ? v : { op: n.op, args: n.args.map((a, i) => i === path[0] ? replace(a, path.slice(1), v) : a) };

	function key(seq, R = root.IdsResolve) { const t = R.parse(seq); return t && typeof t !== 'string' ? str(flat(t)) : seq; }

	function find(ch, classes, R = root.IdsResolve, attested = null) {
		const { alt, add, parts } = prepare(classes);
		const out = new Map();
		// the characters of a tree: of Unicode, or a form of the texts
		const look = t => { const a = R.cached(str(t)) || [], f = attested?.get(str(flat(t))); return f && !a.length ? [f] : a; };   // a form of the texts that is a character of Unicode by now is that character
		const keep = (c, grade, why) => {
			if (!c || c === ch || (!isIds(c) && [...c].length !== 1) || parts.has(c)) return;
			const old = out.get(c);
			if (!old || RANK[grade] < RANK[old.grade]) out.set(c, { grade, why });
		};
		// the other forms of a part: by its class, else from inside it (one level less)
		const memo = new Map();
		const partForms = (p, depth) => {
			const key = p + depth;
			if (memo.has(key)) return memo.get(key);
			memo.set(key, []);
			const res = [...(alt.get(p) || [])];
			if (depth > 0) for (const seq of R.idsCached(p) || []) {
				const t = R.parse(seq);
				if (!t || typeof t === 'string') continue;
				for (const [leaf, path] of leaves(t)) for (const [q, grade, why] of partForms(leaf, depth - 1)) {
					for (const c of (p === ch ? look : x => R.cached(str(x)) || [])(replace(t, path, q))) if (c !== p) res.push([c, grade, why]);
				}
			}
			memo.set(key, res);
			return res;
		};
		// the character itself: its other forms (sure) and the forms from inside it; a swap of the whole character is no variant (言 口)
		for (const [c, grade, why] of partForms(ch, 2)) if (grade === 'sure' || !(alt.get(ch) || []).some(x => x[0] === c)) keep(c, grade, why);
		for (const seq of R.idsCached(ch) || []) {
			const t0 = R.parse(seq);
			if (!t0 || typeof t0 === 'string') continue;
			const t = flat(t0);   // ⿳艹罒𪜀 is 艹 above ⿱罒𪜀
			// a part before or above taken away
			if ((t.op === '⿰' || t.op === '⿱') && typeof t.args[0] === 'string' && add.has(t.args[0])) {
				const rest = t.args[1];
				for (const c of typeof rest === 'string' ? [rest] : look(rest)) keep(c, add.get(t.args[0]), `−${t.args[0]}`);
			}
		}
		// a part put before or above
		for (const [p, grade] of add) for (const op of ['⿰', '⿱']) for (const c of look({ op, args: [p, ch] })) keep(c, grade, `+${p}`);
		return out;
	}

	// how alike two lists of readings are: 3 the same reading, 2 the same without the tone, else up to 1 by the letters alike
	const base = r => r.normalize('NFD').replace(/[̣̀́̃̉]/g, '').normalize('NFC').toLowerCase().trim();
	function lev(a, b) {
		const d = Array.from({ length: b.length + 1 }, (_, i) => i);
		for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
		return d[b.length];
	}
	function readingScore(as, bs) {
		let best = 0;
		for (const a of as) for (const b of bs) {
			const x = a.toLowerCase().trim(), y = b.toLowerCase().trim();
			if (x === y) return 3;
			const ba = base(x), bb = base(y);
			best = Math.max(best, ba === bb ? 2 : 1 - lev(ba, bb) / Math.max(ba.length, bb.length, 1));
		}
		return best;
	}
	root.ChunomVariants = { find, readingScore, key, isIds, RANK };
})(typeof window !== 'undefined' ? window : globalThis);
