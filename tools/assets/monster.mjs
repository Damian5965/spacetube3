// Монстр: родной клип Take 001 режем на idle / reveal / scream, шаг ног ретаргетим с UAL.
import { io, sub, len, qmul, qinv, qnorm, qbetween, makePoser } from './lib.mjs'
import { simplify, weld } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer'
export async function buildMonster(src, ual, out, compress) {
  const doc = await io.read(src), A = await io.read(ual), root = doc.getRoot(), buf = root.listBuffers()[0]
  const take = root.listAnimations()[0], ps0 = makePoser(doc, 'Take 001')
  const node = (r) => root.listNodes().find((n) => n.getName().startsWith(r)); const nm = (r) => node(r).getName()
  const isLeg = (n) => /CATRig[RL]Leg/.test(n)
  for (const [name, a, b] of [['idle', 0, 8.1], ['reveal', 8.25, 9.15], ['scream', 9.15, 10.3]]) {
    const an = doc.createAnimation(name)
    for (const c of take.listChannels()) {
      const s = c.getSampler(), I = s.getInput().getArray(), O = s.getOutput(), t = [], o = []
      const ks = []; for (let i = 0; i < I.length; i++) if (I[i] >= a - 1e-3 && I[i] <= b + 1e-3) ks.push(i); if (!ks.length) { let i = 0; while (i < I.length - 1 && I[i + 1] <= a) i++; ks.push(i) }
      const step = I.length > 100 ? 2 : 1; ks.filter((_, i) => i % step === 0 || i === ks.length - 1).forEach((i) => { t.push(Math.max(0, I[i] - a)); o.push(...O.getElement(i, [])) })
      const ns = doc.createAnimationSampler().setInput(doc.createAccessor().setType('SCALAR').setArray(new Float32Array(t)).setBuffer(buf)).setOutput(doc.createAccessor().setType(O.getType()).setArray(new Float32Array(o)).setBuffer(buf))
      an.addSampler(ns).addChannel(doc.createAnimationChannel().setTargetNode(c.getTargetNode()).setTargetPath(c.getTargetPath()).setSampler(ns))
    }
  }
  const rest = makePoser(A, '').pose(null), base = ps0.pose(0), hub = nm('CATRigHub001')
  const M = []; for (const [s, d] of [['R', '.R'], ['L', '.L']]) M.push([nm(`CATRig${s}Leg1`), 'DEF-thigh' + d, 'DEF-shin' + d, nm(`CATRig${s}Leg2`), hub], [nm(`CATRig${s}Leg2`), 'DEF-shin' + d, 'DEF-foot' + d, nm(`CATRig${s}LegAnkle`), nm(`CATRig${s}Leg1`)], [nm(`CATRig${s}LegAnkle`), 'DEF-foot' + d, null, null, nm(`CATRig${s}Leg2`)])
  const L = (P, a, b) => len(sub(P.get(b).p, P.get(a).p)); const k = (L(base, M[0][0], M[1][0]) + L(base, M[1][0], M[2][0])) / (L(rest, 'DEF-thigh.R', 'DEF-shin.R') + L(rest, 'DEF-shin.R', 'DEF-foot.R'))
  const ankle = base.get(M[2][0]).p[1]
  for (const [srcName, name] of [['Walk_Loop', 'legsWalk'], ['Jog_Fwd_Loop', 'legsRun']]) {
    const ps = makePoser(A, srcName), F = Math.round(ps.dur * 30) + 1, T = new Float32Array(F), R = M.map(() => new Float32Array(F * 4)), H = new Float32Array(F * 3)
    for (let f = 0; f < F; f++) {
      T[f] = f * ps.dur / (F - 1); const P = ps.pose(T[f]), Q = { [hub]: base.get(hub).q }
      M.forEach(([t, s, s2, t2, par], i) => { const al = s2 ? qbetween(sub(base.get(t2).p, base.get(t).p), sub(rest.get(s2).p, rest.get(s).p)) : [0, 0, 0, 1]; Q[t] = qnorm(qmul(qmul(qmul(P.get(s).q, qinv(rest.get(s).q)), al), base.get(t).q)); let l = qmul(qinv(Q[par]), Q[t]); if (f && l.reduce((a, x, j) => a + x * R[i][f * 4 - 4 + j], 0) < 0) l = l.map((x) => -x); R[i].set(l, f * 4) })
      const h = P.get('DEF-hips').p; H.set([h[0] * k, (h[1] - 0.1) * k + ankle - 1, base.get(hub).p[2]], f * 3)
    }
    const an = doc.createAnimation(name), inp = doc.createAccessor().setType('SCALAR').setArray(T).setBuffer(buf)
    const ch = (n, path, arr, type) => { const s = doc.createAnimationSampler().setInput(inp).setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buf)); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node(n)).setTargetPath(path).setSampler(s)) }
    ch(hub, 'translation', H, 'VEC3'); M.forEach((m, i) => ch(m[0], 'rotation', R[i], 'VEC4'))
  }
  take.dispose(); await MeshoptSimplifier.ready
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.42, error: 0.004 }))
  await compress(doc, 1024); await io.write(out, doc)
}
