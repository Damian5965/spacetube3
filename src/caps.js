// Капсулы с монстрами: в биосекторе — зелёные с жидкостью, в криосекторе — замороженные.
// Игрок разбивает капсулу выстрелом, а на второй и третьей волне одна лопается сама: монстр вылезает, роняет аптечку.
import * as THREE from 'three'
import { A, canvasTex } from './assets.js'; import { actor, shader } from './gfx.js'
import { point, tangent, radial, rng } from './path.js'
import { SECTORS } from './level.js'
const D = Math.PI / 180, PI = Math.PI
/** Что за стеклом и кто оттуда выходит. */
export const CAPS = {
  6: { foe: 'brute', name: 'Вылуп', liq: 0x4cff78, glow: 0x9aff5a, code: ['B', 'D'] },
  7: { foe: 'cryo', name: 'Криотварь', liq: 0x74d6ff, glow: 0xbfeaff, code: ['C', 'F'] },
}
const EM = 0.95, V = () => new THREE.Vector3()

export class Caps {
  constructor(G) {
    this.G = G; this.list = []; this.seen = false
    this.root = new THREE.Group(); G.scene.add(this.root); this.root.visible = false
    const q = this.geo = {
      sleeve: new THREE.CylinderGeometry(0.95, 0.95, 0.62, 26, 1, true),
      rim: new THREE.TorusGeometry(0.93, 0.07, 6, 30),
      disc: new THREE.CircleGeometry(0.91, 28),
      sphere: new THREE.SphereGeometry(1, 16, 12),
      cn: new THREE.ConeGeometry(0.09, 0.4, 5).translate(0, -0.2, 0),
    }
  }
  /** Капсула вмонтирована в стену и смотрит в центр трубы: ось — внутрь, как иллюминатор. */
  aim(g, s, a) {
    const y = radial(s, a, V()).negate(), x = tangent(s, V()), z = V().crossVectors(x, y).normalize()
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  }
  build(k) {
    if (k !== 6 && k !== 7) return
    const C = CAPS[k], G = this.G, q = this.geo
    if (this.built?.k === k) return this.reset()
    this.built?.g.removeFromParent()
    const th = SECTORS[k].theme, L = G.level, M = L.mats[th] ?? L.mats.bio, r = rng(310 + k), env = L.env[th]
    const K = (this.built = { k, g: new THREE.Group(), list: [] }); this.root.add(K.g)
    const metal = new THREE.MeshStandardMaterial({ color: 0x33393f, metalness: 0.95, roughness: 0.3, map: A.tex.metal, envMap: env, envMapIntensity: 1.5 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x0d1412, metalness: 0.6, roughness: 0.55, envMap: env, envMapIntensity: 0.7 })
    const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.liq).multiplyScalar(0.85), side: THREE.DoubleSide })
    const skin = actor(new THREE.MeshStandardMaterial({ color: k === 7 ? 0x14262f : 0x0c1a0c, emissive: new THREE.Color(C.glow).multiplyScalar(0.16), emissiveIntensity: 0.7, metalness: k === 7 ? 0.5 : 0.1, roughness: k === 7 ? 0.2 : 0.8, envMap: env, envMapIntensity: 1.1, flatShading: true }), { hit: { value: 0 }, in: { value: 1 } }, 0.7)
    const liqMat = shader(`uniform vec3 c;uniform float ice;
      void main(){float b=nn(u*9.+vec2(0.,-T*.35)),b2=nn(u*23.+vec2(3.,-T*.9));float e=length(u-.5)*2.;
      float a=(.5+.5*b*b2)*smoothstep(1.,.1,e);vec3 col=mix(c,c*1.8,b2)*a*(3.4+ice*1.4);float rings=.5+.5*sin(e*11.-T*1.1+ice*2.);col*=mix(.8,1.15,rings);
      if(ice>.5){col+=c*step(.97,nn(u*vec2(30.,44.)))*1.2;}
      gl_FragColor=vec4(col,a);}`, { c: { value: new THREE.Color(C.liq) }, ice: { value: k === 7 ? 1 : 0 } })
    const x = SECTORS[k], n = 9, s0 = x.s0 + 10, s1 = x.s1 - 17
    for (let i = 0; i < n; i++) {
      const s = s0 + (s1 - s0) * (i / (n - 1)) + (r() - 0.5) * 3, a = (i % 2 ? 1 : -1) * (0.95 + r() * 0.55)
      const g = new THREE.Group(); point(s, a, 0.62, g.position); this.aim(g, s, a)
      const add = (geo, m, y = 0, cast = true) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = cast; g.add(o); return o }
      add(q.sleeve, metal, 0)                                            // обойма в стене
      const rm = add(q.rim, metal, 0.3); rm.rotation.x = PI / 2; const ring = add(q.rim, lit, 0.312, false); ring.rotation.x = PI / 2 // светящийся кант
      const back = add(q.disc, dark, -0.06); back.rotation.x = -PI / 2 // дно капсулы
      const liq = add(q.disc, liqMat, 0.08, false); liq.rotation.x = -PI / 2; liq.scale.setScalar(0.94); liq.renderOrder = 3
      // существо за стеклом
      const inner = new THREE.Group(); inner.position.y = 0.22; g.add(inner)
      const bb = new THREE.Mesh(q.sphere, skin); bb.scale.set(0.2, 0.24, 0.2); inner.add(bb)
      for (let j = 0; j < 5; j++) { const c2 = new THREE.Mesh(q.cn, skin); const an = j / 5 * PI * 2; c2.position.set(Math.cos(an) * 0.14, 0.08, Math.sin(an) * 0.14); c2.rotation.set(0.4, an, 0.25); inner.add(c2) }
      for (const sx of [-1, 1]) { const e2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.fx.soft, color: new THREE.Color(C.glow).multiplyScalar(1.7), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); e2.position.set(sx * 0.08, 0.05, 0.17); e2.scale.setScalar(0.2); inner.add(e2) }
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.fx.soft, color: new THREE.Color(C.liq).multiplyScalar(0.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
      halo.position.y = 0.2; halo.scale.setScalar(3.2); g.add(halo)
      const code = C.code[0] + '-' + (10 + i * 3 + (k === 7 ? 1 : 0))
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.15), new THREE.MeshBasicMaterial({ map: canvasTex(128, 48, (c2) => { c2.fillStyle = '#07100d'; c2.fillRect(0, 0, 128, 48); c2.fillStyle = '#8dffc0'; c2.font = '700 26px monospace'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText(code, 64, 26) }), color: new THREE.Color(C.glow).multiplyScalar(1.15), transparent: true, side: THREE.DoubleSide }))
      tag.position.set(0, 0.28, -0.72); tag.rotation.x = -PI / 2.2; g.add(tag)
      K.g.add(g)
      K.list.push({ s, a, h: 0.62, g, liq, inner, ring, halo, alive: true, t: r() * 6, pos: g.position.clone(), r: 0.95 })
      L.collide?.(s, a, 0.7, 0.6)
    }
    this.list = K.list
  }
  reset() {
    const L = this.built?.list ?? []
    for (const c of L) { c.alive = true; c.liq.visible = true; c.inner.visible = true; c.halo.visible = true; c.inner.position.y = 0.22; c.t = Math.random() * 6 }
  }
  enter(k) {
    this.build(k)
    this.root.visible = !!this.built && this.built.k === k
    if (this.root.visible) this.list = this.built.list
  }
  /** Пуля попала в капсулу? */
  hit(b) {
    if (!this.built || this.built.k !== this.G.sector || b.foe) return false
    for (const c of this.built.list) {
      if (!c.alive || Math.abs(c.s - b.s) > 3) continue
      if (c.pos.distanceTo(b.pos) < c.r + b.r + 0.1) { this.burst(c, true); return true }
    }
    return false
  }
  /** Одна капсула лопается сама: вызывается, когда начинается волна. */
  auto() {
    const P = this.G.player, L = this.built?.list?.filter((c) => c.alive && Math.abs(c.s - P.s) < 32 && Math.abs(c.s - P.s) > 4)
    if (!L?.length) return false
    this.burst(L[Math.floor(Math.random() * L.length)], false); return true
  }
  burst(c, byPlayer) {
    if (!c.alive) return
    const G = this.G, C = CAPS[this.built.k], p = c.pos.clone()
    c.alive = false; c.liq.visible = false; c.inner.visible = false; c.halo.visible = false
    G.audio.glass(); G.audio.splash(1)
    G.fx.flash(p, C.liq, 24, 5); G.fx.burst(p, 28, C.liq, 5.5, 0.22, 1.1, 1.6); G.fx.burst(p, 12, 0xffffff, 3.2, 0.14, 0.7, 1.2)
    G.fx.streaks(p, 16, C.glow, 5, null, 1, 5, 0.016, 0.8); G.fx.ringAt(p, G.camera.quaternion, C.liq, 2.6, 0.5)
    for (let i = 0; i < 7; i++) { const v = V().set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); G.fx.p(p.clone().addScaledVector(v, 0.45), v.clone().multiplyScalar(3.4), C.liq, 0.3, 1.5, 2, 1.1) }
    const f = G.spawn(C.foe, c.s, c.a / D, true); f.h = c.h; f.em = EM; f.emH = c.h; f.place(); f.wake()
    G.focusAt(f.pos, byPlayer ? 1.05 : 1.35)
    if (!this.seen) { this.seen = true; G.hud.toast(`<b>${C.name}.</b> Вылез из капсулы и роняет аптечку. Бей в упор или уходи`, 6) } else G.hud.pop('ИЗ КАПСУЛЫ')
  }
  update(dt) {
    const G = this.G
    if (!this.built || !this.root.visible) return
    const P = G.player
    for (const c of this.list) {
      const near = Math.abs(c.s - P.s) < 55
      c.g.visible = near
      if (!near) continue
      c.t += dt; c.ring.material.opacity = 1
      if (c.alive) { c.inner.position.y = 0.22 + Math.sin(c.t * 1.4) * 0.05; c.inner.rotation.y = Math.sin(c.t * 0.6) * 0.5 }
    }
  }
}
