// Отсеки корабля. Длина 168 = 14 секций по 12. Ось трубы — Z, движение в сторону −Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { std, rnd, srand } from './textures.js';
import { bend } from '../bend.js';
import { straightenTube, stationModule, surfaceProfile } from './imported.js';

export const R = 6, UNIT = 12, LENGTH = 168;
const TAU = Math.PI * 2;

export const SECTORS = [
  { id: 'orbit', name: 'Орбитальная галерея', kind: 'rings', bays: ['glass'], beams: [45, 115, 205, 315], pipesAt: [45, 315], strip: 0xff2bd6, trim: 0xff2bd6, fog: 0x2a6fae, density: 0.0055, key: 0x7db4ff, bend: [0.0010, 0.0004], enemies: 'dddrd', pylons: 2 },
  { id: 'station', name: 'Жилой модуль', kind: 'station', strip: 0xffd9a0, fog: 0x2b1512, density: 0.011, key: 0xffc890, bend: [-0.0012, 0], enemies: 'rrdrmr', pylons: 3 },
  { id: 'reactor', name: 'Реакторный тоннель', kind: 'rings', bays: ['corr'], beams: [30, 90, 150, 210, 270, 330], pipesAt: [90, 270], hazard: true, strip: 0xfff2cf, warn: 0xff1f1f, fog: 0x8f9a14, density: 0.017, key: 0xfff0c0, bend: [0.0006, -0.0009], enemies: 'xrxdrxrm', pylons: 3, lasers: 3 },
  { id: 'transit', name: 'Транзитный коридор', kind: 'tube', strip: 0xfff3b0, fog: 0x274a48, density: 0.010, key: 0xe8fff4, bend: [0.0016, 0.0002], enemies: 'rdmrdrm', pylons: 3 },
  { id: 'amber', name: 'Янтарная обсерватория', kind: 'rings', bays: ['glass', 'glass', 'panel', 'glass', 'glass', 'panel'], beams: [30, 90, 150, 210, 270, 330], pipesAt: [90, 270], hazard: true, strip: 0xffa726, fog: 0x9a6a1c, density: 0.0085, key: 0xffc46b, bend: [-0.0008, 0.0008], enemies: 'dxrdxrdm', pylons: 3, lasers: 2 },
  { id: 'ice', name: 'Обледеневший отсек', kind: 'rings', bays: ['ice', 'ice', 'corr', 'ice', 'ice', 'ice'], beams: [90, 180, 300], pipesAt: [300, 45], strip: 0xffa63a, stripSparse: true, fog: 0x9fd4ea, density: 0.013, key: 0xc4ecff, bend: [0.0004, 0.0011], enemies: 'rrmdrrdm', pylons: 3, crystals: true, slip: true },
  { id: 'core', name: 'Ядро', kind: 'rings', bays: ['corr', 'glass', 'corr'], beams: [0, 60, 120, 180, 240, 300], pipesAt: [60, 180, 300], hazard: true, strip: 0xff2a0c, warn: 0xff1f1f, trim: 0xff2a0c, fog: 0x4d0f0a, density: 0.010, key: 0xffb49a, bend: [0, 0], enemies: '', pylons: 0, boss: true },
];

/** Появляется после загрузки NightClub: стеклянная труба идёт сквозь сцену клуба. */
const CLUB = { id: 'club', name: 'Ночной клуб', kind: 'rings', bays: ['glass'], beams: [45, 135, 225, 315], pipesAt: [135, 225], strip: 0x35e6ff, trim: 0xff2bd6, fog: 0x2b1240, density: 0.007, key: 0xd7a8ff, bend: [0.0009, 0], enemies: 'rdrmdr', pylons: 3 };

const deg = Math.PI / 180;
/** Точка на окружности: θ=0 внизу, растёт против часовой стрелки, если смотреть вперёд. */
export const polar = (r, a, z = 0, out = new THREE.Vector3()) => out.set(Math.sin(a) * r, -Math.cos(a) * r, z);

function lathe(profile, seg = 96, uvu = 20) {
  const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), seg);
  g.rotateX(Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvu, uv.getY(i) * 1.2);
  return g;
}
function shell(r, a0, len, z0, zl, segs, uvs = [1, 1], bump) {
  const g = new THREE.CylinderGeometry(r, r, zl, segs, bump ? 28 : 1, true, 0, len);
  g.rotateX(Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv, N = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const a = a0 + uv.getX(i) * len, z = p.getZ(i), k = bump ? r + bump(a, z) : r;
    p.setXYZ(i, Math.sin(a) * k, -Math.cos(a) * k, z0 + z); N.setXYZ(i, -Math.sin(a), Math.cos(a), 0);
    uv.setXY(i, uv.getX(i) * uvs[0], uv.getY(i) * uvs[1]);
  }
  const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
  if (bump) g.computeVertexNormals();
  return g;
}
const at = (g, r, a, z, roll = 0) => { g.rotateZ(roll); g.rotateZ(a); const p = polar(r, a); g.translate(p.x, p.y, z); return g; };
const box = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(0.3, w / 3), uv.getY(i) * Math.max(0.3, d / 3)); return g; };
const cyl = (r, l, s = 14) => { const g = new THREE.CylinderGeometry(r, r, l, s); g.rotateX(Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * l / 3); return g; };

function cutTube(shader) {
  shader.uniforms.uBend = bend;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTube;').replace('#include <project_vertex>', '#include <project_vertex>\nvTube=(modelMatrix*vec4(transformed,1.)).xy;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTube;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(dot(vTube,vTube)<44.9)discard;');
}

export class World {
  constructor(assets, T) {
    this.group = new THREE.Group(); this.T = T; this.assets = assets;
    this.M = this.materials(assets, T);
    if (assets.nightclub && !SECTORS.includes(CLUB)) SECTORS.splice(2, 0, CLUB);
    this.sectors = SECTORS.map((c, i) => this.build(c, i));
    this.total = SECTORS.length * LENGTH;
  }

  materials(assets, T) {
    const M = {
      rib: std(T.metal, { color: 0x8d8b88 }), dark: std(T.metal, { color: 0x4a4b50 }), pipe: std(T.metal, { color: 0xa39c92, roughness: 0.75 }),
      panel: std(T.panel, { color: 0xa8a49c }), corr: std(T.corr, { color: 0xb0aca4, repeat: [1, 1], side: THREE.DoubleSide }), hazard: std(T.hazard, { metalness: 0.4 }),
      ice: std(T.ice, { metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1.6, normalScale: new THREE.Vector2(1.6, 1.6) }),
      crystal: new THREE.MeshPhysicalMaterial({ color: 0x9fdcf7, roughness: 0.08, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.72, emissive: 0x14506e, emissiveIntensity: 0.5, flatShading: true }),
      glass: new THREE.MeshStandardMaterial({ color: 0x9cc4dd, metalness: 0, roughness: 1, roughnessMap: T.glass.rm, transparent: true, opacity: 0.13, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false }),
    };
    // Материалы из «Sci-Fi Sphere Collection» заменяют процедурный металл, когда архив загружен
    const found = [];
    assets.spheres?.scene.traverse((o) => { if (o.isMesh && o.material.map && !found.includes(o.material)) found.push(o.material); });
    if (found.length) ['panel', 'rib', 'pipe', 'dark'].forEach((k, i) => {
      const s = found[i % found.length], m = M[k];
      for (const t of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (s[t]) { m[t] = s[t].clone(); m[t].wrapS = m[t].wrapT = THREE.RepeatWrapping; } else m[t] = null;
      m.color.copy(s.color); m.metalness = s.metalness; m.roughness = s.roughness; m.emissive.copy(s.emissive); m.emissiveIntensity = s.emissiveIntensity;
    });
    this.sphereMaterials = found.length;
    return M;
  }

  build(cfg, i) {
    const s = { cfg, index: i, start: i * LENGTH, end: (i + 1) * LENGTH, group: new THREE.Group(), profile: null, spin: [], lasers: [], pylons: [], obstacles: [] };
    s.group.position.z = -s.start; this.group.add(s.group);
    const { station, tube } = this.assets;
    if (cfg.kind === 'station' && station) this.buildStation(s, station.scene);
    else if (cfg.kind === 'tube' && tube) this.buildTube(s, tube.scene);
    else this.buildRings(s, cfg.kind === 'rings' ? cfg : { ...cfg, bays: ['panel'], beams: [45, 135, 225, 315], pipesAt: [90, 270] });
    if (cfg.id === 'club') this.addClub(s, this.assets.nightclub.scene);
    if (cfg.crystals) this.addCrystals(s);
    if (cfg.lasers) this.addLasers(s);
    this.addGate(s);
    return s;
  }

  buildStation(s, root) {
    const plain = stationModule(root, -108), door = stationModule(root, -36);
    this.module = plain;
    root.traverse((o) => { if (o.isMesh) { o.material.envMapIntensity = 1.3; o.material.emissiveIntensity = 1.4; } });
    for (let u = 0; u < LENGTH / UNIT; u++) {
      const c = (u % 4 === 2 ? door : plain).clone(); c.position.z = -u * UNIT; s.group.add(c);
    }
    s.profile = surfaceProfile(plain, [-2.2, -4, -6, -8, -9.8]);
  }

  buildTube(s, root) {
    const g = straightenTube(root, LENGTH);
    g.traverse((o) => { if (o.isMesh) { o.material.envMapIntensity = 0.3; o.material.emissiveIntensity = 0.3; o.material.clearcoat = 0; o.material.color.setScalar(0.24); } });
    s.group.add(g);
    s.profile = surfaceProfile(g, [-32, -61, -90, -133]);
  }

  /** Одна секция собирается из геометрий по материалам и повторяется инстансами. */
  buildRings(s, cfg) {
    const parts = {}, add = (m, g) => (parts[m] ??= []).push(g.index ? g.toNonIndexed() : g);
    const mid = -UNIT / 2;
    // шпангоут с фаской и фланцами
    add('rib', lathe([[R + 1, -0.85], [R + 0.2, -0.85], [R - 0.02, -0.6], [R - 0.06, -0.42], [R + 0.12, -0.36], [R + 0.12, 0.36], [R - 0.06, 0.42], [R - 0.02, 0.6], [R + 0.2, 0.85], [R + 1, 0.85]]));
    add('dark', lathe([[R + 0.11, -0.36], [R + 0.11, 0.36]]));
    if (cfg.trim) for (const z of [-0.98, 0.98]) add('trim', lathe([[R + 0.3, z - 0.05], [R + 0.22, z], [R + 0.3, z + 0.05]], 96));
    for (let k = 0; k < 40; k++) for (const z of [-0.51, 0.51]) { const b = new THREE.CylinderGeometry(0.055, 0.07, 0.07, 6); add('dark', at(b, R - 0.06, ((k + 0.5) / 40) * TAU, z)); }
    const B = cfg.beams.map((d) => d * deg).sort((a, b) => a - b);
    B.forEach((a, k) => {
      const next = B[(k + 1) % B.length] + (k === B.length - 1 ? TAU : 0), kind = cfg.bays[k % cfg.bays.length], len = next - a, segs = Math.ceil(len * 14);
      if (kind === 'ice') add('ice', shell(R + 0.12, a, len, mid, UNIT, 48, [len * 1.2, 2], (t, z) => -0.12 + 0.3 * Math.sin(t * 5 + Math.sin(z * TAU / UNIT) * 1.4) * Math.sin((z / UNIT) * TAU) + 0.12 * Math.sin(t * 17)));
      else if (kind === 'corr') add('corr', shell(R + 0.08, a, len, mid, UNIT, segs, [len * 0.9, 1.6]));
      else if (kind === 'panel') add('panel', shell(R + 0.06, a, len, mid, UNIT, segs, [len * 1.6, 3]));
      else { add('glass', shell(R + 0.1, a, len, mid, UNIT, segs, [len * 1.5, 3])); }
      // продольная балка
      add('panel', at(box(0.95, 0.3, UNIT - 1.6), R + 0.12, a, mid));
      for (const x of [-0.56, 0.56]) add('rib', at(box(0.14, 0.42, UNIT - 1.6), R + 0.06, a + x / R, mid));
      // узел крепления балки к шпангоуту
      add('rib', at(box(1.5, 0.34, 2.1), R + 0.04, a, 0));
      for (const x of [-0.6, 0.6]) for (const z of [-0.85, 0.85]) add('dark', at(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 6), R - 0.16, a + x / R, z));
      if (!cfg.stripSparse) add('strip', at(box(0.3, 0.05, 2.6), R - 0.05, a, mid + (k % 2 ? 2.2 : -2.2)));
      else if (k === 1) add('strip', at(box(0.3, 0.12, 0.9), R - 0.1, a + 0.12, mid));
      if (cfg.warn) add('warn', at(box(0.42, 0.12, 0.5), R - 0.14, a + 0.21, -0.02));
      if (cfg.hazard) add('hazard', shell(R - 0.075, a + 0.3, 0.42, 0, 0.72, 8, [1.6, 0.5]));
    });
    for (const d of cfg.pipesAt) {
      for (const [x, r] of [[-0.95, 0.17], [-1.32, 0.12], [0.95, 0.17]]) {
        add('pipe', at(cyl(r, UNIT), R - 0.02, d * deg + x / R, mid));
        for (const z of [-3, -9]) add('dark', at(cyl(r + 0.05, 0.3), R - 0.02, d * deg + x / R, z));
      }
    }
    const count = LENGTH / UNIT, m4 = new THREE.Matrix4();
    const glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false });
    const mats = { ...this.M, strip: glow(cfg.strip, 3.2), trim: glow(cfg.trim ?? 0, 2.2), warn: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.012, 0.01), fog: false }) };
    for (const [k, gs] of Object.entries(parts)) {
      const im = new THREE.InstancedMesh(mergeGeometries(gs.map((g) => { for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); return g; })), mats[k], count);
      for (let u = 0; u < count; u++) im.setMatrixAt(u, m4.makeTranslation(0, 0, -u * UNIT));
      im.frustumCulled = false; if (k === 'glass') im.renderOrder = 3;
      s.group.add(im);
    }
    s.profile = new Float32Array(72).fill(R);
  }

  /** Сцена любого размера растягивается вдоль отсека, всё внутри трубы вырезает шейдер. */
  addClub(s, root) {
    const w = new THREE.Group(), turn = new THREE.Group(), size = new THREE.Vector3(), c = new THREE.Vector3();
    let b = new THREE.Box3().setFromObject(root, true); b.getSize(size); if (size.x > size.z) turn.rotation.y = Math.PI / 2;
    turn.add(root); turn.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(turn, true); b.getSize(size); b.getCenter(c);
    // не меньше трёх диаметров трубы в ширину, иначе от комнаты останутся одни стены
    const k = Math.max((LENGTH - 8) / size.z, 36 / size.x), n = Math.min(1, (LENGTH - 8) / (size.z * k));
    turn.position.set(-c.x, -(b.min.y + size.y * 0.4), -c.z); w.add(turn); w.scale.set(k, k, k * n); w.position.z = -LENGTH / 2; s.group.add(w);
    const done = new Set(); root.traverse((o) => {
      if (!o.isMesh) return; o.frustumCulled = false;
      for (const m of [].concat(o.material)) { if (done.has(m)) continue; done.add(m); m.side = THREE.DoubleSide; m.emissiveIntensity = Math.max(1.5, m.emissiveIntensity); m.onBeforeCompile = cutTube; }
    });
  }

  addCrystals(s) {
    srand(41 + s.index);
    const g = new THREE.CylinderGeometry(0.0, 0.42, 1, 6, 1); g.translate(0, 0.5, 0);
    const shaft = new THREE.CylinderGeometry(0.42, 0.5, 1.6, 6, 1); shaft.translate(0, -0.8, 0);
    const c = mergeGeometries([g, shaft]); c.translate(0, 1.4, 0);
    const im = new THREE.InstancedMesh(c, this.M.crystal, 9 * 9), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
    for (let i = 0, k = 0; i < 9; i++) {
      const a = rnd() * TAU, z = 16 + i * 16 + rnd() * 6; s.obstacles.push({ s: s.start + z, a, r: 1.25 });
      for (let j = 0; j < 9; j++, k++) {
        const w = 0.35 + rnd() * 0.75, aa = a + (rnd() - 0.5) * 0.34;
        m.compose(polar(R + 0.1, aa, -z + (rnd() - 0.5) * 2), q.setFromEuler(e.set((rnd() - 0.5) * 1.1, 0, aa + (rnd() - 0.5) * 1.1)), sc.set(w, w * (0.6 + rnd() * 0.9), w));
        im.setMatrixAt(k, m);
      }
    }
    im.frustumCulled = false; s.group.add(im);
    // замёрзшие роботы в стенах
    const robot = this.assets.robot?.scene;
    if (robot) for (let i = 0; i < 7; i++) {
      const c2 = robot.clone(), b = new THREE.Box3().setFromObject(c2), h = b.max.y - b.min.y, w = new THREE.Group();
      c2.traverse((o) => { if (o.isMesh) o.material = this.frozen ??= new THREE.MeshPhysicalMaterial({ color: 0x33566b, roughness: 0.25, metalness: 0.3, clearcoat: 1 }); });
      const a = 0.9 + i * 1.9; w.add(c2); w.scale.setScalar(2.8 / h); w.rotation.set(0, 0, a); polar(R + 0.55, a, -20 - i * 20, w.position); c2.rotation.y = rnd() * 6; s.group.add(w);
    }
  }

  addLasers(s) {
    for (let i = 0; i < s.cfg.lasers; i++) {
      const z = 42 + i * (100 / s.cfg.lasers), arc = 2.2, g = new THREE.Group();
      const beam = new THREE.TorusGeometry(R - 0.75, 0.045, 6, 60, arc); beam.rotateZ(-Math.PI / 2);
      g.add(new THREE.Mesh(beam, new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.5, 0.3), fog: false })));
      for (const a of [0, arc]) { const n = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.0, 0.5), this.M.dark); polar(R - 0.4, a, 0, n.position); n.rotation.z = a; g.add(n); }
      g.position.z = -z; s.group.add(g);
      s.lasers.push({ s: s.start + z, arc, a: i * 2, w: (i % 2 ? -1 : 1) * 0.75, mesh: g });
    }
  }

  /** Переборка с диафрагмой из восьми лепестков в конце отсека. */
  addGate(s) {
    const g = new THREE.Group(), hull = new THREE.Mesh(lathe([[13, 0.9], [R - 0.1, 0.9], [R - 0.3, 0.6], [R - 0.3, -0.6], [R - 0.1, -0.9], [13, -0.9]], 64), this.M.panel);
    g.add(hull);
    const haz = new THREE.Mesh(lathe([[R + 1.1, 0.93], [R + 0.05, 0.93]], 64, 12), this.M.hazard); g.add(haz);
    const lamp = new THREE.MeshBasicMaterial({ color: 0xff2010, fog: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R - 0.28, 0.06, 8, 96), lamp); ring.position.z = 0.7; g.add(ring);
    const blades = [], shape = new THREE.Shape(), half = Math.PI / 8;
    shape.moveTo(0, 0); shape.absarc(0, 0, R + 0.4, -half, half, false); shape.lineTo(0, 0);
    const bg = new THREE.ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 10 });
    const uv = bg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4);
    const eg = new THREE.BoxGeometry(R - 1.2, 0.07, 0.06);
    for (let i = 0; i < 8; i++) {
      const w = new THREE.Group(), b = new THREE.Mesh(bg, this.M.panel); w.rotation.z = (i / 8) * TAU; b.position.z = -0.2;
      const st = new THREE.Mesh(eg, lamp); st.position.set(R / 2 + 0.3, 0, 0.24); const h = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.12), this.M.hazard); h.position.set(R - 1, 0, 0.2);
      const inner = new THREE.Group(); inner.add(b, st, h); w.add(inner); g.add(w); blades.push(inner);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.5, 8).rotateX(Math.PI / 2), this.M.rib); hub.position.z = 0.35; g.add(hub);
    g.position.z = -LENGTH; s.group.add(g);
    s.gate = { s: s.end, blades, hub, lamp, open: 0, opening: false };
  }

  openGate(s) { s.gate.opening = true; s.gate.lamp.color.setRGB(0.2, 3, 1.4); }

  update(dt, playerS) {
    let blocked = false;
    for (const s of this.sectors) {
      s.group.visible = s.end > playerS - 26 && s.start < playerS + 200 && !blocked;
      const g = s.gate;
      if (g.opening && g.open < 1) {
        g.open = Math.min(1, g.open + dt * 0.8);
        const e = g.open * g.open * (3 - 2 * g.open);
        g.blades.forEach((b) => { b.position.x = e * (R + 0.6); b.visible = e < 0.98; }); g.hub.visible = e < 0.15;
      }
      if (s.end > playerS && !g.opening) blocked = true;
      for (const l of s.lasers) { l.a += l.w * dt; l.mesh.rotation.z = l.a; }
    }
  }

  sectorAt(s) { return this.sectors[Math.max(0, Math.min(this.sectors.length - 1, Math.floor(s / LENGTH)))]; }
  /** Радиус поверхности с плавным переходом между отсеками. */
  radius(s, a) {
    const sample = (p) => { const n = p.length, x = ((((a / TAU) % 1) + 1) % 1) * n, i = x | 0, f = x - i; return p[i % n] * (1 - f) + p[(i + 1) % n] * f; };
    const c = this.sectorAt(s), r = sample(c.profile), d = Math.min(s - c.start, c.end - s);
    const o = this.sectors[c.index + (c.end - s < s - c.start ? 1 : -1)];
    if (d < 2 && o) { const k = 0.5 + d / 4; return r * k + sample(o.profile) * (1 - k); }
    return r;
  }
}
