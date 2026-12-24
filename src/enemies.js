// Враги: робот-паук, камикадзе, тяжёлый робот, дрон, мина, Пикабу-монстр и Страж реактора.
import * as THREE from 'three'
import * as SK from 'three/addons/utils/SkeletonUtils.js'
import { A, parts } from './assets.js'; import { R, S3, point, surfaceQuat, wrap, clamp, damp, rand, radial, tangent, center, axes } from './path.js'
import { TYPES2, foes2 } from './foes2.js'; import { actor } from './gfx.js'; import { react, TROOPER } from './react.js'
import { inHole, SECTORS, sectorAt, THEMES, sh } from './level.js'
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), D = Math.PI / 180
const TYPES = {
  spider: { hp: 62, scale: 0.118, r: 0.92, h: 0.96, speed: 3.6, near: 6.5, far: 13, score: 100, dmg: 11, eye: 0xff2a1a },
  runner: { hp: 22, scale: 0.07, r: 0.62, h: 0.56, speed: 7.6, near: 0, far: 0, score: 60, dmg: 26, eye: 0xffb01a },
  heavy: { hp: 260, scale: 0.19, r: 1.45, h: 1.55, speed: 2.1, near: 5, far: 17, score: 300, dmg: 15, eye: 0xff2a1a },
  drone: { hp: 42, r: 0.8, h: 3.4, speed: 4.5, near: 7, far: 14, score: 120, dmg: 10 },
  mine: { hp: 14, r: 0.9, h: 1.1, speed: 0, score: 40, dmg: 36 },
  monster: { hp: 210, r: 0.95, h: 1.45, speed: 5.4, score: 250, dmg: 24 },
  boss: { hp: 3000, scale: 0.36, r: 2.3, h: 2.7, speed: 3.2, near: 9, far: 20, score: 5000, dmg: 16, eye: 0xff2a1a },
  ...TYPES2, ...TROOPER,
}
export const SPAWNS = [ // [тип, s, угол°]
  ['spider', 30, 30], ['runner', 48, -60], ['spider', 58, 150], ['drone', 66, 0], ['mine', 72, -30], ['mine', 74, 60], ['spider', 82, -90], ['runner', 96, 20], ['runner', 97, 60], ['spider', 106, -150], ['drone', 112, 120], ['mine', 116, 170], ['mine', 126, -90], ['spider', 132, 140], ['heavy', 140, -150],
  ['spider', 170, 60], ['runner', 186, 0], ['runner', 187, 180], ['drone', 202, 90], ['spider', 208, 150], ['mine', 216, 30], ['mine', 218, -140], ['heavy', 234, -90], ['runner', 246, 120], ['runner', 247, -120], ['runner', 248, 0], ['drone', 256, 60], ['spider', 262, -60], ['spider', 276, 90], ['mine', 280, -30], ['drone', 288, -90], ['heavy', 296, 60], ['spider', 300, 180],
  ['monster', 330, -40], ['drone', 342, 90], ['spider', 354, 180], ['monster', 368, 60], ['mine', 376, 0], ['drone', 386, -90], ['drone', 392, 90], ['monster', 406, -100], ['runner', 414, 0], ['runner', 415, 120], ['runner', 416, -120], ['monster', 436, 100], ['spider', 442, -60], ['heavy', 450, 60],
  ['spider', 480, 90], ['monster', 494, 0], ['mine', 502, 60], ['spider', 510, 180], ['spider', 514, 90], ['drone', 528, 0], ['monster', 542, -120], ['monster', 548, 120], ['runner', 560, 160], ['runner', 561, -160], ['mine', 566, 0], ['heavy', 580, 0], ['drone', 588, 100], ['spider', 596, -110], ['monster', 600, 40],
].map(([t, s, a]) => [t, sh(s), a]).concat([
  // Плавильня
  ['runner', 330, 60], ['runner', 331, -60], ['turret', 340, 180], ['spider', 350, 0], ['drone', 362, 90], ['heavy', 374, -120], ['turret', 392, 60], ['runner', 398, 150], ['runner', 399, -150], ['mine', 410, 0], ['mine', 412, 120], ['spider', 420, -90], ['turret', 436, 0], ['drone', 440, 180], ['heavy', 452, 40],
  // Оранжерея
  ['spitter', 636, 0], ['mine', 644, -60], ['spitter', 660, 120], ['spitter', 664, -120], ['drone', 676, 0], ['monster', 686, 60], ['runner', 706, -30], ['runner', 707, 30], ['turret', 716, 180], ['spitter', 724, -90], ['monster', 740, 150], ['spitter', 746, 0], ['heavy', 758, -90],
  // Разлом
  ['drone', 1050, 60], ['turret', 1061, 90], ['drone', 1070, -120], ['spider', 1078, 180], ['turret', 1093, -60], ['drone', 1104, 0], ['drone', 1110, 180], ['heavy', 1116, 60], ['turret', 1133, 180], ['drone', 1142, 60], ['drone', 1156, 0], ['turret', 1172, 90], ['drone', 1176, -90], ['heavy', 1180, 180],
].map(([t, s, a]) => [t, S3(s), a])).concat([
  ['mist', [['spider', 18, 40], ['spider', 24, -120], ['monster', 30, 160], ['mine', 40, -30], ['runner', 48, 20], ['runner', 49, -40], ['drone', 60, 90], ['monster', 64, -100], ['turret', 76, 180], ['spider', 80, 30], ['mine', 90, 100], ['runner', 96, -60], ['monster', 112, 0], ['heavy', 118, 120], ['spider', 122, -150]]],
  ['aqua', [['drone', 20, 0], ['drone', 24, 120], ['spitter', 40, 160], ['mine', 48, -60], ['spider', 54, 60], ['spitter', 62, -120], ['drone', 68, 180], ['heavy', 82, 0], ['mine', 86, 140], ['spitter', 94, 60], ['drone', 98, -90], ['drone', 104, 90], ['spitter', 116, -30], ['monster', 124, 100]]],
  ['data', [['drone', 20, 40], ['drone', 22, -40], ['turret', 38, 90], ['runner', 48, 0], ['runner', 49, 120], ['runner', 50, -120], ['drone', 58, 180], ['heavy', 76, -90], ['drone', 88, 60], ['drone', 90, -60], ['turret', 96, 0], ['spider', 108, 90], ['spider', 110, -90], ['heavy', 120, 30], ['drone', 128, 180]]],
].flatMap(([id, l]) => { const o = SECTORS.find((x) => x.id === id).s0; return l.map(([t, s, a]) => [t, o + s, a]) }))
// четвёртая версия: половина пауков уступила место штурмовикам, плюс патрули
{ let n = 0; for (const x of SPAWNS) if (x[0] === 'spider' && n++ % 2 === 0) x[0] = 'trooper' }
for (const [k, l] of [[0, [[64, -20], [92, 100]]], [1, [[34, 200], [82, -20], [120, 40]]], [2, [[36, -30], [84, 200]]], [3, [[60, 20], [118, -60]]], [4, [[70, 30], [106, 10], [108, -30]]], [5, [[30, 20], [90, 190]]], [6, [[40, 170], [98, 20]]], [7, [[44, 30], [96, -80], [98, -40]]], [8, [[44, 20], [84, 170]]], [10, [[42, 20]]]]) for (const [s, a] of l) SPAWNS.push(['trooper', SECTORS[k].s0 + s, a])
const glowMat = (fx, col, k = 1) => new THREE.SpriteMaterial({ map: fx.soft, color: new THREE.Color(col).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
const LEGS = [['BL', 1, -1], ['BR', -1, -1], ['LF', 1, 1], ['RF', -1, 1]]
export class Enemy {
  constructor(G, type, s, aDeg) {
    const T = TYPES[type]; Object.assign(this, { G, type, T, s, a: wrap(aDeg * D), h: 0, hp: T.hp, max: T.hp, r: T.r, score: T.score, vs: 0, vc: 0, yaw: Math.PI, cd: rand(0.8, 2.2), t: rand(10), awake: false, state: 'idle', pos: new THREE.Vector3(), home: s, strafe: Math.random() < 0.5 ? 1 : -1, hitT: 0, st: 0, sec: SECTORS.findIndex((x) => s < x.s1), step: 0, hc: T.h, lift: 0, u: { hit: { value: 0 }, in: { value: 1 } } })
    if (!['drone', 'mine', 'node', 'heart'].includes(type)) for (let i = 1; i < 32 && inHole(s, this.a, -0.7); i++) this.a = wrap(aDeg * D + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.2)
    this.root = new THREE.Group(); const th = SECTORS[this.sec].theme, env = G.level.env[th]
    if (type === 'trooper') this.buildTrooper(env)
    else if (TYPES2[type]) this.build2(type, th, env)
    else if (T.scale) {
      const o = (this.model = A.gltf.robot.scene.clone(true)); this.b = {}; const tint = th === 'ice' ? 0x9fc6e0 : 0xffffff; o.traverse((x) => { this.b[x.name] = x; if (x.isMesh) { x.castShadow = true; x.material = x.material.clone(); x.material.envMap = env; x.material.envMapIntensity = 1.6; x.material.color.set(tint).multiplyScalar(type === 'runner' ? 1.8 : 1.35); x.material.emissive.set(T.eye); x.material.emissiveIntensity = 3.4; (this.mats ??= []).push(actor(x.material, this.u, 0.7)) } })
      o.scale.multiplyScalar(T.scale); this.root.add(o); this.leg = LEGS.map(([n, sx, sz]) => { const u = this.b[Object.keys(this.b).find((k) => k.startsWith(n + 'UpperLeg'))], l = this.b[Object.keys(this.b).find((k) => k.startsWith(n + 'LowerLeg'))]; return { u, l, q0: u.quaternion.clone(), l0: l.quaternion.clone(), sx, sz, ax: new THREE.Vector3(sz, 0, -sx).normalize() } }); this.head = this.b[Object.keys(this.b).find((k) => /^Head/.test(k))]; this.h0 = this.head.quaternion.clone()
      this.eye = new THREE.Sprite(glowMat(G.fx, T.eye, 1.5)); this.eye.scale.setScalar(T.scale * 6.5); this.eye.position.set(0, T.scale * 8.4, T.scale * 3.2); this.root.add(this.eye)
    } else if (type === 'drone' || type === 'mine') {
      const p = parts('spheres', type === 'drone' ? 'spheres1' : 'spheres2')[0], m = p.material.clone(); m.envMap = env; m.envMapIntensity = 1.6; this.mats = [actor(m, this.u)]; const b = new THREE.Mesh(p.geometry, m); b.castShadow = true; b.scale.setScalar(type === 'drone' ? 0.66 : 0.56); this.root.add(b); this.ball = b
      const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2412).multiplyScalar(1.6) }); if (type === 'mine') { const dk = G.level.mats[th].dark, c = new THREE.ConeGeometry(0.15, 0.55, 4).translate(0, 0.62, 0); for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const k = new THREE.Mesh(c, dk); k.quaternion.setFromUnitVectors(Y, v.set(...d)); b.add(k); k.scale.setScalar(1.9) } for (let i = 0; i < 3; i++) { const g = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.035, 5, 40), red); if (i) g.rotation[i > 1 ? 'x' : 'y'] = Math.PI / 2; b.add(g) } } else { const g = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), red); g.position.z = 0.78; b.add(g); if (m.emissiveMap) { m.emissive.set(0xff4020); m.emissiveIntensity = 2.2 } }
      this.eye = new THREE.Sprite(glowMat(G.fx, 0xff3020, 0.9)); this.eye.scale.setScalar(1.6); this.root.add(this.eye); this.h = T.h
    } else {
      const g = A.gltf.monster, o = (this.model = SK.clone(g.scene)); o.scale.setScalar(0.0155); o.traverse((x) => { if (x.isMesh) { x.castShadow = true; x.frustumCulled = false; x.material = x.material.clone(); x.material.envMap = env; x.material.envMapIntensity = 2.2; x.material.color.setScalar(1.7); (this.mats ??= []).push(actor(x.material, this.u, 0.9)) } }); this.root.add(o); this.mx = new THREE.AnimationMixer(o); this.ac = {}
      const legs = /Leg|Hub001/; for (const c of g.animations) { const own = c.name.startsWith('legs'); const cl = own ? c : new THREE.AnimationClip(c.name + 'U', c.duration, c.tracks.filter((t) => !legs.test(t.name))); this.ac[c.name] = this.mx.clipAction(cl); if (!own) { const lg = new THREE.AnimationClip(c.name + 'L', c.duration, c.tracks.filter((t) => legs.test(t.name))); this.ac[c.name + 'L'] = this.mx.clipAction(lg) } } for (const k in this.ac) { this.ac[k].play(); this.ac[k].setEffectiveWeight(0) } for (const k of ['reveal', 'revealL']) { this.ac[k].setLoop(THREE.LoopOnce); this.ac[k].clampWhenFinished = true } this.mw = {}; this.ac.idle.time = this.ac.idleL.time = rand(8)
    }
    this.place(); this.root.updateMatrixWorld(true); this.body(T.scale ? 'robot' : type); G.scene.add(this.root)
  }
  place() { point(this.s, this.a, this.h, this.root.position); surfaceQuat(this.s, this.a, q); this.root.quaternion.copy(q).multiply(q2.setFromAxisAngle(Y, -this.yaw)); radial(this.s, this.a, v).negate(); this.pos.copy(this.root.position).addScaledVector(v, ['drone', 'mine', 'node', 'heart'].includes(this.type) ? 0 : this.hc) }
  hurt(d, at, dir, kind) {
    if (this.hp <= 0) return; const G = this.G; if ((this.type === 'boss' && G.bossShield) || this.shielded) { G.fx.spark(at, 0x60c0ff, 6); G.audio.block(); return 'block' } if (!this.awake) this.wake(true)
    let z = null; if (this.def) { z = dir ? this.zoneAt(at, dir) : 'torso'; d *= this.mul(z); if (z === 'head') { G.hud.pop('В ГОЛОВУ', 1); G.gainFocus(1.5) } }
    this.hp -= d; this.hitT = 1; G.audio.hit(); if (this.type === 'monster') { G.fx.burst(at, 7, 0xa01010, 4, 0.16, 0.5, 0.9); this.vs *= 0.8; if (!this.cower && this.hp < this.max * 0.45 && this.hp > 0) { this.cower = true; this.state = 'cower'; this.st = 1.6; G.audio.moan() } } else G.fx.spark(at, 0xffc070, 6)
    if (this.def && this.hp > 0) this.struck(z, d, dir, kind, at)
    if (this.hp <= 0 && !this.dead) this.die({ z, dir, kind, d, at })
  }
  wake(chain) { this.awake = true; if (this.type === 'monster') { this.state = 'reveal'; this.st = 0.9; this.ac.reveal.reset().play(); this.ac.revealL.reset().play(); this.G.audio.scream() } if (chain) for (const x of this.G.foes) if (x !== this && !x.awake && Math.abs(x.s - this.s) < 9 && x.type !== 'mine' && x.type !== 'monster') x.wake() }
  die(info = {}) {
    const G = this.G, k = { runner: 0.75, heavy: 1.5, boss: 3, heart: 4.5, monster: 0.9 }[this.type] ?? 1; this.hp = 0; G.onKill(this, info); if (this.def && this.type !== 'runner') { this.dead = true; this.mortal = false; if (this.type !== 'boss') G.audio.explode(info.kind === 'boom' ? 0.7 : 0.3); return this.fall(info) } if (this.rag) { this.G.bodies.l = this.G.bodies.l.filter((b) => b !== this.rag); this.rag = null } const col = { monster: 0xc02418, spitter: 0x3aff8a, heart: 0xb060ff }[this.type] ?? 0xff7a28; G.fx.explode(this.pos, k, col); G.audio.explode(k)
    if (this.type === 'monster') G.fx.burst(this.pos, 60, 0x8a0c0c, 8, 0.3, 0.9, 1.2)
    if (this.T.scale) for (const L of this.leg) { const m = L.u.clone(true); L.u.getWorldPosition(v); const g = new THREE.Group(); L.u.getWorldQuaternion(g.quaternion); L.u.getWorldScale(g.scale); m.position.set(0, 0, 0); m.quaternion.identity(); g.add(m); const p = v.clone(); G.fx.gib(g, p, p.clone().sub(this.pos).normalize().multiplyScalar(rand(4, 9)).add(v2.set(rand(-2, 2), rand(-2, 2), rand(-2, 2)))); G.fx.gibs.at(-1).s = this.s }
    if (['drone', 'mine', 'turret', 'node', 'heart'].includes(this.type)) for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(G.fx.chunksG, G.level.mats[SECTORS[this.sec].theme].metal), d = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); m.scale.setScalar(rand(0.7, 2.4)); G.fx.gib(m, this.pos.clone().addScaledVector(d, 0.3), d.multiplyScalar(rand(4, 11))); G.fx.gibs.at(-1).s = this.s }
    if (this.type === 'mine') this.blast(3.6, this.T.dmg); this.G.scene.remove(this.root); this.dead = true
  }
  blast(r, dmg) { this.G.bodies.blast(this.pos, r + 1, 9); const P = this.G.player, d = P.mid.distanceTo(this.pos); if (d < r) P.hurt(dmg * (1 - d / r * 0.6), this.pos); for (const x of this.G.foes) if (x !== this && x.hp > 0 && x.pos.distanceTo(this.pos) < r) setTimeout(() => x.hp > 0 && x.hurt(60, this.pos, null, 'boom'), 90) }
  fire(sp, spread = 0, col = 0xff3018, dmg, big = 1) { const G = this.G, P = G.player, p = this.muz(), d = P.mid.clone().sub(p); const t = d.length() / sp; d.addScaledVector(tangent(P.s, v), P.vs * t * 0.45).normalize(); if (spread) d.add(v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spread)).normalize(); G.fx.shoot({ s: this.s, pos: p, vel: d.multiplyScalar(sp), col, dmg: dmg ?? this.T.dmg, foe: true, r: 0.2 * big, life: 4, w: 1.7 * big, len: 0.8 }); G.fx.p(p, v.set(0, 0, 0), col, 1.4 * big, 0.1, 2.5) }
  muz() { if (this.armed) return this.gun.userData.mz.getWorldPosition(new THREE.Vector3()); return !this.eye ? this.pos.clone() : this.eye.getWorldPosition(new THREE.Vector3()) }
  update(dt) {
    const G = this.G, P = G.player, T = this.T; this.t += dt; this.lift *= Math.exp(-2.2 * dt); if (this.u.in.value < 1) this.u.in.value = Math.min(1, this.u.in.value + dt * 1.5); this.u.hit.value = this.hitT; const ds = P.s - this.s, da = wrap(P.a - this.a), arc = da * (R - 0.5), dist = P.mid.distanceTo(this.pos)
    if (this.hitT > 0) { this.hitT = Math.max(0, this.hitT - dt * 7); if (this.mats) for (const m of this.mats) { if (this.type === 'monster') { m.emissive.setRGB(this.hitT * 0.6, 0, 0); m.emissiveMap = null } else m.emissiveIntensity = 3.4 + this.hitT * 3 } }
    // активация только внутри текущего отсека
    if (!this.awake) { const open = !G.level.doors.some((d) => d.open < 0.6 && d.s > Math.min(P.s, this.s) && d.s < Math.max(P.s, this.s)); const rng = this.type === 'monster' ? 13 : this.type === 'mine' ? 3.4 : 24; if (open && !P.dead && (this.type === 'mine' || this.type === 'monster' ? dist < rng : Math.abs(ds) < rng)) this.wake() }
    if (this.def && this.bodyTick(dt)) return; if (this.blend > 0 && this.leg) this.bones.load()
    if (this.type === 'trooper') this.trooper(dt, ds, arc, dist); else if (this.type === 'turret') this.turret(dt, ds, dist); else if (this.type === 'spitter') this.spitter(dt, ds, dist); else if (this.type === 'node') this.node(dt); else if (this.type === 'heart') this.heart(dt, ds, dist); else if (this.type === 'monster') this.monster(dt, ds, arc, dist); else if (this.type === 'mine') this.mine(dt, dist); else if (this.type === 'drone') this.drone(dt, ds, da, dist); else if (this.type === 'boss') this.boss(dt, ds, arc, dist); else this.robot(dt, ds, arc, dist)
    this.place(); if (this.T.scale) this.legs(dt); this.post(dt)
  }
  move(dt, ws, wc, acc = 6) {
    this.vs += (ws - this.vs) * damp(acc, dt); this.vc += (wc - this.vc) * damp(acc, dt); let s = this.s + this.vs * dt, a = wrap(this.a + this.vc * dt / (R - 0.4)); if (inHole(s, a, -0.5)) { if (!inHole(s, this.a, -0.5)) a = this.a; else if (!inHole(this.s, a, -0.5)) s = this.s; else { s = this.s; a = this.a } this.strafe *= -1 }
    const x = SECTORS[this.sec]; s = clamp(s, x.s0 + 2.5, x.s1 - (this.type === 'boss' ? 12 : 2.5)); for (const c of this.G.level.colliders) if (Math.abs(c.s - s) < 2.2) { const ds = s - c.s, dc = wrap(a - c.a) * R, d = Math.hypot(ds, dc), m = c.r + this.r * 0.8; if (d < m) { const k = (m - d) / (d || 1); s += ds * k; a = wrap(a + dc * k / R) } }
    for (const o of this.G.foes) if (o !== this && o.hp > 0 && o.type !== 'drone' && o.type !== 'mine' && Math.abs(o.s - s) < 2) { const ds = s - o.s, dc = wrap(a - o.a) * R, d = Math.hypot(ds, dc), m = (this.r + o.r) * 0.9; if (d < m && d > 0.01) { const k = (m - d) / d * 0.3; s += ds * k; a = wrap(a + dc * k / R) } }
    this.s = s; this.a = a; this.h = this.G.level.floor(s, a) * 0.6 + this.lift
  }
  face(yaw, k, dt) { this.yaw = wrap(this.yaw + wrap(yaw - this.yaw) * damp(k, dt)) }
  robot(dt, ds, arc, dist) {
    const G = this.G, L = this.stag > 0 || this.blend > 0.2 ? 0.05 : 1 - 0.32 * (this.lame ?? 0), T = L === 1 ? this.T : { ...this.T, speed: this.T.speed * L }; if (!this.awake) { this.move(dt, Math.sin(this.t * 0.5) * 0.7, Math.cos(this.t * 0.37) * 0.8); this.face(Math.atan2(this.vc, this.vs), 3, dt); return }
    this.face(Math.atan2(arc, ds), 7, dt); const d = Math.hypot(ds, arc) || 1
    if (this.type === 'runner') { this.move(dt, ds / d * T.speed, arc / d * T.speed + Math.sin(this.t * 5) * 1.6, 5); if (dist < 5 && (this.bp = (this.bp ?? 0) - dt) < 0) { this.bp = 0.14; G.audio.beep() } if (dist < 1.75 && !G.player.dead) { this.blast(2.8, T.dmg); this.score = 0; this.die() } return }
    if (this.gun && !this.armed) { this.cd -= dt; const near = dist < this.r + 1; this.move(dt, near ? 0 : ds / d * T.speed * 1.7, near ? 0 : arc / d * T.speed * 1.7); if (near && this.cd < 0 && !G.player.dead) { this.cd = 1.2; this.swing('tilt', v.copy(G.player.mid).sub(this.pos).clone(), 5); G.player.hurt(T.dmg * 1.2, this.pos); G.audio.clang() } return }
    let ws = 0, wc = this.strafe * T.speed * 0.6; if (d > T.far) ws = Math.sign(ds) * T.speed; else if (d < T.near) ws = -Math.sign(ds) * T.speed * 0.8; else ws = Math.sin(this.t * 0.9) * T.speed * 0.4; if (Math.sin(this.t * 0.7 + this.home) > 0.97) this.strafe *= -1; this.move(dt, ws, wc)
    this.cd -= dt; if (this.cd < 0 && L > 0.1 && d < 26 && !G.player.dead) { if (this.burst == null) { this.burst = this.type === 'heavy' ? 7 : 3; G.audio.servo() } this.fire(this.type === 'heavy' ? 17 : 15, this.type === 'heavy' ? 0.1 : 0.035, 0xff3018); G.audio.foe(); this.cd = 0.15; if (--this.burst <= 0) { this.burst = null; this.cd = rand(1.5, 2.8) * (this.type === 'heavy' ? 1.2 : 1) } }
  }
  mine(dt, dist) { this.h = this.T.h + Math.sin(this.t * 1.3) * 0.25; this.ball.rotation.y += dt * 0.6; this.ball.rotation.x += dt * 0.37; if (this.awake) { this.st += dt; const k = Math.sin(this.st * 40) > 0; this.eye.scale.setScalar(k ? 4 : 1.8); if ((this.bp = (this.bp ?? 0) - dt) < 0) { this.bp = 0.1; this.G.audio.beep() } if (this.st > 0.75) { this.score = 0; this.die() } } }
  drone(dt, ds, da, dist) {
    const G = this.G; this.ball.rotation.z = Math.sin(this.t * 2) * 0.2; if (!this.awake) { this.a = wrap(this.a + dt * 0.25); this.h = 3.2 + Math.sin(this.t) * 0.5; return } const T = this.T, wantS = Math.abs(ds) > T.far ? Math.sign(ds) * T.speed : Math.abs(ds) < T.near ? -Math.sign(ds) * T.speed : 0; this.vs += (wantS - this.vs) * damp(3, dt); const x = SECTORS[this.sec]; this.s = clamp(this.s + this.vs * dt, x.s0 + 3, x.s1 - 3); this.a = wrap(this.a + (this.strafe * 0.55 + clamp(da, -1, 1) * 0.25) * dt); this.h += (3.3 + Math.sin(this.t * 1.4) * 0.9 - this.h) * damp(2, dt); if (Math.sin(this.t * 0.6 + this.home) > 0.985) this.strafe *= -1
    // смотрит на игрока
    point(this.s, this.a, this.h, v); surfaceQuat(this.s, this.a, q).invert(); v2.copy(G.player.mid).sub(v).applyQuaternion(q); this.yaw = -Math.atan2(v2.x, v2.z); this.ball.rotation.x = -Math.atan2(v2.y, Math.hypot(v2.x, v2.z)); this.cd -= dt; if (this.cd < 0 && dist < 26 && !G.player.dead) { this.fire(20, 0.02, 0xff5a20); G.audio.foe(); this.burst = (this.burst ?? 2) - 1; this.cd = this.burst > 0 ? 0.28 : rand(1.4, 2.4); if (this.burst <= 0) this.burst = 2 }
  }
  monster(dt, ds, arc, dist) {
    const G = this.G, w = {}; this.st -= dt; const d = Math.hypot(ds, arc) || 1; let up = 'idle', legs = 'idleL', sp = 0
    if (this.state === 'reveal') { up = 'reveal'; legs = 'revealL'; this.face(Math.atan2(arc, ds), 6, dt); if (this.st <= 0) { this.state = 'chase'; G.cam.shake = Math.max(G.cam.shake, 0.25) } }
    else if (this.state === 'cower') { up = 'idle'; if (this.st <= 0) { this.state = 'reveal'; this.st = 0.9; this.ac.reveal.reset(); this.ac.revealL.reset(); G.audio.scream() } }
    else if (this.state === 'chase') { up = 'scream'; const seen = Math.abs(wrap(Math.atan2(arc, ds) + Math.PI - G.player.yaw)) < 0.7; sp = this.T.speed * (seen ? 1 : 1.35) * (this.cower ? 1.15 : 1); this.face(Math.atan2(arc, ds), 8, dt); if (dist < 1.9 && this.st <= 0) { this.state = 'attack'; this.st = 0.62; this.ac.reveal.reset(); this.did = false; G.audio.moan() } else if (Math.random() < dt * 0.12) G.audio.moan() }
    else if (this.state === 'attack') { up = 'reveal'; sp = 1.4; this.ac.reveal.timeScale = 1.5; if (this.st < 0.25 && !this.did) { this.did = true; if (dist < 2.3) G.player.hurt(this.T.dmg * (this.gone.has('armL') || this.gone.has('armR') ? 0.6 : 1), this.pos) } if (this.st <= 0) { this.state = 'chase'; this.st = 0.5; this.ac.reveal.timeScale = 1 } }
    else { if (dist < 22 && Math.random() < dt * 0.25) G.audio.moan(); this.face(this.home % 7, 1, dt) }
    if (G.player.dead) sp = 0; if (this.stag > 0) sp *= 0.15; if (this.blend > 0.2) { sp = 0; up = 'idle' } this.move(dt, ds / d * sp, arc / d * sp, 7); const v = Math.hypot(this.vs, this.vc); if (v > 0.6) legs = v > 2.8 ? 'legsRun' : 'legsWalk'; this.ac.legsRun.timeScale = clamp(v / 4.6, 0.7, 1.6); w[up] = 1; w[legs] = 1; for (const k in this.ac) { this.mw[k] = (this.mw[k] ?? 0) + ((w[k] ?? 0) - (this.mw[k] ?? 0)) * damp(k.startsWith('reveal') ? 20 : 9, dt); this.ac[k].setEffectiveWeight(this.mw[k] < 0.01 ? 0 : this.mw[k]) } if (Math.abs(ds) < 60) { this.clean.load(); this.mx.update(dt); this.clean.save(); this.place(); this.root.updateMatrixWorld(true) }
  }
  boss(dt, ds, arc, dist) {
    const G = this.G, T = this.T; if (!this.awake) return; if ((this.intro ??= 2.6) > 0) { this.intro -= dt; this.face(Math.atan2(arc, ds), 3, dt); return } const ph = (this.phase = this.hp > this.max * 0.66 ? 1 : this.hp > this.max * 0.33 ? 2 : 3); if (ph !== this.lastPh) { if (this.lastPh) { G.audio.boss(); G.hud.flash(ph === 2 ? 'СТРАЖ В ЯРОСТИ' : 'РЕАКТОР НЕСТАБИЛЕН'); G.cam.shake = 1; this.cd = 1.2; this.atk = null } this.lastPh = ph }
    this.face(Math.atan2(arc, ds), 4, dt); const d = Math.hypot(ds, arc) || 1; if (!this.atk) { const ws = d > T.far ? Math.sign(ds) * T.speed : d < T.near ? -Math.sign(ds) * T.speed : Math.sin(this.t * 0.6) * 1.5; this.move(dt, ws, this.strafe * T.speed * (0.6 + ph * 0.2)) } else this.move(dt, 0, 0)
    if (Math.sin(this.t * 0.5) > 0.985) this.strafe *= -1; this.cd -= dt; if (this.cd < 0 && !this.atk && !G.player.dead) { const L = ['fan', 'wave', 'rain', ...(ph > 1 ? ['spawn', 'wave'] : []), ...(ph > 2 ? ['fan', 'spiral'] : [])]; let k; do k = L[Math.random() * L.length | 0]; while (k === this.last || (k === 'spawn' && G.foes.length > 6)); this.last = this.atk = k; this.at = 0; this.an = 0; G.audio.servo() }
    if (this.atk) { this.at += dt; const end = () => { this.atk = null; this.cd = rand(1.1, 1.9) / (0.7 + ph * 0.3) }
      if (this.atk === 'fan') { if (this.at > 0.45 + this.an * 0.12) { this.fire(18 + ph * 2, 0.09, 0xff4a1a, 11, 1.2); G.audio.foe(); if (++this.an > 9 + ph * 3) end() } }
      if (this.atk === 'rain') { if (this.at > 0.5 + this.an * 0.32) { for (let i = -1 - (ph > 1); i <= 1 + (ph > 1); i++) { const p = this.muz(), a2 = G.player.a + i * 0.42, tg = point(G.player.s + G.player.vs * 0.5, a2, 0.9), dr = tg.sub(p).normalize(); G.fx.shoot({ s: this.s, pos: p.clone(), vel: dr.multiplyScalar(16), col: 0xff9a1a, dmg: 13, foe: true, r: 0.26, life: 4, w: 2.4, len: 0.8 }) } G.audio.foe(); if (++this.an > 2 + ph) end() } }
      if (this.atk === 'spiral') { if (this.at > 0.4 + this.an * 0.06) { const a2 = this.an * 0.5, p = this.muz(), tg = point(G.player.s, a2, 0.9), dr = tg.sub(p).normalize(); G.fx.shoot({ s: this.s, pos: p, vel: dr.multiplyScalar(15), col: 0xff2a60, dmg: 12, foe: true, r: 0.24, life: 4, w: 2, len: 0.7 }); if (this.an % 3 === 0) G.audio.foe(); if (++this.an > 44) end() } }
      if (this.atk === 'wave') { this.crouch = Math.min(1, this.at / 0.7); if (this.at > 0.75 + this.an * 0.75) { G.wave(this.s, Math.sign(ds) || -1); G.audio.land(1.6); G.audio.explode(0.5); G.cam.shake = Math.max(G.cam.shake, 0.5); if (++this.an >= ph) { this.crouch = 0; end() } } }
      if (this.atk === 'spawn' && this.at > 0.6) { for (let i = 0; i < 2 + (ph > 2); i++) G.spawn('runner', this.s + rand(-3, 3), this.a / D + rand(60, 300)); G.audio.alarm(); end() } }
    this.crouch ??= 0
  }
  legs(dt) {
    const v = Math.hypot(this.vs, this.vc), S = this.T.scale; this.step += (v * 0.32 / (S * 8) + 0.0) * dt * 9; const amp = clamp(v / 2.5, 0, 1), md = Math.atan2(this.vc, this.vs) - this.yaw; this.leg.forEach((L, i) => { const p = this.step + (i === 0 || i === 3 ? 0 : Math.PI), sw = Math.sin(p) * 0.34 * amp, lift = Math.max(0, Math.cos(p)) * 0.42 * amp + Math.sin(this.t * 2 + i) * 0.015 - (this.crouch ?? 0) * 0.25; q.setFromAxisAngle(Y, sw * -Math.cos(md) * L.sx + sw * Math.sin(md) * -L.sz * 0.7); q2.setFromAxisAngle(L.ax, -lift); L.u.quaternion.copy(L.q0).premultiply(q2).premultiply(q); L.l.quaternion.copy(L.l0) })
    this.model.position.y = S * (Math.abs(Math.sin(this.step)) * 0.35 * amp + Math.sin(this.t * 2.2) * 0.1 - (this.crouch ?? 0) * 1.2); if (this.type !== 'boss' && amp > 0.3 && Math.sin(this.step) * Math.sin(this.lastStep ?? 0) < 0 && Math.abs(this.G.player.s - this.s) < 16 && Math.random() < 0.4) this.G.audio.servo(); this.lastStep = this.step
    if (this.awake) this.head.quaternion.copy(this.h0).multiply(q.setFromAxisAngle(Y, Math.sin(this.t * 1.7) * 0.12))
  }
}
Object.assign(Enemy.prototype, foes2, react)
