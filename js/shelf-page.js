/*
The Bookshelf (shelf/index.html), rendered in the browser from the database (no build since 2026-12-06): the functions shelf_list, shelf_work and shelf_ids of
Supabase (private repository qtng/chunom-private, tools/db/texts.sql) give the works whose Nôm text is public.

  /chunom/shelf/            the table of contents (the works of the Bookshelf, and the transcriptions of the reader: js/shelf.js)
  /chunom/shelf/?w=41       a work: all its pages and lines on one page (a page is #p3, a line #l3-12)
  /chunom/shelf/?ids        the IDS sequences of the texts, with the characters Unicode has for them by now

After the page is written, js/shelf.js does the rest (the readings, the switches, the drawing of the IDS sequences, the popup of the characters).
ShelfPage.featured() gives the cards of the featured works as HTML (the start page shows 4 of them).

Markup of a line: a pair is <ruby>節<rt>tiết</rt></ruby>, a punctuation mark <span class="p">, an IDS sequence <span class="ids open" data-ids="⿰粦武"> (not in
Unicode), <span class="ids enc" data-ids="⿱罒𪜀">𱺵</span> (a character of Unicode by now: the database knows it, enc), 〓 is <span class="unk">.
*/
(function () {
  'use strict';
  var SB = 'https://kfgqhhmdzboszpwsqkxt.supabase.co/rest/v1/rpc/', KEY = 'sb_publishable_99iUsu3_BQ6mp1TbZUEWlw_iVhDJhPi';
  var BASE = '/chunom/shelf/';
  var OPS = '⿰⿱⿴⿵⿶⿷⿸⿹⿺⿻⿼⿽⿾⿿㇯⿲⿳';
  var BLOCKS = [[0x3400, 0x4DBF, 'Extension A', '3.0'], [0x4E00, 0x9FFF, 'Basic', '1.1'], [0xF900, 0xFAFF, 'Compatibility', '1.1'], [0x20000, 0x2A6DF, 'Extension B', '3.1'],
    [0x2A700, 0x2B73F, 'Extension C', '5.2'], [0x2B740, 0x2B81F, 'Extension D', '6.0'], [0x2B820, 0x2CEAF, 'Extension E', '8.0'], [0x2CEB0, 0x2EBEF, 'Extension F', '10.0'],
    [0x2EBF0, 0x2EE5F, 'Extension I', '15.1'], [0x2F800, 0x2FA1F, 'Compatibility Supplement', '3.1'], [0x30000, 0x3134F, 'Extension G', '13.0'],
    [0x31350, 0x323AF, 'Extension H', '15.0'], [0x323B0, 0x3347F, 'Extension J', '17.0']];

  function rpc(name, args) {
    return fetch(SB + name, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) })
      .then(function (r) { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); });
  }
  var e = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;'); };
  var TR = {}, ENC = {};   // the Vietnamese of notes and subtitles (drafts, by the English text); the sequences that are a character of Unicode by now
  var dv = function (text) { return TR[text] ? ' data-vi="' + e(TR[text]) + '"' : ''; };
  var cp = function (ch) { var h = ch.codePointAt(0).toString(16).toUpperCase(); return 'U+' + (h.length < 4 ? ('000' + h).slice(-4) : h); };
  var block = function (ch) { var c = ch.codePointAt(0); for (var i = 0; i < BLOCKS.length; i++) if (c >= BLOCKS[i][0] && c <= BLOCKS[i][1]) return BLOCKS[i]; return [0, 0, 'other', '']; };

  function isPunct(s) { return !!s && /^[\p{P}\p{S}]+$/u.test(s) && !Array.from(s).some(function (c) { return OPS.indexOf(c) >= 0 || c === '〓'; }); }
  function unitHtml(unit) {   // the character part of a pair
    var cs = Array.from(unit), i = cs.findIndex(function (c) { return OPS.indexOf(c) >= 0; });
    if (i === 0) {
      var ch = ENC[unit];
      if (ch) { var b = block(ch); return '<span class="ids enc" data-ids="' + e(unit) + '" title="' + cp(ch) + ' · ' + e(b[2]) + ' · Unicode ' + b[3] + '">' + e(ch) + '</span>'; }
      return '<span class="ids open" data-ids="' + e(unit) + '" title="IDS">' + e(unit) + '</span>';
    }
    if (i > 0) return '<span class="ids open sub" data-head="' + e(cs.slice(0, i).join('')) + '" data-ids="' + e(cs.slice(i).join('')) + '" title="IDS">' + e(unit) + '</span>';
    if (unit.indexOf('〓') >= 0) return '<span class="unk" title="a character that is not in Unicode">' + e(unit) + '</span>';
    return e(unit);
  }
  function pairsHtml(w) {
    return (w || []).map(function (p) {
      if (isPunct(p[0]) && (isPunct(p[1]) || p[1] === '' || p[1] === p[0])) return '<span class="p">' + e(p[0]) + '</span>';
      return '<ruby>' + unitHtml(p[0]) + '<rt>' + e(p[1]) + '</rt></ruby>';
    }).join('');
  }
  var plain = function (w, which) { return which === 0 ? (w || []).map(function (p) { return p[0]; }).join('') : (w || []).map(function (p) { return p[1]; }).filter(function (r) { return !isPunct(r); }).join(' '); };
  function linkify(text) { return e(text).replace(/(https?:\/\/[^\s<]+?)(?=[.,;:!?)\]]*(?:\s|$))/g, '<a href="$1" rel="noopener">$1</a>'); }
  var titleCase = function (t) { return (t || '').replace(/(?<![\p{L}\p{N}_])([\p{L}\p{N}_])/gu, function (m) { return m.toUpperCase(); }); };
  var titleText = function (title) { return titleCase(plain(title, 1)) || 'Untitled'; };
  var titled = function (w) { return (w || []).map(function (p) { return [p[0], titleCase(p[1])]; }); };
  var sortKey = function (t) { return (t || '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, ''); };
  var knownAuthor = function (a) { return !a || a === 'unknown' || a === 'unknown author' ? null : a; };

  // a work of shelf_list / shelf_work as the entry of the table of contents (its counts; meta.index overrides: featured, cover, audio, and active / complete set by hand)
  function entry(id, meta, lines, perPage) {
    var w = meta.work, pages = w.pages || [];
    var est = pages.map(function (pg) { return pg.estimatedLines != null ? pg.estimatedLines : (pg.complete ? (perPage[pg.n] || 0) : null); });
    var total = est.every(function (v) { return v != null; }) ? est.reduce(function (a, b) { return a + b; }, 0) : null;
    var x = { id: id, active: w.active, title: w.title, subtitle: w.subtitle, author: w.author, period: w.period, by: w.by, modified: w.modified, pages: pages.length, lines: lines,
      estimatedLines: total, progress: total ? Math.round(Math.min(1, lines / total) * 1000) / 1000 : null, complete: pages.every(function (pg) { return pg.complete; }), cover: null, summary: meta.summary };
    var idx = meta.index || {};
    Object.keys(idx).forEach(function (k) { x[k] = idx[k]; });
    return x;
  }
  function footnote(x) {   // lines and transcriber, then author and date, each on its own line
    var left = '<span data-vi="' + x.lines + ' dòng,">' + x.lines + ' lines</span>' + (x.by ? ' <span data-vi="phiên âm bởi ' + e(x.by) + '">transcribed by ' + e(x.by) + '</span>' : '');
    var rows = ['<span class="cd">' + left + '</span>'], au = knownAuthor(x.author);
    if (au) rows.push('<span class="cd"><b data-vi="Tác giả:">Author:</b> ' + e(au) + '</span>');
    if (x.period) rows.push('<span class="cd"><b data-vi="Thời gian:">Date:</b> ' + e(x.period) + '</span>');
    return rows.join('');
  }
  var FOOT = '<footer class="container py-4 small text-body-secondary"><span data-vi="Các văn bản do cộng đồng chép lại và phiên âm.">Texts transcribed and read by the community of Chunom.org.</span></footer>';
  var COMMUNITY = '<span data-vi="Do cộng đồng Chunom.org chép lại và phiên âm.">Transcribed by the community of Chunom.org.</span>';

  function card(x, base, cover) {   // a card of the table of contents (base: the address of the Bookshelf for cards on other pages; cover = false: without its picture)
    var meta = footnote(x), sm = x.summary;
    var sub = sm ? '  <span class="card-sum text-secondary"><span data-vi="' + e(sm.vi) + '">' + e(sm.en) + '</span></span>\n' : '';
    var ten = x.subtitle ? '  <span class="card-title-en title-en">' + e(x.subtitle) + '</span>\n' : '';
    var head = '<span class="nom" lang="vi-Hani">' + pairsHtml(x.title) + '</span>\n  <span class="qn">' + e(titleText(x.title)) + '</span>';
    var href = base + '?w=' + x.id;
    if (x.cover && cover) {
      head += '\n' + ten.replace(/\n$/, '');
      return '<a class="card-box work d-block text-decoration-none card-cover" href="' + href + '">\n  <img class="bg" src="/chunom-assets/shelf/' + x.id + '.webp" alt="" loading="lazy">\n  <div class="head">' + head + '</div>\n  <div class="body">\n' + sub + '  <small class="d-block">' + meta + '</small>\n  </div>\n</a>\n';
    }
    return '<a class="card-box work d-block text-decoration-none" href="' + href + '">\n  ' + head + '\n' + ten + sub + '  <small class="d-block text-secondary">' + meta + '</small>\n</a>\n';
  }
  function entries(list) { ENC = list.enc || {}; return list.works.map(function (w) { return entry(w.id, w.meta, w.lines, w.per_page || {}); }); }

  // ---------- the table of contents ----------
  function contents(list) {
    var xs = entries(list), key = function (x) { return sortKey(plain(x.title, 1)); };
    var by = function (a, b) { return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0; };
    var featured = xs.filter(function (x) { return x.featured; }).sort(by), more = xs.filter(function (x) { return !x.featured; }).sort(by);
    var cards = function (ys) { return ys.map(function (x, n) { return card(x, '', n >= 2 && n % 2 === 0); }).join(''); };   // a picture on every second card, from the third
    return '<header class="hero py-4"><div class="container text-center">\n  <p class="han mb-1" lang="vi-Hani">文本𡨸喃</p>\n  <h1 class="mb-2" data-vi="Văn bản chữ Nôm">Texts in Chữ Nôm</h1>\n' +
      '  <p class="lead mx-auto mb-0" data-vi="Truyện, thơ và kinh cổ bằng chữ Nôm, kèm phiên âm quốc ngữ từng dòng.">Old stories, poems and prayers in Chữ Nôm, with the reading in Quốc Ngữ, line by line.</p>\n</div></header>\n<main class="container py-4">\n' +
      '<p class="text-center text-secondary small mb-2">' + COMMUNITY + '</p>\n' +
      '<p class="text-center mb-4"><a href="?ids" data-vi="Các chuỗi IDS trong văn bản và chữ Unicode tương ứng">IDS sequences in the texts and their Unicode characters</a></p>\n' +
      '<div class="works">\n' + cards(featured) + '</div>\n' +
      (more.length ? '<h2 class="h5 mt-5 mb-3" data-vi="Các tác phẩm khác">More works</h2>\n<div class="works">\n' + cards(more) + '</div>\n' : '') + '</main>\n' + FOOT;
  }

  // ---------- a work ----------
  function passageHtml(p) {   // a translated passage under its last line: both languages, the CSS of site.css (data-only) shows the language of the page
    var ok = p.checked ? ' <span class="tr-ok" title="Checked by a person" data-vi-title="Đã được người kiểm tra">✓</span>' : '';
    var ai = ' <small class="text-muted" title="AI-generated translation" data-vi-title="Bản dịch do AI tạo">[AI]</small>';
    return '  <div class="tr"><p lang="en" data-only="en">' + e(p.en) + ok + ai + '</p><p lang="vi" data-only="vi">' + e(p.vi) + ok + ai + '</p></div>\n';
  }
  function work(data) {
    ENC = data.enc || {}; TR = data.meta.tr || {};
    var w = data.meta.work, pages = w.pages || [], perPage = {}, byPage = {};
    data.lines.forEach(function (l) { (byPage[l.page] = byPage[l.page] || []).push(l); perPage[l.page] = (perPage[l.page] || 0) + 1; });
    var x = entry(data.id, data.meta, data.lines.length, perPage), multi = pages.length > 1, summary = data.meta.summary;
    var nom = plain(w.title, 0), qn = titleText(w.title), cover = x.cover, out = [];
    document.title = qn;
    var first = data.lines.slice(0, 3).map(function (l) { return plain(l.w, 1); }).join(' ');
    setMeta(summary ? summary.en : qn + (nom ? ' (' + nom + ')' : '') + '. ' + first);
    out.push('<header class="hero py-4"><div class="container text-center' + (cover ? ' has-cover' : '') + '">\n' + (cover ? '<div class="hero-text">\n' : ''));
    out.push('  <nav class="crumbs mb-2" aria-label="Breadcrumb"><a class="back" href="./" title="Back to the overview" data-vi-title="Về trang tổng quan"><i class="bi bi-arrow-left" aria-hidden="true"></i></a> <a href="./" data-vi="Văn bản chữ Nôm">Texts in Chữ Nôm</a> <span aria-hidden="true">›</span> <span>' + e(qn) + '</span></nav>\n');
    out.push(nom ? '  <p class="qn mb-1">' + e(qn) + '</p>\n  <h1 class="mb-2" lang="vi-Hani">' + pairsHtml(w.title) + '</h1>\n' : '  <h1 class="mb-2">' + e(qn) + '</h1>\n');
    if (w.subtitle) out.push('  <p class="lead mx-auto mb-2 title-en">' + e(w.subtitle) + '</p>\n');
    out.push('  <small class="d-block text-secondary">' + footnote(x) + '</small>\n');
    var coverHtml = function (kind, size, lazy) { return '<div class="cover ' + kind + '"><img src="/chunom-assets/' + e(cover) + '" alt="" width="' + size + '" height="' + size + '"' + (lazy ? ' loading="lazy"' : '') + '></div>\n'; };
    if (cover) out.push('</div>\n' + coverHtml('cover-side', 256, false));
    out.push('</div></header>\n<main class="container py-4">\n');
    if (cover) out.push(coverHtml('cover-top', 320, true));
    if (summary) {
      out.push('<section class="card-box summary"><h2 class="h6 mb-2 d-flex justify-content-between align-items-baseline"><span data-vi="Tóm tắt">Summary</span></h2>\n<p class="mb-0"><span lang="en" data-vi="' + e(summary.vi) + '">' + e(summary.en) + '</span> <small class="text-muted" title="AI-generated summary" data-vi-title="Bản tóm tắt do AI tạo">[AI]</small></p>\n');
      if (summary.en_more) out.push('<p class="summary-more mt-2 mb-0" id="summary-more" lang="en" data-vi="' + e(summary.vi_more) + '" hidden>' + e(summary.en_more) + '</p>\n<button type="button" class="summary-toggle" aria-expanded="false" aria-controls="summary-more" aria-label="Show more"><i class="bi bi-caret-down-fill" aria-hidden="true"></i></button>\n');
      out.push('</section>\n');
    }
    var rows = [];
    if (w.source) rows.push(['Source', 'Nguồn', linkify(w.source)]);
    if (w.contributors && w.contributors.length) rows.push(['Contributors', 'Người đóng góp', e(w.contributors.join(', '))]);
    var done = x.progress == null ? x.lines + ' lines' : x.progress >= 1 ? x.lines + ' lines, complete' : x.lines + ' lines of about ' + x.estimatedLines + ' (' + Math.round(x.progress * 100) + '%)';
    rows.push(['Transcribed', 'Đã chép', done]);
    if (w.modified) rows.push(['Last change', 'Thay đổi lần cuối', e(String(w.modified).slice(0, 10))]);
    out.push('<details class="card-box meta"><summary class="h6 mb-0" data-vi="Thông tin">Information</summary>\n<dl class="row mt-2 mb-0">\n' +
      rows.map(function (r) { return '  <dt class="col-sm-3" data-vi="' + e(r[1]) + '">' + r[0] + '</dt><dd class="col-sm-9">' + r[2] + '</dd>\n'; }).join('') + '</dl>' +
      (w.notes ? '<p class="notes mb-0 mt-2">' + linkify(w.notes) + '</p>' : '') +
      (summary ? '<div class="summary-vi mt-3"><h3 class="h6 mb-1" data-vi="Tóm tắt tiếng Việt">Summary in Vietnamese</h3>\n<p class="mb-0" lang="vi">' + e(summary.vi + (summary.vi_more ? ' ' + summary.vi_more : '')) + ' <small class="text-muted" title="Bản tóm tắt do AI tạo">[AI]</small></p></div>\n' : '') + '</details>\n');
    if (multi) out.push('<nav class="jump card-box" aria-label="Pages"><ol class="mb-0">\n' + pages.map(function (pg) { return '  <li><a href="#p' + pg.n + '">' + e(titleCase(plain(pg.title || [], 1)) || String(pg.n)) + '</a></li>\n'; }).join('') + '</ol></nav>\n');
    out.push('<p class="text-end text-secondary small mb-2">' + COMMUNITY + '</p>\n');
    var trans = {};
    data.passages.forEach(function (p) { trans[p.page + '-' + p.to] = p; });
    out.push('<article class="read" data-ruby="on">\n');
    pages.forEach(function (pg) {
      var n = pg.n, lines = byPage[n] || [];
      if (multi) {
        out.push('<section class="shelf-page" id="p' + n + '">\n  <h2><span class="no">' + n + '</span> <span lang="vi-Hani">' + pairsHtml(titled(pg.title || [])) + '</span></h2>\n');
        if (pg.subtitle) out.push('  <p class="en"' + dv(pg.subtitle) + '>' + e(pg.subtitle) + '</p>\n');
        if (pg.notes) out.push('  <p class="notes">' + linkify(pg.notes) + '</p>\n');
        if (!lines.length) out.push('  <p class="empty text-body-secondary" data-vi="Chưa có dòng nào được chép.">Not transcribed yet.</p>\n');
      }
      lines.forEach(function (l, i) {
        var k = i + 1, note = l.note && l.note.trim() !== '*' ? '<span class="note">ⓘ <span' + dv(l.note) + '>' + e(l.note) + '</span></span>' : '';   // a lone * is only a mark of the old site
        out.push('  <p class="line" id="l' + n + '-' + k + '"><a class="no" href="#l' + n + '-' + k + '">' + k + '</a><span class="t" lang="vi-Hani">' + pairsHtml(l.w) + '</span>' + note + '</p>\n');
        if (trans[n + '-' + k]) out.push(passageHtml(trans[n + '-' + k]));
      });
      if (multi) out.push('</section>\n');
    });
    out.push('</article>\n');
    var ai = [['the summary', 'phần tóm tắt', !!summary], ['the translations', 'các bản dịch', data.passages.length > 0]].filter(function (a) { return a[2]; });
    if (ai.length) {
      var join = function (l, and) { return l.length > 1 ? l.slice(0, -1).join(', ') + and + l[l.length - 1] : l[0]; };
      var en = join(ai.map(function (a) { return a[0]; }), ' and '), vi = join(ai.map(function (a) { return a[1]; }), ' và ');
      out.push('<p class="ai-note small text-body-secondary mt-3" data-vi="' + e(vi[0].toUpperCase() + vi.slice(1) + ' trên trang này do AI tạo và chưa được người kiểm tra.') + '">' +
        e(en[0].toUpperCase() + en.slice(1)) + ' on this page ' + (ai.length > 1 ? 'were' : 'was') + ' made by an AI and ' + (ai.length > 1 ? 'have' : 'has') + ' not been checked by a person yet.</p>\n');
    }
    out.push('<p class="legend small text-body-secondary mt-4" hidden></p>\n</main>\n' + FOOT);
    return out.join('');
  }

  // ---------- the IDS sequences of the texts ----------
  function idsPage(rows, list) {
    var titles = {};
    entries(list).forEach(function (x) { titles[x.id] = titleText(x.title); });
    document.title = 'Chuỗi IDS trong các văn bản';
    setMeta('The IDS sequences of the texts in Chữ Nôm of the Bookshelf, with the works that use them and the characters Unicode has for them by now.');
    var worksHtml = function (ws) {
      var lis = ws.filter(function (x) { return titles[x[0]]; }).map(function (x) { return '<li><a href="?w=' + x[0] + '">' + e(titles[x[0]]) + '</a> <small class="text-secondary">×' + x[1] + '</small></li>'; });
      return '<details><summary><span data-vi="' + lis.length + ' văn bản">' + lis.length + ' ' + (lis.length !== 1 ? 'works' : 'work') + '</span></summary><ul class="list-unstyled mb-0 mt-1">' + lis.join('') + '</ul></details>';
    };
    var readingHtml = function (rs) { return '<br><small>' + (rs.map(function (r) { return e(r[0]) + (rs.length > 1 || r[1] > 1 ? ' <span class="text-secondary">×' + r[1] + '</span>' : ''); }).join(' · ') || '⋯') + '</small>'; };
    var BY_PARTS = ' · <small class="text-secondary" title="The parts are the same as in the IDS of the character; the glyph was not compared" data-vi="theo bộ phận" data-vi-title="Các bộ phận giống như trong IDS của chữ; tự hình chưa được so sánh">by its parts</small>';
    var nworks = function (r) { return (r[4] || []).filter(function (x) { return titles[x[0]]; }).length; };
    var sorted = rows.slice().sort(function (a, b) { return nworks(b) - nworks(a) || b[2] - a[2] || (a[0] < b[0] ? -1 : 1); });   // most works first, then most uses
    var open = sorted.filter(function (r) { return !r[1]; }), enc = sorted.filter(function (r) { return r[1]; });
    var rowOpen = function (r) { return '<tr><td class="text-center">' + r[2] + '</td><td><span class="nom" lang="vi-Hani">' + e(r[0]) + '</span>' + readingHtml(r[3]) + '</td><td class="nom" lang="vi-Hani"><span class="kage big" data-ids="' + e(r[0]) + '"></span></td><td>' + worksHtml(r[4] || []) + '</td></tr>'; };
    var rowEnc = function (r) {
      var ch = r[1], b = block(ch);
      return '<tr><td class="text-center">' + r[2] + '</td><td><span class="nom" lang="vi-Hani">' + e(r[0]) + '</span>' + readingHtml(r[3]) + '</td><td class="nom" lang="vi-Hani"><span class="cjk big" data-char="' + e(ch) + '" role="button" tabindex="0">' + e(ch) + '</span> <span class="kage big" data-char="' + e(ch) + '"></span></td>' +
        '<td><span class="cjk cp" data-char="' + e(ch) + '" role="button" tabindex="0" title="Open the details">' + cp(ch) + '</span><br><small>' + e(b[2]) + '</small>' + (r[5] ? BY_PARTS : '') + worksHtml(r[4] || []) + '</td></tr>';
    };
    var table = function (head, body) { return '<div class="table-responsive"><table class="table table-sm align-middle ids-table">\n<thead><tr><th class="text-center" data-vi="Số lần">Uses</th><th data-vi="Chuỗi IDS">IDS</th><th data-vi="Chữ">Character</th>' + head + '</tr></thead>\n<tbody>\n' + body.join('\n') + '\n</tbody></table></div>\n'; };
    return '<header class="hero py-4"><div class="container text-center">\n  <h1 class="mb-2" data-vi="Chuỗi IDS trong các văn bản">IDS sequences in the texts</h1>\n  <p class="lead mx-auto mb-0" data-vi="Các chữ chưa có trong Unicode được ghi bằng chuỗi IDS; nhiều chữ nay đã có mã Unicode.">Characters that were not in Unicode are written in the texts as IDS sequences. Many of them have a code point by now.</p>\n</div></header>\n<main class="container py-4">\n' +
      '<p><a href="./" data-vi="← Các văn bản">← Texts</a></p>\n<p class="mb-0"><a href="#not-in-unicode" data-vi="Chưa có trong Unicode">Not in Unicode</a> · <a href="#in-unicode" data-vi="Nay đã có trong Unicode">In Unicode by now</a></p>\n' +
      '<h2 class="h5 mt-4 mb-2" id="not-in-unicode"><span data-vi="Chưa có trong Unicode">Not in Unicode</span> <small class="text-secondary">(' + open.length + ')</small></h2>\n' + table('<th data-vi="Văn bản">Works</th>', open.map(rowOpen)) +
      '<h2 class="h5 mt-5 mb-2" id="in-unicode"><span data-vi="Nay đã có trong Unicode">In Unicode by now</span> <small class="text-secondary">(' + enc.length + ')</small></h2>\n' +
      '<p class="small text-secondary" data-vi="Bấm vào chữ hoặc mã để mở chi tiết trong từ điển (nếu từ điển có chữ đó). Số sau tên văn bản là số lần xuất hiện.">A click on the character or the code point opens its details in the dictionary (where the dictionary has the character). The number after a work is how often the sequence occurs in it.</p>\n' +
      table('<th data-vi="Unicode / Văn bản">Unicode / Works</th>', enc.map(rowEnc)) + '</main>\n' + FOOT;
  }

  function setMeta(text) {
    var m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute('content', text.length > 300 ? text.slice(0, text.lastIndexOf(' ', 299)) + '…' : text);
  }
  function show(html) {
    var box = document.getElementById('shelf');
    box.outerHTML = html;
    var s = document.createElement('script'); s.src = '/chunom/js/shelf.js'; document.body.appendChild(s);   // the readings, the switches, the drawings
    if (location.hash) { var t = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (t) t.scrollIntoView(); }
  }
  function failed() {
    show('<main class="container py-5 text-center"><p data-vi="Không tải được văn bản.">The text could not be loaded.</p><p><a href="./" data-vi="← Các văn bản">← Texts</a></p></main>');
  }

  window.ShelfPage = {
    // the cards of the featured works for the start page: all of them; it shows 4
    featured: function () { return rpc('shelf_list').then(function (list) { return entries(list).filter(function (x) { return x.featured; }).sort(function (a, b) { return sortKey(plain(a.title, 1)) < sortKey(plain(b.title, 1)) ? -1 : 1; }).map(function (x) { return card(x, BASE, true); }); }); }
  };

  if (!document.getElementById('shelf')) return;
  var q = new URLSearchParams(location.search), id = parseInt(q.get('w'), 10);
  if (id) rpc('shelf_work', { p_id: id }).then(function (d) { if (!d) throw 0; show(work(d)); }).catch(failed);
  else if (q.has('ids')) Promise.all([rpc('shelf_ids'), rpc('shelf_list')]).then(function (r) { show(idsPage(r[0], r[1])); }).catch(failed);
  else rpc('shelf_list').then(function (list) { show(contents(list)); }).catch(failed);
})();
