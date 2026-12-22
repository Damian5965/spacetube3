// ZIP / GLB / FBX → оптимизированный ассет в public/assets + запись в manifest.json
import fs from 'node:fs';
import path from 'node:path';
import { pipeline as pump } from 'node:stream/promises';
import yauzl from 'yauzl';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { readOsgAnimations, addOsgAnimations } from './osgAnim.mjs';
import { SLOTS } from './slots.mjs';

sharp.cache(false);
sharp.concurrency(1);

export const ASSETS = path.resolve('public/assets');
const MANIFEST = path.join(ASSETS, 'manifest.json');
const MAX_UNPACKED = 3 * 1024 ** 3;

export const readManifest = () => { try { return JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); } catch { return {}; } };
function writeManifest(m) {
  fs.mkdirSync(ASSETS, { recursive: true });
  fs.writeFileSync(MANIFEST + '.tmp', JSON.stringify(m, null, 2) + '\n');
  fs.renameSync(MANIFEST + '.tmp', MANIFEST);
}

export async function unzip(file, dir) {
  const zip = await yauzl.openPromise(file).catch(() => { throw new Error('Архив повреждён или это не ZIP'); });
  let total = 0;
  for await (const e of zip.eachEntry()) {
    if (e.fileName.endsWith('/')) continue;
    const out = path.resolve(dir, e.fileName);
    if (!out.startsWith(path.resolve(dir) + path.sep)) throw new Error('Небезопасный путь в архиве: ' + e.fileName);
    if ((total += e.uncompressedSize) > MAX_UNPACKED) throw new Error('Архив слишком большой после распаковки');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await pump(await zip.openReadStreamPromise(e), fs.createWriteStream(out));
  }
}

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const pick = (files, ext) => files.filter((f) => f.toLowerCase().endsWith(ext) && !f.includes('__MACOSX')).sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0];
const countTris = (doc) => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((q, p) => q + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);

export async function importAsset(file, slotId, name = path.basename(file), log = () => {}) {
  const slot = SLOTS.find((s) => s.id === slotId);
  if (!slot) throw new Error('Неизвестный слот: ' + slotId);
  const tmp = path.resolve('.cache/work', `${slotId}-${Date.now()}`);
  fs.mkdirSync(tmp, { recursive: true });
  try {
    let src = file, dir = null;
    if (/\.zip$/i.test(name)) {
      log('Распаковка');
      await unzip(file, tmp);
      const files = walk(tmp);
      src = pick(files, '.glb') ?? pick(files, '.gltf') ?? pick(files, '.fbx');
      if (!src) throw new Error('В архиве нет .glb, .gltf или .fbx');
      dir = path.dirname(src);
      const osg = files.find((f) => path.basename(f) === 'file.osgjs');
      if (osg) dir = path.dirname(osg);
    }
    fs.mkdirSync(ASSETS, { recursive: true });
    let entry;
    if (/\.fbx$/i.test(src === file ? name : src)) {
      log('Копирование FBX');
      const out = `${slotId}.fbx`;
      fs.copyFileSync(src, path.join(ASSETS, out));
      entry = { file: out };
    } else {
      log('Чтение модели');
      await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
      const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
      const doc = /\.gltf$/i.test(src) ? await io.read(src) : await io.readBinary(new Uint8Array(fs.readFileSync(src)));
      const root = doc.getRoot();
      let recovered = 0;
      if (dir && !root.listAnimations().length) {
        const clips = readOsgAnimations(dir);
        if (clips.length) { log('Восстановление анимаций'); recovered = addOsgAnimations(doc, clips); }
      }
      const before = countTris(doc);
      log(`Геометрия: ${Math.round(before)} треугольников`);
      await doc.transform(dedup(), prune({ keepLeaves: true }), weld(), resample());
      if (before > slot.tris) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: slot.tris / before, error: 0.01 }));
      log('Сжатие текстур');
      await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [slot.tex, slot.tex], quality: 86, limitInputPixels: false }));
      await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
      log('Запись');
      const out = `${slotId}.glb`;
      fs.writeFileSync(path.join(ASSETS, out), await io.writeBinary(doc));
      entry = {
        file: out, tris: Math.round(countTris(doc)), trisSource: Math.round(before),
        clips: root.listAnimations().map((a) => a.getName()), recoveredClips: recovered,
        skinned: root.listSkins().length > 0, materials: root.listMaterials().map((m) => m.getName()),
      };
    }
    const info = dir && path.join(dir, 'info.json');
    if (info && fs.existsSync(info)) {
      const i = JSON.parse(fs.readFileSync(info, 'utf8'));
      entry.credit = { name: i.name, author: i.author, url: i.source_url };
    }
    entry.source = name;
    entry.bytes = fs.statSync(path.join(ASSETS, entry.file)).size;
    entry.version = Date.now().toString(36);
    const m = readManifest(), old = m[slotId]?.file;
    m[slotId] = entry;
    writeManifest(m);
    if (old && old !== entry.file) fs.rmSync(path.join(ASSETS, old), { force: true });
    return entry;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

export function removeAsset(slotId) {
  const m = readManifest();
  if (!m[slotId]) return;
  fs.rmSync(path.join(ASSETS, m[slotId].file), { force: true });
  delete m[slotId];
  writeManifest(m);
}
