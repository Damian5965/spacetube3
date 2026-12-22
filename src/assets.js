import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** Грузит всё, что есть в manifest.json. Битый или отсутствующий ассет игру не останавливает. */
export async function loadAssets(onProgress) {
  const base = import.meta.env.BASE_URL, gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), out = {}, errors = [];
  let man = {}; try { man = await (await fetch(`${base}assets/manifest.json`, { cache: 'no-store' })).json(); } catch { /* пустой набор */ }
  const list = Object.entries(man).filter(([k]) => !(k === 'hero' && man.hero_anims)); let done = 0;
  await Promise.all(list.map(async ([slot, m]) => {
    try {
      const url = `${base}assets/${m.file}?v=${m.version}`;
      if (m.file.endsWith('.fbx')) { const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js'), o = await new FBXLoader().loadAsync(url); out[slot] = { scene: o, animations: o.animations }; } else out[slot] = await gltf.loadAsync(url);
    } catch (e) { console.error(slot, e); errors.push(slot); }
    onProgress(++done / list.length);
  }));
  return { assets: out, manifest: man, errors };
}
