/*
The presentation of one character, made while it runs: the character strikes, its circle is drawn, the reading falls in and is spoken, the character bursts and is written
stroke by stroke, then its written form (Khải Phong) stands at the top and the scene slides down below it. Loaded by js/detail.js on the first click on "Animation".

  const player = Present.play(host, { char: '大', reading: 'đại', meaning: 'big', script: 'qn', audio, speak, controls, onEnd, onClose });
      host      an element with a size of its own; it is filled with a black stage (view box 1280 x 1100)
      meaning   shown below the reading; '' = none
      script    'qn' (Quốc Ngữ), 'pa' (Phiên âm tự) or 'qatt' (Quốc Âm Tân Tự); Quốc Ngữ when the reading cannot be written in it
      audio     an AudioContext made in the click itself (some browsers give sound only to such a one); default: one of this script
      speech    async (text) => the bytes of a sound file or null, asked once when there is no recording of the reading
      speak     (text) => …, speaks it itself: used when there is neither
      controls  false: without the bar above the stage (Quốc Ngữ, PA, QATT; again, close)
      onScript  (kind) => …, a script was chosen in the bar
      onEnd, onClose   the end is reached; the close button was pressed (with the error when nothing could be loaded)
  player.stop() ends it and empties the host, .finish() jumps to the end, .replay(), .setScript('pa'), .ended, .timeline
A tap on the stage jumps to the end, a tap at the end plays it again. With prefers-reduced-motion only the end is shown and the reading is spoken.
Loaded when they are needed: GSAP with DrawSVGPlugin and EB Garamond (../vendor/), fonts.js, parser.js, pa-text.js, qatt-text.js (next to this script), the strokes (cdn.qatt.org/stroke/r1/<HEX>.json:
lines L, strokes g = groups of lines, S = lines left out, q 0 = approximate: drawn once, then the character of Pen; no file: only the font) and the recording of the reading.
*/
window.Present ??= (() => {
const BASE = new URL('./', document.currentScript?.src || 'https://chunom.org/chunom/js/');
const NS = 'http://www.w3.org/2000/svg';
const BLUE = '#3fd6ff', GOLD = '#ffd23f', COLORS = [BLUE, GOLD, '#ff5d8f', '#5df2a0', '#fff'];
const round = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
const node = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); parent?.appendChild(e); return e; };

const STYLE = `
.pz-stage { display: flex; flex-direction: column; width: 100%; height: 100%; background: #000; overflow: hidden; }
.pz-stage svg { display: block; width: 100%; flex: 1; min-height: 0; cursor: pointer; stroke: none; stroke-width: 0; }
.pz-stage:not([data-script="qn"]) .pz-qn, .pz-stage:not([data-script="pa"]) .pz-pa, .pz-stage:not([data-script="qatt"]) .pz-qatt { display: none; }
.pz-qn { font-family: "EB Garamond", serif; }
.pz-pa { font-family: "PA Pen"; }
.pz-glyph, .pz-qatt { font-family: Pen; }
.pz-bar { display: flex; padding: 0 .25rem; }
.pz-bar .pz-gap { flex: 1; }
.pz-bar button[hidden] { display: none; }
.pz-bar button[aria-pressed="true"] { color: #fff; text-decoration: underline; text-underline-offset: .4em; }
.pz-bar button { min-width: 2.6rem; height: 2.6rem; padding: 0 .5rem; border: 0; background: none; color: #58c4dd; font: 1rem/1 system-ui, sans-serif; cursor: pointer; }
.pz-bar button:hover, .pz-bar button:focus-visible { color: #fff; }`;

// ---------------------------------------------------------------- what is loaded
const script = (path, ready) => ready() ? Promise.resolve() : new Promise((ok, fail) => {
  const url = new URL(path, BASE).href, name = path.split('/').pop();
  if ([...document.scripts].some(s => s.src && s.src.endsWith('/' + name))) {   // the page is just loading it: a second copy would declare its classes again
    let n = 0; const wait = () => ready() ? ok() : ++n > 100 ? fail(new Error(name)) : setTimeout(wait, 50); return wait();
  }
  const s = document.createElement('script');
  s.src = url; s.onload = () => ok(); s.onerror = () => fail(new Error(name));
  document.head.append(s);
});
const GARAMOND = { latin: 'U+0000-00FF', 'latin-ext': 'U+0100-0101, U+0104-0109, U+0112-0127',
  vietnamese: 'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9' };
let base = null;
const library = () => base ??= (async () => {
  if (!document.getElementById('present-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'present-css', textContent: STYLE }));
  if (![...document.fonts].some(f => f.family.replace(/"/g, '') === 'EB Garamond'))
    for (const [part, unicodeRange] of Object.entries(GARAMOND)) document.fonts.add(new FontFace('EB Garamond', `url(${new URL(`../vendor/eb-garamond/${part}.woff2`, BASE).href})`, { unicodeRange }));
  const pa = script('parser.js', () => typeof VietnameseParser !== 'undefined').then(() => Promise.all([script('pa-text.js', () => typeof PaText !== 'undefined'), script('qatt-text.js', () => typeof QattText !== 'undefined')])).catch(() => {});   // without it: only Quốc Ngữ
  await Promise.all([pa, script('fonts.js', () => typeof QATT_FONTS !== 'undefined').catch(() => {}),
    script('../vendor/gsap/gsap.min.js', () => window.gsap).then(() => script('../vendor/gsap/DrawSVGPlugin.min.js', () => window.DrawSVGPlugin))]);
  gsap.registerPlugin(DrawSVGPlugin);
})().catch(err => { base = null; throw err; });

const TONES = { '\u0300': 2, '\u0301': 1, '\u0309': 3, '\u0303': 4, '\u0323': 5 };
// the file of a recorded syllable: đại -> ddai5 (the rule of decks/audiomanager.js)
function audioName(reading) {
  let out = '', tone = 0;
  for (const c of reading.toLowerCase().normalize('NFD')) out += c === 'đ' ? 'dd' : TONES[c] ? (tone = TONES[c], '') : c === '\u0302' ? out.slice(-1) : c === '\u031b' || c === '\u0306' ? 'w' : c;
  return out + tone;
}
const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
// whether the font draws the character itself (drawn with it and without it: another picture)
function draws(font, char) {
  const picture = family => { ink.canvas.width = ink.canvas.height = 48; ink.font = `40px ${family}`; ink.textBaseline = 'top'; ink.fillText(char, 2, 2); return ink.getImageData(0, 0, 48, 48).data.join(); };
  const same = picture(`${font}, serif`) === picture('serif');
  ink.textBaseline = 'alphabetic';
  return !same;
}
// a PA syllable as it is put together: onset, with the nucleus, with the tone, the whole one with the coda (a syllable without tone or coda has fewer steps)
function paSteps(text) {
  const [onset, joiner, nucleus, ...rest] = text, is = (c, from, to) => c.codePointAt(0) >= from && c.codePointAt(0) <= to;
  const tone = rest.find(c => is(c, 0xF0109, 0xF010E)), coda = rest.find(c => is(c, 0xF00FF, 0xF0108));
  const steps = [onset, onset + joiner + nucleus];
  if (tone && coda) steps.push(steps[1] + String.fromCodePoint(PaText.K) + tone);
  if (rest.length) steps.push(text);
  return steps;
}
async function load({ char, reading = '', speech }, ctx) {
  await library();
  const hex = char.codePointAt(0).toString(16).toUpperCase();
  const pa = reading && typeof PaText !== 'undefined' && PaText.word(reading.toLowerCase(), new VietnameseParser()) || '';
  const qatt = reading && typeof QattText !== 'undefined' && QattText.word(reading.toLowerCase(), new VietnameseParser()) || '';
  const font = (family, text) => text ? document.fonts.load(`100px ${family}`, text).catch(() => {}) : null;
  const [strokes, voice] = await Promise.all([
    fetch(`https://cdn.qatt.org/stroke/r1/${hex}.json`).then(r => r.ok ? r.json() : null).catch(() => null),
    reading ? fetch(new URL(`../../chunom-assets/audio/tts/vi-VN-Standard-A/${encodeURIComponent(audioName(reading))}.mp3`, BASE)).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)
      .then(b => b || (speech && Promise.race([speech(reading), new Promise(ok => setTimeout(ok, 4000))]))).then(b => b && ctx.decodeAudioData(b)).catch(() => null) : null,
    font('"EB Garamond"', reading), font('"PA Pen"', pa), font('Pen', qatt), font('Pen', char), font('KhaiPhong', char)]);
  return { strokes, voice, pa, qatt, brushFont: draws('KhaiPhong', char) ? 'KhaiPhong' : 'Pen' };
}

// ---------------------------------------------------------------- the timeline of one character
function present(svg, { char, reading = '', meaning = '' }, { strokes: rec, pa, qatt, brushFont }) {
  const el = (tag, attrs, parent) => node(tag, attrs, parent);
  const root = el('g', {}, svg), scene = el('g', {}, root), world = el('g', {}, scene), sounds = [], cues = [];
  const flash = el('rect', { x: -1000, y: -1000, width: 3280, height: 2720, fill: '#fff', opacity: 0, 'pointer-events': 'none' }, root);
  const tl = gsap.timeline({ paused: true });
  // only sparks = low; every event has one sound (see docs/README.md)
  function burst(t, x, y, count, reach, parent = world) {
    if (count >= 20) sounds.push([t, 'boom']);
    for (let i = 0; i < count; i++) {
      const a = (i + Math.random()) / count * 2 * Math.PI, d = reach * (.5 + Math.random() * .7);
      const p = el('line', { x1: -10 - Math.random() * 14, y1: 0, x2: 8, y2: 0, stroke: COLORS[i % 5], 'stroke-width': 4 + Math.random() * 6, 'stroke-linecap': 'round' }, parent);
      gsap.set(p, { opacity: 0 });
      tl.fromTo(p, { x, y, rotation: a * 180 / Math.PI, scale: 1.4, opacity: 1 },
        { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d + 40, scale: .2, opacity: 0, duration: .5 + Math.random() * .5, ease: 'power3.out', immediateRender: false }, t);
    }
  }
  // the character in its circle, around (0, 0)
  const hero = el('g', {}, world);
  const ring = el('circle', { r: 250, stroke: BLUE, 'stroke-width': 14, transform: 'rotate(-90)', ...round }, hero);
  ring.style.filter = `drop-shadow(0 0 16px ${BLUE})`;
  const comet = el('circle', { cx: 0, cy: -250, r: 20, fill: '#fff' }, hero);
  comet.style.filter = `drop-shadow(0 0 22px ${BLUE})`;
  const box = el('g', { transform: 'translate(-170 -170) scale(1.7)' }, hero);
  const exact = rec && rec.q === 1, skip = new Set(rec && rec.S || []);
  const groups = rec ? rec.g.map(g => { const k = g.filter(j => !skip.has(j)); return k.length ? k : g; }) : [];
  const paths = groups.map(g => g.map(j => el('path', { d: rec.L[j], stroke: GOLD, 'stroke-width': 11.5, ...round }, box)));
  const lines = paths.flat();
  // the character of the font, in the frame of the lines (js/stroke-order.js, GLYPH)
  let glyph = null;
  if (!exact) {
    glyph = el('text', { class: 'pz-glyph', x: 0, y: 176, 'font-size': 200, fill: GOLD, transform: `matrix(${1 / 1.005} 0 0 ${1 / 1.02} ${100 - 100 / 1.005} ${100 - 97.9 / 1.02})` }, box);
    glyph.textContent = char;
  }
  if (!exact) gsap.set(lines, { opacity: 0 });
  const spark = el('circle', { r: 8, fill: '#fff' }, box);
  spark.style.filter = 'drop-shadow(0 0 14px #fff)';

  // the reading: Quốc Ngữ letter by letter, PA put together in steps (paSteps), QATT in one piece; centred on x 0
  const word = el('g', {}, world), qnBox = el('g', { class: 'pz-qn' }, word);
  const sparks = Object.fromEntries(['qn', 'pa', 'qatt'].map(k => [k, el('g', { class: `pz-${k}` }, world)]));
  ink.font = '220px "EB Garamond"';
  const wide = ink.measureText(reading).width, k = Math.min(1, 620 / wide);
  qnBox.setAttribute('transform', `translate(0 65) scale(${k})`);
  const letters = [...reading.normalize('NFC')].map((c, i, all) => {
    const at = ink.measureText(all.slice(0, i).join('')).width - wide / 2;
    const e = el('text', { x: at, y: 0, 'font-size': 220, fill: '#fff' }, el('g', {}, qnBox));
    e.textContent = c;
    return e;
  });
  let steps = [], whole = [];
  for (const [text, name, font] of [[pa, 'pz-pa', '"PA Pen"'], [qatt, 'pz-qatt', 'Pen']]) if (text) {
    ink.font = `200px ${font}`;
    const m = ink.measureText(text), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, s = Math.min(190 / h, 560 / m.width);
    const box = el('g', { class: name, opacity: .75, transform: `translate(0 105) scale(${s}) translate(${(m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2} ${-m.actualBoundingBoxDescent})` }, word);
    const pieces = (name === 'pz-pa' ? paSteps(text) : [text]).map(t => { const e = el('text', { x: 0, y: 0, 'font-size': 200, fill: '#fff' }, box); e.textContent = t; return e; });
    if (name === 'pz-pa') steps = pieces; else whole = pieces;
  }
  const tr = el('text', { class: 'pz-tr', x: 0, y: 208, 'text-anchor': 'middle', 'font-size': 76, 'font-weight': 800, 'font-family': 'system-ui, sans-serif', fill: GOLD }, word);
  tr.textContent = meaning;
  ink.font = '800 76px system-ui, sans-serif';
  tr.setAttribute('font-size', Math.min(76, 76 * 620 / Math.max(1, ink.measureText(tr.textContent).width)));

  gsap.set([hero, word], { svgOrigin: '0 0' });
  gsap.set(hero, { x: 640, y: 350 });
  gsap.set(word, { x: 900, y: 330 });
  gsap.set(ring, { drawSVG: '0%', opacity: 0 });
  gsap.set([comet, spark, box, ...letters, ...steps, ...whole, tr], { opacity: 0 });

  // 1 it strikes; the comet draws the circle
  tl.fromTo(hero, { scale: 5, rotation: -25 }, { scale: 1, rotation: 0, duration: .4, ease: 'power4.in', immediateRender: false }, .1)
    .fromTo(box, { opacity: 0 }, { opacity: 1, duration: .15, immediateRender: false }, .1);
  burst(.5, 640, 350, 46, 420);
  for (let i = 0; i < 6; i++) tl.to(world, { x: (i % 2 ? -1 : 1) * 24 * (1 - i / 6), y: (i % 3 - 1) * 14 * (1 - i / 6), duration: .045 }, .5 + i * .045);
  tl.to(world, { x: 0, y: 0, duration: .05 }, .77).fromTo(flash, { opacity: .4 }, { opacity: 0, duration: .35, immediateRender: false }, .5);
  const orbit = { k: 0 };
  tl.set([ring, comet], { opacity: 1 }, .85).to(ring, { drawSVG: '100%', duration: .6, ease: 'power3.inOut' }, .85)
    .to(orbit, { k: 1, duration: .6, ease: 'power3.inOut', onUpdate() { const a = orbit.k * 2 * Math.PI - Math.PI / 2; comet.setAttribute('cx', 250 * Math.cos(a)); comet.setAttribute('cy', 250 * Math.sin(a)); } }, .85)
    .to(comet, { opacity: 0, duration: .1 }, 1.45);
  // 2 it jumps aside, the reading falls in and is spoken
  tl.to(hero, { x: 330, scale: .82, duration: .5, ease: 'back.inOut(1.8)' }, 1.65);
  sounds.push([1.65, 'whoosh']);
  const step = Math.min(.18, .7 / Math.max(1, letters.length));
  const fall = (e, i) => {
    const at = 2.1 + i * step;
    tl.fromTo(e, { y: -560, opacity: 1, rotation: i % 2 ? 35 : -35, transformOrigin: '50% 100%' }, { y: 0, rotation: 0, opacity: 1, duration: .25, ease: 'power3.in', immediateRender: false }, at)
      .to(e, { scaleY: .65, scaleX: 1.3, duration: .07 }, at + .25).to(e, { scaleY: 1, scaleX: 1, duration: .4, ease: 'elastic.out(1.4, .4)' }, at + .32);
  };
  letters.forEach(fall);
  whole.forEach(fall);
  tl.fromTo(tr, { opacity: 0, scale: 0, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: .45, ease: 'back.out(3)', immediateRender: false }, 2.7);
  const said = 2.45 + letters.length * step;
  // every letter, step of PA and QATT syllable that lands has its sparks and its one sound; only those of the script that is shown are seen and heard
  const land = (script, at, x) => { burst(at, x, 330, 9, 110, sparks[script]); sounds.push([at, 'pop', script]); };
  letters.forEach((e, i) => land('qn', 2.35 + i * step, 900 + (i - (letters.length - 1) / 2) * wide * k / letters.length));
  whole.forEach(() => land('qatt', 2.35, 900));
  const beat = Math.min(.24, (said - 2.45) / Math.max(1, steps.length - 1));   // the last step has landed before the reading is spoken
  steps.forEach((e, i) => {
    const at = 2.35 + i * beat;
    if (!i) fall(e, 0);
    else tl.set(steps[i - 1], { opacity: 0 }, at).set(e, { opacity: 1 }, at)
      .fromTo(e, { scaleY: .8, scaleX: 1.15, transformOrigin: '50% 100%' }, { scaleY: 1, scaleX: 1, duration: .4, ease: 'elastic.out(1.4, .4)', immediateRender: false }, at);
    land('pa', at, 900);
  });
  cues.push(said);
  let done = said + 1.1;
  // 3 it bursts and is written stroke by stroke
  if (groups.length) {
    const t = said + 1.1, n = groups.length, pace = Math.max(.16, Math.min(.48, 5 / n));
    if (exact) paths.forEach((g, i) => tl.to(g, { x: (i % 2 ? 1 : -1) * (60 + i % 5 * 22), y: (i / Math.max(1, n - 1) - .5) * 200, rotation: (i % 2 ? 1 : -1) * 120, transformOrigin: '50% 50%', opacity: 0, duration: .3, ease: 'power3.in' }, t));
    else tl.to(glyph, { opacity: 0, scale: 1.5, transformOrigin: '50% 50%', duration: .3, ease: 'power3.in' }, t);
    burst(t + .28, 330, 350, 40, 320);
    paths.forEach((g, i) => {
      const at = t + .6 + i * pace, lengths = g.map(p => p.getTotalLength()), sum = lengths.reduce((a, b) => a + b, 0);
      let from = at;
      g.forEach((p, j) => {
        const d = pace * .72 * lengths[j] / sum, go = { k: 0 };
        tl.set(p, { x: 0, y: 0, rotation: 0, drawSVG: '0%' }, at - .02).set([p, spark], { opacity: 1 }, from)
          .fromTo(p, { drawSVG: '0%' }, { drawSVG: '100%', duration: d, ease: 'power1.inOut', immediateRender: false }, from)
          .fromTo(go, { k: 0 }, { k: 1, duration: d, ease: 'power1.inOut', immediateRender: false, onUpdate() { const q = p.getPointAtLength(lengths[j] * go.k); spark.setAttribute('cx', q.x); spark.setAttribute('cy', q.y); } }, from)
          .fromTo(p, { stroke: '#fff', attr: { 'stroke-width': 16 } }, { stroke: GOLD, attr: { 'stroke-width': 11.5 }, duration: .3, immediateRender: false }, from + d);
        from += d;
      });
      sounds.push([at, 'zip']);
    });
    done = t + .6 + n * pace + .1;
    tl.to(spark, { opacity: 0, duration: .1 }, done);
    if (!exact) tl.to(lines, { opacity: 0, duration: .3 }, done + .25).to(glyph, { opacity: 1, scale: 1, duration: .3 }, done + .15);
    done += .8;
  }
  // 4 the written form (Khải Phong) grows out of the circle and stands large at the top, the scene slides down below it
  // (they never overlap); the reading once more
  const brush = el('g', { opacity: 0 }, root);
  const big = el('text', { class: 'pz-brush', x: 0, y: 176, 'font-size': 200, fill: '#fff', transform: 'translate(-100 -100)' }, brush);
  big.style.fontFamily = brushFont;
  big.textContent = char;
  // k 0: the scene alone, 1: both in place. One fixed arrangement for every window (owner: it looks the same on phone and desktop),
  // the view box (1280 x 1100) holds it; a setter, as GSAP does not call onUpdate for every change (rewinding, seek)
  const place = { v: 0, get k() { return this.v; }, set k(v) {
    this.v = v;
    const mix = (a, b) => a + (b - a) * v;
    scene.setAttribute('transform', `translate(${mix(0, -10)} ${mix(0, 332)})`);
    brush.setAttribute('transform', `translate(${mix(330, 640)} ${mix(350, 130)}) scale(${mix(1.4, 3.2)})`);
  } };
  place.k = 0;
  tl.to(place, { k: 1, duration: .8, ease: 'back.out(1.1)' }, done + .1)
    .to(brush, { opacity: .7, duration: .4 }, done + .1);
  cues.push(done + .45);
  tl.to({}, { duration: .2 }, done + 1.2);
  return { root, tl, sounds, cues, end: done + 1.4 };
}

// ---------------------------------------------------------------- playing
const SOUNDS = { boom: ['sine', 160, 40, .35, .5], whoosh: ['sawtooth', 120, 900, .25, .05], pop: ['triangle', 300, 900, .09, .25], zip: ['triangle', 300, 650, .16, .08] };
function tone(ctx, [type, f0, f1, len, vol]) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
}
let shared = null;
function play(host, options) {
  const ctx = options.audio || (shared ??= new AudioContext()), t = (en, vi) => window.Lang?.t ? Lang.t(en, vi) : en;
  ctx.resume?.();
  const stage = document.createElement('div'), svg = node('svg', { viewBox: '0 -190 1280 1100', role: 'img', 'aria-label': [options.char, options.reading, options.meaning].filter(Boolean).join(', ') }, stage);
  stage.className = 'pz-stage';
  let wanted = 'qn', data = null, now = null, voice = null, stopped = false, ended = false;
  const hush = () => { try { voice?.stop(); } catch { /* not started */ } voice = null; };
  // a context that the browser has not opened (no click yet) stays silent: what is started in it would all sound at once later
  const say = () => {   // twice in a presentation: after the reading has fallen in and at the end
    hush();
    if (ctx.state !== 'running') return;
    if (data.voice) { voice = ctx.createBufferSource(); voice.buffer = data.voice; voice.connect(ctx.destination); voice.start(); }
    else if (options.reading) options.speak?.(options.reading);
  };
  const clear = () => { hush(); if (now) { now.tl.kill(); now.root.remove(); now = null; } };
  const end = () => { if (!ended) { ended = true; options.onEnd?.(); } };
  const kinds = {};   // the buttons of the scripts; one in which the reading cannot be written is hidden
  const mark = () => { for (const k in kinds) { kinds[k].setAttribute('aria-pressed', stage.dataset.script === k); kinds[k].hidden = !!data && k !== 'qn' && !data[k]; } };
  const player = {
    get ended() { return ended; },
    get timeline() { return now?.tl; },
    stop() { stopped = true; clear(); stage.remove(); },
    finish() { if (!now || ended) return; now.tl.eventCallback('onUpdate', null); now.tl.seek(now.end, true).pause(); end(); },
    setScript(kind) { wanted = kind; stage.dataset.script = ['pa', 'qatt'].includes(kind) && (!data || data[kind]) ? kind : 'qn'; mark(); },
    replay() {
      if (!data || stopped) return;
      clear(); ended = false;
      const p = now = present(svg, options, data);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { player.finish(); say(); return; }
      let last = 0;
      p.tl.eventCallback('onUpdate', () => {
        const time = p.tl.time();
        for (const [at, kind, script] of p.sounds) if (at > last && at <= time && ctx.state === 'running' && (!script || script === stage.dataset.script)) tone(ctx, SOUNDS[kind]);
        for (const at of p.cues) if (at > last && at <= time) say();
        last = Math.max(last, time);
      });
      p.tl.eventCallback('onComplete', end);
      p.tl.play(0);
    },
  };
  if (options.controls !== false) {
    const bar = document.createElement('div'), button = (text, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.title = label; b.setAttribute('aria-label', label); b.onclick = fn; bar.append(b); return b; };
    bar.className = 'pz-bar';
    if (options.reading) for (const [k, text, label] of [['qn', 'Quốc Ngữ', 'Quốc Ngữ'], ['pa', 'PA', 'Phiên âm tự'], ['qatt', 'QATT', 'Quốc Âm Tân Tự']])
      kinds[k] = button(text, label, () => { player.setScript(k); options.onScript?.(k); });
    bar.append(Object.assign(document.createElement('span'), { className: 'pz-gap' }));
    button('⟳', t('Play again', 'Xem lại'), () => player.replay());
    if (options.onClose) button('✕', t('Close', 'Đóng'), () => { player.stop(); options.onClose(); });
    stage.prepend(bar);
  }
  svg.addEventListener('click', () => { if (ended) player.replay(); else player.finish(); });
  player.setScript(options.script);
  host.replaceChildren(stage);
  load(options, ctx).then(d => {
    if (stopped) return;
    data = d;
    player.setScript(wanted);   // now it is known whether the reading can be written in it
    player.replay();
  }).catch(err => { console.error('Presentation not available', err); if (!stopped) { player.stop(); options.onClose?.(err); } });
  return player;
}

return { play, library, audioName, paSteps };   // library: loads GSAP, the fonts and the parser; also used by the animations (/apps/anim/)
})();
