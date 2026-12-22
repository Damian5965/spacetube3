// Процедурные PBR-текстуры: металл, гофра, лёд, предупреждающие полосы.
import * as THREE from 'three';

let seed = 7;
export const srand = (s) => { seed = s; };
export const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed & 0xfffffff) / 0x10000000; };

const S = 512;
function noise(w, oct = 4, base = 4) {
  const out = new Float32Array(w * w);
  let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++, amp /= 2) {
    const n = base << o, g = Float32Array.from({ length: n * n }, rnd);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const fx = (x / w) * n, fy = (y / w) * n, x0 = fx | 0, y0 = fy | 0;
      const s = (t) => t * t * (3 - 2 * t), tx = s(fx - x0), ty = s(fy - y0), x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      out[y * w + x] += amp * ((g[y0 * n + x0] * (1 - tx) + g[y0 * n + x1] * tx) * (1 - ty) + (g[y1 * n + x0] * (1 - tx) + g[y1 * n + x1] * tx) * ty);
    }
    sum += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

function tex(fill, srgb) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), im = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { const p = fill(i, i % S, (i / S) | 0); im.data.set([p[0], p[1], p[2], 255], i * 4); }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const normalFrom = (h, k) => tex((i, x, y) => {
  const dx = (h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)]) * k, dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * k;
  const l = Math.hypot(dx, dy, 1);
  return [127.5 - (dx / l) * 127.5, 127.5 + (dy / l) * 127.5, 127.5 + 127.5 / l];
});

export function makeTextures() {
  srand(7);
  const n1 = noise(S, 5, 4), n2 = noise(S, 3, 32), n3 = noise(S, 4, 8);
  const scratch = new Float32Array(S * S);
  for (let k = 0; k < 260; k++) {
    let x = rnd() * S, y = rnd() * S; const a = (rnd() - 0.5) * 0.7 + (rnd() < 0.3 ? 1.57 : 0), l = 10 + rnd() * 90, d = rnd();
    for (let j = 0; j < l; j++) { x += Math.cos(a); y += Math.sin(a); scratch[((y + S) % S | 0) * S + ((x + S) % S | 0)] = d; }
  }
  // Панель: стыки, утопленные люки, заклёпки
  const panel = new Float32Array(S * S);
  const recess = [[24, 24, 208, 130], [280, 24, 208, 208], [24, 200, 208, 288], [280, 280, 208, 90], [280, 398, 208, 90]];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let h = 1;
    for (const [rx, ry, rw, rh] of recess) {
      const d = Math.min(x - rx, rx + rw - x, y - ry, ry + rh - y);
      if (d > 0) h = Math.min(h, d < 7 ? 0.35 + (d < 3 ? 0 : (d - 3) / 4) * 0.35 : 0.7);
      for (const [cx, cy] of [[rx - 9, ry - 9], [rx + rw + 9, ry - 9], [rx - 9, ry + rh + 9], [rx + rw + 9, ry + rh + 9]]) { const q = Math.hypot(x - cx, y - cy); if (q < 5) h += (1 - q / 5) * 0.5; }
    }
    if (x < 3 || y < 3) h = 0;
    panel[y * S + x] = h;
  }
  const grime = (i) => Math.max(0, n1[i] - 0.45) * 2.2;
  const steel = (i) => 150 + (n1[i] - 0.5) * 70 + (n2[i] - 0.5) * 26 + scratch[i] * 60;
  const orm = (r, m) => tex((i) => [255, Math.max(30, Math.min(250, r(i))), m(i)]);

  const T = {};
  T.metal = {
    map: tex((i) => { const v = steel(i); return [v, v * 0.985, v * 0.96]; }, true),
    normalMap: normalFrom(n2.map((v, i) => v * 0.5 + scratch[i] * 0.5), 1.1),
    rm: orm((i) => 70 + n1[i] * 90 + grime(i) * 60 - scratch[i] * 40, () => 255),
  };
  T.panel = {
    map: tex((i) => { const v = steel(i) * (0.35 + 0.65 * Math.min(1, panel[i])) - grime(i) * 45; return [v, v * 0.98, v * 0.95]; }, true),
    normalMap: normalFrom(panel.map((v, i) => v * 2.4 + n2[i] * 0.3), 2),
    rm: orm((i) => 80 + n1[i] * 80 + grime(i) * 90, (i) => 255 - grime(i) * 120),
  };
  const cor = Float32Array.from({ length: S * S }, (_, i) => 0.5 + 0.5 * Math.sin(((i % S) / S) * Math.PI * 2 * 16));
  T.corr = {
    map: tex((i) => { const v = (105 + steel(i) * 0.4) * (0.45 + 0.55 * cor[i]) - grime(i) * 30; return [v, v * 0.985, v * 0.94]; }, true),
    normalMap: normalFrom(cor.map((v, i) => v * 5 + n2[i] * 0.25), 1.4),
    rm: orm((i) => 60 + n1[i] * 70 + (1 - cor[i]) * 70, () => 255),
  };
  T.hazard = {
    map: tex((i, x, y) => { const on = (x + y) % 128 < 64, w = n3[i] > 0.62 || scratch[i] > 0.5 ? 0.55 : 1; return on ? [226 * w, 158 * w, 18] : [28 / w, 27 / w, 26 / w]; }, true),
    normalMap: T.metal.normalMap, rm: orm((i) => 130 + n1[i] * 70, () => 90),
  };
  const crack = new Float32Array(S * S);
  for (let k = 0; k < 26; k++) { let x = rnd() * S, y = rnd() * S, a = rnd() * 6.28; for (let j = 0; j < 180; j++) { a += (rnd() - 0.5) * 0.5; x += Math.cos(a); y += Math.sin(a); crack[((y + S * 2) % S | 0) * S + ((x + S * 2) % S | 0)] = 1 - j / 180; } }
  T.ice = {
    map: tex((i) => { const v = 0.55 + n1[i] * 0.6 + crack[i] * 0.35; return [Math.min(255, 118 * v), Math.min(255, 165 * v), Math.min(255, 196 * v)]; }, true),
    normalMap: normalFrom(n3.map((v, i) => v * 6 + n1[i] * 9 + crack[i]), 1.6),
    rm: orm((i) => 28 + n1[i] * 110 + crack[i] * 90, () => 0),
  };
  T.glass = { rm: orm((i) => 12 + Math.max(0, n1[i] - 0.5) * 160 + scratch[i] * 60, () => 0), normalMap: normalFrom(n1, 1.5) };
  return T;
}

export function std(t, opts = {}) {
  const { repeat, ...o } = opts;
  const c = (x) => { if (!x || !repeat) return x ?? null; const y = x.clone(); y.repeat.set(...repeat); return y; };
  const rm = c(t.rm);
  return new THREE.MeshStandardMaterial({ map: c(t.map), normalMap: c(t.normalMap), roughnessMap: rm, metalnessMap: rm, metalness: 1, roughness: 1, ...o });
}
