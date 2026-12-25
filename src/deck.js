// Тихая палуба в начале каждого отсека: панорамные окна, скамья, музыкальная станция, огоньки и завеса, которую не проходят враги.
import * as THREE from 'three'
import { Builder, onWall } from './builder.js'; import { R, ZONE, point, center, tangent, radial, surfaceQuat, rng, wrap } from './path.js'
import { shader } from './gfx.js'; import { winsOf, THEMES } from './level.js'
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), v = new THREE.Vector3(), PI = Math.PI
/** Станция стоит со стороны окна, в котором видно планету или чёрную дыру. */
export const SIDE = { 0: -1, 4: -1, 6: -1, 10: -1, 11: -1 }
let SG = null
function sign() {
  if (SG) return SG; const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "400 62px 'Russo One',sans-serif"; g.fillText('ТИХАЯ ПАЛУБА', 512, 44); g.font = "700 30px 'Exo 2',sans-serif"; g.globalAlpha = 0.8; g.fillText('враги сюда не входят, оружие на предохранителе', 512, 100)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (SG = t)
}
export function deck(L, i, x) {
  const M = L.mats[x.theme], TH = THEMES[x.theme], b = new Builder(L.scene), G = new THREE.Group(), s0 = x.s0, side = SIDE[i] ?? 1, r = rng(70 + i), box = new THREE.BoxGeometry(1, 1, 1), put = (m, a, h, z, sx, sy, sz, yaw = 0) => b.add(m, box, onWall(a, h, yaw, 1, z).multiply(new THREE.Matrix4().makeScale(sx, sy, sz)), s0)
  const warm = new THREE.MeshBasicMaterial({ color: C(0xffc27a, 1.25) }), soft = new THREE.MeshBasicMaterial({ color: C(TH.lamp, 0.9) }), calm = new THREE.MeshBasicMaterial({ color: C(0x4fd8c8, 0.75) })
  // лампы палубы можно притушить: на тихой палубе свет тише, чем за окном
  const LAMP = [warm, soft, calm]; for (const m of LAMP) m.userData.c0 = m.color.clone()
  // --- окна: рама, тонкие импосты, стекло ---
  const glass = new THREE.MeshStandardMaterial({ color: 0x05070a, metalness: 0.9, roughness: 0.04, envMap: L.env[x.theme], envMapIntensity: 0.9, transparent: true, opacity: 0.13, depthWrite: false })
  for (const w of winsOf(x)) {
    const a0 = w.a - w.w, a1 = w.a + w.w; b.patch(glass, w.s0, w.s1, a0, a1, 6.02, 4)
    for (const [z, d] of [[w.s0, -1], [w.s1, 1]]) { b.ring(M.metal, z, d < 0 ? [[-0.42, 6.12], [-0.42, 5.84], [-0.3, 5.74], [-0.04, 5.74], [0.02, 5.84], [0.02, 6.14]] : [[-0.02, 6.14], [-0.02, 5.84], [0.04, 5.74], [0.3, 5.74], [0.42, 5.84], [0.42, 6.12]], 26, 1.6, a0 - 0.08, a1 + 0.08); b.ring(soft, z, d < 0 ? [[0.021, 5.93], [0.021, 5.9]] : [[-0.021, 5.9], [-0.021, 5.93]], 26, 1, a0, a1) }
    for (let z = 5; z < 17; z += 2) for (const a of [a0, a1]) put(M.metal, a, 0.12, z + 1, 0.52, 0.3, 2.02)
    for (const z of [9, 13]) b.ring(M.dark, s0 + z, [[-0.05, 6.12], [-0.05, 5.9], [0.05, 5.9], [0.05, 6.12]], 24, 1, a0, a1); b.flush()
  }
  // --- скамья лицом к окну: сиденье-доска вдоль трубы, спинка со стороны пола ---
  const ba = side * 0.42, bs = 11, bench = { s: s0 + bs, a: ba, yaw: side * PI / 2 }, SEAT = 0.5
  const front = ba + side * 0.3, back = ba - side * 0.36
  put(M.metal, ba, SEAT - 0.05, bs, 0.09, 0.6, 2.9) // доска сиденья: 9 см толщиной, 60 см глубиной
  put(M.dark, ba, SEAT + 0.02, bs, 0.07, 0.54, 2.72) // подушка
  for (const z of [-1.1, 1.1]) put(M.dark, ba, 0.22, bs + z, 0.42, 0.09, 0.09) // ножки
  put(M.dark, ba, 0.06, bs, 0.1, 0.52, 2.5) // рама под доской
  put(M.metal, back, SEAT + 0.24, bs, 0.46, 0.08, 2.9) // спинка
  put(soft, back, SEAT + 0.48, bs, 0.03, 0.06, 2.86) // светящаяся кромка спинки
  put(soft, front, SEAT - 0.035, bs, 0.03, 0.05, 2.86) // и подсветка под передним краем сиденья
  // --- кадки с травой и огоньки ---
  const leaf = new THREE.ConeGeometry(0.05, 1, 4).translate(0, 0.5, 0), LM = L.mats.bio.leaf, L2 = L.mats.bio.leaf2 ?? LM
  for (const [z, a] of [[bs - 2.35, ba], [bs + 2.35, ba], [4.2, -side * 0.75], [17.8, -side * 0.55]]) {
    put(M.metal, a, 0.22, z, 0.95, 0.5, 0.95); put(M.dark, a, 0.475, z, 0.82, 0.03, 0.82); for (let j = 0; j < 22; j++) { const h = 0.5 + r() * 0.8; b.add(j % 4 ? LM : L2, leaf, onWall(a + (r() - 0.5) * 0.11, 0.46, 0, 1, z + (r() - 0.5) * 0.62).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((r() - 0.5) * 0.8, r() * 6, (r() - 0.5) * 0.8))).multiply(new THREE.Matrix4().makeScale(1.2, h, 1.2)), s0) }
    L.collide(s0 + z, a, 0.5, 0.5)
  }
  const bulb = new THREE.SphereGeometry(0.055, 8, 6); for (const w of winsOf(x)) { const sg = Math.sign(w.a), top = w.a + sg * (w.w + 0.12); for (let j = 0; j <= 16; j++) { const t = j / 16, z = 4.6 + t * 12.8, sag = 0.16 + 0.42 * Math.sin((t * 4 % 1) * PI); b.add(warm, bulb, onWall(top, sag, 0, 1, z), s0); if (j < 16) b.add(M.dark, new THREE.CylinderGeometry(0.012, 0.012, 0.86, 4).rotateX(PI / 2), onWall(top, sag + 0.03, 0, 1, z + 0.4), s0) } }
  // --- музыкальная станция ---
  const ma = -side * 0.5, ms = 9.4, st = new THREE.Group(); point(s0 + ms, ma, 0, st.position); surfaceQuat(s0 + ms, ma, st.quaternion); const add = (g, m, y, p = st) => { const o = new THREE.Mesh(g, m); o.position.y = y; p.add(o); return o }
  add(new THREE.CylinderGeometry(0.34, 0.46, 0.92, 10), M.metal, 0.46); add(new THREE.CylinderGeometry(0.46, 0.4, 0.08, 24), M.dark, 0.95); const disc = add(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 40), new THREE.MeshStandardMaterial({ color: 0x0c0c10, metalness: 0.6, roughness: 0.25, envMap: L.env[x.theme] }), 1.01); add(new THREE.CylinderGeometry(0.11, 0.11, 0.024, 24), soft, 1.012); add(new THREE.BoxGeometry(0.05, 0.026, 0.3).translate(0, 0, 0.2), M.metal, 1.012, disc)
  const eq = add(new THREE.CylinderGeometry(0.62, 0.62, 0.7, 48, 1, true), shader('uniform float b,on;uniform vec3 c;void main(){float i=floor(u.x*40.),f=fract(u.x*40.);float h=.12+on*(.3*nn(vec2(i*.7,T*2.3))+.5*b*nn(vec2(i*1.9,T*5.)));float a=step(.18,f)*step(f,.82)*step(u.y,h)*(.35+.65*u.y/h);gl_FragColor=vec4(c*a*.55,1.);}', { b: L.beat, on: { value: 1 }, c: { value: C(TH.lamp) } }), 1.42); eq.renderOrder = 5; G.add(st); L.collide(s0 + ms, ma, 0.45, 1)
  for (const z of [-0.9, 0, 0.9]) L.collide(bench.s + z, ba, 0.42, 0.52)
  // --- завеса на границе и надпись ---
  const cs = s0 + ZONE, hit = { value: 0 }, at = { value: new THREE.Vector2() }; b.ring(M.metal, cs, [[-0.32, 6.12], [-0.32, 5.76], [-0.2, 5.62], [0.2, 5.62], [0.32, 5.76], [0.32, 6.12]], 64, 1.6); b.ring(calm, cs, [[-0.06, 5.615], [0.06, 5.615]], 64); b.flush()
  const veil = new THREE.Mesh(new THREE.CircleGeometry(5.66, 64), shader('uniform float hit;uniform vec2 at;float hx(vec2 p){p.x*=1.1547;p.y+=mod(floor(p.x),2.)*.5;p=abs(mod(p,1.)-.5);return abs(max(p.x*1.5+p.y,p.y*2.)-1.);}void main(){vec2 p=(u-.5)*11.3;float r=length(p)/5.65;float h=1.-smoothstep(.0,.07,hx(p*1.5));float w=length(p-at);float rp=hit*smoothstep(.5,.0,abs(w-(1.-hit)*4.));float a=pow(max(0.,r),7.)*.34+h*(.012+.05*pow(max(0.,r),3.)+rp*.5)+rp*.16+.02*smoothstep(.12,.0,abs(fract(r*2.-T*.12)-.5));gl_FragColor=vec4(vec3(.24,.86,.78)*a,1.);}', { hit, at }))
  center(cs, veil.position); surfaceQuat(cs, 0, veil.quaternion); veil.renderOrder = 4; G.add(veil)
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.575), new THREE.MeshBasicMaterial({ map: sign(), color: C(0x74e6d8, 0.95), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); center(cs - 0.5, sg.position).addScaledVector(radial(cs, PI, v), 4.5); surfaceQuat(cs, 0, sg.quaternion); sg.rotateY(PI); G.add(sg)
  G.userData = { s0: s0 + 2, s1: cs }; L.scene.add(G); L.chunksExtra.push(...b.chunks, G)
  return { i, s0, s1: cs, bench, side, music: { s: s0 + ms, a: ma }, hit, eq, lamps: LAMP,
    /** k = 1 — палуба притушена, видно только окно. */
    dim(k) { const f = 1 - 0.62 * k; for (const m of LAMP) m.color.copy(m.userData.c0).multiplyScalar(f) },
    /** Удар в завесу: круги по шестигранникам. */
    ripple(p) { center(cs, v); const d = p.clone().sub(v), e = radial(cs, PI / 2, new THREE.Vector3()), u = radial(cs, PI, new THREE.Vector3()); at.value.set(-d.dot(e), d.dot(u)); hit.value = 1 },
    update(dt, t, s) { hit.value = Math.max(0, hit.value - dt * 1.4); if (Math.abs(s - s0) < 60) disc.rotation.y += dt * 2.2 * eq.material.uniforms.on.value } }
}
void R; void tangent; void wrap
