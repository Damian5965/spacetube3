// Враги пятой версии. У каждого отсека свой хозяин: щитоносец, невидимка, огнемётчик, фантом, медуза, жук, снайпер, куб, скат и тень.
import * as THREE from 'three'
import * as SK from 'three/addons/utils/SkeletonUtils.js'
import { A } from './assets.js'; import { R, ZONE, point, surfaceQuat, radial, tangent, axes, wrap, clamp, damp, rand } from './path.js'
import { SECTORS, THEMES, inHole } from './level.js'; import { actor, shader, TIME } from './gfx.js'
const V = () => new THREE.Vector3(), v = V(), v2 = V(), v3 = V(), q = new THREE.Quaternion(), C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), D = Math.PI / 180, PI = Math.PI
const H = { sk: 'trooper', r: 0.98, h: 1 }
export const TYPES3 = {
  shield: { ...H, hp: 115, speed: 3.5, near: 2, far: 6.5, score: 180, dmg: 8 },
  stalker: { ...H, hp: 82, speed: 7.2, near: 0, far: 0, score: 190, dmg: 20 },
  pyro: { ...H, hp: 190, speed: 3.5, near: 3, far: 5.4, score: 230, dmg: 6 },
  phantom: { ...H, hp: 88, speed: 4.4, near: 5, far: 10, score: 200, dmg: 11 },
  sniper: { ...H, hp: 82, speed: 5.4, near: 13, far: 25, score: 210, dmg: 32 },
  echo: { hp: 150, r: 0.75, h: 1, speed: 6.4, score: 260, dmg: 10 },
  jelly: { fly: 1, hp: 66, r: 0.85, h: 3, speed: 3.1, score: 150, dmg: 13 }, jellet: { fly: 1, hp: 16, r: 0.5, h: 2.6, speed: 4.4, score: 30, dmg: 7 },
  bug: { hp: 36, r: 0.62, h: 0.42, speed: 5.8, score: 70, dmg: 11 },
  cube: { fly: 1, hp: 130, r: 0.95, h: 3.1, speed: 0, score: 220, dmg: 10 }, cubelet: { fly: 1, hp: 22, r: 0.48, h: 2.6, speed: 0, score: 40, dmg: 8 },
  ray: { fly: 1, hp: 95, r: 1.05, h: 3.4, speed: 8.2, score: 210, dmg: 15 },
  // из капсул: заметно крепче местной мелочи, зато роняют аптечку
  brute: { hp: 145, r: 1.05, h: 1.15, speed: 4.7, score: 320, dmg: 19 },
  cryo: { hp: 165, r: 1.1, h: 1.3, speed: 3.5, score: 340, dmg: 17 },
}
/** Имя и подсказка: показываются, когда враг встречается впервые. */
export const NAMES = {
  spider: ['Пауки', 'Стреляют очередями. Бей по ногам и по орудию'], runner: ['Камикадзе', 'Бегут и взрываются. Сбивай издалека'], drone: ['Дроны', 'Кружат под потолком'], heavy: ['Тяжёлый робот', 'Медленный, но живучий'], turret: ['Турели', 'Луч прицела предупреждает об очереди'], mine: ['Мины', 'Плывут к тебе. Сбивай на расстоянии'], spitter: ['Цветы', 'Споры летят за тобой, их можно отразить щитом'],
  trooper: ['Штурмовики', 'Выбей оружие из рук или бей в голову'], monster: ['Монстры', 'Быстрее, когда ты не смотришь'],
  shield: ['Щитоносцы', 'Щит держит пули. Бей по ногам, обходи сбоку или взрывай'], stalker: ['Невидимки', 'В тумане видны только красные глаза'], pyro: ['Огнемётчики', 'Держи дистанцию. Баллоны на спине взрываются'], phantom: ['Фантомы', 'Танцуют, исчезают и мечут диски'],
  jelly: ['Медузы', 'Бьют током вблизи. Большая распадается на двух малых'], bug: ['Жуки', 'Прыгают со стенки на стенку'], sniper: ['Снайперы', 'Луч замер, значит сейчас выстрел: рывок или щит'], cube: ['Осколки архива', 'Скачут по сетке, бьют рядами и раскалываются'], ray: ['Скаты', 'Пикируют вдоль трубы. Стреляй, когда идут навстречу'],
  brute: ['Вылуп', 'Вылез из биокапсулы. Бьёт лапой вплотную и роняет аптечку'], cryo: ['Криотварь', 'Разморозился из капсулы. Держит дистанцию и бьёт льдом'], echo: ['Тени', 'Это твой силуэт'],
}
/** Броня и цвета гуманоидов. */
export const SKIN = {
  trooper: { arm: 0x3a3230, trim: 0x8a3508, vis: 0xff3a18, body: 0x555a64 }, shield: { arm: 0x57512a, trim: 0xb8890c, vis: 0xffcf3a, body: 0x55543e, gun: 0xffb040 }, stalker: { arm: 0x0e1418, trim: 0x1f3a44, vis: 0xff2020, body: 0x1a2226, gun: 'blade', glow: 0x6fd8ff },
  pyro: { arm: 0xa8481c, trim: 0xe08a2a, vis: 0xffc04a, body: 0x6a5a50, em: 0.28, gun: 'flame' }, phantom: { arm: 0x160c28, trim: 0xd01a9a, vis: 0x46dcff, body: 0x140c20, gun: 'disc', glow: 0xff40c8, em: 0.9 }, sniper: { arm: 0xc9d6e2, trim: 0x2f6a92, vis: 0x58c8ff, body: 0x7c8894, gun: 'long' },
}
const THEMED = { industrial: { arm: 0x4a4c26, trim: 0xa8820c }, ice: { arm: 0xb4c4d2, trim: 0x35617c, vis: 0x58c8ff }, data: { arm: 0xb8bcc2, trim: 0x8a1c34, vis: 0xff4a6a }, rift: { arm: 0x322c4a, trim: 0xb0622a, vis: 0xffa040 }, core: { arm: 0x4c1a16, trim: 0x20181a } }
export const skinOf = (type, th) => ({ ...SKIN.trooper, ...SKIN[type], ...(type === 'trooper' ? THEMED[th] : null) })
/** Окраска пауков и дронов по отсекам. */
export const PAINT = { amber: [0xffd9a0, 0], industrial: [0xd8c860, 0xffd23a], mist: [0x8aa0a8, 0x7ad8ff], forge: [0xc06a48, 0xff7a1a], neon: [0x8a6aff, 0xff3ddc], aqua: [0x6ac0c8, 0x3ae0ff], bio: [0x9ad08a, 0x6aff9a], ice: [0xa8cbe4, 0x7ac8ff], data: [0xf0f4f8, 0xff4a6a], core: [0xff8a78, 0xff2a1a], rift: [0x9a8ae0, 0xffa040], void: [0x9a70e0, 0xc070ff] }

let W = null
/** Оружие: клинок, огнемёт, диск, длинная винтовка. Дуло помечено пустым узлом mz. */
export function weapon(kind, base) {
  W ??= { b: new THREE.BoxGeometry(1, 1, 1), c: new THREE.CylinderGeometry(1, 1, 1, 12).rotateX(PI / 2), d: new THREE.MeshStandardMaterial({ color: 0x1b1c20, metalness: 0.8, roughness: 0.4 }), m: new THREE.MeshStandardMaterial({ color: 0x7c8088, metalness: 0.95, roughness: 0.28 }), t: new THREE.TorusGeometry(0.17, 0.018, 8, 36), hot: new THREE.MeshStandardMaterial({ color: 0xb0521a, metalness: 0.8, roughness: 0.42 }) }
  const g = new THREE.Group(), add = (geo, m, x, y, z, a, b, c) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(a, b, c); o.castShadow = true; g.add(o); return o }, mz = (z) => { const o = new THREE.Object3D(); o.position.set(0, 0.03, z); g.add(o); g.userData.mz = o; return g }, gl = (h, k = 1.5) => new THREE.MeshBasicMaterial({ color: C(h, k) })
  if (kind === 'blade') { add(W.b, W.d, 0, 0, 0.02, 0.04, 0.05, 0.24); add(W.b, W.m, 0, 0.01, 0.56, 0.014, 0.075, 0.9); add(W.b, gl(0x6fd8ff, 1.1), 0, 0.05, 0.56, 0.008, 0.012, 0.88); return mz(1) }
  if (kind === 'flame') { add(W.c, W.hot, 0, 0.04, 0.1, 0.075, 0.075, 0.5); add(W.c, W.d, 0, 0.04, 0.46, 0.045, 0.045, 0.3); add(W.c, W.m, 0, 0.04, 0.62, 0.07, 0.07, 0.1); add(W.b, W.d, 0, -0.06, 0, 0.04, 0.14, 0.05); add(W.c, gl(0xff8a2a, 1.3), 0, -0.02, 0.64, 0.016, 0.016, 0.05); return mz(0.72) }
  if (kind === 'disc') { const t = add(W.t, gl(0xff40c8, 1.4), 0, 0.02, 0.2, 1, 1, 1); t.rotation.x = PI / 2; const u = add(W.t, gl(0x46dcff, 1.2), 0, 0.02, 0.2, 0.62, 0.62, 1); u.rotation.x = PI / 2; return mz(0.35) }
  const r = base(0x58c8ff); if (kind === 'long') { const x = new THREE.Mesh(W.c, W.d); x.position.set(0, 0.06, 0.82); x.scale.set(0.016, 0.016, 0.62); r.add(x); const s = new THREE.Mesh(W.c, W.m); s.position.set(0, 0.165, 0.08); s.scale.set(0.03, 0.03, 0.26); r.add(s); r.userData.mz.position.z = 1.15 } return r
}
const jellyMat = (u, c1, c2) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { T: TIME, hit: u.hit, ink: u.in, ch: u.ch, ph: u.ph, a: { value: C(c1) }, b: { value: C(c2) } }, vertexShader: 'uniform float T,ph,ch;attribute float k;varying vec3 n,w;varying float vk,y;void main(){vec3 p=position;float t=T*2.6+ph,s=sin(t-p.y*2.2);if(k<.5){float e=smoothstep(.25,-.35,p.y);p.xz*=1.+s*.13*e;p.y+=s*.07;}else{float d=max(0.,-p.y);p.x+=sin(t-d*3.+k*9.)*.16*d;p.z+=cos(t*.9-d*2.6+k*7.)*.16*d;p.xz*=1.+ch*d*.5;}vk=k;y=p.y;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(p,1.);w=normalize(-q.xyz);gl_Position=projectionMatrix*q;}', fragmentShader: 'uniform float T,hit,ink,ch,ph;uniform vec3 a,b;varying vec3 n,w;varying float vk,y;void main(){if(fract(sin(dot(floor(gl_FragCoord.xy*.35),vec2(12.9,78.2)))*43758.5)>ink*1.05)discard;float f=pow(max(0.,1.-abs(dot(normalize(n),normalize(w)))),1.7);vec3 c=mix(b*.22,a,f)*(vk<.5?.95:.7);c+=a*ch*(.5+.5*sin(T*50.))*.7+vec3(1.,.9,.8)*hit*.5;float al=vk<.5?.32+f*.6:.55*smoothstep(-2.1,-.4,y);gl_FragColor=vec4(c,al);}' })
let JG = null
function jellyGeo() {
  if (JG) return JG; const P = [], N = [], K = [], I = []; const put = (g, k) => { const o = P.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); K.push(k) } for (let i = 0; i < g.index.count; i++) I.push(o + g.index.getX(i)) }
  const pr = []; for (let i = 0; i <= 16; i++) { const t = i / 16 * 1.9; pr.push(new THREE.Vector2(Math.sin(t) * 0.78, Math.cos(t) * 0.62)) } put(new THREE.LatheGeometry(pr, 40), 0); put(new THREE.SphereGeometry(0.26, 16, 10).translate(0, 0.12, 0), 0.02)
  for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI, l = 1.3 + (i % 3) * 0.35, x = Math.cos(a) * (i % 2 ? 0.62 : 0.3), z = Math.sin(a) * (i % 2 ? 0.62 : 0.3); put(new THREE.CylinderGeometry(0.026, 0.006, l, 5, 14, true).translate(x, -l / 2 - 0.1, z), 0.55 + i * 0.05) }
  JG = new THREE.BufferGeometry(); JG.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); JG.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); JG.setAttribute('k', new THREE.Float32BufferAttribute(K, 1)); JG.setIndex(I); return JG
}
let RG = null
function rayGeo() { // скат: крылья сходят на нет, хвост тонкий
  if (RG) return RG; const g = new THREE.SphereGeometry(1, 40, 20), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const w = Math.abs(x); p.setXYZ(i, x * 1.75, y * 0.3 * Math.pow(Math.max(0, 1 - w), 0.75) + y * 0.025, z * 0.95 - w * w * 0.75 + (z > 0.6 && w < 0.3 ? 0.12 : 0)) } g.computeVertexNormals(); return (RG = g)
}
let MB = 0
/** Тело некроморфа из monster.glb: настоящая модель с анимацией, а не набор шаров. */
export function beastBody(env, ice, H = 1.6, tint) {
  const src = A.gltf.monster, o = SK.clone(src.scene)
  if (!MB) { const b = new THREE.Box3().setFromObject(src.scene); MB = { h: b.getSize(V()).y || 1, y: b.min.y } }
  o.scale.setScalar(H / MB.h); o.position.y = -MB.y * (H / MB.h)
  const mats = []
  o.traverse((x) => { if (!x.isMesh) return; x.frustumCulled = false; x.castShadow = true; x.material = x.material.clone(); x.material.envMap = env; x.material.envMapIntensity = 1.6; x.material.color.set(tint ?? (ice ? 0xbcd8ee : 0xa8d68e)).multiplyScalar(1.15); mats.push(x.material) })
  const mx = new THREE.AnimationMixer(o), ac = {}
  for (const c of src.animations) if (c.name === 'idle' || c.name === 'legsWalk' || c.name === 'legsRun') { const a = mx.clipAction(c); a.play(); a.setEffectiveWeight(c.name === 'idle' ? 1 : 0); ac[c.name] = a }
  mx.setTime(Math.random() * 4)
  return { o, mx, ac, mats }
}
const base3 = (G, e, env, color, em, emk, o = {}) => actor(new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: 0.35, envMap: env, envMapIntensity: 1.5, emissive: em ?? 0, emissiveIntensity: emk ?? 1, ...o }), e.u, 0.9)

export const foes3 = {
  build3(type, th, env) {
    const G = this.G, g = this.root, glow = (c, s) => { const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.fx.soft, color: C(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); e.scale.setScalar(s); return e }, mesh = (geo, m, p) => { const o = new THREE.Mesh(geo, m); o.castShadow = !m.isMeshBasicMaterial; (p ?? g).add(o); return o }
    this.eye = null; if (this.T.fly) this.h = this.T.h
    if (type === 'jelly' || type === 'jellet') { const k = type === 'jelly' ? 1 : 0.5; this.u.ch = { value: 0 }; this.u.ph = { value: rand(6) }; this.ball = mesh(jellyGeo(), jellyMat(this.u, k === 1 ? 0x58d0ff : 0xff9ad0, 0x2a50c0)); this.ball.scale.setScalar(k); this.ball.renderOrder = 3; this.ball.castShadow = false; this.eye = glow(k === 1 ? 0x40a8d0 : 0xc05a90, 1.7 * k); g.add(this.eye) }
    else if (type === 'bug') {
      const sh = base3(G, this, env, 0x2c4a26, 0, 1, { metalness: 0.55, roughness: 0.28 }), dk = base3(G, this, env, 0x16211a), lit = new THREE.MeshBasicMaterial({ color: C(0x9aff5a, 1.1) }), sp = (this._sp = new THREE.SphereGeometry(1, 20, 14)); this.model = new THREE.Group(); g.add(this.model); const m = this.model
      const a = mesh(sp, sh, m); a.scale.set(0.38, 0.25, 0.5); a.position.set(0, 0.42, -0.22); const h = mesh(sp, dk, m); h.scale.set(0.24, 0.17, 0.25); h.position.set(0, 0.36, 0.34); for (const x of [-1, 1]) { const e = mesh(sp, lit, m); e.scale.setScalar(0.055); e.position.set(x * 0.13, 0.42, 0.52); const j = mesh(new THREE.ConeGeometry(0.035, 0.26, 5).rotateX(PI / 2), dk, m); j.position.set(x * 0.09, 0.28, 0.64); j.rotation.y = -x * 0.35 }
      for (let i = 0; i < 3; i++) { const s = mesh(sp, lit, m); s.scale.set(0.24 - i * 0.05, 0.03, 0.045); s.position.set(0, 0.655 - i * i * 0.022, -0.1 - i * 0.18) }
      this.bl = []; const seg = new THREE.BoxGeometry(0.045, 0.045, 1).translate(0, 0, 0.5); for (let i = 0; i < 6; i++) { const x = i % 2 ? 1 : -1, z = 0.2 - (i >> 1) * 0.26, p = new THREE.Group(), k = new THREE.Group(); p.position.set(x * 0.2, 0.36, z); p.rotation.set(-0.5, x * (PI / 2 - (1 - (i >> 1)) * 0.5), 0, 'YXZ'); const u = mesh(seg, dk, p); u.scale.z = 0.42; k.position.z = 0.42; k.rotation.x = 1.45; const l = mesh(seg, dk, k); l.scale.set(0.7, 0.7, 0.6); p.add(k); m.add(p); this.bl.push({ p, x, y0: p.rotation.y }) }
    } else if (type === 'cube' || type === 'cubelet') {
      const n = type === 'cube' ? 3 : 1, m = base3(G, this, env, type === 'cube' ? 0xb4bec8 : 0xd0586c, type === 'cube' ? 0x2a3440 : 0x50101c, 0.8, { metalness: 0.4, roughness: 0.3 }), e = new THREE.MeshBasicMaterial({ color: C(0xff3a5c, 1.3) }), k = n === 3 ? 0.36 : 0.44, bx = new THREE.BoxGeometry(k, k, k), ln = new THREE.BoxGeometry(k * 1.02, k * 0.07, k * 1.02); this.ball = new THREE.Group(); g.add(this.ball); this.bits = []
      for (let i = 0; i < n ** 3; i++) { const o = new THREE.Group(); o.userData.c = new THREE.Vector3(i % 3 - 1, (i / 3 | 0) % 3 - 1, (i / 9 | 0) - 1).multiplyScalar(n === 3 ? 1 : 0); if (n === 1) o.userData.c.set(0, 0, 0); mesh(bx, m, o); if (n === 1 || i % 2 === 0) { const l = mesh(ln, e, o); l.position.y = (i % 3 - 1) * k * 0.2 } this.ball.add(o); this.bits.push(o) } this.eye = glow(0xff4a6a, n === 3 ? 1.5 : 0.9); g.add(this.eye)
    } else if (type === 'ray') {
      const m = new THREE.MeshStandardMaterial({ color: 0x2a2450, metalness: 0.7, roughness: 0.3, envMap: env, envMapIntensity: 1.6, emissive: 0xff8a30, emissiveIntensity: 1 }), ph = (this.u.ph = { value: rand(6) }); m.onBeforeCompile = (s) => { s.uniforms.uF = TIME; s.uniforms.uPh = ph; s.vertexShader = 'uniform float uF,uPh;varying vec3 vL;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;{float w=abs(position.x);transformed.y+=sin(uF*3.4+uPh-w*1.1)*w*w*.2;}'); s.fragmentShader = 'uniform float uF;varying vec3 vL;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'float vn=smoothstep(.05,.0,abs(fract(abs(vL.x)*3.2-vL.z*.9-uF*.35)-.5)-.02)*smoothstep(1.7,.2,abs(vL.x));totalEmissiveRadiance=emissive*vn*.55;') }; m._k = 'ray'; m.customProgramCacheKey = () => 'ray'; actor(m, this.u, 1.1); this.ball = new THREE.Group(); g.add(this.ball); mesh(rayGeo(), m, this.ball)
      const t = mesh(new THREE.ConeGeometry(0.05, 2.2, 6).rotateX(-PI / 2).translate(0, 0, -1.9), m, this.ball); t.castShadow = false; for (const x of [-0.24, 0.24]) { const e = mesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshBasicMaterial({ color: C(0xffa040, 1.5) }), this.ball); e.position.set(x, 0.12, 0.72) }
    } else if (type === 'brute' || type === 'cryo') {
      const ice = type === 'cryo', bd = (this.bb = beastBody(env, ice, ice ? 1.95 : 1.8, ice ? 0xbcd8ee : 0xa8d68e))
      for (const mt of bd.mats) actor(mt, this.u, 0.9)
      this.model = new THREE.Group(); g.add(this.model); this.model.add(bd.o)
      const eye = glow(ice ? 0x9ff4ff : 0xff8a2a, 1.5); eye.position.set(0, (ice ? 1.95 : 1.8) * 0.78, 0.2); g.add(eye); this.eye = eye
      if (ice) { const sp = new THREE.ConeGeometry(0.07, 0.4, 5), hm = new THREE.MeshBasicMaterial({ color: C(0x9fe8ff, 0.8) }); for (let i = 0; i < 5; i++) { const a2 = i / 5 * PI * 2, c = new THREE.Mesh(sp, hm); c.position.set(Math.cos(a2) * 0.34, 1.1 + Math.sin(a2) * 0.3, Math.sin(a2) * 0.3); c.rotation.set(Math.sin(a2), a2, Math.cos(a2)); c.castShadow = false; g.add(c) } }
    } else if (type === 'echo') {
      const o = (this.model = SK.clone(A.gltf.hero.scene)); o.position.y = 0; o.traverse((x) => { if (!x.isMesh) return; x.frustumCulled = false; if (/vfx/i.test(x.material.name) || x.material.isMeshBasicMaterial) { x.visible = false; return } x.castShadow = true; x.material = base3(G, this, env, 0x0a0614, 0x7a2aff, 0.3, { metalness: 0.4, roughness: 0.3 }) }); g.add(o); this.mx = new THREE.AnimationMixer(o); this.ac = {}; this.mw = {}; for (const c of A.gltf.hero.animations) if (['idle', 'aim', 'jog', 'sprint', 'float', 'roll', 'dance'].includes(c.name)) { const a = this.mx.clipAction(c); a.play(); a.setEffectiveWeight(0); this.ac[c.name] = a } this.mzs = ['muzzleL', 'muzzleR'].map((n) => o.getObjectByName(n)); this.eye = glow(0x8a40ff, 1.6); this.eye.position.y = 1.1; g.add(this.eye)
    }
  },
  // --- общие приёмы ---
  /** Полёт: скольжение по трубе с удержанием высоты, не заходя на палубу. */
  glide(dt, ws, wa, wh, k = 3) { const x = SECTORS[this.sec]; this.vs += (ws - this.vs) * damp(k, dt); this.vc += (wa - this.vc) * damp(k, dt); this.s = clamp(this.s + this.vs * dt, x.s0 + ZONE + 1.5, x.s1 - 3); this.a = wrap(this.a + this.vc * dt); this.h += (wh - this.h) * damp(k, dt) },
  lead(p, sp, k = 0.45) { const P = this.G.player, d = P.mid.clone().sub(p), t = d.length() / sp; return d.addScaledVector(tangent(P.s, v), P.vs * t * k).normalize() },
  t_jelly(dt, ds, da, dist) {
    const G = this.G, P = G.player, small = this.type === 'jellet', beat = Math.max(0, Math.sin(this.t * 2.6 + this.u.ph.value)), off = P.gone; this.cd -= dt
    this.zt = Math.max(0, (this.zt ?? 0) - dt); if (this.zt > 0) { this.u.ch.value = 1 - this.zt / 0.75; if (this.zt <= 0) { this.u.ch.value = 0; this.cd = rand(1.6, 2.4); if (dist < 4.8 && !off) { for (let i = 0; i < 3; i++) G.fx.bolt(this.pos, P.mid, 0x70d8ff, 0.05, 0.16); G.audio.zap(2); P.hurt(this.T.dmg, this.pos) } G.fx.ringAt(this.pos, G.camera.quaternion, 0x58c8ff, 3.2, 0.4) } }
    const go = off ? 0 : dist > 3 ? 1 : -0.3; this.glide(dt, Math.sign(ds) * Math.min(1, Math.abs(ds) / 2) * this.T.speed * go * (0.4 + beat), clamp(da, -1, 1) * 0.75 * go * (0.4 + beat) + Math.sin(this.t * 0.7) * 0.12, clamp(P.h + 1.6 + Math.sin(this.t) * 0.6, 1.5, 4.4), 1.8)
    if (!off && dist < 4.2 && this.zt <= 0 && this.cd < 0) { this.zt = 0.75; this.cd = 9; G.audio.arc(1) } else if (!small && !off && this.cd < 0 && dist < 18) { this.cd = rand(2.6, 3.8); const p = this.pos.clone(), d = this.lead(p, 8); G.audio.spit(); G.fx.shoot({ s: this.s, pos: p, vel: d.multiplyScalar(8), col: 0x50c8ff, trail: 0x2a80b0, dmg: 9, foe: true, r: 0.3, life: 3.4, w: 3.4, len: 0.4, homing: (b, t) => { if (b.life > 1.6 && b.foe) { v.copy(P.mid).sub(b.pos).normalize().multiplyScalar(8.5); b.vel.lerp(v, damp(0.9, t)) } } }) }
    this.ball.rotation.z = clamp(-this.vc * 0.4, -0.5, 0.5); this.ball.rotation.x = clamp(this.vs * 0.12, -0.5, 0.5); this.yaw = 0
  },
  t_bug(dt, ds, da, dist, arc) {
    const G = this.G, P = G.player, d = Math.hypot(ds, arc) || 1, off = P.gone; this.cd -= dt; this.jh ??= 0; this.jv ??= 0
    if (this.air) { this.jv -= 15 * dt; this.jh += this.jv * dt; this.move(dt, this.js, this.jc, 9); if (dist < 1.3 && !this.bit && !off) { this.bit = true; P.hurt(this.T.dmg, this.pos); G.audio.any('land', 3, 0.5) } if (this.jh <= 0) { this.jh = 0; this.air = false; this.cd = rand(1.1, 2.2) } }
    else if (this.pre > 0) { this.pre -= dt; this.move(dt, 0, 0, 12); this.face(Math.atan2(arc, ds), 14, dt); if (this.pre <= 0) { this.air = true; this.bit = false; const T = 0.62; this.jv = 4.7; this.js = clamp((ds + P.vs * 0.35) / T, -13, 13); this.jc = clamp((arc + P.vc * 0.3) / T, -14, 14); G.audio.spit() } }
    else { const z = Math.sin(this.t * 6 + this.home) * 3.4; let ws = off ? Math.sin(this.t * 0.6) * 2 : ds / d * this.T.speed - arc / d * z, wc = off ? Math.cos(this.t * 0.5) * 2 : arc / d * this.T.speed + ds / d * z; if (!off && d < 3) { ws *= -0.6; wc *= -0.6 } this.move(dt, ws, wc, 7); this.face(Math.atan2(this.vc, this.vs), 9, dt); if (!off && this.cd < 0 && d < 8.5 && Math.abs(P.h) < 3) { this.pre = 0.34; G.audio.beep() } }
    this.h += this.jh; const sp = Math.hypot(this.vs, this.vc); this.step += dt * (4 + sp * 3.2); this.bl.forEach((L, i) => { const p = this.step + (i % 2 ^ (i >> 1) % 2 ? PI : 0); L.p.rotation.y = L.y0 + Math.sin(p) * 0.4 * Math.min(1, sp / 2); L.p.rotation.x = this.air ? -0.1 : -0.5 - Math.max(0, Math.cos(p)) * 0.4 }); this.model.position.y = this.pre > 0 ? -0.12 : 0; this.model.rotation.x = this.air ? clamp(-this.jv * 0.09, -0.5, 0.5) : 0
  },
  t_cube(dt, ds, da, dist) {
    const G = this.G, P = G.player, big = this.type === 'cube', off = P.gone, x = SECTORS[this.sec]; this.cd -= dt; this.mvT = (this.mvT ?? 0) - dt; this.tg ??= { s: this.s, a: this.a, h: this.h }
    if (this.mvT < 0) { this.mvT = big ? 0.62 : 0.44; const t = this.tg, k = Math.random(), want = big ? 9 : 6; if (k < 0.4) t.s += (Math.abs(ds) > want ? Math.sign(ds) : -Math.sign(ds)) * 2; else if (k < 0.85) t.a = wrap(t.a + (Math.random() < 0.65 && !off ? Math.sign(da) : -Math.sign(da)) * 0.4); else t.h = [1.7, 2.7, 3.7][Math.random() * 3 | 0]; t.s = clamp(t.s, x.s0 + ZONE + 1.5, x.s1 - 3); if (Math.abs(ds) < 26 && Math.random() < 0.4) G.audio.tone(900 + Math.random() * 700, 900, 0.03, 0.02, 'square') }
    const t = this.tg, k = damp(16, dt); if (Math.abs(this.s - t.s) > 6) { t.s = this.s; t.a = this.a } this.s += (t.s - this.s) * k; this.a = wrap(this.a + wrap(t.a - this.a) * k); this.h += (t.h - this.h) * k; this.vs = this.vc = 0; this.yaw = 0; this.ball.rotation.y += dt * 0.5; this.ball.rotation.x = Math.round(Math.sin(this.t * 0.5) * 2) * PI / 4 * (big ? 1 : 0)
    const open = clamp(1 - this.cd / 0.7, 0, 1) * (this.cd > 0 ? 1 : 0), sp = big ? 0.385 + open * 0.16 + this.hitT * 0.12 : 0; this.bits.forEach((o, i) => { o.position.copy(o.userData.c).multiplyScalar(sp); if (this.hitT > 0.2) o.position.x += rand(-0.08, 0.08) }); this.eye.material.opacity = 0.35 + open * 0.65
    if (this.cd < 0 && !off && dist < 26) { this.cd = big ? rand(2, 2.9) : rand(1.8, 3); const p = this.pos.clone(), d = this.lead(p, 15), vert = Math.random() < 0.5; axes(this.s, this.a, v, v2, v3); const ax = (vert ? v2 : v).clone(); ax.addScaledVector(d, -ax.dot(d)).normalize(); G.audio.foe(); const n = big ? 3 : 0; for (let i = -n; i <= n; i++) G.fx.shoot({ s: this.s, pos: p.clone().addScaledVector(ax, i * 0.42), vel: d.clone().multiplyScalar(15), col: 0xff4a6a, dmg: this.T.dmg, foe: true, r: 0.18, life: 3, w: 1.5, len: 0.9 }) }
  },
  t_ray(dt, ds, da, dist) {
    const G = this.G, P = G.player, off = P.gone, T = this.T; this.cd -= dt; this.dir ??= Math.sign(ds) || 1; this.sw = (this.sw ?? rand(2, 5)) - dt; const x = SECTORS[this.sec]; if (-ds * this.dir > 13 || this.s <= x.s0 + ZONE + 1.6 && this.dir < 0 || this.s >= x.s1 - 3.1 && this.dir > 0) { this.dir *= -1; if (this.sw < 0) this.dive = true }
    const front = ds * this.dir > -1.5; if (this.dive && !front) { this.dive = false; this.sw = rand(4, 7) } const dv = this.dive && !off; this.glide(dt, this.dir * T.speed * (dv ? 1.35 : 1), dv ? clamp(da * 2.6, -1.8, 1.8) : clamp(da, -1, 1) * 0.35 + this.strafe * 0.5, dv ? clamp(P.h + 0.95, 0.9, 5) : 3.5 + Math.sin(this.t * 0.9) * 0.7, dv ? 3.4 : 1.7)
    if (dv && dist < 1.7 && !this.tk) { this.tk = 1; if (P.hurt(T.dmg, this.pos)) { P.vs = this.dir * 6; P.vh = 4; P.ground = false; P.flip = 0 } } if (this.tk && (this.tk -= dt) < 0) this.tk = 0
    if (!dv && !off && this.cd < 0 && dist < 17 && front) { this.cd = rand(1.8, 2.8); for (const k of [-1, 1]) { const p = this.pos.clone().addScaledVector(radial(this.s, this.a + PI / 2, v), k * 1.2), d = this.lead(p, 16); G.fx.shoot({ s: this.s, pos: p, vel: d.multiplyScalar(16), col: 0xffa040, dmg: 9, foe: true, r: 0.2, life: 3, w: 1.8, len: 0.9 }) } G.audio.foe() }
    this.yaw = wrap(this.yaw + wrap((this.dir > 0 ? 0 : PI) + clamp(this.vc * 0.5 * this.dir, -0.6, 0.6) - this.yaw) * damp(6, dt)); this.ball.rotation.z = clamp(this.vc * this.dir * -0.7, -0.9, 0.9); this.ball.rotation.x = dv ? 0.3 : 0
  },
  t_echo(dt, ds, da, dist, arc) {
    const G = this.G, P = G.player, d = Math.hypot(ds, arc) || 1, off = P.gone, T = this.T; this.cd -= dt; this.dh = (this.dh ?? rand(1.5, 3)) - dt; let ws = 0, wc = 0, w = 'idle'; if (!off) { wc = this.strafe * T.speed * 0.75; ws = d > 11 ? ds / d * T.speed : d < 5 ? -ds / d * T.speed : Math.sin(this.t * 0.9) * 2 } if (Math.sin(this.t * 0.8 + this.home) > 0.97) this.strafe *= -1
    if (this.dt3 > 0) { this.dt3 -= dt; this.move(dt, 0, this.strafe * 14, 14); w = 'roll' } else { this.move(dt, ws, wc, 7); if (this.dh < 0 && !off) { this.dh = rand(1.8, 3.6); this.dt3 = 0.32; this.strafe *= Math.random() < 0.5 ? -1 : 1; this.ac.roll.reset().play(); this.ac.roll.timeScale = 2.4; G.audio.dash() } }
    this.face(Math.atan2(arc, ds), 10, dt); const sp = Math.hypot(this.vs, this.vc); if (w !== 'roll') w = sp > 1.4 ? 'jog' : 'aim'; for (const k in this.ac) { this.mw[k] = (this.mw[k] ?? 0) + ((k === w ? 1 : 0) - (this.mw[k] ?? 0)) * damp(12, dt); this.ac[k].setEffectiveWeight(this.mw[k] < 0.01 ? 0 : this.mw[k]) } this.mx.update(dt)
    if (this.cd < 0 && !off && d < 24 && w !== 'roll') { this.burst = (this.burst ?? 4) - 1; this.cd = this.burst > 0 ? 0.13 : rand(1.2, 2); if (this.burst <= 0) this.burst = 4; const p = this.mzs[this.burst % 2]?.getWorldPosition(V()) ?? this.pos.clone(), e = this.lead(p, 24); G.fx.shoot({ s: this.s, pos: p, vel: e.multiplyScalar(24), col: 0xa050ff, dmg: T.dmg, foe: true, r: 0.17, life: 2.4, w: 1.3, len: 1 }); G.fx.p(p, v.set(0, 0, 0), 0xa050ff, 0.9, 0.07, 1.6); G.audio.foe() }
    if (Math.random() < dt * 14) G.fx.smoke(this.pos, v.set(rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.4, 0.4)), 0x1c0c38, 0.5, 0.8, 0.5, 2)
  },
  // --- гуманоиды: возвращают, куда идти и что играть ---
  f_shield(dt, ds, arc, dist, d) {
    const G = this.G, P = G.player, T = this.T; this.cd -= dt; if (this.bsh > 0) { this.bsh -= dt; if (this.bsh < 0.25 && !this.bd) { this.bd = true; if (dist < 2.3) { if (P.hurt(16, this.pos)) { P.vs += Math.sign(ds) * 6; P.vh = 3; P.ground = false; P.flip = 0 } G.audio.clang() } } return { ws: ds / d * 5, wc: arc / d * 5, up: 'aim', aim: 1 } }
    if (dist < 2.2 && this.cd < 1) { this.bsh = 0.5; this.bd = false; this.cd = 1.8 } else if (this.cd < 0 && d < 22) { this.burst ??= 2; this.fire(17, 0.04, 0xffb030); G.audio.foe(); this.shT = 0.13; this.cd = 0.24; if (--this.burst <= 0) { this.burst = null; this.cd = rand(1.7, 2.6) } }
    const lead = d > T.far ? 1 : d > 3.4 ? 0.55 : 0; return { ws: ds / d * T.speed * lead, wc: arc / d * T.speed * lead + this.strafe * 0.7, up: 'aim', aim: 1 }
  },
  f_stalker(dt, ds, arc, dist, d) {
    const G = this.G, P = G.player, T = this.T; this.cd -= dt; this.cl ??= 0.3; const seen = Math.abs(wrap(Math.atan2(arc, ds) + PI - P.yaw)) < 0.6; let ws = 0, wc = 0, up = 'blade', legs, cl = 0.27
    if (this.sl > 0) { this.sl -= dt; cl = 1; up = 'slash'; legs = 'slashL'; ws = ds / d * 4.5; wc = arc / d * 4.5; if (this.sl < 0.42 && !this.sd) { this.sd = true; G.audio.dash(); if (dist < 2.4) P.hurt(T.dmg, this.pos) } if (this.sl <= 0) { this.mode = 'back'; this.cd = rand(1.2, 2.2); this.strafe *= -1 } }
    else if (this.mode === 'rush') { up = 'sprint'; cl = clamp(1.3 - dist / 7, 0.27, 0.9); ws = ds / d * T.speed * 1.15; wc = arc / d * T.speed * 1.15; if (dist < 2) { this.sl = 0.75; this.sd = false; this.ac.slash.reset(); this.ac.slashL.reset(); this.ac.slash.timeScale = this.ac.slashL.timeScale = 1.7 } }
    else { const R0 = 8.5; const k = d < R0 - 2 ? -1 : d > R0 + 2 ? 1 : 0; ws = ds / d * T.speed * 0.8 * k - arc / d * this.strafe * T.speed * 0.6; wc = arc / d * T.speed * 0.8 * k + ds / d * this.strafe * T.speed * 0.6; up = Math.hypot(ws, wc) > 4 ? 'sprint' : 'blade'; if (this.cd < 0 && (!seen || this.cd < -1.6)) { this.mode = 'rush'; if (Math.random() < 0.5) G.audio.moan() } }
    if (this.hitT > 0.3) cl = 0.85; this.cl += (cl - this.cl) * damp(cl > this.cl ? 14 : 3, dt); this.u.in.value = Math.min(this.cl, 1); this.hidden = this.cl < 0.42 && dist > 5; return { ws, wc, up, legs, aim: 0 }
  },
  f_pyro(dt, ds, arc, dist, d) {
    const G = this.G, P = G.player, T = this.T; this.cd -= dt; const on = this.fl > 0; let lead = d > T.far ? 1 : d < T.near ? -0.5 : 0.25; if (on) {
      this.fl -= dt; lead *= 0.6; const p = this.muz(), f = tangent(this.s, v2).multiplyScalar(Math.cos(this.look)).addScaledVector(radial(this.s, this.a + PI / 2, v), Math.sin(this.look)).clone(), up = P.mid.clone().sub(p).normalize(); f.lerp(up, 0.75).normalize(); for (let i = 0; i < 3; i++) { v.copy(f).multiplyScalar(rand(9, 13)).add(v3.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(1.3)); G.fx.p(p, v, [0xff7a1a, 0xffa838, 0xff4a10][i], rand(0.35, 0.7), rand(0.3, 0.52), 0.85, 1.6, 3.2) } if (Math.random() < 0.5) G.fx.smoke(p.clone().addScaledVector(f, 2.6), v.copy(f).multiplyScalar(3), 0x241a16, 0.6, 0.8, 0.45, 2.2, 1.2)
      if ((this.ft = (this.ft ?? 0) - dt) < 0) { this.ft = 0.2; if (Math.random() < 0.6) G.audio.flame(); v.copy(P.mid).sub(p); const L = v.length(); if (L < 6.4 && v.dot(f) / L > 0.93) P.hurt(T.dmg, this.pos) } if (this.fl <= 0) this.cd = rand(1.1, 1.8)
    } else if (this.cd < 0 && d < 6.6) { this.fl = rand(1.4, 2.2); G.audio.flame() } else if (this.cd < 0 && d > 9 && d < 22) { this.cd = rand(2.6, 3.6); const p = this.muz(), e = this.lead(p, 12, 0.7); G.audio.rocket(); G.fx.shoot({ s: this.s, pos: p, vel: e.multiplyScalar(12), col: 0xff7a1a, trail: 0xff5a10, dmg: 15, foe: true, r: 0.34, life: 3, w: 3.6, len: 0.6, smoke: true }) }
    if (Math.random() < 0.3) G.fx.p(this.muz(), v.set(0, 0, 0), 0xff8a2a, 0.18, 0.1, 1.2); return { ws: ds / d * T.speed * lead, wc: arc / d * T.speed * lead + this.strafe * 0.5, up: 'aim', aim: 1 }
  },
  f_phantom(dt, ds, arc, dist, d) {
    const G = this.G, P = G.player, x = SECTORS[this.sec]; this.cd -= dt; this.bk = (this.bk ?? rand(0.6, 1.6)) - dt; if (this.hitT > 0.8 && this.bk > 0.25 && Math.random() < 0.3) this.bk = 0.2
    if (this.bk < 0) { // телепорт в такт
      this.bk = rand(1.7, 2.7); const o = this.pos.clone(); for (let i = 0; i < 14; i++) { const s = clamp(P.s + rand(4.5, 9) * (Math.random() < 0.7 ? Math.sign(Math.cos(P.yaw)) || 1 : -1), x.s0 + ZONE + 2.5, x.s1 - 4), a = wrap(P.a + rand(-2.4, 2.4)); if (inHole(s, a, -0.8)) continue; this.s = s; this.a = a; break } this.vs = this.vc = 0; this.h = G.level.floor(this.s, this.a) * 0.6; this.place(); this.u.in.value = 0; const k = (this.nb = (this.nb ?? 0) + 1) % 2; G.fx.streaks(o, 26, k ? 0xff40c8 : 0x46dcff, 6, null, 1, 4, 0.013, 0.5); G.fx.streaks(this.pos, 18, k ? 0x46dcff : 0xff40c8, 5, null, 1, 4, 0.013, 0.5); G.fx.bolt(o, this.pos, k ? 0xff40c8 : 0x46dcff, 0.03, 0.2); G.audio.zap(4); this.cd = Math.min(this.cd, 0.45); this.dn = 0
    }
    if (this.cd < 0 && d < 24) { this.cd = rand(1.7, 2.4); this.thr = 0.42; this.td = false; this.ac.cast.reset(); this.ac.cast.timeScale = 1.6 } let up = 'dance', legs = 'danceL'
    if (this.thr > 0) { this.thr -= dt; up = 'cast'; legs = 'idleL'; if (this.thr < 0.2 && !this.td) { this.td = true; const p = this.muz(), e = this.lead(p, 14); axes(this.s, this.a, v, v2, v3); const n = v2.clone(), sd = e.clone().cross(n).normalize(); G.audio.arc(1); for (const k of [-1, 0, 1]) { const c = k ? -k * 0.5 : 0; G.fx.shoot({ s: this.s, pos: p.clone(), vel: e.clone().addScaledVector(sd, k * 0.42).normalize().multiplyScalar(14), col: k ? 0x46dcff : 0xff40c8, dmg: this.T.dmg, foe: true, r: 0.24, life: 2.6, w: 3.2, len: 0.28, homing: (b, t) => { if (b.foe && b.life > 1.2) b.vel.applyAxisAngle(n, c * t * 1.5) } }) } } }
    return { ws: 0, wc: 0, up, legs, aim: 0 }
  },
  f_sniper(dt, ds, arc, dist, d) {
    const G = this.G, P = G.player, T = this.T; if (!this.las) { this.las = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: C(0x58c8ff, 1.3), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); this.las.frustumCulled = false; this.at3 = P.mid.clone() } this.cd -= dt; let up = 'aim', legs, ws = 0, wc = 0
    if (this.sg > 0) { // прицеливание: луч догоняет, замирает и бьёт
      this.sg -= dt; legs = 'crouchL'; const lock = this.sg < 0.38; if (!lock) this.at3.lerp(P.mid, damp(5, dt)); else if (!this.lk) { this.lk = true; G.audio.beep() } const p = this.muz(), e = this.at3.clone().sub(p), L = e.length(); e.normalize(); const l = this.las; if (!l.parent) G.scene.add(l); l.position.copy(p); l.quaternion.setFromUnitVectors(v.set(0, 0, 1), e); l.scale.set(lock ? 0.02 : 0.008, lock ? 0.02 : 0.008, L + 3); l.material.opacity = lock ? 0.95 : 0.3 + 0.2 * Math.sin(this.t * 24); if (this.stag > 0) this.sg = Math.max(this.sg, 0.6), (this.lk = false)
      if (this.sg <= 0) { l.removeFromParent(); this.cd = rand(1.7, 2.6); this.strafe *= -1; G.fx.beam(p, p.clone().addScaledVector(e, L + 2), 0x58c8ff, 0.045, 0.4); G.fx.flash(p, 0x58c8ff, 12, 9); G.fx.streaks(this.at3, 14, 0x9fdcff, 7, null, 1, 4, 0.013, 0.4); G.audio.any('rail', 2, 0.5, 0.05, { rate: 1.3 }); this.swing(this.def.chest, e, -4); v.copy(P.mid).sub(p); const al = v.dot(e), m = Math.sqrt(Math.max(0, v.lengthSq() - al * al)); if (al > 0 && m < 0.65) P.hurt(T.dmg, this.pos) } }
    else { if (this.las.parent) this.las.removeFromParent(); if (d < T.near) { ws = -ds / d * T.speed; wc = this.strafe * T.speed * 0.6 } else if (d > T.far) { ws = ds / d * T.speed; wc = arc / d * 2 } else wc = this.strafe * T.speed * 0.7; if (this.cd < 0 && d < 34) { this.sg = 1.7; this.lk = false; this.at3.copy(P.mid).addScaledVector(radial(P.s, P.a + PI / 2, v), rand(-2, 2)) } }
    return { ws, wc, up, legs, aim: 1 }
  },
  /** Общая часть для зверей из капсул: вылезти, потом бежать на игрока. */
  beast(dt, ds, da, dist, arc, ice) {
    const G = this.G, P = G.player, off = P.gone, d = Math.hypot(ds, arc) || 1
    this.em = Math.max(0, (this.em ?? 0) - dt); this.vs = this.vc = 0
    if (this.em > 0) { // ещё вылезает: сползает по стеклу на пол
      this.h = (this.emH ?? 1.2) * (this.em / 0.95); this.face(Math.atan2(arc, ds), 3, dt); this.wiggle(dt, 9); return
    }
    if (this.emerged !== 1) { this.emerged = 1; this.h = 0; G.audio.hurt(); G.fx.ringAt(this.pos, G.camera.quaternion, ice ? 0x8fd8ff : 0x9aff5a, 2.6, 0.4) }
    this.cd -= dt; const T = this.T, go = off ? 0 : 1
    if (this.lung > 0) { this.lung -= dt; this.move(dt, Math.sign(ds) * T.speed * 2.4 * go, clamp(da, -1, 1) * 3 * go, 9); this.wiggle(dt, 16) }
    else if (!off && d > 2.3) { this.move(dt, ds / d * T.speed * go, arc / d * T.speed * 0.8 * go, 4); this.wiggle(dt, Math.hypot(this.vs, this.vc) * 2.4) }
    else { this.move(dt, 0, Math.sin(this.t * 1.4) * 1.2 * go, 5); this.wiggle(dt, 2.6) }
    this.face(Math.atan2(arc, ds), 7, dt)
    if (this.cd > 0 || off) return
    if (dist < 2.9) { // удар лапой
      this.cd = ice ? 1.7 : 1.4; P.hurt(T.dmg, this.pos)
      G.audio.clang(); G.fx.spark(P.mid, ice ? 0x9fe8ff : 0xffa040, 8); this.wiggle(dt, 20)
      if (ice) G.fx.burst(P.mid, 12, 0x9fe8ff, 3, 0.14, 0.5, 1.2)
    } else if (ice && d < 26) { // льдины
      this.cd = rand(2.4, 3.4); const p = this.muz(), e = this.lead(p, 15); G.audio.foe(); G.fx.flash(p, 0x8fd8ff, 8, 6)
      for (let i = -1; i <= 1; i++) G.fx.shoot({ s: this.s, pos: p.clone(), vel: e.clone().applyAxisAngle(radial(this.s, this.a, v), i * 0.1).multiplyScalar(15), col: 0x9fe8ff, dmg: T.dmg * 0.55, foe: true, r: 0.22, life: 3, w: 1.6, len: 0.7 })
      this.wiggle(dt, 12)
    } else if (!ice && d < 22 && Math.random() < 0.6) { // рывок
      this.cd = rand(3.2, 4.6); this.lung = 0.5; G.audio.scream()
    } else this.cd = rand(1.2, 2)
  },
  wiggle(dt, k) { this.step += dt * (2 + k); if (this.legs3) for (const L of this.legs3) { L.p.rotation.x = L.y0 + Math.sin(this.step * 2 + L.x * 1.7) * 0.45; L.p.rotation.z = -L.x * 0.22 } if (this.bb) { const w = clamp(k / 6, 0, 1); this.bb.ac.idle.setEffectiveWeight(1 - w); this.bb.ac.legsWalk.setEffectiveWeight(w); this.bb.mx.update(dt * (0.8 + w * 1.2)); this.model.position.y = 0 } else if (this.jaw) this.jaw.rotation.x = 0.24 + Math.max(0, Math.sin(this.step * 3)) * 0.3; if (this.model) this.model.position.y = Math.abs(Math.sin(this.step * 2)) * 0.05 },
  t_brute(dt, ds, da, dist, arc) { this.beast(dt, ds, da, dist, arc, false) },
  t_cryo(dt, ds, da, dist, arc) { this.beast(dt, ds, da, dist, arc, true) },
  // --- щит щитоносца ---
  slabUp(env) { const g = (this.slab = new THREE.Group()), m = new THREE.MeshStandardMaterial({ color: 0xd8b84a, metalness: 0.45, roughness: 0.5, emissive: 0x4a3608, emissiveIntensity: 0.6, map: A.tex.metal, normalMap: A.tex.metal_n, envMap: env, envMapIntensity: 1.4, side: THREE.DoubleSide }); this.slabM = actor(m, { hit: (this.slabU = { value: 0 }), in: this.u.in }, 0.8); const add = (geo, mt, y, z) => { const o = new THREE.Mesh(geo, mt); o.position.set(0, y, z); o.castShadow = true; g.add(o); return o }; add(new THREE.CylinderGeometry(0.8, 0.8, 1.42, 16, 1, true, -0.58, 1.16), m, 1, -0.16); for (const y of [0.31, 1.69]) add(new THREE.TorusGeometry(0.8, 0.032, 6, 18, 1.16).rotateX(PI / 2).rotateY(-PI / 2 + 0.58), this.G.level.mats.industrial.hazard, y, -0.16); add(new THREE.CylinderGeometry(0.815, 0.815, 0.1, 12, 1, true, -0.3, 0.6), new THREE.MeshBasicMaterial({ color: C(0xffcf3a, 1), side: THREE.DoubleSide }), 1.42, -0.16); this.root.add(g); this.slabHp = 190 },
  slabOff(dir) { if (!this.slab) return; const g = this.slab, G = this.G, p = g.getWorldPosition(V()), m = new THREE.Group(); g.updateWorldMatrix(true, false); g.getWorldQuaternion(m.quaternion); g.position.set(0, -1, 0); g.quaternion.identity(); m.add(g); G.fx.gib(m, p.addScaledVector(radial(this.s, this.a, v).negate(), 1), (dir ?? v2.set(0, 1, 0)).clone().normalize().multiplyScalar(4)); G.fx.gibs.at(-1).s = this.s; this.slab = null },
  /** Щит останавливает всё, что летит спереди выше голеней. */
  guard(d, at, dir, kind) {
    if (!this.slab || this.rag || !dir || kind === 'boom' || kind === 'rail' || kind === 'pull') return false; tangent(this.s, v).multiplyScalar(Math.cos(this.look)).addScaledVector(radial(this.s, this.a + PI / 2, v2), Math.sin(this.look)); if (v3.copy(dir).normalize().dot(v) > -0.35) return false
    if (kind !== 'arc' && this.zoneAt(at, dir).startsWith('leg')) return false; const G = this.G; this.slabHp -= d; this.slabU.value = 1; G.fx.spark(at, 0xffd070, 5); G.audio.block(); this.swing(this.def.chest, dir, clamp(d * 0.12, 0.5, 3)); if (this.slabHp <= 0) { this.slabOff(dir); G.hud.pop('ЩИТ СБИТ'); G.audio.clang(); this.stag = 0.8 } return true
  },
  /** Что остаётся после гибели: осколки, мелкие медузы, взрыв баллонов. */
  leave(info) {
    const G = this.G; if (this.slab) this.slabOff(info.dir); this.las?.removeFromParent(); this.u.in.value = Math.max(this.u.in.value, 0.9)
    if (this.type === 'pyro' && info.kind !== 'space') { G.fx.explode(this.pos, 1.3, 0xff7a28); G.audio.explode(1); this.blast(3.2, 20) }
    const kids = (t, n) => { for (let i = 0; i < n; i++) { const f = G.spawn(t, this.s + rand(-0.8, 0.8), this.a / D + (i - (n - 1) / 2) * 26, 1); f.h = clamp(this.h + rand(-0.5, 0.5), 1.2, 4.4); f.wv = this.wv } }; if (this.type === 'jelly') kids('jellet', 2); if (this.type === 'cube') kids('cubelet', 3)
  },
}
foes3.t_jellet = foes3.t_jelly; foes3.t_cubelet = foes3.t_cube
void THEMES; void q; void R; void point; void surfaceQuat; void shader
