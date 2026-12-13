/*
The QATT fonts (fonts/*.woff2) and the sizes offered by the code table (admin/view.html?f=fonts&p=admin/codetable.html) and editor.html.

  <select id="font" data-qatt-fonts></select>   all fonts as options (value = CSS family), the choice sets --qfont on <html>;
                                                data-qatt-default="QATT Brush" preselects another font than the default of the list
                                                (the fonts marked admin: true are only offered to admins, see isAdmin below; cjk: true = the font also has Chữ Nôm characters (its CJK slices, see QATT_CDN), only those are offered in the Writer of the Chunom site)
  <select id="size" data-qatt-sizes></select>   the sizes (value = pixels of a glyph in the grid of the code table (admin/view.html?f=fonts&p=admin/codetable.html))

Every page of both sites gets this file from js/navigation.js (written into the <head> right after it); a page does not load it itself (only Qatt.org Notes,
which has no navigation.js). It defines the @font-face rules of every font, also "Pen", the CJK font of --font-cjk (css/site.css), and fills these selects
as soon as the parser has added them. Its globals are var: it may run twice (admin/view.html). The font files are in the R2 bucket at cdn.qatt.org (QATT_CDN).
*/
var QATT_FONTS = [
  { family: "HaiMinh Light",        label: "Hài Minh light",   file: "haiminh-light-letters", big: "haiminh-light", cjk: true },
  { family: "HaiMinh",              label: "Hài Minh",         file: "haiminh-letters", big: "haiminh", cjk: true },   // the KAGE Mincho of GlyphWiki with the radical forms of Pen (profiles/haiminh*.json of the private repository), its QATT letters the glyphs of Migoi with the Pen stroke, PA and Latin in Pen; letters here (a subset of the big font), CJK, Latin and PA from the big font; Light, Medium and Bold the same
  { family: "HaiMinh Medium",       label: "Hài Minh medium",  file: "haiminh-medium-letters", big: "haiminh-medium", cjk: true },
  { family: "HaiMinh Bold",         label: "Hài Minh bold",    file: "haiminh-bold-letters", big: "haiminh-bold", cjk: true },
  { family: "KhaiPhong",            label: "Khải Phong",       file: "haiminh-letters", big: "khaiphong", cjk: true },   // HaiMinh Regular with the Kaisho of TW-Kai in its CJK part (khaiphong_build.py of the private repository): QATT letters, PA and Latin those of HaiMinh
  { family: "TrienPhong",           label: "Triện Phong",      big: "trienphong", cjk: true },   // small seal script (Unicode 18 Seal block, the glyphs of Sealie; the whole font is OFL 1.1) for the characters of the dictionary and the IME (21,500), the others composed by their IDS; Han characters and Chữ Nôm only (no file: only its CJK slices, cut by the table below; no QATT letters, PA or Latin); the download trienphong.ttf
  { family: "QATT Gothic ExtraLight", label: "Gothic extralight",   file: "qatt-gothic-extralight-letters", big: "qatt-gothic-extralight", cjk: true },   // as Pen: letters here (the same strokes as its big font), CJK from the big font Gothic (the KAGE Gothic of GlyphWiki with the radical forms of Pen)
  { family: "QATT Gothic Rounded ExtraLight", label: "Gothic rounded extralight", file: "qatt-gothic-rounded-extralight-letters", big: "qatt-gothic-rounded-extralight", cjk: true },   // QATT Gothic with round stroke ends and corners (its big font rounded: round_font.py of the private repository)
  { family: "QATT Gothic Wide",      label: "Gothic wide",         file: "qatt-gothic-wide", big: "qatt-gothic-extralight", cjk: true },   // its CJK: the same big font
  { family: "Pen Thin",        label: "Pen thin",                file: "pen-thin-letters", big: "pen-thin", cjk: true },
  { family: "Pen Light",       label: "Pen light",               file: "pen-light-letters", big: "pen-light", cjk: true },
  { family: "Pen",             label: "Pen",                     file: "pen-letters", big: "pen", cjk: true, default: true },   // the QATT letters are a small subset of the big font Pen (the same strokes), CJK and Latin come from its big file
  { family: "Pen Medium",      label: "Pen medium",              file: "pen-medium-letters", big: "pen-medium", cjk: true },
  { family: "PhongThao",       label: "Phong Thảo",          file: "phongthao-letters", big: "phongthao", cjk: true },   // as Migoi: letters here, CJK from the big font (the ideographs in its pencil strokes, the rest Pen Light; the QATT letters drawn from the KAGE glyphs of admin/glyphs.html, as Migoi)
  { family: "Migoi",              label: "Migoi",                        file: "migoi-letters", big: "migoi", cjk: true },   // as Pen and Celluloid: letters here, CJK from the big font; the QATT letters are drawn from the KAGE glyphs of admin/glyphs.html (private repository: tools/build_kage_font.py, build_all.py)
  { family: "Celluloid",          label: "Celluloid",                    file: "celluloid-letters", big: "celluloid", cjk: true },   // as Pen: letters here, CJK from the big font
  { family: "Celluloid B",        label: "Celluloid B",                  file: "celluloid-b" },   // QATT letters only (no CJK), the Celluloid strokes from the KAGE glyphs
  { family: "QATT Hat Gao",          label: "Hạt Gạo",             file: "qatt-hat-gao" },
  { family: "QATT Snip",             label: "Snip",                file: "qatt-snip" },
  { family: "QATT Manh",             label: "Mảnh",                file: "qatt-manh" },
  { family: "QATT Metro",            label: "Metro",               file: "qatt-metro" },
  { family: "QATT N7K",              label: "N7K",                 file: "qatt-n7k" },
  { family: "QATT Khai",             label: "Khai (draft)",        file: "qatt-khai", admin: true },
  { family: "QATT Khai Wide",        label: "Khai wide (draft)",   file: "qatt-khai-wide", admin: true },
  { family: "QATT Khai v2",          label: "Khai v2 (draft)",     file: "v2-qatt-khai", admin: true },
  { family: "QATT Prototype Light",  label: "Prototype light",     file: "qatt-prototype-light", admin: true },
  { family: "QATT Brush",            label: "Brush-like",          file: "qatt-brush", admin: true },
  { family: "Nom Ink Composed Even", label: "Nôm Ink composed (draft)", big: "nom-ink-composed-even", cjk: true, admin: true },   // Chữ Nôm and Han characters only (17,029; no QATT letters, PA or Latin: no file, so only its CJK slices): composed from the handwriting of Nôm Ink (feature ink of the private repository), cut by the table below
];
// PA, the phonetic annotation (pa/index.html). The big fonts (cjk: true) have PA in them (merge_pa.py of the private repository, the slice web/<big>-pa.woff2); these files are for the fonts without CJK (legacy): the families "PA" and "PA Phong Thao", used by the writer behind the QATT font
var PA_FONTS = [
  { family: "PA",             file: "pa" },
  { family: "PA Pen",         file: "pa-pen" },
  { family: "PA Migoi",       file: "pa-migoi" },
  { family: "PA Gothic",      file: "pa-gothic" },
  { family: "PA Celluloid",   file: "pa-celluloid" },
  { family: "PA Gothic Rounded", file: "pa-gothic-rounded" },
  { family: "PA Phong Thao",  file: "pa-phongthao" },
];
// the PA fonts that go behind a QATT font (the fonts of PA text in the Chunom writer and in Notes): the one of its stroke style, then the plain one
var paFontStack = family => { const own = family === "PhongThao" ? "PA Phong Thao" : family === "Migoi" ? "PA Migoi" : /^Pen/.test(family) ? "PA Pen" : /^QATT Gothic Rounded/.test(family) ? "PA Gothic Rounded" : /^QATT Gothic/.test(family) ? "PA Gothic" : /^Celluloid/.test(family) ? "PA Celluloid" : null; return own ? [own, "PA"] : ["PA"]; };
// the old CSS names of renamed fonts -> the new ones (a note of Qatt.org Notes keeps the name of its font: notes.js looks it up here first)
var QATT_FONT_RENAMED = { "QATT Gothic": "QATT Gothic ExtraLight", "QATT Gothic Rounded": "QATT Gothic Rounded ExtraLight", "Hai Minh": "HaiMinh", "Hai Minh ExtraLight": "HaiMinh Light", "Hai Minh Light": "HaiMinh", "Hai Minh Bold": "HaiMinh Bold", "Hai Minh Medium": "HaiMinh Medium", "HaiMinh ExtraLight": "HaiMinh Light" , "QATT Pen": "Pen", "QATT Pen Thin": "Pen Thin", "QATT Pen Light": "Pen Light", "QATT Pen Medium": "Pen Medium"};
// big: the name of the big font of this font (chunom-assets/fonts/<big>.ttf, for the desktop), whose web files are in fonts/web/ of QATT_CDN (hannom_web_slices.py):
// cjk: true: its CJK slices (<big>-NN.woff2) for CJK ideographs, radicals, fullwidth forms and CJK punctuation
// from the Chunom site, cut into small slices (chunom-assets/fonts/web/<name>-NN.woff2, a few hundred KB each; the whole font took seconds to load and unpack
// before its first character appeared): the browser loads only the slices whose characters are shown. Slice 00 holds the characters of Level 1 of
// chunom/dict.csv (the most frequent words), of the headings of the homepages, of the Top 100 and of the Bookshelf teaser of the search, 01 the rest of dict.csv, the others the remaining characters in the order of the code points; the same for every font.
// The table is written by hannom_web_slices.py of the private repository (feature fonts); font-display: swap, so a character is shown in the next font until its slice is there.
// the files: see QATT_CDN below (fonts/ = the letters and the fonts of the lists, fonts/web/ = the slices and the Latin)
/* slices: begin */
var QATT_CJK_SLICES = [
  "U+2FF0, U+31F4, U+340C, U+35C2, U+3D4B, U+4E09, U+4E10, U+4E8B, U+4E9B, U+4EBA, U+4ECD, U+4F53, U+5040, U+5099, U+50B3, U+5143, U+5171, U+518A, U+522B, U+5289, U+5357, U+53EA, U+5400, U+5404, U+540C, U+540F, U+5427, U+543B, U+5450, U+547D, U+548D, U+54FF, U+554F, U+5583, U+56FA, U+570B, U+5728, U+5740, U+578C, U+57CE, U+5973-5974, U+5982, U+5991, U+59AC, U+59D1, U+5B57, U+5C3C, U+5C40, U+5C71, U+5E73-5E74, U+5E95, U+5F79, U+6044, U+606A, U+6144, U+61A2, U+6208, U+6210, U+6237, U+624D, U+62F1, U+6307, U+6392, U+6539, U+65B0, U+65BC, U+65E6, U+660C, U+6625, U+6642, U+6708, U+6731, U+6842, U+68CB, U+694A, U+6B23, U+6B3A, U+6B4C, U+6B62, U+6B66, U+6C9B, U+6CA1, U+6CCA, U+6E03, U+6F14, U+6FDF, U+722B, U+7232, U+7279, U+72C0, U+74CA, U+751F, U+7576, U+788E, U+79AE, U+7A7A, U+7A96, U+7B54, U+7CA6, U+7D30, U+7D42, U+7F85, U+7F8E, U+7FA4, U+7FC1, U+8012, U+80E1, U+81EA, U+826F, U+82B1, U+82F1, U+8339, U+88AB, U+8A13, U+8A5E, U+8A69, U+8A9E, U+8AA0, U+8C9D, U+8CA2, U+8CE6, U+8D8A, U+8E22, U+8ECD, U+8FB0, U+9054, U+9076, U+9285, U+962E, U+9673, U+96C6, U+97F3, U+9999, U+9EBB, U+FF1A, U+20027, U+200E9, U+20129, U+2013C, U+201CD, U+2029A-2029B, U+204E8, U+2052D, U+209B3, U+20AFE, U+20B20, U+20C4A, U+2139D, U+215C9, U+21890, U+21975-21982, U+21A38, U+221A5, U+229DA, U+2321C, U+2412F, U+24BE9, U+24F93, U+24FF0, U+25669, U+25A9D, U+25FD7, U+2629A, U+264B9, U+2693E, U+27289, U+275F1, U+2784A, U+27D51, U+2825F, U+2846E, U+2856D, U+285B2, U+2B968, U+2BBF3, U+2C65E, U+31EB5",
  "U+31F6, U+3575, U+36EA, U+3E65, U+4021, U+43E7, U+43FE, U+4B14, U+4E00, U+4E07, U+4E0A-4E0B, U+4E0D, U+4E15-4E16, U+4E2D, U+4E3B, U+4E43, U+4E4B, U+4E59, U+4E8C, U+4E92, U+4E94, U+4E9C, U+4EA4, U+4EC1, U+4EC9-4ECA, U+4ED5-4ED6, U+4ED9, U+4EE3, U+4EF6-4EF7, U+4F1A, U+4F2F, U+4F34-4F35, U+4F48, U+4F4D-4F4E, U+4F5B-4F5C, U+4F75, U+4F7F, U+4FC2, U+4FD7, U+4FDD, U+4FE1, U+5024, U+505C, U+5068, U+50B7, U+5112, U+5146, U+5148-5149, U+515A, U+515C, U+5165, U+5168, U+516C, U+5178, U+5185, U+51ED, U+51FA, U+5206, U+5236, U+524D, U+5272, U+528D, U+529B, U+529F-52A1, U+52A9, U+52B8, U+52D5, U+52D9, U+52E2, U+52E4, U+5305, U+5316-5317, U+5340-5341, U+534A, U+5352, U+535A, U+5370-5371, U+5377, U+539F, U+53A4, U+53C2, U+53CA, U+53CD, U+53E3-53E5, U+53EB, U+53F0, U+53F2, U+53F8, U+5408, U+540D, U+5412, U+541D, U+5442, U+5448, U+5473, U+5478, U+548C, U+54B9, U+54C1, U+54E1, U+54ED, U+550F, U+552D, U+552F, U+554A, U+5582, U+559D, U+5632, U+5660, U+5672, U+56C9, U+56DB, U+56DE, U+5716, U+571F, U+5730, U+573B, U+574A, U+5766, U+576D, U+57C3, U+57CB, U+57DF, U+57FA, U+5802, U+5806, U+5831, U+5834, U+584A, U+5858, U+589E, U+58D3, U+58EB, U+5916, U+591A, U+5927, U+5929-592A, U+5931, U+593E, U+5947, U+5965, U+599D, U+59B8, U+59C5, U+59C9, U+5A18, U+5A66, U+5A84, U+5A92, U+5ABD, U+5AE9, U+5B50, U+5B54, U+5B5F, U+5B66, U+5B89, U+5B9A, U+5BA2, U+5BAE, U+5BB6, U+5BD4, U+5BE6, U+5BFE, U+5C07, U+5C0B, U+5C0F, U+5C11, U+5C55, U+5C6C, U+5CF6, U+5DE5, U+5DFE, U+5E02-5E03, U+5E1D, U+5E2B, U+5E38, U+5E40, U+5E45, U+5E78, U+5E84, U+5E97, U+5E9C, U+5EA6, U+5EAD, U+5EAF, U+5ECA, U+5EDA, U+5F0F, U+5F13, U+5F15, U+5F35, U+5F37, U+5F48, U+5F4C, U+5F62, U+5F71, U+5F85, U+5F8A-5F8C, U+5F90, U+5FB7, U+5FC3, U+5FC5, U+5FD7, U+6025, U+6068-6069, U+606F, U+6094, U+60B2, U+60B6, U+60C5, U+60DC, U+60F3, U+610F, U+611F, U+6216, U+6230, U+623F, U+624B, U+6252-6253, U+6255, U+6267, U+6295, U+62D6, U+62E0, U+6372, U+63A2, U+63A5, U+63A8, U+63D0, U+642C, U+6491, U+650E, U+652F, U+653F, U+6559, U+6570, U+6587, U+6597, U+6599, U+65A4, U+65B9, U+65D7, U+65E5, U+65EC, U+660E, U+6613, U+661F, U+666F, U+66AB, U+66C9, U+66E0, U+66F0, U+66F8, U+66FE-6700, U+670B, U+671D, U+671F, U+672C, U+672E, U+673A, U+6743, U+674E-6750, U+6761, U+6771, U+6797, U+679C, U+67E5, U+6838, U+683C, U+6848, U+6912, U+695B, U+696D, U+6A02, U+6B21, U+6B31, U+6B46-6B47, U+6B50, U+6B63-6B65, U+6B72, U+6B77, U+6BB7, U+6BBF, U+6BCF, U+6BD5, U+6C11, U+6C23, U+6C34, U+6C42, U+6C7A, U+6C94, U+6C99, U+6CB3, U+6CB9, U+6CBB, U+6CD5, U+6CE3, U+6CE8, U+6D0B, U+6D32, U+6D4E, U+6D6A, U+6D77, U+6DFB, U+6E05, U+6E1A, U+6E56, U+6E90, U+6EDD, U+6F22, U+706B, U+708A, U+7112, U+7121, U+7136, U+722D, U+7238, U+7247-7248, U+725F, U+7262, U+7269, U+72AC, U+72AF, U+732B, U+7368, U+7389, U+738B, U+73E0, U+73ED, U+73FE, U+7406, U+74E6, U+74F6, U+7523, U+7528, U+7531, U+754C, U+7551, U+75C5, U+767C-767D, U+7687, U+76D2, U+76D8, U+76EE, U+7701, U+770B, U+771C, U+773E, U+7814, U+7881, U+793A, U+793C, U+793E, U+7956, U+795D-795E, U+798F, U+79CB, U+79D1, U+7A0B, U+7A76, U+7ACB, U+7AE0, U+7AF6, U+7B2C, U+7B46, U+7B95, U+7B97, U+7BC0, U+7C7A, U+7C93, U+7CBE, U+7CCA, U+7CD6, U+7CDD, U+7CFB, U+7D00, U+7D05, U+7D19-7D1A, U+7D44, U+7D4C, U+7D4F-7D50, U+7D71, U+7DA0, U+7E01, U+7E3D, U+7E54, U+7E87, U+7F6E, U+7FA9, U+8001, U+8003, U+8005, U+806A, U+806F, U+8072, U+80FD, U+8205, U+8209, U+820D, U+822A, U+8239, U+825A, U+8272, U+8287, U+8292, U+82B8, U+82E6, U+8336, U+83ED, U+83EF, U+8425, U+843B, U+847B, U+84EE, U+85E5, U+862D, U+884C, U+885B, U+885D, U+88FD, U+8956, U+897F, U+8981, U+898B, U+8996, U+89C0, U+89E3, U+8A00, U+8A08, U+8A55, U+8A66, U+8A8D, U+8ABF, U+8AD6, U+8B49, U+8B66, U+8B6F, U+8B80, U+8C6B, U+8CA1, U+8CAA, U+8CD6, U+8CF4, U+8DE2, U+8DEA, U+8E4E, U+8EAB, U+8ECA, U+8F14, U+8F2A, U+8FB9, U+8FD1, U+8FF7, U+8FFA-8FFB, U+9014, U+901A, U+9020, U+9023, U+904E, U+9053, U+9069, U+90A6, U+90E8, U+90FD, U+9109, U+91CB, U+91CD, U+91CF, U+91D1, U+9251, U+9280, U+9322, U+9404, U+9577, U+9593, U+95A2, U+9632, U+9634, U+963F-9640, U+9645, U+9650, U+9662-9663, U+968A, U+96AA, U+96BB, U+96D6, U+96FB, U+9752, U+9769, U+97FF, U+9810, U+9818, U+982D, U+984C, U+985E, U+98DB, U+9952, U+9996, U+99AC, U+9AD8, U+9B25, U+9B5A, U+9CE5, U+9ED8, U+9EDE, U+9EF0, U+9F8D, U+FA24, U+16FF1, U+20040, U+20042, U+20066, U+200E3, U+20127, U+2014D, U+20173, U+2029F, U+202E5, U+202FA, U+204C0, U+205A4, U+2089E, U+20B03, U+20BA9, U+20BC6, U+20C18, U+20C3A, U+20CD0, U+20CD2, U+20CE8, U+20DA2, U+20E12, U+20E17, U+20E1C, U+20E72, U+20E7E, U+2102F, U+21255, U+212B2, U+213A5, U+213E6, U+215A1, U+215CB, U+215F6, U+2162F, U+216A2, U+216D4, U+21795, U+21959, U+21A0C, U+21A39, U+21B88, U+21BA3, U+21D80, U+21F6B, U+2209E, U+225B5, U+225FC, U+2263E, U+226B8, U+2271D, U+22720, U+22759, U+22782, U+22785, U+227D8, U+228B2, U+22A6E, U+22A7F-22A80, U+22B23, U+22B2D, U+22B72, U+22BAA, U+22CA7, U+22EBA, U+230E3, U+23176, U+231DC, U+231DE, U+23216, U+232C0, U+23380-23383, U+23603, U+236E0, U+236E4, U+2398D, U+23A42, U+23DF7, U+24018, U+242A1, U+2439C, U+245B9, U+245F2, U+2466D, U+247A6, U+24930, U+24BC6, U+24C82, U+24CC4, U+24CC7, U+24F78, U+2512C, U+251BE, U+253CC, U+25409, U+254A5, U+25637, U+25A6F, U+25E70, U+25F62, U+25F98, U+264C5, U+26591, U+26627, U+26744, U+268F0, U+26CBF, U+27077, U+27184, U+275B1, U+27607, U+27D46, U+27DF8, U+27E1D, U+27E7C, U+27F0B, U+27FC6, U+27FE8, U+28008, U+28178, U+2845C, U+2847B, U+28508, U+28585, U+28887, U+28914, U+28C7D, U+28D26, U+28DD1, U+290F3, U+29132, U+29179, U+29218, U+29D5C, U+2A004, U+2A773, U+2AC02, U+2B005, U+2B1F0, U+2B8A9",
  "U+2025-2026, U+203B, U+25CE, U+2E80-2FD5, U+2FF1-31EF, U+3400-340B, U+340D-3563",
  "U+3564-3574, U+3576-35C1, U+35C3-36E9, U+36EB-3886",
  "U+3887-3BA6",
  "U+3BA7-3D4A, U+3D4C-3E64, U+3E66-3EC8",
  "U+3EC9-4020, U+4022-41E9",
  "U+41EA-43E6, U+43E8-43FD, U+43FF-450B",
  "U+450C-482B",
  "U+482C-4B13, U+4B15-4B4C",
  "U+4B4D-4DBF, U+4E01-4E06, U+4E08, U+4E0C, U+4E0E-4E0F, U+4E11-4E14, U+4E17-4E2C, U+4E2E-4E3A, U+4E3C-4E42, U+4E44-4E4A, U+4E4C-4E58, U+4E5A-4E8A, U+4E8D-4E91, U+4E93, U+4E95-4E9A, U+4E9D-4EA3, U+4EA5-4EB9, U+4EBB-4EC0, U+4EC2-4EC3",
  "U+4EC4-4EC8, U+4ECB-4ECC, U+4ECE-4ED4, U+4ED7-4ED8, U+4EDA-4EE2, U+4EE4-4EF5, U+4EF8-4F19, U+4F1B-4F2E, U+4F30-4F33, U+4F36-4F47, U+4F49-4F4C, U+4F4F-4F52, U+4F54-4F5A, U+4F5D-4F74, U+4F76-4F7E, U+4F80-4FC1, U+4FC3-4FD6, U+4FD8-4FDC, U+4FDE-4FE0, U+4FE2-5023, U+5025-503F, U+5041-505B, U+505D-5067, U+5069-5098, U+509A-50B2, U+50B4-50B6, U+50B8-5111, U+5113-5142, U+5144-5145, U+5147, U+514A-5159, U+515B, U+515D-5164, U+5166-5167, U+5169-516B, U+516D-5170, U+5172-5177, U+5179-5184, U+5186-5189, U+518B-51EC, U+51EE-51F9, U+51FB-5205, U+5207-5214",
  "U+5215-522A, U+522C-5235, U+5237-524C, U+524E-5271, U+5273-5288, U+528A-528C, U+528E-529A, U+529C-529E, U+52A2-52A8, U+52AA-52B7, U+52B9-52D4, U+52D6-52D8, U+52DA-52E1, U+52E3, U+52E5-5304, U+5306-5315, U+5318-533F, U+5342-5349, U+534B-5351, U+5353-5356, U+5358-5359, U+535B-536F, U+5372-5376, U+5378-539E, U+53A0-53A3, U+53A5-53C1, U+53C3-53C9, U+53CB-53CC, U+53CE-53E2, U+53E6-53E9, U+53EC-53EF, U+53F1, U+53F3-53F7, U+53F9-53FF, U+5401-5403, U+5405-5407, U+5409-540B, U+540E, U+5410-5411, U+5413-541C, U+541E-5426, U+5428-543A, U+543C-5441, U+5443-5447, U+5449-544F, U+5451-5472, U+5474-5477, U+5479-547C, U+547E-548B, U+548E-54B8, U+54BA-54C0, U+54C2-54E0, U+54E2-54EC, U+54EE-54FE, U+5500-550E, U+5510-552C, U+552E, U+5530-5549, U+554B-554E, U+5550-5579",
  "U+557A-5581, U+5584-559C, U+559E-5631, U+5633-565F, U+5661-5671, U+5673-56C8, U+56CA-56DA, U+56DC-56DD, U+56DF-56F9, U+56FB-570A, U+570C-5715, U+5717-571E, U+5720-5727, U+5729-572F, U+5731-573A, U+573C-573F, U+5741-5749, U+574B-5765, U+5767-576C, U+576E-578B, U+578D-57C2, U+57C4-57CA, U+57CC-57CD, U+57CF-57DE, U+57E0-57F9, U+57FB-5801, U+5803-5805, U+5807-5830, U+5832-5833, U+5835-5849, U+584B-5857, U+5859-589D, U+589F-58BA",
  "U+58BB-58D2, U+58D4-58EA, U+58EC-5915, U+5917-5919, U+591B-5926, U+5928, U+592B-5930, U+5932-593D, U+593F-5946, U+5948-5964, U+5966-5972, U+5975-5981, U+5983-5990, U+5992-599C, U+599E-59AB, U+59AD-59B7, U+59B9-59C4, U+59C6-59C8, U+59CA-59D0, U+59D2-5A17, U+5A19-5A65, U+5A67-5A83, U+5A85-5A91, U+5A93-5ABC, U+5ABE-5AE8, U+5AEA-5B4F, U+5B51-5B53, U+5B55-5B56, U+5B58-5B5E, U+5B60-5B65, U+5B67-5B88, U+5B8A-5B99, U+5B9B-5BA1, U+5BA3-5BAD, U+5BAF-5BB5, U+5BB7-5BD3, U+5BD5-5BE5, U+5BE7-5BFD, U+5BFF-5C02",
  "U+5C03-5C06, U+5C08-5C0A, U+5C0C-5C0E, U+5C10, U+5C12-5C3B, U+5C3D-5C3F, U+5C41-5C54, U+5C56-5C6B, U+5C6D-5C70, U+5C72-5CF5, U+5CF7-5DE4, U+5DE6-5DFD, U+5DFF-5E01, U+5E04-5E1C, U+5E1E-5E2A, U+5E2C-5E37, U+5E39-5E3F, U+5E41-5E44, U+5E46-5E72, U+5E75-5E77, U+5E79-5E83, U+5E85-5E94, U+5E96, U+5E98-5E9B, U+5E9D-5EA5, U+5EA7-5EAC, U+5EAE, U+5EB0-5EC9, U+5ECB-5ED9, U+5EDB-5F0E, U+5F10-5F12, U+5F14, U+5F16-5F34, U+5F36, U+5F38-5F46",
  "U+5F47, U+5F49-5F4B, U+5F4D-5F61, U+5F63-5F70, U+5F72-5F78, U+5F7A-5F84, U+5F86-5F89, U+5F8D-5F8F, U+5F91-5FB6, U+5FB8-5FC2, U+5FC4, U+5FC6-5FD6, U+5FD8-6024, U+6026-6043, U+6045-6067, U+606B-606E, U+6070-6093, U+6095-60B1, U+60B3-60B5, U+60B7-60C4, U+60C6-60DB, U+60DD-60F2, U+60F4-610E, U+6110-611E, U+6120-6143, U+6145-61A1, U+61A3-6207, U+6209-620F, U+6211-6215, U+6217-622F, U+6231-6236, U+6238-623E, U+6240-624A, U+624C, U+624E-6251, U+6254, U+6256-6266, U+6268-6290",
  "U+6291-6294, U+6296-62D5, U+62D7-62DF, U+62E1-62F0, U+62F2-6306, U+6308-6371, U+6373-6391, U+6393-63A1, U+63A3-63A4, U+63A6-63A7, U+63A9-63CF, U+63D1-642B, U+642D-6490, U+6492-650D, U+650F-652E, U+6530-6538, U+653A-653E, U+6540-6558, U+655A-656F, U+6571-6586, U+6588-6596, U+6598, U+659A-65A3, U+65A5-65AF, U+65B1-65B8, U+65BA-65BB, U+65BD-65CA",
  "U+65CB-65D6, U+65D8-65E4, U+65E7-65EB, U+65ED-660B, U+660D, U+660F-6612, U+6614-661E, U+6620-6624, U+6626-6641, U+6643-666E, U+6670-66AA, U+66AC-66C8, U+66CA-66DF, U+66E1-66EF, U+66F1-66F7, U+66F9-66FD, U+6701-6707, U+6709-670A, U+670C-671C, U+671E, U+6720-672B, U+672D, U+672F-6730, U+6732-6739, U+673B-6742, U+6744-674D, U+6751-6760, U+6762-6770, U+6772-6796, U+6798-679B, U+679D-67E4, U+67E6-6837, U+6839-683B, U+683D-6841, U+6843-6847, U+6849-68CA, U+68CC-6911, U+6913-6914",
  "U+6915-6949, U+694B-695A, U+695C-696C, U+696E-6A01, U+6A03-6B20, U+6B22, U+6B24-6B30, U+6B32-6B39, U+6B3B-6B45, U+6B48-6B4B, U+6B4D-6B4F, U+6B51-6B61, U+6B67-6B71, U+6B73-6B76, U+6B78-6BB6, U+6BB8-6BBE, U+6BC0-6BCE, U+6BD0-6BD4, U+6BD6-6C10, U+6C12-6C22, U+6C24-6C33, U+6C35-6C41, U+6C43-6C4F",
  "U+6C50-6C79, U+6C7B-6C93, U+6C95-6C98, U+6C9A, U+6C9C-6CA0, U+6CA2-6CB2, U+6CB4-6CB8, U+6CBA, U+6CBC-6CC9, U+6CCB-6CD4, U+6CD6-6CE2, U+6CE4-6CE7, U+6CE9-6D0A, U+6D0C-6D31, U+6D33-6D4D, U+6D4F-6D69, U+6D6B-6D76, U+6D78-6DFA, U+6DFC-6E02, U+6E04, U+6E06-6E19, U+6E1B-6E55, U+6E57-6E8F, U+6E91-6EDC, U+6EDE-6F13, U+6F15-6F21, U+6F23-6F89",
  "U+6F8A-6FDE, U+6FE0-706A, U+706C-7089, U+708B-7111, U+7113-7120, U+7122-7135, U+7137-722A, U+722C, U+722E-7231, U+7233-7237, U+7239-7246, U+7249-725E, U+7260-7261, U+7263-7268, U+726A-7278, U+727A-72AB, U+72AD-72AE, U+72B0-72BB",
  "U+72BC-72BF, U+72C1-732A, U+732C-7367, U+7369-7388, U+738A, U+738C-73DF, U+73E1-73EC, U+73EE-73FD, U+73FF-7405, U+7407-74C9, U+74CB-74E5, U+74E7-74F5, U+74F7-751E, U+7520-7522, U+7524-7527, U+7529-7530, U+7532-754B, U+754D-7550, U+7552-7575, U+7577-75C4, U+75C6-75EF",
  "U+75F0-767B, U+767E-7686, U+7688-76D1, U+76D3-76D7, U+76D9-76ED, U+76EF-7700, U+7702-770A, U+770C-771B, U+771D-773D, U+773F-7813, U+7815-7880, U+7882-788D, U+788F-791C",
  "U+791D-7939, U+793B, U+793D, U+793F-7955, U+7957-795C, U+795F-798E, U+7990-79AD, U+79AF-79CA, U+79CC-79D0, U+79D2-7A0A, U+7A0C-7A75, U+7A77-7A79, U+7A7B-7A95, U+7A97-7ACA, U+7ACC-7ADF, U+7AE1-7AF5, U+7AF7-7B2B, U+7B2D-7B45, U+7B47-7B53, U+7B55-7B94, U+7B96, U+7B98-7BBF, U+7BC1-7C53",
  "U+7C54-7C79, U+7C7B-7C92, U+7C94-7CA5, U+7CA7-7CBD, U+7CBF-7CC9, U+7CCB-7CD5, U+7CD7-7CDC, U+7CDE-7CFA, U+7CFC-7CFF, U+7D01-7D04, U+7D06-7D18, U+7D1B-7D2F, U+7D31-7D41, U+7D43, U+7D45-7D4B, U+7D4D-7D4E, U+7D51-7D70, U+7D72-7D9F, U+7DA1-7E00, U+7E02-7E3C, U+7E3E-7E53, U+7E55-7E86, U+7E88-7F6D, U+7F6F-7F84, U+7F86-7F8D",
  "U+7F8F-7FA3, U+7FA5-7FA8, U+7FAA-7FC0, U+7FC2-8000, U+8002, U+8004, U+8006-8011, U+8013-8069, U+806B-806E, U+8070-8071, U+8073-80E0, U+80E2-80FC, U+80FE-81E9, U+81EB-8204, U+8206-8208, U+820A-820C, U+820E-8229, U+822B-8238, U+823A-8259, U+825B-826E, U+8270-8271, U+8273-8286, U+8288-8291, U+8293-82B0, U+82B2-82B7, U+82B9-82C7",
  "U+82C8-82E5, U+82E7-82F0, U+82F2-8335, U+8337-8338, U+833A-83EC, U+83EE, U+83F0-8424, U+8426-843A, U+843C-847A, U+847C-84ED, U+84EF-85E4, U+85E6-85F2",
  "U+85F3-862C, U+862E-884B, U+884D-885A, U+885C, U+885E-88AA, U+88AC-88FC, U+88FE-8918",
  "U+8919-8955, U+8957-897E, U+8980, U+8982-898A, U+898C-8995, U+8997-89BF, U+89C1-89E2, U+89E4-89FF, U+8A01-8A07, U+8A09-8A12, U+8A14-8A54, U+8A56-8A5D, U+8A5F-8A65, U+8A67-8A68, U+8A6A-8A8C, U+8A8E-8A9D, U+8A9F, U+8AA1-8ABE, U+8AC0-8AD5, U+8AD7-8B48, U+8B4A-8B65, U+8B67-8B6E, U+8B70-8B7F, U+8B81-8C4F",
  "U+8C50-8C6A, U+8C6C-8C9C, U+8C9E-8CA0, U+8CA3-8CA9, U+8CAB-8CD5, U+8CD7-8CE5, U+8CE7-8CF3, U+8CF5-8D89, U+8D8B-8DE1, U+8DE3-8DE9, U+8DEB-8E21, U+8E23-8E4D, U+8E4F-8EAA, U+8EAC-8EC9, U+8ECB-8ECC, U+8ECE-8F13, U+8F15-8F29, U+8F2B-8F81",
  "U+8F82-8FAF, U+8FB1-8FB8, U+8FBA-8FD0, U+8FD2-8FF6, U+8FF8-8FF9, U+8FFC-9013, U+9015-9019, U+901B-901F, U+9021-9022, U+9024-904D, U+904F-9052, U+9055-9068, U+906A-9075, U+9077-90A5, U+90A7-90E7, U+90E9-90FC, U+90FE-9108, U+910A-91CA, U+91CC, U+91CE, U+91D0, U+91D2-9250, U+9252-927F, U+9281-9284, U+9286-92BB",
  "U+92BC-9321, U+9323-9403, U+9405-9576, U+9578-9592, U+9594-95A1, U+95A3-95E0",
  "U+95E1-962D, U+962F-9631, U+9633, U+9635-963E, U+9641-9644, U+9646-964F, U+9651-9661, U+9664-9672, U+9674-9689, U+968B-96A9, U+96AB-96BA, U+96BC-96C5, U+96C7-96D5, U+96D7-96FA, U+96FC-9751, U+9753-9768, U+976A-97F2, U+97F4-97FE, U+9800-980F, U+9811-9817, U+9819-982C, U+982E-984B, U+984D-985D, U+985F-98DA, U+98DC-991A",
  "U+991B-9951, U+9953-9995, U+9997-9998, U+999A-99AB, U+99AD-9AD7, U+9AD9-9B24, U+9B26-9B59, U+9B5B-9C41",
  "U+9C42-9CE4, U+9CE6-9EBA, U+9EBC-9ED7, U+9ED9-9EDD, U+9EDF-9EEF, U+9EF1-9F66",
  "U+9F67-9F8C, U+9F8E-FA23, U+FA25-FF19, U+FF1B-16FF0, U+20001-20017, U+20028-2003F, U+20041, U+20044-20063, U+2006A-200DD, U+200E7, U+200EF-20126, U+2012F-2013B, U+2013D-20143, U+2014E-2015C, U+20024, U+200E4, U+200E5, U+20147",
  "U+2017B-201B7, U+201D5-20299, U+2029C-2029D, U+202A1-202CE, U+202E6-202F5, U+20302-204B7, U+204C1-204D4, U+204E9-20526, U+2052E-2059D, U+205A8-2089D, U+2089F-209AF, U+209B9-20AE4, U+20B09-20B1D, U+20B24-20BA8, U+20BB1-20BC5, U+20BC7-20C12, U+20C19-20C39, U+20C3B-20C49, U+20C4B-20CCF, U+20CD1, U+20CD5-20CDE, U+20CED-20DA1, U+20DA3-20E0F, U+20E13-20E16, U+20E18-20E1B, U+20E1E-20E71, U+20E73-20E7D, U+20E81-2102E, U+21030-210DA, U+202E3, U+20AF3, U+20BAC, U+20BAD, U+20CE4",
  "U+210DB-2124F, U+21256-212B1, U+212B3-2139C, U+2139E-213A4, U+213A6-213E5, U+213E7-2159E, U+215B1-215C5, U+215CA, U+215CE-215DC, U+21606-2162E, U+21641-216A1, U+216A6-216B4, U+216DC-21766, U+21796-21867, U+218BB-2194C, U+2195A-21974, U+21985-21A04, U+21A25-21A27, U+21A3A-21B87, U+21B89-21BA0, U+21BA4-21D7A, U+21D81-21F45, U+21F76-2209C, U+220B0-221A0, U+221A7-225B3, U+225BA-225F8, U+225FD-2263D, U+22647-226B7, U+226B9-2271C, U+2271E, U+22721-22758, U+2275A-22778, U+22783-22784, U+22786-227D7, U+227D9-228AF, U+228BD-22984, U+215E4, U+216B6, U+21A1A, U+21A1F, U+225B7, U+225B9",
  "U+2298F-229D0, U+229DC-22A6D, U+22A71-22A7E, U+22A89-22B22, U+22B24-22B29, U+22B2E-22B71, U+22B73-22BA9, U+22BAB-22CA6, U+22CA8-22EB9, U+22EC3-230BA, U+230E4-23175, U+23180-231D9, U+231DD, U+231DF-23215, U+23217-2321B, U+2321D-232BF, U+232C1-2337F, U+23386-23602, U+23604-236DF, U+236E1-236E3, U+236E5-23986, U+2398E-23A41, U+23A52-23A98, U+22A83, U+22B2A, U+23A4A",
  "U+23AA0-23DF4, U+23DF9-24017, U+24019-2412E, U+24130-242A0, U+242A2-2439B, U+2439E-245B8, U+245C6-245EF, U+245F9-24669, U+2466E-2479E, U+247A7-248EF, U+2493B-24BBF, U+24BCA-24BE8, U+24BED-24C48, U+24C8C-24CBC, U+24CC6, U+24CE2-24F76, U+24F94-24FED, U+24FF1-2512B, U+2512D-251BD, U+251BF-25201, U+23DF8, U+24CBF",
  "U+2521C-253CB, U+253CD-25408, U+2540B-2548E, U+254A6-25636, U+25638-25667, U+2566A-25A4D, U+25A70-25A98, U+25A9E-25E6F, U+25E75-25F61, U+25F64-25F97, U+25F9B-25FD5, U+25FE0-26286, U+2629B-264B5, U+264C7-2658B, U+265A1-26615, U+26631-26743, U+26745-267FF, U+264BB, U+2658C",
  "U+26804-268EA, U+268FB-26936, U+26943-26CBE, U+26CC3-27076, U+27078-2716D, U+2718A-2727F, U+2728A-275B0, U+275C5, U+275FC-27606, U+27614-27805, U+2785F-27D3B, U+27D48, U+27D5F-27DDD, U+27DF9-27E13, U+27E30-27E7B, U+27E7F-27F08, U+27F0C-27FBF, U+27FD0-27FD2, U+27FEB-27FFC, U+2800A-28177, U+28179-281E9, U+27281, U+2760C, U+27FDA, U+27FE7",
  "U+281EC-2825E, U+28260-28457, U+28464, U+28470-28474, U+28492-284E6, U+28509-2856B, U+28599-285A9, U+285BC-28884, U+28895-288E8, U+28920-28C6A, U+28C7E-28D10, U+28D63-28DC8, U+28DEF-290B6, U+2910E-29131, U+29133-2915C, U+2917A-29203, U+29223-29D56, U+29D5D-29FFF, U+2A005-2A3ED, U+284FD, U+290D7",
  "U+2A41D-2A771, U+2A779-2ABFE, U+2AC03-2B004, U+2B01F-2B1E6, U+2B1F3-2B451, U+2B006, U+2B00A, U+2B00D",
  "U+2B452-2B8A7, U+2B8AB-2B967, U+2B969-2BBF2, U+2BBF5-2C429",
  "U+2C438-2C65B, U+2C674-3162B",
  "U+3162F-31E9B, U+31EBA-32552",
  "U+32553-3325C",
  "U+33260-33479",
];
/* slices: end */
var QATT_RANGE = "U+F0000-F00A3";
var PA_RANGE = "U+F00B0-F00B2, U+F00D0-F010E";   // the annotation controls (over, under, end) and PA
// the Latin of a font with a big font (<big>-latin.woff2, about 21 KB: ASCII, Latin-1, Quốc Ngữ, punctuation) is a family of its own, "<family> Latin": only a page that
// names it shows Latin in that font (the text field of Qatt.org Notes: qattFieldFont); everywhere else Latin stays in the fonts after it
var qattFieldFont = family => { const f = QATT_FONTS.find(x => x.family === family); return f && f.big && f.file ? `"${family} Latin", "${family}"` : `"${family}"`; };
var QATT_SIZES = [[20, "60%"], [27, "80%"], [34, "100%", true], [41, "120%"], [51, "150%"], [68, "200%"], [102, "300%"], [136, "400%"]];

// an admin: the session of this browser has app_metadata.is_admin (as the palette button of navigation.js); nothing else counts (localStorage.qv_off only keeps a browser out of the
// visit counter). Only what is offered: the font files are public, so this is no protection of them.
var isAdmin = () => {
  try {
    const u = (JSON.parse(localStorage.getItem("sb-kfgqhhmdzboszpwsqkxt-auth-token")) || {}).user;
    return !!(u && u.app_metadata && u.app_metadata.is_admin === true);
  } catch (e) { return false; }
};

// the fonts this visitor may use (all for an admin, else those not marked admin: true); other scripts (apps/notes/) use this list instead of their own
var qattFontsShown = () => QATT_FONTS.filter(f => !f.admin || isAdmin());

// where the font files are (the Cloudflare R2 bucket qatt-fonts at cdn.qatt.org, filled by r2_publish.py of the private repository; no Git history, a changed file is overwritten);
// a list, so that another address could be put behind the first (the browser takes the next address of src when one fails). qatt.org itself serves no font file (only fonts/LICENSE.txt, whose address is in every font)
var QATT_CDN = ["https://cdn.qatt.org/fonts/"];
// versions: fonts/version.json of the bucket (written by r2_publish.py) lists the date of the last change of every font, by the name of its TTF ("migoi", "pen-letters", "haiminh"; the slices and the Latin
// of a big font belong to the big font). The browser keeps the list (localStorage.qattFontVer: { at, build, epoch, base, fonts }) and asks for it at most every 5 minutes (when a page starts and when it comes to the front),
// with the time as a cache buster. The first list seen is the base: a font with its base date keeps its plain address (no file is loaded twice for a visitor when nothing changed); when its date is later than the base,
// the date goes behind its files (?v=<date>), so a changed font has a new address and the next page load takes it (the page that is open keeps what it has).
var QATT_FONT_CHECK = 5 * 60 * 1000;
// QATT_FONT_EPOCH: raise it when every browser must load the fonts anew (an older copy sits in a cache under the plain address): a browser that has a list of an other epoch takes no base, so every font gets its date (?v=) at once
var QATT_FONT_EPOCH = 2;
var qattFontVer = (() => {
  try {
    const v = JSON.parse(localStorage.qattFontVer) || {};
    if (v.fonts && v.epoch !== QATT_FONT_EPOCH) { v.epoch = QATT_FONT_EPOCH; v.base = {}; localStorage.qattFontVer = JSON.stringify(v); }
    return v;
  } catch (e) { return {}; }
})();
var qattFontKey = path => path.replace(/\.woff2$/, "").replace(/^web\/(.*?)(-\d\d|-latin|-pa)$/, "$1");
var qattFontSrc = path => {   // path: "haiminh-letters.woff2", "web/pen-00.woff2"
  const k = qattFontKey(path), v = (qattFontVer.fonts || {})[k], q = v && v !== (qattFontVer.base || {})[k] ? "?v=" + encodeURIComponent(v) : "";
  return QATT_CDN.map(base => `url(${base}${path}${q}) format("woff2")`).join(", ");
};
// qattFontCheck(force): true = a list of a new build was stored (its dates apply from the next page load), false = the same build, null = the list could not be read; force skips the 5 minutes
var qattFontCheck = async (force) => {
  try {
    const stored = (() => { try { return JSON.parse(localStorage.qattFontVer) || {}; } catch (e) { return {}; } })();   // read again: another tab may have asked a moment ago
    if (!force && Date.now() - (stored.at || 0) < QATT_FONT_CHECK) return false;
    const keep = Object.assign({}, stored, { at: Date.now() });   // the time is kept also when the request fails: not again within 5 minutes
    try { localStorage.qattFontVer = JSON.stringify(keep); } catch (e) { /* no storage: no versions */ }
    for (const base of QATT_CDN.slice(0, 1)) {   // the first address only: a list at another address could be an older build
      try {
        const res = await fetch(`${base}version.json?t=${Date.now()}`);
        const list = res.ok && await res.json();
        if (list && list.fonts) {
          const fresh = list.build !== stored.build;   // the same build: nothing changed, the list is not written again
          if (fresh || !stored.base) localStorage.qattFontVer = JSON.stringify({ at: keep.at, build: list.build, epoch: QATT_FONT_EPOCH, base: stored.base || (stored.fonts ? {} : list.fonts), fonts: list.fonts });
          return fresh && !!stored.build;   // the first list of a browser is no news
        }
      } catch (e) { /* the next address */ }
    }
    return null;
  } catch (e) { return null; }
};
qattFontCheck();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") qattFontCheck(); });

(() => {
  const FONTS = qattFontsShown();
  const style = document.createElement("style");
  const face = (family, file, range = "") => `@font-face { font-family: "${family}"; src: ${qattFontSrc(file + ".woff2")};${range ? ` unicode-range: ${range};` : ""} }`;
  style.textContent = FONTS.map(f => f.cjk
    ? (f.file ? face(f.family, f.file, QATT_RANGE) : "") + QATT_CJK_SLICES.map((range, i) => `\n@font-face { font-family: "${f.family}"; src: ${qattFontSrc(`web/${f.big}-${String(i).padStart(2, "0")}.woff2`)}; font-display: swap; unicode-range: ${range}; }`).join("")
      // PA and the annotation controls (ruby: CJK + U+F00B0 over / U+F00B1 under + a PA syllable) are part of the big font; its PA part is a slice of its own
      // (a font without file has its CJK slices only: no QATT letters, no PA, no Latin)
      + (f.file ? `\n@font-face { font-family: "${f.family}"; src: ${qattFontSrc(`web/${f.big}-pa.woff2`)}; font-display: swap; unicode-range: ${PA_RANGE}; }` : "")
    : face(f.family, f.file)).concat(FONTS.filter(f => f.big && f.file).map(f => `@font-face { font-family: "${f.family} Latin"; src: ${qattFontSrc(`web/${f.big}-latin.woff2`)}; }`))
    // PA (pa/index.html): its own font files, not in the lists of the QATT fonts; U+F00D0..U+F010E and the annotation controls U+F00B0..F00B2 next to the QATT block; the style of the QATT font chosen in the writer picks the one
    .concat(PA_FONTS.map(f => `@font-face { font-family: "${f.family}"; src: ${qattFontSrc(f.file + ".woff2")}; unicode-range: ${PA_RANGE}; font-display: swap; }`))
    // "pa": the characters of the Chunom site in the private use area (U+E000.., not in Unicode yet; the decks, the practice: var(--font-cjk), 'pa')
    .concat(`@font-face { font-family: "pa"; src: local("HanaMinA"), url(https://chunom.org/chunom-assets/fonts/pa-Regular.woff2) format("woff2"); }`)
    .join("\n");
  document.head.append(style);

  // the lists: a select with data-qatt-fonts gets the fonts (its choice sets --qfont on <html>), one with data-qatt-sizes the sizes. The file runs in the <head>
  // (navigation.js writes it there), before the selects exist: a MutationObserver fills each select as soon as the parser has added it, before the next script runs
  const fill = (select, items) => {
    for (const [value, label, selected] of items) select.append(new Option(label, value, selected, selected));
  };
  const setup = select => {
    if (select.qattFilled) return;
    select.qattFilled = true;
    if (select.matches("[data-qatt-fonts]")) {
      fill(select, FONTS.map(f => [f.family, f.label, f.default]));
      const group = document.createElement("optgroup");   // a heading inside the dropdown
      group.label = "Choose font";
      group.setAttribute("data-vi-label", "Lựa chọn phông chữ");   // see Lang in navigation.js
      group.append(...select.options);
      select.append(group);
      select.value = select.dataset.qattDefault || QATT_FONTS.find(f => f.default).family;   // moving the options has lost the selection
      const apply = () => document.documentElement.style.setProperty("--qfont", `"${select.value}"`);
      apply();
      select.addEventListener("change", apply);
    } else {
      fill(select, QATT_SIZES);
      const group = document.createElement("optgroup");
      group.label = "Choose size";
      group.setAttribute("data-vi-label", "Lựa chọn cỡ chữ");
      group.append(...select.options);
      select.append(group);
      select.value = QATT_SIZES.find(z => z[2])[0];   // moving the options has lost the selection
    }
  };
  const SELECTS = "select[data-qatt-fonts], select[data-qatt-sizes]";
  const scan = root => { if (root.matches && root.matches(SELECTS)) setup(root); if (root.querySelectorAll) root.querySelectorAll(SELECTS).forEach(setup); };
  scan(document);
  if (document.readyState === "loading") {
    const watch = new MutationObserver(records => { for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) scan(n); });
    watch.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", () => { watch.disconnect(); scan(document); });
  }
})();
