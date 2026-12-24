// npm run assets — собирает лёгкие игровые GLB из assets-raw/unpacked в public/assets/models
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp'
import { dedup, prune, textureCompress, meshopt, resample } from '@gltf-transform/functions'; import { MeshoptEncoder } from 'meshoptimizer'
import { buildHero } from './hero.mjs'; import { buildMonster } from './monster.mjs'; import { buildTrooper } from './trooper.mjs'
const R = process.env.RAW ?? 'assets-raw/unpacked', O = 'public/assets/models', UAL = process.env.UAL ?? 'tools/assets/ual/AnimationLibrary_Godot_Standard.gltf'; fs.mkdirSync(O, { recursive: true })
export const raw = (pre) => { const d = fs.readdirSync(R).find((x) => x.startsWith(pre)); return path.join(R, d, fs.readdirSync(path.join(R, d)).find((f) => f.endsWith('.glb'))) }
export const compress = async (doc, size) => { await doc.transform(resample(), dedup(), prune({ keepLeaves: true }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 86, resize: [size, size], slots: /baseColor|emissive/i }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 88, resize: [1024, 1024], slots: /^(?!.*(baseColor|emissive)).*$/i }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })) }
const only = process.argv.slice(2); const want = (n) => !only.length || only.includes(n); const size = (n) => console.log('=>', n, (fs.statSync(`${O}/${n}.glb`).size / 1e6).toFixed(2), 'MB')
if (want('hero')) { await buildHero(raw('Sci_Fi_Costume'), UAL, `${O}/hero.glb`, compress); size('hero') }
if (want('monster')) { await buildMonster(raw('Peekaboo'), UAL, `${O}/monster.glb`, compress); size('monster') }
if (want('trooper')) { await buildTrooper(UAL, `${O}/trooper.glb`, compress); size('trooper') }
if (want('static')) { const { buildStatic } = await import('./static.mjs'); await buildStatic(raw, O, compress, size) }
