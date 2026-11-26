// Procedural canvas textures: ashlar stone, flagstones, hammered iron, brass,
// planks, crimson cloak, embers, carved runes, stained glass and heraldry.
// Every pixel is generated here; nothing is loaded.
import * as THREE from 'three';
import { rng } from '../core/puzzles.js';

const SIZE = 512;

function makeCanvas(w = SIZE, h = SIZE) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Tileable value noise with fractal octaves. */
function makeNoise(seed, period = 8) {
  const r = rng(seed);
  const P = 256;
  const lattice = new Float32Array(P * P);
  for (let i = 0; i < lattice.length; i++) lattice[i] = r();
  const L = (x, y, p) => lattice[((y % p + p) % p) * P + ((x % p + p) % p)];
  function v(x, y, p) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    const a = L(xi, yi, p), b = L(xi + 1, yi, p), c = L(xi, yi + 1, p), d = L(xi + 1, yi + 1, p);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  }
  return function fbm(nx, ny, oct = 4) {
    let s = 0, amp = 0.5, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) {
      const p = period * f;
      s += v(nx * p, ny * p, p) * amp;
      norm += amp; amp *= 0.5; f *= 2;
    }
    return s / norm;
  };
}

function heightToNormal(height, w, h, strength) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xl = (x - 1 + w) % w, xr = (x + 1) % w, yu = (y - 1 + h) % h, yd = (y + 1) % h;
      const dx = (height[y * w + xl] - height[y * w + xr]) * strength;
      const dy = (height[yd * w + x] - height[yu * w + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      d[i] = ((dx / len) * 0.5 + 0.5) * 255;
      d[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      d[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function tex(canvas, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/**
 * Coursed blocks (ashlar) or large slabs. Returns { map, normalMap, roughnessMap }.
 * opts: rows, minW, maxW (in px), base [r,g,b], vary, mortar, wet (0..1), seed
 */
function blocks(opts) {
  const {
    rows = 6, minW = 70, maxW = 160, base = [92, 88, 84], vary = 18, mortar = [32, 30, 30],
    wet = 0, seed = 1, mortarW = 3, bevel = 7, moss = 0,
  } = opts;
  const w = SIZE, h = SIZE;
  const r = rng(seed);
  const fbm = makeNoise(seed * 7 + 3, 8);
  const fine = makeNoise(seed * 13 + 5, 64);
  const rowH = h / rows;
  // Per-row block edges and tones.
  const rowsData = [];
  for (let ri = 0; ri < rows; ri++) {
    const edges = [0];
    let x = Math.floor(r() * maxW);
    const start = x;
    while (x < w + start - minW) {
      edges.push(x);
      x += minW + r() * (maxW - minW);
    }
    // Vary value much more than hue, so courses read as one stone.
    const tones = edges.map(() => {
      const v = 1 + (r() - 0.5) * vary / 40;
      const warm = (r() - 0.5) * 5;
      return [base[0] * v + warm, base[1] * v, base[2] * v - warm * 0.6];
    });
    rowsData.push({ edges: edges.slice(1).map((e) => e % w).sort((a, b) => a - b), tones, start });
  }
  const height = new Float32Array(w * h);
  const color = makeCanvas(w, h), rough = makeCanvas(w, h);
  const cctx = color.getContext('2d'), rctx = rough.getContext('2d');
  const cimg = cctx.createImageData(w, h), rimg = rctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const ri = Math.min(rows - 1, Math.floor(y / rowH));
    const row = rowsData[ri];
    const yIn = y - ri * rowH;
    const dyEdge = Math.min(yIn, rowH - yIn);
    for (let x = 0; x < w; x++) {
      // Find block index along the row.
      let bi = 0, left = 0, right = w;
      const e = row.edges;
      for (let k = 0; k < e.length; k++) {
        if (x >= e[k]) { bi = k + 1; left = e[k]; } else { right = e[k]; break; }
      }
      if (bi === 0) left = e.length ? e[e.length - 1] - w : 0;
      if (bi === e.length) right = e.length ? e[0] + w : w;
      const dxEdge = Math.min(x - left, right - x);
      const edge = Math.min(dxEdge, dyEdge);
      const n = fbm(x / w, y / h);
      const f = fine(x / w, y / h, 2);
      const tone = row.tones[bi % row.tones.length];
      const i = (y * w + x) * 4;
      let hgt, cr, cg, cb, ro;
      const chip = n < 0.2 && f > 0.55 && edge < bevel * 1.2;
      if (edge < mortarW + n * 2 || chip) {
        hgt = 0.05 + f * 0.1;
        cr = mortar[0] + f * 14; cg = mortar[1] + f * 12; cb = mortar[2] + f * 12;
        ro = 0.95;
      } else {
        const bev = Math.min(1, (edge - mortarW) / bevel);
        hgt = 0.35 + bev * 0.45 + (n - 0.5) * 0.35 + f * 0.1;
        const shade = 0.78 + n * 0.38 + (f - 0.5) * 0.18;
        cr = tone[0] * shade; cg = tone[1] * shade; cb = tone[2] * shade;
        ro = 0.88 - f * 0.08;
      }
      // Weathering streaks run down from the top of each course.
      const streak = fine(x / w * 0.25, y / h * 3, 3);
      if (streak > 0.62) { cr *= 0.86; cg *= 0.86; cb *= 0.88; }
      if (moss > 0 && n > 0.62 && hgt < 0.5) { cr *= 0.75; cg *= 0.9; cb *= 0.7; }
      // Rain: darken and smooth the low, wet parts.
      if (wet > 0) {
        const puddle = Math.max(0, (0.48 - hgt) * 2.5) * wet + (streak > 0.55 ? 0.35 * wet : 0);
        const k = 1 - Math.min(0.45, puddle * 0.5);
        cr *= k; cg *= k; cb *= k * 1.02;
        ro = Math.max(0.12, ro - puddle * 0.9 - wet * 0.25);
      }
      height[y * w + x] = hgt;
      cimg.data[i] = cr; cimg.data[i + 1] = cg; cimg.data[i + 2] = cb; cimg.data[i + 3] = 255;
      const rv = ro * 255;
      rimg.data[i] = rv; rimg.data[i + 1] = rv; rimg.data[i + 2] = rv; rimg.data[i + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  return {
    map: tex(color),
    normalMap: tex(heightToNormal(height, w, h, 5), false),
    roughnessMap: tex(rough, false),
  };
}

function hammeredMetal({ base = [58, 60, 64], seed = 9, dents = 380, rivets = true, patina = 0, scratch = 60 } = {}) {
  const w = 256, h = 256;
  const r = rng(seed);
  const fbm = makeNoise(seed, 6);
  const height = new Float32Array(w * h).fill(0.5);
  for (let k = 0; k < dents; k++) {
    const cx = r() * w, cy = r() * h, rad = 3 + r() * 9, depth = 0.1 + r() * 0.2;
    for (let y = -rad; y <= rad; y++) {
      for (let x = -rad; x <= rad; x++) {
        const d = Math.hypot(x, y) / rad;
        if (d > 1) continue;
        const px = ((Math.floor(cx + x) % w) + w) % w, py = ((Math.floor(cy + y) % h) + h) % h;
        height[py * w + px] -= depth * (1 - d * d);
      }
    }
  }
  if (rivets) {
    for (let ry = 16; ry < h; ry += 64) {
      for (let rx = 16; rx < w; rx += 32) {
        for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
          const d = Math.hypot(x, y) / 4;
          if (d <= 1) height[(ry + y) * w + rx + x] += 0.5 * Math.sqrt(1 - d * d);
        }
      }
    }
  }
  const color = makeCanvas(w, h), rough = makeCanvas(w, h);
  const cctx = color.getContext('2d'), rctx = rough.getContext('2d');
  const ci = cctx.createImageData(w, h), rI = rctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, n = fbm(x / w, y / h);
    const hv = height[y * w + x];
    const s = 0.75 + n * 0.45 + (hv - 0.5) * 0.4;
    let cr = base[0] * s, cg = base[1] * s, cb = base[2] * s;
    if (patina > 0 && n > 0.6) { cr *= 0.7; cg *= 1.05; cb *= 0.95; }
    ci.data[i] = cr; ci.data[i + 1] = cg; ci.data[i + 2] = cb; ci.data[i + 3] = 255;
    const rv = (0.32 + n * 0.35 + (0.5 - hv) * 0.2) * 255;
    rI.data[i] = rv; rI.data[i + 1] = rv; rI.data[i + 2] = rv; rI.data[i + 3] = 255;
  }
  cctx.putImageData(ci, 0, 0);
  // Scratches.
  cctx.strokeStyle = 'rgba(200,200,205,0.10)';
  for (let k = 0; k < scratch; k++) {
    cctx.lineWidth = 0.5 + r();
    cctx.beginPath();
    const x = r() * w, y = r() * h, a = r() * Math.PI, l = 8 + r() * 30;
    cctx.moveTo(x, y); cctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); cctx.stroke();
  }
  rctx.putImageData(rI, 0, 0);
  return { map: tex(color), normalMap: tex(heightToNormal(height, w, h, 6), false), roughnessMap: tex(rough, false) };
}

function planks({ seed = 4, base = [74, 52, 36] } = {}) {
  const w = 256, h = 256;
  const r = rng(seed);
  const fbm = makeNoise(seed, 4);
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const height = new Float32Array(w * h);
  const plankW = 32;
  const tones = Array.from({ length: w / plankW }, () => 0.8 + r() * 0.35);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = Math.floor(x / plankW);
    const inX = x % plankW;
    const warp = fbm(x / w, y / h) * 6;
    const grain = Math.sin((x + warp * 3) * 0.9 + Math.sin(y * 0.05 + p) * 2) * 0.5 + 0.5;
    const gap = inX < 2;
    const k = gap ? 0.3 : tones[p] * (0.75 + grain * 0.3 + fbm(x / w, y / h * 0.2) * 0.2);
    const i = (y * w + x) * 4;
    img.data[i] = base[0] * k; img.data[i + 1] = base[1] * k; img.data[i + 2] = base[2] * k; img.data[i + 3] = 255;
    height[y * w + x] = gap ? 0 : 0.5 + grain * 0.15;
  }
  ctx.putImageData(img, 0, 0);
  // Iron bands.
  ctx.fillStyle = '#26262a';
  ctx.fillRect(0, 40, w, 14); ctx.fillRect(0, 200, w, 14);
  for (let y of [40, 200]) for (let x = 0; x < h; x++) height[(y + 7) * w + x] = 0.9;
  return { map: tex(c), normalMap: tex(heightToNormal(height, w, h, 4), false) };
}

function cloak({ seed = 21 } = {}) {
  const w = 256, h = 256;
  const r = rng(seed);
  const fbm = makeNoise(seed, 6);
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  // Ragged hem: a noisy line near the bottom, plus moth holes and torn slits.
  const holes = Array.from({ length: 14 }, () => [r() * w, 40 + r() * (h - 70), 3 + r() * 9]);
  const slits = Array.from({ length: 6 }, () => [r() * w, 3 + r() * 4, 25 + r() * 60]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const n = fbm(x / w, y / h);
    const weave = ((x % 3 === 0) ^ (y % 3 === 0)) ? 0.93 : 1.0;
    const k = (0.65 + n * 0.5) * weave * (1 - (y / h) * 0.25);
    img.data[i] = 104 * k; img.data[i + 1] = 14 * k; img.data[i + 2] = 22 * k;
    let a = 255;
    const hem = h - 18 - fbm(x / w * 2, 0.3, 3) * 60;
    if (y > hem) a = 0;
    for (const [hx, hy, hr] of holes) if (Math.hypot(x - hx, (y - hy) * 0.8) < hr * (0.6 + n * 0.6)) a = 0;
    for (const [sx, sw, sl] of slits) if (Math.abs(x - sx) < sw * (y / h) && y > h - sl - 18) a = 0;
    img.data[i + 3] = a;
  }
  ctx.putImageData(img, 0, 0);
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function embers({ seed = 31 } = {}) {
  const w = 128, h = 128;
  const fbm = makeNoise(seed, 6);
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = fbm(x / w, y / h);
    const crack = Math.max(0, 1 - Math.abs(n - 0.5) * 9);
    const i = (y * w + x) * 4;
    img.data[i] = 255 * Math.min(1, crack * 1.2);
    img.data[i + 1] = 120 * crack * crack;
    img.data[i + 2] = 20 * crack;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c);
}

// Rune glyphs, drawn into a 2D context centred at (0,0) at unit scale ~1.
export const RUNES = {
  moon(ctx) { ctx.beginPath(); ctx.arc(0, 0, 0.8, 0.6, Math.PI * 2 - 0.6); ctx.arc(0.42, 0, 0.62, Math.PI * 2 - 0.9, 0.9, true); ctx.closePath(); },
  tower(ctx) {
    ctx.beginPath();
    ctx.moveTo(-0.55, 0.85); ctx.lineTo(-0.55, -0.55); ctx.lineTo(-0.75, -0.55); ctx.lineTo(-0.75, -0.9);
    ctx.lineTo(-0.4, -0.9); ctx.lineTo(-0.4, -0.7); ctx.lineTo(-0.12, -0.7); ctx.lineTo(-0.12, -0.9); ctx.lineTo(0.12, -0.9);
    ctx.lineTo(0.12, -0.7); ctx.lineTo(0.4, -0.7); ctx.lineTo(0.4, -0.9); ctx.lineTo(0.75, -0.9); ctx.lineTo(0.75, -0.55);
    ctx.lineTo(0.55, -0.55); ctx.lineTo(0.55, 0.85); ctx.lineTo(0.18, 0.85); ctx.lineTo(0.18, 0.4);
    ctx.arc(0, 0.4, 0.18, 0, Math.PI, true); ctx.lineTo(-0.18, 0.85); ctx.closePath();
  },
  crown(ctx) {
    ctx.beginPath();
    ctx.moveTo(-0.85, 0.6); ctx.lineTo(-0.85, -0.55); ctx.lineTo(-0.45, -0.05); ctx.lineTo(0, -0.85);
    ctx.lineTo(0.45, -0.05); ctx.lineTo(0.85, -0.55); ctx.lineTo(0.85, 0.6); ctx.closePath();
  },
};

/** Stone face with a carved rune and a count of carved notches (the order clue). */
export function runeStone(rune, count, { seed = 5, glow = false } = {}) {
  const base = blocks({ rows: 3, minW: 200, maxW: 400, base: [86, 84, 82], seed, mortarW: 2 });
  const c = makeCanvas(256, 512), ctx = c.getContext('2d');
  ctx.drawImage(base.map.image, 0, 0, 256, 512);
  ctx.save();
  ctx.translate(128, 190); ctx.scale(80, 80);
  RUNES[rune](ctx);
  ctx.restore();
  ctx.save();
  ctx.translate(128, 190); ctx.scale(80, 80);
  ctx.lineWidth = 0.09;
  ctx.strokeStyle = glow ? '#ffcf6a' : 'rgba(18,16,16,0.9)';
  ctx.fillStyle = glow ? 'rgba(255,190,80,0.55)' : 'rgba(24,22,22,0.75)';
  RUNES[rune](ctx); ctx.fill(); ctx.stroke();
  ctx.restore();
  // Highlight lip on the lower edge sells the carving.
  ctx.save(); ctx.translate(130, 193); ctx.scale(80, 80); ctx.lineWidth = 0.05; ctx.strokeStyle = 'rgba(190,185,175,0.35)';
  RUNES[rune](ctx); ctx.stroke(); ctx.restore();
  // Notches: carved vertical strokes, like a tally.
  for (let i = 0; i < count; i++) {
    const x = 128 + (i - (count - 1) / 2) * 34;
    ctx.fillStyle = 'rgba(20,18,18,0.85)';
    ctx.fillRect(x - 6, 330, 12, 70);
    ctx.fillStyle = 'rgba(190,185,175,0.3)';
    ctx.fillRect(x - 6, 398, 12, 3);
  }
  return tex(c);
}

/** Rose window: concentric rings of heraldic glass in lead came, with missing shards. */
export function roseWindow({ seed = 77 } = {}) {
  const S = 512;
  const r = rng(seed);
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const glass = ['#1f3f8a', '#8a1c26', '#b98a22', '#2f6b46', '#5a2a7a', '#1f3f8a', '#8a1c26'];
  const cx = S / 2;
  ctx.clearRect(0, 0, S, S);
  const rings = [[0, 40, 1], [40, 110, 8], [110, 180, 16], [180, 250, 24]];
  for (const [r0, r1, n] of rings) {
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
      if (r() < 0.16 && r0 > 0) continue; // shattered pane
      ctx.beginPath();
      ctx.arc(cx, cx, r1, a0, a1); ctx.arc(cx, cx, r0, a1, a0, true); ctx.closePath();
      ctx.fillStyle = glass[Math.floor(r() * glass.length)];
      ctx.fill();
      ctx.lineWidth = 5; ctx.strokeStyle = '#0b0a0a'; ctx.stroke();
    }
  }
  ctx.lineWidth = 10; ctx.strokeStyle = '#0b0a0a';
  ctx.beginPath(); ctx.arc(cx, cx, 250, 0, Math.PI * 2); ctx.stroke();
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Heraldic banner. arms: 'warden' (sable, a lantern Or) or 'order' (per pale gules and sable, a sword argent). */
export function banner(arms) {
  const c = makeCanvas(256, 512), ctx = c.getContext('2d');
  const W = 256, H = 512;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H - 60); ctx.lineTo(W / 2, H); ctx.lineTo(0, H - 60); ctx.closePath();
  ctx.save(); ctx.clip();
  if (arms === 'order') {
    ctx.fillStyle = '#7a1820'; ctx.fillRect(0, 0, W / 2, H);
    ctx.fillStyle = '#141216'; ctx.fillRect(W / 2, 0, W / 2, H);
    ctx.fillStyle = '#d9d6cf';
    ctx.fillRect(W / 2 - 9, 90, 18, 300); ctx.fillRect(W / 2 - 60, 140, 120, 16);
    ctx.beginPath(); ctx.moveTo(W / 2 - 9, 390); ctx.lineTo(W / 2, 420); ctx.lineTo(W / 2 + 9, 390); ctx.fill();
  } else {
    ctx.fillStyle = '#141216'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#b98a2a';
    // Lantern: ring, cap, cage, flame.
    ctx.beginPath(); ctx.arc(W / 2, 120, 22, 0, Math.PI * 2); ctx.lineWidth = 8; ctx.strokeStyle = '#b98a2a'; ctx.stroke();
    ctx.fillRect(W / 2 - 50, 150, 100, 26);
    ctx.fillRect(W / 2 - 46, 176, 10, 150); ctx.fillRect(W / 2 + 36, 176, 10, 150); ctx.fillRect(W / 2 - 5, 176, 10, 150);
    ctx.fillRect(W / 2 - 60, 326, 120, 24);
    ctx.fillStyle = '#6b2e8a';
    ctx.beginPath(); ctx.moveTo(W / 2, 200); ctx.quadraticCurveTo(W / 2 + 30, 270, W / 2, 310); ctx.quadraticCurveTo(W / 2 - 30, 270, W / 2, 200); ctx.fill();
  }
  // Wear and rain stains.
  const r = rng(arms === 'order' ? 3 : 8);
  for (let k = 0; k < 400; k++) {
    ctx.fillStyle = `rgba(0,0,0,${r() * 0.18})`;
    ctx.fillRect(r() * W, r() * H, 1 + r() * 3, 4 + r() * 30);
  }
  ctx.restore();
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Shield face for the knight: per pale gules and sable, a sword argent. */
export function shieldFace() {
  const t = banner('order');
  return t;
}

/**
 * Heraldic cape cloth: woven base, an embroidered border band, an optional
 * emblem, ragged hem and holes (alpha-tested). Each class tunes the options.
 * base / border: [r,g,b]; emblem: 'sword' | 'hammer' | 'ember' | null; tatter: 0..1.
 */
export function capeTexture({ base = [96, 14, 22], border = [150, 112, 48], emblem = 'sword', tatter = 0.5, fur = false, seed = 21 } = {}) {
  const w = 256, h = 512;
  const r = rng(seed);
  const fbm = makeNoise(seed, 6);
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const holes = Array.from({ length: Math.round(16 * tatter) }, () => [r() * w, 80 + r() * (h - 160), 3 + r() * 10]);
  const slits = Array.from({ length: Math.round(9 * tatter) }, () => [r() * w, 3 + r() * 5, 40 + r() * 120]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const n = fbm(x / w, y / h);
    const weave = ((x % 3 === 0) ^ (y % 4 === 0)) ? 0.92 : 1.0;
    // Darker towards the hem, where rain and mud soak it.
    let k = (0.62 + n * 0.5) * weave * (1 - (y / h) * 0.35);
    let cr = base[0] * k, cg = base[1] * k, cb = base[2] * k;
    // Embroidered border band near the sides and above the hem.
    const edge = Math.min(x, w - 1 - x);
    const band = (edge > 10 && edge < 22) || (y > h - 150 && y < h - 136);
    if (border && band) {
      const stitch = ((x + y) % 4 < 2) ? 1 : 0.72;
      cr = border[0] * stitch * (0.7 + n * 0.4); cg = border[1] * stitch * (0.7 + n * 0.4); cb = border[2] * stitch * (0.7 + n * 0.4);
    }
    if (fur && y < 70) {
      const f = 0.55 + fbm(x / w * 8, y / h * 2, 3) * 0.6;
      cr = 46 * f; cg = 40 * f; cb = 34 * f;
    }
    let a = 255;
    const hem = h - 12 - fbm(x / w * 3, 0.3, 3) * (40 + 90 * tatter);
    if (y > hem) a = 0;
    for (const [hx, hy, hr] of holes) if (Math.hypot(x - hx, (y - hy) * 0.8) < hr * (0.6 + n * 0.6)) a = 0;
    for (const [sx, sw, sl] of slits) if (Math.abs(x - sx) < sw * (y / h) && y > h - sl - 12) a = 0;
    img.data[i] = cr; img.data[i + 1] = cg; img.data[i + 2] = cb; img.data[i + 3] = a;
  }
  ctx.putImageData(img, 0, 0);
  // Emblem, stitched in the border colour with a dark outline.
  if (emblem && border) {
    ctx.save();
    ctx.translate(w / 2, h * 0.42);
    ctx.fillStyle = `rgb(${border.join(',')})`;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 3;
    const shape = () => {
      ctx.beginPath();
      if (emblem === 'sword') {
        ctx.rect(-6, -90, 12, 170); ctx.rect(-40, -55, 80, 12); ctx.arc(0, -100, 10, 0, Math.PI * 2);
      } else if (emblem === 'hammer') {
        ctx.rect(-6, -60, 12, 150); ctx.rect(-42, -90, 84, 40);
      } else {
        ctx.moveTo(0, -80); ctx.quadraticCurveTo(46, -10, 0, 70); ctx.quadraticCurveTo(-46, -10, 0, -80);
      }
    };
    shape(); ctx.stroke(); shape(); ctx.fill();
    ctx.restore();
  }
  const t = tex(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Battle-worn blued plate: dark steel, grime in the hollows, rust blooms, bright edge scratches. */
function wornPlate({ seed = 51, base = [104, 112, 126] } = {}) {
  const w = 256, h = 256;
  const r = rng(seed);
  const fbm = makeNoise(seed, 5);
  const fine = makeNoise(seed + 9, 32);
  const height = new Float32Array(w * h).fill(0.5);
  for (let k = 0; k < 90; k++) {
    const cx = r() * w, cy = r() * h, rad = 4 + r() * 14, depth = 0.08 + r() * 0.18;
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) {
      const d = Math.hypot(x, y) / rad;
      if (d > 1) continue;
      const px = ((Math.floor(cx + x) % w) + w) % w, py = ((Math.floor(cy + y) % h) + h) % h;
      height[py * w + px] -= depth * (1 - d * d);
    }
  }
  const color = makeCanvas(w, h), rough = makeCanvas(w, h);
  const cctx = color.getContext('2d'), rctx = rough.getContext('2d');
  const ci = cctx.createImageData(w, h), ri = rctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const n = fbm(x / w, y / h), f = fine(x / w, y / h, 2), hv = height[y * w + x];
    let k = 0.7 + n * 0.5 + (hv - 0.5) * 0.6;
    let cr = base[0] * k, cg = base[1] * k, cb = base[2] * k;
    const grime = Math.max(0, (0.5 - hv) * 2.2 + (n - 0.55)) ;
    cr *= 1 - grime * 0.45; cg *= 1 - grime * 0.45; cb *= 1 - grime * 0.4;
    let rough01 = 0.42 + n * 0.25 + grime * 0.2;
    const rust = Math.max(0, (n * 0.7 + f * 0.5) - 0.78) * 4;
    if (rust > 0) {
      const t = Math.min(1, rust);
      cr = cr * (1 - t) + (118 + f * 40) * t; cg = cg * (1 - t) + (62 + f * 20) * t; cb = cb * (1 - t) + 34 * t;
      rough01 = Math.min(1, rough01 + t * 0.45);
    }
    ci.data[i] = cr; ci.data[i + 1] = cg; ci.data[i + 2] = cb; ci.data[i + 3] = 255;
    const rv = rough01 * 255;
    ri.data[i] = rv; ri.data[i + 1] = rv; ri.data[i + 2] = rv; ri.data[i + 3] = 255;
  }
  cctx.putImageData(ci, 0, 0);
  cctx.strokeStyle = 'rgba(205,212,222,0.22)';
  for (let k = 0; k < 140; k++) {
    cctx.lineWidth = 0.4 + r() * 0.9;
    cctx.beginPath();
    const x = r() * w, y = r() * h, a = r() * Math.PI, l = 3 + r() * 22;
    cctx.moveTo(x, y); cctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); cctx.stroke();
  }
  rctx.putImageData(ri, 0, 0);
  return { map: tex(color), normalMap: tex(heightToNormal(height, w, h, 5), false), roughnessMap: tex(rough, false) };
}

/** Riveted mail: interlocking rings with a height map for real ring shading. */
function chainmail() {
  const w = 128, h = 128, cell = 8;
  const height = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let best = 0;
    for (const off of [0, cell / 2]) {
      const row = Math.floor((y + off) / cell);
      const cx = (Math.floor((x + (row % 2) * cell / 2) / cell) + 0.5) * cell - (row % 2) * cell / 2;
      const cy = (row + 0.5) * cell - off;
      const d = Math.hypot(x - cx, (y - cy) * 1.15);
      const ring = Math.max(0, 1 - Math.abs(d - 2.7) / 1.3);
      best = Math.max(best, ring);
    }
    height[y * w + x] = best;
  }
  const c = makeCanvas(w, h), ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = height[i];
    const k = 18 + v * 95;
    img.data[i * 4] = k * 0.95; img.data[i * 4 + 1] = k; img.data[i * 4 + 2] = k * 1.08; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return { map: tex(c), normalMap: tex(heightToNormal(height, w, h, 3), false) };
}

/** Builds the full material library once. */
export function buildMaterials() {
  const stone = blocks({ rows: 6, seed: 1, base: [96, 92, 88] });
  const stoneDark = blocks({ rows: 5, seed: 2, base: [70, 70, 72], moss: 1 });
  const stoneWet = blocks({ rows: 6, seed: 3, base: [88, 86, 84], wet: 1 });
  const flag = blocks({ rows: 3, minW: 140, maxW: 300, seed: 4, base: [80, 78, 76], mortarW: 4, bevel: 10 });
  const flagWet = blocks({ rows: 4, minW: 110, maxW: 240, seed: 5, base: [84, 86, 90], mortarW: 3, bevel: 10, wet: 0.65 });
  const cryptFloor = blocks({ rows: 4, minW: 120, maxW: 260, seed: 6, base: [52, 56, 56], moss: 1 });
  const iron = hammeredMetal({ seed: 9 });
  const brass = hammeredMetal({ seed: 11, base: [150, 112, 52], dents: 120, rivets: false, patina: 1, scratch: 30 });
  const steel = hammeredMetal({ seed: 13, base: [150, 154, 162], dents: 160, rivets: false, scratch: 90 });
  const wood = planks({ seed: 4 });

  const std = (t, extra = {}) => new THREE.MeshStandardMaterial({
    map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, metalness: 0, ...extra,
  });
  const m = {
    stone: std(stone),
    stoneDark: std(stoneDark),
    stoneWet: std(stoneWet),
    floor: std(flag),
    floorWet: std(flagWet),
    cryptFloor: std(cryptFloor),
    iron: std(iron, { metalness: 0.85, roughness: 0.9 }),
    brass: std(brass, { metalness: 0.85, roughness: 0.6, emissive: 0x1a1006 }),
    steel: std(steel, { metalness: 0.95, roughness: 0.55 }),
    wood: new THREE.MeshStandardMaterial({ map: wood.map, normalMap: wood.normalMap, roughness: 0.85 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x2a1c16, roughness: 0.8 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc99a3a, metalness: 1, roughness: 0.35 }),
    coal: new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 1, emissive: 0xff6a1a, emissiveMap: embers(), emissiveIntensity: 0 }),
    cliff: new THREE.MeshStandardMaterial({ color: 0x1c1d22, roughness: 1, map: stoneDark.map, normalMap: stoneDark.normalMap }),
  };
  m.stone.normalScale.set(1.2, 1.2);
  m.floorWet.normalScale.set(0.8, 0.8);
  const plate = wornPlate();
  const mail = chainmail();
  m.plate = std(plate, { metalness: 0.88, roughness: 1 });
  m.plate.map.repeat.set(1.5, 1.5); m.plate.normalMap.repeat.set(1.5, 1.5); m.plate.roughnessMap.repeat.set(1.5, 1.5);
  m.plateDark = m.plate.clone(); m.plateDark.color = new THREE.Color(0x7c8088);
  m.mail = new THREE.MeshStandardMaterial({ map: mail.map, normalMap: mail.normalMap, metalness: 0.85, roughness: 0.5, color: 0xb8bcc4 });
  m.mail.map.repeat.set(4, 4); m.mail.normalMap.repeat.set(4, 4);
  m.leatherWorn = new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.75, metalness: 0.05 });
  m.brassTrim = new THREE.MeshStandardMaterial({ color: 0x84683a, metalness: 1, roughness: 0.5 });
  m.textures = { cloak: cloak(), embers: m.coal.emissiveMap, steel, iron, brass };
  return m;
}
