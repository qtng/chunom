/*
	IdsResolve – which Unicode character an IDS sequence describes (⿰弓畺 → 彊), in the browser, no dependencies.

	The table (about 105,000 sequences of the IDS data of BabelStone, free to use; 1.7 MB, about 0.6 MB compressed) is loaded only when it is
	first asked for, from cdn.qatt.org (ids/resolve/v1.txt: "<IDS>\t<characters>" per line, made by the private repository). A page that never
	asks loads nothing; ime.js asks only with its option idsResolve.

	Usage:
		<script src="/chunom/js/ids-resolve.js"></script>   (from qatt.org: https://chunom.org/chunom/js/ids-resolve.js)
		await IdsResolve.chars('⿰弓畺')     // ['彊']; [] when no character has this sequence
		await IdsResolve.char('⿰弓畺')      // '彊' or null
		IdsResolve.cached('⿰弓畺')          // the same at once, undefined while the table is not loaded yet
		IdsResolve.load()                   // loads the table (a promise), e.g. when a field gets the focus
		IdsResolve.complete('ab⿰弓畺', 6)   // { from: 2, ids: '⿰弓畺' }: the complete IDS that ends at the position, or null
		await IdsResolve.ids('彊')           // ['⿰弓畺']: the other way, the sequences of a character (one level), the shortest first
		IdsResolve.idsCached('彊')           // the same at once, undefined while the table is not loaded yet

	A sequence whose parts are sequences themselves is resolved from the inside: ⿰弓⿱一畺 finds the character of ⿱一畺 first, if there is one.
*/
(function (root) {
	'use strict';
	const URL_ = 'https://cdn.qatt.org/ids/resolve/v1.txt';
	const ARITY = { '⿰': 2, '⿱': 2, '⿲': 3, '⿳': 3, '⿴': 2, '⿵': 2, '⿶': 2, '⿷': 2, '⿸': 2, '⿹': 2, '⿺': 2, '⿻': 2, '⿼': 2, '⿽': 2, '⿾': 1, '⿿': 1, '㇯': 2 };
	let table = null, loading = null, reverse = null;

	function load() {
		if (table) return Promise.resolve(table);
		return loading || (loading = fetch(URL_).then(r => { if (!r.ok) throw new Error('IDS table: ' + r.status); return r.text(); }).then(text => {
			const m = new Map();
			for (const line of text.split('\n')) { const t = line.indexOf('\t'); if (t > 0) m.set(line.slice(0, t), [...line.slice(t + 1)]); }
			return (table = m);
		}).catch(e => { loading = null; throw e; }));
	}

	// the parse tree of a sequence (characters as strings), or null when it is not a complete IDS
	function parse(s) {
		const chars = [...s.replace(/\s+/g, '')];
		let i = 0;
		const node = () => {
			if (i >= chars.length) throw 0;
			const c = chars[i++];
			if (!ARITY[c]) return c;
			const args = [];
			for (let k = 0; k < ARITY[c]; k++) args.push(node());
			return { op: c, args };
		};
		try { const t = node(); return i === chars.length ? t : null; } catch { return null; }
	}
	const str = n => typeof n === 'string' ? n : n.op + n.args.map(str).join('');

	// the characters of a tree: the sequence as written, else with its parts resolved first
	function lookup(n) {
		if (typeof n === 'string') return [n];
		const direct = table.get(str(n));
		if (direct) return direct;
		const inner = { op: n.op, args: n.args.map(a => { if (typeof a === 'string') return a; const r = lookup(a); return r.length ? r[0] : a; }) };
		return table.get(str(inner)) || [];
	}
	function cached(ids) {
		if (!table) return undefined;
		const t = parse(ids);
		return !t || typeof t === 'string' ? [] : lookup(t);
	}
	const chars = ids => load().then(() => cached(ids));

	// the other way: the sequences that describe a character, the shortest first (the reverse table is made on the first question)
	function idsCached(ch) {
		if (!table) return undefined;
		if (!reverse) {
			reverse = new Map();
			for (const [ids, cs] of table) for (const c of cs) { const l = reverse.get(c); if (l) l.push(ids); else reverse.set(c, [ids]); }
			for (const l of reverse.values()) l.sort((a, b) => [...a].length - [...b].length);
		}
		return reverse.get(ch) || [];
	}
	const ids = ch => load().then(() => idsCached(ch));
	const char = ids => chars(ids).then(r => r[0] || null);

	// the complete IDS that ends at pos (from the last operator back that makes one), or null
	function complete(text, pos) {
		const before = [...text.slice(0, pos)];
		for (let k = before.length - 1; k >= 0 && k >= before.length - 40; k--) {
			if (!ARITY[before[k]]) continue;
			const ids = before.slice(k).join('');
			if (parse(ids)) {   // the longest complete one: an operator further back may take it in
				let best = { k, ids };
				for (let j = k - 1; j >= 0 && j >= before.length - 40; j--) if (ARITY[before[j]] && parse(before.slice(j).join(''))) best = { k: j, ids: before.slice(j).join('') };
				return { from: before.slice(0, best.k).join('').length, ids: best.ids };
			}
		}
		return null;
	}

	root.IdsResolve = { load, chars, char, cached, complete, parse, ids, idsCached };
})(typeof window !== 'undefined' ? window : globalThis);
