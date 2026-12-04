/*
The recognizer of the handwriting pad of ime.js (js/ime-handwriting.js; a copy of recognizer.js of the app Handwriting, qtng/apps
docs/handwriting/; a worker, so that drawing stays smooth): a model that reads the strokes in their order. It gets the
model once ({ model: ArrayBuffer }) and then the strokes ({ id, strokes: [[x, y, x, y, …], …], limit }), and answers
{ id, results: [[codePoint, p], …] (the likeliest first), ms }, or { ready: classes, wasm } when the model is read, or { error }.
The convolutions and the output layer are computed in WebAssembly with SIMD (seqconv.wasm, as fast as the keyboard or faster); where that cannot
be loaded, in JavaScript (the same result).
*/
'use strict';
let M = null, W = null;   // the model; the WebAssembly part (null: JavaScript only)

onmessage = async e => {
  const d = e.data;
  try {
    if (d.model) {
      M = read(d.model);
      try { W = await wasmSetup(M); } catch (err) { W = null; }
      recognize([[0, 0, 10, 10, 20, 5]], 5);   // a first computation, so that the first character is not the slow one
      postMessage({ ready: M.cps.length, wasm: !!W }); return;
    }
    if (!M) { postMessage({ id: d.id, results: [] }); return; }
    const t = performance.now();
    const results = recognize(d.strokes, d.limit || 30);
    postMessage({ id: d.id, results, ms: performance.now() - t });
  } catch (err) { postMessage({ id: d.id, error: String(err && err.message || err) }); }
};

// the weights laid into the memory of seqconv.wasm once, with work arrays for the longest character
async function wasmSetup(m) {
  const res = await fetch(self.WASM_URL || new URL('seqconv.wasm', self.location.href));   // WASM_URL: set when the worker runs from a blob (another site)
  const { instance } = await WebAssembly.instantiate(await res.arrayBuffer(), {});
  const x = instance.exports, put = arr => { const p = x.alloc(arr.length * 4); new Float32Array(x.memory.buffer, p, arr.length).set(arr); return p; };
  const layers = m.layers.map(l => ({ w: put(l.w), b: put(l.b) }));
  const size = m.c * m.len, h = x.alloc(size * 4), a = x.alloc(size * 4), g = x.alloc(size * 4), next = x.alloc(size * 4);
  const pooled = x.alloc(2 * m.c * 4), out = x.alloc(m.cps.length * 4);
  return { x, layers, h, a, g, next, pooled, out };
}

// "QSEQ", u8 version 1, u16 len, u8 feat, u16 channels, u8 blocks, u8 × blocks dilations, u8 kernel, u32 classes, u32 × classes code points;
// then the layers, each f32 × out scales, i8 × (out × in × kernel) weights, f32 × out biases (little endian)
function read(buf) {
  const v = new DataView(buf); let at = 0;
  const u8 = () => v.getUint8(at++), u16 = () => { const x = v.getUint16(at, true); at += 2; return x; };
  const u32 = () => { const x = v.getUint32(at, true); at += 4; return x; }, f32 = () => { const x = v.getFloat32(at, true); at += 4; return x; };
  if (String.fromCharCode(u8(), u8(), u8(), u8()) !== 'QSEQ' || u8() !== 1) throw new Error('not a sequence model');
  const len = u16(), feat = u8(), c = u16(), blocks = u8();
  const dil = []; for (let i = 0; i < blocks; i++) dil.push(u8());
  const kernel = u8(), classes = u32();
  const cps = new Uint32Array(classes); for (let i = 0; i < classes; i++) cps[i] = u32();
  const layer = (out, inp, k) => {
    const scale = new Float32Array(out); for (let o = 0; o < out; o++) scale[o] = f32();
    const per = inp * k, w = new Float32Array(out * per), raw = new Int8Array(buf, at, out * per);
    for (let o = 0; o < out; o++) for (let j = 0; j < per; j++) w[o * per + j] = raw[o * per + j] * scale[o];
    at += out * per;
    const b = new Float32Array(out); for (let o = 0; o < out; o++) b[o] = f32();
    return { out, inp, k, w, b };
  };
  const layers = [layer(c, feat, 1)];
  for (let i = 0; i < blocks; i++) { layers.push(layer(c, c, kernel)); layers.push(layer(c, c, 1)); }
  layers.push(layer(classes, 2 * c, 1));
  if (at !== buf.byteLength) throw new Error('trailing data');
  return { len, feat, c, dil, kernel, cps, layers };
}

function recognize(strokes, limit) {
  const f = features(strokes);
  if (!f) return [];
  const logits = W ? forwardWasm(f.x, f.n) : forward(f.x, f.n);
  let m = -Infinity; for (const v of logits) if (v > m) m = v;
  let sum = 0;
  const top = [];   // the [limit] likeliest, kept sorted (no sort of all the classes)
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp(logits[i] - m); sum += e;
    if (top.length < limit || e > top[top.length - 1][1]) {
      let j = top.length; while (j > 0 && top[j - 1][1] < e) j--;
      top.splice(j, 0, [i, e]);
      if (top.length > limit) top.pop();
    }
  }
  return top.map(([i, e]) => [M.cps[i], e / sum]);
}

// as forward(), the convolutions and the output layer in WebAssembly
function forwardWasm(x, n) {
  const { c, feat, kernel, dil, layers } = M, { x: wx, layers: wl } = W;
  const mem = wx.memory.buffer, view = (p, len) => new Float32Array(mem, p, len);
  let hp = W.h, np = W.next;
  const h = view(hp, c * n), inp = layers[0];
  for (let o = 0; o < c; o++) for (let t = 0; t < n; t++) {
    let v = inp.b[o];
    for (let f = 0; f < feat; f++) v += inp.w[o * feat + f] * x[t * feat + f];
    h[o * n + t] = v;
  }
  const a = view(W.a, c * n), g = view(W.g, c * n);
  dil.forEach((d, bi) => {
    const la = wl[1 + 2 * bi], lb = wl[2 + 2 * bi];
    wx.conv(W.a, la.w, la.b, hp, c, c, kernel, d, n);
    for (let j = 0; j < c * n; j++) { const v = a[j]; g[j] = 0.5 * v * (1 + erf(v / 1.4142135623730951)); }
    view(np, c * n).set(view(hp, c * n));
    wx.pointwise_add(np, lb.w, lb.b, W.g, c, n);
    [hp, np] = [np, hp];
  });
  const hh = view(hp, c * n), pooled = view(W.pooled, 2 * c);
  for (let o = 0; o < c; o++) {
    let s = 0, m = -Infinity;
    for (let t = 0; t < n; t++) { const v = hh[o * n + t]; s += v; if (v > m) m = v; }
    pooled[o] = s / n; pooled[c + o] = m;
  }
  const out = layers[layers.length - 1];
  wx.linear(W.out, wl[wl.length - 1].w, wl[wl.length - 1].b, W.pooled, out.out, 2 * c);
  return view(W.out, out.out);
}

const rint = x => { const r = Math.round(x); return (Math.abs(x % 1) === 0.5 && r % 2 !== 0) ? r - 1 : r; };   // half to even, as Python

// a stroke [x, y, …] resampled every step along it (at least 2 points)
function resample(s, step) {
  const k = s.length / 2;
  if (k < 2) return [s[0], s[1], s[0], s[1]];
  const cum = new Float64Array(k);
  for (let i = 1; i < k; i++) cum[i] = cum[i - 1] + Math.hypot(s[2 * i] - s[2 * i - 2], s[2 * i + 1] - s[2 * i - 1]);
  const total = cum[k - 1];
  if (total <= 1e-6) return [s[0], s[1], s[0], s[1]];
  const n = Math.max(2, rint(total / step) + 1), out = new Array(2 * n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = total * i / (n - 1);
    while (j < k - 2 && cum[j + 1] < t) j++;
    const span = cum[j + 1] - cum[j];
    const f = span <= 0 ? 0 : Math.min(1, Math.max(0, (t - cum[j]) / span));
    out[2 * i] = s[2 * j] + (s[2 * j + 2] - s[2 * j]) * f;
    out[2 * i + 1] = s[2 * j + 1] + (s[2 * j + 3] - s[2 * j + 1]) * f;
  }
  return out;
}

// the points as in training: the whole into the box 0..1 by its extent, every stroke resampled with the same spacing, at most len points;
// each x, y, dx, dy (to the next point of the stroke), end (1 at the last point of a stroke)
function features(strokes) {
  const list = strokes.filter(s => s.length >= 2);
  if (!list.length) return null;
  const { len, feat } = M;
  let lx = Infinity, ly = Infinity, hx = -Infinity, hy = -Infinity;
  for (const s of list) for (let i = 0; i < s.length; i += 2) { lx = Math.min(lx, s[i]); hx = Math.max(hx, s[i]); ly = Math.min(ly, s[i + 1]); hy = Math.max(hy, s[i + 1]); }
  const side = Math.max(hx - lx, hy - ly, 1e-3), ox = (side - (hx - lx)) / 2, oy = (side - (hy - ly)) / 2;
  const norm = list.map(s => s.map((v, i) => i % 2 === 0 ? (v - lx + ox) / side : (v - ly + oy) / side));
  let total = 0;
  for (const s of norm) for (let i = 2; i < s.length; i += 2) total += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
  let step = Math.max(total / Math.max(len - 2 * norm.length, 8), 1e-3), rs;
  for (;;) {
    rs = norm.map(s => resample(s, step));
    const n = rs.reduce((a, r) => a + r.length / 2, 0);
    if (n <= len) break;
    step *= n / len * 1.05;
  }
  const x = new Float32Array(len * feat); let i = 0;
  for (const r of rs) {
    const k = r.length / 2;
    for (let j = 0; j < k; j++) {
      const a = (i + j) * feat;
      x[a] = r[2 * j]; x[a + 1] = r[2 * j + 1];
      if (j < k - 1) { x[a + 2] = r[2 * j + 2] - r[2 * j]; x[a + 3] = r[2 * j + 3] - r[2 * j + 1]; } else x[a + 4] = 1;
    }
    i += k;
  }
  return { x, n: i };
}

function erf(x) {   // Abramowitz and Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}

function forward(x, n) {
  const { c, feat, kernel, dil, layers } = M;
  let h = new Float32Array(c * n);
  const inp = layers[0];
  for (let o = 0; o < c; o++) for (let t = 0; t < n; t++) {
    let v = inp.b[o];
    for (let f = 0; f < feat; f++) v += inp.w[o * feat + f] * x[t * feat + f];
    h[o * n + t] = v;
  }
  const a = new Float32Array(c * n), g = new Float32Array(c * n);
  dil.forEach((d, bi) => {
    const la = layers[1 + 2 * bi], lb = layers[2 + 2 * bi];
    for (let o = 0; o < c; o++) {
      const ob = o * n;
      a.fill(la.b[o], ob, ob + n);
      for (let ci = 0; ci < c; ci++) for (let k = 0; k < kernel; k++) {
        const w = la.w[(o * c + ci) * kernel + k];
        if (w === 0) continue;
        const off = (k - (kernel >> 1)) * d, from = Math.max(0, -off), to = Math.min(n, n - off), ib = ci * n + off;
        for (let t = from; t < to; t++) a[ob + t] += w * h[ib + t];
      }
    }
    for (let j = 0; j < c * n; j++) { const v = a[j]; g[j] = 0.5 * v * (1 + erf(v / 1.4142135623730951)); }
    const next = h.slice();
    for (let o = 0; o < c; o++) {
      const ob = o * n, bo = lb.b[o];
      for (let t = 0; t < n; t++) next[ob + t] += bo;
      for (let ci = 0; ci < c; ci++) {
        const w = lb.w[o * c + ci];
        if (w === 0) continue;
        const ib = ci * n;
        for (let t = 0; t < n; t++) next[ob + t] += w * g[ib + t];
      }
    }
    h = next;
  });
  const pooled = new Float32Array(2 * c);
  for (let o = 0; o < c; o++) {
    let s = 0, m = -Infinity;
    for (let t = 0; t < n; t++) { const v = h[o * n + t]; s += v; if (v > m) m = v; }
    pooled[o] = s / n; pooled[c + o] = m;
  }
  const out = layers[layers.length - 1], res = new Float32Array(out.out);
  for (let o = 0; o < out.out; o++) { let v = out.b[o]; for (let j = 0; j < 2 * c; j++) v += out.w[o * 2 * c + j] * pooled[j]; res[o] = v; }
  return res;
}

if (typeof module !== 'undefined') module.exports = { read, setModel: m => { M = m; }, recognize, wasmSetup, setWasm: w => { W = w; } };   // the test in Node
