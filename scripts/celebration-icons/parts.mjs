// Split each cutout into a base layer + moving parts, all on the same square canvas.
import sharp from 'sharp';
import fs from 'node:fs';

const [cutDir, outDir] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const SIZE = 512, PAD = 0.06;

async function load(n) {
  const r = await sharp(`${cutDir}/${n}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { W: r.info.width, H: r.info.height, d: Buffer.from(r.data) };
}
const sat = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };

function maskBy(img, fn, box) {
  const { W, H, d } = img; const m = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (box && (x < box[0] || y < box[1] || x > box[2] || y > box[3])) continue;
    const i = y * W + x; if (d[i * 4 + 3] < 100) continue;
    if (fn(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])) m[i] = 1;
  }
  return m;
}
function dilate(m, W, H, r) {
  let cur = m;
  for (let k = 0; k < r; k++) {
    const o = new Uint8Array(cur);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (cur[i]) continue;
      if (cur[i - 1] || cur[i + 1] || cur[i - W] || cur[i + W]) o[i] = 1;
    }
    cur = o;
  }
  return cur;
}
function erode(m, W, H, r) {
  let cur = m;
  for (let k = 0; k < r; k++) {
    const o = new Uint8Array(cur);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (!cur[i]) continue;
      if (!cur[i - 1] || !cur[i + 1] || !cur[i - W] || !cur[i + W]) o[i] = 0;
    }
    cur = o;
  }
  return cur;
}
function fillHoles(m, W, H) {
  const out = new Uint8Array(m.length).fill(1); const st = [];
  for (let x = 0; x < W; x++) st.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) st.push(y * W, y * W + W - 1);
  while (st.length) {
    const i = st.pop(); if (!out[i] || m[i]) continue; out[i] = 0;
    const x = i % W, y = (i / W) | 0;
    if (x > 0) st.push(i - 1); if (x < W - 1) st.push(i + 1); if (y > 0) st.push(i - W); if (y < H - 1) st.push(i + W);
  }
  return out;
}
function components(W, H, on) {
  const lab = new Int32Array(W * H).fill(-1); const comps = [];
  for (let i = 0; i < W * H; i++) {
    if (lab[i] >= 0 || !on(i)) continue;
    const id = comps.length; const px = []; const st = [i]; lab[i] = id;
    while (st.length) {
      const j = st.pop(); px.push(j); const x = j % W, y = (j / W) | 0;
      for (const k of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, y > 0 ? j - W : -1, y < H - 1 ? j + W : -1])
        if (k >= 0 && lab[k] < 0 && on(k)) { lab[k] = id; st.push(k); }
    }
    comps.push(px);
  }
  return comps.sort((a, b) => b.length - a.length);
}
// Filled convex hull of a mask.
function hullMask(m, W, H) {
  const pts = [];
  for (let y = 0; y < H; y++) { let a = -1, b = -1; for (let x = 0; x < W; x++) if (m[y * W + x]) { if (a < 0) a = x; b = x; } if (a >= 0) pts.push([a, y], [b, y]); }
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...pts].reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  const h = lo.slice(0, -1).concat(up.slice(0, -1));
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const xs = [];
    for (let i = 0, j = h.length - 1; i < h.length; j = i++) {
      const [xi, yi] = h[i], [xj, yj] = h[j];
      if ((yi > y) !== (yj > y)) xs.push(xi + (y - yi) * (xj - xi) / (yj - yi));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) out[y * W + x] = 1;
  }
  return out;
}
const toMask = (px, n) => { const m = new Uint8Array(n); for (const i of px) m[i] = 1; return m; };
function featherLayer(img, m, W, H, steps = 3) {
  const o = layer(img, m); let cur = m;
  for (let k = 0; k < steps; k++) { const inner = erode(cur, W, H, 1);
    for (let i = 0; i < m.length; i++) if (cur[i] && !inner[i]) o[i * 4 + 3] = Math.round(o[i * 4 + 3] * (k + 1) / (steps + 1));
    cur = inner; }
  return o;
}
function layer(img, m) {
  const o = Buffer.alloc(img.d.length);
  for (let i = 0; i < m.length; i++) if (m[i]) for (let c = 0; c < 4; c++) o[i * 4 + c] = img.d[i * 4 + c];
  return o;
}
// Remove `hole` from the image and fill it from the surrounding pixels (alpha-weighted).
function inpaint(img, hole, keep = null, minLum = 0) {
  const { W, H } = img; const d = Buffer.from(img.d);
  if (keep) for (let i = 0; i < W * H; i++) if (hole[i] && !keep[i]) { d[i * 4 + 3] = 0; hole = hole.slice(); hole[i] = 0; }
  const src = i => d[i * 4 + 3] > 230 && (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3 >= minLum;
  const known = new Uint8Array(W * H); let left = 0;
  for (let i = 0; i < W * H; i++) { known[i] = hole[i] ? 0 : (src(i) ? 1 : 2); if (hole[i]) left++; }
  while (left > 0) {
    const add = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (known[i] !== 0) continue;
      let n = 0, r = 0, g = 0, b = 0, a = 0;
      for (const k of [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1]) if (known[k] === 1) {
        const ak = d[k * 4 + 3]; n++; a += ak; r += d[k * 4] * ak; g += d[k * 4 + 1] * ak; b += d[k * 4 + 2] * ak;
      }
      if (n) add.push([i, a ? r / a : 0, a ? g / a : 0, a ? b / a : 0, a / n]);
    }
    if (!add.length) break;
    for (const [i, r, g, b, a] of add) { d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; known[i] = 1; left--; }
  }
  return { ...img, d };
}
// Fill a hole on a flat-ish surface with a smooth quadratic fitted to the surface around it.
function surfaceFill(img, hole, margin = 70) {
  const { W, H } = img; const d = Buffer.from(img.d);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let i = 0; i < W * H; i++) if (hole[i]) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const X = [], V = [[], [], []]; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, sc = Math.max(x1 - x0, y1 - y0);
  for (let y = Math.max(0, y0 - margin); y < Math.min(H, y1 + margin); y += 2) for (let x = Math.max(0, x0 - margin); x < Math.min(W, x1 + margin); x += 2) {
    const i = y * W + x; if (hole[i] || d[i * 4 + 3] < 250) continue;
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    if (sat(r, g, b) > 0.08 || (r + g + b) / 3 < 200) continue;
    const u = (x - cx) / sc, v = (y - cy) / sc; X.push([1, u, v, u * u, v * v, u * v]); V[0].push(r); V[1].push(g); V[2].push(b);
  }
  const solve = (A, y) => { const n = 6, M = Array.from({ length: n }, () => new Array(n + 1).fill(0));
    for (let r = 0; r < A.length; r++) for (let a = 0; a < n; a++) { for (let b = 0; b < n; b++) M[a][b] += A[r][a] * A[r][b]; M[a][n] += A[r][a] * y[r]; }
    for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) { if (r === c) continue; const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
    return M.map((r, i) => r[n] / r[i]); };
  const co = V.map(v => solve(X, v));
  // weight: 1 inside the hole, fading to 0 over a ${RAMP}px border outside it
  const RAMP = 16; const w = new Float32Array(W * H); let cur = hole;
  for (let i = 0; i < W * H; i++) if (hole[i]) w[i] = 1;
  for (let k = 1; k <= RAMP; k++) { const nx = dilate(cur, W, H, 1); for (let i = 0; i < W * H; i++) if (nx[i] && !cur[i] && d[i * 4 + 3] > 250) w[i] = 1 - k / (RAMP + 1); cur = nx; }
  for (let i = 0; i < W * H; i++) if (w[i] > 0) { const x = i % W, y = (i / W) | 0, u = (x - cx) / sc, v = (y - cy) / sc, f = [1, u, v, u * u, v * v, u * v];
    const t = w[i] * w[i] * (3 - 2 * w[i]);
    for (let c = 0; c < 3; c++) { const fit = f.reduce((a, q, k) => a + q * co[c][k], 0); d[i * 4 + c] = Math.max(0, Math.min(255, d[i * 4 + c] * (1 - t) + fit * t)); }
    if (hole[i]) d[i * 4 + 3] = 255; }
  return { ...img, d };
}
function bbox(img) {
  const { W, H, d } = img; let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 20) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}
// Crop every layer of an icon with the same square box so the layers stack exactly.
async function save(name, buf, img, box) {
  const [x0, y0, x1, y1] = box;
  const side = Math.round(Math.max(x1 - x0, y1 - y0) * (1 + 2 * PAD));
  const left = Math.round((x0 + x1) / 2 - side / 2), top = Math.round((y0 + y1) / 2 - side / 2);
  const ext = { top: Math.max(0, -top), left: Math.max(0, -left),
    bottom: Math.max(0, top + side - img.H), right: Math.max(0, left + side - img.W) };
  const padded = await sharp(buf, { raw: { width: img.W, height: img.H, channels: 4 } })
    .extend({ ...ext, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp(padded).extract({ left: left + ext.left, top: top + ext.top, width: side, height: side })
    .resize(SIZE, SIZE).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(`${outDir}/${name}.webp`);
  console.log(name);
}

const isGreen = (r, g, b) => g > r + 25 && g > b + 5;
const isRed = (r, g, b) => r > 140 && g < 100 && b < 120 && r - g > 70;
const isYellow = (r, g, b) => r > 190 && g > 140 && b < 110;

const plan = {
  1: { name: 'streak-lost', split: 'halves' },
  2: { name: 'first-time', split: 'popper' },
  3: { name: 'topic-mastered', parts: [['gem', isRed]] },
  4: { name: 'mock-passed', parts: [['tick', isGreen, null, true], ['star', isYellow]] },
  5: { name: 'jump-passed', parts: [['rocket', (r, g, b) => sat(r, g, b) > 0.12, 'rocket', true], ['tick', isGreen]] },
  6: { name: 'course-finished' },
  7: { name: 'topic-passed', parts: [['badge', isGreen]] },
  8: { name: 'lesson-complete', parts: [['badge', isGreen]] },
  9: { name: 'streak-milestone' },
  10: { name: 'streak-started' },
  11: { name: 'streak-daily' },
};

for (const [n, p] of Object.entries(plan)) {
  const img = await load(n); const { W, H } = img; const box = bbox(img); const N = W * H;
  const solid = i => img.d[i * 4 + 3] >= 60;
  const out = [];
  if (p.split === 'halves') {
    const comps = components(W, H, solid).slice(0, 2);
    const minY = px => Math.min(...px.map(i => (i / W) | 0));
    comps.sort((a, b) => minY(a) - minY(b));
    out.push(['top', layer(img, dilate(toMask(comps[0], N), W, H, 2))]);
    out.push(['bottom', layer(img, dilate(toMask(comps[1], N), W, H, 2))]);
  } else if (p.split === 'popper') {
    const cone = dilate(toMask(components(W, H, solid)[0], N), W, H, 2);
    const loose = new Uint8Array(N); for (let i = 0; i < N; i++) if (!cone[i] && img.d[i * 4 + 3] > 0) loose[i] = 1;
    // drop specks: keep only real confetti pieces
    const conf = new Uint8Array(N);
    for (const px of components(W, H, i => loose[i] === 1)) if (px.length >= 150) for (const i of px) conf[i] = 1;
    out.push(['cone', layer(img, cone)], ['confetti', layer(img, conf)]);
  } else {
    let base = img; const parts = [];
    for (const [pn, fn, boxName, hole] of p.parts || []) {
      const bx = boxName === 'rocket'
        ? [Math.round(box[0] + (box[2] - box[0]) * 0.55), box[1], box[2], Math.round(box[1] + (box[3] - box[1]) * 0.33)] : null;
      const raw = maskBy(img, fn, bx);
      const biggest = toMask(components(W, H, i => raw[i] === 1)[0], N);
      let m;
      if (pn === 'gem') m = erode(hullMask(biggest, W, H), W, H, 1);           // round gem: smooth outline
      else if (pn === 'star') m = fillHoles(erode(dilate(biggest, W, H, 2), W, H, 1), W, H);
      else m = fillHoles(erode(dilate(biggest, W, H, 4), W, H, 2), W, H);
      parts.push([pn, pn === 'gem' || pn === 'star' ? featherLayer(img, m, W, H) : layer(img, m)]);
      if (!hole) continue;
      if (pn === 'rocket') {
        // the paper is a simple shape: rebuild its corner from the paper's outline, rest goes transparent
        const paper = maskBy(img, (r, g, b) => sat(r, g, b) < 0.1 && (r + g + b) / 3 > 200);
        const near = dilate(m, W, H, 6); for (let i = 0; i < N; i++) if (near[i]) paper[i] = 0;
        base = inpaint(base, dilate(hullMask(m, W, H), W, H, 10), hullMask(paper, W, H), 215);
      } else {
        base = surfaceFill(base, dilate(m, W, H, 22));                 // tick + its shadow
      }
    }
    out.push(['base', base.d], ...parts);
  }
  for (const [pn, buf] of out) await save(`${p.name}-${pn}`, buf, img, box);
}
