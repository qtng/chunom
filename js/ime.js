/*
	VietIme – Telex input and Chữ Nôm candidates for text fields, no dependencies.

	Usage:
		<script src="/chunom/js/ime.js"></script>
		const ime = new VietIme(document.querySelector('input'), { defer: true });

	Options:
		telex [true]           Telex input; 'compound' only converts tones and đ (no aa, ee, oo, w)
		candidates [true]      Chữ Nôm candidate list for the word before the caret; a function is asked every time (e.g. () => !wide())
		candidateHook          (items, word) => items: change, sort or extend the candidates (also called with word '' for an empty field)
		renderItem             (item, index, el) => element: el is the entry ime.js would show; return it (changed or not, or nothing),
		                       another element, or null to leave the candidate out. Called with item null before every new list and when
		                       the list closes. With the list off (candidates false) ime.js places nothing: the page puts the elements
		                       where it wants, ime.js still inserts the candidate on a click (no keys, all candidates, not paged)
		defer [false]          true: load dictionaries on first focus; 'wait': also read-only while loading
		dictionaries           JSON dictionaries ({order, sources: {key: {items, defs}}} (cdn.qatt.org/dict/dict-ime.json), or the old {dict: "|reading:glyph,glyph|…", defs: {readingGlyph: definition}})
		fontList [[]]          fonts for Nôm glyphs, also applied to the field while ime.js shows its list (candidates; not with renderItem alone)
		returnSelect [false]   Enter selects the first candidate
		spaceSelect [false]    Space selects the first candidate
		showDefinitions [true]   the definition of a candidate as its tooltip (the list shows no definitions)
		timeout [0]            milliseconds without typing or key presses after which the list closes itself; 0: never
		handwriting [on]       the handwriting pad (js/ime-handwriting.js, loaded when first opened): by default the list of candidates has a
		                       pen that opens it; 'button' (or true) also a pen button at the right edge of the field that opens and closes it;
		                       'api' no button in the field, ime.handwriting() opens it; false none at all (also not in the list). A field with the attribute
		                       data-vietime-handwriting gets 'button' (its value: 'button' or 'api')
		handwritingHost [none] an element of the page: the pad is put into it as a part of the page (no box over it; it closes only by the
		                       pen or ime.handwriting(false)); the field gets the event vietime-preview when the first candidate is written
		                       into it as a preview (no input event), e.g. for a search that follows it
		handwritingLazy [false] an open pad reads the model only at the first stroke (else when it opens)
		ids [false]            the IDS mode: the list is shown as soon as the field has the focus, also without input; while no word is typed
		                       before the caret it holds the IDS characters ⿰ ⿱ ⿺ ⿸ ⿹ ⿵ ⿶ ⿷ ⿴ ⿻ ⿲ ⿳ (a click writes one at the caret); the handwriting pad puts them
		                       first in its row of symbols (in this order) and its space key shows "⿰⿱⿺…" (the key does the same)
		idsResolve [false]     a complete IDS before the caret (⿰弓畺) offers the Unicode character it describes (彊) as the first candidate; a click
		                       replaces the sequence with it. Loads js/ids-resolve.js and its table (about 0.6 MB) only when first needed.
		                       The other way: two spaces right after a CJK character replace it with its IDS (彊 → ⿰弓畺; again after the last
		                       part: ⿰弓⿱一畕…); also ". " that a phone keyboard makes of two spaces, but only when it turns the space just typed
		                       after the character into it (a period typed by hand never does). Backspace right after it gives the character back

	Without JavaScript of the page: <input data-vietime-handwriting> gets a VietIme (no Telex, no list) with the pen button; a button (or any
	element) <button data-vietime-handwriting-for="id-of-a-field"> opens and closes the pad of that field (a VietIme the page made, else a new one).

	Rich text editors (contenteditable): pass an adapter object instead of a field. It has value, selectionStart, selectionEnd, setSelectionRange()
	(the text of the current block and the selection in it), get/set/removeAttribute, style, getBoundingClientRect() (the caret), and:
		imeTarget              the element that has the focus and fires the events (beforeinput, input, keydown, click, blur, composition…)
		replaceRange(text, from, to)  replaces value[from, to) with text (instead of execCommand on a field)

	Keys: 1–9, 0 select a candidate, ↑/↓ move, Enter selects the marked one, PageUp/PageDown or + / - page, Esc closes. On a device with touch only no pages: one strip that is scrolled (+ / - scroll it).
	Every change to the field fires a regular input event and can be undone.

	Methods:
		ime.update({ telex: false, candidates: false })
		ime.handwriting()            opens or closes the handwriting pad (true: open, false: close); a promise
		VietIme.load()               loads the default dictionaries, returns a promise
		VietIme.lookup('chữ nôm')    [{glyph, reading, definition}], found by the letters without marks ("nuoc" finds "nước"), in the order of the candidates
		VietIme.lookupGlyph('越')    entries whose glyphs contain the characters
		VietIme.telex('vieetj')      'việt'

	Styling via CSS variables on .vietime (or an ancestor): --vietime-bg, --vietime-color, --vietime-border,
	--vietime-active, --vietime-ring, --vietime-remainder (by default the colours of the browser, Canvas/CanvasText: dark in a dark theme)

	The Telex engine is ported from VietUni.
*/
(() => {
	'use strict';

	let idsResolveScript = null;   // the option idsResolve: js/ids-resolve.js, loaded once
	const IDS_CHARS = [...'⿰⿱⿺⿸⿹⿵⿶⿷⿴⿻⿲⿳'];   // the option ids: the list of an empty word, the common ones first (the owner)

	// ---------- Telex engine (VietUni) ----------

	// 12 vowels (a â ă e ê i o ô ơ u ư y), lower and upper case, in 6 tone sets
	// (none, sắc, huyền, nặng, hỏi, ngã), then d đ D Đ. Index 0 is unused.
	const VIET_CODES = [0].concat([
		97, 226, 259, 101, 234, 105, 111, 244, 417, 117, 432, 121, 65, 194, 258, 69, 202, 73, 79, 212, 416, 85, 431, 89,
		225, 7845, 7855, 233, 7871, 237, 243, 7889, 7899, 250, 7913, 253, 193, 7844, 7854, 201, 7870, 205, 211, 7888, 7898, 218, 7912, 221,
		224, 7847, 7857, 232, 7873, 236, 242, 7891, 7901, 249, 7915, 7923, 192, 7846, 7856, 200, 7872, 204, 210, 7890, 7900, 217, 7914, 7922,
		7841, 7853, 7863, 7865, 7879, 7883, 7885, 7897, 7907, 7909, 7921, 7925, 7840, 7852, 7862, 7864, 7878, 7882, 7884, 7896, 7906, 7908, 7920, 7924,
		7843, 7849, 7859, 7867, 7875, 7881, 7887, 7893, 7903, 7911, 7917, 7927, 7842, 7848, 7858, 7866, 7874, 7880, 7886, 7892, 7902, 7910, 7916, 7926,
		227, 7851, 7861, 7869, 7877, 297, 245, 7895, 7905, 361, 7919, 7929, 195, 7850, 7860, 7868, 7876, 296, 213, 7894, 7904, 360, 7918, 7928,
		100, 273, 68, 272
	]);
	const LAST_VOWEL = 144, LENGTH = 149;
	const vietChar = i => VIET_CODES[i] ? String.fromCharCode(VIET_CODES[i]) : null;
	const VIET_LETTERS = new Set(VIET_CODES.slice(1).map(c => String.fromCharCode(c)));

	const MODES = {
		telex: { keys: 'sfjrxzaeowd', actions: [1, 2, 3, 4, 5, 6, 9, 10, 11, 8, 15] },
		compound: { keys: 'sfjrxzd', actions: [1, 2, 3, 4, 5, 6, 15] }
	};
	const LOOKBACK = 30;
	// [typ, from, to] vowel changes: â ă ê ô ơ ư đ
	const VMAP = [[7, 7, 7, 8, 8, 8, 9, 10, 11, 15], [0, 3, 6, 0, 6, 9, 0, 3, 6, 0], [1, 4, 7, 2, 8, 10, 1, 4, 7, 1]];

	function isVowel(chr) {
		let i = LAST_VOWEL;
		while (chr != vietChar(i) && i) i--;
		return i;
	}

	function isVD(chr) {
		let i = LAST_VOWEL;
		while (chr != vietChar(i) && i < LENGTH) i++;
		return i < LENGTH ? i : 0;
	}

	// base vowel 0–11 (case and tone removed), -1 for other characters
	const base = i => (i - 1) % 12;

	function vowelPair(c1, c2, pairs) {
		if (!c1 || !c2) return 0;
		const i1 = isVowel(c1), i2 = isVowel(c2);
		return pairs.some(([a, b]) => base(i1) == a && base(i2) == b) ? [i1, i2] : 0;
	}
	const isAyhAuhUuhUahUihOih = (c1, c2) => vowelPair(c1, c2, [[0, 9], [0, 11], [9, 9], [9, 0], [9, 5], [6, 5]]);
	const isAeEiOu = (c1, c2) => vowelPair(c1, c2, [[0, 3], [3, 5], [6, 9]]);
	const isUO = (c1, c2) => vowelPair(c1, c2, [[9, 6], [9, 7], [9, 8], [10, 6], [10, 7], [10, 8]]);

	// tone: [changed, new char, keep key]
	function getDau(ind, typ) {
		const accented = ind >= 25, indI = (ind - 1) % 24 + 1;
		if (typ == 6 && !accented) return [0];
		let newInd = (typ == 6 ? 0 : typ) * 24 + indI;
		if (newInd == ind) newInd = indI;
		return [1, vietChar(newInd), newInd > 24 || typ == 6];
	}

	// â ă ê ô ơ ư đ, also uô / ươ: [changed, new chars, keep key]
	function getAEOWD(ind, typ, isuo) {
		const i1 = isuo ? ind[0] : ind;
		const vc1 = typ == 15 ? (i1 - 1) % 2 : (i1 - 1) % 12;
		if (isuo) {
			const b = ind[1] - (ind[1] - 1) % 12;
			let c = 0;
			if (typ == 7 || typ == 11) c = vietChar(i1 - vc1 + 9) + vietChar(b + 7);
			else if (typ == 8) c = vietChar(i1 - vc1 + 10) + vietChar(b + 8);
			return [c != 0, c, 1];
		}
		let shif = 0, del;
		for (let i = 0; shif == 0 && i < VMAP[0].length; i++) {
			if (VMAP[0][i] != typ) continue;
			if (VMAP[1][i] == vc1) shif = VMAP[2][i] - vc1;
			else if (VMAP[2][i] == vc1) shif = VMAP[1][i] - vc1;
		}
		if (shif == 0) {
			if (typ == 7 && (vc1 == 2 || vc1 == 8)) shif = -1;
			else if ((typ == 9 && vc1 == 2) || (typ == 11 && vc1 == 8)) shif = -1;
			else if (typ == 8 && (vc1 == 1 || vc1 == 7)) shif = 1;
			del = 1;
		} else {
			del = shif > 0;
		}
		return [shif != 0, vietChar(i1 + shif), del];
	}

	// position of the vowel the key changes: [vowel index, position, length, uo pair]
	function findCharToChange(value, typ) {
		const last = [0, 1, 2, 3, 4].map(k => value.charAt(value.length - k - 1));
		let i = 0, c = last[0], chr = 0;
		if (c == '\\') return [c, value.length - 1, 1];

		if (typ == 15) {
			if (!(chr = isVD(c))) return null;
		} else {
			while ('cghmnptCGHMNPT'.indexOf(c) >= 0) {
				if (c < 'A' || i >= 3 || !(c = last[++i])) return null;
			}
		}
		c = last[0].toLowerCase();
		const pc = last[1].toLowerCase(), ppc = last[2].toLowerCase(), pppc = last[3].toLowerCase();

		if (i > 0 && typ > 8) return null;
		if (i > 0) {
			if (c == 'h' && isUO(pppc, ppc)) {
				i += 1;
			} else if (c == 'h' && isAyhAuhUuhUahUihOih(ppc, pc)) {
				i += 1;
				chr = isVowel(ppc);
			} else if (isAeEiOu(ppc, pc)) {
				i += 1;
				chr = isVowel(ppc);
			}
		} else if (typ != 15) {
			if (isAeEiOu(ppc, pc)) {
				i += 2;
				chr = isVowel(ppc);
			} else if (isAeEiOu(pc, c)) {
				i++;
			} else {
				chr = isVowel(last[1]);
				if (chr && 'uyoia'.indexOf(c) >= 0 && !isUO(pc, c) && !((pc == 'o' && c == 'a') || (pc == 'u' && c == 'y'))
					&& !((ppc == 'q' && pc == 'u') || (ppc == 'g' && pc == 'i'))) i++;
			}
			if (c == 'a' && (typ == 9 || typ == 7)) i = 0;
		}
		c = last[i];
		if ((i == 0 || chr == 0) && typ != 15) chr = isVowel(c);
		if (!chr) return null;

		let len = 1, isuo = 0;
		if (i > 0 && (typ == 7 || typ == 8 || typ == 11)) {
			if (i + 1 >= last.length) return null; // VietUni read past its 5-char window here and ignored the key
			isuo = isUO(last[i + 1], c);
			if (isuo) {
				chr = isuo;
				len++;
				i++;
				isuo = 1;
			}
		}
		return [chr, value.length - i - 1, len, isuo];
	}

	// Applies one key to the text before the caret; returns the new text or null if the key is typed as is.
	function telexKey(value, key, mode = MODES.telex) {
		if (key.length != 1 || key.charCodeAt(0) < 49 || !value || /\s$/.test(value)) return null;
		let changed = 0;
		const action = mode.actions[mode.keys.indexOf(key.toLowerCase())];
		if (action) {
			const info = findCharToChange(value, action);
			if (info && info[0]) {
				const t = info[0] == '\\' ? [1, key, 1] : action > 6 ? getAEOWD(info[0], action, info[3]) : getDau(info[0], action);
				if ((changed = t[0])) value = value.substr(0, info[1]) + t[1] + value.substr(info[1] + info[2]) + (t[2] ? '' : key);
			}
		}
		// "gn" after a Vietnamese vowel becomes "ng"
		const val = 'nNcC'.indexOf(key) >= 0 ? value + key : value;
		const er = /[^\x01-\x7f](gn)$/i.exec(val);
		if (er) return val.substr(0, val.length - 2) + er[1].charAt(1) + er[1].charAt(0);
		return changed ? value : null;
	}

	// Converts a whole word typed in Telex, e.g. "nguwowif" → "người"
	function telexWord(raw, mode) {
		let out = '';
		for (const ch of raw) out = telexKey(out, ch, mode) ?? out + ch;
		return out;
	}

	// ---------- Dictionaries ----------

	const BASE = new URL('./', document.currentScript?.src || location.href); // the folder js/ of chunom
	const DICTIONARIES = ['https://cdn.qatt.org/dict/dict-ime.json'];   // written by the sync of the dictionary (admin), from the database
	// typed punctuation → ideographic forms, plus a few symbols
	const BUILTIN = "|-_ideographicHyphen:－|&_ideographicAmpersand:＆|\"_ideographicQuoteEnd:」|\"_ideographicQuoteStart:「|\"_ideographicDoubleQuote:＂|<_ideographicBracket:〈|>_ideographicBracket:〉|<_ideographicBracket:《|>_ideographicBracket:》|[_ideographicBracket:【|]_ideographicBracket:】|(_ideographicBracket:（|)_ideographicBracket:）|__ideographicSpace:　|._ideographicDot:。|,_ideographicList:、|?_ideographicQuestionMark:？|!_ideographicExclamationMark:！|=_unknownCharacterSymbol:〓|;_ideographicSemicolon:；|*_ideographicAsterisk:＊|/_ideographicSlash:／|:_ideographicColon:：|__backslash:\\|__iterationMark:ヌ,ㇶ,〻,ゝ,々|__unknownSymbol:〓|__nhayMark:𡿨|\\_plus:+|\\_iterationMark:ヌ,ㇶ,〻,ゝ,々|\\_unknownSymbol:〓|\\_nhayMark:𡿨|\\_idsSymbol:⿰,⿱,⿻,⿴,⿺,⿸,⿹,⿵,⿷,⿶,⿳,⿲|__idsSymbol:⿰,⿱,⿻,⿴,⿺,⿸,⿹,⿵,⿷,⿶,⿳,⿲|%_idsSymbol:⿰,⿱,⿻,⿴,⿺,⿸,⿹,⿵,⿷,⿶,⿳,⿲|idsSymbol:⿰,⿱,⿻,⿴,⿺,⿸,⿹,⿵,⿷,⿶,⿳,⿲|nháy:𡿨,口,亇,厶|nhayMark:𡿨,口,亇,厶|geta:〓|iteration:ヌ,ㇶ,〻,ゝ,々|nôm:喃";

	// "chữNôm" → "chữ nôm"
	const readingOf = key => key.replace(/(\p{Lu})/gu, ' $1').trim().toLowerCase();
	const isLetter = ch => /[a-zA-Z0-9]/.test(ch) || VIET_LETTERS.has(ch);

	// ---------- The search key of a reading ----------
	// A reading is found by its letters without any mark ("đ" counts as "d"): "nuoc" finds "nước", "d" finds "đường". A mark that was typed
	// ("ư", "â", "đ") must be on the same letter, a tone that was typed in the same syllable (wherever it is written: "hoà" = "hòa").
	// In the order of the Telex keys: đường = đuong + d w w + f (the letters, the marks of the letters in their order, the tone of the syllable).
	// Equal candidates are sorted by the letters, then the marks in the order of the alphabet (a ă â, d đ, e ê, o ô ơ, u ư),
	// then the tones (ngang, sắc, huyền, hỏi, ngã, nặng).
	const TONE = { '́': 1, '̀': 2, '̉': 3, '̃': 4, '̣': 5 };
	const VARIANT = { 'ă': 1, 'â': 2, 'đ': 1, 'ê': 1, 'ô': 1, 'ơ': 2, 'ư': 1 };
	// { fold: the letters without marks, letters: [each letter without its tone], syl: [the syllable of each letter], tones: [the tone of each syllable],
	//   toneAt: [[letter, tone], …], strokes: the Telex keys of the whole reading (a letter, a mark and a tone are one each: cầu = c a u a f = 5), sort }
	// (a new syllable starts at a capital: "chữNôm")
	function searchKey(text) {
		let fold = '', marks = '', s = 0;
		const letters = [], syl = [], tones = [0], toneAt = [];
		for (const ch of text.normalize('NFC')) {
			if (letters.length && /\p{Lu}/u.test(ch)) { s++; tones.push(0); }
			const d = ch.normalize('NFD');
			let mods = '', tone = 0;
			for (const c of d.slice(1)) if (TONE[c]) tone = TONE[c]; else mods += c;
			const letter = (d[0] + mods).normalize('NFC').toLowerCase();
			if (tone) { tones[s] = tone; toneAt.push([letters.length, tone]); }
			fold += letter == 'đ' ? 'd' : d[0].toLowerCase();
			marks += VARIANT[letter] || 0;
			letters.push(letter);
			syl.push(s);
		}
		const strokes = letters.length + [...marks].filter(m => m != '0').length + tones.filter(Boolean).length;
		return { fold, letters, syl, tones, toneAt, strokes, sort: fold + '\0' + marks + '\0' + tones.join('') };
	}

	const tick = () => new Promise(resolve => { const c = new MessageChannel(); c.port1.onmessage = () => resolve(); c.port2.postMessage(0); });   // give the page a turn

	class Dictionary {
		constructor(urls) {
			this.urls = urls;
			this.byFold = new Map();  // letters without marks → [[reading, glyph, number in the order of the data], …]
			this.info = new Map();    // reading → searchKey(reading)
			this.all = [];            // every entry [reading, glyph, number] in the order of the data (for byChar)
			this.byChar = null;       // character → [[reading, glyph], …]; built on demand (only lookupGlyph needs it)
			this.defs = new Map();    // reading + glyph → definition
			this.pairs = new Set();
			this.keys = null;         // the sorted keys of byFold, built on demand
			this.add(BUILTIN);
		}

		// Loads the JSON dictionaries once; failures are logged and skipped
		load() {
			return this.ready ??= Promise.all(this.urls.map(url => fetch(url)
				.then(r => r.ok ? r.json() : Promise.reject(new Error(`${r.status} ${url}`)))
				.catch(e => console.warn('VietIme: dictionary not loaded', e))))
				.then(async data => {
					// {order: [key, …], sources: {key: {items, defs?}}}: the sources in their order (the order of the candidates); else the old {dict, defs}
					const jobs = [];
					for (const d of data) {
						if (!d) continue;
						if (d.sources) for (const key of d.order || Object.keys(d.sources)) { const s = d.sources[key]; if (s) jobs.push([s.items || '', s.defs, key]); }
						else jobs.push([d.dict || '', d.defs]);
					}
					// Building the index takes 80 ms (a phone: half a second or more): in slices of about 8 ms, so that the page stays responsive;
					// the sources come in the order of their rank, so what is there while it runs is the best part
					for (const [items, defs, source] of jobs) {
						const entries = items.replace(/[\r\n]/g, '').split('|');
						for (let i = 0; i < entries.length;) {
							const stop = performance.now() + 8;
							do i = this.addEntries(entries, i, 256, source); while (i < entries.length && performance.now() < stop);
							if (i < entries.length || performance.now() >= stop) await tick();
						}
						this.addDefs(defs);
					}
					return this;
				});
		}

		add(dict, defs = {}) {
			const entries = dict.replace(/[\r\n]/g, '').split('|');
			this.addEntries(entries, 0, entries.length);
			this.addDefs(defs);
		}

		// Adds up to `count` entries from `from` (of the source `source`, the key of dict-ime.json); returns the index of the next one
		addEntries(entries, from, count, source) {
			const end = Math.min(entries.length, from + count);
			for (let i = from; i < end; i++) {
				const entry = entries[i];
				const sep = entry.indexOf(':', 1);
				if (sep < 0) continue;
				const key = entry.slice(0, sep).normalize('NFC');
				let info = this.info.get(key);
				if (!info) this.info.set(key, info = searchKey(key));
				for (const glyph of entry.slice(sep + 1).split(',')) {
					if (!glyph || this.pairs.has(key + ':' + glyph)) continue;
					this.pairs.add(key + ':' + glyph);
					if (!this.byFold.has(info.fold)) this.byFold.set(info.fold, []);
					const e = [key, glyph, this.pairs.size, source];
					this.byFold.get(info.fold).push(e);
					this.all.push(e);
				}
			}
			this.keys = null;
			this.byChar = null;
			return end;
		}

		addDefs(defs) {
			for (const [k, v] of Object.entries(defs || {})) this.defs.set(k, v);
		}

		// character → [[reading, glyph], …] in the order of the data, built at the first use
		chars() {
			if (!this.byChar) {
				this.byChar = new Map();
				for (const [key, glyph, , source] of this.all) for (const ch of new Set(glyph)) {
					if (!this.byChar.has(ch)) this.byChar.set(ch, []);
					this.byChar.get(ch).push([key, glyph, source]);
				}
			}
			return this.byChar;
		}

		// The entries that match the typed prefix (see searchKey), single characters and words of several syllables in one list (see compare);
		// every glyph once, at most 100. kind: 'single' (one syllable) or 'multi' (words of several syllables) only; else both
		candidates(prefix, kind) {
			const keys = this.keys ??= [...this.byFold.keys()].sort();
			const t = searchKey(prefix.toLowerCase()), n = t.letters.length;
			let lo = 0, hi = keys.length;
			while (lo < hi) {
				const mid = (lo + hi) >> 1;
				if (keys[mid] < t.fold) lo = mid + 1; else hi = mid;
			}
			const list = [];
			for (let i = lo; i < keys.length && keys[i].startsWith(t.fold); i++) {
				for (const [key, glyph, order, source] of this.byFold.get(keys[i])) {
					const info = this.info.get(key), multi = info.syl[info.syl.length - 1] > 0;
					if (kind && (kind == 'multi') != multi) continue;
					let ok = true, exact = true;
					for (let j = 0; j < n && ok; j++) {
						if (info.letters[j] != t.letters[j]) { exact = false; if (t.letters[j] != t.fold[j]) ok = false; }   // a typed mark must be there
					}
					if (!ok) continue;
					const typedTone = new Map();
					for (const [j, tone] of t.toneAt) typedTone.set(info.syl[j], tone);
					for (const [s, tone] of typedTone) if (info.tones[s] != tone) ok = false;   // a typed tone must be there
					if (!ok) continue;
					for (let s = 0; s <= info.syl[n - 1] && exact; s++) if ((typedTone.get(s) || 0) != info.tones[s]) exact = false;
					// the keys typed so far: the letters, the marks typed on them, the tones typed (one per syllable)
					const typed = n + t.letters.filter(l => VARIANT[l]).length + typedTone.size;
					const chars = [...key], definition = this.defs.get(key + glyph) || '', used = usedOf(key, glyph);
					list.push({ glyph, key, multi, head: chars.slice(0, n).join(''), remainder: chars.slice(n).join(''), definition,
						exact, used, rest: info.letters.length - n, share: Math.min(1, typed / info.strokes), score: definition ? (used + 1) * 1.5 : used,
						sort: info.sort, order, source });
				}
			}
			list.sort(compare);
			const seen = new Set();
			return list.filter(c => !seen.has(c.glyph) && seen.add(c.glyph)).slice(0, 100);
		}

		lookup(word) {
			word = (word || '').toLowerCase().replace(/[\s\-']/g, '');
			if (!word) return [];
			return spread(this.candidates(word)).map(c => ({ glyph: c.glyph, reading: readingOf(c.key), definition: c.definition.trim() }));
		}

		lookupGlyph(text) {
			if (!text) return [];
			return (this.chars().get(String.fromCodePoint(text.codePointAt(0))) || [])
				// skip symbol entries such as "-_ideographicHyphen"
				.filter(([key, glyph]) => glyph.includes(text) && isLetter(key[0]))
				.map(([key, glyph, source]) => ({ glyph, reading: readingOf(key), definition: (this.defs.get(key + glyph) || '').trim(), source }));
		}
	}

	// The order of the candidates: first those typed exactly and completely ("na" for na, not for nam) or used before, then the score
	// (use, a definition counts 1.5 times), then those written exactly as typed so far ("na" for nam), then the share of the Telex keys
	// already typed (a single character and a word of several syllables alike), then the order of the readings (letters, marks, tones)
	// and of the data
	const complete = c => c.exact && !c.rest;
	const first = c => complete(c) || c.used > 0;
	const compare = (a, b) => first(b) - first(a) || b.score - a.score || b.exact - a.exact || b.share - a.share
		|| (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0) || a.order - b.order;

	// The pages of 10: the other candidates (not typed completely, not used: "nam" for "na") get the place
	// 14 − floor(share × 10) + (page − 1) from the top (the more of them typed, the higher; one lower on every page), or the next free
	// place below it; with none free they wait for the next page. The complete or used ones fill the other places in their order. Only
	// while there are enough of them to fill a page: from the first page where they are too few (or none: "nuoc") on, the plain order
	// (compare), so that nothing is pushed down by the places. offset: places already taken (the words typed to the end before).
	function spread(list, offset = 0) {
		const top = list.filter(first), out = [];
		let rest = list.filter(c => !first(c)), page = Math.floor(offset / 10) + 1, taken = offset % 10;
		while (top.length || rest.length) {
			const slots = Array.from({ length: 10 }, (_, i) => i < taken ? true : null), waiting = [];
			for (const c of rest) {
				const at = 14 - Math.floor(c.share * 10) + page - 1;
				let i = Math.max(1, at) - 1;
				while (i < 10 && slots[i]) i++;
				if (i < 10) slots[i] = c; else waiting.push(c);
			}
			if (top.length < slots.filter(s => !s).length) { out.push(...top, ...rest); break; }   // too few to fill the page: the plain order
			rest = waiting;
			for (let i = taken; i < 10; i++) slots[i] ||= top.shift();
			out.push(...slots.slice(taken));
			taken = 0;
			page++;
		}
		return out;
	}

	const dictionaries = new Map();
	function dictionaryFor(urls) {
		const id = urls.join(' ');
		if (!dictionaries.has(id)) dictionaries.set(id, new Dictionary(urls));
		return dictionaries.get(id);
	}

	// How much each candidate is used, one localStorage key: {"reading:glyph": value}. Older entries {glyph: count} (without the reading)
	// are removed.
	const USAGE_KEY = 'vietime-usage';
	let usage = null;
	function getUsage() {
		if (!usage) {
			try { usage = JSON.parse(localStorage.getItem(USAGE_KEY)) || {}; } catch { usage = {}; }
			for (const k of Object.keys(usage)) if (k.indexOf(':', 1) < 0) delete usage[k];
		}
		return usage;
	}
	const usedOf = (key, glyph) => key != null && getUsage()[key + ':' + glyph] || 0;
	// The chosen candidate gains 1. If it was not the first, the ones shown above it among the first 10 lose some: the more of the
	// chosen word was typed (share of its keys), the more (× 0.8 at 100 %, × 0.96 at 20 %); a value under 0.05 is forgotten.
	function countUsage(chosen, above) {
		const u = getUsage(), factor = 1 - 0.2 * (chosen.share ?? 1);
		for (const c of above) {
			if (c.key == null) continue;   // an item a candidateHook added
			const k = c.key + ':' + c.glyph, value = Math.round(usedOf(c.key, c.glyph) * factor * 1000) / 1000;
			if (value >= 0.05) u[k] = value; else delete u[k];
		}
		if (chosen.key != null) u[chosen.key + ':' + chosen.glyph] = usedOf(chosen.key, chosen.glyph) + 1;   // not an item a candidateHook added
		try { localStorage.setItem(USAGE_KEY, JSON.stringify(u)); } catch { /* storage unavailable */ }
	}

	// ---------- Input field ----------

	const PUNCTUATION = ' \\`^°-_.,:;?!/+*#=<>(){}[]\'"&~%|';
	const DEFAULT_FONTS = ['var(--font-cjk, "Pen")', 'sans-serif', 'Heiti TC', 'Heiti SC', 'hanaminb', 'hanamina', 'MingLiU-ExtB', 'PMingLiU-ExtB', 'SimSun-ExtB'];   // Hannom Pen (chunom-assets/fonts/fonts.css, loaded only for CJK characters) first
	const fontFamily = list => list.map(f => /^(serif|sans-serif|monospace|system-ui|var\(.*\))$/.test(f) ? f : `"${f}"`).join(', ');   // var(--font-cjk, …): the CJK font of /chunom/css/site.css, the name for a page without it
	const TYPING_ATTRIBUTES = { autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false' };

	// styles a textarea mirror needs to wrap its text exactly like the textarea
	const MIRROR_STYLES = ['boxSizing', 'width', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle',
		'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant',
		'letterSpacing', 'wordSpacing', 'lineHeight', 'textTransform', 'textIndent', 'tabSize', 'direction'];

	// the list and the handwriting pad (js/ime-handwriting.js) look alike: the candidates in a row (the reading above each), under them the
	// page buttons and the pen (the list) or the pad (handwriting)
	const STYLE = `
.vietime { position: absolute; z-index: 1070; width: max-content; min-width: 14em; max-width: min(37em, calc(100vw - 24px)); box-sizing: border-box; padding: .3em;
	font-family: system-ui, -apple-system, sans-serif; font-size: 16px; line-height: 1.2;
	background: var(--vietime-bg, Canvas); color: var(--vietime-color, color-mix(in srgb, CanvasText 87%, Canvas)); border: var(--vietime-border, 1px solid color-mix(in srgb, CanvasText 20%, Canvas));
	border-radius: .9em; box-shadow: 0 .4em 1.2em rgba(0, 0, 0, .2); user-select: none; -webkit-user-select: none }
.vietime[hidden] { display: none }
.vietime:not([hidden]) { display: flex; flex-direction: column; gap: .3em }
.vietime-strip { display: flex; gap: 0; overflow-x: auto; scrollbar-width: none; touch-action: pan-x }
.vietime-strip::-webkit-scrollbar { display: none }
.vietime-option { position: relative; flex: 0 0 auto; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; min-width: 3.3em;
	padding: .15em .1em .1em; border-radius: .55em; border: 1px solid transparent; background: none; color: inherit; font: inherit; cursor: pointer }
.vietime-option:hover { background: var(--vietime-active, rgba(10, 120, 255, .14)) }
.vietime-option[aria-selected="true"], .vietime-option.first { background: var(--vietime-active, rgba(10, 120, 255, .14)); border-color: var(--vietime-ring, rgba(10, 120, 255, .45)) }
.vietime-number { position: absolute; left: .3em; top: .05em; font-size: .58em; opacity: .5; font-variant-numeric: tabular-nums }
.vietime-reading { font-size: .68em; opacity: .75; white-space: nowrap; min-height: 1.2em; max-width: 9em; overflow: hidden; text-overflow: ellipsis }
.vietime-option .vietime-number + .vietime-reading { padding-left: .55em }
.vietime-glyph { font-size: 1.55em; line-height: 1.1; padding: 0 .15em; font-family: var(--vietime-font, sans-serif) }
.vietime-remainder { font-weight: bold; color: var(--vietime-remainder, #0d6efd) }
.vietime-hyphen { opacity: .5 }
.vietime-meaning { width: 0; min-width: 100%; font-size: .6em; line-height: 1.25; min-height: 1.25em; opacity: .65; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center }
.vietime-rare .vietime-glyph { opacity: var(--vietime-rare, .65) }
.vietime-rare .vietime-reading { opacity: calc(.75 * var(--vietime-rare, .65)) }
.vietime-rare:hover .vietime-glyph, .vietime-rare[aria-selected="true"] .vietime-glyph, .vietime-rare.first .vietime-glyph { opacity: 1 }
.vietime-rare:hover .vietime-reading, .vietime-rare[aria-selected="true"] .vietime-reading, .vietime-rare.first .vietime-reading { opacity: .75 }
.vietime-foot { display: flex; align-items: center; gap: .4em; padding-top: .3em; border-top: 1px solid color-mix(in srgb, CanvasText 12%, Canvas) }
.vietime-pager { display: flex; align-items: center; gap: .3em; font-size: .85em; font-variant-numeric: tabular-nums }
.vietime-key, .vietime-turn { display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 2.3em; height: 2em; padding: 0 .5em;
	border-radius: .6em; font: inherit; line-height: 1; cursor: pointer; color: inherit; background: Canvas; border: 1px solid color-mix(in srgb, CanvasText 20%, Canvas);
	box-shadow: 0 1px 0 color-mix(in srgb, CanvasText 12%, Canvas) }
.vietime-turn { font-size: 1.15em; min-width: 2em }
.vietime-turn[disabled] { opacity: .35; cursor: default }
.vietime-key:hover, .vietime-turn:not([disabled]):hover { background: var(--vietime-active, rgba(10, 120, 255, .14)) }
.vietime-key svg { width: 1.05em; height: 1.05em; fill: currentColor }
.vietime-foot .vietime-key { margin-left: auto }
.vietime-row { display: flex; align-items: center; gap: .3em }
.vietime-row .vietime-strip { flex: 1 1 auto; min-width: 0 }
.vietime-row > .vietime-key { flex: 0 0 auto; margin-left: .1em; position: relative; border-color: transparent; background: none; box-shadow: none }
.vietime-row > .vietime-key::before { content: ""; position: absolute; left: -.3em; top: -.2em; bottom: -.2em; border-left: 1px solid color-mix(in srgb, CanvasText 12%, Canvas) }
.vietime-pen { position: absolute; z-index: 1060; display: flex; align-items: center; justify-content: center; box-sizing: border-box; padding: 0; margin: 0;
	border: 0; border-radius: .5em; background: transparent; color: inherit; opacity: .55; cursor: pointer }
.vietime-pen:hover, .vietime-pen[aria-pressed="true"] { opacity: 1; background: var(--vietime-active, rgba(10, 120, 255, .14)) }
.vietime-pen[hidden] { display: none }
.vietime-pen svg { width: 60%; height: 60%; fill: currentColor }
@media (pointer: coarse) { .vietime-number { display: none } .vietime-option .vietime-number + .vietime-reading { padding-left: 0 } }
@media (max-width: 575.98px) { .vietime { width: calc(100vw - 24px); max-width: none } }`;

	let count = 0;
	const instances = new WeakMap();   // field (or editable element) -> its VietIme

	// the handwriting pad (js/ime-handwriting.js, with sealed.js next to it where the page has none), loaded once when first wanted
	let handwritingModule = null;
	const loadScript = src => new Promise((ok, fail) => {
		const s = document.createElement('script');
		s.src = src; s.onload = ok; s.onerror = () => fail(new Error(`cannot load ${src}`));
		document.head.append(s);
	});
	const loadHandwriting = () => handwritingModule || (handwritingModule = (window.Sealed ? Promise.resolve() : loadScript(new URL('sealed.js', BASE).href))
		.then(() => window.VietImeHandwriting || loadScript(new URL('ime-handwriting.js', BASE).href))
		.then(() => window.VietImeHandwriting)
		.catch(err => { handwritingModule = null; throw err; }));
	const PEN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.146.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1 0 .708l-10 10a.5.5 0 0 1-.168.11l-5 2a.5.5 0 0 1-.65-.65l2-5a.5.5 0 0 1 .11-.168zM11.207 2.5 13.5 4.793 14.793 3.5 12.5 1.207zm1.586 3L10.5 3.207 4 9.707V10h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.5h.293zm-9.761 5.175-.106.106-1.528 3.821 3.821-1.528.106-.106A.5.5 0 0 1 5 12.5V12h-.5a.5.5 0 0 1-.5-.5V11h-.5a.5.5 0 0 1-.468-.325"/></svg>';

	class VietIme {
		static DICTIONARIES = DICTIONARIES;
		static load = (urls = DICTIONARIES) => dictionaryFor(urls).load();
		static lookup = word => dictionaryFor(DICTIONARIES).lookup(word);
		static lookupGlyph = text => dictionaryFor(DICTIONARIES).lookupGlyph(text);
		// the sources of dict-ime.json whose characters are in common use (the basic vocabulary, the dictionaries, the texts of the Bookshelf);
		// a candidate of another source is a little paler (.vietime-rare); without a source (an old dictionary) it counts as common
		static COMMON = new Set(['chunom.org', 'chunomdb', 'bookshelf']);
		static rare = source => !!source && !VietIme.COMMON.has(source);
		// the beginning of a definition for the list: the first sense, without a leading "(…)" or "[…]"
		static brief = text => {
			text = (text || '').trim();
			const first = text.replace(/^(\([^)]*\)|\[[^\]]*\])\s*/, '').split(/[;,]/)[0].trim();
			const head = text.match(/^(\([^)]*\)|\[[^\]]*\])/);   // "[to sink; to have not]; also …": the first sense in the brackets
			return first || (head ? head[1].slice(1, -1).split(/[;,]/)[0].trim() : text);
		};
		static telex = (raw, mode = 'telex') => telexWord(raw, MODES[mode]);

		constructor(input, options = {}) {
			this.input = input;
			this.target = input.imeTarget || input;   // a field, or the editable element of an adapter
			this.options = { telex: true, candidates: true, defer: false, dictionaries: DICTIONARIES, fontList: [],
				returnSelect: false, spaceSelect: false, showDefinitions: true, timeout: 0, ids: false, ...options };
			this.dict = dictionaryFor(this.options.dictionaries);
			this.items = [];
			this.shown = [];
			this.chain = [];
			this.next = 0;
			this.page = 0;
			this.active = -1;
			this.saved = Object.fromEntries(Object.keys(TYPING_ATTRIBUTES).map(a => [a, input.getAttribute(a)]));
			if (this.options.handwriting === undefined && this.target.hasAttribute && this.target.hasAttribute('data-vietime-handwriting'))
				this.options.handwriting = this.target.getAttribute('data-vietime-handwriting') || 'button';
			instances.set(this.target, this);

			if (!document.getElementById('vietime-style')) {
				const style = document.createElement('style');
				style.id = 'vietime-style';
				style.textContent = STYLE;
				document.head.prepend(style);
			}
			this.list = document.createElement('div');
			this.list.id = `vietime-${++count}`;
			this.list.className = 'vietime';
			this.list.setAttribute('role', 'listbox');
			this.list.hidden = true;
			// in a modal <dialog> (the top layer) a list in the body would lie under it: there it goes into the dialog, placed in the viewport
			const host = input.closest && input.closest('dialog');
			if (host) this.list.style.position = 'fixed';
			(host || document.body).append(this.list);
			this.list.addEventListener('mousedown', e => e.preventDefault());   // the field keeps the focus

			const target = this.target;
			target.addEventListener('beforeinput', e => this.onBeforeInput(e));
			target.addEventListener('input', () => { if (this.options.idsResolve) this.splitIds(); this.refresh(); });
			target.addEventListener('compositionstart', () => this.composing = true);
			target.addEventListener('compositionend', e => this.onCompositionEnd(e));
			target.addEventListener('keydown', e => this.onKeyDown(e));
			target.addEventListener('click', () => this.refresh());
			target.addEventListener('focus', () => { if (this.options.ids) this.refresh(); });   // the IDS mode: the list at once
			target.addEventListener('blur', () => this.hide());
			// a touch or click anywhere outside the list and the field closes it, e.g. to scroll the page
			document.addEventListener('pointerdown', e => { if (!this.list.hidden && !this.target.contains(e.target) && !this.list.contains(e.target)) this.hide(); }, true);
			this.update();
		}

		update(options = {}) {
			Object.assign(this.options, options);
			const { telex, defer, fontList } = this.options, input = this.input, candidates = this.options.candidates || this.options.renderItem;
			for (const [a, v] of Object.entries(TYPING_ATTRIBUTES)) {
				const value = telex ? v : this.saved[a];
				if (value == null) input.removeAttribute(a); else input.setAttribute(a, value);
			}
			const fonts = fontFamily([...fontList, ...DEFAULT_FONTS]);
			this.list.style.setProperty('--vietime-font', fonts);
			input.style.fontFamily = this.options.candidates ? fonts : '';   // a page that shows the candidates itself (renderItem) keeps the font of its field
			if (candidates) {
				input.setAttribute('role', 'combobox');
				input.setAttribute('aria-autocomplete', 'list');
				input.setAttribute('aria-controls', this.list.id);
				input.setAttribute('aria-expanded', 'false');
				if (!defer) this.load();
				else if (!this.dict.ready) this.target.addEventListener('focus', () => this.load(), { once: true });
			} else {
				for (const a of ['role', 'aria-autocomplete', 'aria-controls', 'aria-expanded', 'aria-activedescendant']) input.removeAttribute(a);
				this.hide();
			}
			const pen = this.options.handwriting === true || this.options.handwriting === 'button';
			if (pen && !this.pen && !input.replaceRange) this.addPen();
			else if (!pen && this.pen) this.removePen();
		}

		// ---------- the handwriting pad ----------

		// opens (true), closes (false) or toggles (nothing) the pad; a promise
		handwriting(on) {
			if (on === undefined) on = !this.handwritingOpen;
			if (!on) { if (this.hw) this.hw.close(); return Promise.resolve(); }
			return loadHandwriting().then(M => { if (!this.hw) this.hw = M.pad(this); this.hw.open(); });
		}

		get handwritingOpen() {
			return !!(this.hw && this.hw.isOpen);
		}

		// told by the pad when it opens or closes
		handwritingChanged(open) {
			if (this.pen) this.pen.setAttribute('aria-pressed', open);
			for (const b of document.querySelectorAll('[data-vietime-handwriting-for]')) if (b.dataset.vietimeHandwritingFor === this.target.id) b.setAttribute('aria-pressed', open);
			this.target.dispatchEvent(new CustomEvent('vietime-handwriting', { detail: { open } }));
		}

		// the pen button at the right edge of the field (in the page, over the field; the field gets room for it on the right)
		addPen() {
			const pen = this.pen = document.createElement('button'), input = this.input;
			pen.type = 'button';
			pen.className = 'vietime-pen';
			if (!input.closest || !input.closest('.modal, dialog')) pen.style.zIndex = '1010';   // under the menu bar of the page (1020+) when it scrolls by; over a dialog only in it
			pen.innerHTML = PEN;
			pen.title = window.Lang && Lang.t ? Lang.t('Write by hand', 'Viết tay') : 'Write by hand';
			pen.setAttribute('aria-label', pen.title);
			pen.setAttribute('aria-pressed', 'false');
			pen.addEventListener('mousedown', e => e.preventDefault());   // the field keeps the focus
			pen.addEventListener('click', () => this.handwriting());
			document.body.append(pen);
			this.penPadding = input.style.paddingRight;
			const place = this.placePen = () => {
				const r = input.getBoundingClientRect();
				if (!r.width || !input.isConnected) { pen.hidden = true; return; }
				pen.hidden = false;
				const single = input.tagName != 'TEXTAREA', side = Math.round(Math.min(single ? r.height - 6 : 32, 34));
				pen.style.width = pen.style.height = `${side}px`;
				pen.style.left = `${r.right - input.clientLeft - side - 3 + scrollX}px`;
				pen.style.top = `${(single ? r.top + (r.height - side) / 2 : r.top + input.clientTop + 3) + scrollY}px`;
				if (!input.style.paddingRight || input.style.paddingRight == this.penPadding)
					input.style.paddingRight = `${parseFloat(getComputedStyle(input).paddingRight) + side + 4}px`;
			};
			this.penObserver = new ResizeObserver(place);
			this.penObserver.observe(input);
			addEventListener('resize', place);
			addEventListener('scroll', place, true);
			addEventListener('load', place);
			place();
		}

		removePen() {
			this.penObserver.disconnect();
			removeEventListener('resize', this.placePen);
			removeEventListener('scroll', this.placePen, true);
			removeEventListener('load', this.placePen);
			this.input.style.paddingRight = this.penPadding;
			this.pen.remove();
			this.pen = null;
		}

		load() {
			const wait = this.options.defer == 'wait' && !this.dict.ready;
			if (wait) this.input.readOnly = true;
			return this.dict.load().then(() => {
				if (wait) this.input.readOnly = false;
				this.refresh();
			});
		}

		get mode() {
			return this.options.telex == 'compound' ? MODES.compound : MODES.telex;
		}

		onBeforeInput(e) {
			if (this.busy || e.isComposing || !e.cancelable || e.inputType != 'insertText' || !e.data || e.data.length != 1) return;
			const { selectionStart: start, selectionEnd: end, value } = this.input;
			if (start != end) return;
			if (this.visible && /[0-9]/.test(e.data)) {
				e.preventDefault();
				return this.select(10 * this.page + (+e.data + 9) % 10);
			}
			if (this.visible && (e.data == '+' || e.data == '-') && this.items.length > 10) {   // turn the pages (on a phone: scroll the strip)
				e.preventDefault();
				const strip = this.continuous && this.list.querySelector('.vietime-strip');
				if (strip) return strip.scrollBy({ left: (e.data == '+' ? 1 : -1) * strip.clientWidth * .8, behavior: 'smooth' });
				return this.showPage(this.page + (e.data == '+' ? 1 : -1));
			}
			if (this.visible && e.data == ' ' && this.options.spaceSelect) {
				e.preventDefault();
				return this.select(this.active >= 0 ? this.active : 10 * this.page);
			}
			if (!this.options.telex) return;
			const from = Math.max(0, start - LOOKBACK);
			const result = telexKey(value.slice(from, start), e.data, this.mode);
			if (result == null) return;
			e.preventDefault();
			this.replace(from, start, result);
		}

		// Mobile keyboards compose whole words; convert the word once it is committed
		onCompositionEnd(e) {
			this.composing = false;
			const end = this.input.selectionStart, start = end - (e.data || '').length;
			if (this.options.telex && e.data && this.input.value.slice(start, end) == e.data) {
				const word = telexWord(e.data, this.mode);
				if (word != e.data) this.replace(start, end, word);
			}
			this.refresh();
		}

		onKeyDown(e) {
			if (!this.visible || e.isComposing) return;
			this.keepOpen();
			if (e.key == 'Escape') {
				this.hide();
			} else if (e.key == 'PageDown' || e.key == 'PageUp') {
				e.preventDefault();
				this.showPage(this.page + (e.key == 'PageDown' ? 1 : -1));
			} else if (e.key == 'ArrowDown' || e.key == 'ArrowUp') {
				e.preventDefault();
				this.setActive(this.active + (e.key == 'ArrowDown' ? 1 : -1));
			} else if (e.key == 'Enter' && !(e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) && (this.active >= 0 || this.options.returnSelect)) {
				e.preventDefault();
				this.select(this.active >= 0 ? this.active : 10 * this.page);
			}
		}

		// Replaces value[from, to) with text, keeping undo and firing input (only the changed tail is replaced)
		replace(from, to, text) {
			const old = this.input.value.slice(from, to);
			let p = 0;
			while (p < old.length && p < text.length && old[p] == text[p]) p++;
			if (p && /[\uD800-\uDBFF]/.test(old[p - 1])) p--;
			const insert = text.slice(p);
			if (this.input.replaceRange) return this.input.replaceRange(insert, from + p, to);   // an adapter of a rich text editor
			this.busy = true;
			this.input.setSelectionRange(from + p, to);
			if (!document.execCommand(insert ? 'insertText' : 'delete', false, insert)) {
				this.input.setRangeText(insert, from + p, to, 'end');
				this.input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: insert }));
			}
			this.busy = false;
		}

		// Word before the caret (one trailing space allowed), or a punctuation character
		currentWord() {
			const { selectionStart: caret, selectionEnd, value } = this.input;
			if (caret != selectionEnd) return null;
			let start = value[caret - 1] == ' ' ? caret - 1 : caret;
			while (start > 0 && caret - start < LOOKBACK && isLetter(value[start - 1])) start--;
			let word = value.slice(start, caret).trim();
			if (!word && caret > 0 && value[caret - 1] != ' ' && PUNCTUATION.includes(value[caret - 1])) {
				start = caret - 1;
				word = value[start];
			}
			return word ? { start, end: caret, word } : null;
		}

		refresh() {
			const { candidates, candidateHook, renderItem } = this.options;
			if (!(candidates || renderItem) || document.activeElement != this.target || (this.handwritingOpen && !this.hw.typing)) return this.hide();
			const current = this.currentWord();
			// while a mobile keyboard composes, the word is still raw Telex
			const word = current && (this.composing && this.options.telex ? telexWord(current.word, this.mode) : current.word);
			const typed = word ? word.toLowerCase() : '';
			let items = word ? this.dict.candidates(typed) : [];   // a hundred at most
			if (word && this.chain.length) {
				const joined = this.joined(word.toLowerCase(), current);   // the words typed to the end first, the others among the rest
				const seen = new Set(), done = joined.filter(c => !c.rest);
				items = done.concat(spread(joined.filter(c => c.rest).concat(items).sort(compare), done.length))
					.filter(c => !seen.has(c.glyph) && seen.add(c.glyph));
			} else items = spread(items);
			if (this.options.ids && !word) items = IDS_CHARS.map(glyph => ({ glyph, head: '', remainder: '', key: null, ids: true }));   // nothing typed: the IDS characters
			if (this.options.idsResolve && !word) items = this.resolved().concat(items);   // a complete IDS before the caret: its character first
			if (candidateHook) items = candidateHook(items, word || '') || [];
			this.hide();
			this.items = items;
			this.listed = !!(typeof candidates == 'function' ? candidates() : candidates);
			if (this.listed) this.showPage(0);
			else this.render(Infinity);
		}

		// The words chosen just before the typed word, as long as they are still in the text right before it (at most 3):
		// [{ from, to, key, glyph }, …], so that two or more syllables typed one after the other (đầu, then tư) find the word of
		// several syllables (đầuTư: 投資) and replace the characters chosen before.
		recent(current) {
			const value = this.input.value, out = [];
			let end = current.start;
			for (let i = this.chain.length - 1; i >= 0 && out.length < 3; i--) {
				const c = this.chain[i];
				if (c.to != end || value.slice(c.from, c.to) != c.glyph) break;
				out.unshift(c);
				end = c.from;
			}
			this.chain = out;
			return out;
		}

		// The candidates that write the typed word together with the words chosen before it, the longest first. An item carries
		// `from`: where its replacement starts.
		joined(word, current) {
			const before = this.recent(current), list = [], seen = new Set();
			for (let l = before.length; l >= 1; l--) {
				const tail = before.slice(-l);
				for (const c of this.dict.candidates(tail.map(t => t.key).join('') + word, 'multi')) {
					if (seen.has(c.glyph)) continue;
					seen.add(c.glyph);
					list.push({ ...c, from: tail[0].from });
				}
			}
			return list;
		}

		// the option idsResolve: the characters of the complete IDS that ends at the caret, as candidates ({ resolved, from }); the library and its
		// table are loaded on the first need, then the list is drawn again
		resolved() {
			if (!window.IdsResolve) {
				if (!idsResolveScript) idsResolveScript = loadScript(new URL('ids-resolve.js', BASE).href).catch(() => { idsResolveScript = null; });
				idsResolveScript.then(() => window.IdsResolve && IdsResolve.load().then(() => { if (document.activeElement == this.target) this.refresh(); }));
				return [];
			}
			const c = IdsResolve.complete(this.input.value, this.input.selectionEnd);
			if (!c) return [];
			const r = IdsResolve.cached(c.ids);
			if (r === undefined) { IdsResolve.load().then(() => { if (document.activeElement == this.target) this.refresh(); }).catch(() => {}); return []; }
			return r.map(glyph => ({ glyph, head: '=', remainder: '', key: null, resolved: true, from: c.from }));
		}

		// the option idsResolve the other way: two spaces after a CJK character (or the ". " of a phone keyboard made of the second space)
		// replace it with its IDS; a backspace right after it gives the character back. Called after every input.
		splitIds() {
			if (this.busy || this.composing) return;
			const input = this.input, value = input.value, caret = input.selectionEnd;
			const last = this.idsLast, split = this.idsSplit;
			this.idsLast = this.idsSplit = null;
			if (input.selectionStart != caret) return;
			const before = value.slice(0, caret), after = value.slice(caret);
			if (split && after == split.after && before == split.before.slice(0, -[...split.before].pop().length)) {   // undo with backspace
				return this.replace(split.from, caret, split.char + ' ');
			}
			const han = s => /^\p{Script=Han}$/u.test(s);
			const chars = [...before];
			if (chars.length >= 2 && chars[chars.length - 1] == ' ' && han(chars[chars.length - 2])) { this.idsLast = { before, after }; }
			if (!last || after != last.after) return;
			const head = last.before.slice(0, -1);   // the text up to the character
			if (before == head || before == head + '.' || before == last.before) { this.idsLast = last; return; }   // a keyboard on the way to ". " in steps
			if (before != head + '  ' && before != head + '. ') return;
			const ch = [...head].pop(), from = head.length - ch.length;
			const go = () => {
				if (input.value != value || input.selectionEnd != caret) return;
				const ids = (IdsResolve.idsCached(ch) || [])[0];
				if (!ids) return;
				this.replace(from, caret, ids);
				const b = input.value.slice(0, input.selectionEnd);
				this.idsSplit = { from, char: ch, before: b, after: input.value.slice(input.selectionEnd) };
				this.refresh();
			};
			if (window.IdsResolve && IdsResolve.idsCached(ch) !== undefined) return go();
			if (!idsResolveScript) idsResolveScript = loadScript(new URL('ids-resolve.js', BASE).href).catch(() => { idsResolveScript = null; });
			idsResolveScript.then(() => window.IdsResolve && IdsResolve.load()).then(go, () => {});
		}

		// renders candidates until n are shown (renderItem may leave some out)
		render(n) {
			while (this.shown.length < n && this.next < this.items.length) {
				const item = this.items[this.next++], index = this.shown.length, own = this.option(item, index);
				const el = this.options.renderItem ? this.options.renderItem(item, index, own) : own;
				if (el === null) continue;
				const shown = el || own;
				shown.addEventListener('mousedown', e => e.preventDefault()); // keep the focus in the field
				shown.addEventListener('click', () => this.select(index));
				this.shown.push({ item, el: shown });
			}
		}

		get visible() {
			return !this.list.hidden;
		}

		// A device with touch only (no number keys to choose with) has no pages: one strip of all candidates that is scrolled, more are
		// rendered on the way to its end
		get continuous() {
			return matchMedia('(pointer: coarse)').matches;
		}

		showPage(page) {
			const all = this.continuous;
			if (all) { page = 0; this.render(Math.max(30, this.active + 1)); } else this.render((Math.max(0, page) + 1) * 10);
			const pages = Math.ceil(this.shown.length / 10);
			if (!pages) return this.hide();
			this.page = Math.max(0, Math.min(page, pages - 1));
			const from = this.page * 10, entries = this.shown.slice(from, all ? undefined : from + 10).map(s => s.el);
			entries.forEach((el, i) => this.mark(el, from + i));
			const strip = document.createElement('div');
			strip.className = 'vietime-strip';
			strip.append(...entries);
			if (all) strip.addEventListener('scroll', () => this.more(strip), { passive: true });
			if (all) {   // no pages: the pen at the right end of the strip, no row of its own
				const pen = this.penButton();
				if (pen) {
					const row = document.createElement('div');
					row.className = 'vietime-row';
					row.append(strip, pen);
					this.list.replaceChildren(row);
				} else this.list.replaceChildren(strip);
			} else {
				const foot = this.foot(Math.ceil(this.items.length / 10));
				this.list.replaceChildren(...(foot ? [strip, foot] : [strip]));
			}
			this.list.hidden = false;
			const active = this.active >= 0 && document.getElementById(`${this.list.id}-${this.active}`);
			if (active) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
			this.keepOpen();
			this.place();
			this.input.setAttribute('aria-expanded', 'true');
			if (this.active >= 0) this.input.setAttribute('aria-activedescendant', `${this.list.id}-${this.active}`);
			else this.input.removeAttribute('aria-activedescendant');
		}

		mark(el, index) {
			el.id = `${this.list.id}-${index}`;
			el.setAttribute('role', 'option');
			el.setAttribute('aria-selected', index == this.active);
		}

		// the continuous strip: 20 more when its end comes near
		more(strip) {
			if (strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 150 || this.next >= this.items.length) return;
			const n = this.shown.length;
			this.render(n + 20);
			for (let i = n; i < this.shown.length; i++) { this.mark(this.shown[i].el, i); strip.append(this.shown[i].el); }
		}

		// the row under the candidates, apart by a line: on the left ‹ 2/5 › (a click turns the page), on the right the pen (handwriting);
		// none when there is one page and no handwriting. The field keeps the focus.
		foot(pages) {
			const pen = this.penButton();
			if (pages < 2 && !pen) return null;
			const row = document.createElement('div'), keep = b => { b.addEventListener('mousedown', e => e.preventDefault()); return b; };
			row.className = 'vietime-foot';
			if (pages > 1) {
				const pager = document.createElement('div'), turn = (text, label, to) => {
					const b = keep(Object.assign(document.createElement('button'), { type: 'button', className: 'vietime-turn', textContent: text, title: label, disabled: to < 0 || to >= pages }));
					b.setAttribute('aria-label', label);
					b.addEventListener('click', () => this.showPage(to));
					return b;
				};
				pager.className = 'vietime-pager';
				pager.append(turn('‹', 'PageUp', this.page - 1), Object.assign(document.createElement('span'), { textContent: `${this.page + 1}/${pages}` }), turn('›', 'PageDown', this.page + 1));
				row.append(pager);
			}
			if (pen) row.append(pen);
			return row;
		}

		// the button of the list that opens the handwriting pad (unless the option handwriting is false; not for an adapter); null without
		penButton() {
			if (this.options.handwriting === false || this.input.replaceRange) return null;
			const b = Object.assign(document.createElement('button'), { type: 'button', className: 'vietime-key', innerHTML: PEN });
			b.addEventListener('mousedown', e => e.preventDefault());
			b.title = window.Lang && Lang.t ? Lang.t('Write by hand', 'Viết tay') : 'Write by hand';
			b.setAttribute('aria-label', b.title);
			b.addEventListener('click', () => this.handwriting(true));
			return b;
		}

		// Rectangle of the caret in viewport coordinates. A textarea has no caret API: its text up to the caret is
		// copied into an invisible element with the same font and wrapping and the end of that text is measured.
		// A single-line input uses the whole field.
		caretRect() {
			const input = this.input, r = input.getBoundingClientRect();
			if (input.tagName != 'TEXTAREA') return r;
			const style = getComputedStyle(input), mirror = document.createElement('div'), mark = document.createElement('span');
			for (const name of MIRROR_STYLES) mirror.style[name] = style[name];
			Object.assign(mirror.style, { position: 'absolute', top: '0', left: '-9999px', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word' });
			mark.textContent = '\u200b';
			mirror.append(input.value.slice(0, input.selectionEnd), mark);
			document.body.append(mirror);
			const lineHeight = mark.offsetHeight || parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
			const x = r.left + input.clientLeft + mark.offsetLeft - input.scrollLeft;
			const y = r.top + input.clientTop + mark.offsetTop - input.scrollTop;
			mirror.remove();
			const top = Math.max(r.top, Math.min(y, r.bottom - lineHeight));
			return { left: Math.max(r.left, Math.min(x, r.right)), top, bottom: top + lineHeight };
		}

		// The list floats under the caret; where the visible area ends (on a phone: above the keyboard) it moves above the caret.
		place() {
			const c = this.caretRect(), list = this.list, view = window.visualViewport;
			const viewTop = view ? view.offsetTop : 0, viewBottom = view ? view.offsetTop + view.height : innerHeight;
			const viewLeft = view ? view.offsetLeft : 0, viewRight = view ? view.offsetLeft + view.width : innerWidth;
			const width = list.offsetWidth, height = list.offsetHeight;
			let top = c.bottom;
			if (top + height > viewBottom && c.top - height >= viewTop) top = c.top - height;
			const gap = 12; // keeps the list off the screen edges
			const left = Math.max(viewLeft + gap, Math.min(c.left, viewRight - gap - width));
			const page = list.style.position != 'fixed';   // fixed (in a dialog): viewport coordinates
			list.style.left = `${left + (page ? scrollX : 0)}px`;
			list.style.top = `${top + (page ? scrollY : 0)}px`;
		}

		setActive(index) {
			this.render(index + 1);
			this.active = Math.max(0, Math.min(index, this.shown.length - 1));
			this.showPage(Math.floor(this.active / 10));
		}

		option(item, index) {
			const span = (className, text) => {
				const s = document.createElement('span');
				s.className = className;
				// compound readings: "việtNam" → "việt-nam"
				for (const ch of text) {
					if (/\p{Lu}/u.test(ch)) s.append(Object.assign(document.createElement('span'), { className: 'vietime-hyphen', textContent: '-' }));
					s.append(ch.toLowerCase());
				}
				return s;
			};
			const symbol = item.remainder.startsWith('_'); // "-_ideographicHyphen": show the name
			const el = document.createElement('div');
			el.className = 'vietime-option';
			const reading = document.createElement('span');
			reading.className = 'vietime-reading';
			reading.append(span('vietime-head', symbol ? item.remainder.slice(1) : item.head), span('vietime-remainder', symbol ? '' : item.remainder));
			if (this.listed) el.append(Object.assign(document.createElement('span'), { className: 'vietime-number', textContent: `${(index % 10 + 1) % 10}` }));
			el.append(reading, Object.assign(document.createElement('span'), { className: 'vietime-glyph', textContent: item.glyph }));
			if (VietIme.rare(item.source)) el.classList.add('vietime-rare');
			if (this.options.showDefinitions) {
				el.append(Object.assign(document.createElement('span'), { className: 'vietime-meaning', textContent: VietIme.brief(item.definition) || '\u00a0' }));
				if (item.definition) el.title = item.definition.trim();
			}
			return el;
		}

		select(index) {
			index = Math.min(index, this.shown.length - 1);
			const item = this.shown[index]?.item, current = this.currentWord();
			if (item && item.resolved) {   // the character of the IDS before the caret replaces the sequence
				this.replace(item.from, this.input.selectionEnd, item.glyph);
				return this.refresh();
			}
			if (item && item.ids && !current) {   // an IDS character: written at the caret, the list stays
				const at = this.input.selectionStart, end = this.input.selectionEnd;
				this.replace(at, end, item.glyph);
				return this.refresh();
			}
			if (!item || !current) return;
			const above = this.shown.slice(0, Math.min(index, 10)).map(s => s.item);   // the candidates it was chosen over
			this.hide();
			countUsage(item, above);
			const from = item.from ?? current.start;
			this.replace(from, current.end, item.glyph);
			this.chain = this.chain.filter(c => c.to <= from);
			this.chain.push({ from, to: from + item.glyph.length, key: item.key, glyph: item.glyph });
			if (this.chain.length > 6) this.chain.shift();
		}

		// with the option timeout the list closes itself after that time without typing or key presses
		keepOpen() {
			clearTimeout(this.idleTimer);
			if (this.options.timeout > 0) this.idleTimer = setTimeout(() => this.hide(), this.options.timeout);
		}

		hide() {
			clearTimeout(this.idleTimer);
			this.items = [];
			this.shown = [];
			this.next = 0;
			this.active = -1;
			this.list.hidden = true;
			if (this.options.renderItem) this.options.renderItem(null);
			if (this.input.hasAttribute('aria-expanded')) this.input.setAttribute('aria-expanded', 'false');
			this.input.removeAttribute('aria-activedescendant');
		}
	}

	window.VietIme = VietIme;

	// without JavaScript of the page: fields with data-vietime-handwriting get a VietIme with the pen button (no Telex, no list; a page that
	// makes its own VietIme of such a field does so before this runs), elements with data-vietime-handwriting-for open the pad of that field
	const scan = () => {
		for (const el of document.querySelectorAll('input[data-vietime-handwriting], textarea[data-vietime-handwriting]'))
			if (!instances.has(el)) new VietIme(el, { telex: false, candidates: false });
	};
	if (document.readyState == 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(scan));
	else setTimeout(scan);
	const opener = e => e.target.closest && e.target.closest('[data-vietime-handwriting-for]');
	document.addEventListener('mousedown', e => { if (opener(e)) e.preventDefault(); }, true);   // the field keeps the focus
	document.addEventListener('click', e => {
		const b = opener(e), field = b && document.getElementById(b.dataset.vietimeHandwritingFor);
		if (!field) return;
		e.preventDefault();
		(instances.get(field) || new VietIme(field, { telex: false, candidates: false, handwriting: 'api' })).handwriting();
	});
})();
