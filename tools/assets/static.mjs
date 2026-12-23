// Статика: модули трубы (станция, коридор), мебель клуба, пропсы, сферы, робот.
// Модули труб экспортируются в «прямых» координатах: ось = +Z, радиус стенки = 6 м.
import fs from 'node:fs'; import { Document } from '@gltf-transform/core'; import { copyToDocument, simplify, weld, mergeDocuments } from '@gltf-transform/functions'; import { MeshoptSimplifier } from 'meshoptimizer'
import { io, tris, clip, toPrim, norm } from './lib.mjs'
const RAD = 6
const box = (l, b) => { for (let k = 0; k < 3; k++) { l = clip(l, (p) => p[k] - b[0][k]); l = clip(l, (p) => b[1][k] - p[k]) } return l }
/** Перевод сечения (a,b) в круг радиуса RAD; depth — во сколько раз сжать выступы. */
function roundify(list, scale, depth, maxOut) {
  const N = 120, pr = Array(N).fill(0), ang = (p) => Math.atan2(p[1], p[0]), bin = (a) => (a + Math.PI) / (2 * Math.PI) * N
  list = list.filter((t) => { const c = [0, 1].map((k) => (t[0].p[k] + t[1].p[k] + t[2].p[k]) / 3), r = Math.hypot(...c), n = [0, 1].map((k) => t[0].n[k] + t[1].n[k] + t[2].n[k]); return (n[0] * c[0] + n[1] * c[1]) / r / 3 < 0.35 })
  for (const t of list) { const c = [0, 1].map((k) => (t[0].p[k] + t[1].p[k] + t[2].p[k]) / 3); const r = Math.hypot(...c); if ((t[0].n[0] * c[0] + t[0].n[1] * c[1]) / r > -0.6) continue; // рисуем стенку в бины вдоль рёбер
    for (let e = 0; e < 3; e++) for (let s = 0; s <= 24; s++) { const a = t[e].p, b = t[(e + 1) % 3].p, x = a[0] + (b[0] - a[0]) * s / 24, y = a[1] + (b[1] - a[1]) * s / 24, i = Math.floor(bin(Math.atan2(y, x))) % N; pr[i] = Math.max(pr[i], Math.hypot(x, y)) } }
  for (let i = 0; i < N; i++) if (!pr[i]) pr[i] = pr[(i + N - 1) % N]
  const R0 = (a) => { const f = bin(a) - 0.5, i = Math.floor(f), t = f - i, g = (j) => pr[((j % N) + N) % N]; return g(i) * (1 - t) + g(i + 1) * t }
  return list.map((t) => t.map((v) => { const a = ang(v.p), r = Math.hypot(v.p[0], v.p[1]); const d = Math.max(-0.05, Math.min(maxOut, (R0(a) - r) * scale * depth)); const q = RAD - d; return { p: [Math.cos(a) * q, Math.sin(a) * q, v.p[2] * scale], n: v.n, u: v.u } }))
}
/** Делит длинные рёбра, чтобы плоские полы плавно легли на окружность. */
function subdivide(list, L) {
  const out = [], mid = (a, b) => ({ p: a.p.map((x, i) => (x + b.p[i]) / 2), n: norm(a.n.map((x, i) => x + b.n[i])), u: a.u.map((x, i) => (x + b.u[i]) / 2) }), d = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1])
  const st = [...list]; while (st.length) { const t = st.pop(), e = [d(t[0], t[1]), d(t[1], t[2]), d(t[2], t[0])], k = e.indexOf(Math.max(...e)); if (e[k] <= L) { out.push(t); continue } const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], m = mid(a, b); const x = [a, m, c], y = [m, b, c]; x.m = y.m = t.m; st.push(x, y) }
  return out
}
const emit = (src, dst, groups) => { // groups: [name, tris, материал из src]
  const map = copyToDocument(dst, src, [...new Set(groups.map((g) => g[2]))]); const scene = dst.getRoot().listScenes()[0] ?? dst.createScene()
  const by = new Map(); for (const [n, l, m] of groups) { if (!l.length) continue; if (!by.has(n)) by.set(n, new Map()); const g = by.get(n); g.set(m, [...(g.get(m) ?? []), ...l]) }
  for (const [n, g] of by) { const mesh = dst.createMesh(n); for (const [m, l] of g) mesh.addPrimitive(toPrim(dst, l, map.get(m))); scene.addChild(dst.createNode(n).setMesh(mesh)) }
}
const bounds = (l) => { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (const t of l) for (const v of t) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], v.p[k]); b[k] = Math.max(b[k], v.p[k]) } return [a, b] }
const xf = (l, f, fn = (n) => n) => l.map((t) => t.map((v) => ({ p: f(v.p), n: norm(fn(v.n)), u: v.u })))
/** Ставит объект на пол в начало координат, высота = h (или масштаб s). */
const ground = (l, h, s) => { const [a, b] = bounds(l); const k = s ?? h / (b[1] - a[1]); return xf(l, (p) => [(p[0] - (a[0] + b[0]) / 2) * k, (p[1] - a[1]) * k, (p[2] - (a[2] + b[2]) / 2) * k]) }
const nodes = (d) => d.getRoot().listNodes().filter((n) => n.getMesh()), matOf = (n) => n.getMesh().listPrimitives()[0].getMaterial()
const simp = (ratio, error) => simplify({ simplifier: MeshoptSimplifier, ratio, error })
export async function buildStatic(raw, O, compress, size) {
  await MeshoptSimplifier.ready; const only = (process.env.ONLY ?? '').split(',').filter(Boolean), want = (n) => !only.length || only.includes(n)
  if (want('station')) {
    const src = await io.read(raw('Space_Station')), dst = new Document(); dst.createBuffer(); const g = [], cz = 360, cy = 36, k = RAD / 37
    let all = []; for (const n of nodes(src)) { const l = box(tris(n), [[-144, -5, 310], [-72, 80, 410]]); for (const t of l) all.push(Object.assign(t, { m: matOf(n) })) }
    const st = all.map((t) => Object.assign(xf([t], (p) => [p[2] - cz, p[1] - cy, p[0] + 144], (n) => [n[2], n[1], n[0]])[0], { m: t.m })).map((t) => Object.assign([t[0], t[2], t[1]], { m: t.m }))
    const mats = [...new Set(st.map((t) => t.m))]; const full = roundifyByMat(st, mats, k, 0.36, 0.34)
    for (const [m, l] of full) { let cut = []; for (let z = 0; z < 12; z += 2) { let s = clip(l, (p) => p[2] - z); s = clip(s, (p) => z + 2 - p[2]); cut.push(...s) } g.push(['station', cut, m]) }
    emit(src, dst, g)
    // Внешняя станция для космоса: вся модель, упрощённая
    const ext = []; for (const n of nodes(src)) ext.push(['exterior', xf(tris(n).filter((t) => t[0].p[2] > -40), (p) => [(p[0] + 72) / 36, (p[1] - 36) / 36, (p[2] - 180) / 36]), matOf(n)]); 
    const d2 = new Document(); d2.createBuffer(); emit(src, d2, ext.filter((e) => /^lambert(2|3|4|8|6)SG/.test(e[2].getName()))); await d2.transform(weld(), simp(0.12, 0.02)); await compress(d2, 512); await io.write(`${O}/exterior.glb`, d2); size('exterior')
    await dst.transform(weld()); await compress(dst, 1024); await io.write(`${O}/station.glb`, dst); size('station')
  }
  if (want('hallway')) {
    const src = await io.read(raw('Sci-fi_Hallway')), N = nodes(src); const T = N.map(tris)
    // окружность оси: по длинной полосе пола (узел 2), МНК
    let S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], R = [0, 0, 0]; for (const t of T[8]) for (const { p } of t) { const r = [p[0], p[2], 1], q = p[0] ** 2 + p[2] ** 2; for (let i = 0; i < 3; i++) { R[i] += r[i] * q; for (let j = 0; j < 3; j++) S[i][j] += r[i] * r[j] } }
    // Концевые фланцы дают нормали торцов: центр поворота = пересечение их плоскостей
    const ends = [[], []]; for (const t of T[8]) for (const v of t) ends[v.p[0] < 0 ? 0 : 1].push(v.p)
    const fit = ends.map((ps) => { const c = [0, 2].map((k) => (Math.min(...ps.map((p) => p[k])) + Math.max(...ps.map((p) => p[k]))) / 2); let a = 0, b = 0, d = 0; for (const p of ps) { const x = p[0] - c[0], z = p[2] - c[1]; a += x * x; b += x * z; d += z * z } const th = 0.5 * Math.atan2(2 * b, a - d); return { c, u: [Math.cos(th), Math.sin(th)] } })
    const [A, B] = fit, D = A.u[0] * B.u[1] - A.u[1] * B.u[0], w = [B.c[0] - A.c[0], B.c[1] - A.c[1]], s = (w[0] * B.u[1] - w[1] * B.u[0]) / D; const C = [A.c[0] + A.u[0] * s, A.c[1] + A.u[1] * s], Rc = (Math.hypot(A.c[0] - C[0], A.c[1] - C[1]) + Math.hypot(B.c[0] - C[0], B.c[1] - C[1])) / 2
    const mid = Math.atan2((A.c[1] + B.c[1]) / 2 - C[1], (A.c[0] + B.c[0]) / 2 - C[0]), da = (p) => { let a = Math.atan2(p[2] - C[1], p[0] - C[0]) - mid; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a }
    const a0 = Math.min(da([A.c[0], 0, A.c[1]]), da([B.c[0], 0, B.c[1]])); console.log('hallway: R оси', Rc.toFixed(3), 'дуга', (-2 * a0).toFixed(3), 'длина/радиус', (-2 * a0 * Rc / 0.115).toFixed(1))
    const g = [], K = RAD / 0.112
    let l = T.flatMap((t, i) => (i === 8 ? [] : xfa(t))); function xfa(t) { return t.map((tr) => { const q = tr.map((v) => { const a = da(v.p), r = Math.hypot(v.p[0] - C[0], v.p[2] - C[1]), th = a + mid, er = [Math.cos(th), Math.sin(th)], et = [-er[1], er[0]]; return { p: [r - Rc, v.p[1], (a - a0) * Rc], n: [v.n[0] * er[0] + v.n[2] * er[1], v.n[1], v.n[0] * et[0] + v.n[2] * et[1]], u: v.u } }); return q }) }
    const [b0, b1] = bounds(l); console.log('hallway straight', b0, b1)
    l = roundify(subdivide(l, 0.018), K, 0.5, 0.35); const d2 = new Document(); d2.createBuffer(); const m = matOf(N[0]); emit(src, d2, [['hallway', l, m]]); await d2.transform(weld(), simp(0.22, 0.0015)); 
    await compress(d2, 2048); await io.write(`${O}/hallway.glb`, d2); size('hallway'); console.log(bounds(l))
  }
  if (want('club')) {
    const src = await io.read(raw('NightClub')), dst = new Document(); dst.createBuffer(); const N = nodes(src), f = (r) => N.filter((n) => r.test(n.getName())), g = []
    const one = (name, r, h, s, sel) => { for (const n of [f(r)[0]]) { let l = tris(n); if (sel) l = l.filter((t) => sel(t[0].p)); g.push([name, ground(l, h, s), matOf(n)]) } }
    one('armchair', /^SM_Sci-fi_Armchair_/, 0, 1.15); one('table', /^SM_Sci-fi_Table_/, 0, 1.15); one('stool', /^SM_Sci-fi_Stool_/, 0, 1.15, (p) => p[0] < -2.0)
    one('bar', /^SM_BarCounter/, 0, 1.15); one('light2', /^SM_Sci-fi_Light_M/, 0, 1); one('light02', /^SM_Sci-fi_Light_02/, 0, 1)
    one('shelf', /^SM_Sci-fi_shelf/, 0, 1.15); one('window', /^SM_WallWindow/, 0, 1)
    f(/^Cube\.00[16]_M_Sci-fi_Light_02/).forEach((n, i) => { const all = tris(n), p = tris(f(new RegExp(`^Cube\\.00${i ? 1 : 6}_M_Poster`))[0]); const nm = 'poster' + i, id = n.getName().slice(0, 8), pn = f(new RegExp('^' + id.replace('.', '\\.') + '_M_Poster'))[0], pl = tris(pn); const [a, b] = bounds(all), c = [0, 1, 2].map((k) => (a[k] + b[k]) / 2); const side = b[0] - a[0] < 0.2; const F = (p) => { const q = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; return side ? [-q[2], q[1], q[0]] : [-q[0], q[1], -q[2]] }; const G = (n) => side ? [-n[2], n[1], n[0]] : [-n[0], n[1], -n[2]]; g.push([nm, xf(all, F, G), matOf(n)], [nm, xf(pl, F, G), matOf(pn)]) })
    const btl = f(/^Cylinder\.(004|039|067|078|008|005|018)_M_(BottleGlass|Liquid)/); btl.slice(0, 5).forEach((n, i) => g.push(['bottle' + i, ground(tris(n), 0, 1.6), matOf(n)]))
    emit(src, dst, g); await dst.transform(weld(), simp(0.45, 0.004)); await compress(dst, 1024); await io.write(`${O}/club.glb`, dst); size('club'); for (const n of dst.getRoot().listNodes()) console.log('  ', n.getName(), n.getMesh()?.listPrimitives().map((p) => p.getIndices().getCount() / 3 + ':' + p.getMaterial().getName()).join())
  }
  for (const [pre, out, h] of [['Sci-_Fi_Props', 'props', 1.7], ['Sci-_Fi_Sphere', 'spheres', 0]]) if (want(out)) {
    const src = await io.read(raw(pre)), dst = new Document(); dst.createBuffer(); const g = []
    nodes(src).forEach((n, i) => { let l = tris(n); if (h) l = ground(l, h); else { const [a, b] = bounds(l), c = [0, 1, 2].map((k) => (a[k] + b[k]) / 2), k = 2 / (b[1] - a[1]); l = xf(l, (p) => p.map((x, j) => (x - c[j]) * k)) } g.push([out + i, l, matOf(n)]) })
    emit(src, dst, g); await dst.transform(weld(), simp(0.5, 0.002)); await compress(dst, 1024); await io.write(`${O}/${out}.glb`, dst); size(out)
  }
  if (want('robot')) { const src = await io.read(raw('Robot')); await compress(src, 1024); await io.write(`${O}/robot.glb`, src); size('robot') }
}
function roundifyByMat(st, mats, k, depth, maxOut) { // профиль считается по всей секции, треугольники возвращаются по материалам
  const fine = subdivide(st, 5).map((t) => { const q = t.map((v) => ({ ...v, u: [...v.u] })); q.m = t.m; return q }), key = new Map(); fine.forEach((t) => key.set(t[0].u, t.m)); const res = roundify(fine, k, depth, maxOut); const by = new Map(mats.map((m) => [m, []])); for (const t of res) by.get(key.get(t[0].u)).push(t); return by
}
