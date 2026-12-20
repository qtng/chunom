/*
Parse a string into an object
containing syllabe parts.

The parsed object has these attributes:

```
    .onset
    .glide
    .vowel
    .coda
    .tone
    AND .code <----- qatt.js character code
```

The .code attribute can be used as
QATT character descriotion for qatt.js
Use:

````
    parser = new VietnameseParser()
    const parts = parser.parse("ca");
    console.log(parts.code, oarts);
````
*/

class VietnameseParser {
            static ONSETS = ["ngh", "ng", "nh", "gh", "ph", "th", "ch", "tr", "kh", "gi", "qu", "b", "c", "d", "đ", "g", "h", "k", "l", "m", "n", "p", "r", "s", "t", "v", "x", "f", "j", "w", "z"];   // f, j, w, z: variants of ph, tr, v, d / gi (QATT_ONSET_MAP)
            static CODAS = ["ng", "nh", "ch", "m", "n", "p", "t", "c"];
            static VALID_VOWELS = [
                "ai", "ao", "au", "ay", "ây", "âu", "eo", "êu", "ia", "iê", "iêu", "iu", 
                "oi", "ôi", "ơi", "ua", "uô", "uôi", "ui", "ưa", "ưi", "ươ", "ươi", "ươu", "ưu", 
                "ya", "yê", "yêu", "yu",
                "a", "ă", "â", "e", "ê", "i", "o", "ô", "ơ", "u", "ư", "y"
            ];
            
            static QATT_ONSET_MAP = {"p": "b", "đ": "d", "d": "dz", "ngh": "ng", "q": "c", "k": "c", "gh": "g", "gi": "dz", "f": "ph", "j": "tr", "w": "v", "z": "dz"};
            // The 22 base shapes in the order of the rhyme tables (row i of a table = shape SHAPES[i]; z is the shape without strokes, written "_" in codes)
            static SHAPES = "l z ng h g c tr d n t th nh ch dz x kh s r m b v ph".split(" ");

            // The tables a page offers to choose, in this order, with their names (English, Vietnamese): the three orthographies of qatt.org from the easiest
            // (Basic, qt1: the signs side by side, the tone always written) to the one nearest the table of the source (Classic, qatt; the Style Guide of qatt.org; renamed 2026-12-16:
            // until then qa1 Basic, qa2 Advanced; 2026-12-18 Intermediate (qt2, the stack alone) left out, Advanced qt3 became qt2), then the decodings;
            // a fourth element true: not offered in the selects (only decodings.html compares it). DEFAULT: the one a page chooses at the start.
            static TABLES = [
                ["qt1", "Style Guide (Basic)", "Sổ tay chính tả (cơ bản)"],
                ["qt2", "Style Guide (Advanced)", "Sổ tay chính tả (nâng cao)"],
                ["qatt", "Style Guide (Classic)", "Sổ tay chính tả (cổ điển)"],
                ["qode", "qatt.org decoding", "Giải mã qatt.org", true],
                ["omniglot", "omniglot.com decoding", "Giải mã omniglot.com"]
            ];
            static DEFAULT = "qt2";
            // old names still accepted (links, stored settings): qt3 was Advanced until 2026-12-18 (then Intermediate was left out and Advanced became qt2)
            static ALIASES = { qt3: "qt2" };

            // Rhyme tables of the known decodings: DECODINGS[name][row][column] = rhyme written with the shape of the row and the marking stroke
            // column + 2 (a sixth column is the shape without marking stroke).
            // qode: the decoding of qatt.org (a reading of the source); qatt: the qatt.org style guide, the writing standard of the site, the default.
            static DECODINGS = {
                    qode: [
                        ["ơ", "ơnh", "ơn", "ơi", "ơm"],
                        ["uơ", "uơnh", "uơn", "uơi", "ôm"],
                        ["a", "ang", "an", "ai", "am"],
                        ["oa", "oang", "oan", "oai", "oam"],
                        ["e", "eng", "en", "ươ", "em"],
                        ["oe", "oeng", "oen", "ư", "om"],
                        ["ưu", "ưng", "ưi", "ưn", "ưm"],
                        ["ươu", "ương", "ươi", "ươn", "ươm"],
                        ["âu", "âng", "ây", "ân", "âm"],
                        ["uâu", "uâng", "uây", "uân", "um"],
                        ["au", "ăng", "ay", "ăn", "ăm"],
                        ["oau", "oăng", "oay", "oăn", "oăm"],
                        ["êng", "ênh", "ê", "ên", "êm"],
                        ["uêng", "uênh", "uê", "uên", "uêm"],
                        ["ơng", "iêng", "iê", "iên", "iêm"],
                        ["uơng", "uyêng", "uyê", "uyên", "uôm"],
                        ["ing", "inh", "i", "in", "im"],
                        ["uyng", "uynh", "uy", "uyn", "uym"],
                        ["ô", "ôn", "ôi", "ao", "oao"],
                        ["u", "un", "ui", "eo", "oeo"],
                        ["o", "on", "oi", "iêu", "êu"],
                        ["ua", "uôn", "uôi", "iu", "uyu"]
                    ],
                    // qatt.org style guide: a writing standard built on the decoding qatt.org (rows CHONG/XONG and GIONG/KHONG as there), not a decoding.
                    // Rhymes without a coda take the plain shape of the row of their vowel, rhymes ending in u/o the marking stroke 2; ôm, um, om, uôm
                    // are MONG-6, BONG-6, VONG-6, PHONG-6. The places that become free and the rhymes Vietnamese lacks are left empty (obsolete).
                    qatt: [
                        ["", "anh", "ơn", "ơi", "ơm", "ơ"],
                        ["", "oanh", "uơn", "uơi", "", "uơ"],
                        ["ao", "ang", "an", "ai", "am", "a"],
                        ["oao", "oang", "oan", "oai", "oam", "oa"],
                        ["eo", "eng", "en", "", "em", "e"],
                        ["oeo", "oeng", "oen", "", "oem", "oe"],
                        ["ưu", "ưng", "ưi", "ưn", "ưm", "ư"],
                        ["ươu", "ương", "ươi", "ươn", "ươm", "ươ"],
                        ["âu", "âng", "ây", "ân", "âm", ""],
                        ["uâu", "uâng", "uây", "uân", "", ""],
                        ["au", "ăng", "ay", "ăn", "ăm", ""],
                        ["oau", "oăng", "oay", "oăn", "oăm", ""],
                        ["êu", "ênh", "", "ên", "êm", "ê"],
                        ["uêu", "uênh", "", "uên", "uêm", "uê"],
                        ["iêu", "iêng", "", "iên", "iêm", "iê"],
                        ["", "", "", "uyên", "", "uyê"],
                        ["iu", "inh", "", "in", "im", "i"],
                        ["uyu", "uynh", "", "uyn", "uym", "uy"],
                        ["", "ôn", "ôi", "", "ôm", "ô"],
                        ["", "un", "ui", "", "um", "u"],
                        ["", "on", "oi", "", "om", "o"],
                        ["", "uôn", "uôi", "", "uôm", "ua"]
                    ],
                    omniglot: [
                        ["ê", "ênh", "ơn", "uơ", "um"],
                        ["oe", "ung", "oan", "uy", "âm"],
                        ["e", "ông", "an", "i", "uâm"],
                        ["oa", "oen", "oeng", "ưa", "em"],
                        ["a", "en", "eng", "ư", "uôm"],
                        ["uê", "uơn", "uênh", "ơ", "ôm"],
                        ["âu", "ưng", "ai", "ưn", "om"],
                        ["uâu", "ooeng", "oai", "ươn", "ơm"],
                        ["ao", "âng", "ay", "ăn", "ươm"],
                        ["oai", "uâng", "oay", "oăn", "uơm"],
                        ["au", "ăng", "ơi", "ân", "êm"],
                        ["oao", "oăng", "uơi", "uân", "im"],
                        ["uông", "iêng", "ia", "ên", "iêm"],
                        ["uưng", "uyêng", "uay", "uên", "am"],
                        ["ương", "anh", "ây", "iên", "oam"],
                        ["ang", "oanh", "uây", "uyên", "ăm"],
                        ["oang", "inh", "ưi", "in", "oăm"],
                        ["ong", "uynh", "ươi", "uyn", "ưm"],
                        ["ô", "ôn", "ôi", "ưu", "ươu"],
                        ["o", "un", "ui", "iu", "iêu"],
                        ["ua", "on", "oi", "êu", "eo"],
                        ["u", "uôn", "uôi", "uêu", "oeo"]
                    ]
                };

            // The new orthographies with unmarked Cán only, built on the style guide (not tables of rows: not in DECODINGS). Parts: the Cán of the onset,
            // the Cán of the nucleus (the row of the rhyme in the style guide; â, uâ, ă, oă the rows NONG, TONG, THONG, NHONG) and the Cán of the coda
            // (written with the onset shapes; p with b, i/y with s, u/o with v). No Hợp Thư; c, ch, t, p take sắc and nặng (no entering tones).
            // stack (an inner name, offered nowhere; until 2026-12-18 qt2 "Intermediate", until 2026-12-16 qa1, until 2026-12-12 qa3, before 2026-12-11 qath "Tham Thư"): onset J nucleus C coda (the coda above the pair); without a coda onset J nucleus.
            // Code of parse(): "onset,nucleus,coda,tone", e.g. tiếng -> "t,x,ng,1". qt2 (qatt.org Advanced, HYBRID; until 2026-12-18 qt3, until 2026-12-16 qa2) is the stack, but the rhymes with the coda m or n are the Chi of the table qatt; as in qt1 a syllable whose onset is the nucleus's sign is the nucleus alone (lơ = l, code "~l,l,,0").
            // qt1 (qatt.org Basic, since 2026-12-16; 2026-12-18 the onset joined, 2026-12-19 the coda on top): the same parts; the nucleus alone when the onset is its own shape (nga), else the onset joined to it (ba),
            // the coda on top of the nucleus (combiner, as the stack), the tone mark (none for ngang since 2026-12-19: the joiner and the combiner show where a syllable ends). Its code begins with "~" ("~t,x,ng,1", "~t,ng,,0"), the one thing QattText.syllable looks at.
            static SIMPLIFIED = {
                stack: {
                    nucleus: { "ơ": "l", "uơ": "z", "a": "ng", "oa": "h", "e": "g", "oe": "c", "ư": "tr", "ươ": "d", "â": "n", "uâ": "t", "ă": "th", "oă": "nh",
                               "ê": "ch", "uê": "dz", "iê": "x", "uyê": "kh", "i": "s", "uy": "r", "ô": "m", "u": "b", "o": "v", "uô": "ph" },
                    coda: { m: "m", n: "n", ng: "ng", nh: "nh", c: "c", ch: "ch", t: "t", p: "b", i: "s", y: "s", u: "v", o: "v" },
                    // rhymes that do not split by their letters (the short a is ă: anh, ach = ă + nh, ă + ch (until 2026-12-20 ơ + nh, ơ + ch: still read), ay, au = ă + i, ă + u; ao: a + u)
                    split: { anh: ["ă", "nh"], ach: ["ă", "ch"], oanh: ["oă", "nh"], oach: ["oă", "ch"], ay: ["ă", "i"], au: ["ă", "u"], oay: ["oă", "i"], oau: ["oă", "u"], ao: ["a", "u"], oao: ["oa", "u"] }
                }
            };
            static { VietnameseParser.SIMPLIFIED.qt1 = { ...VietnameseParser.SIMPLIFIED.stack, separate: true }; }

            // Mixtures: the simple writing `simple`, but a rhyme whose coda is one of `chi` (a nasal: never a stop, no entering tone, no Hợp Thư) is the Chi of the table `base`
            static HYBRID = { qt2: { base: "qatt", simple: "stack", chi: ["m", "n"] } };

            // Hợp Thư: the rhymes the tables lack (ong 2, ung 3, uông 4) are written with one shape, the one of the onset: the shape with the marking
            // stroke of the rhyme, a joiner, the plain shape (code of parse(): .hop, e.g. vong -> "v2,v,,0"; the onset field carries the stroke).
            // ông is the shape with the marking stroke 1 alone ("v1,,,0": no second letter); the plain shape alone is the onset without a syllable ("v,,,0": the bare consonant)
            static HOP_THU = { "ong": 2, "ung": 3, "uông": 4, "ông": 1 };

            // Rhymes the table lacks but writes like another one (tried after the table, see _lookup)
            static RHYME_SUBSTITUTES = { "anh": "ơnh", "oanh": "uơnh" };

            // Syllables ending in c, ch, t, p use the rhyme of the nasal twin and an entering tone (6 = âm nhập, 7 = dương nhập)
            static OPEN_DIPHTHONG = { ia: "iê", ya: "yê", ua: "uô", "ưa": "ươ" };

            static STOP_TWIN = { "c": "ng", "ch": "nh", "t": "n", "p": "m" };

            static QATT_VOWEL_MAP = {
                "a": "a", "ă": "aw", "â": "aw2", "e": "e2", "ê": "e", "i": "i",
                "ia": "i2", "iê": "i2", "o": "o2", "ơ": "a2", "ô": "o", "u": "u",
                "ư": "y", "ua": "u2", "uô": "u2", "ưa": "y2", "ươ": "y2", "y": "i",
                "ya": "i2", "yê": "i2",
            };
            static TONE_INT_MAP = {"ngang": 0, "sac": 1, "huyen": 2, "hoi": 3, "nga": 4, "nang": 5};
            static DIACRITIC_MAP = { '\u0300': 'huyen', '\u0301': 'sac', '\u0309': 'hoi', '\u0303': 'nga', '\u0323': 'nang' };

            // decoding: name of a table, or a table itself (rows of rhymes, see DECODINGS)
            // extra: more tables by name ({ name: table }), looked up before VietnameseParser.DECODINGS (an own object can be filled later, followed by setDecoding)
            constructor(decoding = "qatt", extra = {}) {
                this.extra = extra;
                this.setDecoding(decoding);
                // Normalisiere Listen für den Vergleich
                this.onsets = VietnameseParser.ONSETS.map(s => s.normalize('NFD').toLowerCase());
                this.codas = VietnameseParser.CODAS.map(s => s.normalize('NFD').toLowerCase());
                this.vowels = VietnameseParser.VALID_VOWELS.map(s => s.normalize('NFD').toLowerCase());
            }

            // Chooses the decoding used for the "qatt" code of parse(): a name or a table.
            setDecoding(decoding) {
                if (typeof decoding === "string" && Object.hasOwn(VietnameseParser.ALIASES, decoding)) decoding = VietnameseParser.ALIASES[decoding];
                const own = name => typeof name === "string" && !Object.hasOwn(this.extra, name);
                this.simple = own(decoding) && Object.hasOwn(VietnameseParser.SIMPLIFIED, decoding) ? VietnameseParser.SIMPLIFIED[decoding] : null;
                const hybrid = own(decoding) && Object.hasOwn(VietnameseParser.HYBRID, decoding) ? VietnameseParser.HYBRID[decoding] : null;
                this.hybrid = hybrid && { ...VietnameseParser.SIMPLIFIED[hybrid.simple], chi: hybrid.chi };   // the parts of the simple writing, used for every rhyme but the Chi
                const parts = this.simple || this.hybrid;
                if (parts) {
                    const rev = o => { const r = {}; for (const [k, v] of Object.entries(o)) if (!(v in r)) r[v] = k; return r; };
                    this.simpleBack = { nucleus: rev(parts.nucleus), coda: rev(parts.coda) };   // shape -> nucleus, shape -> coda (i for s, u for v)
                }
                if (this.simple) {
                    this.decoding = decoding;
                    this.rhymes = new Map(); this.glyphs = new Map();
                    return;
                }
                const table = typeof decoding === "string" ? (Object.hasOwn(this.extra, decoding) ? this.extra[decoding] : VietnameseParser.DECODINGS[hybrid ? hybrid.base : decoding]) : decoding;
                if (!Array.isArray(table)) throw new Error("Unknown decoding: " + decoding);
                this.decoding = decoding;
                this.rhymes = new Map(); // rhyme -> code of its glyph, e.g. "ư" -> "c5"
                table.forEach((row, i) => row.forEach((rhyme, j) => {
                    if (!rhyme || this.rhymes.has(rhyme)) return;
                    const shape = VietnameseParser.SHAPES[i] === "z" ? "_" : VietnameseParser.SHAPES[i];
                    this.rhymes.set(rhyme, shape + (j < 5 ? j + 2 : ""));
                }));
                this.glyphs = new Map(); // glyph code -> rhyme, the reverse of this.rhymes (also the glyphs whose rhyme another glyph has first)
                table.forEach((row, i) => row.forEach((rhyme, j) => {
                    if (!rhyme) return;
                    const shape = VietnameseParser.SHAPES[i] === "z" ? "_" : VietnameseParser.SHAPES[i];
                    this.glyphs.set(shape + (j < 5 ? j + 2 : ""), rhyme);
                }));
            }

            // ---------- the reverse: QATT glyph -> Quốc Ngữ ----------
            // The spelling of a syllable given as { onset, rhyme, coda, tone, hop } (what QattText.decode makes of a cell of QATT text; coda: the shape above the pair, only qt2):
            // onset: shape of the onset ("_" none), rhyme: code of the rhyme glyph in the table, e.g. "c5" (no rhyme: ông), tone: 0 to 8 as in
            // the qatt code, hop: "ong", "ung", "uông" for the Hợp Thư writing (the onset shape carries the rhyme). null if there is no reading.
            toQuocNgu({ onset, rhyme, coda = "", tone = 0, hop }) {
                if (this.simple) return this._simpleQuocNgu({ onset, rhyme, coda, tone, hop });
                if (this.hybrid) {   // the mixture: the simple writing, only a marked rhyme is read in the table, and only a Chi of its codas (m, n) with tones 0 to 5
                    if (hop) return null;
                    if (coda || !/\d$/.test(rhyme)) return this._simpleQuocNgu({ onset, rhyme, coda, tone, hop });
                    const rh = this.glyphs.get(rhyme);
                    if (!rh || tone > 5 || !this.hybrid.chi.some(c => rh.endsWith(c))) return null;
                } else if (coda) return null;   // a coda above the pair: only the simple writings
                if (!hop && rhyme === "") { // a bare consonant: the plain shape alone
                    const BARE = { dz: "d", d: "đ", z: "", "_": "" };
                    const on = onset in BARE ? BARE[onset] : onset;
                    return on || null;
                }
                let rh = hop || this.glyphs.get(rhyme);
                if (rh === undefined) return null;
                const OPEN = { "iê": "ia", "uyê": "uya", "uô": "ua", "ươ": "ưa" }; // the table writes the open rhymes of the diphthongs with their closed form
                if (rh in OPEN) rh = OPEN[rh];
                if (rh == "ơnh") rh = "anh"; // anh / oanh stand for ơnh / uơnh where the table lacks them (see RHYME_SUBSTITUTES)
                if (rh == "uơnh") rh = "oanh";
                let t = [null, "sac", "huyen", "hoi", "nga", "nang"][tone] || null;
                if (tone == 6 || tone == 7) { // entering tones: the nasal of the twin becomes the stop
                    const stop = { ng: "c", nh: "ch", n: "t", m: "p" };
                    const m = /(ng|nh|n|m)$/.exec(rh);
                    if (!m) return null;
                    rh = rh.slice(0, -m[1].length) + stop[m[1]];
                    t = tone == 6 ? "sac" : "nang";
                }
                return this._spellOnset(onset, rh, t);
            }

            // the reading of a syllable of the simplified orthography: { onset, rhyme: shape of the nucleus (unmarked), coda: shape of the coda ("" none) }
            _simpleQuocNgu({ onset, rhyme, coda, tone, hop }) {
                if (hop) return null;
                if (rhyme === "" && !coda) {   // a bare consonant: the plain shape alone
                    const BARE = { dz: "d", d: "đ", z: "", "_": "" };
                    const on = onset in BARE ? BARE[onset] : onset;
                    return on || null;
                }
                const nucleus = this.simpleBack.nucleus[rhyme === "_" ? "z" : rhyme];
                if (nucleus === undefined) return null;
                let c = coda ? this.simpleBack.coda[coda === "_" ? "z" : coda] : "";
                if (c === undefined) return null;
                if (!c && /^(â|uâ|ă|oă)$/.test(nucleus)) return null;   // â and ă never stand without a coda
                if (c === "i" && /(â|ă)$/.test(nucleus)) c = "y";   // ây, ay, uây, oay
                if (c === "u" && /^(o?a|o?e)$/.test(nucleus)) c = "o";   // ao, oao, eo, oeo
                let rh = nucleus + c;
                const SPELL = { "ănh": "anh", "ăch": "ach", "oănh": "oanh", "oăch": "oach", "ơnh": "anh", "ơch": "ach", "uơnh": "oanh", "uơch": "oach", "ăy": "ay", "oăy": "oay", "ău": "au", "oău": "oau" };
                if (rh in SPELL) rh = SPELL[rh];
                const OPEN = { "iê": "ia", "uyê": "uya", "uô": "ua", "ươ": "ưa" };   // the diphthongs without a coda are written open
                if (rh in OPEN) rh = OPEN[rh];
                const t = [null, "sac", "huyen", "hoi", "nga", "nang"][tone] || null;
                if (/^(c|ch|t|p)$/.test(c) && t !== "sac" && t !== "nang") return null;   // a stop takes sắc or nặng only
                return this._spellOnset(onset, rh, t);
            }

            // onset and rhyme (without tone) -> the spelling with the tone mark: c, k or q, g or gh, ng or ngh as the rhyme asks
            _spellOnset(onset, rh, t) {
                const BACK = { "_": "", dz: "d", d: "đ", b: "b", c: "c", g: "g", ng: "ng" };
                let on = onset in BACK ? BACK[onset] : onset;
                const next = rh[0];
                if (onset == "c") { // c, k or q
                    if (/^(uâ|uê|uy|uơ|oa|oă|oe)/.test(rh)) { on = "qu"; rh = rh.slice(1); if (rh[0] == "o") rh = "u" + rh.slice(1); if (rh == "âc") rh = "ôc"; } // quốc is written like quấc
                    else if (/^(e|ê|i|y|iê|ia)/.test(rh)) on = "k";
                } else if (onset == "g" && /^(e|ê|i)/.test(rh)) on = "gh";
                else if (onset == "ng" && /^(e|ê|i)/.test(rh)) on = "ngh";
                return on + this._tonePlaced(rh, t);
            }

            // the tone mark on the right vowel of a rhyme (modern spelling: the vowel with a hat or horn, else the middle one, with a coda the second, else the first: hòa, thúy)
            _tonePlaced(rhyme, tone) {
                const MARK = { sac: "\u0301", huyen: "\u0300", hoi: "\u0309", nga: "\u0303", nang: "\u0323" };
                if (!tone) return rhyme;
                const chars = Array.from(rhyme.normalize("NFC"));
                const isVowel = c => /[aăâeêioôơuưy]/i.test(c);
                const vowels = chars.map((c, i) => isVowel(c) ? i : -1).filter(i => i >= 0);
                // the glide u of qu is not a vowel of the rhyme
                let at;
                const modified = vowels.filter(i => /[ăâêôơư]/i.test(chars[i]));
                if (modified.length) at = modified[modified.length - 1];
                else if (vowels.length == 1) at = vowels[0];
                else if (vowels.length == 3) at = vowels[1];
                else if (vowels.length == 2) {
                    const closed = vowels[1] < chars.length - 1; // a coda follows: the second vowel (toán), else the first (hòa, thúy, mái)
                    at = closed ? vowels[1] : vowels[0];
                } else return rhyme;
                chars[at] = (chars[at].normalize("NFD")[0] + (chars[at].normalize("NFD").slice(1)) + MARK[tone]).normalize("NFC");
                return chars.join("");
            }

            // Result: .code is the older code of the phoneme glyphs (the former renderer.js, removed), .qatt the code of the decoding (qatt.js, see _qattCode)
            parse(word) {
                if (/[fjwz]/i.test(word.slice(1)) && !word.toLowerCase().startsWith('gi')) return null;   // f, j, w, z are onsets (ph, tr, v, d / gi), nowhere else

                let normalized = word.normalize('NFD').toLowerCase();
                let tone = 'ngang';
                let toneChar = '';

                // 1. Ton isolieren
                for (let char of normalized) {
                    if (VietnameseParser.DIACRITIC_MAP[char]) {
                        tone = VietnameseParser.DIACRITIC_MAP[char];
                        toneChar = char;
                        normalized = normalized.replace(char, '');
                        break;
                    }
                }

                let res = { onset: '', glide: '', vowel: '', coda: '', tone: tone };
                let temp = normalized;

                // 2. Anlaut
                for (let o of this.onsets) {
                    if (temp.startsWith(o)) {
                        res.onset = o;
                        temp = temp.substring(o.length);
                        break;
                    }
                }
                // an onset alone is a bare consonant: the plain shape without a rhyme (not gi: that is the syllable gi)
                if (res.onset && res.onset !== "gi" && temp === "" && tone === 'ngang') {
                    const shape = VietnameseParser.QATT_ONSET_MAP[res.onset] || res.onset;
                    return { code: shape + ",,,0", qatt: shape + ",,,0", hop: null, onset: res.onset, glide: "", vowel: "", coda: "", tone: tone };
                }
                // what is written after the onset, as in the spelling (the rhyme looked up in the decoding)
                let spelling = temp.normalize('NFC');
                if (res.onset == "qu") spelling = spelling == "a" ? "oa" : "u" + (spelling == "ôc" ? "âc" : spelling);   // special rules: quốc is treated like quấc; qua is oa (not ua, which is the open form of uô, as in cua)
                if (res.onset == "gi" && spelling == "") spelling = "i";

                if (res.onset == "qu") {
                    res.onset = "q";
                    res.glide = "u";
                }

                // 3. Auslaut (Coda)
                for (let c of this.codas) {
                    if (temp.endsWith(c) && temp.length > c.length) {
                        let remainder = temp.substring(0, temp.length - c.length);
                        if (remainder.length > 0) {
                            res.coda = c;
                            temp = remainder;
                            break;
                        }
                    }
                }

                // 4. Glide (u/o) vs Vokal
                if (temp.length >= 2 && !this.vowels.includes(temp) && (temp.startsWith('u') || temp.startsWith('o'))) {
                    const first = temp[0];
                    const rest = temp.substring(1);
                    if (this.vowels.includes(rest)) {
                        res.glide = first;
                        res.vowel = rest;
                        temp = "";
                    }
                } else if (!temp && res.onset === "gi") {
                    res.vowel = "i";
                }

                // 5. Restlicher Vokal-Kern
                if (temp !== "" && this.vowels.includes(temp)) {
                    res.vowel = temp;
                    temp = "";
                }
                
                // Fallback für semi-vokale Auslaute (i/y/o/u am Ende)
                if (!res.coda && res.vowel.length > 1) {
                    const lastChar = res.vowel[res.vowel.length-1];
                    if (["i","y","o","u"].includes(lastChar)) {
                        res.coda = lastChar;
                        res.vowel = res.vowel.slice(0, -1);
                        if (lastChar == "y" || lastChar == "u") {
                            if (res.vowel == "a") res.vowel = "ă";
                        }
                    }
                }

                if (temp !== "" || res.vowel === "") return null;

                return this._finalize(res, toneChar, spelling);
            }

            // Code for qatt.js after the decoding: "onset,shape+marking,,tone", e.g. tự -> "t,c5,,5".
            // The rhyme (glide, vowel and coda together) is looked up in the rhyme table; syllables ending in c, ch, t, p take the
            // rhyme of their nasal twin and an entering tone (sắc 6, nặng 7). null if the rhyme is not in the table.
            _qattCode(res, spelling) {
                const { rhyme, tone } = this._rhymeAndTone(res, spelling);
                const glyph = this._lookup(rhyme, res);
                if (!glyph) return null;
                const onset = VietnameseParser.QATT_ONSET_MAP[res.onset] || res.onset || "_";
                return [onset, glyph, "", tone].join(",");
            }

            // Code of the simplified orthography: "onset,nucleus,coda,tone" (unmarked shapes), e.g. tiếng -> "t,x,ng,1", chữ -> "ch,tr,,4"; null if the rhyme does not split
            _simpleCode(res, spelling) {
                const { nucleus, coda, split } = this.simple || this.hybrid;
                const parts = r => split[r] || (nucleus[r] !== undefined ? [r, ""] : (() => {
                    const m = /(ng|nh|ch|m|n|c|t|p|i|y|u|o)$/.exec(r);
                    if (!m || nucleus[r.slice(0, -m[1].length)] === undefined) return null;
                    const n = r.slice(0, -m[1].length), c = m[1];
                    if (c == "i" && /^u?â$/.test(n)) return null;   // ây, uây (never âi)
                    if (c == "y" && !/^u?â$/.test(n)) return null;   // y as a coda only after â (ay, oay: split)
                    if (c == "o" && !/^o?e$/.test(n)) return null;   // o as a coda only in eo, oeo (ao, oao: split)
                    if (c == "u" && /^o?e$/.test(n)) return null;
                    return [n, c];
                })());
                let found = null;
                for (const r of this._candidates(spelling, res)) if ((found = parts(r))) break;
                if (!found) return null;
                if (/^(c|ch|t|p)$/.test(found[1]) && res.tone != "sac" && res.tone != "nang") return null;   // a stop takes sắc or nặng only
                const onset = VietnameseParser.QATT_ONSET_MAP[res.onset] || res.onset || "_";
                const shape = s => s === "z" ? "_" : s;
                return [onset, shape(nucleus[found[0]]), found[1] ? shape(coda[found[1]]) : "", VietnameseParser.TONE_INT_MAP[res.tone] || 0].join(",");
            }

            // The spellings under which a rhyme is looked up: as written, then the substitutes: after qu the glide u is written o (quen = qoen),
            // a y at the start is an i, anh / oanh are ơnh / uơnh where the table has no anh / oanh, the open ia, ua, ưa are iê, uô, ươ
            _candidates(rhyme, res) {
                const candidates = [rhyme];
                if (res.onset == "q" && rhyme.startsWith("u")) candidates.push("o" + rhyme.slice(1));
                for (const r of candidates.slice()) if (r.startsWith("y")) candidates.push("i" + r.slice(1));   // a y at the start of the rhyme is an i (yêu = iêu, y = i, yên = iên, ya = ia)
                for (const r of candidates.slice()) { const alt = VietnameseParser.RHYME_SUBSTITUTES[r]; if (alt) candidates.push(alt); }
                for (const r of candidates.slice()) { const m = /^(.*?)(ia|ya|ua|ưa)$/.exec(r); if (m) candidates.push(m[1] + VietnameseParser.OPEN_DIPHTHONG[m[2]]); } // the open ia, ua, ưa are the rhymes iê, uô, ươ where the table has only those (chia = chiê)
                return candidates;
            }

            // The glyph of a rhyme: the table first, then the substitutes (_candidates)
            _lookup(rhyme, res) {
                for (const r of this._candidates(rhyme, res)) if (this.rhymes.has(r)) return this.rhymes.get(r);
                return null;
            }

            _rhymeAndTone(res, spelling) {
                let rhyme = spelling, tone = VietnameseParser.TONE_INT_MAP[res.tone] || 0;
                const twin = VietnameseParser.STOP_TWIN[res.coda];
                if (twin) {
                    rhyme = rhyme.slice(0, rhyme.length - res.coda.length) + twin;
                    if (res.tone == "sac") tone = 6;
                    else if (res.tone == "nang") tone = 7;
                }
                return { rhyme, tone };
            }

            // Hợp Thư code for a rhyme that the table lacks (ong, ung, uông), else null: "shape+mark,shape,,tone"
            _hopCode(res, spelling) {
                const { rhyme, tone } = this._rhymeAndTone(res, spelling);
                const mark = VietnameseParser.HOP_THU[rhyme];
                if (mark === undefined || this.rhymes.has(rhyme)) return null;
                const shape = VietnameseParser.QATT_ONSET_MAP[res.onset] || res.onset || "_";
                return mark > 1 ? [shape + mark, shape, "", tone].join(",") : [shape + mark, "", "", tone].join(",");   // ông: the form with stroke 1 alone
            }

            // a code of the simple writing whose onset is the nucleus's own sign (lơ "l,l,,0", ngang "ng,ng,ng,0"): written with the nucleus alone
            static _own(code) { const [on, nu] = code.split(","); return on === nu; }

            // .qatt and .hop of parse(): the table, the simple writing, or the mixture (the simple writing, but the Chi of the table where the coda is one of its chi)
            _codes(res, spelling) {
                if (this.simple) {
                    const code = this._simpleCode(res, spelling);
                    return { qatt: code && (this.simple.separate || VietnameseParser._own(code)) ? "~" + code : code, hop: null };   // qt1, and the stack where the onset is the nucleus's own sign: marked with "~" (the nucleus alone)
                }
                if (this.hybrid) {
                    const code = this._simpleCode(res, spelling), coda = code && code.split(",")[2];
                    if (coda && this.hybrid.chi.includes(this.simpleBack.coda[coda])) {
                        const chi = this._qattCode(res, spelling);
                        if (chi && /\d,,[0-5]$/.test(chi)) return { qatt: chi, hop: null };   // a Chi of the table (a marked rhyme, no entering tone); else the simple writing
                    }
                    return { qatt: code && VietnameseParser._own(code) ? "~" + code : code, hop: null };   // lơ, nga, ngang: the nucleus alone (as qt1)
                }
                return { qatt: this._qattCode(res, spelling), hop: this._hopCode(res, spelling) };
            }

            _finalize(res, toneChar, spelling) {
                const toNFC = (s) => {
                    if (!s) return "";
                    let t = s.normalize('NFC');
                    if (s === res.vowel) {
                        let p = t.length - 2;
                        if (["iê", "uô", "ươ", "yê"].includes(t.substr(0,2))) p = 2;
                        if (p < 0) p = 0;
                        t = (t.slice(0, p + 1) + toneChar + t.slice(p + 1));
                    }
                    return t.normalize('NFC');
                };

                const code = [
                    VietnameseParser.QATT_ONSET_MAP[res.onset] || res.onset || "_",
                    (res.glide ? "w" : "") + (VietnameseParser.QATT_VOWEL_MAP[res.vowel.normalize('NFC')] || res.vowel),
                    (res.coda == "o" ? "u" : res.coda == "y" ? "i" : res.coda || ""),
                    VietnameseParser.TONE_INT_MAP[res.tone] || "0"
                ].join(",").replace("c,wo,", "c,waw2,");

                return {
                    code: code,
                    ...this._codes(res, spelling),
                    onset: res.onset,
                    glide: res.glide,
                    vowel: toNFC(res.vowel),
                    coda: res.coda,
                    tone: res.tone
                };
            }
}
