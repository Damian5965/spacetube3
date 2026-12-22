import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Animator, autoRig, findBones, makeSkeleton } from './rig.js';
import { std } from '../world/textures.js';

export const HERO_HEIGHT = 2.5;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Встроенный герой в стиле референсов. Работает, пока не загружен Sci_Fi_Costume. */
function buildDefault(T) {
  const armor = std(T.metal, { color: 0xd8571a, metalness: 0.55, roughness: 0.85 }), dark = std(T.metal, { color: 0x24262b, metalness: 0.35, roughness: 1.2 }), steel = std(T.metal, { color: 0x8c8f94 });
  const cyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 3.2, 2.6) }), visor = new THREE.MeshStandardMaterial({ color: 0x0b2a33, metalness: 1, roughness: 0.08, emissive: 0x0f6f78, emissiveIntensity: 0.7 });
  const J = { hips: V(0, 1.0, 0), spine: V(0, 1.12, 0), chest: V(0, 1.3, 0), neck: V(0, 1.56, -0.01), head: V(0, 1.63, 0) };
  for (const [S, s] of [['L', 1], ['R', -1]]) Object.assign(J, { ['upperArm' + S]: V(s * 0.245, 1.49, -0.01), ['foreArm' + S]: V(s * 0.29, 1.2, -0.01), ['hand' + S]: V(s * 0.3, 0.92, 0.01), ['thigh' + S]: V(s * 0.115, 0.95, 0), ['shin' + S]: V(s * 0.125, 0.53, 0.01), ['foot' + S]: V(s * 0.13, 0.11, -0.01) });
  const B = makeSkeleton(J), root = new THREE.Group(); root.add(B.hips);
  const put = (bone, geo, mat, p, r = [0, 0, 0], s) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p).sub(J[bone]); m.rotation.set(...r); if (s) m.scale.set(...s); B[bone].add(m); return m; };
  const rb = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, r), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 16);
  // торс
  put('hips', cap(0.135, 0.1), dark, [0, 0.98, 0], [0, 0, 1.57]); put('hips', rb(0.36, 0.09, 0.25), steel, [0, 1.07, 0]);
  for (const x of [-0.15, -0.05, 0.05, 0.15]) put('hips', rb(0.075, 0.085, 0.05, 0.015), dark, [x, 1.07, -0.14]);
  put('spine', cap(0.13, 0.1), dark, [0, 1.17, 0]); for (const y of [1.14, 1.2]) put('spine', rb(0.27, 0.045, 0.26, 0.02), armor, [0, y, 0]);
  put('chest', rb(0.4, 0.3, 0.27, 0.07), armor, [0, 1.38, 0.005]); put('chest', rb(0.3, 0.13, 0.09, 0.03), armor, [0, 1.41, 0.125], [-0.16, 0, 0]); put('chest', rb(0.44, 0.07, 0.23, 0.03), dark, [0, 1.515, 0]);
  put('chest', rb(0.1, 0.035, 0.02, 0.008), cyan, [0.08, 1.43, 0.175], [-0.16, 0, 0]);
  // ранец и светящийся позвоночник
  put('chest', rb(0.3, 0.32, 0.12, 0.04), armor, [0, 1.36, -0.17]); put('chest', rb(0.09, 0.36, 0.05, 0.02), dark, [0, 1.35, -0.235]);
  for (let i = 0; i < 6; i++) put('chest', rb(0.055, 0.032, 0.02, 0.008), cyan, [0, 1.22 + i * 0.052, -0.262]);
  for (const x of [-0.12, 0.12]) { put('chest', new THREE.CylinderGeometry(0.035, 0.035, 0.26, 14), steel, [x, 1.33, -0.225]); put('chest', rb(0.055, 0.05, 0.05, 0.015), dark, [x, 1.49, -0.21]); }
  // шлем
  put('neck', new THREE.CylinderGeometry(0.075, 0.095, 0.1, 18), dark, [0, 1.58, 0]);
  put('head', new THREE.SphereGeometry(0.135, 32, 24), armor, [0, 1.73, -0.005], [0, 0, 0], [0.94, 1.06, 1.08]); put('head', new THREE.SphereGeometry(0.125, 28, 18, 0, Math.PI, 1.05, 0.85), visor, [0, 1.735, 0.025], [0, 0, 0], [1, 1.05, 1.1]);
  put('head', rb(0.05, 0.13, 0.27, 0.02), dark, [0, 1.81, -0.01]); put('head', rb(0.2, 0.07, 0.12, 0.025), steel, [0, 1.64, 0.075]); put('head', rb(0.09, 0.025, 0.02, 0.008), cyan, [0, 1.7, -0.152]);
  for (const x of [-0.13, 0.13]) put('head', new THREE.CylinderGeometry(0.045, 0.045, 0.035, 18), steel, [x, 1.725, 0], [0, 0, 1.57]);
  const boots = [];
  for (const [S, s] of [['L', 1], ['R', -1]]) {
    const u = 'upperArm' + S, f = 'foreArm' + S, h = 'hand' + S, t = 'thigh' + S, k = 'shin' + S, a = 'foot' + S;
    put(u, new THREE.SphereGeometry(0.115, 22, 16), armor, [s * 0.265, 1.5, -0.01], [0, 0, s * -0.25], [1, 0.95, 1.05]); put(u, rb(0.13, 0.03, 0.2, 0.012), steel, [s * 0.285, 1.42, -0.01], [0, 0, s * 0.12]);
    put(u, cap(0.056, 0.2), dark, [s * 0.27, 1.34, -0.01], [0, 0, s * 0.15]); put(f, new THREE.SphereGeometry(0.063, 16, 12), steel, [s * 0.29, 1.2, -0.01]);
    put(f, cap(0.052, 0.18), dark, [s * 0.295, 1.07, 0]); put(f, rb(0.125, 0.19, 0.135, 0.035), armor, [s * 0.302, 1.06, 0]); put(f, rb(0.02, 0.1, 0.05, 0.008), cyan, [s * 0.366, 1.06, 0]);
    put(h, rb(0.075, 0.1, 0.1, 0.028), dark, [s * 0.302, 0.88, 0.01]); put(h, rb(0.03, 0.06, 0.035, 0.012), dark, [s * 0.262, 0.875, 0.045]);
    put(t, cap(0.088, 0.27), dark, [s * 0.12, 0.76, 0.005]); put(t, rb(0.165, 0.25, 0.17, 0.045), armor, [s * 0.132, 0.77, 0.018]); if (s < 0) put(t, rb(0.06, 0.2, 0.13, 0.02), steel, [-0.225, 0.8, 0]);
    put(k, new THREE.SphereGeometry(0.082, 18, 14), steel, [s * 0.125, 0.535, 0.03]); put(k, cap(0.066, 0.24), dark, [s * 0.127, 0.34, 0]);
    put(k, rb(0.155, 0.3, 0.17, 0.045), armor, [s * 0.128, 0.31, 0.005]); put(k, rb(0.05, 0.22, 0.03, 0.012), steel, [s * 0.128, 0.32, -0.09]);
    put(a, rb(0.155, 0.12, 0.31, 0.04), armor, [s * 0.13, 0.085, 0.045]); put(a, rb(0.165, 0.05, 0.33, 0.015), dark, [s * 0.13, 0.03, 0.045]);
    const glow = new THREE.MeshBasicMaterial({ color: 0xffa030 }); boots.push(glow);
    for (const z of [-0.06, 0.05, 0.15]) put(a, rb(0.11, 0.014, 0.05, 0.005), glow, [s * 0.13, 0.004, z]); put(a, rb(0.1, 0.05, 0.02, 0.008), glow, [s * 0.13, 0.08, -0.115]);
  }
  root.scale.setScalar(HERO_HEIGHT / 1.88);
  return { root, map: B, boots };
}

function buildGun(T) {
  const g = new THREE.Group(), m = std(T.metal, { color: 0x3a3d44 }), a = std(T.metal, { color: 0xc4571f, metalness: 0.5 }), c = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.6, 3) });
  const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); g.add(o); };
  add(new RoundedBoxGeometry(0.09, 0.14, 0.5, 3, 0.02), m, 0, 0.07, 0.12); add(new RoundedBoxGeometry(0.1, 0.07, 0.3, 3, 0.02), a, 0, 0.15, 0.08);
  add(new THREE.CylinderGeometry(0.032, 0.04, 0.36, 16).rotateX(Math.PI / 2), m, 0, 0.08, 0.5); add(new THREE.TorusGeometry(0.045, 0.012, 8, 20), c, 0, 0.08, 0.6); add(new RoundedBoxGeometry(0.105, 0.03, 0.16, 2, 0.01), c, 0, 0.07, 0.16);
  const tip = new THREE.Object3D(); tip.position.set(0, 0.08, 0.72); g.add(tip); g.userData.tip = tip;
  return g;
}

const CLIPS = { idle: /idle|stand|breath/i, run: /run|jog|sprint/i, walk: /walk/i, jump: /jump|fall|air/i, shoot: /shoot|fire|aim|attack/i, dead: /death|dead|die/i };

export class Hero {
  constructor(assets, T, { forceAutoRig = false } = {}) {
    this.group = new THREE.Group(); // начало координат в подошвах, лицом к −Z
    this.body = new THREE.Group(); this.body.rotation.y = Math.PI; this.group.add(this.body);
    const g = assets.hero_anims ?? assets.hero;
    let rig;
    this.source = 'built-in';
    if (g) {
      const map = findBones(g.scene);
      rig = map ? { root: g.scene, map } : autoRig(g.scene);
      this.source = map ? 'skeleton' : 'auto-rig';
      rig.root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      const box = new THREE.Box3().setFromObject(rig.root, true), k = HERO_HEIGHT / (box.max.y - box.min.y), wrap = new THREE.Group();
      rig.root.position.sub(V((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2)); wrap.scale.setScalar(k); wrap.add(rig.root); rig.wrap = wrap;
    } else rig = buildDefault(T);
    if (forceAutoRig && !g) { const r = autoRig(rig.root); rig = { root: r.root, map: r.map }; this.source = 'auto-rig'; }
    this.boots = rig.boots ?? []; this.map = rig.map;
    this.body.add(rig.wrap ?? rig.root);
    this.anim = new Animator(rig.root, rig.map);
    if (g?.animations.length) this.setupClips(rig.root, g.animations);
    this.gun = buildGun(T); this.group.add(this.gun);
    this.bootLight = new THREE.PointLight(0xffa040, 3, 5, 1.8); this.bootLight.position.y = 0.25; this.group.add(this.bootLight);
    // свечение подошв рисуется у стоп любой модели
    const sm = () => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(1, 0.55, 0.15) }, k: { value: 1 } }, vertexShader: '#include <common>\nvarying vec2 u;void main(){u=uv;vec4 mvPosition=modelViewMatrix*vec4(position,1.);\n mvPosition.xy+=uBend*mvPosition.z*mvPosition.z;gl_Position=projectionMatrix*mvPosition;}', fragmentShader: 'uniform vec3 c;uniform float k;varying vec2 u;void main(){float d=length(u-.5)*2.;gl_FragColor=vec4(c*k*pow(max(0.,1.-d),2.2),1.);}' }));
    this.pads = ['footL', 'footR'].map((f) => { const m = sm(); m.rotation.x = -Math.PI / 2; m.scale.setScalar(1.5); this.group.add(m); return [m, rig.map[f]]; });
    this.tmp = V(0, 0, 0); this.q = new THREE.Quaternion();
  }

  setupClips(root, clips) {
    this.mixer = new THREE.AnimationMixer(root); this.actions = {};
    for (const [k, re] of Object.entries(CLIPS)) {
      const c = clips.find((x) => re.test(x.name)); if (!c) continue;
      const hips = this.map.hips?.name, clip = c.clone();
      // корневое смещение убираем: героя двигает игра
      for (const t of clip.tracks) if (t.name === `${hips}.position`) for (let i = 0; i < t.values.length; i += 3) { t.values[i] = t.values[0]; t.values[i + 2] = t.values[2]; }
      const a = (this.actions[k] = this.mixer.clipAction(clip)); if (k === 'dead') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    }
    this.actions.run ??= this.actions.walk;
    this.hasClips = !!(this.actions.run && this.actions.idle);
  }

  play(name) {
    const a = this.actions[name] ?? this.actions.idle; if (a === this.cur) return a;
    a.reset().fadeIn(0.15).play(); this.cur?.fadeOut(0.15); this.cur = a; return a;
  }

  update(dt, s) {
    const step = this.anim.update(dt, s);
    if (this.hasClips) {
      const key = s.dead ? 'dead' : s.air ? 'jump' : s.speed > 0.5 ? 'run' : 'idle';
      if (this.actions[key] || key !== 'dead') { const a = this.play(this.actions[key] ? key : 'run'); if (key === 'run') a.timeScale = (s.speed / 9) * (s.forward < -0.1 ? -1 : 1); this.mixer.update(dt); }
      if (s.aim && !this.actions.shoot) { this.anim.arm('R', 1.36 + s.pitch, 0.16 + s.recoil * 0.35, -0.05); this.anim.arm('L', 1.02 + s.pitch, 0.62, -0.42, -0.3); }
    }
    this.body.rotation.y = Math.PI; this.body.rotation.x = -this.anim.w.dead * 1.45; this.body.rotation.z = -s.side * 0.1 * this.anim.w.run;
    this.group.updateMatrixWorld(true);
    // оружие в правой кисти, ствол следует прицелу
    const hand = this.map.handR ?? this.map.foreArmR; hand.getWorldPosition(this.tmp); this.group.worldToLocal(this.tmp); this.gun.position.copy(this.tmp);
    const aim = this.anim.w.aim; this.gun.rotation.set((1 - aim) * 0.9 - s.pitch * aim, Math.PI, 0, 'YXZ'); this.gun.position.z += 0.1 * s.recoil;
    const c = s.flip || s.magnet ? [0.15, 1, 0.55] : [1, 0.55, 0.15], glow = s.air ? 0.25 : 1;
    for (const b of this.boots) b.color.setRGB(c[0] * 4 * (0.4 + glow), c[1] * 4 * (0.4 + glow), c[2] * 4 * (0.4 + glow));
    this.bootLight.color.setRGB(...c); this.bootLight.intensity = 4 * glow;
    for (const [m, f] of this.pads) { f.getWorldPosition(this.tmp); this.group.worldToLocal(this.tmp); const h = Math.max(0, this.tmp.y - 0.15); m.position.set(this.tmp.x, 0.03, this.tmp.z); m.material.uniforms.c.value.setRGB(...c); m.material.uniforms.k.value = s.dead ? 0 : Math.max(0, 1 - h * 1.6) * 1.3 * (s.air ? 0 : 1); }
    return step;
  }
}
