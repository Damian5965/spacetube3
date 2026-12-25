import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
export const A = { gltf: {}, tex: {}, sfx: {} }
const range = (n, k) => Array.from({ length: k }, (_, i) => n + i), SFX = [...range('blaster', 5), ...range('scatter', 3), ...range('rocket', 2), ...range('arc', 6), ...range('rail', 2), ...range('boom', 4), ...range('foe', 4), ...range('hit', 5), ...range('hurt', 2), ...range('block', 3), ...range('step', 6), ...range('dash', 2), ...range('land', 3), ...range('zap', 4), ...range('flame', 2), ...range('scream', 2), 'hole_shot', 'hole_open', 'hole_end', 'boom_big', 'shield', 'jump', 'flip', 'door', 'bubbles', 'splash', 'riser', 'impact', 'flight', 'pass']
const url = (p) => window.__PACK?.[p] ?? `${import.meta.env.BASE_URL}assets/${p}` // __PACK: ассеты внутри одного HTML (tools/pack.mjs)
export async function loadAll(renderer, onProgress) {
  const models = ['hero', 'robot', 'monster', 'trooper', 'station', 'hallway', 'club', 'props', 'spheres', 'exterior'], tex = ['metal', 'metal_n', 'ice', 'ice_n', 'floor', 'earth', 'sign', 'moss', 'moss_n', 'lava', 'lava_n', 'panel', 'panel_n', 'nebula']
  const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), tl = new THREE.TextureLoader(); let done = 0; const total = models.length + tex.length + SFX.length, tick = () => onProgress(++done / total)
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  await Promise.all([
    ...models.map(async (m) => { const g = await gl.loadAsync(url(`models/${m}.glb`)); g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh) { const mt = o.material; for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (mt[k]) mt[k].anisotropy = aniso } }); A.gltf[m] = g; tick() }),
    ...SFX.map(async (n) => { try { A.sfx[n] = await (await fetch(url(`sfx/${n}.mp3`))).arrayBuffer() } catch {} tick() }),
    ...tex.map(async (t) => { const x = await tl.loadAsync(url(`tex/${t}.webp`)); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = aniso; if (!t.endsWith('_n')) x.colorSpace = THREE.SRGBColorSpace; A.tex[t] = x; tick() }),
  ])
}
/** Узел модели с запечённой матрицей: { geometry, material }[] */
export function parts(model, name) {
  const out = []; const root = name ? A.gltf[model].scene.getObjectByName(name) : A.gltf[model].scene
  root.traverse((o) => { if (o.isMesh) { let g = o.geometry.clone(); const f = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = g.attributes[k]; if (!a) continue; const n = a.itemSize, arr = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) arr[i * n + j] = a.getComponent(i, j); f.setAttribute(k, new THREE.BufferAttribute(arr, n)) } f.setIndex(g.index); f.applyMatrix4(o.matrixWorld); out.push({ geometry: f, material: o.material }) } })
  return out
}
/** Процедурные текстуры на canvas. */
export function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t }
