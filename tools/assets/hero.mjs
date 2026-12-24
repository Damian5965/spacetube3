// Герой без скелета: строим гуманоидный риг, веса и ретаргетим CC0-клипы Quaternius UAL
// (это та же библиотека анимаций, на которой работает ActionForge).
import { io, sub, add, mul, dot, len, norm, qmul, qinv, qnorm, qbetween, qrot, makePoser } from './lib.mjs'
const S = 1.75 / 6
const J = {
  hips: [null, [0, 3.15, -0.02]], spine1: ['hips', [0, 3.5, 0]], spine2: ['spine1', [0, 3.9, 0.03]], chest: ['spine2', [0, 4.3, -0.02]],
  neck: ['chest', [0.01, 4.82, -0.1]], head: ['neck', [0.02, 5.06, -0.06]],
  clavL: ['chest', [0.12, 4.6, -0.08]], armL: ['clavL', [0.55, 4.40, -0.17]], foreL: ['armL', [0.9, 4.08, -0.23]], handL: ['foreL', [1.33, 3.68, -0.12]],
  clavR: ['chest', [-0.1, 4.6, -0.08]], armR: ['clavR', [-0.53, 4.39, -0.14]], foreR: ['armR', [-0.88, 4.09, -0.1]], handR: ['foreR', [-1.2, 3.77, 0.24]],
  thighL: ['hips', [0.3, 3.1, 0.03]], shinL: ['thighL', [0.38, 2.08, 0.0]], footL: ['shinL', [0.43, 0.74, -0.31]], toeL: ['footL', [0.42, 0.22, -0.08]],
  thighR: ['hips', [-0.3, 3.1, 0.0]], shinR: ['thighR', [-0.4, 2.08, -0.24]], footR: ['shinR', [-0.39, 0.98, -0.93]], toeR: ['footR', [-0.38, 0.42, -0.9]],
}
const names = Object.keys(J), idx = Object.fromEntries(names.map((n, i) => [n, i]))
// Концы костей и радиусы капсул для весов
const END = { hips: [0, 3.5, 0], head: [0, 5.8, 0], handL: [1.65, 3.33, -0.03], handR: [-1.52, 3.48, 0.55], toeL: [0.42, 0.06, 0.08], toeR: [-0.38, 0.2, -0.86], chest: [0, 4.75, -0.06] }
const NEXT = { spine1: 'spine2', spine2: 'chest', neck: 'head', clavL: 'armL', armL: 'foreL', foreL: 'handL', clavR: 'armR', armR: 'foreR', foreR: 'handR', thighL: 'shinL', shinL: 'footL', footL: 'toeL', thighR: 'shinR', shinR: 'footR', footR: 'toeR' }
const RAD = { hips: 0.36, spine1: 0.33, spine2: 0.33, chest: 0.4, neck: 0.12, head: 0.4, clavL: 0.12, clavR: 0.12, armL: 0.14, armR: 0.14, foreL: 0.13, foreR: 0.13, handL: 0.14, handR: 0.14, thighL: 0.24, thighR: 0.24, shinL: 0.18, shinR: 0.18, footL: 0.2, footR: 0.2, toeL: 0.12, toeR: 0.12 }
const pos = (n) => J[n][1], end = (n) => END[n] ?? pos(NEXT[n])
const segD = (p, a, b) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab))); return len(sub(p, add(a, mul(ab, t)))) }
const FILTER = {
  torso: ['hips', 'spine1', 'spine2', 'chest', 'neck', 'clavL', 'clavR', 'armL', 'armR', 'thighL', 'thighR'],
}
function weights(p, allow, sigma = 0.045) {
  let c = []
  for (const n of allow) {
    if (/L$/.test(n) && p[0] < -0.03) continue; if (/R$/.test(n) && p[0] > 0.03) continue
    c.push([n, segD(p, pos(n), end(n)) - RAD[n]])
  }
  c.sort((a, b) => a[1] - b[1]); const d0 = c[0][1]; c = c.slice(0, 4).map(([n, d]) => [n, Math.exp(-(d - d0) / sigma)]).filter((x) => x[1] > 0.03)
  const s = c.reduce((a, x) => a + x[1], 0); return c.map(([n, w]) => [n, w / s])
}
function components(P, I) {
  const map = new Map(), id = [], v = []; for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); const k = v.map((x) => x.toFixed(4)).join(); if (!map.has(k)) map.set(k, map.size); id.push(map.get(k)) }
  const f = [...Array(map.size).keys()], F = (x) => { while (f[x] !== x) x = f[x] = f[f[x]]; return x }
  for (let i = 0; i < I.length; i += 3) { f[F(id[I[i]])] = F(id[I[i + 1]]); f[F(id[I[i + 1]])] = F(id[I[i + 2]]) }
  const g = new Map(); id.forEach((k, i) => { const r = F(k); if (!g.has(r)) g.set(r, []); g.get(r).push(i) }); return [...g.values()]
}
export async function buildHero(src, ual, out, compress) {
  const doc = await io.read(src), root = doc.getRoot(), A = await io.read(ual), buf = root.listBuffers()[0], scene = root.listScenes()[0]
  const bones = names.map((n) => doc.createNode(n)); const rig = doc.createNode('rig'); scene.addChild(rig)
  names.forEach((n, i) => { const [par, p] = J[n]; const b = bones[i]; const q = par ? sub(p, pos(par)) : p; b.setTranslation(mul(q, S)); (par ? bones[idx[par]] : rig).addChild(b) })
  const ib = new Float32Array(names.length * 16); names.forEach((n, i) => { ib.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...mul(pos(n), -S), 1], i * 16) })
  const skin = doc.createSkin('hero').setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ib).setBuffer(buf)); bones.forEach((b) => skin.addJoint(b))
  const soles = []
  const muzz = { L: [], R: [] }
  for (const n of root.listNodes()) {
    const m = n.getMesh(); if (!m) continue; const name = n.getName()
    if (name.startsWith('Cell')) { n.dispose(); continue }
    n.setSkin(skin); const p = m.listPrimitives()[0], P = p.getAttribute('POSITION'), N = P.getCount(), Ji = new Uint8Array(N * 4), W = new Float32Array(N * 4), v = []
    for (const comp of components(P, p.getIndices().getArray())) {
      const mn = [9, 9, 9], mx = [-9, -9, -9]; for (const i of comp) { P.getElement(i, v); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]) } }
      const c = mn.map((x, k) => (x + mx[k]) / 2), sd = c[0] > 0 ? 'L' : 'R'; let rigid = null, allow = FILTER.torso, sigma
      if (name.startsWith('Gun')) { rigid = [['hand' + sd, 1]]; for (const i of comp) muzz[sd].push(P.getElement(i, [])) }
      else if (name.includes('Flying')) rigid = [['chest', 1]]
      else if (name.startsWith('fvx')) rigid = [[c[1] > 5 ? 'head' : 'chest', 1]]
      else if (name.startsWith('Sci-fi_Armor')) {
        if (c[1] > 4.85) rigid = [['head', 1]]
        else if (Math.abs(c[0]) > 0.4 && c[1] > 4.4) rigid = [['arm' + sd, 0.55], ['clav' + sd, 0.25], ['chest', 0.2]]
        else if (Math.abs(c[0]) > 0.6) rigid = [['arm' + sd, 0.55], ['fore' + sd, 0.45]]
        else if (c[1] < 2.4) rigid = [['thigh' + sd, 0.5], ['shin' + sd, 0.5]]
        else if (c[1] < 3.4) { allow = ['hips', 'thigh' + sd] } else allow = ['spine1', 'spine2', 'chest', 'neck']
      } else { // Body
        if (Math.abs(c[0]) > 1.15) allow = ['fore' + sd, 'hand' + sd]
        else if (Math.abs(c[0]) > 0.45 && c[1] > 3.5) allow = ['clav' + sd, 'arm' + sd, 'fore' + sd, 'hand' + sd, 'chest'].slice(0, c[0] > 0 ? 5 : 5)
        else if (mx[1] < 1.25) { allow = ['shin' + sd, 'foot' + sd, 'toe' + sd]; sigma = 0.03 }
        else if (mx[1] < 2.4 && mn[1] > 1.8) rigid = [['thigh' + sd, 0.5], ['shin' + sd, 0.5]]
        else if (mn[1] < 1 && mx[1] > 3) allow = ['hips', 'spine1', 'spine2', 'thighL', 'thighR', 'shinL', 'shinR']
        else if (mn[1] > 4.6) allow = ['chest', 'neck', 'head']
      }
      for (const i of comp) { P.getElement(i, v); const w = rigid ?? weights(v, allow, sigma); w.forEach(([b, x], k) => { Ji[i * 4 + k] = idx[b]; W[i * 4 + k] = x }); if (!rigid && mx[1] < 1.25) soles.push([v.slice(), w]) }
    }
    const P2 = P.clone(); const arr = Float32Array.from(P.getArray(), (x) => x * S); P2.setArray(arr); p.setAttribute('POSITION', P2)
    p.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(Ji).setBuffer(buf)).setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(W).setBuffer(buf))
  }
  // Дула: крайняя точка ствола; ось ствола — от рукояти к дулу
  for (const sd of 'LR') { const pts = muzz[sd]; const c = mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length); const far = pts.reduce((a, p) => { const s = (sd === 'L' ? p[0] : -p[0]) * 0.6 + p[2]; return s > a[0] ? [s, p] : a }, [-9, null])[1]; console.log('muzzle', sd, far, 'center', c); doc.createNode('muzzle' + sd); const mz = root.listNodes().at(-1); mz.setTranslation(mul(sub(far, pos('hand' + sd)), S)); bones[idx['hand' + sd]].addChild(mz) }
  // --- ретаргет ---
  const MAP = { hips: 'DEF-hips', spine1: 'DEF-spine.001', spine2: 'DEF-spine.002', chest: 'DEF-spine.003', neck: 'DEF-neck', head: 'DEF-head' }
  for (const [s, d] of [['L', '.L'], ['R', '.R']]) Object.assign(MAP, { ['clav' + s]: 'DEF-shoulder' + d, ['arm' + s]: 'DEF-upper_arm' + d, ['fore' + s]: 'DEF-forearm' + d, ['hand' + s]: 'DEF-hand' + d, ['thigh' + s]: 'DEF-thigh' + d, ['shin' + s]: 'DEF-shin' + d, ['foot' + s]: 'DEF-foot' + d, ['toe' + s]: 'DEF-toe' + d })
  const rest = makePoser(A, '').pose(null), AL = {}
  for (const n of names) {
    const nx = NEXT[n]; AL[n] = [0, 0, 0, 1]
    if (/^(arm|fore|thigh|shin)/.test(n)) AL[n] = qbetween(sub(end(n), pos(n)), sub(rest.get(MAP[nx]).p, rest.get(MAP[n]).p))
    if (/^hand/.test(n)) AL[n] = AL['fore' + n.at(-1)]
  }
  const sole = { L: norm([0, -0.45, 0.72]), R: norm([0, -0.92, 0.42]) }; for (const s of 'LR') AL['foot' + s] = AL['toe' + s] = qbetween(sole[s], [0, 0, 1])
  const legH = len(sub(pos('shinL'), pos('thighL'))) + len(sub(pos('footL'), pos('shinL'))), legS = len(sub(rest.get('DEF-shin.L').p, rest.get('DEF-thigh.L').p)) + len(sub(rest.get('DEF-foot.L').p, rest.get('DEF-shin.L').p)); const k = legH * S / legS
  const CLIPS = { Idle_Loop: 'idle', Pistol_Idle_Loop: 'aim', Walk_Loop: 'walk', Jog_Fwd_Loop: 'jog', Sprint_Loop: 'sprint', Jump_Start: 'jumpStart', Jump_Loop: 'jumpLoop', Jump_Land: 'land', Roll: 'roll', Hit_Chest: 'hit', Death01: 'death', Dance_Loop: 'dance', Swim_Idle_Loop: 'float', Sitting_Idle_Loop: 'sit' }
  const FPS = 30; let floor = null
  for (const [srcName, name] of Object.entries(CLIPS)) {
    const ps = makePoser(A, srcName), F = Math.max(2, Math.round(ps.dur * FPS) + 1), T = new Float32Array(F), R = names.map(() => new Float32Array(F * 4)), H = new Float32Array(F * 3); let low = 9
    for (let f = 0; f < F; f++) {
      T[f] = f * ps.dur / (F - 1); const P = ps.pose(T[f]), Q = {}, WP = {}
      names.forEach((n, i) => {
        const s = P.get(MAP[n]), r = rest.get(MAP[n]); Q[n] = qnorm(qmul(qmul(s.q, qinv(r.q)), AL[n])); const par = J[n][0]
        let l = par ? qmul(qinv(Q[par]), Q[n]) : Q[n]; const pr = f ? R[i].slice(f * 4 - 4, f * 4) : null; if (pr && l.reduce((a, x, j) => a + x * pr[j], 0) < 0) l = l.map((x) => -x); R[i].set(l, f * 4)
        if (!par) { const h = mul(s.p, k); H.set(h, f * 3); WP[n] = h } else WP[n] = add(WP[par], qrot(Q[par], mul(sub(pos(n), pos(par)), S)))
      })
      for (const [v, w] of soles) { let y = 0; for (const [b, x] of w) y += x * (WP[b][1] + qrot(Q[b], mul(sub(v, pos(b)), S))[1]); low = Math.min(low, y) }
    }
    if (floor == null) floor = low
    const off = /jump|float|roll/.test(name) ? floor : low; for (let f = 0; f < F; f++) H[f * 3 + 1] -= off
    console.log(name, ps.dur.toFixed(2), 'low', low.toFixed(3))
    const an = doc.createAnimation(name), inp = doc.createAccessor().setType('SCALAR').setArray(T).setBuffer(buf)
    const ch = (node, path, arr, type) => { const s = doc.createAnimationSampler().setInput(inp).setOutput(doc.createAccessor().setType(type).setArray(arr).setBuffer(buf)); an.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s)) }
    ch(bones[0], 'translation', H, 'VEC3'); names.forEach((n, i) => ch(bones[i], 'rotation', R[i], 'VEC4'))
  }
  await compress(doc, 2048); await io.write(out, doc)
}
