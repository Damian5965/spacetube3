// Накопитель статической геометрии: модули в прямых координатах → изогнутая труба, склейка по материалам.
import * as THREE from 'three'
import { bend, bendDir, R } from './path.js'
const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3()
export class Builder {
  constructor(scene, holes = [], wins = []) { this.scene = scene; this.holes = holes; this.wins = wins; this.b = new Map(); this.chunks = []; this.s0 = 1e9; this.s1 = -1e9 }
  /** Панорамное окно палубы: стена вырезана, но по стеклу можно ходить. */
  inWin(a, s) { for (const h of this.wins) if (s > h.s0 && s < h.s1 && Math.abs(Math.atan2(Math.sin(a - h.a), Math.cos(a - h.a))) < h.w) return true; return false }
  /** Мелочь на полу палубы убирается: там стоит скамья. */
  inDeck(geom, mat4, z0) { if (!this.wins.length) return false; geom.boundingSphere ?? geom.computeBoundingSphere(); const S = geom.boundingSphere; v.copy(S.center); if (mat4) v.applyMatrix4(mat4); const s = v.z + z0, a = Math.atan2(v.x, -v.y); if (this.inWin(a, s)) return true; const w = this.wins[0]; return s > w.s0 - 1 && s < w.s1 + 1 && Math.abs(a) < 0.95 && S.radius * (mat4 ? mat4.getMaxScaleOnAxis() : 1) < 1.3 }
  inHole(a, s) { if (this.inWin(a, s)) return true; for (const h of this.holes) if (s > h.s0 && s < h.s1) { let d = a - h.a; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < h.w) return true } return false }
  buf(m) { let x = this.b.get(m); if (!x) this.b.set(m, x = { p: [], n: [], u: [], i: [] }); return x }
  /** geom — в координатах модуля, mat4 — размещение в прямой трубе, z0 — смещение вдоль s. */
  add(m, geom, mat4, z0 = 0, cut = false, uvs = 1) {
    if (!cut && this.inDeck(geom, mat4, z0)) return; const g = this.buf(m), P = geom.attributes.position, N = geom.attributes.normal, U = geom.attributes.uv, I = geom.index, base = g.p.length / 3; const st = []
    if (mat4) nm.getNormalMatrix(mat4)
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (mat4) v.applyMatrix4(mat4); const s = v.z + z0; if (cut) st.push(v.x, v.y, s); this.s0 = Math.min(this.s0, s); this.s1 = Math.max(this.s1, s)
      bend(v.x, v.y, s, n); g.p.push(n.x, n.y, n.z); n.fromBufferAttribute(N, i); if (mat4) n.applyMatrix3(nm); bendDir(n.x, n.y, n.z, s, v); g.n.push(v.x, v.y, v.z); U ? g.u.push(U.getX(i) * uvs, U.getY(i) * uvs) : g.u.push(0, 0)
    }
    const cnt = I ? I.count : P.count, flip = !mat4 || mat4.determinant() > 0 // система трубы левая, меняем обход
    for (let i = 0; i < cnt; i += 3) {
      const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2
      if (cut) { const x = (st[a * 3] + st[b * 3] + st[c * 3]) / 3, y = (st[a * 3 + 1] + st[b * 3 + 1] + st[c * 3 + 1]) / 3, s = (st[a * 3 + 2] + st[b * 3 + 2] + st[c * 3 + 2]) / 3; if (this.inHole(Math.atan2(x, -y), s)) continue }
      flip ? g.i.push(base + a, base + c, base + b) : g.i.push(base + a, base + b, base + c)
    }
  }
  /** Кусок цилиндра радиуса r, нормаль внутрь. uv в метрах / uvm. */
  patch(m, s0, s1, a0, a1, r = R, uvm = 3, na = 0, ns = 0, disp) {
    na ||= Math.max(1, Math.ceil((a1 - a0) / 0.13)); ns ||= Math.max(1, Math.ceil((s1 - s0) / 2)); const g = this.buf(m), base = g.p.length / 3; this.s0 = Math.min(this.s0, s0); this.s1 = Math.max(this.s1, s1)
    const at = (i, j, o) => { const a = a0 + (a1 - a0) * i / na, s = s0 + (s1 - s0) * j / ns, q = r - (disp ? disp(a, s) : 0); return bend(Math.sin(a) * q, -Math.cos(a) * q, s, o) }
    const p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), p3 = new THREE.Vector3(), p4 = new THREE.Vector3()
    for (let j = 0; j <= ns; j++) for (let i = 0; i <= na; i++) {
      const a = a0 + (a1 - a0) * i / na, s = s0 + (s1 - s0) * j / ns; at(i, j, v); g.p.push(v.x, v.y, v.z)
      if (disp) { at(i - 0.5, j, p1); at(i + 0.5, j, p2); at(i, j - 0.5, p3); at(i, j + 0.5, p4); p2.sub(p1); p4.sub(p3); n.crossVectors(p2, p4).normalize().negate() ; bendDir(-Math.sin(a), Math.cos(a), 0, s, p1); if (n.dot(p1) < 0) n.negate() } else bendDir(-Math.sin(a), Math.cos(a), 0, s, n)
      g.n.push(n.x, n.y, n.z); g.u.push(a * R / uvm, s / uvm)
    }
    const w = na + 1; for (let j = 0; j < ns; j++) for (let i = 0; i < na; i++) { if ((this.holes.length || this.wins.length) && this.inHole(a0 + (a1 - a0) * (i + 0.5) / na, s0 + (s1 - s0) * (j + 0.5) / ns)) continue; const a = base + j * w + i; g.i.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) }
  }
  /** Кольцо по профилю [[dz, r], ...] */
  ring(m, s, prof, seg = 56, uvm = 1.5, a0 = 0, a1 = Math.PI * 2) {
    const g = this.buf(m); this.s0 = Math.min(this.s0, s); this.s1 = Math.max(this.s1, s)
    prof = prof.flatMap(([z, r], i) => { if (!i) return [[z, r]]; const [pz, pr] = prof[i - 1], n = Math.max(1, Math.ceil(Math.abs(z - pz) / 2)); return Array.from({ length: n }, (_, j) => [pz + (z - pz) * (j + 1) / n, pr + (r - pr) * (j + 1) / n]) }) // длинные участки гнём вместе с трубой
    for (let k = 0; k < prof.length - 1; k++) {
      const [z0, r0] = prof[k], [z1, r1] = prof[k + 1], base = g.p.length / 3, dz = z1 - z0, dr = r1 - r0, l = Math.hypot(dz, dr)
      for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg, S = Math.sin(a), K = -Math.cos(a); for (const [z, r, vv] of [[z0, r0, 0], [z1, r1, 1]]) { bend(S * r, K * r, s + z, v); g.p.push(v.x, v.y, v.z); bendDir(-S * dz / l, -K * dz / l, dr / l, s, n); g.n.push(n.x, n.y, n.z); g.u.push(a * R / uvm, k * 0.21 + vv * l / uvm) } }
      for (let i = 0; i < seg; i++) { if (this.wins.length && this.inWin(a0 + (a1 - a0) * (i + 0.5) / seg, s + (z0 + z1) / 2)) continue; const a = base + i * 2; g.i.push(a, a + 2, a + 1, a + 2, a + 3, a + 1) }
    }
  }
  flush(opts = {}) {
    const grp = new THREE.Group(); grp.userData = { s0: this.s0, s1: this.s1 }
    for (const [m, g] of this.b) { if (!g.i.length) continue; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); geo.setIndex(g.i); const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = !m.transparent && !m.isMeshBasicMaterial; mesh.matrixAutoUpdate = false; if (m.transparent) mesh.renderOrder = 2; grp.add(mesh) }
    this.scene.add(grp); this.chunks.push(grp); this.b.clear(); this.s0 = 1e9; this.s1 = -1e9; return grp
  }
}
/** Матрица «поставить на стенку»: угол a, высота h, поворот yaw вокруг нормали, масштаб. */
export function onWall(a, h = 0, yaw = 0, k = 1, z = 0) {
  const X = new THREE.Vector3(-Math.cos(a), -Math.sin(a), 0), Y = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0), Z = new THREE.Vector3(0, 0, 1)
  return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(Math.sin(a) * (R - h), -Math.cos(a) * (R - h), z).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeScale(k, k, k))
}
