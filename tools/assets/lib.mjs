// Общие помощники сборки ассетов: IO, кватернионы, вырезка геометрии.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
await MeshoptDecoder.ready; await MeshoptEncoder.ready
export const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const len = (a) => Math.hypot(...a)
export const norm = (a) => mul(a, 1 / (len(a) || 1))
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]]
export const qnorm = (q) => { const l = Math.hypot(...q); return q.map((x) => x / l) }
export const qrot = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)) }
export const qbetween = (a, b) => { a = norm(a); b = norm(b); const c = cross(a, b); return qnorm([...c, 1 + dot(a, b)]) }
export const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; if (d < 0) { b = b.map((x) => -x); d = -d } if (d > 0.9995) return qnorm(a.map((x, i) => x + (b[i] - x) * t)); const o = Math.acos(d), s = Math.sin(o); return a.map((x, i) => (x * Math.sin((1 - t) * o) + b[i] * Math.sin(t * o)) / s) }

/** Оценка анимации исходного скелета: мировые повороты и позиции суставов в момент t. */
export function makePoser(doc, clipName) {
  const anim = doc.getRoot().listAnimations().find((a) => a.getName() === clipName)
  const tr = new Map(); let dur = 0
  if (anim) for (const c of anim.listChannels()) {
    const s = c.getSampler(), n = c.getTargetNode(); if (!n) continue
    if (!tr.has(n)) tr.set(n, {})
    tr.get(n)[c.getTargetPath()] = { t: s.getInput().getArray(), o: s.getOutput(), step: s.getInterpolation() === 'STEP' }
    dur = Math.max(dur, s.getInput().getMax([])[0])
  }
  const sample = (k, t, q) => { const T = k.t; let i = 0; while (i < T.length - 1 && T[i + 1] <= t) i++; const a = k.o.getElement(i, []); if (i >= T.length - 1 || k.step) return a; const b = k.o.getElement(i + 1, []); const f = Math.max(0, (t - T[i]) / (T[i + 1] - T[i])); return q ? slerp(a, b, f) : a.map((x, j) => x + (b[j] - x) * f) }
  const pose = (t) => {
    const out = new Map()
    const walk = (n, P, Q) => {
      const k = tr.get(n) ?? {}
      const p = k.translation && t != null ? sample(k.translation, t) : n.getTranslation()
      const q = k.rotation && t != null ? sample(k.rotation, t, true) : n.getRotation()
      const wp = add(P, qrot(Q, p)), wq = qnorm(qmul(Q, q)); out.set(n.getName(), { p: wp, q: wq })
      n.listChildren().forEach((c) => walk(c, wp, wq))
    }
    doc.getRoot().listScenes()[0].listChildren().forEach((n) => walk(n, [0, 0, 0], [0, 0, 0, 1]))
    return out
  }
  return { pose, dur }
}

/** Все треугольники узла в мировых координатах: [{p,n,uv}×3]. */
export function tris(node) {
  const out = []; const M = node.getWorldMatrix(); const q = node.getWorldRotation()
  for (const pr of node.getMesh().listPrimitives()) {
    const P = pr.getAttribute('POSITION'), N = pr.getAttribute('NORMAL'), U = pr.getAttribute('TEXCOORD_0'), I = pr.getIndices()?.getArray() ?? [...Array(P.getCount()).keys()]
    const V = (i) => { const p = P.getElement(i, []); return { p: [0, 1, 2].map((k) => M[k] * p[0] + M[4 + k] * p[1] + M[8 + k] * p[2] + M[12 + k]), n: N ? norm(qrot(q, N.getElement(i, []))) : [0, 1, 0], u: U ? U.getElement(i, []) : [0, 0] } }
    for (let i = 0; i < I.length; i += 3) out.push([V(I[i]), V(I[i + 1]), V(I[i + 2])])
  }
  return out
}
const lerpV = (a, b, t) => ({ p: a.p.map((x, i) => x + (b.p[i] - x) * t), n: norm(a.n.map((x, i) => x + (b.n[i] - x) * t)), u: a.u.map((x, i) => x + (b.u[i] - x) * t) })
/** Отсечение списка треугольников плоскостью: оставляем f(v) >= 0. */
export function clip(list, f) {
  const out = []
  for (const t of list) {
    const d = t.map((v) => f(v.p)); const poly = []
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (d[i] >= 0) poly.push(t[i]); if ((d[i] >= 0) !== (d[j] >= 0)) poly.push(lerpV(t[i], t[j], d[i] / (d[i] - d[j]))) }
    for (let i = 2; i < poly.length; i++) out.push([poly[0], poly[i - 1], poly[i]])
  }
  return out
}
/** Собирает примитив из треугольников со сшивкой вершин. */
export function toPrim(doc, list, mat) {
  const buf = doc.getRoot().listBuffers()[0] ?? doc.createBuffer(); const map = new Map(), P = [], N = [], U = [], I = []
  for (const t of list) for (const v of t) { const k = [...v.p.map((x) => x.toFixed(4)), ...v.n.map((x) => x.toFixed(2)), ...v.u.map((x) => x.toFixed(4))].join(); let i = map.get(k); if (i == null) { map.set(k, i = map.size); P.push(...v.p); N.push(...v.n); U.push(...v.u) } I.push(i) }
  const a = (arr, type) => doc.createAccessor().setArray(arr).setType(type).setBuffer(buf)
  return doc.createPrimitive().setAttribute('POSITION', a(new Float32Array(P), 'VEC3')).setAttribute('NORMAL', a(new Float32Array(N), 'VEC3')).setAttribute('TEXCOORD_0', a(new Float32Array(U), 'VEC2')).setIndices(a(new Uint32Array(I), 'SCALAR')).setMaterial(mat)
}
