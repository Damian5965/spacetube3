// Героиня: магнитные ботинки, прыжок, перелёт через ось трубы, рывок, щит, две пушки.
import * as THREE from 'three'
import { A } from './assets.js'; import { R, LEN, point, surfaceQuat, axes, locate, wrap, clamp, damp, lerp, rand, radial, center, tangent } from './path.js'
import { shieldMesh } from './fx.js'; import { actor, refl } from './gfx.js'; import { HOLES, inHole, sectorAt, SECTORS } from './level.js'; import { bladeHit, inGap } from './sectors3.js'; import { dive } from './dive.js'; import { Pose } from './ragdoll.js'; import { ahead } from './breach.js'
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), Zp = new THREE.Vector3(0, 0, 1), Xp = new THREE.Vector3(1, 0, 0)
const e = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), O = {}
/** Насколько тело выше пола, когда героиня сидит на скамье: иначе оно уходит в сиденье. */
const SIT_H = 0.11
/** Насколько таз модели уходит вперёд от точки посадки: без поправки героиня садится на край сиденья. */
const SIT_FWD = 0.28
export const WEAPONS = [null,
  { name: 'Бластер', cost: 0, rate: 0.115, dmg: 13, col: 0xff8a1e }, { name: 'Плазма-дробь', cost: 7, rate: 0.62, dmg: 12, col: 0x35ffb0 }, { name: 'Ракеты', cost: 16, rate: 0.85, dmg: 95, col: 0xff4a2a },
  { name: 'Молния', cost: 2, rate: 0.085, dmg: 14, col: 0x5ab4ff, tip: 'Цепной разряд сам перескакивает на соседних врагов' }, { name: 'Рельсотрон', cost: 14, rate: 0.95, dmg: 190, col: 0x7affe0, tip: 'Луч пробивает всех врагов на линии' }, { name: 'Сингулярность', cost: 42, rate: 1.3, dmg: 170, col: 0xa060ff, tip: 'Карманная чёрная дыра затягивает врагов и схлопывается' }]
export class Player {
  constructor(G) {
    this.G = G; this.u = { hit: { value: 0 }, in: { value: 1 } }; const g = A.gltf.hero; this.root = new THREE.Group(); this.model = g.scene; this.root.add(this.model); G.scene.add(this.root); this.B = {}
    this.model.traverse((o) => { if (o.isBone) this.B[o.name] = o; if (o.isSkinnedMesh || o.isMesh) { o.frustumCulled = false; o.castShadow = true; const m = o.material; m.envMapIntensity = 2.5; m.color?.multiplyScalar(1.45); if (!/vfx/i.test(m.name)) refl(actor(m, this.u, 0.55), 0.12); if (/vfx/i.test(m.name)) { o.castShadow = false; o.material = new THREE.MeshBasicMaterial({ map: m.map ?? m.emissiveMap, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(0.95, 0.82, 0.64) }) } else if (m.emissiveMap) { m.emissive.set(0xffffff); m.emissiveIntensity = 1.3 } } })
    this.muzzle = { L: this.model.getObjectByName('muzzleL'), R: this.model.getObjectByName('muzzleR') }
    this.mixer = new THREE.AnimationMixer(this.model); this.act = {}; for (const c of g.animations) { const a = this.mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); this.act[c.name] = a } for (const k of ['roll', 'death', 'land', 'jumpStart', 'hit']) { this.act[k].setLoop(THREE.LoopOnce); this.act[k].clampWhenFinished = true }
    this.w = {}; this.shield = shieldMesh(); this.shield.position.y = 0.95; this.root.add(this.shield)
    this.bootL = new THREE.PointLight(0xffa040, 0, 5, 1.8); G.scene.add(this.bootL)
    this.cam = { a: 0, dist: 3.05, shake: 0, fov: 74, roll: 0, kick: 0 }; this.camMode = localStorage.getItem('st10.cam') ?? 'magnet'; this.rest = {}; for (const k in this.B) this.rest[k] = this.B[k].position.clone()
    this.clean = new Pose(Object.values(this.B)).save(); this.reset(4)
  }
  reset(s) { Object.assign(this, { s, a: 0, h: 0, fh: 0, vs: 0, vc: 0, vh: 0, ground: true, yaw: 0, pitch: -0.06, body: 0, roll: 0, hp: 100, dead: false, deadT: 0, iT: 1.5, dashT: 0, dashCd: 0, shT: 0, shOn: false, cd: 0, side: 0, aimW: 0, lastShot: 9, flip: 0, stepD: 0, hurtT: 0, fallHole: null, spaceT: 0, sgn: 1, safe: { s, a: 0 }, landT: 1, speed: 0, dance: false, dive: null, outT: 0, sit: null }); this.adr = Math.max(this.adr ?? 100, 68); this.energy = Math.max(this.energy ?? 60, 60); this.weapon ??= 1; this.own ??= new Set([1, 2, 3]); this.cam.a = 0; this.act.death.stop().play().setEffectiveWeight(0); this.place(); this.snap = true }
  /** Героиня вне игры для врагов: погибла или отдыхает на палубе. */
  get gone() { return this.dead || this.G.inSafe }
  place() { point(this.s, this.a, this.h, this.root.position); surfaceQuat(this.s, this.a, q); q.multiply(q2.setFromAxisAngle(Zp, this.roll)); this.up = v.set(0, 1, 0).applyQuaternion(q).clone(); const c = 0.95; const ax = radial(this.s, this.a, v2).negate(); this.root.position.addScaledVector(ax, c).addScaledVector(this.up, -c); this.root.quaternion.copy(q).multiply(q2.setFromAxisAngle(Y, -this.body)); this.mid = (this.mid ?? new THREE.Vector3()).copy(this.root.position).addScaledVector(this.up, 1); if (this.dive) this.divePose() }
  hurt(d, from, kind) {
    if (this.dead || this.G.inSafe || this.iT > 0 || this.G.state !== 'play' || this.outT > 0) return false; if (this.G.adm?.active && this.G.adm.f.god) { this.iT = 0.35; return kind !== 'laser' && kind !== 'fall' } if (this.dive?.ph === 'air') d *= 1.3; if (this.shOn && kind !== 'laser' && kind !== 'fall') { this.shield.userData.u.hit.value = 1; this.G.audio.block(); this.energy = Math.max(0, this.energy - d * 0.4); this.G.fx.spark(this.mid, 0x60e0ff, 10); return false }
    this.hp -= d * this.G.diff; this.iT = 0.35; this.hurtT = 1; this.cam.shake = Math.max(this.cam.shake, 0.35); this.G.audio.hurt(); this.G.combo = 0; this.G.stats.dmg += d; this.act.hit.reset().play(); this.hitW = 1; if (this.hp <= 0) this.die(); return true
  }
  /** Сесть на скамью лицом к окну; любое движение поднимает. */
  sitDown(d) {
    const b = d.bench, E = axes(b.s, b.a, e, n, t)
    // насколько точка на стене смещается вдоль E при сдвиге по a — чтобы попасть тазом в середину сиденья
    const k = point(b.s, b.a + 0.02, 0, v2).sub(point(b.s, b.a, 0, v3)).dot(E) || 0.12
    const s = b.s, a = wrap(b.a - SIT_FWD * 0.02 / k)
    Object.assign(this, { sit: { ...b, s, a, side: d.side, t: 0 }, vs: 0, vc: 0, vh: 0, h: SIT_H, fh: SIT_H, ground: true, yaw: b.yaw, pitch: 0.02, dive: null, dashT: 0 })
  }
  sitTick(dt, I) {
    const b = this.sit; if (Math.abs(I.x) + Math.abs(I.y) > 0.2 || I.jump || I.dash || (I.use && b.t > 0.3)) { this.sit = null; this.a = wrap(b.a + b.side * 0.21); this.h = this.fh = 0; return false }
    this.s = b.s; this.a = b.a; this.speed = this.vs = this.vc = 0; this.shOn = false; this.shield.visible = false; this.aimW *= 1 - damp(8, dt); this.body = wrap(this.body + wrap(b.yaw - this.body) * damp(8, dt)); this.yaw = wrap(this.yaw + Math.sin(b.t * 0.16) * 0.022 * dt * Math.min(1, b.t / 4)); this.warn = null; this.place(); this.animate(dt, false, this.yaw); return true
  }
  die() { this.hp = 0; this.dead = true; this.deadT = 0; this.G.stats.deaths++; this.shOn = false; this.act.death.reset().play(); this.G.audio.explode(0.6) }
  update(dt, I) {
    const G = this.G, L = G.level, th = sectorAt(this.s).theme; this.iT -= dt; this.dashCd -= dt; this.cd -= dt; this.lastShot += dt; this.hurtT = Math.max(0, this.hurtT - dt * 2); this.landT += dt
    if (this.dead) { this.deadT += dt; I = { x: 0, y: 0, lx: 0, ly: 0, wheel: 0 } }
    if (this.outT > 0) return this.outTick(dt); if (this.dive?.ph === 'air') this.cd -= dt * 1.7; this.adr = Math.min(100, this.adr + dt * 3)
    this.yaw = wrap(this.yaw + I.lx); this.pitch = clamp(this.pitch - I.ly, -1.15, 0.95); if (I.cam) { this.camMode = this.camMode === 'magnet' ? 'horizon' : 'magnet'; localStorage.setItem('st10.cam', this.camMode); G.hud.toast(this.camMode === 'magnet' ? 'Камера: вместе с героиней' : 'Камера: горизонт неподвижен') }
    if (I.weapon) { if (this.own.has(I.weapon)) this.weapon = I.weapon; else G.audio.empty() } if (I.wheel) { const O = [...this.own].sort(), i = O.indexOf(this.weapon); this.weapon = O[(i + (I.wheel > 0 ? 1 : O.length - 1)) % O.length] }
    if (this.sit && this.sitTick(dt, I)) return
    // --- движение относительно взгляда ---
    const cd = Math.cos(this.a - this.cam.a); if (Math.abs(cd) > 0.25) this.sgn = Math.sign(cd); const sg = this.camMode === 'horizon' ? this.sgn : 1
    let ml = Math.hypot(I.x, I.y); const mx = ml > 1 ? I.x / ml : I.x, my = ml > 1 ? I.y / ml : I.y; ml = Math.min(1, ml); const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw) * sg, wantS = my * cy - mx * sy * sg, wantC = my * sy + mx * cy * sg
    const shooting = I.fire && !this.dead; const sprint = I.sprint && my > 0.2 && !shooting && !this.shOn && ml > 0 && !this.dive; const top = sprint ? 9.6 : this.shOn ? 4.2 : shooting ? 5.6 : 6.6
    const ice = th === 'ice' && this.ground, acc = this.ground ? (ice ? 3.2 : 13) : 3.6; if (this.dashT <= 0 && !this.dive) { const k = damp(acc, dt); this.vs += (wantS * top - this.vs) * (ml || this.ground ? k : k * 0.3); this.vc += (wantC * top - this.vc) * (ml || this.ground ? k : k * 0.3) }
    if (I.dive && !this.dead && !this.dive && this.ground && this.dashT <= 0) { const l = Math.hypot(wantS, wantC); this.startDive(l > 0.1 ? wantS / l : cy, l > 0.1 ? wantC / l : sy) }
    if (I.dash && this.dashCd <= 0 && !this.dead && !this.dive) { const l = ml > 0.1 ? 1 / Math.hypot(wantS, wantC) : 0; const ds = l ? wantS * l : cy, dc = l ? wantC * l : sy; this.vs = ds * 13; this.vc = dc * 13; this.dashT = 0.42; this.dashCd = 0.95; this.iT = Math.max(this.iT, 0.45); if (this.ground) this.act.roll.reset().play().setEffectiveTimeScale(2.6); this.dashYaw = Math.atan2(dc, ds); G.audio.dash() }
    if (this.dashT > 0) { this.dashT -= dt; if (this.dashT <= 0) { this.vs *= 0.55; this.vc *= 0.55 } if (Math.random() < 0.7) G.fx.p(this.mid, v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 0x30c8ff, 0.7, 0.35, 0.7) }
    // --- вертикаль ---
    if (I.jump && !this.dead && !this.dive) { if (this.ground) { this.vh = 7.6; this.ground = false; this.flip = 0; G.audio.jump(); this.boot(10); G.stats.jumps++ } else if (this.flip === 0 && this.h < 5) { this.flip = 1; this.vh = Math.max(12.8, this.vh + 6); G.audio.flip(); G.stats.flips++; this.boot(24); G.tut?.('flip') } }
    const hole = inHole(this.s, this.a, 0.25); if (this.ground) { if (hole) { this.ground = false; this.vh = -0.5; this.flip = 0 } }
    if (!this.ground) {
      const near = this.flip === 1, g = this.dive ? 9.2 : near ? 9 : 21; this.vh -= g * dt; this.h += this.vh * dt
      if (near) this.roll = Math.min(Math.PI * 0.55, this.roll + dt * (3.2 + this.roll * 2.2))
      if (this.h > R) { this.a = wrap(this.a + Math.PI); this.h = 2 * R - this.h; this.vh = -this.vh; this.vc = -this.vc; this.flip = 2; this.roll -= Math.PI; G.stats.walls++ }
      if (this.flip === 2) this.roll = Math.min(0, this.roll + dt * (3.4 - this.roll * 1.6)); else if (this.flip === 0) this.roll *= 1 - damp(10, dt)
      const f = hole ? -99 : L.floor(this.s, this.a); if (this.h <= f && this.vh <= 0 && this.h > -0.8) { this.h = f; this.fh = f; const k = clamp(-this.vh / 11, 0.3, 1.3); this.vh = 0; this.ground = true; this.flip = 0; this.landT = 0; G.audio.land(k); this.cam.kick = k * 0.12; if (k > 0.8) { this.boot(20); G.fx.ringAt(point(this.s, this.a, 0.12, v2), surfaceQuat(this.s, this.a, q).multiply(q2.setFromAxisAngle(Xp, Math.PI / 2)), 0xffa040, 1.6, 0.35) } }
      if (this.h < -1.1 && !this.dead) return this.startOut(); if (this.h < -7 && !this.dead) { this.fell() }
    } else { this.roll *= 1 - damp(14, dt); const f = L.floor(this.s, this.a); this.fh += (f - this.fh) * damp(16, dt); this.h = this.fh; if (!HOLES.some((x) => this.s > x.s0 - 1.6 && this.s < x.s1 + 1.6)) this.safe = { s: this.s, a: this.a } }
    // --- перенос и столкновения ---
    const ps = this.s, wd = this.dead ? 0 : L.wind(this.s); this.s += this.vs * dt - wd * (this.ground ? 1.9 : 2.6) * dt; const rr = Math.max(1.2, R - this.h); this.a = wrap(this.a + (this.vc * dt) / rr)
    if (this.h < 0 && !this.ground) { const x = HOLES.find((x) => ps > x.s0 - 0.1 && ps < x.s1 + 0.1); if (x) this.s = clamp(this.s, x.s0 + 0.35, x.s1 - 0.35) }
    for (const d of L.doors) if (d.open < 0.75) { const lim = d.start ? d.s + 1.4 : d.s - 1.1; if (d.start ? this.s < lim : ps <= d.s && this.s > lim) { this.s = lim; this.vs = 0 } else if (!d.start && ps > d.s && this.s < d.s + 1.1) { this.s = d.s + 1.1; this.vs = 0 } } if (this.s > LEN - 6) { this.s = LEN - 6; this.vs = Math.min(0, this.vs) }
    for (const c of L.colliders) { if (Math.abs(c.s - this.s) > 2.5 || this.h > c.h - 0.1 && !(this.h < c.h && this.vh <= 0)) continue; const ds = this.s - c.s, dc = wrap(this.a - c.a) * R, d = Math.hypot(ds, dc), m = c.r + 0.34; if (d < m) { if (this.h > c.h - 0.35 && this.vh <= 0) { this.h = c.h; this.vh = 0; this.ground = false; if (I.jump) this.vh = 7.6; this.vs += ds * 2; this.vc += dc * 2; continue } const k = (m - d) / (d || 1); this.s += ds * k; this.a = wrap(this.a + (dc * k) / R) } }
    this.speed = Math.hypot(this.vs, this.vc); this.diveTick(dt); this.warn = this.ground && !this.dead ? ahead(this.s, this.a, this.vs, this.vc) : null
    for (const g of L.gates) if ((ps - g.s) * (this.s - g.s) <= 0 || Math.abs(this.s - g.s) < 0.4) { if (inGap(g, this.a) || this.dead) continue; const sd = Math.sign(ps - g.s) || -1; this.s = g.s + sd * 0.42; g.u.hit.value = 1; if (this.hurt(16, null, 'laser')) { this.vs = sd * 7; G.audio.gate(); G.fx.streaks(this.mid, 24, 0x9fe0ff, 8, null, 1, 3, 0.014, 0.5) } else if (this.vs * sd < 0) this.vs = 0 }
    // --- ловушки ---
    if (!this.dead) {
      for (const p of L.plates) if (p.on === 1 && this.h < 0.45 && this.s > p.s0 && this.s < p.s1 && Math.abs(wrap(this.a - p.a)) < p.w) { if (this.hurt(16, null, 'plate')) { this.vh = 5; this.ground = false; this.flip = 0; G.fx.burst(this.mid, 20, 0x60b0ff, 6, 0.15, 0.4, 4) } }
      for (const l of L.lasers) if (Math.abs(this.s - l.s) < 0.3) { for (let i = 0; i < l.n; i++) { const d = Math.abs(wrap(this.a - (l.ang - i / l.n * Math.PI * 2))) * Math.max(0.5, R - this.h - 0.9); if (d < 0.34 && this.h < 5) { if (this.hurt(22, null, 'laser')) { this.vs = this.vs > 0 ? -6 : 6; G.fx.burst(this.mid, 26, 0xff4020, 7, 0.14, 0.5, 4) } } } }
    }
    if (!this.dead) {
      for (const p of L.lava) if (this.h < 0.4 && this.s > p.s0 && this.s < p.s1 && Math.abs(wrap(this.a - p.a)) < p.w - 0.04) { G.fx.smoke(this.root.position, this.up, 0x2a1810, 0.7, 0.9, 0.5, 2, 1.8); if (this.hurt(13, null, 'laser')) { this.vh = 8; this.ground = false; this.flip = 0; G.fx.streaks(this.root.position, 30, 0xff8a2a, 9, this.up, 0.7, 6, 0.025, 0.9); G.audio.flame() } }
      for (const f of L.fans) if (Math.abs(this.s - f.s) < 0.5 && this.h < 4.6 && bladeHit(f, this.a, 0.06)) { if (this.hurt(22, null, 'laser')) { this.vs = (this.s > f.s ? 1 : -1) * 7; this.vc = Math.sign(f.w) * 5; G.audio.clang(); G.fx.streaks(this.mid, 34, 0xffd0a0, 10, null, 1, 3.4, 0.015, 0.6) } else { this.a = wrap(this.a + f.w * dt * 1.4) } }
      for (const j of L.jets) if (j.on === 1 && Math.abs(this.s - j.s) < 1 && this.h < 4.6 && Math.abs(wrap(this.a - j.a)) * Math.max(1, R - this.h - 0.9) < 0.95) { if (this.hurt(j.wet ? 9 : 17, null, 'jet')) { this.vs = (this.vs > 0 ? -1 : 1) * 7; G.fx.smoke(this.mid, this.up, j.wet ? 0x9fd8e0 : 0x2a1810, 0.9, 0.9, 0.5, 1.6, j.wet ? 0 : 2) } }
    }
    // --- шаги ---
    if (this.ground && this.speed > 1 && !this.dive) { this.stepD += this.speed * dt; const st = sprint ? 2.35 : 1.75; if (this.stepD > st) { this.stepD = 0; G.audio.step1(clamp(this.speed / 7, 0.4, 1.3)); this.footSide = !this.footSide; this.B[this.footSide ? 'toeL' : 'toeR'].getWorldPosition(v3); G.fx.p(v3, v.set(0, 0, 0), 0xff9030, 0.55, 0.28, 1.2); G.fx.burst(v3, 3, 0xffb050, 1.6, 0.06, 0.3, 3) } }
    // --- щит и энергия ---
    const wantSh = I.alt && this.energy > 1 && !this.dead && !this.dive; if (wantSh && !this.shOn) G.audio.shield(); this.shOn = wantSh; if (this.shOn) this.energy = Math.max(0, this.energy - 15 * dt); else if (this.energy < 35) this.energy = Math.min(35, this.energy + 5 * dt)
    const u = this.shield.userData.u; u.k.value += ((this.shOn ? 1 : 0) - u.k.value) * damp(12, dt); u.t.value += dt; u.hit.value *= 1 - damp(7, dt); this.shield.visible = u.k.value > 0.02
    // --- тело ---
    this.aimW += ((shooting || this.lastShot < 0.9 ? 1 : 0) - this.aimW) * damp(shooting ? 22 : 7, dt); let by; const mv = Math.atan2(this.vc, this.vs), camYaw = this.camMode === 'horizon' ? this.yaw * sg : this.yaw
    if (this.dive) { by = camYaw; this.aimW = 1 } else if (this.dashT > 0) by = this.dashYaw; else if (this.aimW > 0.4 || this.shOn) { by = camYaw; if (this.speed > 1) { let d = wrap(mv - camYaw); this.back = Math.abs(d) > 1.85; if (this.back) d = wrap(d + Math.PI); by = camYaw + clamp(d, -0.95, 0.95) } else this.back = false } else { this.back = false; by = this.speed > 0.8 ? mv : this.body }
    this.body = wrap(this.body + wrap(by - this.body) * damp(this.dashT > 0 ? 30 : 13, dt)); this.place()
    this.animate(dt, sprint, camYaw); this.shoot(dt, shooting)
    this.bootL.position.copy(this.root.position).addScaledVector(this.up, 0.25); this.bootL.intensity = lerp(this.bootL.intensity, this.ground ? 1 + this.speed * 0.15 : 3.6, damp(8, dt)); if (!this.ground && !this.dead) for (const k of ['toeL', 'toeR']) { if (this.dive && Math.random() > 0.35) continue; this.B[k].getWorldPosition(v3); G.fx.p(v3, v.copy(this.up).multiplyScalar(-2.5), this.flip ? 0x40d0ff : 0xff9a30, this.dive ? 0.2 : 0.42, this.dive ? 0.14 : 0.25, 1.4) }
  }
  boot(c) { for (const k of ['toeL', 'toeR']) { this.B[k].getWorldPosition(v3); this.G.fx.burst(v3, c / 2, 0xffa040, 4, 0.12, 0.4, 3) } }
  fell() { this.iT = 0; this.shOn = false; this.G.hud.flash({ mist: 'ТЫ СОРВАЛАСЬ В ШАХТУ', aqua: 'ТЕБЯ УНЕСЛО ТЕЧЕНИЕМ', data: 'ВЫПАЛА ИЗ ПАМЯТИ' }[sectorAt(this.s).theme] ?? 'ТЕБЯ ВЫНЕСЛО В КОСМОС'); this.hurt(20, null, 'fall'); if (this.dead) { this.h = -7; this.vh = 0; return } Object.assign(this, { s: this.safe.s, a: this.safe.a, h: 1.2, vh: 0, vs: 0, vc: 0, flip: 0, roll: 0, iT: 1.6 }); this.snap = true }
  animate(dt, sprint, camYaw) {
    const T = {}, sp = this.speed; if (this.dead) T.death = 1; else if (this.sit) T.sit = 1; else if (this.dive) T[this.dive.ph === 'up' ? 'idle' : 'float'] = 1; else if (this.dance) T.dance = 1; else if (this.dashT > 0 && this.ground) T.roll = 1; else if (!this.ground) T[this.flip ? 'float' : 'jumpLoop'] = 1; else { const run = clamp((sp - 2.6) / 2.4, 0, 1), spr = sprint ? clamp((sp - 6.8) / 1.6, 0, 1) : 0, wk = clamp(sp / 1.6, 0, 1); T.sprint = spr; T.jog = run * (1 - spr); T.walk = wk * (1 - run); T.idle = 1 - wk }
    const k = damp(this.dashT > 0 || this.dead ? 24 : 12, dt); let sum = 0; for (const n in this.act) { if (n === 'hit') continue; this.w[n] = (this.w[n] ?? 0) + ((T[n] ?? 0) - (this.w[n] ?? 0)) * k; sum += this.w[n] } for (const n in this.act) if (n !== 'hit') this.act[n].setEffectiveWeight(this.w[n] < 0.004 ? 0 : this.w[n] / sum); this.act.hit.setEffectiveWeight(0)
    const dir = this.back ? -1 : 1; this.act.jog.timeScale = dir * clamp(sp / 5.4, 0.7, 1.5); this.act.walk.timeScale = dir * clamp(sp / 1.7, 0.6, 2.2); this.act.sprint.timeScale = clamp(sp / 8.2, 0.8, 1.3); this.clean.load(); this.mixer.update(dt); this.clean.save()
    if (this.dead || this.dance) return; this.root.updateMatrixWorld(true)
    // Наклон корпуса и разворот торса к прицелу
    const B = this.B, w = this.aimW, tw = clamp(wrap(camYaw - this.body), -1.3, 1.3) * w; const rot = (b, axis, ang) => { q.setFromAxisAngle(axis, ang); b.parent.getWorldQuaternion(q2); const inv = q2.clone().invert(); b.quaternion.premultiply(inv.multiply(q).multiply(q2)) }
    const up = this.up; for (const b of ['spine1', 'spine2', 'chest']) rot(B[b], up, -tw / 3); v.set(1, 0, 0).applyQuaternion(this.root.quaternion); const pit = clamp(this.pitch, -0.7, 0.8) * w * 0.5; if (w > 0.01) rot(B.spine2, v, -pit); if (this.landT < 0.3) { const d = Math.sin(this.landT / 0.3 * Math.PI) * 0.12; this.model.position.y = -d } else this.model.position.y = 0
    if (w > 0.02 && this.aim) { this.root.updateMatrixWorld(true); const side = v3.set(1, 0, 0).applyQuaternion(this.root.quaternion).clone()
      for (const s of ['L', 'R']) { const sg = s === 'L' ? 1 : -1, rec = clamp(1 - this.lastShot / 0.12, 0, 1) * (this.side % 2 === (s === 'L' ? 1 : 0) || this.weapon !== 1 ? 1 : 0) * 0.35; B['arm' + s].getWorldPosition(v); const d = this.aim.clone().sub(v).normalize(); this.point(B['arm' + s], B['fore' + s], d.clone().addScaledVector(up, -0.32 + rec).addScaledVector(side, 0.16 * sg).normalize(), w); this.point(B['fore' + s], B['hand' + s], d.clone().addScaledVector(up, 0.1 + rec).addScaledVector(side, -0.1 * sg).normalize(), w); this.point(B['hand' + s], this.muzzle[s], d.clone().addScaledVector(up, rec), w) } }
    // Голова смотрит туда же, куда камера
    if (this.aim) { const hd = clamp(wrap(camYaw - this.body) - tw, -0.8, 0.8); rot(B.head, up, -hd * 0.7) }
  }
  /** Доворачивает кость так, чтобы вектор к child смотрел в dir. */
  point(bone, child, dir, w) { bone.updateWorldMatrix(true, false); child.updateWorldMatrix(false, false); const a = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld), b = new THREE.Vector3().setFromMatrixPosition(child.matrixWorld).sub(a).normalize(); const d = new THREE.Quaternion().setFromUnitVectors(b, dir.normalize()); if (w < 1) d.slerp(new THREE.Quaternion(), 1 - w); const pw = new THREE.Quaternion(); bone.parent.getWorldQuaternion(pw); bone.quaternion.premultiply(pw.clone().invert().multiply(d).multiply(pw)); bone.updateMatrixWorld(true) }
  near(o, d, len, wide) { let best = 1e9, r = null; const G = this.G; for (const f of [...G.foes, ...G.level.pylons]) { if (f.hp <= 0 || f.shielded || (f.i != null && f.i !== G.sector)) continue; v3.copy(f.pos).sub(o); const L = v3.length(); if (L > len) continue; const c = d ? v3.dot(d) / L : 1, k = L * (2 - c); if (c > wide && k < best) { best = k; r = f } } return r }
  /** Цепная молния: первая цель в конусе прицела, дальше по соседям. */
  arc(W) {
    const G = this.G, S = this.side % 2 ? 'L' : 'R', p = this.muzzle[S].getWorldPosition(new THREE.Vector3()), d = this.aim.clone().sub(p).normalize(); let f = this.target && this.target.pos.distanceTo(p) < 18 ? this.target : this.near(p, d, 17, 0.86), from = p, dmg = W.dmg; const seen = new Set(); G.audio.arc(); G.fx.flash(p, W.col, 5, 18); G.fx.p(p, v.set(0, 0, 0), W.col, 0.7, 0.06, 1.6)
    if (!f) { const L = Math.min(11, this.aim.distanceTo(p)), e = p.clone().addScaledVector(d, L); G.fx.bolt(p, e, W.col, 0.04); if (L < 10.9) G.fx.spark(e, W.col, 3); return } G.stats.hits++
    for (let i = 0; i < 4 && f; i++) { seen.add(f); G.fx.bolt(from, f.pos.clone(), W.col, 0.06 - i * 0.008); if (Math.random() < 0.5) G.fx.bolt(from, f.pos.clone(), 0xa0d8ff, 0.025); G.fx.streaks(f.pos, 5, W.col, 8, null, 1, 6, 0.011, 0.35); f.hurt(dmg, f.pos.clone(), f.pos.clone().sub(from), 'arc'); G.hud.hit(f.hp <= 0); dmg *= 0.8; from = f.pos.clone(); let b = 7.5, n = null; for (const x of G.foes) if (x.hp > 0 && !seen.has(x) && !x.shielded) { const q = x.pos.distanceTo(from); if (q < b) { b = q; n = x } } f = n } G.fx.flash(from, W.col, 7, 14)
  }
  rail(W) {
    const G = this.G, S = this.side % 2 ? 'L' : 'R', p = this.muzzle[S].getWorldPosition(new THREE.Vector3()), d = this.aim.clone().sub(p).normalize(); let end = this.target ? 60 : this.aim.distanceTo(p); if (this.target) { let s = this.s; for (let k = 1; k < 60; k += 0.6) { locate(v.copy(p).addScaledVector(d, k), s, O); s = O.s; if (O.r > R - 0.05) { end = k; break } } } for (const x of G.level.doors) if (x.open < 0.5) for (let k = 1; k < end; k += 1) { locate(v.copy(p).addScaledVector(d, k), x.s, O); if (Math.abs(O.s - x.s) < 0.6) { end = k; break } }
    const e = p.clone().addScaledVector(d, end); let any = false; for (const f of [...G.foes, ...G.level.pylons]) { if (f.hp <= 0) continue; v3.copy(f.pos).sub(p); const al = v3.dot(d); if (al < 0 || al > end + f.r || Math.sqrt(Math.max(0, v3.lengthSq() - al * al)) > f.r + 0.3) continue; any = true; const at = p.clone().addScaledVector(d, al - f.r * 0.6); G.fx.streaks(at, 26, W.col, 14, d, 0.6, 7, 0.016, 0.6); f.hurt(W.dmg, at, d, 'rail'); G.hud.hit(f.hp <= 0) } if (any) G.stats.hits++
    G.fx.beam(p, e, W.col, 0.085, 0.6); G.fx.bolt(p, e, W.col, 0.03, 0.22); for (let k = 1.5; k < Math.min(end, 24); k += 1.1) G.fx.smoke(v2.copy(p).addScaledVector(d, k).clone(), v.set(rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3)), 0x4a7a78, 0.16, 0.9, 0.28, 3); G.fx.flash(p, W.col, 13, 9); G.fx.flash(e, W.col, 38, 7); G.fx.streaks(e, 40, W.col, 12, null, 1, 7, 0.018, 0.8); G.fx.mark(e, 1.7, W.col, 2.4); G.fx.warp.push({ pos: e.clone(), t: 0, life: 0.35, k: 0.7, r: 2.6 }); G.audio.rail(); this.cam.shake = Math.max(this.cam.shake, 0.4); this.vs -= d.dot(tangent(this.s, v)) * 2.4
  }
  shoot(dt, on) {
    if (!on || this.cd > 0 || this.dashT > 0.12 || !this.aim || this.dive?.ph === 'up') return; const G = this.G, W = WEAPONS[this.weapon]; if (this.energy < W.cost) { G.audio.empty(); this.cd = 0.3; if (this.weapon !== 1) { this.weapon = 1; G.hud.toast('Мало энергии: бластер') } return } this.energy -= W.cost; this.cd = W.rate; this.lastShot = 0; this.side++; G.stats.shots++; this.root.updateMatrixWorld(true)
    if (this.weapon === 4) return this.arc(W); if (this.weapon === 5) return this.rail(W); const S = this.weapon === 2 ? ['L', 'R'] : [this.side % 2 ? 'L' : 'R']
    for (const s of S) {
      const p = this.muzzle[s].getWorldPosition(new THREE.Vector3()), d = this.aim.clone().sub(p); if (d.lengthSq() < 1) d.copy(this.fwd); d.normalize(); const base = { s: this.s, col: W.col, dmg: W.dmg * (this.dive?.ph === 'air' ? 1.35 : 1), foe: false, k: [, 'blaster', 'scatter', 'boom', 'arc', 'rail', 'hole'][this.weapon] }; G.fx.p(p, v.set(0, 0, 0), W.col, this.weapon === 1 ? 0.7 : 1.2, 0.05, 1.5); G.fx.flash(p, W.col, this.weapon === 1 ? 6 : 17, 26); G.fx.streaks(p, this.weapon === 1 ? 3 : 9, W.col, 11, d, 0.45, 6, 0.011, 0.16)
      if (this.weapon === 1) { d.x += rand(-1, 1) * 0.007; d.y += rand(-1, 1) * 0.007; d.z += rand(-1, 1) * 0.007; G.fx.shoot({ ...base, pos: p, vel: d.multiplyScalar(74), r: 0.16, life: 1.3 }); G.audio.blaster(); this.cam.shake = Math.max(this.cam.shake, 0.035) }
      else if (this.weapon === 2) { for (let i = 0; i < 5; i++) { const k = d.clone().add(v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.085)).normalize(); G.fx.shoot({ ...base, pos: p.clone(), vel: k.multiplyScalar(rand(44, 54)), r: 0.24, life: 0.55, w: 1.1, len: 0.7 }) } this.cam.shake = Math.max(this.cam.shake, 0.14) }
      else if (this.weapon === 6) { G.fx.shoot({ ...base, pos: p, vel: d.multiplyScalar(19), r: 0.4, life: 0.85, aoe: 5, hole: true, w: 6, len: 1.2, trail: 0x9050ff }); G.audio.hole(); this.cam.shake = Math.max(this.cam.shake, 0.3); this.vs -= Math.cos(this.yaw) * 3 }
      else { const tg = this.target; G.fx.shoot({ ...base, pos: p, vel: d.multiplyScalar(24), r: 0.3, life: 3, w: 2, len: 1.1, aoe: 3.4, smoke: true, trail0: 0xff7a30, homing: (b, dt) => { const sp = Math.min(48, b.vel.length() + 50 * dt); if (tg && tg.hp > 0) b.vel.normalize().lerp(v.copy(tg.pos).sub(b.pos).normalize(), damp(7, dt)); b.vel.normalize().multiplyScalar(sp) } }); G.audio.rocket(); this.cam.shake = Math.max(this.cam.shake, 0.16) }
    } if (this.weapon === 2) G.audio.scatter()
  }
  /** Камера: сзади, внутри трубы, плавно догоняет поворот «низа». */
  camera(dt, cam, foes) {
    if (this.outT > 0) return this.outCam(dt, cam); const C = this.cam, want = this.camMode === 'horizon' ? 0 : this.a; const d = wrap(want - C.a); C.a = wrap(C.a + d * damp(this.flip ? 4.2 : 6.5, dt)); if (this.snap) { C.a = want }
    axes(this.s, C.a, e, n, t); const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch); const f = (this.fwd ??= new THREE.Vector3()).copy(t).multiplyScalar(cy * cp).addScaledVector(e, sy * cp).addScaledVector(n, sp); const right = v3.crossVectors(f, n).normalize(); const cu = v2.crossVectors(right, f).normalize()
    const focus = v.copy(this.mid).addScaledVector(n, 0.62); if (!this.focus || this.snap) this.focus = focus.clone(); else this.focus.lerp(focus, damp(20, dt)); const sprintK = clamp((this.speed - 7) / 3, 0, 1); C.dist = lerp(C.dist, this.sit ? 2.9 : this.G.inSafe ? 3.35 : this.aimW > 0.5 ? 2.75 : 3.05 + sprintK * 0.3, damp(5, dt)); C.kick *= 1 - damp(9, dt)
    const p = cam.position.copy(this.focus).addScaledVector(right, 0.42).addScaledVector(cu, 0.28 - C.kick).addScaledVector(f, -C.dist); locate(p, this.s - C.dist * cy, O); const lim = R - 0.55; if (O.r > lim) { center(O.s, v); p.sub(v); const ax = tangent(O.s, new THREE.Vector3()), al = p.dot(ax); p.addScaledVector(ax, -al).multiplyScalar(lim / O.r).addScaledVector(ax, al).add(v) }
    for (const dr of this.G.level.doors) if (dr.open < 0.5) { if (dr.s < this.s && O.s < dr.s + 0.5) p.addScaledVector(tangent(dr.s, new THREE.Vector3()), dr.s + 0.5 - O.s) }
    const lookAt = new THREE.Matrix4().lookAt(new THREE.Vector3(), f, cu); q.setFromRotationMatrix(lookAt); if (this.snap) cam.quaternion.copy(q); else cam.quaternion.copy(q); this.snap = false
    C.shake = Math.max(0, C.shake * Math.exp(-5.5 * dt) - dt * 0.02); const S = C.shake; cam.position.addScaledVector(right, rand(-1, 1) * S * 0.12).addScaledVector(cu, rand(-1, 1) * S * 0.12); cam.rotateZ(rand(-1, 1) * S * 0.03); const fov = 72 + sprintK * 7 + (this.dashT > 0 ? 6 : 0) - (this.dive?.ph === 'air' ? 7 : 0); C.fov = lerp(C.fov, fov, damp(6, dt)); if (Math.abs(cam.fov - C.fov) > 0.01) { cam.fov = C.fov; cam.updateProjectionMatrix() } cam.updateMatrixWorld()
    // Прицел: луч из центра экрана, лёгкий магнит к врагу
    let best = 1e9, tgt = null; const o = cam.position; for (const x of foes) { if (x.hp <= 0 || x.hidden) continue; v.copy(x.pos).sub(o); const al = v.dot(f); if (al < C.dist - 0.5 || al > 75) continue; const pd = Math.sqrt(Math.max(0, v.lengthSq() - al * al)), m = x.r + 0.12 + al * 0.018; if (pd < m && al < best) { best = al; tgt = x } }
    this.target = tgt; let dist = 70, hs = this.s; for (let k = C.dist + 0.6; k < 70; k += k < 20 ? 0.5 : 1.5) { v.copy(o).addScaledVector(f, k); locate(v, hs + 0.4 * cy, O); hs = O.s; if (O.r > R - 0.05) { dist = k; break } } if (tgt && best > dist + 1.5) { this.target = tgt = null } this.aim = tgt ? (tgt.def ? tgt.aimAt(o, f) : tgt.pos.clone()) : o.clone().addScaledVector(f, dist)
  }
}
Object.assign(Player.prototype, dive)
