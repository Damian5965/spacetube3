// Физика тел: ragdoll (точки и связи), оторванные конечности, брошенное оружие, пятна на стенах.
// Тяготение направлено наружу, к стенке трубы; в пробоины тела вылетают и уходят в космос.
import * as THREE from 'three'
import { R, locate, radial, tangent, point, surfaceQuat, clamp, rand, wrap } from './path.js'; import { inHole } from './level.js'; import { actor } from './gfx.js'; import { bladeHit } from './sectors3.js'
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), v = V(), v2 = V(), v3 = V(), v4 = V(), rd = V(), q = Q(), q2 = Q(), q3 = Q(), m4 = new THREE.Matrix4(), O = {}, ONE = V().set(1, 1, 1)
const G0 = 15, basis = (up, side, o) => { const y = v2.copy(up).normalize(), z = v3.crossVectors(side, y).normalize(), x = v4.crossVectors(y, z); return o.setFromRotationMatrix(m4.makeBasis(x, y, z)) }
const wq = (o, out) => { o.matrixWorld.decompose(v4, out, v3); return out }
// --- скелеты ---
const human = (B) => ({
  nodes: [['pel', B.pel, 0.15], ['chest', B.chest, 0.16], ['neck', B.neck, 0.1], ['top', B.head, 0.12, 0.17], ...['L', 'R'].flatMap((s) => [['sh' + s, B['arm' + s], 0.09], ['el' + s, B['fore' + s], 0.07], ['ha' + s, B['hand' + s], 0.07], ['hip' + s, B['thigh' + s], 0.11], ['kn' + s, B['shin' + s], 0.09], ['an' + s, B['foot' + s], 0.09]])],
  sticks: 'pel-chest chest-neck neck-top chest-shL chest-shR shL-shR neck-shL neck-shR pel-hipL pel-hipR hipL-hipR chest-hipL chest-hipR shL-hipL shR-hipR shL-hipR shR-hipL shL-elL elL-haL shR-elR elR-haR hipL-knL knL-anL hipR-knR knR-anR pel-neck'.split(' ').map((x) => x.split('-')),
  min: [['shL', 'haL', 0.4], ['shR', 'haR', 0.4], ['hipL', 'anL', 0.42], ['hipR', 'anR', 0.42], ['chest', 'top', 0.72], ['chest', 'knL', 0.55], ['chest', 'knR', 0.55], ['haL', 'hipL', 0.12, 1], ['haR', 'hipR', 0.12, 1], ['knL', 'knR', 0.16, 1], ['anL', 'anR', 0.16, 1], ['elL', 'pel', 0.2, 1], ['elR', 'pel', 0.2, 1]],
  root: B.pel, spine: B.spine, chest: B.chest, hips: ['pel', 'chest', 'hipR', 'hipL'], top: ['chest', 'neck', 'shR', 'shL'],
  limbs: [[B.neck, 'neck', 'top', 'c'], ...['L', 'R'].flatMap((s) => [[B['arm' + s], 'sh' + s, 'el' + s, 'c'], [B['fore' + s], 'el' + s, 'ha' + s, B['arm' + s]], [B['thigh' + s], 'hip' + s, 'kn' + s, 'h'], [B['shin' + s], 'kn' + s, 'an' + s, B['thigh' + s]]])],
  pole: [['hipL', 'knL', 'anL', 1], ['hipR', 'knR', 'anR', 1], ['shL', 'elL', 'haL', -1], ['shR', 'elR', 'haR', -1]],
  seg: [['head', B.neck, B.head, 0.16, 0.2], ['torso', B.pel, B.neck, 0.24], ...['L', 'R'].flatMap((s) => [['arm' + s, B['arm' + s], B['fore' + s], 0.1], ['arm' + s, B['fore' + s], B['hand' + s], 0.11], ['leg' + s, B['thigh' + s], B['shin' + s], 0.12], ['leg' + s, B['shin' + s], B['foot' + s], 0.12]])],
  cut: { head: [[B.head, ['top']]], ...Object.fromEntries(['L', 'R'].flatMap((s) => [['arm' + s, [[B['arm' + s], ['el' + s, 'ha' + s]], [B['fore' + s], ['ha' + s]]]], ['leg' + s, [[B['thigh' + s], ['kn' + s, 'an' + s]], [B['shin' + s], ['an' + s]]]]])) },
})
const LR = (f) => Object.fromEntries(['L', 'R'].flatMap((s) => Object.entries(f(s)).map(([k, x]) => [k + s, x])))
export const DEFS = {
  trooper: human({ pel: 'DEF-hips', chest: 'DEF-spine003', neck: 'DEF-neck', head: 'DEF-head', spine: ['DEF-spine001', 'DEF-spine002'], ...LR((s) => ({ arm: 'DEF-upper_arm' + s, fore: 'DEF-forearm' + s, hand: 'DEF-hand' + s, thigh: 'DEF-thigh' + s, shin: 'DEF-shin' + s, foot: 'DEF-foot' + s })) }),
  monster: human({ pel: 'CATRigHub001_01', chest: 'CATRigHub002_017', neck: 'CATRigSpine11_041', head: 'CATRigHub003_043', spine: ['CATRigSpine1_012', 'CATRigSpine2_013', 'CATRigSpine3_014', 'CATRigSpine4_015', 'CATRigSpine5_016'], armL: 'CATRigLLArm1_019', foreL: 'CATRigLLArm21_020', handL: 'CATRigLLArmPalm_023', armR: 'CATRigRArm1_065', foreR: 'CATRigRArm21_066', handR: 'CATRigRArmPalm_069', thighL: 'CATRigLLeg1_02', shinL: 'CATRigLLeg2_03', footL: 'CATRigLLegAnkle_04', thighR: 'CATRigRLeg1_07', shinR: 'CATRigRLeg2_08', footR: 'CATRigRLegAnkle_09' }),
}
/** Локальные преобразования костей: снимок и возврат. */
export class Pose { constructor(list) { this.o = list; this.p = list.map(() => V()); this.q = list.map(() => Q()) } save() { this.o.forEach((b, i) => { this.p[i].copy(b.position); this.q[i].copy(b.quaternion) }); return this } load() { this.o.forEach((b, i) => { b.position.copy(this.p[i]); b.quaternion.copy(this.q[i]) }) } mix(k) { this.o.forEach((b, i) => { b.position.lerpVectors(this.p[i], b.position, k); b.quaternion.slerpQuaternions(this.q[i], q.copy(b.quaternion), k) }) } }

class Body {
  constructor(G, s) { this.G = G; this.s = s; this.n = []; this.k = []; this.mn = []; this.t = 0; this.still = 0; this.sleep = false; this.life = 11; this.out = false; this.fr = 0.3; this.bleed = 0 }
  node(p, r, vel) { const x = { p: p.clone(), o: p.clone(), v: vel.clone(), r, s: this.s, on: true }; this.n.push(x); return x }
  link(a, b, w = 1) { this.k.push({ a, b, l: a.p.distanceTo(b.p), w }) }
  step(dt) {
    const N = this.n, L = this.G.level; let mv = 0, hit = 0, hp = null
    for (const x of N) {
      if (!x.on) continue; locate(x.p, x.s, O); x.s = O.s; radial(O.s, O.a, rd); x.o.copy(x.p); const hole = O.h < 1.8 && inHole(O.s, O.a, -0.7)
      if (this.out) { x.v.addScaledVector(rd, 2.5 * dt) } else { x.v.addScaledVector(rd, (G0 + (hole ? 22 : 0)) * dt); const w = L.wind?.(O.s) ?? 0; if (w) x.v.addScaledVector(tangent(O.s, v), -w * 2.2 * dt) } x.v.multiplyScalar(1 - 0.25 * dt); const sp = x.v.length(); if (sp > 26) x.v.multiplyScalar(26 / sp)
      x.p.addScaledVector(x.v, dt)
    }
    for (let it = 0; it < 7; it++) {
      for (const c of this.k) { if (!c.a.on || !c.b.on) continue; v.subVectors(c.b.p, c.a.p); const d = v.length() || 1e-4; v.multiplyScalar((d - c.l) / d * 0.5 * c.w); c.a.p.add(v); c.b.p.sub(v) }
      for (const c of this.mn) { if (!c.a.on || !c.b.on) continue; v.subVectors(c.b.p, c.a.p); const d = v.length() || 1e-4; if (d >= c.l) continue; v.multiplyScalar((d - c.l) / d * 0.4); c.a.p.add(v); c.b.p.sub(v) }
      if (it % 3 === 0) this.shape?.(dt)
      if (it % 2 === 0 && !this.out) for (const x of N) {
        if (!x.on) continue; locate(x.p, x.s, O); if (O.h > 1.4) continue; if (inHole(O.s, O.a, x.r * 0.5)) { if (O.h < -1.2 && x === N[0]) { this.out = true; this.life = this.t + 7; this.onOut?.() } continue } if (O.h < -0.7) continue
        const f = Math.min(0.3, L.floor(O.s, O.a)) + x.r; radial(O.s, O.a, rd); if (O.h < f) { const vn = x.v.dot(rd); if (it === 0 && vn > hit) { hit = vn; hp = x } x.p.addScaledVector(rd, O.h - f); v.subVectors(x.p, x.o); v.addScaledVector(rd, -v.dot(rd)); x.p.addScaledVector(v, -this.fr) }
        for (const c of L.colliders) if (Math.abs(c.s - O.s) < 1.6 && O.h < c.h) { const ds = O.s - c.s, dc = wrap(O.a - c.a) * R, d = Math.hypot(ds, dc), m = c.r * 0.75 + x.r; if (d < m && d > 0.01) { point(c.s + ds * m / d, c.a + dc * m / d / R, O.h, v); x.p.lerp(v, 0.5) } }
      }
    }
    for (const x of N) if (x.on) { x.v.subVectors(x.p, x.o).divideScalar(dt); mv = Math.max(mv, x.v.lengthSq()) }
    if (hp && hit > 3.2) this.thud?.(hit, hp.p); return mv
  }
  update(dt) {
    this.t += dt; if (this.sleep) return; const n = clamp(Math.ceil(dt / 0.0112), 1, 5), h = dt / n; let mv = 0; if (dt > 1e-5) for (let i = 0; i < n; i++) mv = this.step(h)
    if (mv < 0.14 && !this.alive) { if ((this.still += dt) > 0.5) this.sleep = true } else this.still = 0; this.pose()
  }
  kick(p, vel, r = 0.7) { let any = false; for (const x of this.n) { if (!x.on) continue; const d = x.p.distanceTo(p); if (d < r) { x.v.addScaledVector(vel, 1 - d / r * 0.6); any = true } } if (any) { this.sleep = false; this.still = 0 } return any }
  speed() { return this.n[0].v.length() }
}
/** Тряпичное тело на костях врага. Живое (alive) напрягает мышцы и пытается встать. */
class Rag extends Body {
  constructor(G, f, { vel = V(), spin, alive = false, at } = {}) {
    super(G, f.s); this.f = f; this.alive = alive; f.root.updateMatrixWorld(true); const D = (this.D = f.def), N = (this.N = {}); this.life = 12; this.fr = 0.22; const own = tangent(f.s, V()).multiplyScalar(f.vs ?? 0), e = radial(f.s, f.a + Math.PI / 2, V()); own.addScaledVector(e, f.vc ?? 0)
    for (const [k, b, r, up] of D.nodes) { const o = f.bn[b], p = o.getWorldPosition(V()); if (up) { f.bn[D.root].getWorldPosition(v2); const d = v.copy(p).sub(f.bn[D.chest ?? D.root].getWorldPosition(v3)).normalize(); p.addScaledVector(d, up) } N[k] = this.node(p, r * (D.k?.(f) ?? 1), v.copy(own).add(vel)); N[k].on = !f.lost?.has(k) }
    const c = N[D.nodes[0][0]].p; if (spin) for (const x of this.n) x.v.add(v.copy(x.p).sub(c).cross(spin).negate()); if (at) this.kick(at, v.copy(vel).multiplyScalar(0.6).clone(), 0.55)
    for (const [a, b] of D.sticks) this.link(N[a], N[b]); for (const [a, b, l, abs] of D.min) { const p = N[a], r = N[b]; let L = l; if (!abs) { const mid = D.sticks.filter((s) => s.includes(a) || s.includes(b)); const via = D.via?.[a + b] ?? this.path(a, b); L = l * via; void mid } this.mn.push({ a: p, b: r, l: L }) }
    // опорные повороты
    const fr = (o) => basis(v.copy(N[o[1]].p).sub(N[o[0]].p).clone(), V().copy(N[o[3]].p).sub(N[o[2]].p), Q()); this.h0 = fr(D.hips).invert(); this.c0 = D.top ? fr(D.top).invert() : null; this.fr0 = fr; const W = (b) => ({ o: f.bn[b], q: wq(f.bn[b], Q()), pre: Q() })
    this.root = W(D.root); this.sp = (D.spine ?? []).map(W); this.ch = D.chest ? W(D.chest) : null; this.lb = D.limbs.map(([b, a, c2, par]) => { const w = W(b); w.a = N[a]; w.b = N[c2]; w.d = V().copy(w.b.p).sub(w.a.p).normalize(); w.par = par; w.name = b; w.D = Q(); return w }); this.by = Object.fromEntries(this.lb.map((x) => [x.name, x]))
    this.off = V().copy(f.bn[D.root].getWorldPosition(v)).sub(N[D.nodes[0][0]].p).applyQuaternion(q.copy(fr(D.hips)).invert()); this.gt = 0; this.ph = rand(9)
  }
  path(a, b) { const S = this.D.sticks, d = { [a]: 0 }, Z = [a]; while (Z.length) { const x = Z.shift(); for (const [p, r] of S) { const y = p === x ? r : r === x ? p : null; if (y && d[y] == null) { d[y] = d[x] + this.N[x].p.distanceTo(this.N[y].p); Z.push(y) } } } return d[b] ?? 0.3 }
  shape(dt) { // сгибы в правильную сторону и мышцы живого
    const N = this.N, D = this.D; if (D.pole) { const h = D.hips, up = v2.copy(N.chest.p).sub(N.pel.p), fw = V().copy(N[h[3]].p).sub(N[h[2]].p).cross(up).normalize(); for (const [a, b, c, sg] of D.pole) { if (!N[c].on || !N[b].on) continue; v.copy(N[a].p).add(N[c].p).multiplyScalar(0.5); const k = v3.copy(N[b].p).sub(v).dot(fw) * sg; if (k < 0.015) { const e = (0.015 - k) * 0.3 * sg; N[b].p.addScaledVector(fw, e); N[a].p.addScaledVector(fw, -e / 2); N[c].p.addScaledVector(fw, -e / 2) } } }
    if (this.alive && !this.out) { const t = this.t * 7 + this.ph, k = Math.min(1, this.t * 2) * 0.012; for (let i = 4; i < this.n.length; i++) { const x = this.n[i]; if (x.on) x.p.add(v.set(Math.sin(t + i * 1.7), Math.sin(t * 1.3 + i * 2.9), Math.cos(t * 0.9 + i)).multiplyScalar(k * (this.writhe ?? 0.35))) } }
  }
  pose() {
    const f = this.f, D = this.D, N = this.N, H = this.fr0(D.hips), dh = Q().copy(H).multiply(this.h0), dc = this.c0 && N[D.top[1]].on ? Q().copy(this.fr0(D.top)).multiply(this.c0) : dh
    const put = (w, dq) => { const o = w.o; wq(o.parent, q2).invert(); o.quaternion.copy(q2).multiply(q3.copy(dq).multiply(w.q)); o.updateMatrix(); o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix) }
    const r = this.root.o; v.copy(this.off).applyQuaternion(H).add(N[D.nodes[0][0]].p); r.position.copy(r.parent.worldToLocal(v)); put(this.root, dh); const path = (o) => { const P = []; for (let p = o.parent; p && p !== r; p = p.parent) P.unshift(p); for (const p of P) { p.updateMatrix(); p.matrixWorld.multiplyMatrices(p.parent.matrixWorld, p.matrix) } }
    this.sp.forEach((w, i) => { path(w.o); put(w, q.slerpQuaternions(dh, dc, (i + 1) / (this.sp.length + 1)).clone()) }); if (this.ch) { path(this.ch.o); put(this.ch, dc) }
    for (const w of this.lb) { const base = w.par === 'c' ? dc : w.par === 'h' ? dh : this.by[w.par].D; if (!w.b.on || !w.a.on) { w.D.copy(base); continue } path(w.o); v.copy(w.d).applyQuaternion(base); v2.copy(w.b.p).sub(w.a.p).normalize(); w.D.setFromUnitVectors(v, v2).multiply(base); put(w, w.D) }
    if (f.eye) { f.eye.visible = this.alive }
  }
  thud(k, p) { const G = this.G; if (G.t - (this.th ?? -1) < 0.18) return; this.th = G.t; const near = p.distanceTo(G.player.mid); if (near < 26) { const vol = clamp(k / 12, 0.15, 0.8) / (1 + near * 0.07); G.audio.any('land', 3, vol, 0.12, { rate: this.f.type === 'monster' ? 0.72 : 1.15 }); if (this.f.type !== 'monster') G.audio.any('block', 3, vol * 0.35, 0.2, { rate: 0.5 }) } if (this.f.type === 'monster') G.bodies.splat(p, 0.5 + k * 0.05); else if (k > 6) G.fx.spark(p, 0xffb060, 5) }
  onOut() { const f = this.f; if (f.hp > 0) { this.G.hud.pop('ЗА БОРТ!'); f.score *= 1.5; f.hp = 0; f.die({ kind: 'space' }) } }
  end() { this.G.scene.remove(this.f.root); this.f.root.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.dispose() }) }
}
/** Жёсткий обломок на трёх точках: рука, нога, голова, пушка. */
class Limb extends Body {
  constructor(G, m, a, b, r, vel, s, o = {}) {
    super(G, s); this.m = m; this.life = 9; this.fr = 0.35; Object.assign(this, o); m.updateMatrixWorld(true); const ax = v.copy(b).sub(a); if (ax.length() < 0.12) ax.set(0.1, 0.16, 0.05); const e = a.clone().add(ax), sd = V().set(ax.y, -ax.z, ax.x).cross(ax).normalize().multiplyScalar(Math.max(0.08, ax.length() * 0.45)); const A = this.node(a, r, vel), B = this.node(e, r, vel), C = this.node(a.clone().addScaledVector(ax, 0.5).add(sd), r, vel); const w = V().set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(o.spin ?? 9); for (const x of [B, C]) x.v.add(v.copy(x.p).sub(a).cross(w)); this.link(A, B); this.link(B, C); this.link(A, C); this.f0 = this.fq().invert(); this.q0 = m.quaternion.clone(); this.p0 = m.position.clone().sub(a)
    G.scene.add(m)
  }
  fq() { const [a, b, c] = this.n; return basis(V().copy(b.p).sub(a.p), V().copy(c.p).sub(a.p), Q()) }
  pose() { q.copy(this.fq()).multiply(this.f0); this.m.quaternion.copy(q).multiply(this.q0); this.m.position.copy(this.p0).applyQuaternion(q).add(this.n[0].p) }
  thud(k, p) { const G = this.G; if (G.t - (this.th ?? -1) < 0.25) return; this.th = G.t; const d = p.distanceTo(G.player.mid); if (d < 20) G.audio.any(this.wet ? 'land' : 'block', 3, clamp(k / 16, 0.08, 0.4) / (1 + d * 0.08), 0.2, { rate: this.wet ? 0.8 : 0.65 }); if (this.wet && this.t < 3) G.bodies.splat(p, rand(0.25, 0.6)) }
  end() { this.G.scene.remove(this.m); this.m.traverse((o) => { if (o.userData.bake) o.geometry.dispose() }) }
}
// --- вырезка конечности из кожи в текущей позе ---
const CUT = new Map()
function region(mesh, joint) { // треугольники, чьи вершины держатся за кости ниже joint
  const key = mesh.geometry.uuid + joint.name; if (CUT.has(key)) return CUT.get(key); const S = mesh.skeleton.bones, ok = new Set(); joint.traverse((o) => { const i = S.indexOf(o); if (i >= 0) ok.add(i) }); const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, I = g.index, F = new Uint8Array(si.count); for (let i = 0; i < si.count; i++) { let w = 0, all = 0; for (let j = 0; j < 4; j++) { const x = sw.getComponent(i, j); all += x; if (ok.has(si.getComponent(i, j))) w += x } F[i] = w > all * 0.5 ? 1 : 0 }
  const map = new Map(), vs = [], ix = []; for (let i = 0; i < I.count; i += 3) { const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (F[t[0]] + F[t[1]] + F[t[2]] < 2) continue; for (const x of t) { if (!map.has(x)) { map.set(x, vs.length); vs.push(x) } ix.push(map.get(x)) } } const r = { vs, ix }; CUT.set(key, r); return r
}
export function bake(f, joint, u) {
  const g = new THREE.Group(), o = joint.getWorldPosition(V()); g.position.copy(o); f.model.traverse((m) => {
    if (!m.isSkinnedMesh) return; const { vs, ix } = region(m, joint); if (!ix.length) return; const P = new Float32Array(vs.length * 3), U = new Float32Array(vs.length * 2), uv = m.geometry.attributes.uv, src = m.geometry.attributes.position; vs.forEach((i, k) => { v.fromBufferAttribute(src, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld).sub(o); P.set([v.x, v.y, v.z], k * 3); if (uv) U.set([uv.getX(i), uv.getY(i)], k * 2) })
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.BufferAttribute(U, 2)); b.setIndex(ix); b.computeVertexNormals(); const mt = m.material.clone(); mt.side = THREE.DoubleSide; const x = new THREE.Mesh(b, actor(mt, u, 0.8)); x.castShadow = true; x.userData.bake = true; g.add(x)
  })
  joint.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh && m.visible) { const x = new THREE.Mesh(m.geometry, m.material); m.matrixWorld.decompose(x.position, x.quaternion, x.scale); x.position.sub(o); g.add(x) } }); return g
}
export class Bodies {
  constructor(G) {
    this.G = G; this.l = []; const N = (this.NS = 220), S = (this.sp = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: this.blot(), color: 0x7a0a08, transparent: true, depthWrite: false, roughness: 0.18, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), N)); S.frustumCulled = false; S.count = N; S.renderOrder = 2; m4.makeScale(0, 0, 0); for (let i = 0; i < N; i++) S.setMatrixAt(i, m4); this.si = 0; G.scene.add(S)
    this.meat = new THREE.MeshStandardMaterial({ color: 0x6a0a08, roughness: 0.22, metalness: 0.05 }); this.wire = new THREE.MeshStandardMaterial({ color: 0x1a1a1e, metalness: 0.9, roughness: 0.4, emissive: 0xff5a18, emissiveIntensity: 0.9 }); this.ball = new THREE.IcosahedronGeometry(1, 2); const p = this.ball.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.86 + 0.2 * Math.sin(v.x * 9 + v.y * 5) * Math.cos(v.z * 8)); p.setXYZ(i, v.x, v.y, v.z) } this.ball.computeVertexNormals()
  }
  blot() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; const b = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }; b(64, 64, 25); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 18 + ((i * 37) % 40); b(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, Math.max(1.2, 9 - r * 0.13)) } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t }
  splat(p, k) { locate(p, this.G.player.s, O); if (O.h > 1.2 || O.h < -0.3 || inHole(O.s, O.a, 0.1)) return; const f = this.G.level.floor(O.s, O.a); surfaceQuat(O.s, O.a, q); q.multiply(q2.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, rand(6.28)))); m4.compose(point(O.s, O.a, f + 0.035, v), q, v2.set(k * rand(0.8, 1.3), k, 1)); this.sp.setMatrixAt(this.si++ % this.NS, m4); this.sp.instanceMatrix.needsUpdate = true }
  rag(f, o) { const r = new Rag(this.G, f, o); this.l.push(r); let n = 0; for (let i = this.l.length - 1; i >= 0; i--) { const b = this.l[i]; if (b.f && !b.alive && ++n > 7) b.life = Math.min(b.life, b.t + 0.01) } return r }
  limb(m, a, b, r, vel, s, o) { const x = new Limb(this.G, m, a, b, r, vel, s, o); this.l.push(x); let n = 0; for (let i = this.l.length - 1; i >= 0; i--) if (this.l[i].m && !this.l[i].keep && ++n > 26) this.l[i].life = Math.min(this.l[i].life, this.l[i].t); return x }
  clear() { for (const b of this.l) b.end(); this.l = []; m4.makeScale(0, 0, 0); for (let i = 0; i < this.NS; i++) this.sp.setMatrixAt(i, m4); this.sp.instanceMatrix.needsUpdate = true }
  poke(p, vel) { for (const b of this.l) if (!b.alive && !b.out && b.kick(p, v2.copy(vel).multiplyScalar(0.05).clone(), 0.45)) return b }
  blast(p, r, k) { for (const b of this.l) { if (b.n[0].p.distanceTo(p) > r + 1.5) continue; for (const x of b.n) { if (!x.on) continue; v.copy(x.p).sub(p); const d = v.length(); if (d < r) x.v.addScaledVector(v.normalize(), k * (1 - d / r)) } b.sleep = false; b.still = 0 } }
  /** Оторвать часть тела врага. at: 0 — у корня, 1 — по локоть или колено. */
  sever(f, zone, vel, low = 0) {
    const G = this.G, wet = f.type === 'monster'; f.root.updateMatrixWorld(true); f.lost ??= new Set(); f.gone ??= new Set(); if (f.gone.has(zone)) return null; f.gone.add(zone); const u = { hit: { value: 0 }, in: { value: 1 } }; let m, a, b, r, joint
    if (f.leg) { const i = +zone.slice(3), L = f.leg[i]; if (!L || !L.u.visible) return null; joint = L.u; a = L.u.getWorldPosition(V()); b = L.foot.getWorldPosition(V()); const g = L.u.clone(true); m = new THREE.Group(); m.position.copy(a); L.u.getWorldQuaternion(g.quaternion); L.u.getWorldScale(g.scale); g.position.set(0, 0, 0); m.add(g); L.u.visible = false; r = f.T.scale * 1.1; f.lost.add('kn' + i).add('ft' + i) }
    else { const opt = f.def.cut[zone]; if (!opt) return null; const [bn, dead] = opt[Math.min(low, opt.length - 1)]; joint = f.bn[bn]; a = joint.getWorldPosition(V()); const last = f.bn[f.def.nodes.find((x) => x[0] === dead.at(-1))[1]]; b = zone === 'head' ? a.clone().add(v.copy(a).sub(f.bn[f.def.root].getWorldPosition(v2)).normalize().multiplyScalar(0.22)) : last.getWorldPosition(V()); m = bake(f, joint, u); r = zone === 'head' ? 0.13 : 0.08; for (const d of dead) f.lost.add(d); joint.scale.setScalar(1e-4); (f.cut ??= []).push(joint); joint.updateMatrixWorld(true) }
    const k = f.leg ? f.T.scale * 0.8 : zone === 'head' ? 0.075 : zone.startsWith('leg') ? 0.085 : 0.06, mt = wet ? this.meat : this.wire, cap = (par, wp) => { const c = new THREE.Mesh(this.ball, mt); par.add(c); par.updateWorldMatrix(true, false); par.getWorldScale(v); c.scale.setScalar(k / v.x); c.position.copy(par.worldToLocal(wp.clone())); return c }; cap(m, a); cap(joint.parent, a)
    const x = this.limb(m, a, b, r, V().copy(vel).add(v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(1.6)), f.s, { wet, u, bleed: 1.1 }); if (f.rag) for (const d of f.lost) if (f.rag.N[d]) f.rag.N[d].on = false; (f.wounds ??= []).push({ o: joint, t: 1.8 }); this.gush(a, vel, wet, 1); G.audio.any(wet ? 'land' : 'block', 3, 0.7, 0.15, { rate: wet ? 0.6 : 0.8 }); if (wet) G.audio.any('hurt', 2, 0.35, 0.1, { rate: 0.55 }); else G.audio.zap(3)
    return x
  }
  gush(p, d, wet, k) { const F = this.G.fx, n = v3.copy(d).normalize().clone(); if (wet) { F.burst(p, 16 * k, 0x9a0c08, 5, 0.2, 0.7, 0.8, n, 0.8); for (let i = 0; i < 4 * k; i++) F.smoke(p, v.copy(n).multiplyScalar(rand(1, 3)).add(v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1))), 0x4a0605, 0.22, 0.7, 0.6, 2.4) } else { F.streaks(p, 14 * k, 0xffa040, 8, n, 0.8, 6, 0.013, 0.5); F.flash(p, 0xff8030, 9, 12) } }
  update(dt) {
    const G = this.G; for (let i = this.l.length - 1; i >= 0; i--) {
      const b = this.l[i], near = Math.abs(b.n[0].s - G.player.s) < 60; if (near) b.update(dt); else b.t += dt; const o = b.m ?? b.f.root; if (o) o.visible = near; if (b.alive) continue; if (b.f && b.f.u.hit.value > 0) { b.f.u.hit.value = Math.max(0, b.f.u.hit.value - dt * 7); if (b.f.type === 'monster') for (const m of b.f.mats) m.emissive.setRGB(b.f.u.hit.value * 0.6, 0, 0); else if (b.f.leg) for (const m of b.f.mats) m.emissiveIntensity = Math.max(0.25, m.emissiveIntensity - dt * 4) }
      if (b.bleed > 0 && !b.sleep) { b.bleed -= dt; if (Math.random() < 0.6) { if (b.wet) G.fx.burst(b.n[0].p, 2, 0x8a0c08, 1.2, 0.13, 0.5, 0.7); else G.fx.p(b.n[0].p, v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 0xff9030, 0.18, 0.3, 2) } }
      if (b.tick?.(dt) === false) { b.end(); this.l.splice(i, 1); continue }
      if (b.f?.wounds) for (const w of b.f.wounds) if ((w.t -= dt) > 0 && Math.random() < 0.5) { w.o.getWorldPosition(v3); if (b.f.type === 'monster') G.fx.burst(v3, 2, 0x8a0c08, 2.2, 0.15, 0.5, 0.7); else G.fx.p(v3, v.set(rand(-2, 2), rand(-2, 2), rand(-2, 2)), 0x80c0ff, 0.2, 0.2, 2) }
      if (b.t > b.life && !b.keep) { const u = b.u ?? b.f?.u; if (u && u.in.value > 0) u.in.value = Math.max(0, u.in.value - dt * 1.1); else { b.end(); this.l.splice(i, 1) } }
    }
  }
}
void ONE; void bladeHit
const LN = [['BLUpperLeg_6', 'BLLowerLeg_4', 'BLFoot_2'], ['BRUpperLeg_13', 'BRLowerLeg_11', 'BRFoot_9'], ['LFUpperLeg_20', 'LFLowerLeg_18', 'LFFoot_16'], ['RFUpperLeg_27', 'RFLowerLeg_25', 'RFFoot_23']]
export const ROBOT_LEGS = LN
{
  const n = [['pel', 'Pelvis_38', 2.6], ...LN.flatMap((l, i) => [['hp' + i, l[0], 1.1], ['kn' + i, l[1], 0.9], ['ft' + i, l[2], 1]]), ['top', 'Head_33', 2.4, 0]], box = ['pel', 'top', 'hp0', 'hp1', 'hp2', 'hp3'], st = []; box.forEach((a, i) => box.slice(i + 1).forEach((b) => st.push([a, b]))); for (let i = 0; i < 4; i++) st.push(['hp' + i, 'kn' + i], ['kn' + i, 'ft' + i])
  DEFS.robot = { nodes: n, sticks: st, k: (f) => f.T.scale, min: [0, 1, 2, 3].flatMap((i) => [['hp' + i, 'ft' + i, 0.5], ['pel', 'kn' + i, 0.75]]), root: 'Pelvis_38', hips: ['pel', 'top', 'hp1', 'hp0'], limbs: LN.flatMap((l, i) => [[l[0], 'hp' + i, 'kn' + i, 'h'], [l[1], 'kn' + i, 'ft' + i, l[0]]]),
    seg: [['head', 'Neck_35', 'Head_33', 2.6, 0], ['torso', 'Pelvis_38', 'Spine1_37', 2], ...LN.flatMap((l, i) => [['leg' + i, l[0], l[1], 1.1], ['leg' + i, l[1], l[2], 1.2]])] }
}
