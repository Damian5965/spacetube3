// Текстуры: лёд и металл (сгенерированы), рельефы, космос и вывеска из NightClub
import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path'
const O = 'public/assets/tex', R = 'assets-raw/unpacked'; fs.mkdirSync(O, { recursive: true })
const dir = (p) => path.join(R, fs.readdirSync(R).find((x) => x.startsWith(p)), 'textures')
async function normal(src, out, k, blur = 0.6) {
  const N = 1024, { data } = await sharp(src).resize(N, N).greyscale().blur(blur).raw().toBuffer({ resolveWithObject: true }); const o = Buffer.alloc(N * N * 3), h = (x, y) => data[((y + N) % N) * N + ((x + N) % N)] / 255
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (h(x - 1, y) - h(x + 1, y)) * k, dy = (h(x, y + 1) - h(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 3; o[i] = (dx / l * 0.5 + 0.5) * 255; o[i + 1] = (dy / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255 }
  await sharp(o, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 90 }).toFile(out)
}
for (const [n, k] of [['metal', 3.5], ['ice', 3]]) { const src = `tools/assets/src/${n}.jpg`; await sharp(src).resize(1024, 1024).webp({ quality: 88 }).toFile(`${O}/${n}.webp`); await normal(src, `${O}/${n}_n.webp`, k) }
const club = dir('NightClub'); await sharp(club + '/T_BackgroundSpace.png').flip().webp({ quality: 92 }).toFile(O + '/earth.webp')
await sharp(club + '/NightClub.png').flip().resize(512, 512).webp().toFile(O + '/sign.webp'); await sharp(club + '/T_Sci-fi_Floor_BaseColor.png').resize(1024, 1024).webp({ quality: 85 }).toFile(O + '/floor.webp')
console.log(fs.readdirSync(O).map((f) => f + ' ' + (fs.statSync(O + '/' + f).size / 1e3 | 0) + 'k').join('\n'))
