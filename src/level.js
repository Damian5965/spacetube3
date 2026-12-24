// Отсеки, их геометрия, препятствия, ловушки, двери и пикапы.
import * as THREE from 'three'
import { breaches } from './breach.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { A, parts, canvasTex } from './assets.js'; import { Builder, onWall } from './builder.js'
import { deck } from './deck.js'; import { ZONE, R, NEW, S3, point, radial, center, tangent, surfaceQuat, axes, wrap, rng, clamp } from './path.js'
import { extra } from './sectors2.js'; import { extra3 } from './sectors3.js'; import { refl, shader } from './gfx.js'
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), D = Math.PI / 180
// Координаты первой версии (5 отсеков) → новая труба, где между ними вставлены «Плавильня» и «Оранжерея».
export const sh = (s) => S3(s < 308 ? s : s < 460 ? s + 156 : s + 308)
const OLD = [
  { id: 'dock', name: 'Янтарный шлюз', sub: 'обзорная галерея', s0: 0, s1: 152, theme: 'amber', space: 'day', pylons: [[62, 90], [104, -120], [136, 180]], bpm: 92 },
  { id: 'main', name: 'Магистраль Д-7', sub: 'промышленный тоннель', s0: 152, s1: 308, theme: 'industrial', space: 'off', pylons: [[206, 180], [252, 90], [290, -90]], bpm: 104, gun: 4 },
  { id: 'forge', name: 'Плавильня', sub: 'не наступай в металл', s0: 308, s1: 464, theme: 'forge', space: 'off', pylons: [[358, 140], [404, -60], [446, 180]], bpm: 110, gun: 5 },
  { id: 'club', name: 'Клуб «Невесомость»', sub: 'гости не расходятся', s0: 464, s1: 616, theme: 'neon', space: 'night', pylons: [[518, 180], [558, -100], [600, 70]], bpm: 118 },
  { id: 'bio', name: 'Оранжерея', sub: 'оно проросло', s0: 616, s1: 768, theme: 'bio', space: 'day', pylons: [[668, -140], [712, 80], [750, 180]], bpm: 96, gun: 6 },
  { id: 'cryo', name: 'Криосектор', sub: '−196 °C', s0: 768, s1: 920, theme: 'ice', space: 'off', pylons: [[816, 120], [864, 180], [902, -80]], bpm: 88 },
  { id: 'core', name: 'Реактор', sub: 'логово Стража', s0: 920, s1: 1034, theme: 'core', space: 'off', pylons: [[956, 0], [972, 120], [988, -120]], bpm: 132, boss: 'boss' },
  { id: 'rift', name: 'Разлом', sub: 'под ногами горизонт событий', s0: 1034, s1: 1186, theme: 'rift', space: 'hole', pylons: [[1078, 0], [1122, 120], [1166, -90]], bpm: 100 },
  { id: 'void', name: 'Сингулярность', sub: 'сердце станции', s0: 1186, s1: 1316, theme: 'void', space: 'hole', pylons: [], bpm: 140, boss: 'heart' },
]
// Новые отсеки третьей версии; координаты внутри них считаются от начала отсека.
const FRESH = {
  forge: { id: 'mist', name: 'Турбина', sub: 'вентиляционная шахта, видимость ноль', theme: 'mist', space: 'off', pylons: [[44, 130], [84, -70], [116, 180]], bpm: 84 },
  bio: { id: 'aqua', name: 'Резервуар', sub: 'четыре миллиона тонн воды за стеклом', theme: 'aqua', space: 'off', pylons: [[46, -90], [88, 120], [122, 180]], bpm: 90 },
  core: { id: 'data', name: 'Архив', sub: 'здесь хранится память станции', theme: 'data', space: 'off', pylons: [[42, 180], [82, 60], [124, -120]], bpm: 124 },
}
export const SECTORS = OLD.flatMap((x) => { const s0 = S3(x.s0), y = { ...x, s0, s1: s0 + x.s1 - x.s0, pylons: x.pylons.map(([s, a]) => [S3(s), a]) }, f = FRESH[x.id]; return f ? [{ ...f, s0: s0 - NEW, s1: s0, pylons: f.pylons.map(([s, a]) => [s0 - NEW + s, a]) }, y] : [y] })
SECTORS.forEach((x, i) => (x.sub = `Отсек ${i + 1} · ${x.sub}`))
const at = (id) => SECTORS.find((x) => x.id === id).s0
// bay — сила ламп; lamp2 — цвет каждой второй лампы: отсек дышит двумя цветами; grade: [оттенок теней, оттенок света, насыщенность]; vol — ореолы ламп
// fv — объёмный туман: [плотность, прижат к стенкам 0..1, масштаб клубов, скорость, подсветка]; fc — его цвет
export const THEMES = {
  amber: { fog: 0x8a5a1c, fogK: 0.0085, hemi: [0xffd9a0, 0x5a3a20, 0.32], lamp: 0xffa63a, lamp2: 0x5a86c8, key: 0xffd6a0, keyI: 1.25, rim: 0x6fa8ff, glow: 0xffb84a, env: [0xffa53a, 0x3a5fa8], envI: 0.55, bay: 13, vol: 0.55, fv: [0.012, 0.3, 0.16, 0.25, 0.5], fc: 0x8a6034, tint: 0xa58a72, grade: [0x14264a, 0xfff0dc, 1.06] },
  industrial: { fog: 0x4a5420, fogK: 0.009, hemi: [0xe6f2d0, 0x333a20, 0.24], lamp: 0xfff0cc, lamp2: 0xb8d048, key: 0xfff3d6, keyI: 1, rim: 0xc8e85a, glow: 0xb8d848, env: [0xffffff, 0x9fae30], envI: 0.4, bay: 6, vol: 0.6, fv: [0.034, 0.55, 0.2, 0.35, 0.55], fc: 0x6a7440, tint: 0xb9b9ad, grade: [0x12241e, 0xfcffe6, 0.96] },
  mist: { fog: 0x1c3038, fogK: 0.007, hemi: [0xa8d0dc, 0x18262c, 0.3], lamp: 0xffb060, lamp2: 0x5ab0c8, key: 0xcfe8f0, keyI: 1.05, rim: 0x7ad8ff, glow: 0x9fd0e0, env: [0xb8e0f0, 0xc8742a], envI: 0.42, bay: 7, vol: 0.35, fv: [0.074, 0, 0.17, 0.9, 0.5], fc: 0x4e7480, tint: 0x8a9498, grade: [0x0a2430, 0xfff2e0, 0.94], fan: 0xffd2a0 },
  forge: { fog: 0x260c08, fogK: 0.011, hemi: [0x8aa4c8, 0x4a180a, 0.3], lamp: 0xa8c8f0, lamp2: 0xff6a24, key: 0xffe0c4, keyI: 1.45, rim: 0x5a8aff, glow: 0xff6a20, env: [0xcfe0ff, 0xff4a10], envI: 0.55, bay: 6, vol: 0.4, fv: [0.026, 0.2, 0.14, 0.5, 0.35], fc: 0x3a1a12, tint: 0x8a8484, grade: [0x161a30, 0xffecd8, 1.08], heat: 1 },
  neon: { fog: 0x100830, fogK: 0.009, hemi: [0xa080ff, 0x18225a, 0.36], lamp: 0xff3ddc, lamp2: 0x2a9aff, key: 0xe0c0ff, keyI: 1.2, rim: 0x36c6ff, glow: 0x5a90ff, env: [0xff3ddc, 0x2a7bff], envI: 0.6, bay: 13, vol: 0.6, fv: [0.026, 0, 0.2, 0.3, 0.3], fc: 0x2c1c5a, tint: 0x8a90b8, grade: [0x161044, 0xfff0ff, 1.1] },
  aqua: { fog: 0x04283a, fogK: 0.011, hemi: [0x8fe0f0, 0x0a2c40, 0.42], lamp: 0x9af0ff, lamp2: 0xffc890, key: 0xcaf4ff, keyI: 1.15, rim: 0x4ae0ff, glow: 0x3ac0d8, env: [0x9af0ff, 0x0a6a8a], envI: 0.6, bay: 7, vol: 0.5, fv: [0.018, 0, 0.12, 0.2, 0.55], fc: 0x145a70, tint: 0x90a8b0, grade: [0x04303c, 0xf0fff8, 1.06], caus: 1 },
  bio: { fog: 0x163c2a, fogK: 0.009, hemi: [0xc0f8d8, 0x183824, 0.38], lamp: 0xc8f8b0, lamp2: 0xff8ab8, key: 0xe8ffe0, keyI: 1.25, rim: 0x5affc0, glow: 0x7ae0a0, env: [0xc8ffd0, 0x2a9a70], envI: 0.52, bay: 8, vol: 0.6, fv: [0.03, 0.75, 0.16, 0.2, 0.5], fc: 0x3a7058, tint: 0x8ca090, grade: [0x0a2a28, 0xfcffe8, 1.08] },
  ice: { fog: 0x34607c, fogK: 0.0095, hemi: [0xcfeaff, 0x3a6c8c, 0.32], lamp: 0xff9a3c, lamp2: 0xffb878, key: 0xdaf0ff, keyI: 1.05, rim: 0x9fe4ff, glow: 0x9fc8e0, env: [0xd8f0ff, 0x3f86b0], envI: 0.5, bay: 6, vol: 0.35, fv: [0.04, 0.85, 0.22, 0.3, 0.5], fc: 0x5a8aa4, bayC: 0xc0e4ff, tint: 0xa8c2ce, grade: [0x082242, 0xf4fbff, 0.98] },
  data: { fog: 0x04060a, fogK: 0.0075, hemi: [0xb0c8d8, 0x10161c, 0.2], lamp: 0xd8f4ff, lamp2: 0xff4a6a, key: 0xe8f4ff, keyI: 1.3, rim: 0x9adcff, glow: 0x8ac8e8, env: [0xd8f0ff, 0x2a4a5a], envI: 0.7, bay: 5, vol: 0.4, fv: [0.009, 0, 0.15, 0.1, 0.4], fc: 0x16262e, tint: 0x6a7078, grade: [0x081826, 0xffffff, 0.92] },
  core: { fog: 0x2a0b0e, fogK: 0.0095, hemi: [0xffc8bc, 0x2c161a, 0.42], lamp: 0xffd8a0, lamp2: 0xff4a34, key: 0xffe4d2, keyI: 1.4, rim: 0xff4a3a, glow: 0xff4a2a, env: [0xffe2b0, 0xff3a2a], envI: 0.55, bay: 7, vol: 0.6, fv: [0.02, 0.2, 0.16, 0.4, 0.4], fc: 0x40181a, tint: 0xa8a0a0, grade: [0x200e1e, 0xfff2e4, 1.04] },
  rift: { fog: 0x161028, fogK: 0.0075, hemi: [0xffd0a8, 0x221e44, 0.36], lamp: 0xff9a50, lamp2: 0x6a7ae0, key: 0xffdcb8, keyI: 2.0, rim: 0x6a8aff, glow: 0xff9a4a, env: [0xffa050, 0x4a3a90], envI: 0.65, bay: 9, vol: 0.45, fv: [0.007, 0.4, 0.12, 0.6, 0.35], fc: 0x2a2038, tint: 0x8a8694, grade: [0x0e1234, 0xfff0dc, 1.04] },
  void: { fog: 0x180730, fogK: 0.009, hemi: [0xc8a0ff, 0x240e46, 0.4], lamp: 0xb880ff, lamp2: 0xffa040, key: 0xf0dcff, keyI: 1.65, rim: 0xb060ff, glow: 0xe08030, env: [0xffb060, 0x8a3aff], envI: 0.65, bay: 9, vol: 0.45, fv: [0.012, 0.3, 0.13, 0.7, 0.35], fc: 0x2a1444, tint: 0x7c7698, grade: [0x160a3c, 0xfff0e0, 1.08] },
}
// Провалы: s0..s1, угол, полуширина (рад). w >= PI — разрыв на всю окружность (только прыжок).
export const HOLES = [
  ...[{ s0: 40, s1: 44, a: 0, w: 1.2 }, { s0: 88, s1: 92, a: Math.PI, w: 1.9 }, { s0: 120, s1: 122.4, a: 0, w: 4 },
    { s0: 340, s1: 344, a: 0, w: 1.6 }, { s0: 380, s1: 384, a: 2.2, w: 1.6 }, { s0: 424, s1: 426.6, a: 0, w: 4 },
    { s0: 520, s1: 524, a: 0, w: 2 }, { s0: 572, s1: 576, a: Math.PI, w: 2.1 }].map((h) => ({ ...h, s0: sh(h.s0), s1: sh(h.s1) })),
  ...[{ s0: 380, s1: 384, a: Math.PI, w: 1.5 }, { s0: 428, s1: 430.4, a: 0, w: 4 }, { s0: 648, s1: 652, a: 1.5, w: 1.5 }, { s0: 696, s1: 700, a: -2, w: 1.8 }, { s0: 732, s1: 734.4, a: 0, w: 4 }].map((h) => ({ ...h, s0: S3(h.s0), s1: S3(h.s1) })),
  ...[['mist', 54, 58, 0.4, 1.4], ['mist', 104, 106.4, 0, 4], ['aqua', 34, 38, -1, 1.3], ['aqua', 74, 78, 2.4, 1.7], ['aqua', 108, 110.4, 0, 4], ['data', 28, 32, 0, 1.5], ['data', 66, 68.4, 0, 4], ['data', 100, 104, Math.PI, 1.9]].map(([id, a, b, c, w]) => ({ s0: at(id) + a, s1: at(id) + b, a: c, w })),
]
// «Разлом»: от трубы остались ленты. Безопасная полоса петляет, каждый пятый пролёт — чистый прыжок.
{
  let p = 0, last = null; const s0 = at('rift'), PY = SECTORS.find((x) => x.id === 'rift').pylons; for (let i = 0; i < 16; i++) {
    const s = s0 + 14 + i * 8, full = i % 5 === 3; if (full) HOLES.push({ s0: s + 1, s1: s + 3.6, a: 0, w: 4 }); else HOLES.push({ s0: s, s1: s + 5, a: wrap(p + Math.PI), w: Math.PI - 0.8 - (i % 3) * 0.12 }); if (full) continue
    const d = (i % 2 ? 1 : -1) * (0.7 + (i % 3) * 0.45) + 0.5, mid = p + d / 2, z = s + 5; p = wrap(p + d); if (i > 14 || i % 5 === 2) continue
    // Полоса между пролётами тоже распахнута со стороны, где не бегут: там висит чёрная дыра
    const w = Math.PI - Math.abs(d) / 2 - 1.05, a = wrap(mid + Math.PI); if (!PY.some(([ps, pa]) => ps > z - 1.2 && ps < z + 4.2 && Math.abs(wrap(pa * D - a)) < w + 0.35)) HOLES.push({ s0: z, s1: z + 3, a, w })
  }
}
for (let i = HOLES.length - 1; i >= 0; i--) { const x = SECTORS.find((x) => HOLES[i].s0 < x.s1); if (HOLES[i].s0 < x.s0 + ZONE + 1.5) HOLES.splice(i, 1) } // палуба без пробоин
/** Панорамные окна тихих палуб: по одному с каждой стороны. */
export const winsOf = (x) => [{ s0: x.s0 + 5, s1: x.s0 + 17, a: 1.72, w: 0.66 }, { s0: x.s0 + 5, s1: x.s0 + 17, a: -1.72, w: 0.66 }]
export const loud = (l) => { const s = Array.isArray(l) ? l[0] : l, x = sectorAt(s); return s - x.s0 > ZONE + 1 }
export const sectorAt = (s) => SECTORS.find((x) => s < x.s1) ?? SECTORS.at(-1)
export const inHole = (s, a, m = 0) => HOLES.find((h) => s > h.s0 + m && s < h.s1 - m && Math.abs(wrap(a - h.a)) < h.w - m / R)

function hazardTex(c1, c2) { return canvasTex(256, 256, (g) => { g.fillStyle = c1; g.fillRect(0, 0, 256, 256); g.fillStyle = c2; for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 128, 256); g.lineTo(i * 128 + 64, 256); g.lineTo(i * 128 + 192, 0); g.lineTo(i * 128 + 128, 0); g.fill() } const r = rng(5); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '30,24,18' : '150,140,120'},${r() * 0.35})`; g.fillRect(r() * 256, r() * 256, r() * 14, r() * 3) } for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(20,16,12,${r() * 0.3})`; g.beginPath(); g.arc(r() * 256, r() * 256, r() * 26, 0, 7); g.fill() } }) }
function ridgeNormal() { return canvasTex(64, 64, (g) => { const d = g.createImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const s = -Math.cos(y / 64 * Math.PI * 2) * 0.85, l = Math.hypot(s, 1), i = (y * 64 + x) * 4; d.data[i] = 128; d.data[i + 1] = (s / l * 0.5 + 0.5) * 255; d.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; d.data[i + 3] = 255 } g.putImageData(d, 0, 0) }, false) }
function envFor(renderer, th) { // маленькая «комната-труба» с лампами → отражения на металле
  const sc = new THREE.Scene(), [a, b] = th.env; const wall = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 60, 24, 1, true), new THREE.MeshBasicMaterial({ color: C(b, 0.10), side: THREE.BackSide })); wall.rotation.x = Math.PI / 2; sc.add(wall)
  for (let z = -28; z <= 28; z += 4) for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2 + 0.4, m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 1.7), new THREE.MeshBasicMaterial({ color: C(i % 2 ? b : a, i % 2 ? 2 : 7) })); m.position.set(Math.sin(an) * 5.6, -Math.cos(an) * 5.6, z); m.rotation.z = an; sc.add(m) }
  for (const z of [-30, 30]) { const m = new THREE.Mesh(new THREE.CircleGeometry(6, 24), new THREE.MeshBasicMaterial({ color: C(th.glow, 1.3), side: THREE.DoubleSide })); m.position.z = z; sc.add(m) }
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(sc, 0.03, 0.1, 100).texture; p.dispose(); return t
}

/** Делит треугольники длиннее L вдоль оси, иначе они не гнутся вместе с трубой. */
function splitZ(g, L) {
  const at = ['position', 'normal', 'uv'].map((n) => ({ n, z: g.attributes[n].itemSize, a: g.attributes[n] })), V = at.map((x) => { const o = []; for (let i = 0; i < x.a.count; i++) for (let c = 0; c < x.z; c++) o.push(x.a.getComponent(i, c)); return o })
  const I = Array.from(g.index.array), out = [], st = []; for (let i = 0; i < I.length; i += 3) st.push([I[i], I[i + 1], I[i + 2]]); let n = V[0].length / 3; const Z = (i) => V[0][i * 3 + 2], mid = new Map()
  const half = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (!mid.has(k)) { at.forEach((x, j) => { for (let c = 0; c < x.z; c++) V[j].push((V[j][a * x.z + c] + V[j][b * x.z + c]) / 2) }); mid.set(k, n++) } return mid.get(k) }
  while (st.length) { const t = st.pop(), d = [0, 1, 2].map((k) => Math.abs(Z(t[k]) - Z(t[(k + 1) % 3]))), k = d.indexOf(Math.max(...d)); if (d[k] <= L) { out.push(...t); continue } const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], m = half(a, b); st.push([a, m, c], [m, b, c]) }
  const r = new THREE.BufferGeometry(); at.forEach((x, j) => r.setAttribute(x.n, new THREE.BufferAttribute(new Float32Array(V[j]), x.z))); r.setIndex(out); return r
}

export class Level {
  constructor(scene, renderer, fx, audio) {
    this.scene = scene; this.fx = fx; this.audio = audio; this.colliders = []; this.lasers = []; this.plates = []; this.pylons = []; this.doors = []; this.pickups = []; this.lamps = []; this.spin = []; this.chunksExtra = []; this.guns = []
    Object.assign(Level.prototype, extra, extra3) // здесь, а не при загрузке модуля: импорты взаимные
    this.env = {}; for (const k in THEMES) this.env[k] = envFor(renderer, THEMES[k])
    this.makeMaterials(); this.time = { value: 0 }; this.beat = { value: 0 }
    this.builders = SECTORS.map((x) => { const b = new Builder(scene, HOLES, winsOf(x)); this['build_' + x.theme](b, x); return b }); this.chunks = this.builders.flatMap((b) => b.chunks)
    for (const h of HOLES) this.holeFrame(h); this.time ??= { value: 0 }; breaches(this, scene)
    SECTORS.forEach((x, i) => { x.pylons.forEach((p, j) => this.addPylon(i, p[0], p[1] * D, (i + j) % 3)); if (i < SECTORS.length - 1) this.addDoor(x.s1) })
    this.addDoor(0, true); this.addLasers(); this.addPlates(); this.addJets(); this.addFans(); this.addGates(); this.glow(); this.finishGfx(); this.colliders = this.colliders.filter((c) => { const x = sectorAt(c.s), d = c.s - x.s0; return !(d > 4 && d < 18 && (Math.abs(c.a) < 0.95 || Math.abs(Math.abs(c.a) - 1.72) < 0.7)) }); this.decks = SECTORS.map((x, i) => deck(this, i, x))
  }
  makeMaterials() {
    const t = A.tex, std = (o) => new THREE.MeshStandardMaterial(o); this.mats = {}; const ridge = ridgeNormal(), hz = hazardTex('#c9950f', '#17140f'), scr = A.tex.metal_n
    this.base = { hz, ridge }
    for (const k in THEMES) {
      const th = THEMES[k], e = { envMap: this.env[k], envMapIntensity: th.envI }, tint = th.tint, pn = ['forge', 'rift', 'void', 'mist', 'data'].includes(k), mm = pn ? t.panel : t.metal, mn = pn ? t.panel_n : t.metal_n
      this.mats[k] = {
        metal: std({ ...e, map: mm, normalMap: mn, color: C(tint, 1.9), metalness: 0.88, roughness: 0.42, roughnessMap: null }),
        dark: std({ ...e, map: mm, normalMap: mn, color: C(tint, 0.65), metalness: 0.8, roughness: 0.6 }),
        pipe: std({ ...e, color: C(tint, 0.62), normalMap: t.metal_n, normalScale: new THREE.Vector2(0.4, 0.4), metalness: 1, roughness: 0.3 }),
        ridge: std({ ...e, map: t.metal, normalMap: ridge, color: C(tint, 1.8), metalness: 0.9, roughness: 0.38 }),
        glass: std({ ...e, color: C(th.env[1], 0.12), normalMap: scr, normalScale: new THREE.Vector2(0.12, 0.12), metalness: 0.95, roughness: 0.07, transparent: true, opacity: k === 'neon' ? 0.2 : 0.26, depthWrite: false, envMapIntensity: 1.7 }),
        lamp: new THREE.MeshBasicMaterial({ color: C(th.lamp, 1.7) }), neon: new THREE.MeshBasicMaterial({ color: C(0xff2fd0, 1.35) }), red: new THREE.MeshBasicMaterial({ color: C(0xff2412, 1.5) }), teal: new THREE.MeshBasicMaterial({ color: C(0x35ffd0, 0.95) }),
        hazard: std({ ...e, map: hz, normalMap: t.metal_n, normalScale: new THREE.Vector2(0.4, 0.4), metalness: 0.4, roughness: 0.5 }),
      }
    }
    this.mats.ice.ice = std({ envMap: this.env.ice, envMapIntensity: 1.1, map: t.ice, normalMap: t.ice_n, normalScale: new THREE.Vector2(1.4, 1.4), color: 0xe2f4ff, metalness: 0.12, roughness: 0.16, emissive: 0x1a4d6e, emissiveMap: t.ice, emissiveIntensity: 0.3 })
    this.mats.ice.crystal = std({ envMap: this.env.ice, envMapIntensity: 2, color: 0xa8e4ff, metalness: 0.2, roughness: 0.06, emissive: 0x2a86b8, emissiveIntensity: 0.5, transparent: true, opacity: 0.82, flatShading: true })
    this.extraMats(t); this.newMats(t)
    // Материалы моделей получают отражения своего отсека
    const own = (m, k, o = {}) => { const c = m.clone(); c.envMap = this.env[k]; c.envMapIntensity = THEMES[k].envI; Object.assign(c, o); return refl(c, 0.26) }; this.own = own; this.cache = new Map()
  }
  mat(m, k, o) { const key = m.uuid + k; if (!this.cache.has(key)) this.cache.set(key, this.own(m, k, o)); return this.cache.get(key) }

  /** Стеклянная галерея: шпангоуты, балки с трубами и лампами, стеклянные панели. */
  gallery(b, x, neon) {
    const M = this.mats[x.theme], r = rng(neon ? 11 : x.theme === 'bio' ? 23 : 4), L = 4, box = new THREE.BoxGeometry(1, 1, 1), pipe = new THREE.CylinderGeometry(0.075, 0.075, 1, 8).rotateX(Math.PI / 2), bolt = new THREE.CylinderGeometry(0.05, 0.06, 0.05, 6)
    const m4 = (a, h, z, sx, sy, sz, off = 0) => onWall(a + off / R, h, 0, 1, z).multiply(new THREE.Matrix4().makeScale(sx, sy, sz))
    let n = 0; for (let s = x.s0; s < x.s1 - 0.1; s += L, n++) {
      const main = n % 3 === 0, w = main ? 0.42 : 0.26, top = main ? 5.74 : 5.82
      b.ring(main ? M.metal : M.dark, s, [[-w, 6.12], [-w, top + 0.1], [-w + 0.1, top], [w - 0.1, top], [w, top + 0.1], [w, 6.12]], 56, 1.6)
      if (main) { b.ring(M.pipe, s, [[-w - 0.12, 5.98], [-w - 0.06, 5.9], [-w, 5.9]], 56); b.ring(M.pipe, s, [[w, 5.9], [w + 0.06, 5.9], [w + 0.12, 5.98]], 56) }
      const bio = x.theme === 'bio'; if (neon) { b.ring(n % 2 ? M.teal : M.neon, s, [[w + 0.005, top + 0.16], [w + 0.05, top + 0.12]], 56); if (main) b.ring(M.neon, s, [[-w - 0.05, top + 0.12], [-w - 0.005, top + 0.16]], 56) }
      else if (main) this.lampS(s)
      if (main) { for (let i = 0; i < 4; i++) b.ring(M.hazard, s, [[-w + 0.12, top - 0.012], [w - 0.12, top - 0.012]], 6, 0.7, (i * 90 + 32) * D, (i * 90 + 58) * D); for (let i = 0; i < 24; i++) for (const z of [-w + 0.06, w - 0.06]) b.add(M.pipe, bolt, m4(i * 15 * D, 6 - top + 0.02, z, 1, 1, 1), s) }
      const z0 = s + w, z1 = s + L - 0.26
      for (let k = 0; k < 8; k++) {
        const ab = (k * 45 + 22.5) * D, big = k % 2 === 0, bw = big ? 0.5 : 0.26, mid = L / 2
        if (!b.inHole(ab, s + mid)) {
          b.add(big ? M.metal : M.dark, box, m4(ab, 0.05, mid, bw, 0.16, L), s, false, 1)
          for (const o of [-1, 1]) b.add(M.pipe, pipe, m4(ab, 0.09, mid, 1, 1, L, o * (bw / 2 + 0.1)), s)
          for (const z of [w + 0.14, L - 0.4]) { b.add(M.metal, box, m4(ab, 0.1, z, bw + 0.46, 0.2, 0.26), s, false, 0.4); for (const o of [-1, 1]) b.add(M.pipe, bolt, m4(ab, 0.21, z, 1, 1, 1, o * (bw / 2 + 0.1)), s) }
          if (big) { const on = neon || n % 2 === 0; b.add(M.dark, box, m4(ab, 0.14, mid, 0.34, 0.1, 1.5), s); if (on) b.add(M.lamp, box, m4(ab, 0.185, mid, neon ? 0.14 : 0.2, 0.05, neon ? 1.3 : 1.05), s) }
        }
        const a0 = ab + (bw / 2) / R, nb = (k * 45 + 67.5) * D, a1 = nb - (big ? 0.13 : 0.25) / R, am = (a0 + a1) / 2; if (b.inHole(am, s + mid)) continue
        const solid = r() < (neon ? 0.1 : bio ? 0.5 : 0.13), dance = neon && s >= x.s0 + 80 && s < x.s0 + 104
        if (dance) b.patch(this.dance, z0, z1, a0, a1, R, 1, 6, 4); else if (solid && bio) this.mossPatch(b, z0, z1, a0, a1, r); else if (solid) { b.patch(M.metal, z0, z1, a0, a1, R, 3); if (r() < 0.5) b.patch(M.hazard, z0 + 0.1, z0 + 0.6, a0 + 0.03, a1 - 0.03, R - 0.006, 0.9) } else b.patch(M.glass, z0, z1, a0, a1, R, 4)
      }
      if (n % 4 === 3) b.flush()
    } b.flush()
  }
  lampS(s, c) { this.lamps.push(s) }
  build_amber(b, x) { this.gallery(b, x, false); this.crates(b, x, [[24, 60], [54, -100], [76, 150], [100, 20], [130, 90], [140, -60]]) }
  build_neon(b, x) {
    this.dance = new THREE.ShaderMaterial({ uniforms: { t: this.time = { value: 0 }, b: this.beat = { value: 0 }, fogColor: { value: C(THEMES.neon.fog) }, fk: { value: THEMES.neon.fogK } }, vertexShader: 'varying vec2 vUv;varying float vD;void main(){vUv=uv;vec4 p=modelViewMatrix*vec4(position,1.);vD=-p.z;gl_Position=projectionMatrix*p;}',
      fragmentShader: 'uniform float t,b;uniform vec3 fogColor;uniform float fk;varying vec2 vUv;varying float vD;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}void main(){vec2 g=vUv*1.02,i=floor(g),f=fract(g);float e=smoothstep(.0,.06,f.x)*smoothstep(1.,.94,f.x)*smoothstep(0.,.06,f.y)*smoothstep(1.,.94,f.y);float k=floor(t*1.97);float r=h(i+k);vec3 c=r<.33?vec3(1.,.08,.7):r<.66?vec3(.05,.55,1.):vec3(1.,.55,.05);float on=step(.42,h(i*1.7+k*3.1));c*=mix(.05,.22+b*.65,on);c=mix(vec3(.012),c,e);float fo=1.-exp(-fk*fk*vD*vD);gl_FragColor=vec4(mix(c,fogColor,fo),1.);}' })
    this.gallery(b, x, true)
    const O = x.s0 - 308, put = (name, s, a, yaw = 0, h = 0, k = 1) => { for (const p of parts('club', name)) b.add(this.mat(p.material, 'neon'), p.geometry, onWall(a * D, h, yaw, k, 0), s) }
    const lounge = (s, a) => { put('table', s, a); put('armchair', s + 1.35, a, Math.PI); put('armchair', s - 1.35, a, 0); put('bottle0', s, a + 3, 0, 0.47); put('bottle2', s + 0.2, a - 3, 0, 0.47); this.collide(s, a * D, 0.75, 0.55); this.collide(s + 1.35, a * D, 0.85, 1); this.collide(s - 1.35, a * D, 0.85, 1) }
    const M = this.mats.neon
    for (const [s, a] of [[322, 45], [334, -90], [352, 90], [358, -45], [372, 0], [416, 135], [432, -45], [438, 180], [452, 0], [328, 180], [450, -135]]) lounge(s + O, a)
    for (const [s, a] of [[366 + O, 135], [396 + O, -45], [418 + O, -90]]) { put('bar', s, a, Math.PI / 2); put('shelf', s, a + 26, Math.PI / 2, 0, 0.9); for (let i = 0; i < 3; i++) put('stool', s - 1.2 + i * 1.1, a - 22); put('bottle1', s + 0.4, a, 0, 1.24); put('bottle4', s - 0.3, a, 0, 1.24); this.collide(s, a * D, 1.45, 1.25); this.collide(s, (a + 26) * D, 1.2, 2.6) }
    for (const [s, a, p] of [[318, 90, 0], [348, -90, 1], [390, 45, 0], [410, -135, 1], [430, 90, 0], [446, -90, 1]].map(([s, ...q]) => [s + O, ...q])) { const m = onWall(a * D + 0.0, 1.3, 0, 1.25, 0); for (const q of parts('club', 'poster' + p)) b.add(this.mat(q.material, 'neon', /Poster/.test(q.material.name) ? { emissive: new THREE.Color(0xffffff), emissiveMap: q.material.map, emissiveIntensity: 0.5 } : {}), q.geometry, m.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)), s); b.add(M.pipe, new THREE.CylinderGeometry(0.05, 0.05, 1), onWall(a * D, 0.4, 0, 1, 0), s) ; this.collide(s, a * D, 0.5, 2) }
    b.flush()
    // Вывеска клуба на оси трубы
    for (const s of [326 + O, 400 + O]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: A.tex.sign, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, color: C(0xff49d8, 1.3) })); center(s, g.position); g.quaternion.copy(surfaceQuat(s, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)); g.userData = { s0: s, s1: s, s }; this.scene.add(g); this.spin.push({ o: g, kind: 'sign', s }); this.chunksExtra = [...(this.chunksExtra ?? []), g] }
  }
  crates(b, x, list) { const M = this.mats[x.theme], g = new THREE.BoxGeometry(1, 1, 1); for (const [s, a] of list) { const k = 1.1; b.add(M.metal, g, onWall(a * D, k / 2 - 0.02, 0.4, 1).multiply(new THREE.Matrix4().makeScale(k, k, k)), x.s0 + s, false, 0.4); b.add(M.hazard, g, onWall(a * D, k / 2 - 0.02, 0.4, 1).multiply(new THREE.Matrix4().makeScale(k * 1.02, 0.26, k * 1.02)), x.s0 + s); this.collide(x.s0 + s, a * D, 0.78, k) } b.flush() }
  build_industrial(b, x) {
    const M = this.mats.industrial, mod = parts('station'); let n = 0
    for (let s = x.s0; s < x.s1 - 1; s += 12, n++) {
      const rot = new THREE.Matrix4().makeRotationZ([0, 90, 180, -90, 0, 180][n % 6] * D); b.ring(M.dark, s, [[0, 6.12], [12, 6.12]], 40, 3)
      for (const p of mod) { const e = p.material.emissiveMap ? { emissiveIntensity: 1.1, emissive: new THREE.Color(0xfff0cf) } : {}; b.add(this.mat(p.material, 'industrial', { ...e, color: C(0xe8ecdc, 0.72) }), p.geometry, rot, s, true) }
      for (const z of [6, 11.6]) { b.ring(M.metal, s + z, [[-0.3, 6.1], [-0.3, 5.86], [-0.22, 5.8], [0.22, 5.8], [0.3, 5.86], [0.3, 6.1]], 56, 1.6); for (let i = 0; i < 4; i++) { const a = (i * 90 + 45) * D; b.ring(M.hazard, s + z, [[-0.2, 5.79], [0.2, 5.79]], 6, 0.7, a + 0.16, a + 0.5); const bx = new THREE.BoxGeometry(0.4, 0.16, 0.5); b.add(M.dark, bx, onWall(a, 0.24, 0, 1), s + z); b.add(M.red, new THREE.BoxGeometry(0.24, 0.08, 0.3), onWall(a, 0.34, 0, 1), s + z) } }
      for (let i = 0; i < 2; i++) { const a = (i * 180 + 20 + n * 47) * D; b.patch(M.ridge, s + 6.4, s + 11.2, a, a + 0.85, 5.965, 0.8) ; b.patch(M.lamp, s + 8.2, s + 9.4, a + 0.36, a + 0.42, 5.95, 1) }
      this.lampS(s + 3); this.lampS(s + 9); if (n % 2) b.flush()
    }
    this.crates(b, x, [[22, 0], [23.4, 11], [48, 120], [66, -60], [92, 180], [110, 45], [126, -140]])
  }
  build_ice(b, x) {
    const M = this.mats.ice, r = rng(31), ph = (a, s) => { const f = 0.5 + 0.5 * Math.sin(a * 2 + s * 0.13 + 1), g = Math.sin(a * 5 + s * 0.7) * Math.sin(s * 0.9 + a * 3) + 0.5 * Math.sin(a * 11 - s * 1.7); return clamp(f * 0.16 + g * 0.05, 0.0, 0.26) }
    let n = 0; for (let s = x.s0; s < x.s1 - 0.1; s += 4, n++) {
      b.ring(M.dark, s, [[-0.35, 6.12], [-0.35, 5.86], [-0.25, 5.76], [0.25, 5.76], [0.35, 5.86], [0.35, 6.12]], 56, 1.6); if (n % 3 === 0) { this.lampS(s + 1); for (const a of [70, 200, 320]) if (!b.inHole(a * D, s + 0.8)) { b.add(M.dark, new THREE.BoxGeometry(0.5, 0.2, 0.7), onWall(a * D, 0.22, 0, 1), s + 0.8); b.add(M.lamp, new THREE.BoxGeometry(0.3, 0.1, 0.46), onWall(a * D, 0.34, 0, 1), s + 0.8) } }
      for (let k = 0; k < 6; k++) { const a0 = k * 60 * D, a1 = (k + 1) * 60 * D, rg = r() < 0.32 && !b.inHole((a0 + a1) / 2, s + 2); if (rg) b.patch(M.ridge, s, s + 4, a0, a1, 6.02, 0.55); else b.patch(M.ice, s, s + 4, a0, a1, 6.03, 5.4, 12, 6, ph) }
      if (n % 2 === 0) { const c = 2 + (r() * 3 | 0); for (let i = 0; i < c; i++) { const a = r() * Math.PI * 2, z = s + 0.8 + r() * 2.6; if (b.inHole(a, z)) continue; this.crystals(b, z, a, r) } }
      for (const a of [62, 74, 205, 216]) if (!b.inHole(a * D, s + 2) && !b.inHole(a * D, s + 0.1) && !b.inHole(a * D, s + 3.9)) b.add(M.pipe, new THREE.CylinderGeometry(0.13, 0.13, 4, 10).rotateX(Math.PI / 2), onWall(a * D, 0.16, 0, 1, 2), s)
      if (n % 4 === 3) b.flush()
    } b.flush()
  }
  crystals(b, s, a, r) {
    const M = this.mats.ice, k = 0.7 + r() * 0.9, c = 4 + (r() * 4 | 0); for (let i = 0; i < c; i++) { const h = k * (0.6 + r() * 1.1) * (i ? 0.7 : 1.25), w = 0.12 + h * 0.13, g = new THREE.CylinderGeometry(w * 0.75, w, h * 0.72, 6).translate(0, h * 0.36, 0), t = new THREE.ConeGeometry(w * 0.75, h * 0.35, 6).translate(0, h * 0.895, 0), m = onWall(a, 0, 0, 1).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((r() - 0.5) * (i ? 1.3 : 0.2), r() * 6, (r() - 0.5) * (i ? 1.3 : 0.2)))); m.multiply(new THREE.Matrix4().makeTranslation((r() - 0.5) * 0.4 * k, -0.1, (r() - 0.5) * 0.4 * k)); b.add(M.crystal, g, m, s); b.add(M.crystal, t, m, s) } this.collide(s, a, 0.5 * k, k * 1.1)
  }
  build_core(b, x) {
    const M = this.mats.core; const m = parts('hallway')[0], mat = this.mat(m.material, 'core', { emissiveIntensity: 0.6, emissive: new THREE.Color(0xff9a50), color: C(0xffffff, 0.55), metalness: 1 }); b.ring(M.dark, x.s0, [[0, 6.16], [114, 6.16]], 40, 3)
    // модель целиком 114 м — режем на куски для отсечения по видимости
    const g = splitZ(m.geometry, 2), P = g.attributes.position, I = g.index, S = 7, buckets = Array.from({ length: S }, () => []); for (let i = 0; i < I.count; i += 3) buckets[clamp(Math.floor(P.getZ(I.getX(i)) / 16.3), 0, S - 1)].push(I.getX(i), I.getX(i + 1), I.getX(i + 2))
    buckets.forEach((ix, k) => {
      const map = new Map(), sub = new THREE.BufferGeometry(), idx = ix.map((i) => { if (!map.has(i)) map.set(i, map.size); return map.get(i) }), keys = [...map.keys()]; for (const n of ['position', 'normal', 'uv']) { const at = g.attributes[n], z = at.itemSize, arr = new Float32Array(keys.length * z); keys.forEach((i, j) => { for (let c = 0; c < z; c++) arr[j * z + c] = at.array[i * z + c] }); sub.setAttribute(n, new THREE.BufferAttribute(arr, z)) } sub.setIndex(idx); b.add(mat, sub, null, x.s0, true)
      for (let z = k * 16; z < k * 16 + 16 && z < 112; z += 8) { b.ring(M.metal, x.s0 + z, [[-0.34, 6.1], [-0.34, 5.82], [-0.24, 5.72], [0.24, 5.72], [0.34, 5.82], [0.34, 6.1]], 56, 1.6); b.ring(M.red, x.s0 + z, [[0.35, 5.88], [0.39, 5.84]], 56); this.lampS(x.s0 + z + 2) } b.flush()
    })
    // Ядро реактора: сферы пользователя на оси
    const S1 = x.s1 - 4; this.core = new THREE.Group(); const sp = parts('spheres', 'spheres1')[0], big = new THREE.Mesh(sp.geometry, this.own(sp.material, 'core', { emissiveIntensity: 2.4 })); big.scale.setScalar(2.6); this.core.add(big); const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fx.soft, color: C(0xff5030, 0.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); halo.scale.setScalar(14); this.core.add(halo); center(S1 - 2, this.core.position); this.core.quaternion.copy(surfaceQuat(S1 - 2, 0)); this.scene.add(this.core); this.core.userData = { s0: S1, s1: S1 }; this.chunksExtra.push(this.core); this.spin.push({ o: big, kind: 'spin', s: S1, w: 0.7 })
  }
  collide(s, a, r, h) { this.colliders.push({ s, a: wrap(a), r, h }) }
  holeFrame(h) { // светящаяся кромка пробоины
    const k = SECTORS.find((x) => h.s0 >= x.s0 && h.s0 < x.s1).theme, M = this.mats[k], b = new Builder(this.scene), full = h.w >= Math.PI, a0 = full ? 0 : h.a - h.w, a1 = full ? Math.PI * 2 : h.a + h.w, seg = Math.ceil((a1 - a0) / 0.1)
    for (const [s, d] of [[h.s0, -1], [h.s1, 1]]) { b.ring(M.hazard, s, d < 0 ? [[-0.34, 5.93], [0, 5.93], [0, 6.15]] : [[0, 6.15], [0, 5.93], [0.34, 5.93]], seg, 0.8, a0, a1); b.ring(M.red, s, d < 0 ? [[-0.42, 5.94], [-0.35, 5.93]] : [[0.35, 5.93], [0.42, 5.94]], seg, 1, a0, a1) }
    b.flush(); this.chunksExtra ??= []; this.chunksExtra.push(...b.chunks)
  }
  addPylon(i, s, a, k) {
    const g = new THREE.Group(), th = SECTORS[i].theme; for (const p of parts('props', 'props' + k)) { const m = new THREE.Mesh(p.geometry, this.own(p.material, th, { emissiveIntensity: 1.7 })); m.castShadow = true; g.add(m) }
    point(s, a, 0.02, g.position); surfaceQuat(s, a, g.quaternion); g.scale.setScalar(1.25); this.scene.add(g)
    const col = [0x4dff5a, 0xffa23a, 0xff46e0][k], ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.03, 6, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C(col, 1.7) })); ring.position.y = 0.1; g.add(ring)
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: C(col, 0.8), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); beam.scale.y = 7; g.add(beam)
    this.pylons.push({ i, s, a: wrap(a), hp: 190, max: 190, g, ring, beam, col, r: 0.95, h: 1.1, alive: true, pos: point(s, a, 1.1) }); this.collide(s, a, 0.75, 1.9); this.pylons.at(-1).col3 = this.colliders.at(-1)
  }
  killPylon(p) { p.alive = false; p.g.children.forEach((c, j) => (c.visible = j < 1)); p.g.children[0].material.emissiveIntensity = 0; p.g.children[0].material.color.setScalar(0.25); this.fx.explode(p.pos, 1.6, p.col); this.audio.explode(1); const left = this.pylons.filter((q) => q.i === p.i && q.alive).length; return left }
  /** Узел, разбитый до гибели героини, остаётся разбитым. */
  mutePylon(p) { p.alive = false; p.hp = 0; p.g.children.forEach((c, j) => (c.visible = j < 1)); const m = p.g.children[0].material; m.emissiveIntensity = 0; m.color.setScalar(0.25) }
  addDoor(s, start) { // ирисовая диафрагма
    const k = SECTORS.find((x) => s <= x.s1).theme, M = this.mats[k], g = new THREE.Group(), blades = []; center(s, g.position); g.quaternion.copy(surfaceQuat(s, 0)); const N = 8
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.absarc(0, 0, 6.3, -Math.PI / N - 0.12, Math.PI / N + 0.12); sh.lineTo(0, 0); const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 6 }); const u = bg.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 3, u.getY(i) / 3)
    const hs = new THREE.Shape(); hs.absarc(0, 0, 4.2, -0.33, 0.33, false); hs.absarc(0, 0, 3.6, 0.33, -0.33, true); const hg = new THREE.ShapeGeometry(hs, 8); { const u = hg.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.7, u.getY(i) * 0.7) }
    for (let i = 0; i < N; i++) { const piv = new THREE.Group(), bl = new THREE.Mesh(bg, M.metal), z = 0.05 * (i % 2); bl.position.z = z - 0.1; const h1 = new THREE.Mesh(hg, M.hazard); h1.position.z = z + 0.19; const h2 = h1.clone(); h2.position.z = z - 0.17; h2.rotation.y = Math.PI; h2.scale.x = -1; h2.scale.z = -1; const mv = new THREE.Group(); mv.add(bl, h1); const back = new THREE.Mesh(hg, M.hazard.clone()); back.material.side = THREE.DoubleSide; back.position.z = z - 0.17; mv.add(back); piv.rotation.z = i / N * Math.PI * 2; piv.add(mv); g.add(piv); blades.push(mv) }
    const lightM = new THREE.MeshBasicMaterial({ color: C(0xff2412, 1.5) }); for (const z of [-0.65, 0.65]) { const t = new THREE.Mesh(new THREE.TorusGeometry(5.62, 0.06, 6, 64), lightM); t.position.z = z; g.add(t) }
    const fr = new Builder(this.scene); fr.ring(M.metal, s, [[-0.9, 6.15], [-0.9, 5.7], [-0.7, 5.52], [-0.32, 5.52], [-0.32, 6.1]], 64, 1.6); fr.ring(M.metal, s, [[0.32, 6.1], [0.32, 5.52], [0.7, 5.52], [0.9, 5.7], [0.9, 6.15]], 64, 1.6); fr.flush(); (this.chunksExtra ??= []).push(...fr.chunks, g); g.userData = { s0: s, s1: s }
    this.scene.add(g); this.doors.push({ s, g, blades, lightM, open: 0, target: 0, start })
  }
  door(i) { return this.doors.find((d) => d.s === SECTORS[i].s1) }
  openDoor(i, instant) { const d = this.door(i); if (!d) return; d.target = 1; if (instant) d.open = 1; else this.audio.door() }
  addLasers() { // вращающиеся лучи: [s, лучей, скорость]
    for (const [s, n, w] of [[196, 2, 0.8], [228, 3, -0.7], [270, 3, 0.95], [394.5, 2, -0.9], [538, 3, 0.6], [604, 4, -0.55], [392, 3, 0.75, 1], [1100, 2, 0.7, 1], [1148, 3, -0.6, 1]].map(([s, n, w, raw]) => [raw ? S3(s) : sh(s), n, w])) {
      const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: C(0xff2a18, 2.2) }), gl = new THREE.MeshBasicMaterial({ color: C(0xff2010, 0.5), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }); center(s, g.position); g.quaternion.copy(surfaceQuat(s, 0)); const spin = new THREE.Group(); g.add(spin)
      const th = SECTORS.find((x) => s < x.s1).theme; spin.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), this.mats[th].metal)); const eye = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.05, 6, 24), mat); spin.add(eye)
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; for (const [r, m] of [[0.035, mat], [0.14, gl]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 5.5, 8, 1, true).translate(0, -3.15, 0), m); c.rotation.z = a; spin.add(c) } }
      g.userData = { s0: s, s1: s }; this.chunksExtra.push(g); this.scene.add(g); this.lasers.push({ s, n, w, spin, ang: Math.random() * 6 })
    }
  }
  addPlates() { // электроплиты: цикл вкл/выкл
    this.plateU = { value: 0 }
    for (const [s0, s1, a, w, ph] of [[176, 182, 0, 0.9, 0], [214, 220, 180, 1.1, 1.2], [238, 244, 60, 1, 0.4], [238, 244, -120, 1, 1.9], [282, 286, 0, 1.6, 0.9], [634, 640, 0, 1.1, 0], [634, 640, 180, 0.9, 1.5], [700, 706, 90, 1, 0.7], [700, 706, -90, 1, 2]].map(([a, b, ...q]) => [sh(a), sh(b), ...q])) {
      const u = { t: this.plateU, on: { value: 0 } }, m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float t,on;varying vec2 vUv;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){vec2 p=vUv*2.2;float a=abs(n(p*1.7+vec2(t*3.,-t*2.))-.5)+abs(n(p*3.9-vec2(t*4.,t*3.))-.5)*.5;float arc=smoothstep(.13,.0,a);vec2 g=abs(fract(vUv*2.)-.5);float grid=smoothstep(.44,.49,max(g.x,g.y));vec3 c=vec3(.25,.65,1.)*(grid*(.18+on*.7)+arc*on*2.2+on*.07);gl_FragColor=vec4(c,1.);}' })
      const b = new Builder(this.scene); b.patch(m, s0, s1, a * D - w, a * D + w, 5.97, 1); b.ring(this.mats.industrial.hazard, s0, [[-0.2, 5.96], [0.05, 5.96]], 16, 0.7, a * D - w, a * D + w); b.ring(this.mats.industrial.hazard, s1, [[-0.05, 5.96], [0.2, 5.96]], 16, 0.7, a * D - w, a * D + w); b.flush(); this.chunksExtra.push(...b.chunks); this.plates.push({ s0, s1, a: a * D, w, ph, u, on: 0 })
    }
  }
  glow() { // свет в конце тоннеля
    this.far = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fx.soft, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); this.far.scale.setScalar(15); this.scene.add(this.far)
  }
  addGuns(W) { SECTORS.forEach((x, sec) => { if (!x.gun) return; const w = x.gun, s = x.s0 + 13, a = 0, col = W[w].col, M = this.mats[x.theme], g = new THREE.Group(), it = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: C(col, 1.7) }); point(s, a, 0, g.position); surfaceQuat(s, a, g.quaternion); const add = (geo, m, y, p = g) => { const o = new THREE.Mesh(geo, m); o.position.y = y; p.add(o); return o }
    add(new THREE.CylinderGeometry(0.62, 0.8, 0.24, 8), M.metal, 0.14); add(new THREE.TorusGeometry(0.6, 0.035, 6, 40).rotateX(Math.PI / 2), glow, 0.27); it.position.y = 1.15; g.add(it); add(new THREE.OctahedronGeometry(0.2, 0), glow, 0, it); for (let i = 0; i < 2; i++) { const t = add(new THREE.TorusGeometry(0.36 + i * 0.1, 0.03, 8, 40), i ? M.pipe : glow, 0, it); t.rotation.set(i * 1.3, 0.6, 0); this.spin.push({ o: t, kind: 'gyro', s, w: 1.4 - i * 2.6 }) } if (w === 6) { const h = this.fx.holeMesh(0.14); it.add(h) }
    const col2 = add(new THREE.CylinderGeometry(0.55, 0.62, 3.6, 24, 1, true), shader('uniform vec3 c;void main(){float n=fb(vec2(u.x*9.,u.y*2.-T*.9));gl_FragColor=vec4(c*(1.-u.y)*(1.-u.y)*(.25+n*.8)*pow(max(0.,1.-abs(dot(normalize(vN),normalize(vV)))*.7),1.5),1.);}', { c: { value: C(col, 0.45) } }), 2.05); col2.renderOrder = 5; const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fx.soft, color: C(col, 0.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); h.scale.setScalar(2.2); it.add(h); this.scene.add(g); this.spin.push({ o: it, s, w: 1.1 }); this.guns.push({ g, s, a, w, sec, pos: point(s, a, 1.2), got: false }) }) }
  drop(pos, s, a, h, type) { const col = type === 'hp' ? 0x3dff8a : type === 'rocket' ? 0xff8a2a : 0x35d6ff, sp = parts('spheres', 'spheres0')[0]; this._orbG ??= sp.geometry; const m = new THREE.Mesh(this._orbG, new THREE.MeshStandardMaterial({ color: 0x223344, emissive: col, emissiveIntensity: 1.1, metalness: 0.6, roughness: 0.3 })); m.scale.setScalar(type === 'hp' ? 0.2 : 0.13); const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fx.soft, color: C(col, 0.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); spr.scale.setScalar(5); m.add(spr); m.position.copy(pos); this.scene.add(m); this.pickups.push({ m, type, t: 0, vel: new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5) }) }
  /** Высота рельефа под ногами: шпангоуты, балки. */
  /** Насколько близко пробоина: 0 далеко, 1 у кромки. */
  vent(s, a) { let k = 0; for (const h of HOLES) { const ds = h.s0 > s ? h.s0 - s : h.s1 < s ? s - h.s1 : 0; if (ds > 9) continue; const da = Math.max(0, Math.abs(wrap(a - h.a)) - h.w) * R; k = Math.max(k, 1 - Math.hypot(ds, da) / 9) } return k }
  floor(s, a) {
    const x = sectorAt(s), th = x.theme; const bump = (d, w, h) => (Math.abs(d) < w ? h * Math.min(1, (w - Math.abs(d)) / 0.12) : 0); const per = (p, o = 0) => { const d = ((s - x.s0 - o) % p + p) % p; return Math.min(d, p - d) }
    if (th === 'mist') return Math.max(0.03, bump(per(7), 0.5, 0.26)); if (th === 'aqua') return Math.max(bump(per(7), 0.45, 0.22), bump(wrap((a - 30 * D) * 6) / 6 * R, 0.42, 0.14)); if (th === 'data') return Math.max(0.04, bump(per(5), 0.16, 0.1))
    if (th === 'forge' || th === 'void') return Math.max(0.03, bump(per(6), 0.5, 0.24)); if (th === 'rift') return 0.05
    if (th === 'amber' || th === 'neon' || th === 'bio') return Math.max(bump(per(4), 0.4, per(12) < 0.45 ? 0.26 : 0.18), bump(wrap((a - 22.5 * D) * 8) / 8 * R, 0.4, 0.14))
    if (th === 'ice') return Math.max(0.1, bump(per(4), 0.42, 0.24)); if (th === 'industrial') { const z = s - x.s0, n = Math.floor(z / 12), top = wrap(a - ([0, 90, 180, -90, 0, 180][n % 6] + 180) * D), m = z % 12; return Math.max(0.04, bump(Math.min(per(12, 6), per(12, 11.6)), 0.4, 0.2), bump(per(12, 5.5), 0.65, Math.abs(Math.sin(top)) > 0.35 ? 0.3 : 0.05), Math.abs(top) < 0.26 ? (m > 3.2 && m < 8.4 ? 0.23 : 0.12) : 0) }
    return Math.max(bump(per(8), 0.45, 0.28), Math.abs(a) < 0.3 ? Math.min(0.27, 0.02 + (s - x.s0) * 0.0045) : 0.03)
  }
  update(dt, t, s, cam) {
    this.time.value = t; this.plateU.value = t
    for (const c of this.chunks) c.visible = c.userData.s1 > s - 40 && c.userData.s0 < s + 150; for (const c of this.chunksExtra) c.visible = c.userData.s1 > s - 40 && c.userData.s0 < s + 150
    // Закрытая дверь прячет всё, что за ней
    const near = this.doors.filter((d) => d.open < 0.02); for (const d of near) for (const c of [...this.chunks, ...this.chunksExtra]) { if (d.s > s && c.userData.s0 >= d.s + 0.5) c.visible = false; if (d.s < s && c.userData.s1 <= d.s - 0.5) c.visible = false }
    for (const d of this.doors) { if (d.open !== d.target) { d.open += Math.sign(d.target - d.open) * Math.min(dt * 0.7, Math.abs(d.target - d.open)) } const e = d.open * d.open * (3 - 2 * d.open); for (const b of d.blades) { b.position.x = e * 6.6; b.rotation.z = e * 0.5; b.visible = d.open < 0.99 } d.lightM.color.copy(d.target ? C(0x35ff7a, 1.3) : C(0xff2412, 1.5)) }
    for (const l of this.lasers) { l.ang += l.w * dt; l.spin.rotation.z = -l.ang }
    for (const p of this.plates) { const c = (t + p.ph) % 3.2; p.on = c < 1.5 ? 1 : c > 2.7 ? 0.25 : 0; p.u.on.value += ((p.on === 1 ? 1 : p.on ? 0.15 + 0.15 * Math.sin(t * 40) : 0) - p.u.on.value) * Math.min(1, dt * 14) }
    for (const p of this.pylons) if (p.alive) { p.ring.position.y = 0.3 + 0.9 * (0.5 + 0.5 * Math.sin(t * 2 + p.s)); p.beam.material.opacity = 0.3 + 0.2 * Math.sin(t * 9 + p.s) }
    for (const o of this.spin) { if (o.kind === 'sign') o.o.material.opacity = Math.sin(t * 31) > 0.96 ? 0.3 : 0.85 + 0.15 * this.beat.value; else if (o.kind === 'gyro') { o.o.rotation.x += o.w * dt; o.o.rotation.y += o.w * dt * 0.6 } else o.o.rotation.y += o.w * dt }
    this.beat.value *= Math.exp(-6 * dt); this.updateExtra(dt, t, s, cam); this.updateNew(dt, t, s, cam); for (const d of this.decks) d.update(dt, t, s)
  }
}
