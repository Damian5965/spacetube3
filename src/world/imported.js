// Превращает ассеты пользователя в игровые отсеки: распрямляет дугу Hallway Tube
// и вырезает повторяемые модули из Space Station.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();

function meshes(root) { const a = []; root.updateMatrixWorld(true); root.traverse((o) => o.isMesh && a.push(o)); return a; }

/** Изогнутая в плоскости XZ труба → прямая труба вдоль Z, z ∈ [-length, 0]. */
export function straightenTube(root, length) {
  const list = meshes(root), pts = [], B = 48;
  for (const o of list) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) pts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); }
  const box = new THREE.Box3().setFromPoints(pts), cy = (box.min.y + box.max.y) / 2, half = (box.max.y - box.min.y) / 2;
  // Осевая линия — ломаная: начинаем с прямой и уточняем её по середине поперечного сечения
  let line = Array.from({ length: B + 1 }, (_, i) => new THREE.Vector2(THREE.MathUtils.lerp(box.min.x, box.max.x, i / B), 0));
  const smooth = (l, times) => { for (let t = 0; t < times; t++) l = l.map((q, i) => (i && i < l.length - 1 ? q.clone().multiplyScalar(2).add(l[i - 1]).add(l[i + 1]).multiplyScalar(0.25) : q)); return l; };
  const frame = () => { const d = [0], T = []; for (let i = 1; i <= B; i++) d.push(d[i - 1] + line[i].distanceTo(line[i - 1])); for (let i = 0; i <= B; i++) T.push(line[Math.min(B, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize()); return { d, T }; };
  let F = frame();
  const T2 = new THREE.Vector2();
  /** Мировая точка → [поперёк, вдоль, касательная]: нормаль плавно меняется между узлами. */
  const locate = (x, z) => {
    let best = 1e9, bi = 0; for (let i = 0; i <= B; i++) { const q = (line[i].x - x) ** 2 + (line[i].y - z) ** 2; if (q < best) { best = q; bi = i; } }
    const g = (i) => (x - line[i].x) * F.T[i].x + (z - line[i].y) * F.T[i].y; let i = g(bi) >= 0 ? bi : bi - 1; i = Math.max(0, Math.min(B - 1, i));
    const g0 = g(i), g1 = g(i + 1), f = g0 / (g0 - g1), cx = line[i].x + (line[i + 1].x - line[i].x) * f, cz = line[i].y + (line[i + 1].y - line[i].y) * f; T2.copy(F.T[i]).lerp(F.T[i + 1], Math.max(0, Math.min(1, f))).normalize();
    return [-(x - cx) * T2.y + (z - cz) * T2.x, F.d[i] + (F.d[i + 1] - F.d[i]) * f];
  };
  for (let it = 0; it < 8; it++) {
    const lo = Array(B + 1).fill(1e9), hi = Array(B + 1).fill(-1e9), L = F.d[B];
    for (const p of pts) { const [w, l] = locate(p.x, p.z), j = Math.round((l / L) * B); if (j >= 0 && j <= B) { lo[j] = Math.min(lo[j], w); hi[j] = Math.max(hi[j], w); } }
    line = smooth(line.map((q, i) => { const m = hi[i] > lo[i] ? (lo[i] + hi[i]) / 2 : 0; return new THREE.Vector2(q.x - F.T[i].y * m, q.y + F.T[i].x * m); }), 2); F = frame();
  }
  let l0 = Infinity, l1 = -Infinity; for (const p of pts) { const l = locate(p.x, p.z)[1]; l0 = Math.min(l0, l); l1 = Math.max(l1, l); }
  const k = 6.25 / half, kz = length / (l1 - l0), out = new THREE.Group(); out.userData.debug = { half, L: l1 - l0, k, kz };
  for (const o of list) {
    const g = o.geometry, p = g.attributes.position, N = g.attributes.normal, P = new Float32Array(p.count * 3), Q = new Float32Array(p.count * 3);
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      const [w, l] = locate(v.x, v.z);
      P.set([w * k, (v.y - cy) * k, (l0 - l) * kz], i * 3);
      Q.set([-n.x * T2.y + n.z * T2.x, n.y, -(n.x * T2.x + n.z * T2.y)], i * 3);
    }
    const ng = new THREE.BufferGeometry();
    ng.setIndex(g.index); ng.setAttribute('uv', g.attributes.uv); ng.setAttribute('position', new THREE.BufferAttribute(P, 3)); ng.setAttribute('normal', new THREE.BufferAttribute(Q, 3));
    out.add(new THREE.Mesh(ng, o.material));
  }
  return out;
}

/** Отрезок коридора станции x∈[x0,x0+72] при z≈216 → модуль длиной 12 вокруг оси Z. */
export function stationModule(root, x0) {
  const byMat = new Map(), K = 1 / 6;
  for (const o of meshes(root)) {
    const g = o.geometry, p = g.attributes.position, idx = g.index, uv = g.attributes.uv, N = g.attributes.normal;
    nm.getNormalMatrix(o.matrixWorld);
    const W = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); W.set([v.x, v.y, v.z], i * 3); }
    const P = [], Q = [], U = [];
    for (let i = 0; i < idx.count; i += 3) {
      const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
      if (!t.every((j) => W[j * 3] > x0 - 0.3 && W[j * 3] < x0 + 72.3 && Math.abs(W[j * 3 + 2] - 216) < 38)) continue;
      for (const j of t) {
        P.push(-(W[j * 3 + 2] - 216) * K, (W[j * 3 + 1] - 36) * K, (W[j * 3] - x0 - 72) * K);
        n.fromBufferAttribute(N, j).applyMatrix3(nm).normalize(); Q.push(-n.z, n.y, n.x);
        U.push(uv.getX(j), uv.getY(j));
      }
    }
    if (!P.length) continue;
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ng.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); ng.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(ng);
  }
  const out = new THREE.Group();
  for (const [m, gs] of byMat) out.add(new THREE.Mesh(mergeGeometries(gs), m));
  return out;
}

/** Профиль поверхности r(θ): лучи от оси наружу. θ=0 внизу. */
export function surfaceProfile(group, zs, steps = 72) {
  group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), raw = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2; d.set(Math.sin(a), -Math.cos(a), 0);
    const hits = zs.map((z) => (ray.set(o.set(0, 0, z), d), ray.intersectObject(group, true)[0])?.distance ?? 6).sort((x, y) => x - y);
    raw[i] = Math.min(6.1, hits[hits.length >> 1]);
  }
  return smoothProfile(raw);
}
export function smoothProfile(raw) {
  const s = raw.length;
  let a = Float32Array.from(raw);
  for (let it = 0; it < 2; it++) a = a.map((_, i) => 0.25 * a[(i + s - 1) % s] + 0.5 * a[i] + 0.25 * a[(i + 1) % s]);
  return a;
}
