/*
QATT code -> text for the QATT fonts (code points from U+F0000, see unicode.html and the code table (admin/view.html?f=fonts&p=admin/codetable.html))

  QattText.syllable("t,c5,,5")   // code of VietnameseParser.parse(...).qatt -> onset U+F009A rhyme tone, one cell
  QattText.syllable("v,,,0")     // no rhyme: the shape alone, the bare consonant (with stroke 1, "v1,,,0": ông, see parser.js HOP_THU)
  QattText.syllable("t,x,ng,1")  // the stack (qatt.org Advanced, qt2, for every coda but m, n): onset U+F009A nucleus U+F009B coda tone, all unmarked
  QattText.syllable("~t,x,ng,1") // qt1 (qatt.org Basic): the code begins with "~": the nucleus alone when the onset is its own shape, else the onset joined to it; the coda on top (U+F009B); no mark for ngang (an explicit 8 writes U+F009C); qt2 and the stack mark so only a syllable whose onset is the nucleus's sign ("~l,l,,0" lơ: the sign alone)
  QattText.syllable("v2,v,,0")   // code of VietnameseParser.parse(...).hop (Hợp Thư): marked shape U+F009A plain shape
  QattText.word("tự", parser)    // Quốc Ngữ word -> text, or null if there is no glyph for it
  QattText.cells(text)           // the cells of QATT text: [{ cell, index }] (QattText.CELL is the pattern, CELL_ANY also matches every other character)
  QattText.decode(cell)          // a cell as { onset, rhyme, tone, hop } (the reverse of syllable)
  QattText.reading(cell, parser) // the Quốc Ngữ reading of a cell after the decoding of the parser ("?" if there is none)
  QattText.readings(text)        // { cell: reading } for all cells of a text
  QattText.convert(text, parser) // every Quốc Ngữ word in a text, the rest stays as it is
  QattText.repairDeletion(before, after, caret) // a deletion that cut a cell in two (a keyboard that deletes one character) becomes the deletion of the whole cell: { value, caret } or null
  QattText.recode(text, from, to) // every cell by its reading after the decoding of parser `from` written again after the decoding of parser `to`; all other text stays
*/
const QattText = (() => {
  const BASE = 0xF0000, JOINER = BASE + 154, COMBINER = BASE + 155;
  const SHAPES = "_ ng h g c l tr d n t th nh ch dz x kh s r m b v ph".split(" ");   // shape i: U+F0000 + 7 * i, with marking stroke n (1..6): U+F0000 + 7 * i + n
  const TONES = [null, 160, 157, 158, 159, 161, 162, 163, 156];                      // tone 1..8 -> offset of the tone mark
  const chr = o => String.fromCodePoint(BASE + o);

  const letter = (shape, mark) => {
    const i = SHAPES.indexOf(shape);
    return i < 0 ? null : chr(7 * i + mark);
  };

  // "onset,rhyme,coda,tone", e.g. "t,c5,,5": the rhyme is a shape and a marking stroke (none: the plain shape); the coda (only the stack of qt2) a plain shape above the pair
  const split = part => {
    const m = /^(_|[a-z]+?)([1-6]?)$/.exec(part || "_");
    return m && letter(m[1], +m[2]);
  };
  // the onset may carry a marking stroke too (Hợp Thư: "v2,v,,0")
  const syllable = code => {
    if (code[0] === "~") {   // qt1 (qt2, the stack: lơ, ngang): the nucleus alone when the onset is its own shape (nga = ng), else the onset joined to it (ba = b + ng in one square); the coda on top of it (combiner); the tone mark, none for ngang
      const [on, rh, cd, tn] = code.slice(1).split(","), t = TONES[+tn || 0], plain = x => /^(_|[a-z]+)$/.test(x) ? split(x) : null;
      const o = plain(on), r = plain(rh), c = cd ? plain(cd) : "";
      return o && r && c !== null ? (on === rh ? "" : o + chr(JOINER - BASE)) + r + (c ? chr(COMBINER - BASE) + c : "") + (t ? chr(t) : "") : null;
    }
    const [onset, rhyme, coda, tone] = code.split(",");
    const on = split(onset), rh = rhyme === "" ? "" : split(rhyme);   // no rhyme: the shape alone (the bare consonant, or with stroke 1 ông)
    if (!on || rh === null) return null;
    const t = TONES[+tone || 0];
    if (coda) {
      const cd = split(coda);
      if (!rh || !cd) return null;
      return on + chr(JOINER - BASE) + rh + chr(COMBINER - BASE) + cd + (t ? chr(t) : "");
    }
    // onset and rhyme of the same shape (mô = m + m2): the marked shape alone is the whole syllable (also the shape without strokes: _ + _2)
    const sameShape = rhyme && /^\D+[2-6]$/.test(rhyme) && !/\d/.test(onset) && rhyme.replace(/\d$/, "") === onset;
    if (sameShape) return rh + (t ? chr(t) : "");
    return on + (rh ? chr(JOINER - BASE) + rh : "") + (t ? chr(t) : "");
  };

  const word = (w, parser) => {
    const parsed = parser.parse(w);
    if (!parsed) return null;
    const code = parsed.qatt || parsed.hop;
    return code ? syllable(code) : null;
  };

  // the cells of QATT text: a letter of the block, joined or stacked letters, the tone marks after them (what the font draws as one square)
  // qt1 (qatt.org Basic) needs no pattern of its own: a plain nucleus (alone, or with a plain onset joined to it), a plain coda on top of it (combiner), a tone mark
  // (none for ngang) is a cell like every other; the joiner and the combiner bind to the sign before them, so without spaces every syllable is plain to see
  const CELL = /[\u{F0000}-\u{F0099}](?:[\u{F009A}\u{F009B}][\u{F0000}-\u{F0099}])*[\u{F009C}-\u{F00A3}]*/gu;

  // every character is part of some cell: the cells above, a lone joiner, combiner or tone mark, any other character on its own (cursor and Backspace of the writer)
  const CELL_ANY = new RegExp(CELL.source + "|[\\u{F009A}-\\u{F00A3}]+|[^]", "gu");

  // the cells of QATT text in the order they occur: [{ cell, index }]
  const cells = text => Array.from(text.matchAll(CELL), m => ({ cell: m[0], index: m.index }));

  // A cell of QATT text as the parts of the syllable (the reverse of syllable): { onset, rhyme, tone, hop } or null (a cell that is no syllable,
  // e.g. a Tham Thư). onset: shape of the onset, rhyme: code of the rhyme glyph ("" none), coda: the plain shape above a pair of two plain shapes (qt2), hop: "ông" (the form with stroke 1 alone), "ong" "ung" "uông" (Hợp Thư pairs).
  const decode = cell => {
    const cps = Array.from(cell, c => c.codePointAt(0) - BASE);
    const glyph = o => {
      if (o < 154) return { shape: SHAPES[Math.floor(o / 7)], mark: o % 7 };
      return null;
    };
    const first = glyph(cps[0]);
    if (!first) return null;
    const plain = o => o < 154 && o % 7 === 0, isTone = o => TONES.indexOf(o) > 0;
    // qt1: [onset joiner] nucleus [combiner coda] [tone], all plain. A joined pair (with or without a coda) is written alike by the stack and read the same: separate "both"
    // (the mark of ngang, U+F009C, of older qt1 texts only by qt1); a plain sign alone (with or without a tone mark) is for the others the bare consonant (alt)
    if (plain(cps[0])) {
      const joined = cps[1] === JOINER - BASE && cps.length > 2 && plain(cps[2]), n = joined ? 3 : 1;
      const stacked = cps[n] === COMBINER - BASE && plain(cps[n + 1]), k = stacked ? n + 2 : n;
      if (cps.length === k || (isTone(cps[k]) && cps.length === k + 1)) {
        const shape = o => SHAPES[o / 7], tone = cps.length === k ? 0 : TONES.indexOf(cps[k]), coda = stacked ? shape(cps[n + 1]) : null;
        const parts = { onset: shape(cps[0]), rhyme: shape(cps[n - 1]), tone, separate: joined && tone !== 8 ? "both" : true };
        if (coda) parts.coda = coda;
        if (!joined && !coda) parts.alt = { onset: shape(cps[0]), rhyme: "", tone };
        return parts;
      }
    }
    let i = 1, second = null, joined = false, coda = null;
    if (cps[1] === JOINER - BASE) { second = glyph(cps[2]); if (!second) return null; joined = true; i = 3; }
    else if (cps[1] === COMBINER - BASE) return null;
    if (joined && cps[3] === COMBINER - BASE) {   // a stack: a syllable only when all three are plain shapes (qt2: onset, nucleus, coda)
      coda = glyph(cps[4]);
      if (!coda || coda.mark || first.mark || second.mark) return null;
      i = 5;
    }
    let tone = 0;
    for (; i < cps.length; i++) { const t = TONES.indexOf(cps[i]); if (t < 0) return null; tone = t; }
    const code = g => g.shape + (g.mark || "");
    if (!joined) {   // the form with stroke 1 alone is ông, m2 alone is m + m2, a plain shape alone is the bare consonant
        if (first.mark === 1) return { onset: first.shape, rhyme: "", tone, hop: "ông" };
        return first.mark ? { onset: first.shape, rhyme: code(first), tone } : { onset: first.shape, rhyme: "", tone };
    }
    if (first.mark && !second.mark && first.shape === second.shape) return { onset: first.shape, rhyme: "", tone, hop: { 2: "ong", 3: "ung", 4: "uông" }[first.mark] };
    if (first.mark) return null;
    return coda ? { onset: first.shape, rhyme: code(second), coda: coda.shape, tone } : { onset: first.shape, rhyme: code(second), tone };
  };

  // The Quốc Ngữ reading of a cell with the tables of the parser's decoding (parser.toQuocNgu), "?" if there is none.
  const reading = (cell, parser) => {
    const parts = parser && decode(cell);
    const qt1 = !!(parser && parser.simple && parser.simple.separate), simple = !!(parser && (parser.simple || parser.hybrid));
    // a plain sign alone (lơ, ngang) is a syllable for qt1, qt2 and the stack, the bare consonant for the tables; the other cells (Chi, Hợp Thư) are not read by qt1
    if (parts && parts.separate !== "both" && (parts.separate ? !simple : qt1)) return parts.alt && !simple ? parser.toQuocNgu(parts.alt) || "?" : "?";
    const { separate, alt, ...p } = parts || {};
    return (parts && parser.toQuocNgu(p)) || "?";
  };

  // the readings of all cells of a text: { cell: reading } (every cell once)
  const readings = (text, parser) => Object.fromEntries(cells(text).map(c => [c.cell, reading(c.cell, parser)]));

  const WORD = /[\p{L}\p{M}]+/gu;
  const convert = (text, parser) => text.replace(WORD, w => word(w, parser) ?? w);

  // every cell is read after one decoding and written again after another one: only the QATT cells change (a cell without a reading or a glyph in `to` stays)
  const recode = (text, from, to) => text.replace(CELL, cell => {
    const read = reading(cell, from);
    return (read !== "?" && word(read, to)) || cell;
  });

  // The text before and after an edit that only deleted characters, the caret after it (where the deleted part was): when the deletion cut into a cell,
  // the whole cell goes (the writers do this for Backspace and Delete themselves, this catches keyboards that bypass them).
  const repairDeletion = (before, after, caret) => {
    const length = before.length - after.length;
    if (length <= 0 || caret < 0 || caret + length > before.length || before.slice(0, caret) + before.slice(caret + length) !== after) return null;
    let start = caret, end = caret + length;
    for (const m of before.matchAll(CELL_ANY)) {
      const a = m.index, z = a + m[0].length;
      if (a < caret && caret < z) start = a;
      if (a < caret + length && caret + length < z) end = z;
    }
    return start === caret && end === caret + length ? null : { value: before.slice(0, start) + before.slice(end), caret: start };
  };

  return { syllable, word, convert, recode, repairDeletion, cells, decode, reading, readings, WORD, CELL, CELL_ANY };
})();
if (typeof module !== "undefined") module.exports = QattText;
