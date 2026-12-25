// Капсулы-колбы: в биосекторе — зелёная кислота, в криосекторе — ледяная синь.
// Это не иллюминатор в стене, а высокая стеклянная колба на фланцах: за стеклом плавает
// настоящий монстр (модель monster.glb) со щупальцами. Выстрел разбивает стекло, монстр
// сползает наружу, роняет аптечку; на второй и третьей волне одна колба лопается сама.
import * as THREE from 'three'
import { A, canvasTex } from './assets.js'
import { actor, shader } from './gfx.js'
import { point, tangent, radial, rng } from './path.js'
import { SECTORS } from './level.js'
import { beastBody } from './foes3.js'
const D = Math.PI / 180, PI = Math.PI
/** Что за стеклом и кто оттуда выходит. */
export const CAPS = {
  6: { foe: 'brute', name: 'Вылуп', liq: 0x58ff5c, glow: 0xaaff72, code: ['B', 'D'], tint: 0xa6e08a, ice: 0 },
  7: { foe: 'cryo', name: 'Криотварь', liq: 0x6ccdff, glow: 0xd2f2ff, code: ['C', 'F'], tint: 0xc4e6ff, ice: 1 },
}
const V = () => new THREE.Vector3()
const GR = 0.84   // радиус колбы
const GH = 2.5    // высота стекла
const Y0 = 0.5    // дно колбы над полом
let TG = null, CG = null
/** Щупалец: сужается к концу и загибается — общая геометрия на все колбы. */
function tentacleGeo() {
  if (TG) return TG
  const g = new THREE.CylinderGeometry(0.1, 0.012, 1, 8, 22, true).translate(0, -0.5, 0), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const t = -p.getY(i), w = Math.sin(t * 3.1) * 0.2 * t, z = -Math.sin(t * 2.2) * 0.16 * t
    p.setX(i, p.getX(i) * (1 - t * 0.55) + w); p.setZ(i, p.getZ(i) * (1 - t * 0.55) + z) }
  g.computeVertexNormals(); return (TG = g)
}
/** Пузырь, который всплывает в жидкости. */
function bubbleGeo() { return (CG ??= new THREE.SphereGeometry(1, 8, 6)) }

export class Caps {
  constructor(G) {
    this.G = G; this.list = []; this.seen = false
    this.root = new THREE.Group(); G.scene.add(this.root); this.root.visible = false
    this.geo = {
      tube: new THREE.CylinderGeometry(GR, GR, GH, 34, 1, true),
      inner: new THREE.CylinderGeometry(GR - 0.035, GR - 0.035, GH - 0.34, 30, 1, true),
      band: new THREE.TorusGeometry(GR + 0.03, 0.055, 6, 40),
      plinth: new THREE.CylinderGeometry(1.0, 1.1, Y0, 22),
      collar: new THREE.CylinderGeometry(GR + 0.13, GR + 0.13, 0.16, 28),
      cap: new THREE.SphereGeometry(GR * 0.62, 22, 10, 0, PI * 2, 0, PI / 2),
      bolt: new THREE.CylinderGeometry(0.045, 0.045, 0.09, 6),
      pipe: new THREE.CylinderGeometry(0.09, 0.09, 1, 10, 1, true),
      drop: new THREE.CylinderGeometry(0.02, 0.03, 1, 5, 1, true),
    }
  }
  /** Колба стоит на стене и смотрит в центр трубы: местная ось Y — внутрь коридора. */
  aim(g, s, a) {
    const y = radial(s, a, V()).negate(), x = tangent(s, V()), z = V().crossVectors(x, y).normalize()
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  }
  build(k) {
    if (k !== 6 && k !== 7) return
    if (this.built?.k === k) return this.reset()
    this.built?.g.removeFromParent()
    const C = CAPS[k], G = this.G, q = this.geo, L = G.level, th = SECTORS[k].theme, M = L.mats[th] ?? L.mats.bio
    const r = rng(410 + k), env = L.env[th]
    const K = (this.built = { k, g: new THREE.Group(), list: [] }); this.root.add(K.g)
    const metal = new THREE.MeshStandardMaterial({ color: 0x5b6673, metalness: 0.9, roughness: 0.32, map: A.tex.metal, normalMap: A.tex.metal_n, envMap: env, envMapIntensity: 1.7 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x161d21, metalness: 0.75, roughness: 0.45, envMap: env, envMapIntensity: 0.8 })
    const hazard = M.hazard ?? metal
    const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.liq).multiplyScalar(0.9), side: THREE.DoubleSide })
    const flesh = actor(new THREE.MeshStandardMaterial({ color: k === 7 ? 0x33475a : 0x2c4022, emissive: new THREE.Color(C.glow).multiplyScalar(0.12), emissiveIntensity: 0.8, metalness: k === 7 ? 0.4 : 0.05, roughness: k === 7 ? 0.35 : 0.85, envMap: env, envMapIntensity: 1.2 }), { hit: { value: 0 }, in: { value: 1 } }, 0.9)
    // кислота: пузыри, муть, яркая кромка
    const liqMat = shader(`uniform vec3 c,g;uniform float ice;
      void main(){vec2 p=u;
      float n1=fb(vec2(p.x*3.4,p.y*2.1-T*.1)),n2=nn(vec2(p.x*9.,p.y*7.-T*.55));
      float e=length((p-.5)*2.),rim=smoothstep(.45,1.,e),bot=smoothstep(.35,.0,p.y);
      float bu=0.;for(int i=0;i<3;i++){float sc=7.+float(i)*7.;vec2 t2=vec2(p.x*sc,p.y*sc*2.2+T*(.5+float(i)*.3));
      vec2 id=floor(t2),f2=fract(t2);float pick=step(.58,fract(sin(dot(id,vec2(12.9,78.2)))*43758.5));
      bu+=pick*smoothstep(.34,.0,length(vec2(f2.x-.5,f2.y-.5)))*(1.-float(i)*.22);}
      vec3 col=c*(.62+.5*n1)+g*(rim*.52+bot*.2)+g*bu*1.4+(g*.16)*n2;
      float a=.34+.3*rim+.22*bu+.16*bot+.05*n2;
      if(ice>.5){float cr=step(.965,nn(p*vec2(40.,58.)));col+=g*cr*1.4;a+=cr*.35;}
      gl_FragColor=vec4(col,a);}`, { c: { value: new THREE.Color(C.liq).multiplyScalar(0.22) }, g: { value: new THREE.Color(C.liq).multiplyScalar(0.66) }, ice: { value: C.ice } }, { side: THREE.DoubleSide, blending: THREE.NormalBlending })
    // стекло: тонкое, с бликом по кромке и вертикальными разводами
    const glassMat = shader(`uniform vec3 g;uniform float ice;
      void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.4);
      float dirt=nn(vec2(u.x*40.,u.y*2.6))*.5+nn(vec2(u.x*11.,u.y*1.3))*.5;
      float hl=pow(max(0.,1.-abs(u.x-.28)*7.),3.)*.5+pow(max(0.,1.-abs(u.x-.72)*9.),3.)*.3;
      vec3 col=mix(g*.5,vec3(.95,1.,.99),f)*(.4+2.4*f)+vec3(.8,1.,.92)*(hl*.8+dirt*.14);
      float a=(.13+.95*f+.2*hl)*(.85+dirt*.4);gl_FragColor=vec4(col,a);}`, { g: { value: new THREE.Color(C.glow) }, ice: { value: C.ice } }, { side: THREE.DoubleSide, blending: THREE.NormalBlending })
    const x = SECTORS[k], n = 10, s0 = x.s0 + 26, s1 = x.s1 - 18
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, pair = i >> 1
      const s = s0 + (s1 - s0) * (pair / 4) + (i % 2 ? 1.3 : 0) + (r() - 0.5) * 1.8
      const a = side * (0.28 + r() * 0.16)
      const g = new THREE.Group(); point(s, a, 0, g.position); this.aim(g, s, a)
      const add = (geo, m, y = 0, p = g) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = m.isMeshStandardMaterial; p.add(o); return o }
      add(q.plinth, metal, Y0 / 2)                                                       // тумба
      add(new THREE.CylinderGeometry(0.9, 0.92, 0.11, 24), hazard, Y0 + 0.06)             // жёлтый пояс на фланце
      add(new THREE.CylinderGeometry(GR + 0.1, GR + 0.13, 0.22, 26), dark, Y0 - 0.03)     // нижний фланец
      add(q.band, metal, Y0 + 0.06).rotation.x = PI / 2
      const ring = add(q.band, lit, Y0 + 0.055); ring.rotation.x = PI / 2;                // светящийся кант
      const tube = add(q.tube, glassMat, Y0 + GH / 2); tube.renderOrder = 6; tube.castShadow = false
      const inner = add(q.inner, liqMat, Y0 + (GH - 0.34) / 2 + 0.06); inner.renderOrder = 4; inner.castShadow = false
      const topRing = add(new THREE.CylinderGeometry(GR + 0.12, GR + 0.12, 0.14, 26), lit, Y0 + GH + 0.04); topRing.castShadow = false
      add(new THREE.CylinderGeometry(GR + 0.16, GR + 0.16, 0.2, 26), metal, Y0 + GH + 0.16)  // верхний фланец
      add(q.cap, metal, Y0 + GH + 0.12)                                           // купол
      for (let j = 0; j < 8; j++) { const an = j / 8 * PI * 2; const bo = add(q.bolt, metal, Y0 + GH + 0.06); bo.position.x = Math.cos(an) * (GR + 0.1); bo.position.z = Math.sin(an) * (GR + 0.1) }
      // трубы от купола в стену
      for (const sx of [-1, 1]) { const p = add(q.pipe, metal, Y0 + GH - 0.5); p.position.x = sx * 0.42; p.position.z = -0.5; p.scale.y = 1.3; p.rotation.x = -0.5 }
      // существо в жидкости
      const cl = beastBody(env, k === 7, 1.78, C.tint), yb = (cl.yb = Y0 + 0.28)
      cl.o.position.y = yb; cl.o.rotation.y = r() * PI * 2; cl.o.rotation.x = -0.13; cl.o.scale.x *= 1.25; cl.o.scale.z *= 1.25; g.add(cl.o)
      cl.mx.timeScale = 0.9; const tns = []
      // толстые щупальца-корни: главная примета твари за стеклом
      for (let j = 0; j < 6; j++) {
        const an = j / 6 * PI * 2 + r() * 0.4, t = new THREE.Mesh(tentacleGeo(), flesh)
        t.position.set(Math.cos(an) * 0.26, yb + 0.98 + r() * 0.18, Math.sin(an) * 0.26)
        t.scale.set(1.55 + r() * 0.35, 0.55 + r() * 0.22, 1.55 + r() * 0.35)
        t.rotation.set(Math.cos(an) * 0.55, r() * PI * 2, Math.sin(an) * 0.55); t.castShadow = false; g.add(t)
        tns.push({ o: t, ph: r() * 6, ax: Math.cos(an) * 0.7, az: Math.sin(an) * 0.7 })
      }
      // столб света от купола
      const beam = new THREE.Mesh(new THREE.ConeGeometry(GR * 0.82, GH * 0.94, 20, 1, true), shader(`uniform vec3 g;void main(){float a=pow(u.y,.6)*(.5+.5*nn(vec2(u.x*6.,u.y*3.-T*.4)));float e=pow(abs(u.x-.5)*2.,3.);gl_FragColor=vec4(g*a*(1.-e*.4)*.5,a*.22);}`, { g: { value: new THREE.Color(C.glow).multiplyScalar(0.55) } }, { side: THREE.DoubleSide }))
      beam.position.y = Y0 + GH * 0.93 - GH * 0.47; beam.rotation.x = PI; beam.renderOrder = 5; g.add(beam)
      // тёмная жижа на дне
      const mud = new THREE.Mesh(new THREE.CylinderGeometry(GR - 0.05, GR - 0.05, 0.2, 22), new THREE.MeshStandardMaterial({ color: k === 7 ? 0x0d1b24 : 0x0e1a0c, metalness: 0.15, roughness: 0.35, envMap: env, envMapIntensity: 0.8, transparent: true, opacity: 0.85 }))
      mud.position.y = Y0 + 0.14; g.add(mud)
      for (const m of cl.mats) { actor(m, { hit: { value: 0 }, in: { value: 1 } }, 1.5); m.emissive.set(new THREE.Color(C.tint).multiplyScalar(0.1)); m.emissiveIntensity = 0.9 }
      for (let j = 0; j < 16; j++) {
        const an = j / 16 * PI * 2 + r() * 0.3, t = new THREE.Mesh(tentacleGeo(), flesh), up = j > 9
        t.position.set(Math.cos(an) * 0.19, yb + (up ? 1.12 : 0.9) - r() * 0.22, Math.sin(an) * 0.19)
        t.scale.set(0.75, (up ? 0.5 : 0.7) + r() * 0.5, 0.75)
        t.rotation.set(Math.cos(an) * (up ? -0.5 : 0.55), r() * PI * 2, Math.sin(an) * (up ? -0.5 : 0.55)); t.castShadow = false; g.add(t)
        tns.push({ o: t, ph: r() * 6, ax: Math.cos(an) * (up ? -1 : 1), az: Math.sin(an) * (up ? -1 : 1) })
      }
      for (let j = 0; j < 5; j++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.fx.soft, color: new THREE.Color(C.glow).multiplyScalar(0.9), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.position.set((r() - 0.5) * 0.7, Y0 + 0.3 + r() * 1.9, (r() - 0.5) * 0.7); sp.scale.setScalar(0.1 + r() * 0.1); g.add(sp) }
      for (const sx of [-1, 1]) { const e = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.fx.soft, color: new THREE.Color(C.glow).multiplyScalar(1.9), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); e.position.set(sx * 0.09, yb + 1.18, 0.16); e.scale.setScalar(0.2); g.add(e) }
      // бирка с кодом и знаком «A»
      const code = C.code[0] + '-' + (12 + i * 3 + (k === 7 ? 1 : 0))
      const tagMat = new THREE.MeshBasicMaterial({ map: canvasTex(256, 128, (c2) => {
        c2.fillStyle = '#0a0f0c'; c2.fillRect(0, 0, 256, 128); c2.strokeStyle = '#d8b22a'; c2.lineWidth = 6; c2.strokeRect(5, 5, 246, 118)
        c2.fillStyle = '#d8b22a'; c2.font = '700 74px monospace'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText('A', 54, 66)
        c2.fillStyle = '#8dffc0'; c2.font = '700 34px monospace'; c2.fillText(code, 166, 66) }), color: new THREE.Color(C.glow).multiplyScalar(1.1), transparent: true, side: THREE.DoubleSide })
      for (const sx of [-1, 1]) { const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.33), tagMat); tag.position.set(sx * 1.03, Y0 - 0.14, 0); tag.rotation.y = sx * PI / 2; g.add(tag) }
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.fx.soft, color: new THREE.Color(C.liq).multiplyScalar(0.42), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
      halo.position.y = Y0 + GH * 0.5; halo.scale.setScalar(1.05); g.add(halo)
      K.g.add(g)
      const pos0 = g.position.clone(), axis = V().set(0, 1, 0).applyQuaternion(g.quaternion).normalize()
      K.list.push({ s, a, h: Y0 + GH * 0.5, g, tube, inner, liq: inner, cl, tns, ring, halo, alive: true, t: r() * 6, pos: g.localToWorld(V().set(0, Y0 + GH * 0.5, 0)), base: pos0, axis, r: 0.95 })
      L.collide?.(s, a, 1.0, 0.9)
    }
    this.list = K.list
  }
  reset() {
    for (const c of this.built?.list ?? []) { c.alive = true; c.tube.visible = c.inner.visible = c.cl.o.visible = c.halo.visible = true; for (const t of c.tns) t.o.visible = true; c.t = Math.random() * 6 }
  }
  enter(k) {
    this.build(k)
    this.root.visible = !!this.built && this.built.k === k
    if (this.root.visible) this.list = this.built.list
  }
  /** Пуля попала в колбу? Считаем по оси: колба высокая, попасть можно в любую точку стекла. */
  hit(b) {
    if (!this.built || this.built.k !== this.G.sector || b.foe) return false
    for (const c of this.built.list) {
      if (!c.alive || Math.abs(c.s - b.s) > 4) continue
      const d = V().subVectors(b.pos, c.base), y = d.dot(c.axis)
      if (y > -0.3 && y < Y0 + GH + 0.4 && d.addScaledVector(c.axis, -y).length() < 0.98 + b.r) { this.burst(c, true); return true }
    }
    return false
  }
  /** Одна колба лопается сама: вызывается, когда начинается волна. */
  auto() {
    const P = this.G.player, L = this.built?.list?.filter((c) => c.alive && Math.abs(c.s - P.s) < 34 && Math.abs(c.s - P.s) > 5)
    if (!L?.length) return false
    this.burst(L[Math.floor(Math.random() * L.length)], false); return true
  }
  burst(c, byPlayer) {
    if (!c.alive) return
    const G = this.G, C = CAPS[this.built.k], p = c.pos.clone()
    c.alive = false; c.tube.visible = false; c.inner.visible = false; c.cl.o.visible = false; c.halo.visible = false
    for (const t of c.tns) t.o.visible = false
    G.audio.glass(); G.audio.splash(1)
    G.fx.flash(p, C.liq, 26, 5); G.fx.burst(p, 30, C.liq, 5.6, 0.22, 1.1, 1.6); G.fx.burst(p, 14, 0xffffff, 3.4, 0.14, 0.7, 1.2)
    G.fx.streaks(p, 18, C.glow, 5, null, 1, 5, 0.016, 0.8); G.fx.ringAt(p, G.camera.quaternion, C.liq, 3.2, 0.5)
    for (let i = 0; i < 9; i++) { const v = V().set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); G.fx.p(p.clone().addScaledVector(v, 0.5), v.clone().multiplyScalar(3.6), C.liq, 0.3, 1.6, 2, 1.1) }
    const f = G.spawn(C.foe, c.s, c.a / D, true); f.h = 0.3; f.em = 1.15; f.emH = Y0 + GH * 0.75; f.place(); f.wake()
    G.focusAt(f.pos, byPlayer ? 1.05 : 1.35)
    if (!this.seen) { this.seen = true; G.hud.toast(`<b>${C.name}.</b> Вылез из колбы и роняет аптечку. Бей в упор или уходи`, 6) } else G.hud.pop('ИЗ КОЛБЫ')
  }
  update(dt) {
    const G = this.G
    if (!this.built || !this.root.visible) return
    const P = G.player
    for (const c of this.list) {
      const near = Math.abs(c.s - P.s) < 60
      c.g.visible = near
      if (!near) continue
      c.t += dt
      if (!c.alive) continue
      c.cl.mx.update(dt * 0.45)
      c.cl.o.position.y = c.cl.yb + Math.sin(c.t * 0.85) * 0.05
      c.cl.o.rotation.y += dt * 0.07
      for (const t of c.tns) { const s = Math.sin(c.t * 1.1 + t.ph); t.o.rotation.z = t.ax * (0.5 + s * 0.28); t.o.rotation.x = -t.az * (0.5 + Math.cos(c.t * 0.9 + t.ph) * 0.26) }
      c.halo.material.opacity = 0.18 + Math.sin(c.t * 1.7) * 0.05
    }
  }
}
