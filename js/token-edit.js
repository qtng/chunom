/* The edit mask of one token of a transcription (owner only; the database checks it): character, usual form, reading, modern spelling, punctuation, note,
   and whether the reading and the character count as confirmed (two checkboxes: a save confirms nothing by itself).
   TokenEdit.open(id, { rpc, prefill, alts, cands, forms, draw, onSaved }): rpc(name, args) → Promise of the data (text_token_get, text_token_update); prefill: { qn, qn_modern, note, glyph, glyph_modern }
   puts text into fields (marked, nothing is saved before "Save"); alts: more texts per field { qn, qn_modern, note }; cands: [[glyph, ids, source], …] the suggestions
   for the character (a button each); forms: async qn → [{ glyph, n }] the forms this reading has elsewhere; draw(element, text): draws an IDS (else plain text); onSaved(result of text_token_update) after a save. Returns a Promise of true (saved) or false (closed).
   "Do not use" (text_token_mark): the place stays on the pages but is left out of trainings and counts; the reason presets what is left out. */
const TokenEdit = (() => {
  const t = (en, vi) => (window.Lang ? Lang.t(en, vi) : en);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
  const PB = ['', '“', '(', '‘', '[', '«'], PA = ['', ',', '.', '?', '!', ':', ';', '…', '”', ')', '’', ']', '»', ',”', '.”', '?”', '!”', '.)', ',)'];
  // the reasons of "Do not use" and what each leaves out at first: picture, character, reading
  const WHY = [['misprint', 'Misprint', 'In sai', 1, 1, 0], ['damaged', 'Damaged or covered', 'Hư hỏng hoặc bị che', 1, 0, 0], ['handwritten', 'Written by hand', 'Viết tay', 1, 0, 0],
    ['glyph_unsure', 'Character unsure', 'Chữ chưa chắc', 1, 1, 0], ['qn_unsure', 'Reading unsure', 'Âm đọc chưa chắc', 0, 0, 1]];
  let styled = false;
  function style() {
    if (styled) return; styled = true;
    document.head.append(el('style', { textContent: `
      dialog.te { border: 1px solid #d9cdb2; border-radius: .7rem; padding: 1rem 1.1rem; max-width: min(30rem, 94vw); width: 100%; background: #fffdf8; color: #2b2118; }
      dialog.te::backdrop { background: rgba(40, 28, 18, .35); }
      dialog.te h2 { font-size: 1.05rem; margin: 0 0 .6rem; }
      dialog.te label.te-l { display: block; font-size: .8rem; color: #7b6c58; margin: .55rem 0 .15rem; }
      dialog.te .te-row { display: flex; gap: .5rem; align-items: center; }
      dialog.te input.te-han { font-family: var(--font-cjk, "Pen"), serif; font-size: 1.15rem; }
      dialog.te .te-pre { background: #fff3cd; }
      dialog.te .te-checks { display: flex; flex-wrap: wrap; gap: .3rem 1.1rem; margin-top: .7rem; }
      dialog.te [hidden] { display: none !important; }
      dialog.te .te-err { color: #b02a37; font-size: .85rem; margin-top: .4rem; }
      dialog.te .te-alts { display: flex; flex-wrap: wrap; gap: .3rem; align-items: center; margin-top: .25rem; }
      dialog.te .te-alts .btn { --bs-btn-padding-y: 0; border: 1px solid #d9cdb2; }
      dialog.te .te-cands { display: flex; flex-wrap: wrap; gap: .25rem; margin: .25rem 0; }
      dialog.te .te-cands:empty { margin: 0; }
      dialog.te .te-cands .btn { --bs-btn-padding-y: 0; border: 1px solid #d9cdb2; font-family: var(--font-cjk, "Pen"), serif !important; font-style: normal !important; font-weight: 400 !important; font-size: 1.3rem !important; }   /* the theme gives every button its own italic font */
      dialog.te .te-cands svg { width: 1em; height: 1em; vertical-align: -.12em; }
      dialog.te .te-acts { display: flex; gap: .5rem; margin-top: .8rem; }` }));
  }
  function open(id, { rpc, prefill = {}, alts = {}, cands = [], forms, draw, onSaved } = {}) {
    style();
    return new Promise(done => {
      const dlg = el('dialog', { className: 'te' });
      let saved = false;
      dlg.addEventListener('close', () => { dlg.remove(); done(saved); });
      dlg.append(el('p', { className: 'small text-body-secondary mb-0', textContent: t('Loading…', 'Đang tải…') }));
      document.body.append(dlg);
      dlg.showModal();
      rpc('text_token_get', { p_id: id }).then(tok => build(dlg, id, tok || {}, prefill, alts, { cands, forms, draw }, rpc, r => { saved = true; if (onSaved) onSaved(r); dlg.close(); }),
        e => { dlg.replaceChildren(el('p', { className: 'te-err', textContent: e.message }), el('button', { type: 'button', className: 'btn btn-sm btn-quiet', textContent: t('Close', 'Đóng'), onclick: () => dlg.close() })); });
    });
  }
  function build(dlg, id, tok, pre, alts, more, rpc, saved) {
    const inp = (v, cls, ph, lang) => { const i = el('input', { className: 'form-control form-control-sm ' + cls, autocomplete: 'off', spellcheck: false, lang, placeholder: ph || '' }); i.value = v || ''; return i; };
    const g = inp(pre.glyph ?? tok.glyph, 'te-han', t('Character or IDS', 'Chữ hoặc IDS'), 'vi-Hani');
    const gm = inp(pre.glyph_modern ?? tok.glyph_modern, 'te-han', t('Same as the character', 'Giống chữ trên'), 'vi-Hani');
    const q = inp(pre.qn ?? tok.qn, '', t('Reading', 'Âm đọc'), 'vi');
    const m = inp(pre.qn_modern ?? tok.qn_modern, '', t('Same as the reading', 'Giống âm đọc'), 'vi');
    const n = inp(pre.note ?? tok.note, '', t('Note', 'Ghi chú'), '');
    for (const [f, k] of [[g, 'glyph'], [gm, 'glyph_modern'], [q, 'qn'], [m, 'qn_modern'], [n, 'note']]) if (pre[k] != null && pre[k] !== (tok[k] || '')) f.classList.add('te-pre');
    const sel = (list, v, label) => {
      const e = el('select', { className: 'form-select form-select-sm', ariaLabel: label });
      for (const c of (v && !list.includes(v) ? [...list, v] : list)) e.append(el('option', { value: c, textContent: c || '–' }));
      e.value = v || ''; return e;
    };
    // more texts for the same field (the hints of other helpers): a button each puts its text into the field
    const alt = (f, key) => !alts[key]?.length ? null : el('div', { className: 'te-alts' }, el('span', { className: 'small text-body-secondary', textContent: t('Also: ', 'Cũng có: ') }),
      ...alts[key].map(x => el('button', { type: 'button', className: 'btn btn-sm btn-quiet', lang: 'vi', textContent: x, onclick: () => { f.value = x; f.classList.add('te-pre'); } })));
    // the suggestions for the character and the forms of this reading elsewhere: a button each puts its glyph into the character field
    const glyphBtn = (gl, title, cls) => { const b = el('button', { type: 'button', className: 'btn btn-sm btn-quiet ' + (cls || ''), lang: 'vi-Hani', title: title || '', tabIndex: -1 });
      if (more.draw) more.draw(b, gl); else b.textContent = gl;
      b.addEventListener('mousedown', e => e.preventDefault()); b.addEventListener('click', () => { g.value = gl; g.classList.add('te-pre'); }); return b; };
    const candBox = el('div', { className: 'te-cands' }, ...(more.cands || []).filter(c => c && c[0]).flatMap(([gl, ids, src]) => [glyphBtn(gl, src), ids && ids !== gl ? glyphBtn(ids, 'IDS') : null]).filter(Boolean));
    const formBox = el('div', { className: 'te-cands' });
    let ft; const loadForms = () => { clearTimeout(ft); if (!more.forms) return; ft = setTimeout(async () => {
      formBox.replaceChildren(); const v = q.value.trim(); if (!v) return;
      try { for (const r of await more.forms(v)) { const b = glyphBtn(r.glyph, `${r.glyph} ×${r.n}`); b.append(el('small', { textContent: ' ' + r.n })); formBox.append(b); } } catch {}
    }, 250); };
    q.addEventListener('input', loadForms); loadForms();
    const pb = sel(PB, tok.punct_before, t('Before', 'Trước')), pa = sel(PA, tok.punct_after, t('After', 'Sau'));
    const check = (id_, on, label) => { const c = el('input', { type: 'checkbox', className: 'form-check-input', id: id_ }); c.checked = !!on; return [c, el('label', { className: 'd-flex gap-1 align-items-center small mb-0' }, c, label)]; };
    const [cq, cqL] = check('te-cq', tok.qn_checked, t('Reading confirmed', 'Đã xác nhận âm đọc'));
    const [cs, csL] = check('te-cs', tok.shape_checked, t('Character confirmed', 'Đã xác nhận chữ'));
    // "Do not use": the reason, what is left out, and for a misprint the character that is printed
    const why = el('select', { className: 'form-select form-select-sm', id: 'te-why', ariaLabel: t('Do not use', 'Không dùng') }, el('option', { value: '', textContent: '–' }), ...WHY.map(w => el('option', { value: w[0], textContent: t(w[1], w[2]) })));
    why.value = tok.excl_reason || '';
    const [xs, xsL] = check('te-xs', tok.excl_shape, t('Picture', 'Hình chữ')), [xg, xgL] = check('te-xg', tok.excl_glyph, t('Character', 'Chữ')), [xq, xqL] = check('te-xq', tok.excl_qn, t('Reading', 'Âm đọc'));
    const pr = inp(tok.printed, 'te-han', t('Character or IDS', 'Chữ hoặc IDS'), 'vi-Hani');
    const xBox = el('div', { className: 'te-checks mt-1' }, el('span', { className: 'small text-body-secondary', textContent: t('Left out:', 'Bỏ qua:') }), xsL, xgL, xqL);
    const prBox = el('div', {}, el('label', { className: 'te-l', textContent: t('Printed character (above: the one meant)', 'Chữ in trong bản (ô trên: chữ đúng)') }), pr);
    const showWhy = () => { xBox.hidden = !why.value; prBox.hidden = why.value !== 'misprint'; };
    why.addEventListener('change', () => { const w = WHY.find(x => x[0] === why.value); [xs, xg, xq].forEach((c, i) => { c.checked = !!(w && w[3 + i]); }); showWhy(); });
    showWhy();
    const mark = () => JSON.stringify(why.value ? [why.value, xs.checked, xg.checked, xq.checked, why.value === 'misprint' ? pr.value.trim() : ''] : ['', false, false, false, '']);
    const mark0 = mark();
    const err = el('div', { className: 'te-err', hidden: true });
    const save = el('button', { type: 'submit', className: 'btn btn-sm btn-cinnabar btn-pill', textContent: t('Save', 'Lưu') });
    const form = el('form', { method: 'dialog' },
      el('h2', { textContent: t('Edit the place', 'Sửa chỗ này') }),
      el('label', { className: 'te-l', textContent: t('Character (as written)', 'Chữ (nguyên văn)') }), candBox.childElementCount ? candBox : null, formBox, g,   // above the field: the list of the IME covers what is under it
      el('label', { className: 'te-l', textContent: t('Usual form (if different)', 'Tự dạng thông dụng (nếu khác)') }), gm,
      el('label', { className: 'te-l', textContent: t('Reading (as written)', 'Âm đọc (nguyên văn)') }), q, alt(q, 'qn'),
      el('label', { className: 'te-l', textContent: t('Modern spelling (if different)', 'Chính tả ngày nay (nếu khác)') }), m, alt(m, 'qn_modern'),
      el('label', { className: 'te-l', textContent: t('Punctuation (before / after)', 'Dấu câu (trước / sau)') }), el('div', { className: 'te-row' }, pb, pa),
      el('label', { className: 'te-l', textContent: t('Note', 'Ghi chú') }), n, alt(n, 'note'),
      el('div', { className: 'te-checks' }, cqL, csL),
      el('label', { className: 'te-l', htmlFor: 'te-why', textContent: t('Do not use for trainings and counts, because', 'Không dùng để huấn luyện và thống kê, vì') }), why, xBox, prBox, err,
      el('div', { className: 'te-acts' }, save, el('button', { type: 'button', className: 'btn btn-sm btn-quiet btn-pill', textContent: t('Cancel', 'Hủy'), onclick: () => dlg.close() })));
    form.addEventListener('submit', async e => {
      e.preventDefault(); err.hidden = true;
      if (why.value && !xs.checked && !xg.checked && !xq.checked) { err.textContent = t('Choose what is left out.', 'Hãy chọn phần bỏ qua.'); err.hidden = false; return; }
      save.disabled = true;
      try {
        const r = await rpc('text_token_update', { p_id: id, p_glyph: g.value, p_qn: q.value, p_note: n.value, p_punct_before: pb.value, p_punct_after: pa.value,
          p_qn_modern: m.value, p_glyph_modern: gm.value, p_confirm_qn: cq.checked, p_confirm_shape: cs.checked });
        // only when something of the mark changed; the character is saved first, the printed one is compared with it
        if (mark() !== mark0) { const [w, s, c, a, p] = JSON.parse(mark()); await rpc('text_token_mark', { p_id: id, p_reason: w, p_shape: s, p_glyph: c, p_qn: a, p_printed: p }); }
        saved(r);
      } catch (x) { err.textContent = t('Not saved: ', 'Chưa lưu: ') + x.message; err.hidden = false; save.disabled = false; }
    });
    form.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type === 'text' && !e.target.classList.contains('te-han') && !document.querySelector('.vietime:not([hidden])')) { e.preventDefault(); form.requestSubmit(); } });
    dlg.replaceChildren(form);
    // the characters with the IME of the site: candidates, the IDS characters while nothing is typed, a complete IDS offers its character, two spaces after a character write its IDS
    const attach = () => { if (window.VietIme) for (const f of [g, gm, pr]) new VietIme(f, { defer: true, ids: true, idsResolve: true }); };
    if (window.VietIme) attach();
    else { const s = el('script', { src: '/chunom/js/ime.js' }); s.onload = attach; document.head.append(s); }
  }
  return { open };
})();
