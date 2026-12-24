// Реакции врагов на попадания: зоны тела, пружинящие кости, спотыкание, потеря оружия, падение и подъём, расчленение.
// Здесь же штурмовик-синтетик: гуманоид с винтовкой.
import * as THREE from 'three'
import * as SK from 'three/addons/utils/SkeletonUtils.js'
import { A } from './assets.js'; import { R, ZONE, point, surfaceQuat, radial, tangent, locate, wrap, clamp, damp, rand } from './path.js'; import { inHole, SECTORS } from './level.js'; import { DEFS, Pose, ROBOT_LEGS } from './ragdoll.js'; import { actor, refl } from './gfx.js'; import { skinOf, weapon } from './foes3.js'
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), v = V(), v2 = V(), v3 = V(), q = Q(), q2 = Q(), q3 = Q(), Y = new THREE.Vector3(0, 1, 0), O = {}, C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k)
const Zone = { head: 'В ГОЛОВУ', armL: 'В РУКУ', armR: 'В РУКУ', legL: 'В НОГУ', legR: 'В НОГУ', gun: 'В ОРУЖИЕ' }
export const TROOPER = { trooper: { sk: 'trooper', hp: 105, r: 0.98, h: 1.0, speed: 5.4, near: 4.5, far: 14, score: 150, dmg: 9 } }
/** Винтовка из простых форм. Ствол смотрит вдоль +Z. */
let RG = null
export function rifle(col = 0xff4a20, k = 1) {
  RG ??= { b: new THREE.BoxGeometry(1, 1, 1), c: new THREE.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2), m: new THREE.MeshStandardMaterial({ color: 0x5a5c62, metalness: 0.9, roughness: 0.36, map: A.tex.metal, envMapIntensity: 1.5 }), d: new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.7, roughness: 0.5 }) }
  const g = new THREE.Group(), gl = new THREE.MeshBasicMaterial({ color: C(col, 1.8) }), add = (geo, m, x, y, z, sx, sy, sz) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; g.add(o); return o }
  add(RG.b, RG.m, 0, 0.05, 0.12, 0.055, 0.1, 0.42); add(RG.b, RG.d, 0, 0.115, 0.1, 0.03, 0.03, 0.3); add(RG.b, RG.d, 0, -0.05, 0, 0.035, 0.13, 0.05); add(RG.b, RG.d, 0, -0.06, 0.2, 0.034, 0.15, 0.065).rotation.x = 0.25; add(RG.b, RG.m, 0, 0.03, -0.2, 0.04, 0.085, 0.24); add(RG.c, RG.m, 0, 0.06, 0.44, 0.02, 0.02, 0.26); add(RG.c, RG.d, 0, 0.06, 0.58, 0.029, 0.029, 0.08); add(RG.b, gl, 0.029, 0.065, 0.14, 0.004, 0.02, 0.26); add(RG.b, gl, -0.029, 0.065, 0.14, 0.004, 0.02, 0.26); const z = new THREE.Object3D(); z.position.set(0, 0.06, 0.64); g.add(z); g.userData.mz = z; g.scale.setScalar(k); return g
}
let AR = null
const plates = () => (AR ??= { chest: new THREE.SphereGeometry(1, 20, 12, 0, 6.29, 0, 1.75), pad: new THREE.SphereGeometry(1, 16, 8, 0, 6.29, 0, 1.45), helm: new THREE.SphereGeometry(1, 24, 14, 0, 6.29, 0, 1.9), vis: new THREE.CylinderGeometry(1, 0.94, 1, 24, 1, true, -1.15, 2.3), box: new THREE.BoxGeometry(1, 1, 1) })
export const react = {
  /** Привязать описание тела: зоны, пружины, снимок позы. Вызывается в конце конструктора. */
  body(kind) {
    this.def = DEFS[kind]; if (!this.def) return; this.bn = {}; const list = []; this.model.traverse((o) => { this.bn[o.name] = o; if (kind === 'robot' ? !o.isMesh : o.isBone) list.push(o) }); this.bones = new Pose(list).save(); this.clean = new Pose(list.filter((o) => o.isBone)).save(); this.acc = {}; this.sw = {}; this.stag = 0; this.imp = V(); this.impT = 0; this.gone = new Set(); this.blend = 0
    if (this.leg) this.leg.forEach((L, i) => { L.foot = this.bn[ROBOT_LEGS[i][2]]; L.hurt = 0 })
    if (kind === 'robot') { this.pel = this.bn.Pelvis_38; this.pq = this.pel.quaternion.clone(); if (['spider', 'heavy'].includes(this.type)) { const S = this.T.scale, g = (this.gun = rifle(this.T.eye, S * 14)); g.position.set(S * 3.4, S * 8.6, S * 0.6); this.root.add(g); this.root.updateMatrixWorld(true); this.head.attach(g); this.armed = true } }
  },
  gunSeg() { if (!this.armed || !this.gun) return null; const a = this.gun.getWorldPosition(V()); return [a, this.gun.userData.mz.getWorldPosition(V())] },
  segs() { const D = this.def, k = D.k?.(this) ?? 1, S = []; for (const [z, a, b, r, up] of D.seg) { if (this.gone.has(z)) continue; const p = this.bn[a].getWorldPosition(V()), e = this.bn[b].getWorldPosition(V()); if (up) e.addScaledVector(v.copy(e).sub(p).normalize(), up); S.push([z, p, e, r * k]) } const g = this.gunSeg(); if (g) S.push(['gun', g[0], g[1], this.T.sk ? 0.1 : 0.22]); return S },
  /** Ближайшая к лучу часть тела. */
  near(o, d) { let best = 9, r = null; for (const [z, a, b, rad] of this.segs()) for (let i = 0; i <= 4; i++) { v.lerpVectors(a, b, i / 4); v2.copy(v).sub(o); const al = v2.dot(d), m = Math.sqrt(Math.max(0, v2.lengthSq() - al * al)) - rad; if (m < best) { best = m; r = { z, p: v.clone(), d: m } } } return r },
  aimAt(o, d) { const r = this.near(o, d); return r ? r.p : this.pos.clone() },
  zoneAt(at, dir) { const d = v3.copy(dir).normalize().clone(), r = this.near(at, d); return r && r.d < 0.35 ? r.z : 'torso' },
  mul(z) { return z === 'head' ? (this.T.sk ? 2.4 : 1.6) : z === 'torso' ? 1 : z === 'gun' ? 0.45 : 0.75 },
  /** Качнуть кость: ось вращения поперёк пули. */
  swing(b, dir, k) { const s = (this.sw[b] ??= { ax: V(), a: 0, w: 0 }); radial(this.s, this.a, v).negate(); s.ax.copy(v).cross(dir).normalize(); s.w += k },
  struck(z, d, dir, kind, at) {
    const G = this.G, T = this.type, big = kind === 'boom', acc = (this.acc[z] = (this.acc[z] ?? 0) + d), H = this.max, n = dir ? v3.copy(dir).normalize().clone() : v3.copy(this.pos).sub(at).normalize().clone(), B = this.def, heavy = T === 'heavy' || T === 'boss'; this.accT = 1.3
    if (big) { if (!heavy && d > H * 0.18) this.knock(n.multiplyScalar(7).addScaledVector(radial(this.s, this.a, v), -4.5).clone(), 1.3); return }
    if (B.chest) { const k = clamp(d * 0.35, 2, 9); if (z === 'head') this.swing(B.limbs[0][0], n, k * 1.6); else if (z === 'torso' || z === 'gun') { this.swing(B.chest, n, k); this.swing(B.root, n, k * 0.35) } else if (z.startsWith('arm')) { this.swing(B.cut[z][0][0], n, k * 2.6); this.swing(B.chest, n, k * 0.6) } else this.swing(B.cut[z][0][0], n, -k * 2.2) } else { this.swing('tilt', n, clamp(d * 0.12, 0.5, 3) / (heavy ? 3 : 1)); if (z.startsWith('leg')) this.leg[+z.slice(3)].hurt = 1 }
    // дробь: заряд, прилетевший разом, сбивает с ног
    if (kind === 'scatter') { this.imp.addScaledVector(n, 1); this.impT = 0.14; const L = this.imp.length(); if (L > (heavy ? 8.5 : T === 'runner' ? 2 : 4.4)) { const w = this.imp.clone().normalize().multiplyScalar(heavy ? 5 : 7 + L * 0.45).addScaledVector(radial(this.s, this.a, v), heavy ? -1.5 : -3.6); this.imp.set(0, 0, 0); return this.knock(w, heavy ? 0.9 : 1.2, at) } }
    if (kind === 'rail' && z !== 'torso' && z !== 'gun' && z !== 'head') return this.tear(z, n.clone().multiplyScalar(9))
    if (kind === 'arc') { this.stag = Math.max(this.stag, 0.22) }
    if (z === 'gun' && acc > H * 0.1 || (z === 'armR' && acc > H * 0.17)) this.drop(n)
    if (z.startsWith('arm') && acc > H * 0.42) return this.tear(z, n.clone().multiplyScalar(5), 1)
    if (z.startsWith('leg')) {
      if (B.chest) { if (acc > H * 0.62) return this.tear(z, n.clone().multiplyScalar(4), 1); if (acc > H * 0.2) { this.acc[z] = acc; if (Math.hypot(this.vs, this.vc) > 3 && !(this.trip > 0)) { this.trip = 3; G.hud.pop('СПОТКНУЛСЯ'); tangent(this.s, v).multiplyScalar(this.vs * 0.35).addScaledVector(radial(this.s, this.a + Math.PI / 2, v2), this.vc * 0.35).addScaledVector(radial(this.s, this.a, v2), -1.2); this.knock(v.clone(), 0.75, at, true) } else this.stag = Math.max(this.stag, 0.7) } }
      else if (T !== 'boss' && acc > H * 0.24) return this.tear(z, n.clone().multiplyScalar(5))
    } else if (z === 'torso' && d > H * 0.12) this.stag = Math.max(this.stag, 0.25)
  },
  /** Сбить с ног: тело уходит в физику и встаёт, если есть чем. */
  knock(vel, t = 1, at, trip) { if (!this.def || this.hp <= 0 || this.T.hp > 1000) return; if (this.rag) { for (const x of this.rag.n) x.v.addScaledVector(vel, 0.4); this.downT = Math.max(this.downT, this.rag.t + 0.5); return } const ax = radial(this.s, this.a, V()).negate(), f = tangent(this.s, V()).multiplyScalar(Math.cos(this.yaw)).addScaledVector(radial(this.s, this.a + Math.PI / 2, v), Math.sin(this.yaw)), spin = trip ? ax.clone().cross(f).multiplyScalar(5) : ax.cross(v.copy(vel).normalize()).multiplyScalar(rand(2, 5)).clone(); this.blend = 0; this.rag = this.G.bodies.rag(this, { vel, spin, alive: true, at }); this.downT = t; if (!trip) this.G.stats.downs = (this.G.stats.downs ?? 0) + 1; if (this.slab) this.slabOff(vel); this.las?.removeFromParent(); if (this.T.sk && !trip && Math.random() < 0.5) this.drop(vel) },
  tear(z, vel, low = 0) {
    const G = this.G; if (this.gone.has(z) || this.T.hp > 1000) return; if (z === 'gun' || z === 'torso') return; if (z === 'armR' && this.armed) this.drop(vel); if (!G.bodies.sever(this, z, vel, low)) return; G.hud.pop(z === 'head' ? 'ГОЛОВА ПРОЧЬ' : z.startsWith('arm') ? 'РУКА ОТОРВАНА' : 'НОГА ОТОРВАНА'); G.stats.limbs = (G.stats.limbs ?? 0) + 1; G.gainFocus(6)
    if (this.hp <= 0) return; if (z === 'head') { this.hp = 0; return this.die({ z, dir: vel, kind: 'cut' }) }
    if (z.startsWith('leg')) { if (this.def.chest) { this.mortal = true; this.knock(v.copy(vel).multiplyScalar(0.3).clone(), 99); if (this.rag) { this.rag.writhe = 1; this.rag.alive = true } } else { const n = this.leg.filter((L) => !L.u.visible).length; this.lame = n; if (n > 2) { this.hp = 0; this.die({ z, dir: vel, kind: 'cut' }) } else if (n === 2) this.knock(v.copy(vel).multiplyScalar(0.4).clone(), 0.8) } }
  },
  drop(dir) {
    if (!this.armed || !this.gun) return; const G = this.G, g = this.gun; this.armed = false; g.updateWorldMatrix(true, true); const m = new THREE.Group(), c = g.clone(true); g.getWorldPosition(m.position); g.getWorldQuaternion(c.quaternion); g.getWorldScale(c.scale); c.position.set(0, 0, 0); m.add(c); g.visible = false; const e = g.children.find((x) => x.isObject3D && !x.isMesh).getWorldPosition(V()); const L = G.bodies.limb(m, m.position.clone(), e, 0.05, v.copy(dir).normalize().multiplyScalar(3.5).addScaledVector(radial(this.s, this.a, v2), -3.5).clone(), this.s, { life: 16, spin: 14 }); this.lost2 = L; this.seekT = 0.9
    L.tick = () => { const P = G.player; if (L.t > 0.8 && !P.gone && L.n[0].p.distanceTo(P.root.position) < 1.1) { P.energy = Math.min(100, P.energy + 14); G.audio.pick(); G.hud.pop('+14 ЭНЕРГИИ'); return false } if (L.take) return false }
    G.hud.pop(this.T.sk ? 'ОБЕЗОРУЖЕН' : 'ОРУДИЕ СБИТО'); G.audio.any('block', 3, 0.6, 0.1, { rate: 0.8 }); G.gainFocus(5)
  },
  /** Общая часть кадра: физика, подъём, затухание реакций. Возвращает true, если разум пока выключен. */
  bodyTick(dt) {
    const G = this.G; if ((this.impT -= dt) < 0) this.imp.set(0, 0, 0); if ((this.accT -= dt) < 0) for (const k in this.acc) this.acc[k] *= Math.exp(-0.5 * dt); if (this.trip > 0) this.trip -= dt
    if (this.mortal) { this.hp -= this.max * 0.3 * dt; if (this.hp <= 0) { this.die({ kind: 'bleed' }); return true } }
    if (this.rag) {
      const r = this.rag, p = r.n[0]; this.pos.copy(p.p); locate(p.p, p.s, O); this.s = O.s; this.a = O.a; this.cd = Math.max(this.cd, 0.5); if (r.out) return true
      if (r.t > this.downT && !this.mortal && (r.speed() < 1.4 || r.t > this.downT + 1.6)) { if (inHole(O.s, O.a, 0.1)) { if (r.t > this.downT + 3) { this.hp = 0; this.die({ kind: 'bleed' }) } return true } this.rise() } return true
    }
    if (this.stag > 0) this.stag -= dt; if (this.blend > 0) this.blend -= dt / 0.95; return false
  },
  rise() { // запоминаем позу лёжа и плавно собираемся в стойку
    const r = this.rag, D = this.def, hp = this.bn[D.root], w = hp.getWorldPosition(V()), wqt = hp.getWorldQuaternion(Q()); this.G.bodies.l.splice(this.G.bodies.l.indexOf(r), 1); this.rag = null; v.copy(r.n[D.chest ? 3 : 0].p).sub(r.n[0].p); if (v.lengthSq() > 0.01) { tangent(this.s, v2); radial(this.s, this.a + Math.PI / 2, v3); const y = Math.atan2(v.dot(v3), v.dot(v2)); if (D.chest) this.yaw = wrap(y) } this.vs = this.vc = 0; this.h = this.G.level.floor(this.s, this.a) * 0.6; const x = SECTORS[this.sec]; this.s = clamp(this.s, x.s0 + ZONE + 1.5, x.s1 - 2.5); this.place(); this.root.updateMatrixWorld(true)
    hp.position.copy(hp.parent.worldToLocal(w)); hp.quaternion.copy(hp.parent.getWorldQuaternion(q).invert()).multiply(wqt); this.down = new Pose(this.bones.o).save(); this.bones.load(); if (this.eye) this.eye.visible = !this.T.sk; this.blend = 1; this.stag = 0; this.cd = Math.max(this.cd, 1.1); this.audioRise?.()
  },
  /** После анимации: пружины, хромота, сборка из падения, обрезанные кости. */
  post(dt) {
    if (!this.def || this.rag) return; const rot = (b, ax, ang) => { b.parent.getWorldQuaternion(q2); q.setFromAxisAngle(ax, ang); q3.copy(q2).invert().multiply(q).multiply(q2); b.quaternion.premultiply(q3) }
    if (!this.def.chest) { this.pel.quaternion.copy(this.pq); this.leg.forEach((L) => { if (L.hurt > 0) { L.hurt = Math.max(0, L.hurt - dt * 1.8); L.u.quaternion.multiply(q.setFromAxisAngle(L.ax, -Math.sin(L.hurt * 3.1) * 0.5)) } }); if (this.lame) { this.model.position.y -= this.T.scale * (this.lame > 1 ? 2.6 : 0.9); let sx = 0, sz = 0; for (const L of this.leg) if (!L.u.visible) { sx += L.sx; sz += L.sz } this.pel.quaternion.premultiply(q.setFromAxisAngle(v.set(sz, 0, -sx).normalize(), 0.16 * this.lame + Math.sin(this.step * 2) * 0.05)) } }
    for (const k in this.sw) { const s = this.sw[k]; s.w += (-s.a * 150 - s.w * 14) * dt; s.a = clamp(s.a + s.w * dt, -1.1, 1.1); if (Math.abs(s.a) > 0.002) rot(k === 'tilt' ? this.pel : this.bn[k], s.ax, s.a) }
    if (this.blend > 0 && this.down) { const k = clamp(1 - this.blend, 0, 1); this.down.mix(k * k * (3 - 2 * k)) } if (this.cut) for (const b of this.cut) b.scale.setScalar(1e-4)
  },
  /** Гибель с физикой. */
  fall({ z, dir, kind, d = 0, at } = {}) {
    const G = this.G, T = this.type, wet = T === 'monster', boom = kind === 'boom', n = dir ? v3.copy(dir).normalize().clone() : at ? v3.copy(this.pos).sub(at).normalize().clone() : V().set(0, 0, 0), up = radial(this.s, this.a, V()).negate(), vel = n.clone().multiplyScalar(boom ? 9 : kind === 'scatter' ? 8 : kind === 'rail' ? 11 : kind === 'cut' || kind === 'bleed' ? 0.6 : 3).addScaledVector(up, boom ? 5 : kind === 'scatter' ? 2.8 : 0.6); if (this.armed) this.drop(n.lengthSq() ? n : up)
    if (this.rag) { this.rag.alive = false; if (kind !== 'bleed') for (const x of this.rag.n) x.v.addScaledVector(vel, 0.6) } else if (kind !== 'space') this.rag = G.bodies.rag(this, { vel, spin: up.clone().cross(n).multiplyScalar(rand(1, 4)), at }); else return; const r = this.rag; r.life = r.t + 11; r.sleep = false; if (kind === 'space') return
    const Zs = this.leg ? ['leg0', 'leg1', 'leg2', 'leg3'] : ['head', 'armL', 'armR', 'legL', 'legR'], cut = (x, k, low) => { if (!this.gone.has(x) && this.gone.size < 4) { G.stats.limbs = (G.stats.limbs ?? 0) + 1; G.bodies.sever(this, x, v.copy(n).multiplyScalar(k).addScaledVector(up, rand(1, 4)).add(v2.set(rand(-3, 3), rand(-3, 3), rand(-3, 3))).clone(), low) } }
    if (boom || kind === 'hole') { for (const x of Zs) if (Math.random() < 0.72) cut(x, 6, Math.random() < 0.4 ? 1 : 0); G.hud.pop('НА КУСКИ') } else if (kind === 'rail') { cut(Zs.includes(z) ? z : Zs[Math.random() * Zs.length | 0], 9, 0); if (z === 'torso') cut(Zs[Math.random() * Zs.length | 0], 6, 1) } else if (kind === 'scatter') { cut(Zs.includes(z) ? z : Zs[Math.random() * Zs.length | 0], 7, 1); if (Math.random() < 0.45) cut(Zs[Math.random() * Zs.length | 0], 6, 0) } else if (Zs.includes(z) && kind !== 'cut' && Math.random() < 0.6) cut(z, 5, 1)
    G.bodies.gush(this.pos, n, wet, boom ? 3 : 1.4); if (wet) G.bodies.splat(this.pos, 1.3); if (boom) G.fx.explode(this.pos, 0.7, wet ? 0xa02418 : 0xff7a28); else if (!wet) { G.fx.spark(this.pos, 0x80c8ff, 10); G.audio.zap(1) }
    if (T === 'heavy' || T === 'boss') { const k = T === 'boss' ? 3 : 1.1; G.fx.explode(this.pos, k, 0xff7a28); G.audio.explode(k) }
  },
  // --- штурмовик ---
  buildTrooper(env, th) {
    const K = skinOf(this.type, th), g = A.gltf.trooper, o = (this.model = SK.clone(g.scene)); this.mats = []; const M = {}; o.traverse((x) => { if (!x.isMesh) return; x.castShadow = true; x.frustumCulled = false; const j = /Joint/.test(x.material.name), m = new THREE.MeshStandardMaterial({ color: j ? 0x101114 : K.body, metalness: j ? 0.55 : 0.92, roughness: j ? 0.55 : 0.36, envMap: env, envMapIntensity: 1.5 }); this.mats.push(refl(actor(m, this.u, 0.8), 0.15)); x.material = m }); this.root.add(o); this.root.updateMatrixWorld(true); const b = {}; o.traverse((x) => (b[x.name] = x))
    const arm = new THREE.MeshStandardMaterial({ color: K.arm, metalness: 0.75, roughness: 0.42, map: A.tex.metal, normalMap: A.tex.metal_n, envMap: env, envMapIntensity: 1.6 }), trim = new THREE.MeshStandardMaterial({ color: K.trim, metalness: 0.75, roughness: 0.45, envMap: env, envMapIntensity: 1.3, emissive: K.em ? K.trim : 0, emissiveIntensity: K.em ?? 0 }); for (const m of [arm, trim]) actor(m, this.u, 0.8); this.visM = new THREE.MeshBasicMaterial({ color: C(K.vis, 1.8) }); M.arm = arm
    const G = plates(), put = (bone, geo, m, y, z, sx, sy, sz, rx = 0, x = 0) => { const p = new THREE.Mesh(geo, m), B = b[bone], w = B.getWorldPosition(V()); p.position.copy(this.root.worldToLocal(w)).add(v.set(x, y, z)); p.scale.set(sx, sy, sz); p.rotation.x = rx; p.castShadow = true; this.root.add(p); p.updateMatrixWorld(true); B.attach(p); return p }
    put('DEF-head', G.helm, arm, 0.115, 0.012, 0.128, 0.142, 0.15); put('DEF-head', G.vis, this.visM, 0.085, 0.022, 0.127, 0.034, 0.138); put('DEF-head', G.box, trim, 0.262, 0, 0.022, 0.03, 0.18); put('DEF-spine003', G.box, arm, 0.05, -0.15, 0.26, 0.32, 0.12); put('DEF-spine003', G.box, trim, 0.09, -0.215, 0.16, 0.05, 0.02); put('DEF-spine003', G.chest, arm, 0.0, 0.045, 0.2, 0.17, 0.135, 0.5)
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; const p = put('DEF-upper_arm' + s, G.pad, trim, 0.0, 0, 0.1, 0.1, 0.105, 0, k * 0.02); p.rotateZ(-k * 0.55); put('DEF-shin' + s, G.box, arm, -0.05, 0.05, 0.1, 0.16, 0.05, -0.05); put('DEF-forearm' + s, G.box, trim, 0, 0.0, 0.075, 0.075, 0.075) }
    if (this.type === 'pyro') { for (const s of [-1, 1]) { put('DEF-spine003', new THREE.CapsuleGeometry(1, 2.2, 4, 12), trim, 0.02, -0.27, 0.085, 0.12, 0.085, 0, s * 0.1) } put('DEF-spine003', G.box, this.visM, 0.2, -0.27, 0.3, 0.02, 0.03); put('DEF-spine003', G.chest, arm, 0, 0.05, 0.25, 0.2, 0.17, 0.5); for (const s of ['L', 'R']) put('DEF-upper_arm' + s, G.pad, arm, 0.03, 0, 0.15, 0.13, 0.15, 0, (s === 'L' ? 1 : -1) * 0.04) }
    if (this.type === 'phantom') for (const [y, z] of [[0.3, 0.02], [0.36, -0.06]]) put('DEF-head', G.box, trim, y, z, 0.016, 0.16, 0.12, -0.5)
    if (this.type === 'sniper') { put('DEF-spine003', G.box, arm, -0.18, -0.12, 0.42, 0.7, 0.03, 0.12); put('DEF-head', G.pad, arm, 0.1, -0.02, 0.17, 0.19, 0.19) }
    if (this.type === 'shield') this.slabUp(env)
    this.mx = new THREE.AnimationMixer(o); this.ac = {}; const legs = /thigh|shin|foot|toe|hips|root/; for (const c of g.animations) for (const [k, f] of [['', (t) => !legs.test(t.name)], ['L', (t) => legs.test(t.name)]]) { const a = this.mx.clipAction(new THREE.AnimationClip(c.name + k + '_', c.duration, c.tracks.filter(f))); a.play(); a.setEffectiveWeight(0); this.ac[c.name + k] = a } for (const k of ['shoot', 'pick', 'pickL', 'punch', 'punchL', 'reload', 'slash', 'slashL', 'cast']) { this.ac[k].setLoop(THREE.LoopOnce); this.ac[k].clampWhenFinished = true } this.mw = {}
    // оружие ставим в руку, пока модель целится прямо вперёд
    this.ac.aim.setEffectiveWeight(1); this.ac.aimL.setEffectiveWeight(1); this.mx.update(0); this.root.updateMatrixWorld(true); const gun = (this.gun = typeof K.gun === 'string' ? weapon(K.gun, rifle) : rifle(K.gun)), h = b['DEF-handR']; h.getWorldPosition(v); this.root.worldToLocal(v); b['DEF-forearmR'].getWorldPosition(v2); this.root.worldToLocal(v2); gun.position.copy(v).addScaledVector(v3.copy(v).sub(v2).normalize(), 0.075); gun.position.y -= 0.01; this.root.add(gun); gun.updateMatrixWorld(true); h.attach(gun); this.armed = true; this.ac.aim.setEffectiveWeight(0); this.ac.aimL.setEffectiveWeight(0); this.off = 0; this.pit = 0; this.look = Math.PI; this.crT = 0
  },
  trooper(dt, ds, arc, dist) {
    const G = this.G, P = G.player, w = {}, d = Math.hypot(ds, arc) || 1, T = this.T; let up = 'idle', legs = 'idleL', ws = 0, wc = 0, want = Math.atan2(arc, ds), aim = 0, sp = 0; const down = this.blend > 0.15, st = this.stag > 0
    if (!this.awake) { const k = Math.sin(this.t * 0.35 + this.home); ws = Math.max(0, k) * 1.3; want = this.home % 2 < 1 ? 0 : Math.PI; ws *= Math.cos(want); up = 'aim'; if (Math.abs(this.vs) < 0.2) want = this.look }
    else if (down) { up = 'crouch'; legs = 'crouchL'; this.look = this.yaw }
    else if (P.gone) up = 'idle'
    else if (!this.armed) { // без оружия: бежит подбирать, иначе в рукопашную
      this.seekT -= dt; const L = this.lost2, ok = L && !L.take && L.t < L.life && !L.out && !this.gone.has('armR') && G.bodies.l.includes(L); const gs = ok ? L.n[0].s - this.s : 0; let ga = 0; if (ok) { locate(L.n[0].p, L.n[0].s, O); ga = wrap(O.a - this.a) * (R - 0.5) } const gd = Math.hypot(gs, ga)
      if (this.pickT > 0) { this.pickT -= dt; up = 'pick'; legs = 'pickL'; want = this.look; if (this.pickT < 0.45 && ok) { L.take = true; this.armed = true; this.gun.visible = true; this.lost2 = null; G.audio.servo() } }
      else if (this.seekT > 0) { up = 'hit'; ws = -Math.sign(ds) * 1.5 }
      else if (ok && gd < 13 && gd < d + 5) { if (gd < 0.8) { this.pickT = 0.95; this.ac.pick.reset(); this.ac.pickL.reset(); this.ac.pick.timeScale = this.ac.pickL.timeScale = 1.6; this.vs = this.vc = 0 } else { ws = gs / gd * T.speed * 1.15; wc = ga / gd * T.speed * 1.15; want = Math.atan2(wc, ws); up = 'sprint' } }
      else if (this.pn > 0) { this.pn -= dt; up = 'punch'; legs = 'punchL'; if (this.pn < 0.36 && !this.pd) { this.pd = true; if (dist < 2) { P.hurt(14, this.pos); G.audio.any('land', 3, 0.6) } } }
      else if (dist < 1.6) { this.pn = 0.72; this.pd = false; this.ac.punch.reset(); this.ac.punchL.reset(); this.ac.punch.timeScale = this.ac.punchL.timeScale = 1.5 } else { ws = ds / d * T.speed * 1.2; wc = arc / d * T.speed * 1.2; up = 'sprint' }
    } else if (this['f_' + this.type]) { const r = this['f_' + this.type](dt, ds, arc, dist, d); ws = r.ws; wc = r.wc; up = r.up; aim = r.aim; if (r.legs) legs = r.legs; if (st && this.slab) ws *= 0.4
    } else { // бой: держит дистанцию, стреляет очередями, иногда приседает
      aim = 1; up = 'aim'; this.crT -= dt; if (this.crT < -4) this.crT = Math.random() < 0.45 ? rand(1.2, 2.2) : -1; const cr = this.crT > 0 && d > 6; if (d > T.far) { ws = ds / d * T.speed; wc = arc / d * T.speed } else if (d < T.near) { ws = -ds / d * T.speed * 0.6; wc = this.strafe * 2 } else if (!cr) { wc = this.strafe * T.speed * 0.5; ws = Math.sin(this.t * 0.8) * 1.6 } if (cr) legs = 'crouchL'; if (Math.sin(this.t * 0.9 + this.home) > 0.985) this.strafe *= -1
      this.cd -= dt; if (this.cd < 0 && d < 28 && !st) { this.burst ??= 4; this.fire(23, this.gone.has('armL') ? 0.09 : 0.04, 0xff5a20); G.audio.foe(); this.ac.shoot.reset(); this.ac.shoot.timeScale = 2; this.shT = 0.13; this.swing(this.def.chest, tangent(this.s, v2).multiplyScalar(-Math.sign(ds)).clone(), 0.5); this.cd = 0.13; if (--this.burst <= 0) { this.burst = null; this.cd = rand(1.3, 2.4) } }
    }
    if (st) { ws *= 0.12; wc *= 0.12; aim *= 0.4; if (this.stag > 0.3) legs = 'crouchL' } this.move(dt, ws, wc, st ? 5 : 8); sp = Math.hypot(this.vs, this.vc); this.look = wrap(this.look + wrap(want - this.look) * damp(8, dt)); let back = false
    if (sp > 0.5 && !['pickL', 'punchL', 'crouchL', 'slashL'].includes(legs)) { const md = wrap(Math.atan2(this.vc, this.vs) - this.look); back = Math.abs(md) > 1.75; const o = clamp(back ? wrap(md + Math.PI) : md, -1.1, 1.1); this.off += (o - this.off) * damp(9, dt); legs = sp > 5.6 ? 'sprintL' : sp > 2.4 ? 'jogL' : 'walkL' } else this.off *= 1 - damp(9, dt)
    this.yaw = wrap(this.look + this.off); if (this.slab) { this.slab.rotation.y = this.off; this.slabU.value *= Math.exp(-8 * dt) } this.shT = (this.shT ?? 0) - dt; if (this.shT > 0 && this.armed) up = 'shoot'; w[up] = 1; w[legs] = 1; const s = back ? -1 : 1; this.ac.jogL.timeScale = s * clamp(sp / 4.6, 0.7, 1.4); this.ac.walkL.timeScale = s * clamp(sp / 1.5, 0.6, 1.8); this.ac.sprintL.timeScale = clamp(sp / 6.4, 0.8, 1.2)
    for (const k in this.ac) { this.mw[k] = (this.mw[k] ?? 0) + ((w[k] ?? 0) - (this.mw[k] ?? 0)) * damp(['shoot', 'pick', 'punch', 'pickL', 'punchL', 'slash', 'slashL', 'cast'].includes(k) ? 24 : 10, dt); this.ac[k].setEffectiveWeight(this.mw[k] < 0.01 ? 0 : this.mw[k]) }
    if (Math.abs(ds) > 60) return; this.clean.load(); this.mx.update(dt); this.clean.save(); this.place(); this.root.updateMatrixWorld(true); radial(this.s, this.a, v).negate(); const upv = v.clone(), rot = (n, ax, ang) => { const b = this.bn[n]; b.parent.getWorldQuaternion(q2); q.setFromAxisAngle(ax, ang); b.quaternion.premultiply(q3.copy(q2).invert().multiply(q).multiply(q2)); b.updateMatrixWorld(true) }
    if (Math.abs(this.off) > 0.01) for (const n of ['DEF-spine001', 'DEF-spine002', 'DEF-spine003']) rot(n, upv, this.off / 3)
    v2.copy(P.mid).sub(this.pos); const el = Math.atan2(v2.dot(upv) - 0.35, v3.copy(v2).addScaledVector(upv, -v2.dot(upv)).length()); this.pit += ((aim ? clamp(el, -0.6, 1.1) : 0) - this.pit) * damp(9, dt); if (Math.abs(this.pit) > 0.01) { tangent(this.s, v2).multiplyScalar(Math.cos(this.look)).addScaledVector(radial(this.s, this.a + Math.PI / 2, v3), Math.sin(this.look)); const side = v2.clone().cross(upv).normalize(); for (const n of ['DEF-spine002', 'DEF-spine003']) rot(n, side, this.pit / 2) }
  },
}
void surfaceQuat; void point; void Y; void Zone
