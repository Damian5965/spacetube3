// Риг героя: сопоставление чужого скелета, авториг статичной модели и процедурная анимация.
// Все повороты задаются в системе координат модели (Y вверх, лицом к +Z), поэтому
// один и тот же аниматор ведёт и встроенного героя, и загруженного.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();

export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const PARENT = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', upperArmL: 'chest', foreArmL: 'upperArmL', handL: 'foreArmL', upperArmR: 'chest', foreArmR: 'upperArmR', handR: 'foreArmR', thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR' };

/** joints: имя → позиция в координатах модели. Поворот костей в покое единичный. */
export function makeSkeleton(joints) {
  const map = {};
  for (const n of BONES) {
    const b = (map[n] = new THREE.Bone()); b.name = n;
    const p = PARENT[n]; b.position.copy(joints[n]); if (p) { b.position.sub(joints[p]); map[p].add(b); }
  }
  return map;
}

export function findBones(root) {
  const side = (s) => (s === 'L' ? '(left|l)' : '(right|r)'), map = {}, bones = [];
  root.traverse((o) => { if (o.isBone) bones.push(o); });
  const clean = (n) => n.replace(/^mixamorig\d*:?/i, '').replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().replace(/[\s.:-]+/g, '_').replace(/_?\d*$/, (m) => (/^_?0?[123]$/.test(m) ? m.replace(/^_?0?/, '') : ''));
  const list = bones.map((b) => [clean(b.name), b]);
  const find = (...res) => { for (const r of res) { const f = list.find(([n]) => r.test(n)); if (f) return f[1]; } };
  map.hips = find(/hips?$/, /pelvis/); map.spine = find(/spine$/, /spine_?0?1$/); map.chest = find(/spine_?0?3$/, /spine_?0?2$/, /upper_?chest/, /chest/) ?? map.spine;
  map.neck = find(/neck/); map.head = find(/head$/);
  for (const s of ['L', 'R']) {
    const a = side(s), r = (w) => [new RegExp(`(^|_)${a}_?${w}$`), new RegExp(`${w}_?${a}$`)];
    map['upperArm' + s] = find(...r('(upper_?arm|arm)')); map['foreArm' + s] = find(...r('(fore_?arm|lower_?arm)')); map['hand' + s] = find(...r('hand'));
    map['thigh' + s] = find(...r('(up_?leg|upper_?leg|thigh)')); map['shin' + s] = find(...r('(lower_?leg|calf|shin|leg)')); map['foot' + s] = find(...r('foot'));
  }
  const need = ['hips', 'upperArmL', 'upperArmR', 'foreArmL', 'foreArmR', 'thighL', 'thighR', 'shinL', 'shinR'];
  return need.every((k) => map[k]) ? map : null;
}

const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1); return p.distanceTo(a.clone().addScaledVector(ab, t)); };

/** Строит скелет по пропорциям статичной модели и вычисляет веса. */
export function autoRig(root) {
  root.updateMatrixWorld(true);
  const parts = [], box = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.geometry, n = src.attributes.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), v = V(0, 0, 0), nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    if (!src.attributes.normal) src.computeVertexNormals();
    for (let i = 0; i < n; i++) {
      o.getVertexPosition ? o.getVertexPosition(i, v) : v.fromBufferAttribute(src.attributes.position, i);
      v.applyMatrix4(o.matrixWorld); box.expandByPoint(v); v.toArray(P, i * 3);
      v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(nm).normalize().toArray(N, i * 3);
    }
    const g = new THREE.BufferGeometry(); if (src.index) g.setIndex(src.index);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    for (const k of ['uv', 'uv1', 'color']) if (src.attributes[k]) g.setAttribute(k, src.attributes[k]);
    parts.push([g, o.material]);
  });
  const H = box.max.y - box.min.y, y0 = box.min.y, cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const avg = (test) => { const s = V(0, 0, 0); let c = 0; const v = V(0, 0, 0); for (const [g] of parts) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const u = (v.x - cx) / H, w = (v.y - y0) / H; if (test(u, w)) { s.add(v); c++; } } } return c ? s.divideScalar(c) : null; };
  const half = (box.max.x - box.min.x) / 2 / H, J = {}, y = (f) => y0 + H * f;
  const spineZ = avg((u, w) => Math.abs(u) < 0.08 && w > 0.55 && w < 0.75)?.z ?? cz;
  J.hips = V(cx, y(0.53), spineZ); J.spine = V(cx, y(0.6), spineZ); J.chest = V(cx, y(0.69), spineZ); J.neck = V(cx, y(0.82), spineZ); J.head = V(cx, y(0.86), spineZ);
  for (const [S, sg] of [['L', 1], ['R', -1]]) {
    const tip = avg((u, w) => u * sg > half * 0.93 && w > 0.3) ?? V(cx + sg * half * H, y(0.45), cz);
    const sh = V(cx + sg * 0.105 * H, y(0.785), spineZ), wrist = sh.clone().lerp(tip, 0.84);
    J['upperArm' + S] = sh; J['foreArm' + S] = sh.clone().lerp(wrist, 0.52); J['hand' + S] = wrist; J['tip' + S] = tip;
    const foot = avg((u, w) => u * sg > 0.005 && w < 0.07) ?? V(cx + sg * 0.07 * H, y0, cz);
    const hip = V(cx + sg * 0.055 * H, y(0.5), spineZ), ankle = V(foot.x, y(0.06), foot.z - 0.035 * H);
    J['thigh' + S] = hip; J['shin' + S] = hip.clone().lerp(ankle, 0.5).add(V(0, 0, 0.01 * H)); J['foot' + S] = ankle; J['toe' + S] = V(foot.x, y(0.02), foot.z + 0.06 * H);
  }
  const map = makeSkeleton(J), bones = BONES.map((b) => map[b]);
  const segs = [['hips', J.hips, V(cx, y(0.49), spineZ), 0.1], ['spine', J.spine, J.chest, 0.1], ['chest', J.chest, V(cx, y(0.8), spineZ), 0.115], ['neck', J.neck, J.head, 0.05], ['head', J.head, V(cx, y(0.97), spineZ), 0.085]];
  for (const S of ['L', 'R']) segs.push(['upperArm' + S, J['upperArm' + S], J['foreArm' + S], 0.05], ['foreArm' + S, J['foreArm' + S], J['hand' + S], 0.042], ['hand' + S, J['hand' + S], J['tip' + S], 0.04], ['thigh' + S, J['thigh' + S], J['shin' + S], 0.075], ['shin' + S, J['shin' + S], J['foot' + S], 0.055], ['foot' + S, J['foot' + S], J['toe' + S], 0.05]);
  const group = new THREE.Group(); group.add(map.hips); group.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(bones), v = V(0, 0, 0);
  for (const [g, mat] of parts) {
    const p = g.attributes.position, I = new Uint16Array(p.count * 4), W = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const u = (v.x - cx) / H, w = [];
      for (const [n, a, b, r] of segs) {
        const s = n.at(-1);
        if ((s === 'L' && u < -0.012) || (s === 'R' && u > 0.012)) continue;
        w.push([BONES.indexOf(n), 1 / (Math.pow(segDist(v, a, b) / (r * H), 5) + 1e-4)]);
      }
      w.sort((a, b) => b[1] - a[1]); w.length = Math.min(4, w.length);
      const sum = w.reduce((s, x) => s + x[1], 0);
      w.forEach(([b, k], j) => { I[i * 4 + j] = b; W[i * 4 + j] = k / sum; });
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
    const m = new THREE.SkinnedMesh(g, mat); m.frustumCulled = false; group.add(m); m.bind(skel, new THREE.Matrix4());
  }
  return { root: group, map };
}

const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const rot = (ax, a) => Q().setFromAxisAngle(ax, a);

/** Процедурная анимация: бег, стрейф, прыжок, стрельба, покой, падение. */
export class Animator {
  constructor(root, map) {
    this.map = map; this.items = {}; this.phase = 0; this.w = { run: 0, air: 0, aim: 0, back: 0, dead: 0, side: 0 };
    root.updateMatrixWorld(true);
    const inv = root.getWorldQuaternion(Q()).invert(), wp = (b) => root.worldToLocal(b.getWorldPosition(V(0, 0, 0)));
    for (const [n, b] of Object.entries(map)) {
      if (!b) continue;
      const P = b.parent.getWorldQuaternion(Q()).premultiply(inv);
      this.items[n] = { bone: b, rest: b.quaternion.clone(), P, Pi: P.clone().invert(), pos: b.position.clone() };
    }
    // опускаем руки из T- или A-позы, отдельно плечо и предплечье
    this.base = {};
    for (const S of ['L', 'R']) {
      const a = wp(map['upperArm' + S]), e = wp(map['foreArm' + S]), h = map['hand' + S] ? wp(map['hand' + S]) : e.clone().multiplyScalar(2).sub(a), sg = S === 'L' ? 1 : -1;
      const up = Q().setFromUnitVectors(e.clone().sub(a).normalize(), V(sg * 0.2, -1, 0).normalize());
      const lowRest = h.clone().sub(e).normalize().applyQuaternion(up);
      const low = Q().setFromUnitVectors(lowRest, V(sg * 0.06, -1, 0.06).normalize());
      this.base[S] = { up, low, upi: up.clone().invert() };
    }
    const l = (n) => (map[n] ? wp(map[n]) : V(0, 0, 0));
    this.leg = Math.max(0.01, l('thighL').distanceTo(l('shinL')) * 2);
    this.hipsScale = map.hips.parent.getWorldScale(V(0, 0, 0)).divide(root.getWorldScale(V(0, 0, 0))).x || 1;
  }

  set(n, q) { const i = this.items[n]; if (i) i.bone.quaternion.copy(i.Pi).multiply(q).multiply(i.P).multiply(i.rest); }

  arm(S, swing, elbow, out = 0, twist = 0) {
    const b = this.base[S], sg = S === 'L' ? 1 : -1;
    const up = rot(X, -swing).multiply(rot(Z, sg * out)).multiply(b.up);
    this.set('upperArm' + S, up);
    // предплечье: желаемый поворот задан для опущенной руки, переводим его в систему покоя
    const want = rot(Y, sg * twist).multiply(rot(X, -elbow)).multiply(b.low);
    this.set('foreArm' + S, b.upi.clone().multiply(want).multiply(b.up));
  }

  update(dt, s) {
    const w = this.w, to = (k, v, r = 10) => { w[k] += (v - w[k]) * (1 - Math.exp(-r * dt)); };
    to('run', s.speed > 0.4 && !s.air ? Math.min(1, s.speed / 9) : 0); to('air', s.air ? 1 : 0, 14); to('aim', s.aim ? 1 : 0, 16); to('back', s.forward < -0.1 ? 1 : 0); to('dead', s.dead ? 1 : 0, 5); to('side', s.side, 8);
    const sprint = Math.max(0, Math.min(1, (s.speed - 10) / 6));
    this.phase += dt * (s.speed > 0.4 ? 6 + s.speed * 0.62 : 0) * (w.back > 0.5 ? -1 : 1);
    const t = s.time, p = this.phase, r = w.run * (1 - w.air), i = 1 - w.run, br = Math.sin(t * 1.9);
    const lerp = THREE.MathUtils.lerp, amp = 0.72 + sprint * 0.28;
    this.set('hips', rot(Y, Math.sin(p) * 0.13 * r - w.side * 0.45 * r).multiply(rot(Z, Math.cos(p) * 0.05 * r)));
    this.set('spine', rot(X, (0.14 + sprint * 0.16) * r + 0.03 * i + 0.1 * w.air).multiply(rot(Y, w.side * 0.22 * r)));
    this.set('chest', rot(Y, -Math.sin(p) * 0.2 * r + w.side * 0.23 * r - 0.28 * w.aim).multiply(rot(X, 0.06 * r + br * 0.014 * i)));
    this.set('neck', rot(X, -0.09 * r)); this.set('head', rot(X, -(0.1 + sprint * 0.1) * r).multiply(rot(Y, 0.26 * w.aim + Math.sin(t * 0.43) * 0.1 * i)));
    for (const [S, o] of [['L', 0], ['R', Math.PI]]) {
      const c = Math.sin(p + o), k = Math.cos(p + o), sg = S === 'L' ? 1 : -1;
      // c>0: нога впереди; колено сгибается при выносе вперёд (k>0)
      const thigh = c * amp + 0.2, knee = 0.25 + Math.max(0, k) * (1.35 + sprint * 0.35) + Math.max(0, -c) * 0.25;
      const airT = S === 'L' ? 0.95 : 0.25, airK = S === 'L' ? 1.5 : 0.85;
      this.set('thigh' + S, rot(X, -(thigh * r + airT * w.air + 0.04 * i)).multiply(rot(Z, sg * (0.05 * i + 0.03))));
      this.set('shin' + S, rot(X, knee * r + airK * w.air + 0.07 * i));
      this.set('foot' + S, rot(X, (Math.max(0, -c) * 0.55 - 0.12 * Math.max(0, c)) * r + 0.45 * w.air - 0.03 * i));
      const swing = -c * 0.75 * r + 0.06 * i * br * 0.4 + 0.5 * w.air, elbow = (1.35 + 0.25 * -c) * r + 0.28 * i + 0.8 * w.air;
      if (S === 'R') this.arm('R', lerp(swing, 1.36 + (s.pitch || 0), w.aim), lerp(elbow, 0.16 + (s.recoil || 0) * 0.35, w.aim), lerp(0.08 + 0.25 * w.air, -0.05, w.aim));
      else this.arm('L', lerp(swing, 1.02 + (s.pitch || 0), w.aim), lerp(elbow, 0.62, w.aim), lerp(0.08 + 0.35 * w.air, -0.42, w.aim), -0.3 * w.aim);
    }
    const h = this.items.hips;
    const bob = (Math.abs(Math.cos(p)) * 0.07 - 0.085) * r - 0.012 * i * (1 + br) ;
    h.bone.position.copy(h.pos).add(V(0, (bob * this.leg) / this.hipsScale, 0).applyQuaternion(h.Pi));
    return Math.sin(p);
  }
}
