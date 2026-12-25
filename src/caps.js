// Капсулы-колбы: в биосекторе — зелёная кислота, в криосекторе — ледяная синь.
// Высокая стеклянная труба на металлических фланцах, за стеклом плавает настоящий монстр
// (модель monster.glb) со щупальцами. Выстрел разбивает стекло, монстр сползает наружу
// и роняет аптечку; на второй и третьей волне одна колба лопается сама.
// Каркас колб и щупальца рисуются через InstancedMesh: десять колб стоят шесть вызовов отрисовки.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { A, canvasTex } from './assets.js'
import { actor, shader, TIME } from './gfx.js'
import { point, tangent, radial, rng } from './path.js'
import { SECTORS } from './level.js'
import { beastBody } from './foes3.js'
const D = Math.PI / 180, PI = Math.PI
/** Что за стеклом и кто оттуда выходит. */
export const CAPS = {
  6: { foe: 'brute', name: 'Вылуп', liq: 0x58ff5c, glow: 0xaaff72, code: 'B-15', tint: 0xa6e08a, ice: 0 },
  7: { foe: 'cryo', name: 'Криотварь', liq: 0x6ccdff, glow: 0xd2f2ff, code: 'C-16', tint: 0xc4e6ff, ice: 1 },
}
const V = () => new THREE.Vector3()
const GR = 0.84, GH = 2.5, Y0 = 0.52
let TG = null
/** Щупалец: сужается к концу и загибается — общая геометрия на все колбы. */
function tentacleGeo() {
  if (TG) return TG
  const g = new THREE.CylinderGeometry(0.1, 0.012, 1, 8, 20, true).translate(0, -0.5, 0), p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = -p.getY(i), w = Math.sin(t * 3.1) * 0.2 * t, z = -Math.sin(t * 2.2) * 0.16 * t
    p.setX(i, p.getX(i) * (1 - t * 0.55) + w); p.setZ(i, p.getZ(i) * (1 - t * 0.55) + z)
  }
  g.computeVertexNormals(); return (TG = g)
}
const tf = (geo, x, y, z, rx, ry, rz, sx, sy, sz) => geo.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)))

export class Caps {
  constructor(G) {
    this.G = G; this.list = []; this.seen = false
    this.root = new THREE.Group(); G.scene.add(this.root); this.root.visible = false
    this.geo = {
      tube: new THREE.CylinderGeometry(GR, GR, GH, 34, 1, true),
      inner: new THREE.CylinderGeometry(GR - 0.035, GR - 0.035, GH - 0.34, 30, 1, true),
      frame: null, tent: null, tag: null,
    }
  }
  /** Каркас колбы одним куском на каждый материал: плинт, фланцы, болты, купол, трубы, канты. */
  frameGeo() {
    if (this.geo.frame) return this.geo.frame
    const band = new THREE.TorusGeometry(GR + 0.03, 0.055, 6, 40).rotateX(PI / 2), ring = new THREE.TorusGeometry(GR + 0.03, 0.055, 6, 40).rotateX(PI / 2)
    const metal = [tf(new THREE.CylinderGeometry(1.0, 1.1, Y0, 22), 0, Y0 / 2, 0, 0, 0, 0, 1, 1, 1), tf(band, 0, Y0 + 0.06, 0, 0, 0, 0, 1, 1, 1),
      tf(new THREE.CylinderGeometry(GR + 0.16, GR + 0.16, 0.2, 26), 0, Y0 + GH + 0.16, 0, 0, 0, 0, 1, 1, 1),
      tf(new THREE.SphereGeometry(GR * 0.62, 22, 10, 0, PI * 2, 0, PI / 2), 0, Y0 + GH + 0.12, 0, 0, 0, 0, 1, 1, 1)]
    for (let j = 0; j < 8; j++) { const an = j / 8 * PI * 2; metal.push(tf(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 6), Math.cos(an) * (GR + 0.1), Y0 + GH + 0.06, Math.sin(an) * (GR + 0.1), 0, 0, 0, 1, 1, 1)) }
    for (const sx of [-1, 1]) metal.push(tf(new THREE.CylinderGeometry(0.09, 0.09, 1, 10, 1, true), sx * 0.42, Y0 + GH - 0.5, -0.5, -0.5, 0, 0, 1, 1.3, 1))
    const dark = [tf(new THREE.CylinderGeometry(GR + 0.1, GR + 0.13, 0.22, 26), 0, Y0 - 0.03, 0, 0, 0, 0, 1, 1, 1),
      tf(new THREE.CylinderGeometry(GR - 0.05, GR - 0.05, 0.2, 22), 0, Y0 + 0.14, 0, 0, 0, 0, 1, 1, 1)]
    const hazard = [tf(new THREE.CylinderGeometry(0.9, 0.92, 0.11, 24), 0, Y0 + 0.06, 0, 0, 0, 0, 1, 1, 1)]
    const lit = [tf(ring, 0, Y0 + 0.055, 0, 0, 0, 0, 1, 1, 1), tf(new THREE.CylinderGeometry(GR + 0.12, GR + 0.12, 0.14, 26, 1, true), 0, Y0 + GH + 0.04, 0, 0, 0, 0, 1, 1, 1)]
    const M = (g) => mergeGeometries(g, false)
    return (this.geo.frame = { metal: M(metal), dark: M(dark), hazard: M(hazard), lit: M(lit) })
  }
  /** Щупальца одной колбы, слитые в один мешок (шевелятся шейдером). */
  tentGeo() {
    if (this.geo.tent) return this.geo.tent
    const r = rng(991), g = tentacleGeo(), out = []
    for (let j = 0; j < 6; j++) { // толстые корни
      const an = j / 6 * PI * 2 + r() * 0.4
      out.push(tf(g, Math.cos(an) * 0.26, 1.46 + r() * 0.18, Math.sin(an) * 0.26, Math.cos(an) * 0.5, r() * PI * 2, Math.sin(an) * 0.5, 1.55 + r() * 0.35, 0.55 + r() * 0.22, 1.55 + r() * 0.35))
    }
    for (let j = 0; j < 12; j++) { // тонкие отростки
      const an = j / 12 * PI * 2 + r() * 0.3
      out.push(tf(g, Math.cos(an) * 0.19, 1.38 - r() * 0.22, Math.sin(an) * 0.19, Math.cos(an) * 0.5, r() * PI * 2, Math.sin(an) * 0.65, 0.75, 0.5 + r() * 0.45, 0.75))
    }
    return (this.geo.tent = mergeGeometries(out, false))
  }
  tagTex(C) {
    return canvasTex(256, 128, (c2) => {
      c2.fillStyle = '#0a0f0c'; c2.fillRect(0, 0, 256, 128); c2.strokeStyle = '#d8b22a'; c2.lineWidth = 6; c2.strokeRect(5, 5, 246, 118)
      c2.fillStyle = '#d8b22a'; c2.font = '700 74px monospace'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText('A', 54, 66)
      c2.fillStyle = '#8dffc0'; c2.font = '700 34px monospace'; c2.fillText(C.code, 166, 66)
    })
  }
  /** Матрица колбы: стоит на стене в точке (s, a), ось Y — внутрь коридора. */
  mount(s, a) {
    const X = tangent(s, V()), Yv = radial(s, a, V()).negate(), Z = V().crossVectors(X, Yv).normalize()
    return new THREE.Matrix4().compose(point(s, a, 0, V()), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Yv, Z)), new THREE.Vector3(1, 1, 1))
  }
  /** Колба стоит на стене и смотрит в центр трубы: местная ось Y — внутрь коридора. */
  aim(g, s, a) {
    const y = radial(s, a, V()).negate(), x = tangent(s, V()), z = V().crossVectors(x, y).normalize()
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  }
  build(k) {
    if (!CAPS[k]) return
    if (this.built?.k === k) return this.reset()
    this.built?.g.removeFromParent()
    const C = CAPS[k], G = this.G, q = this.geo, L = G.level, th = SECTORS[k].theme, M = L.mats[th] ?? L.mats.bio
    const r = rng(410 + k), env = L.env[th], fr = this.frameGeo()
    const K = (this.built = { k, g: new THREE.Group(), list: [] }); this.root.add(K.g)
    const metal = new THREE.MeshStandardMaterial({ color: 0x5b6673, metalness: 0.9, roughness: 0.32, map: A.tex.metal, normalMap: A.tex.metal_n, envMap: env, envMapIntensity: 1.7 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x161d21, metalness: 0.75, roughness: 0.45, envMap: env, envMapIntensity: 0.8 })
    const hazard = M.hazard ?? metal
    const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.liq).multiplyScalar(0.75), side: THREE.DoubleSide })
    const flesh = actor(new THREE.MeshStandardMaterial({ color: k === 7 ? 0x33475a : 0x2c4022, emissive: new THREE.Color(C.tint).multiplyScalar(0.1), emissiveIntensity: 0.9, metalness: k === 7 ? 0.4 : 0.05, roughness: k === 7 ? 0.35 : 0.85, envMap: env, envMapIntensity: 1.2 }), { hit: { value: 0 }, in: { value: 1 } }, 0.9)
    // щупальца шевелятся в шейдере: одна геометрия на все колбы сектора
    const tMat = flesh.clone(); tMat.onBeforeCompile = (s) => {
      s.uniforms.uT = TIME
      s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.9 + instanceMatrix[3].y * 0.4;
        #else
          float ph = 0.0;
        #endif
        float l = max(0.0, -position.y);
        transformed.x += sin(uT * 1.15 + l * 3.2 + ph) * 0.075 * l;
        transformed.z += cos(uT * 0.95 + l * 2.6 + ph * 1.3) * 0.065 * l;`)
    }
    tMat.customProgramCacheKey = () => 'tent8'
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
    const beamMat = shader(`uniform vec3 g;void main(){float a=pow(u.y,.6)*(.5+.5*nn(vec2(u.x*6.,u.y*3.-T*.4)));float e=pow(abs(u.x-.5)*2.,3.);gl_FragColor=vec4(g*a*(1.-e*.4)*.5,a*.22);}`, { g: { value: new THREE.Color(C.glow).multiplyScalar(0.55) } }, { side: THREE.DoubleSide })
    const x = SECTORS[k], n = 10, s0 = x.s0 + 26, s1 = x.s1 - 18, spots = []
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, pair = i >> 1
      const s = s0 + (s1 - s0) * (pair / 4) + (i % 2 ? 1.3 : 0) + (r() - 0.5) * 1.8
      const a = side * (0.28 + r() * 0.16)
      spots.push({ s, a, yaw: r() * PI * 2 })
      L.collide?.(s, a, 1.0, 0.9)
    }
    // общий каркас: один InstancedMesh на материал
    const one = new THREE.Vector3(1, 1, 1), tm = spots.map((p) => this.mount(p.s, p.a))
    K.tm = tm; K.inst = {}
    for (const [key, mat] of Object.entries({ metal, dark, hazard, lit })) {
      const im = new THREE.InstancedMesh(fr[key], mat, n); im.frustumCulled = false; im.castShadow = key === 'metal' || key === 'dark'
      tm.forEach((m, i) => im.setMatrixAt(i, m))
      im.instanceMatrix.needsUpdate = true; K.g.add(im); K.inst[key] = im
    }
    // щупальца: одна геометрия, по экземпляру на колбу
    const tents = new THREE.InstancedMesh(this.tentGeo(), tMat, n); tents.frustumCulled = false; K.g.add(tents); K.inst.tents = tents
    // бирки с кодом
    const tagMat = new THREE.MeshBasicMaterial({ map: this.tagTex(C), color: new THREE.Color(C.glow).multiplyScalar(1.1), transparent: true, side: THREE.DoubleSide })
    const tags = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.66, 0.33), tagMat, n * 2); tags.frustumCulled = false; K.g.add(tags); K.inst.tags = tags
    spots.forEach((p, i) => {
      K.inst.tents.setMatrixAt(i, tm[i])
      for (const sx of [-1, 1]) {
        const off = new THREE.Matrix4().compose(new THREE.Vector3(sx * 1.03, Y0 - 0.14, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sx * PI / 2, 0)), one)
        tags.setMatrixAt(i * 2 + (sx > 0 ? 0 : 1), tm[i].clone().multiply(off))
      }
    })
    K.inst.tents.instanceMatrix.needsUpdate = true; tags.instanceMatrix.needsUpdate = true
    const zero = new THREE.Matrix4().makeScale(0, 0, 0)
    K.hide = (i) => { K.inst.tents.setMatrixAt(i, zero); K.inst.tents.instanceMatrix.needsUpdate = true }

    spots.forEach((p, i) => {
      const g = new THREE.Group(); point(p.s, p.a, 0, g.position); this.aim(g, p.s, p.a); g.userData.i = i
      const add = (geo, m, y = 0) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = false; g.add(o); return o }
      const tube = add(q.tube, glassMat, Y0 + GH / 2); tube.renderOrder = 6
      const inner = add(q.inner, liqMat, Y0 + (GH - 0.34) / 2 + 0.06); inner.renderOrder = 4
      const beam = add(new THREE.ConeGeometry(GR * 0.82, GH * 0.94, 20, 1, true), beamMat, Y0 + GH * 0.93 - GH * 0.47); beam.rotation.x = PI; beam.renderOrder = 5
      const cl = beastBody(env, k === 7, 1.78, C.tint), yb = (cl.yb = Y0 + 0.34)
      cl.o.position.y = yb; cl.o.rotation.x = -0.13; cl.o.scale.x *= 1.25; cl.o.scale.z *= 1.25; cl.o.rotation.y = p.yaw
      cl.mx.timeScale = 0.9; for (const m of cl.mats) { actor(m, { hit: { value: 0 }, in: { value: 1 } }, 1.5); m.emissive.set(new THREE.Color(C.tint).multiplyScalar(0.1)); m.emissiveIntensity = 0.9 }
      g.add(cl.o)
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.fx.soft, color: new THREE.Color(C.liq).multiplyScalar(0.42), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.2 }))
      halo.position.y = Y0 + GH * 0.5; halo.scale.setScalar(1.05); g.add(halo)
      K.g.add(g)
      const axis = V().set(0, 1, 0).applyQuaternion(g.quaternion).normalize()
      K.list.push({ i, s: p.s, a: p.a, h: Y0 + GH * 0.5, g, tube, inner, cl, halo, alive: true, t: r() * 6, pos: g.localToWorld(V().set(0, Y0 + GH * 0.5, 0)), base: g.position.clone(), axis, r: 0.95 })
    })
    this.list = K.list
  }
  reset() {
    const K = this.built; if (!K) return
    for (const c of K.list) {
      c.alive = true; c.tube.visible = c.inner.visible = c.cl.o.visible = c.halo.visible = true; c.t = Math.random() * 6
      K.inst.tents.setMatrixAt(c.i, K.tm[c.i])
    }
    K.inst.tents.instanceMatrix.needsUpdate = true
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
    this.built.hide(c.i)
    G.audio.glass(); G.audio.splash(1)
    G.fx.flash(p, C.liq, 26, 5); G.fx.burst(p, 30, C.liq, 5.6, 0.22, 1.1, 1.6); G.fx.burst(p, 14, 0xffffff, 3.4, 0.14, 0.7, 1.2)
    G.fx.streaks(p, 18, C.glow, 5, null, 1, 5, 0.016, 0.8); G.fx.ringAt(p, G.camera.quaternion, C.liq, 3.2, 0.5)
    for (let i = 0; i < 9; i++) { const v = V().set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); G.fx.p(p.clone().addScaledVector(v, 0.5), v.clone().multiplyScalar(3.6), C.liq, 0.3, 1.6, 2, 1.1) }
    const f = G.spawn(C.foe, c.s, c.a / D, true); f.h = 0.3; f.em = 1.15; f.emH = Y0 + GH * 0.75; f.place(); f.wake()
    G.focusAt(f.pos, byPlayer ? 1.05 : 1.35)
    if (!this.seen) { this.seen = true; G.hud.toast(`<b>${C.name}.</b> Вылез из колбы и роняет аптечку. Бей в упор или уходи`, 6) } else G.hud.pop('ИЗ КОЛБЫ')
  }
  update(dt) {
    const G = this.G, k = G.sector
    // колбы есть только в двух секторах: строим при входе, в остальных гасим целиком
    if (!CAPS[k]) { if (this.root.visible) this.root.visible = false; return }
    if (!this.built || this.built.k !== k) this.enter(k)
    if (!this.root.visible) return
    const P = G.player
    for (const c of this.list) {
      const near = Math.abs(c.s - P.s) < 46
      c.g.visible = near
      if (!near) continue
      c.t += dt
      if (!c.alive) continue
      const anim = Math.abs(c.s - P.s) < 30
      if (anim) c.cl.mx.update(dt * 0.45)
      c.cl.o.position.y = c.cl.yb + Math.sin(c.t * 0.85) * 0.05
      c.halo.material.opacity = 0.18 + Math.sin(c.t * 1.7) * 0.05
    }
  }
}
