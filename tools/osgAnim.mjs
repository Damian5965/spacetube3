// Восстанавливает анимации из сырых данных Sketchfab (file.osgjs + animations/*.bin),
// когда загрузчик моделей не положил их в GLB.
import fs from 'node:fs';
import path from 'node:path';

const PI = Math.PI;

function varint(buf, off, n) {
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0, s = 0, c;
    do { c = buf[off++]; v |= (c & 127) << s; s += 7; } while (c & 128);
    out[i] = v >>> 0;
  }
  return out;
}

const TYPES = { Float32Array: [4, 'readFloatLE'], Uint16Array: [2, 'readUInt16LE'], Uint8Array: [1, 'readUInt8'], Int16Array: [2, 'readInt16LE'], Uint32Array: [4, 'readUInt32LE'] };

function readArray(spec, files) {
  const [type, a] = Object.entries(spec.Array)[0];
  const n = a.Size * spec.ItemSize;
  const buf = files(a.File);
  if (a.Encoding === 'varint') return varint(buf, a.Offset, n);
  const [bytes, fn] = TYPES[type];
  return Array.from({ length: n }, (_, i) => buf[fn](a.Offset + i * bytes));
}

export function mulQuat(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

// Упакованные каналы: структура массивов (x…, y…, z…), всё хранится дельтами от начального значения.
export function decodePackedVec3(raw, u) {
  const n = raw.length / 3, out = [[u.ox, u.oy, u.oz]];
  const b = [u.bx, u.by, u.bz], h = [u.hx, u.hy, u.hz];
  for (let i = 0; i < n; i++) out.push(out[i].map((v, k) => v + b[k] + raw[k * n + i] * h[k]));
  return out;
}

export function decodePackedQuat(raw, u) {
  const n = raw.length / 3, step = PI / (u.nphi - 1), ce = Math.cos((u.epsilon * PI) / 180);
  const out = [[u.ox, u.oy, u.oz, u.ow]];
  for (let i = 0; i < n; i++) {
    const phi = raw[i] * step, p2 = phi + step / 2;
    const c = (ce - Math.cos(phi) * Math.cos(p2)) / Math.max(1e-5, Math.sin(phi) * Math.sin(p2));
    const nTheta = Math.ceil(PI / Math.max(1e-5, Math.acos(Math.max(-1, Math.min(1, c)))));
    const theta = (raw[n + i] * 2 * PI) / nTheta, w = (raw[2 * n + i] * PI) / 65535, s = Math.sin(w);
    const q = mulQuat(out[i], [s * Math.sin(phi) * Math.cos(theta), s * Math.sin(phi) * Math.sin(theta), s * Math.cos(phi), Math.cos(w)]);
    const l = Math.hypot(...q);
    out.push(q.map((v) => v / l));
  }
  return out;
}

const PATHS = { translate: 'translation', rotate: 'rotation', scale: 'scale' };

function decodeChannel(type, c, files) {
  const target = PATHS[c.Name];
  if (!target || !c.KeyFrames?.Key) return null;
  const raw = readArray(c.KeyFrames.Key, files);
  let times = readArray(c.KeyFrames.Time, files), values;
  if (type.includes('Packed')) {
    const u = Object.fromEntries((c.UserDataContainer?.Values || []).map((v) => [v.Name, +v.Value]));
    values = target === 'rotation' ? decodePackedQuat(raw, u) : decodePackedVec3(raw, u);
    let t = u.ot || 0;
    times = [t, ...times.map((d) => (t += d))];
  } else {
    const k = c.KeyFrames.Key.ItemSize;
    values = times.map((_, i) => raw.slice(i * k, i * k + k));
  }
  const T = [], V = [];
  times.forEach((t, i) => { // glTF требует строго возрастающее время
    if (T.length && t - T[T.length - 1] < 1e-4) return;
    T.push(t); V.push(values[i]);
  });
  if (!V.flat().every(Number.isFinite)) return null;
  return { node: c.TargetName, target, times: T, values: V };
}

export function readOsgAnimations(dir) {
  const scene = path.join(dir, 'file.osgjs');
  if (!fs.existsSync(scene)) return [];
  const cache = {};
  const files = (name) => {
    const base = path.basename(name).replace(/\.gz$/, '').replace(/\.binz$/, '.bin');
    return (cache[base] ??= fs.readFileSync([path.join(dir, 'animations', base), path.join(dir, base)].find((p) => fs.existsSync(p)) ?? base));
  };
  const managers = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (o['osgAnimation.BasicAnimationManager']) managers.push(o['osgAnimation.BasicAnimationManager']);
    Object.values(o).forEach(walk);
  })(JSON.parse(fs.readFileSync(scene, 'utf8')));
  const out = [];
  for (const m of managers) for (const { 'osgAnimation.Animation': a } of m.Animations || []) {
    if (!a) continue;
    const channels = [];
    for (const c of a.Channels || []) {
      const [type, body] = Object.entries(c)[0];
      try { const d = decodeChannel(type, body, files); if (d) channels.push(d); }
      catch (e) { console.warn(`[osg] ${a.Name}/${body.TargetName}: ${e.message}`); }
    }
    if (channels.length) out.push({ name: a.Name, channels });
  }
  return out;
}

/** Добавляет в документ gltf-transform клипы, цели которых нашлись по именам узлов. */
export function addOsgAnimations(doc, clips) {
  const root = doc.getRoot(), buffer = root.listBuffers()[0] || doc.createBuffer();
  const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
  let added = 0;
  for (const clip of clips) {
    const anim = doc.createAnimation(clip.name);
    for (const c of clip.channels) {
      const node = nodes.get(c.node);
      if (!node) continue;
      const input = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(c.times)).setBuffer(buffer);
      const output = doc.createAccessor().setType(c.target === 'rotation' ? 'VEC4' : 'VEC3').setArray(new Float32Array(c.values.flat())).setBuffer(buffer);
      const s = doc.createAnimationSampler().setInput(input).setOutput(output).setInterpolation('LINEAR');
      anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(c.target).setSampler(s));
    }
    if (anim.listChannels().length) added++; else anim.dispose();
  }
  return added;
}
