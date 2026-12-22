import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { bend, worldBend, updateBend, projectBent, unprojectToWall } from './bend.js';
import { makeTextures } from './world/textures.js';
import { Space, findSpaceMaps } from './world/space.js';
import { World, polar, LENGTH, UNIT, R } from './world/sectors.js';
import { Hero } from './actors/hero.js';
import { EnemyFactory, wrap } from './actors/enemies.js';
import { Fx } from './fx.js';

const { clamp, lerp } = THREE.MathUtils, V = () => new THREE.Vector3();
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const WEAPONS = [
  { name: 'Бластер', rate: 0.13, dmg: 13, speed: 95, cost: 0, color: 0x40e8ff },
  { name: 'Плазма', rate: 0.42, dmg: 15, speed: 75, cost: 5, color: 0x7dff5a, pellets: 6 },
  { name: 'Ракеты', rate: 0.8, dmg: 95, speed: 42, cost: 14, color: 0xff9a3c, splash: 4.5 },
];
const v1 = V(), v2 = V(), v3 = V(), mv = new THREE.Vector2();

const FinalShader = {
  uniforms: { tDiffuse: { value: null }, hurt: { value: 0 }, time: { value: 0 }, speed: { value: 0 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float hurt,time,speed;varying vec2 u;
    void main(){vec2 d=u-.5;float r=dot(d,d);vec2 o=d*r*(.012+speed*.014);
    vec3 c=vec3(texture2D(tDiffuse,u-o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u+o).b);
    c*=1.-r*.85;c=mix(c,vec3(.75,.05,.02)*(.3+c),hurt*smoothstep(.06,.5,r));
    c+=(fract(sin(dot(u*vec2(1920.,1080.)+time*60.,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;gl_FragColor=vec4(c,1.);}`,
};

export class Game {
  constructor(canvas, input, audio, hud) {
    Object.assign(this, { input, audio, hud });
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0, 0.01);
    this.camera = new THREE.PerspectiveCamera(76, 1, 0.1, 1200); this.camUp = V(); this.camS = this.camA = 0; this.camPos = V(); this.look = V(); this.shake = 0;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt); this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.5, 0.85); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass()); this.final = new ShaderPass(FinalShader); this.composer.addPass(this.final);
    this.scale = Math.min(devicePixelRatio, 1.75); this.mode = 'menu'; this.time = 0; this.camMode = +(localStorage.getItem('st-cam') ?? 0); this.slow = 0;
    addEventListener('resize', () => this.resize());
  }

  init(assets, opts = {}) {
    const T = (this.T = makeTextures()), sc = this.scene;
    this.space = new Space(this.renderer, findSpaceMaps(assets)); sc.add(this.space.group);
    this.world = new World(assets, T); sc.add(this.world.group);
    const open = this.world.sectors.filter((s) => s.cfg.bays?.includes('glass'));
    this.space.buildDebris(open.map((s) => [s.start - 10, s.end + 10]), this.world.module, this.world.M.dark); sc.add(this.space.debris);
    this.hero = new Hero(assets, T, opts); sc.add(this.hero.group);
    this.fx = new Fx(sc); this.factory = new EnemyFactory(assets, T);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x333344, 0.5); this.sun = new THREE.DirectionalLight(0xdfeaff, 1.6); this.key = new THREE.PointLight(0xffffff, 60, 34, 1.5); this.back = new THREE.PointLight(0xffffff, 22, 18, 1.6);
    this.near = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 40, 20, 1.6); sc.add(l); return l; });
    sc.add(this.hemi, this.sun, this.sun.target, this.key, this.back);
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() } }, vertexShader: '#include <common>\nvarying vec2 u;void main(){u=uv;vec4 mvPosition=modelViewMatrix*vec4(position,1.);\n mvPosition.xy+=uBend*mvPosition.z*mvPosition.z;gl_Position=projectionMatrix*mvPosition;}', fragmentShader: 'uniform vec3 c;varying vec2 u;void main(){float d=length(u-.5)*2.;gl_FragColor=vec4(c*(pow(max(0.,1.-d),3.)*.8+exp(-d*14.)*1.6)*step(d,1.),1.);}' })); this.glow.scale.setScalar(46); this.glow.renderOrder = 4; sc.add(this.glow);
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1.75, 40, 28), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: '#include <common>\nvarying vec3 n,e,p;void main(){p=position;n=normalize(normalMatrix*normal);vec4 mvPosition=modelViewMatrix*vec4(position,1.);e=normalize(-mvPosition.xyz);\n mvPosition.xy+=uBend*mvPosition.z*mvPosition.z;gl_Position=projectionMatrix*mvPosition;}', fragmentShader: 'uniform float t,k;varying vec3 n,e,p;void main(){float f=pow(1.-abs(dot(n,e)),2.6);float h=smoothstep(.92,1.,sin(p.y*16.+t*7.)*.5+.5);gl_FragColor=vec4(vec3(.15,.9,1.)*(f*1.5+h*.18)*k,1.);}' })); sc.add(this.shield);
    this.waveMesh = new THREE.Mesh(new THREE.TorusGeometry(R - 0.45, 0.22, 10, 90), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 1.6, 0.3), fog: false, transparent: true, opacity: 0.85 })); this.waveMesh.visible = false; sc.add(this.waveMesh);
    this.pickMat = [0x39ff88, 0x40d8ff].map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.6), fog: false })); this.pickGeo = new THREE.OctahedronGeometry(0.32);
    this.buildEnv(); this.reset(0); this.resize();
  }

  /** Отражения для каждого отсека: маленькая сцена с его светом запекается в PMREM. */
  buildEnv() {
    const pm = new THREE.PMREMGenerator(this.renderer); bend.value.set(0, 0);
    for (const s of this.world.sectors) {
      const e = new THREE.Scene(), cfg = s.cfg, fog = new THREE.Color(cfg.fog), key = new THREE.Color(cfg.key), glass = cfg.bays?.includes('glass'), geo = new THREE.BoxGeometry(), M = (c, k) => new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k), side: THREE.DoubleSide });
      e.background = fog.clone().multiplyScalar(0.35).lerp(new THREE.Color(0x1a1c20), 0.45);
      const add = (m, p, q) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.scale.set(...q); e.add(o); };
      const st = M(key, 9), sc = M(new THREE.Color(cfg.strip), 7); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.4; for (const z of [-9, 0, 9]) add(i % 2 ? st : sc, [Math.sin(a) * 6, -Math.cos(a) * 6, z], [0.7, 0.7, 4]); }
      const dk = M(new THREE.Color(0x0b0c0e), 1); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; add(dk, [Math.sin(a) * 6.4, -Math.cos(a) * 6.4, 0], [1.6, 1.6, 30]); }
      add(M(fog, 2.6), [0, 0, -24], [7, 7, 1]); if (glass) add(M(new THREE.Color(0x5f9be0), 1.5), [-9, -11, 0], [26, 1, 40]);
      s.env = pm.fromScene(e, 0.02).texture;
    }
    pm.dispose();
  }

  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.scale); this.renderer.setSize(w, h, false); this.composer.setPixelRatio(this.scale); this.composer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.fov = w < h ? 88 : 76; this.camera.updateProjectionMatrix(); if (this.fx) this.fx.points.material.uniforms.h.value = (h * this.scale) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  // ---------- состояние ----------
  reset(sector) {
    for (const e of this.enemies ?? []) this.scene.remove(e.group); for (const p of this.picks ?? []) this.scene.remove(p.m);
    this.enemies = []; this.picks = []; this.shots = []; this.waves = []; this.queue = [];
    const old = this.player; this.player = { s: sector * LENGTH + 5, a: 0, h: 0, vh: 0, vs: 0, va: 0, hp: 100, energy: 100, lives: old?.lives ?? 3, score: old?.score ?? 0, weapon: old?.weapon ?? 0, cool: 0, aim: 0, recoil: 0, inv: 1.5, flip: 0, dead: 0, side: 0, tilt: 0, pos: V(), chest: V(), pitch: 0, combo: 0, comboT: 0 };
    this.camA = 0; this.camS = this.player.s; this.sector = null; this.boss = null; this.target = null; this.kills ??= 0;
    for (const s of this.world.sectors) {
      const g = s.gate, passed = s.index < sector; g.open = passed ? 1 : 0; g.opening = passed; g.lamp.color.setRGB(...(passed ? [0.2, 3, 1.4] : [3.5, 0.2, 0.1])); g.blades.forEach((b) => { b.visible = !passed; b.position.x = 0; }); g.hub.visible = !passed; s.pylons = [];
      if (passed) continue;
      for (let i = 0; i < s.cfg.pylons; i++) { const e = this.spawn('pylon', s.start + 46 + (i * (LENGTH - 66)) / Math.max(1, s.cfg.pylons - 1), i * 2.3 + s.index * 1.1 + 0.8, s); s.pylons.push(e); }
      [...s.cfg.enemies].forEach((c, i, l) => { const n = c === 'x' ? 2 : 1; for (let k = 0; k < n; k++) this.queue.push({ type: this.factory.resolve(c), s: s.start + 34 + (i * (LENGTH - 48)) / l.length + k * 3, a: i * 2.1 + k * 1.3 + s.index, sector: s }); });
      if (s.cfg.boss) this.queue.push({ type: 'boss', s: s.start + 80, a: Math.PI, sector: s, lead: 74 });
    }
    this.enterSector(this.world.sectors[sector], true);
  }
  start(sector = 0, fresh = true) { if (fresh) this.player = null; this.kills = 0; this.t0 = this.time; this.mode = 'play'; this.reset(sector); }
  spawn(type, s, a, sector, active = false) { const e = this.factory.make(type, s, a, sector); this.enemies.push(e); this.scene.add(e.group); e.place(0.016, this, 0, 10); if (active) { this.fx.shell(e.pos, 0xff4020, 2); e.cool = 1; } if (type === 'boss') this.boss = e; return e; }

  enterSector(s, quiet) {
    if (this.sector === s) return; const first = !this.sector; this.sector = s; this.scene.environment = s.env; const c = s.cfg;
    this.tgt = { fog: new THREE.Color(c.fog), key: new THREE.Color(c.key), strip: new THREE.Color(c.strip), glass: !!c.bays?.includes('glass') }; this.near.forEach((l) => l.color.copy(this.tgt.strip).lerp(this.tgt.key, 0.45));
    if (first) { this.scene.fog.color.copy(this.tgt.fog); this.scene.fog.density = c.density; this.key.color.copy(this.tgt.key); worldBend.set(...c.bend); }
    if (this.mode === 'play' || !quiet) this.hud.sector(s.index + 1, c.name);
    if (this.mode === 'play') { const best = Math.max(s.index, +(localStorage.getItem('st-sector') ?? 0)); localStorage.setItem('st-sector', best); }
  }

  // ---------- бой ----------
  dist(e) { return e.pos.distanceTo(this.player.chest); }
  hurt(d, from) {
    const p = this.player; if (p.inv > 0 || p.dead || this.mode !== 'play') return;
    if (this.shieldOn && p.energy > 0) { p.energy = Math.max(0, p.energy - d * 0.8); this.audio.hit(); this.shieldK = 1.8; return; }
    p.hp -= d; p.inv = 0.45; this.hurtK = 1; this.shake = Math.min(1, this.shake + 0.5); this.audio.hurt(); p.combo = 0;
    if (p.hp <= 0) { p.hp = 0; p.dead = 0.01; p.lives--; this.fx.burst(p.chest, 40, 0x40ffe0, 6, 0.3, 0.8); this.audio.boom(0.8); }
  }
  damage(e, d, silent) {
    if (e.hp <= 0) return; e.hp -= d; e.flash = 1; if (!silent) { this.audio.hit(); this.hud.hitmark(); }
    if (e.hp > 0) return;
    const p = this.player, boss = e.type === 'boss'; this.kills++; p.combo = Math.min(8, p.combo + 1); p.comboT = 4; if (!silent || e.type !== 'mine') p.score += Math.round(e.score * (1 + (p.combo - 1) * 0.25));
    this.fx.explode(e.pos, 0xff5522, boss ? 3 : e.type === 'pylon' ? 1.4 : 1); this.audio.boom(boss ? 2 : 1); this.shake = Math.min(1.2, this.shake + (boss ? 1.2 : clamp(6 / this.dist(e), 0, 0.5))); this.scene.remove(e.group); e.gone = true;
    if (e.type === 'mine' && this.dist(e) < 3.4) this.hurt(e.dmg);
    if (e.type === 'pylon') { const left = e.sector.pylons.filter((x) => x.hp > 0).length; this.hud.toast(left ? `Генератор уничтожен. Осталось: ${left}` : 'Шлюз открыт'); if (!left) { this.world.openGate(e.sector); this.audio.gate(); } }
    if (boss) { this.world.openGate(e.sector); this.boss = null; for (const o of this.enemies) if (o !== e && !o.gone) this.damage(o, 9999, true); for (let i = 0; i < 9; i++) setTimeout(() => { if (this.mode === 'win' || this.mode === 'play') { this.fx.explode(v1.randomDirection().multiplyScalar(3).add(e.pos).clone(), 0xff7722, 1.5); this.audio.boom(1.2); } }, i * 210); this.winT = 3; }
    else if (Math.random() < (e.type === 'pylon' ? 1 : 0.42) || p.hp < 35) this.drop(e, p.hp < 60 && Math.random() < 0.65 ? 0 : 1);
  }
  drop(e, kind) { const m = new THREE.Mesh(this.pickGeo, this.pickMat[kind]); this.scene.add(m); this.picks.push({ m, kind, s: e.s, a: e.a, t: 0 }); }
  enemyShot(e, speed, dmg, off = 0) {
    const dir = V().copy(this.player.chest).sub(e.pos).normalize(); if (off) dir.applyAxisAngle(v1.set(0, 0, 1).cross(dir).normalize(), off); dir.x += (Math.random() - 0.5) * 0.05; dir.y += (Math.random() - 0.5) * 0.05;
    const p = e.pos.clone().addScaledVector(dir, e.r); this.shots.push({ p, v: dir.multiplyScalar(speed), t: 3.2, foe: true, dmg, color: new THREE.Color(7, 0.5, 0.25), w: e.type === 'boss' ? 1.9 : 1.2, len: 0.9 }); this.fx.flash(p, 0xff3020, 18, 0.12); this.audio.enemyShot();
  }
  shockwave(s) { this.waves.push({ s, hit: false }); this.hud.toast('Ударная волна. Прыгай!'); this.audio.tone(70, 300, 0.7, 'sawtooth', 0.25); }
  shoot() {
    const p = this.player, w = WEAPONS[p.weapon]; if (p.cool > 0) return;
    if (p.energy < w.cost) { this.hud.toast('Мало энергии'); p.weapon = 0; return; }
    p.cool = w.rate; p.energy -= w.cost; p.recoil = 1; p.aim = 0.9; this.hero.gun.userData.tip.getWorldPosition(v1);
    const goal = this.target ? this.target.pos : this.aimPoint; v2.copy(goal).sub(v1); if (v2.z > -0.5 && !this.target) v2.set(0, 0, -1); v2.normalize();
    for (let i = 0; i < (w.pellets ?? 1); i++) { const d = v2.clone(); if (w.pellets) d.add(v3.randomDirection().multiplyScalar(0.12 * Math.random())).normalize(); this.shots.push({ p: v1.clone(), v: d.multiplyScalar(w.speed), t: w.pellets ? 0.6 : 1.6, dmg: w.dmg, splash: w.splash, home: this.target, color: new THREE.Color(w.color).multiplyScalar(5), w: w.splash ? 1.9 : w.pellets ? 0.9 : 0.8, len: w.splash ? 0.7 : 1.1 }); }
    this.fx.flash(v1, w.color, 30, 0.09); this.fx.burst(v1, 4, w.color, 2.5, 0.35, 0.1, 3); this.audio.shoot(p.weapon); this.shake = Math.max(this.shake, w.splash ? 0.25 : 0.05);
  }

  // ---------- кадр ----------
  update(dt) {
    this.time += dt; const I = this.input, p = this.player, play = this.mode === 'play' && !p.dead;
    if (this.mode === 'pause') return;
    I.move(mv); if (!play) mv.set(0, 0);
    if (play) {
      for (let i = 0; i < 3; i++) if (I.hit('Digit' + (i + 1))) p.weapon = i; if (I.wheel) p.weapon = (p.weapon + I.wheel + 3) % 3; if (I.hit('KeyQ')) p.weapon = (p.weapon + 1) % 3;
      if (I.hit('KeyC')) { this.camMode = 1 - this.camMode; localStorage.setItem('st-cam', this.camMode); this.hud.toast(this.camMode ? 'Камера: горизонт зафиксирован' : 'Камера: следует за героем'); }
    }
    // в режиме фиксированного горизонта «вправо» остаётся вправо на экране
    const sprint = I.sprint && mv.y > 0.2, max = sprint ? 16 : 10, slip = this.sector.cfg.slip ? 3.2 : 11, air = p.h > 0.02 || p.flip;
    const inv = this.camMode && Math.cos(p.a) < -0.25 ? -1 : 1;
    p.vs = damp(p.vs, mv.y * (mv.y < 0 ? 7 : max), air ? 2.5 : slip, dt); p.va = damp(p.va, mv.x * inv * 9.5, air ? 2.5 : slip, dt); p.side = damp(p.side, mv.x * inv, 8, dt);
    const r0 = this.world.radius(p.s, p.a);
    p.s += p.vs * dt; if (!p.flip) p.a += (p.va / 6) * dt;
    this.collide(p);
    // магнитные ботинки: прыжок и перелёт на противоположную стенку
    if (play && I.hit('Space')) {
      if (!air) { p.vh = 8.4; this.audio.jump(); this.fx.burst(p.pos, 14, 0xffa040, 3, 0.35, 0.3); }
      else if (!p.flip) { p.flip = 0.001; p.flip0 = p.h; this.audio.flip(); }
    }
    if (p.flip) {
      p.flip += dt / 0.55; if (p.flip >= 1) { p.a += Math.PI; p.flip = 0; p.h = 0; p.vh = 0; this.land(p, 1); }
    } else if (p.h > 0 || p.vh > 0) { p.vh -= 19 * dt; p.h += p.vh * dt; if (p.h <= 0) { p.h = 0; const hard = p.vh; p.vh = 0; this.land(p, -hard / 14); } }
    const e = p.flip ? p.flip * p.flip * (3 - 2 * p.flip) : 0, r1 = p.flip ? this.world.radius(p.s, p.a + Math.PI) : 0, rho = p.flip ? lerp(r0 - p.flip0, -r1, e) : r0 - p.h, g = this.hero.group;
    polar(rho, p.a, -p.s, p.pos); const slope = (this.world.radius(p.s, p.a + 0.16) - this.world.radius(p.s, p.a - 0.16)) / (0.32 * r0); p.tilt = damp(p.tilt, clamp(-Math.atan(slope), -0.6, 0.6), 12, dt);
    g.position.copy(p.pos); g.rotation.z = p.a + p.tilt + e * Math.PI; p.roll = p.a + e * Math.PI; p.chest.set(-Math.sin(g.rotation.z), Math.cos(g.rotation.z), 0).multiplyScalar(1.45).add(p.pos);
    // смерть и возрождение
    p.inv = Math.max(0, p.inv - dt); if (p.dead) { p.dead += dt; if (p.dead > 2.4) { if (p.lives <= 0) { this.mode = 'over'; this.hud.end(false, this); } else this.reset(this.sector.index); return; } }
    p.cool -= dt; p.aim = Math.max(0, p.aim - dt); p.recoil = Math.max(0, p.recoil - dt * 9); p.energy = Math.min(100, p.energy + dt * (this.shieldOn ? 0 : 3.5)); if ((p.comboT -= dt) < 0) p.combo = 0;
    this.shieldOn = play && (I.shield || I.keys.has('KeyE')) && p.energy > 1; if (this.shieldOn) p.energy = Math.max(0, p.energy - dt * 16); this.shieldK = damp(this.shieldK ?? 0, this.shieldOn ? 1 : 0, 12, dt); this.shield.position.copy(p.chest).addScaledVector(v1.set(-Math.sin(p.roll), Math.cos(p.roll), 0), -0.2); this.shield.visible = this.shieldK > 0.02; this.shield.material.uniforms.k.value = this.shieldK; this.shield.material.uniforms.t.value = this.time;

    this.updateCamera(dt); this.pickTarget(play);
    if (play && (I.fire || I.keys.has('KeyF') || I.keys.has('ControlLeft'))) { p.aim = 0.9; this.shoot(); }
    v1.copy(this.target ? this.target.pos : this.aimPoint).sub(p.chest); const upc = v1.x * -Math.sin(p.roll) + v1.y * Math.cos(p.roll); p.pitch = damp(p.pitch, clamp(Math.atan2(upc, Math.hypot(v1.z, 1)), -0.5, 1.0), 14, dt);
    const speed = Math.hypot(p.vs, p.va), step = this.hero.update(dt, { time: this.time, speed: air ? 0 : speed, forward: p.vs, side: p.side * (speed > 0.5 ? 1 : 0), air: !!air, aim: p.aim > 0, pitch: p.pitch, recoil: p.recoil, dead: !!p.dead, magnet: play && p.aim > 0, flip: p.flip }); g.visible = !(p.inv > 0 && !p.dead && this.mode === 'play' && Math.sin(this.time * 42) > 0.55);
    if (!air && speed > 2 && Math.sign(step) !== this.stepS) { this.stepS = Math.sign(step); if (this.mode === 'play') this.audio.step(); this.fx.burst(p.pos, 3, p.aim > 0 ? 0x40ff9a : 0xffa040, 1.6, 0.22, 0.25); }

    // появление врагов и их логика
    this.queue = this.queue.filter((q) => { if (this.mode !== 'play' || q.s - p.s > (q.lead ?? 72) || q.sector !== this.sector) return true; this.spawn(q.type, q.s, q.a, q.sector); return false; });
    let threat = 0; for (const x of [...this.enemies]) if (!x.gone) { const d = Math.abs(x.s - p.s); x.group.visible = d < 150 && x.sector.group.visible && x.pos.distanceTo(this.camera.position) > x.r + 1.4; if (d < 95 && this.mode !== 'menu') x.update(dt, this); if (d < 40 && x.type !== 'pylon') threat++; }
    this.enemies = this.enemies.filter((x) => !x.gone); this.threat = threat; if (this.mode === 'play') this.audio.music(threat > 0 || this.boss);
    this.updateShots(dt); this.updateHazards(dt, play);
    for (const k of [...this.picks]) { k.t += dt; polar(this.world.radius(k.s, k.a) - 0.9 - Math.sin(k.t * 3) * 0.12, k.a, -k.s, k.m.position); k.m.rotation.y += dt * 3; const d = k.m.position.distanceTo(p.chest); if (d < 4 && play) { k.s = damp(k.s, p.s, 6, dt); k.a += wrap(p.a - k.a) * (1 - Math.exp(-6 * dt)); } if (d < 1.4 && play) { if (k.kind) p.energy = Math.min(100, p.energy + 35); else p.hp = Math.min(100, p.hp + 25); this.audio.pickup(); this.fx.burst(k.m.position, 14, k.kind ? 0x40d8ff : 0x39ff88, 3, 0.3, 0.4); this.scene.remove(k.m); this.picks.splice(this.picks.indexOf(k), 1); } }
    if (this.winT) { this.winT -= dt; if (this.winT <= 0) { this.winT = 0; this.mode = 'win'; this.hud.end(true, this); } }
    this.enterSector(this.world.sectorAt(p.s)); this.atmosphere(dt); this.world.update(dt, p.s); this.space.update(dt, this.camera, this.time); this.fx.update(dt); this.fx.drawBolts(this.shots); this.hud.update(this);
    this.hurtK = damp(this.hurtK ?? 0, p.hp < 25 && !p.dead ? 0.35 + 0.15 * Math.sin(this.time * 6) : 0, 4, dt);
  }

  land(p, k) { this.audio.land(); this.fx.burst(polar(this.world.radius(p.s, p.a), p.a, -p.s, v1), 16, 0x50ffa0, 4 * clamp(k, 0.4, 1), 0.3, 0.35); this.shake = Math.max(this.shake, 0.12 * k); }

  collide(p) {
    const prev = this.world.sectorAt(p.s).start; p.s = Math.max(p.s, 2.2);
    for (const s of this.world.sectors) if (s.gate.open < 0.75) { p.s = Math.min(p.s, s.end - 2.2); break; }
    if (this.sector.cfg.boss) p.s = Math.min(p.s, this.sector.end - 3);
    const push = (s, a, r) => { if (p.h > 1.9 || p.flip) return; const x = p.s - s, y = wrap(p.a - a) * 5.6, l = Math.hypot(x, y); if (l < r && l > 1e-3) { p.s = s + (x / l) * r; p.a = a + ((y / l) * r) / 5.6; } };
    for (const o of this.sector.obstacles) push(o.s, o.a, o.r); for (const e of this.enemies) if (e.type === 'pylon') push(e.s, e.a, 1.5);
    return prev;
  }

  updateShots(dt) {
    const p = this.player;
    for (const b of this.shots) {
      b.t -= dt; if (b.home && !b.home.gone) { v1.copy(b.home.pos).sub(b.p).normalize().multiplyScalar(b.v.length()); b.v.lerp(v1, 1 - Math.exp(-9 * dt)); }
      v2.copy(b.p); b.p.addScaledVector(b.v, dt); const seg = v3.copy(b.p).sub(v2), L = seg.lengthSq(), near = (c) => { const t = clamp(v1.copy(c).sub(v2).dot(seg) / L, 0, 1); return v1.copy(v2).addScaledVector(seg, t).distanceTo(c); };
      if (b.foe) { if (!p.dead && near(p.chest) < (this.shieldOn ? 1.6 : 0.75)) { b.t = 0; this.fx.burst(b.p, 8, 0xff4020, 3, 0.25, 0.3); this.hurt(b.dmg); } }
      else for (const e of this.enemies) if (!e.gone && near(e.pos) < e.r + 0.15) { b.t = 0; this.fx.burst(b.p, 7, b.color, 4, 0.22, 0.25, 0.6); this.fx.flash(b.p, 0xffffff, 10, 0.08); if (b.splash) this.blast(b, e); this.damage(e, b.dmg); break; }
      if (b.splash && !b.foe) this.fx.spawn(b.p, v1.randomDirection(), 0xff9040, 0.7, 0.35, 2, 1.5);
      const wall = Math.hypot(b.p.x, b.p.y) > this.world.radius(-b.p.z, Math.atan2(b.p.x, -b.p.y)) - 0.05; let gate = false; for (const s of this.world.sectors) if (s.gate.open < 0.6 && -b.p.z > s.end - 0.6 && -v2.z <= s.end - 0.4) gate = true;
      if (b.t > 0 && (wall || gate)) { b.t = 0; this.fx.burst(b.p, 5, b.color, 3, 0.2, 0.25, 0.5); if (b.splash) this.blast(b); }
    }
    this.shots = this.shots.filter((b) => b.t > 0);
  }
  blast(b, skip) { this.fx.explode(b.p, 0xff9040, 0.8); this.audio.boom(0.6); for (const e of [...this.enemies]) if (e !== skip && !e.gone && e.pos.distanceTo(b.p) < b.splash) this.damage(e, b.dmg * 0.6, true); }

  updateHazards(dt, play) {
    const p = this.player; for (const l of this.sector.lasers) if (play && Math.abs(l.s - p.s) < 0.45 && p.h < 1.0 && !p.flip) { const d = (((p.a - l.a) % 6.2832) + 6.2832) % 6.2832; if (d < l.arc) this.hurt(16); }
    for (const w of this.waves) { w.s -= 15 * dt; if (play && !w.hit && Math.abs(w.s - p.s) < 0.6) { w.hit = true; if (p.h < 0.9 && !p.flip) this.hurt(24); } }
    this.waves = this.waves.filter((w) => w.s > p.s - 14 && w.s > this.sector.start + 1); const w = this.waves[0]; this.waveMesh.visible = !!w; if (w) { this.waveMesh.position.z = -w.s; this.waveMesh.material.opacity = 0.6 + 0.3 * Math.sin(this.time * 30); }
  }

  updateCamera(dt) {
    const p = this.player, menu = this.mode === 'menu', c = this.camera;
    if (menu) { const t = this.time * 0.12; this.camS = p.s; c.position.set(Math.sin(t) * 1.1 + 1.6, -R + 2.0, -p.s - 4.6); c.up.set(0, 1, 0); this.look.set(1.05, -R + 1.75, -p.s + 0.6); c.lookAt(this.look); c.updateMatrixWorld(); worldBend.set(0, 0); updateBend(c); return; }
    this.camS = damp(this.camS, p.s + p.vs * 0.06, 9, dt); this.camA = damp(this.camA, p.roll, p.flip ? 7 : 5.5, dt); const a = this.camA; let up, x, y;
    if (this.camMode) { const b = polar(1.7, a, 0, v1); x = b.x; y = b.y + 0.7; up = 0; this.look.set(b.x * 0.75, b.y * 0.75, -this.camS - 14); }
    else { const h = 2.15 + (p.flip ? 0 : p.h * 0.18); x = Math.sin(a) * (R - h - 1.55); y = -Math.cos(a) * (R - h - 1.55); up = a; polar(1.25, a, -this.camS - 14, this.look); }
    c.position.set(x, y, -this.camS + 5.7); if (this.camS < 7.5) c.position.z = Math.min(c.position.z, 1.6);
    this.shake = Math.max(0, this.shake - dt * 1.8); const k = this.shake ** 2 * 0.35; c.position.x += (Math.random() - 0.5) * k; c.position.y += (Math.random() - 0.5) * k;
    c.up.set(-Math.sin(up), Math.cos(up), 0); c.lookAt(this.look); const sp = clamp((p.vs - 10) / 6, 0, 1); const f = (innerWidth < innerHeight ? 88 : 76) + sp * 8; if (Math.abs(c.fov - f) > 0.05) { c.fov = damp(c.fov, f, 5, dt); c.updateProjectionMatrix(); } c.updateMatrixWorld();
    this.final.uniforms.speed.value = damp(this.final.uniforms.speed.value, sp, 5, dt);
    const [bx, by] = this.sector.cfg.bend; worldBend.set(damp(worldBend.x, bx, 0.8, dt), damp(worldBend.y, by, 0.8, dt)); updateBend(c);
  }

  pickTarget(play) {
    const I = this.input, auto = I.touch || I.mouseIdle > 4; this.aimPoint = unprojectToWall(auto ? v1.set(0, 0.05, 0) : I.mouse, this.camera, R, this.aimPoint ?? V());
    let best = null, score = 1; if (play) for (const e of this.enemies) { if (e.gone || e.s < this.player.s - 1 || e.s - this.player.s > 80 || !e.group.visible) continue; projectBent(e.pos, this.camera, v2); if (v2.z > 1) continue; const dx = (v2.x - (auto ? 0 : I.mouse.x)) * this.camera.aspect, dy = v2.y - (auto ? 0 : I.mouse.y), size = (e.r * 1.5) / Math.max(3, e.s - this.player.s + 5), lim = auto ? 1.6 : 0.13 + size; const d = Math.hypot(dx, dy) / lim + (auto ? (e.s - this.player.s) / 60 : 0); if (d < score) { score = d; best = e; } }
    this.target = best;
  }

  atmosphere(dt) {
    const p = this.player, f = this.scene.fog, t = this.tgt, c = this.sector.cfg, k = 1 - Math.exp(-1.6 * dt); f.color.lerp(t.fog, k); f.density = lerp(f.density, c.density, k); this.key.color.lerp(t.key, k);
    const x = -Math.sin(this.camA), y = Math.cos(this.camA); this.key.position.set(x * 3.4, y * 3.4, -p.s - 5); this.back.position.set(x * 1.2, y * 1.2, -p.s + 5); this.back.color.copy(this.key.color); this.key.intensity = 70; this.back.intensity = 26;
    this.near.forEach((l, i) => { const n = Math.ceil(p.s / UNIT) + i; polar(4.4, i * 2.2 + n * 1.3, -n * UNIT + 6, l.position); });
    this.sun.position.set(-60, 120, -p.s + 80); this.sun.target.position.set(0, 0, -p.s); this.sun.target.updateMatrixWorld(); this.sun.intensity = lerp(this.sun.intensity, t.glass ? 1.8 : 0.25, k); this.hemi.color.copy(f.color).lerp(t.key, 0.5); this.hemi.intensity = 0.7;
    let end = p.s + 150; for (const s of this.world.sectors) if (!s.gate.opening && s.end > p.s) { end = Math.min(end, s.end - 1.5); break; } this.glow.position.set(0, 0, -end); this.glow.quaternion.copy(this.camera.quaternion); this.glow.material.uniforms.c.value.copy(f.color).multiplyScalar(clamp((end - p.s) / 110, 0, 1) * 1.1); this.glow.scale.setScalar(end < p.s + 149 ? 26 : 46);
  }

  render(dt) {
    this.final.uniforms.hurt.value = this.hurtK ?? 0; this.final.uniforms.time.value = this.time % 10; this.composer.render(dt);
    // понижаем разрешение, если кадр не укладывается в бюджет
    if (!document.hidden && this.auto !== false) { this.slow = dt > 0.024 ? this.slow + 1 : Math.max(0, this.slow - 0.5); if (this.slow > 60 && this.scale > 0.6) { this.scale = Math.max(0.6, this.scale - 0.2); this.slow = 0; this.resize(); } }
  }
}
