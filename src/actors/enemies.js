import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polar } from '../world/sectors.js';
import { std } from '../world/textures.js';

const v = new THREE.Vector3(), PI = Math.PI;
export const wrap = (a) => { a = (a + PI) % (2 * PI); return a < 0 ? a + PI : a - PI; };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

const TYPES = {
  robot: { hp: 55, r: 1.15, speed: 6.5, score: 150, size: 2.1, dmg: 14 },
  monster: { hp: 90, r: 1.25, speed: 9.5, score: 250, size: 2.7, dmg: 20 },
  drone: { hp: 34, r: 0.95, speed: 5, score: 120, dmg: 10 },
  mine: { hp: 22, r: 0.95, speed: 9, score: 80, dmg: 26 },
  pylon: { hp: 70, r: 1.1, speed: 0, score: 200, size: 2.6, dmg: 0 },
  boss: { hp: 1500, r: 3.0, speed: 4, score: 5000, size: 6.2, dmg: 28 },
};

export class EnemyFactory {
  constructor(assets, T) {
    this.a = assets; this.M = { red: new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 0.03, 0.02), fog: false }), shell: std(T.metal, { color: 0x4a2a26, roughness: 0.8 }), dark: std(T.metal, { color: 0x33333a }) };
    this.sizes = {};
    for (const k of ['robot', 'monster']) if (assets[k]) { const s = assets[k].scene; s.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.material.envMapIntensity = 1.6; } }); const b = new THREE.Box3().setFromObject(s, true); this.sizes[k] = { h: b.max.y - b.min.y, y: b.min.y, x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2 }; }
    if (assets.robot) assets.robot.scene.traverse((o) => { if (o.isMesh) { o.material.emissive.setRGB(1, 0.12, 0.06); o.material.emissiveIntensity = 2.4; o.material.color.setScalar(1.5); } });
    const ex = assets.props?.scene.children.length ? [] : null;
    if (ex) assets.props.scene.traverse((o) => { if (o.isMesh) { o.material.emissiveIntensity = 3; ex.push(o); } });
    this.props = ex;
    this.tentacle = new THREE.CapsuleGeometry(0.075, 0.3, 4, 8); this.tentacle.translate(0, -0.18, 0);
    const sp = [new THREE.OctahedronGeometry(0.55, 0)];
    for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const c = new THREE.ConeGeometry(0.34, 1.0, 4); c.translate(0, 0.72, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.set(...d))); sp.push(c.toNonIndexed()); }
    for (let i = 0; i < 8; i++) { const c = new THREE.ConeGeometry(0.13, 0.55, 4); c.translate(0, 0.62, 0); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).normalize())); sp.push(c.toNonIndexed()); }
    this.mineGeo = mergeGeometries(sp); this.mineGeo.computeVertexNormals();
  }
  resolve(ch) { return { r: 'robot', m: this.a.monster ? 'monster' : 'robot', d: 'drone', x: 'mine' }[ch]; }

  model(type) {
    const g = new THREE.Group(), out = { g };
    if (type === 'robot' || type === 'boss' || type === 'monster') {
      const key = type === 'monster' ? 'monster' : 'robot', a = this.a[key];
      if (a) {
        const m = SkeletonUtils.clone(a.scene), z = this.sizes[key], k = TYPES[type].size / z.h, w = new THREE.Group();
        m.position.set(-z.x, -z.y, -z.z); w.add(m); w.scale.setScalar(k); g.add(w);
        const mix = (out.mixer = new THREE.AnimationMixer(m)), find = (re) => a.animations.find((c) => re.test(c.name)), run = find(/run|walk|move|crawl/i) ?? a.animations[0], idle = find(/idle|stand/i) ?? run;
        if (run) { out.run = mix.clipAction(run); out.idle = mix.clipAction(idle); out.run.play(); out.idle.play(); out.run.time = Math.random(); }
        const atk = find(/attack|bite|hit|punch/i); if (atk) { out.attack = mix.clipAction(atk); out.attack.setLoop(THREE.LoopOnce); }
      } else { const b = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), this.M.dark), e = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), this.M.red); b.position.y = 1.2; e.position.set(0, 1.2, 0.85); g.add(b, e); g.scale.setScalar(TYPES[type].size / 2.2); }
    } else if (type === 'drone') {
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), this.M.shell), eye = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), this.M.red), rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.07, 8, 24), this.M.dark);
      eye.position.z = 0.42; rim.position.z = 0.42; g.add(core, eye, rim); out.chains = [];
      for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; let p = g; const ch = []; for (let j = 0; j < 5; j++) { const b = new THREE.Group(); b.add(new THREE.Mesh(this.tentacle, this.M.shell)); b.scale.setScalar(j ? 0.88 : 1); if (j) b.position.y = -0.36; else { b.position.set(Math.cos(a) * 0.36, Math.sin(a) * 0.36, -0.1); b.rotation.set(0, 0, a + PI / 2); } p.add(b); p = b; ch.push(b); } out.chains.push(ch); }
    } else if (type === 'mine') {
      out.spin = new THREE.Group(); out.spin.add(new THREE.Mesh(this.mineGeo, this.M.dark)); const bar = new THREE.BoxGeometry(0.1, 1.5, 0.1); for (const r of [[0, 0, 0], [0, 0, PI / 2], [PI / 2, 0, 0]]) { const b = new THREE.Mesh(bar, this.M.red); b.rotation.set(...r); b.scale.setScalar(0.8); out.spin.add(b); }
      const cross = new THREE.BoxGeometry(0.07, 1.0, 0.07); for (const r of [0, PI / 2]) { const b = new THREE.Mesh(cross, this.M.red); b.rotation.z = r; b.position.z = 0.36; out.spin.add(b); } g.add(out.spin);
    } else if (type === 'pylon') {
      if (this.props?.length) { const s = this.props[(this.pi = (this.pi ?? -1) + 1) % this.props.length], m = new THREE.Mesh(s.geometry, s.material), b = new THREE.Box3().setFromBufferAttribute(s.geometry.attributes.position); s.updateWorldMatrix(true, false); b.applyMatrix4(s.matrixWorld); const w = new THREE.Group(); m.applyMatrix4(s.matrixWorld); m.position.x -= (b.min.x + b.max.x) / 2; m.position.y -= b.min.y; m.position.z -= (b.min.z + b.max.z) / 2; w.add(m); w.scale.setScalar(TYPES.pylon.size / (b.max.y - b.min.y)); g.add(w); } else { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.8, 2.6, 8), this.M.dark), e = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 8), this.M.red); m.position.y = 1.3; e.position.y = 1.7; g.add(m, e); }
    }
    return out;
  }
  make(type, s, a, sector) { return new Enemy(this, type, s, a, sector); }
}

export class Enemy {
  constructor(f, type, s, a, sector) {
    Object.assign(this, { type, s, a, sector, ...TYPES[type] }); this.maxHp = this.hp; this.h = type === 'drone' ? 3.4 : type === 'mine' ? 1.6 : 0; this.m = f.model(type); this.group = this.m.g; this.cool = 1 + Math.random() * 2; this.melee = 0; this.t = Math.random() * 9; this.flash = 0; this.pos = new THREE.Vector3(); this.awake = false; this.vs = this.va = 0; this.yaw = PI; this.moving = 0; this.phase = 0; this.side = Math.random() < 0.5 ? -1 : 1;
  }
  get center() { return this.type === 'mine' || this.type === 'drone' ? 0 : this.type === 'boss' ? 3.4 : 1.15; }

  update(dt, G) {
    const p = G.player, ds = this.s - p.s, da = wrap(p.a - this.a), type = this.type; this.t += dt; this.cool -= dt; this.melee -= dt; this.flash = Math.max(0, this.flash - dt * 6);
    const far = Math.abs(ds), range = Math.hypot(ds, da * 5), alive = !p.dead;
    let ts = 0, ta = 0;
    if (type === 'robot' || type === 'monster') {
      const chase = type === 'monster' || (this.cool < 0.5 && far < 10);
      const want = chase ? 0 : 11 + 4 * Math.sin(this.t * 0.4 + this.side);
      ts = THREE.MathUtils.clamp((want - ds) * 1.4, -1, 1) * this.speed; if (range < 2.2) ts = 0;
      ta = (THREE.MathUtils.clamp(da * 2, -1, 1) * this.speed * 0.6 + (chase ? 0 : Math.sin(this.t * 0.9) * this.speed * 0.5)) / 6;
      if (alive && this.melee < 0 && G.dist(this) < this.r + 1.35) { this.melee = 1.1; this.m.attack?.reset().play(); G.hurt(this.dmg, this.pos); G.fx.burst(p.chest, 12, 0xff5030, 5, 0.25, 0.4); }
      if (type === 'robot' && alive && this.cool < 0 && ds > 3 && ds < 46) { this.cool = 1.7 + Math.random() * 1.4; G.enemyShot(this, 26, 9); }
    } else if (type === 'drone') {
      ts = THREE.MathUtils.clamp((14 + 4 * Math.sin(this.t * 0.7) - ds), -1, 1) * this.speed; ta = (da * 0.7 + Math.sin(this.t * 1.1) * 0.9 * this.side) * 0.8; this.h = 3.2 + Math.sin(this.t * 1.6) * 0.9;
      if (alive && this.cool < 0 && ds > 2 && ds < 50) { this.burst = (this.burst ?? 0) + 1; this.cool = this.burst % 3 ? 0.17 : 2.4; G.enemyShot(this, 30, 6); }
    } else if (type === 'mine') {
      const near = G.dist(this) < 15 && alive; if (near) { this.armed = Math.min(1, (this.armed ?? 0) + dt * 0.8); ts = -Math.sign(ds) * this.speed * this.armed * Math.min(1, far); ta = THREE.MathUtils.clamp(da * 3, -1, 1) * this.armed; this.h = damp(this.h, p.h + 1.2, 1.5, dt); } else ta = 0.12 * this.side;
      if (G.dist(this) < 1.9 && alive) { G.damage(this, 999, true); return; }
    } else if (type === 'boss') this.boss(dt, G, ds, da);
    this.vs = damp(this.vs, ts, 5, dt); this.va = damp(this.va, ta, 5, dt); this.s += this.vs * dt; this.a += this.va * dt;
    if (type !== 'pylon') this.s = THREE.MathUtils.clamp(this.s, this.sector.start + 3, this.sector.end - (type === 'boss' ? 8 : 2.5));
    if (type === 'robot' || type === 'monster') for (const o of G.enemies) if (o !== this && o.type === type) { const x = this.s - o.s, y = wrap(this.a - o.a) * 5.5, l = Math.hypot(x, y); if (l < 2.4 && l > 0.01) { this.s += (x / l) * dt * 3; this.a += (y / l) * dt * 0.5; } }
    this.place(dt, G, da, ds);
  }

  boss(dt, G, ds, da) {
    const hp = this.hp / this.maxHp, p = G.player, rage = hp < 0.35 ? 1.6 : hp < 0.7 ? 1.25 : 1; this.phase += dt * rage;
    this.vs = damp(this.vs, THREE.MathUtils.clamp(19 - ds, -1, 1) * 5, 3, dt); this.va = damp(this.va, THREE.MathUtils.clamp(da, -1, 1) * 0.55 * rage, 3, dt); this.s += this.vs * dt; this.a += this.va * dt;
    if (p.dead || ds > 60) return;
    if (this.cool < 0) { this.volley = (this.volley ?? 0) + 1; this.cool = (this.volley % 6 ? 0.22 : 1.6) / rage; G.enemyShot(this, 32, 8, (this.volley % 3 - 1) * 0.1); }
    if (this.phase > 5) { this.phase = 0; this.wave = (this.wave ?? 0) + 1; if (this.wave % 2) G.shockwave(this.s); else for (let i = 0; i < 2; i++) G.spawn('mine', this.s - 3, this.a + (i ? 1.4 : -1.4), this.sector, true); if (hp < 0.6 && this.wave % 3 === 0) G.spawn('robot', this.s - 4, this.a + PI, this.sector, true); }
  }

  place(dt, G, da, ds) {
    const r = G.world.radius(this.s, this.a) - this.h, g = this.group, m = this.m; polar(r, this.a, -this.s, g.position); g.rotation.z = this.a;
    const float = this.type === 'drone' || this.type === 'mine'; this.pos.copy(g.position); if (!float) this.pos.addScaledVector(v.set(-Math.sin(this.a), Math.cos(this.a), 0), this.center);
    if (this.type === 'pylon') return;
    // модель смотрит на игрока вдоль поверхности
    const yaw = Math.atan2(da * 6, ds); this.yaw += wrap(yaw - this.yaw) * (1 - Math.exp(-7 * dt)); g.children[0] && !float && (g.children[0].rotation.y = this.yaw);
    if (m.mixer) { const sp = Math.min(1, Math.hypot(this.vs, this.va * 6) / this.speed); this.moving = damp(this.moving, sp, 8, dt); if (m.run) { if (m.idle !== m.run) { m.run.setEffectiveWeight(Math.max(0.001, this.moving)); m.idle.setEffectiveWeight(1 - this.moving); } m.run.timeScale = this.type === 'boss' ? 0.7 : 0.6 + this.moving; } m.mixer.update(dt); }
    if (m.chains) { g.lookAt(G.player.chest); m.chains.forEach((c, i) => c.forEach((b, j) => { b.rotation.x = -0.55 + (j ? 0.32 : 0.1) + Math.sin(this.t * 3 + i * 1.7 - j * 0.7) * 0.24; if (j) b.rotation.z = Math.cos(this.t * 2.1 + i - j * 0.6) * 0.16; })); }
    if (m.spin) { m.spin.rotation.x += dt * (0.5 + (this.armed ?? 0) * 5); m.spin.rotation.y += dt * 0.8; m.spin.scale.setScalar(1 + (this.armed ?? 0) * 0.12 * Math.sin(this.t * 22)); }
    const k = 1 + this.flash * 0.09; if (!float) g.scale.setScalar(k);
  }
}
