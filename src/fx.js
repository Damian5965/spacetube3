// Эффекты: частицы, вспышки, снаряды, ударные кольца, щит.
import * as THREE from 'three'
import { canvasTex } from './assets.js'; import { locate, R, radial, surfaceQuat, center, rand } from './path.js'
const MAX = 2600, v = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), Z = new THREE.Vector3(0, 0, 1), c0 = new THREE.Color()
export class FX {
  constructor(scene) {
    this.scene = scene; this.soft = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.55)'); r.addColorStop(0.5, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128) })
    const g = (this.geo = new THREE.BufferGeometry()); this.P = new Float32Array(MAX * 3); this.K = new Float32Array(MAX * 4); this.S = new Float32Array(MAX); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.K, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.S, 1))
    this.uH = { value: 800 }
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: this.soft }, H: this.uH }, vertexShader: 'attribute vec4 col;attribute float size;uniform float H;varying vec4 vC;void main(){vC=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(size*H/max(.2,-p.z),H*.6);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform sampler2D t;varying vec4 vC;void main(){float a=texture2D(t,gl_PointCoord).a;gl_FragColor=vec4(vC.rgb*vC.a*a,1.);}' })); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points)
    this.live = []; this.shots = []; this.rings = []
    this.flashes = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffffff, 0, 16, 1.6); scene.add(l); l.userData.k = 0; return l }); this.fi = 0
    // Снаряды: два инстанс-меша (ядро + ореол)
    const cap = new THREE.CapsuleGeometry(0.045, 0.5, 3, 6).rotateX(Math.PI / 2); this.NB = 220
    this.core = new THREE.InstancedMesh(cap, new THREE.MeshBasicMaterial({ color: 0xffffff }), this.NB); this.halo = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.14, 0.55, 4, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), this.NB)
    for (const x of [this.core, this.halo]) { x.frustumCulled = false; x.setColorAt(0, c0.set(1, 1, 1)); x.count = 0; scene.add(x) }
    this.chunksG = new THREE.BoxGeometry(0.14, 0.05, 0.22); this.gibs = []
  }
  p(pos, vel, col, size, life, k = 1, drag = 1.5, grow = 0) { if (this.live.length >= MAX) return; const c = c0.set(col); this.live.push({ x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, r: c.r * k, g: c.g * k, b: c.b * k, size, life, max: life, drag, grow }) }
  burst(pos, n, col, speed, size, life, k = 2, dir, spread = 1) { for (let i = 0; i < n; i++) { v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); if (dir) v.multiplyScalar(spread).add(dir).normalize(); this.p(pos, v.multiplyScalar(speed * rand(0.25, 1)), col, size * rand(0.5, 1.2), life * rand(0.4, 1), k) } }
  flash(pos, col, I = 60, k = 9) { const l = this.flashes[this.fi++ % 3]; l.position.copy(pos); l.color.set(col); l.intensity = I; l.userData.k = k }
  ringAt(pos, quat, col, r, life = 0.45) { this._rg ??= new THREE.RingGeometry(0.82, 1, 48); const m = new THREE.Mesh(this._rg, new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.position.copy(pos); m.quaternion.copy(quat); this.scene.add(m); this.rings.push({ m, r, t: 0, life }) }
  explode(pos, k = 1, col = 0xff7a28) {
    this.flash(pos, col, 140 * k, 5); this.burst(pos, 46 * k, col, 11 * k, 0.32 * k, 0.75, 2.6); this.burst(pos, 26 * k, 0xffe0a0, 17 * k, 0.12, 0.55, 5); this.burst(pos, 14 * k, 0x553322, 3.5 * k, 1.5 * k, 1.3, 0.5); this.p(pos, v.set(0, 0, 0), 0xfff0d0, 5.5 * k, 0.2, 2.4); this.ringAt(pos, this.cam.quaternion, col, 3.6 * k); this.shakeAt?.(pos, k)
  }
  gib(mesh, pos, vel) { mesh.position.copy(pos); this.scene.add(mesh); this.gibs.push({ m: mesh, v: vel, w: new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), t: 0, k: mesh.scale.x }) }
  spark(pos, col = 0xffc070, n = 8) { this.burst(pos, n, col, 7, 0.1, 0.35, 4); this.p(pos, v.set(0, 0, 0), col, 0.9, 0.1, 2) }
  shoot(o) { if (this.shots.length < this.NB) this.shots.push({ r: 0.1, life: 2.2, w: 1, len: 1, ...o }) } // pos, vel, col, dmg, foe, r, life, homing, aoe, s
  update(dt, hits) {
    let n = 0; const L = this.live; for (let i = 0; i < L.length; i++) { const p = L[i]; p.life -= dt; if (p.life <= 0) continue; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const a = p.life / p.max; this.P.set([p.x, p.y, p.z], n * 3); this.K.set([p.r, p.g, p.b, a * a], n * 4); this.S[n] = p.size * (1 + p.grow * (1 - a)); L[n++] = p } L.length = n
    this.geo.setDrawRange(0, n); for (const k of ['position', 'col', 'size']) { this.geo.attributes[k].needsUpdate = true; this.geo.attributes[k].clearUpdateRanges(); this.geo.attributes[k].addUpdateRange(0, n * this.geo.attributes[k].itemSize) }
    for (const l of this.flashes) l.intensity *= Math.exp(-l.userData.k * dt)
    for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.t += dt; const k = r.t / r.life; if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); continue } r.m.scale.setScalar(r.r * (1 - (1 - k) ** 3)); r.m.material.opacity = (1 - k) * 0.8 }
    const tb = {}; for (let i = this.gibs.length - 1; i >= 0; i--) { const g = this.gibs[i]; g.t += dt; if (g.t > 2.2) { this.scene.remove(g.m); this.gibs.splice(i, 1); continue } g.m.position.addScaledVector(g.v, dt); g.m.rotateX(g.w.x * dt); g.m.rotateY(g.w.y * dt); locate(g.m.position, g.s ??= g.s0 ?? 0, tb); g.s = tb.s; radial(tb.s, tb.a, v); if (tb.h < 0.2 && g.v.dot(v) > 0) { g.v.addScaledVector(v, -1.5 * g.v.dot(v)).multiplyScalar(0.7); g.w.multiplyScalar(0.6) } g.v.addScaledVector(v, 9 * dt); if (g.t > 1.6) g.m.scale.setScalar(g.k * (2.2 - g.t) / 0.6); if (Math.random() < 0.25) this.p(g.m.position, v.set(0, 0, 0), 0xff7a30, 0.3, 0.4, 1) }
    // Снаряды
    let k = 0; const S = this.shots; let w = 0; for (let i = 0; i < S.length; i++) {
      const b = S[i]; b.life -= dt; if (b.life <= 0) { if (b.aoe) hits(b, null, true); continue } if (b.homing) b.homing(b, dt)
      const steps = Math.max(1, Math.ceil(b.vel.length() * dt / 0.7)); let dead = false; for (let j = 0; j < steps && !dead; j++) { b.pos.addScaledVector(b.vel, dt / steps); locate(b.pos, b.s, tb); b.s = tb.s; dead = hits(b, tb, false) } if (dead) continue
      if (b.trail) this.p(b.pos, v.set(rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.4, 0.4)), b.trail, 0.5, 0.45, 1.4, 1, 1)
      q.setFromUnitVectors(Z, v.copy(b.vel).normalize()); m4.compose(b.pos, q, v.set(b.w, b.w, b.len)); this.core.setMatrixAt(k, m4); this.halo.setMatrixAt(k, m4); c0.set(b.col); this.core.setColorAt(k, c0.clone().lerp(new THREE.Color(1, 1, 1), 0.35).multiplyScalar(4)); this.halo.setColorAt(k, c0.multiplyScalar(2.4)); k++; S[w++] = b
    } S.length = w; for (const x of [this.core, this.halo]) { x.count = k; x.instanceMatrix.needsUpdate = true; x.instanceColor.needsUpdate = true }
  }
  clearFoeShots() { this.shots = this.shots.filter((b) => !b.foe) }
}
export function shieldMesh() {
  const u = { t: { value: 0 }, k: { value: 0 }, hit: { value: 0 } }; const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 5), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying vec3 n,p,w;void main(){n=normalize(normalMatrix*normal);p=position;vec4 q=modelViewMatrix*vec4(position,1.);w=normalize(-q.xyz);gl_Position=projectionMatrix*q;}', fragmentShader: 'uniform float t,k,hit;varying vec3 n,p,w;float hex(vec2 p){p.x*=1.1547;p.y+=mod(floor(p.x),2.)*.5;p=abs(mod(p,1.)-.5);return abs(max(p.x*1.5+p.y,p.y*2.)-1.);}void main(){float f=pow(1.-abs(dot(normalize(n),normalize(w))),2.2);float h=1.-smoothstep(.0,.09,hex(vec2(atan(p.x,p.z)*3.5,p.y*4.)));float s=smoothstep(.2,.0,abs(fract(p.y*.4-t*.6)-.5));vec3 c=mix(vec3(.1,.9,1.),vec3(1.,.6,.2),hit)*(f*1.6+h*(.12+s*.3+hit*.8)+hit*.3);gl_FragColor=vec4(c*k*.62,1.);}' })); m.userData.u = u; m.visible = false; m.renderOrder = 6; return m
}
