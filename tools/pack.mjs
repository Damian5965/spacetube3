// Собирает из v4/ один HTML со всеми моделями внутри: открывается двойным щелчком, без сервера и установки.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { path7z } from '7z-bin'
const D = 'v4', b64 = (f) => fs.readFileSync(f).toString('base64'), walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
fs.writeFileSync(`${D}/.nojekyll`, '') // GitHub Pages отдаёт файлы как есть
let html = fs.readFileSync(`${D}/index.html`, 'utf8'); const ref = (re) => { const m = html.match(re); if (!m) throw new Error('не найдено в index.html: ' + re); html = html.replace(m[0], ''); return path.join(D, m[1]) }
const js = fs.readFileSync(ref(/<script[^>]*src="([^"]+)"[^>]*><\/script>/), 'utf8').replace(/<\/script/gi, '<\\/script'), cssF = ref(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/)
const css = fs.readFileSync(cssF, 'utf8').replace(/,\s*url\([^)]+\.woff\)\s*format\([^)]+\)/g, '').replace(/url\((\.\/)?([^)]+\.woff2)\)/g, (_, a, f) => `url(data:font/woff2;base64,${b64(path.join(path.dirname(cssF), f))})`)
const type = { '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.mp3': 'audio/mpeg' }, root = `${D}/assets`
const pack = ['models', 'tex', 'sfx'].flatMap((d) => walk(`${root}/${d}`)).map((f) => `<script type="text/plain" data-asset="${path.relative(root, f).replaceAll('\\', '/')}" data-mime="${type[path.extname(f)]}">${b64(f)}</script>`).join('\n')
const boot = `<script>window.__PACK={};for(const e of document.querySelectorAll('[data-asset]')){const s=atob(e.textContent),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);__PACK[e.dataset.asset]=URL.createObjectURL(new Blob([a],{type:e.dataset.mime}));e.remove()}</script>`
html = html.replace('</head>', () => `<style>${css}</style></head>`).replace('</body>', () => `${pack}\n${boot}\n<script type="module">${js}</script></body>`)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'st3-')), dir = path.join(tmp, 'SPACETUBE-4'), zip = path.resolve(D, 'SPACETUBE-4.zip'); fs.mkdirSync(dir)
fs.writeFileSync(path.join(dir, 'SPACETUBE-4.html'), html)
fs.writeFileSync(path.join(dir, 'README.txt'), '\ufeff' + ['SPACETUBE 4', '', '1. Распакуйте архив.', '2. Дважды щёлкните SPACETUBE-4.html. Лучше открывать в Chrome или Edge.', '', 'Интернет и установка не нужны. Загрузка занимает несколько секунд.', 'Если картинка тормозит: Управление и настройки > Графика > Низкая.', ''].join('\r\n'))
fs.rmSync(zip, { force: true }); execFileSync(path7z, ['a', '-tzip', '-mx=9', zip, 'SPACETUBE-4'], { cwd: tmp }); fs.rmSync(tmp, { recursive: true })
console.log(`${zip}: ${(fs.statSync(zip).size / 1e6).toFixed(1)} МБ`)
