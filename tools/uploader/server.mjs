// Загрузчик ассетов: принимает большие файлы кусками, архивы распаковывает.
//   assets-raw/unpacked/<архив>/   содержимое архивов
//   assets-raw/files/              файлы, загруженные без архива
//   assets-raw/.uploader/          незавершённые загрузки и их состояние
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { path7z as SEVEN_ZIP } from '7z-bin'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(process.env.ASSETS_DIR ?? path.join(HERE, '../../assets-raw'))
const PORT = Number(process.env.PORT ?? 8080)
const CHUNK = 64 * 1024 // единица учёта; в одном запросе может идти несколько кусков подряд
const MAX_BODY = 4 * 1024 * 1024
const DISK_RESERVE = 1024 ** 3 // не занимаем последний гигабайт диска

const DIR = {
  state: path.join(ROOT, '.uploader'),
  archives: path.join(ROOT, 'archives'),
  files: path.join(ROOT, 'files'),
  unpacked: path.join(ROOT, 'unpacked'),
}
for (const dir of Object.values(DIR)) fs.mkdirSync(dir, { recursive: true })

const KINDS = {
  models: /\.(glb|gltf|fbx|obj|blend|dae|stl|3ds|max|ma|mb|c4d|ply|usd[acz]?)$/i,
  textures: /\.(png|jpe?g|tga|tiff?|dds|exr|hdr|webp|psd|bmp|ktx2?)$/i,
  audio: /\.(wav|ogg|mp3|flac|m4a|aiff?)$/i,
}
const TARBALL = /\.(tgz|tbz2?|txz|tar\.(gz|bz2|xz|zst))$/i
const ARCHIVE = /\.(zip|7z|rar|tar|tgz|tbz2?|txz|gz|bz2|xz|zst|z\d\d|r\d\d|(zip|7z|rar)\.\d{3})$/i

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** Набор, к которому относится том, и является ли он первым в наборе. */
function volumeOf(name) {
  let m
  if ((m = name.match(/^(.+)\.(zip|7z|rar)\.(\d{3})$/i))) return { set: `${m[1]}.${m[2]}`, first: Number(m[3]) === 1 }
  if ((m = name.match(/^(.+)\.part(\d+)\.rar$/i))) return { set: `${m[1]}.rar`, first: Number(m[2]) === 1 }
  if ((m = name.match(/^(.+)\.z\d\d$/i))) return { set: `${m[1]}.zip`, first: false }
  if ((m = name.match(/^(.+)\.r\d\d$/i))) return { set: `${m[1]}.rar`, first: false }
  return { set: name, first: true }
}
const sameSet = (a, b) => volumeOf(a).set.toLowerCase() === volumeOf(b).set.toLowerCase()

// ---------- состояние ----------

const items = new Map()
for (const f of fs.readdirSync(DIR.state).filter((f) => f.endsWith('.json'))) {
  const item = JSON.parse(fs.readFileSync(path.join(DIR.state, f), 'utf8'))
  item.received = new Set(item.received)
  items.set(item.id, item)
}

const statePath = (id) => path.join(DIR.state, `${id}.json`)
const partPath = (id) => path.join(DIR.state, `${id}.part`)
const storedPath = (item) => path.join(ARCHIVE.test(item.name) ? DIR.archives : DIR.files, item.name)
const chunkCount = (item) => Math.ceil(item.size / CHUNK)
const chunkSize = (item, n) => Math.min(CHUNK, item.size - n * CHUNK)

function save(item) {
  const tmp = `${statePath(item.id)}.tmp`
  fs.writeFileSync(tmp, JSON.stringify({ ...item, received: [...item.received] }))
  fs.renameSync(tmp, statePath(item.id))
}

/** Во время загрузки куски приходят часто, поэтому состояние пишем не чаще раза в секунду. */
const saveTimers = new Map()
function saveSoon(item) {
  if (saveTimers.has(item.id)) return
  saveTimers.set(item.id, setTimeout(() => {
    saveTimers.delete(item.id)
    if (items.get(item.id) === item) save(item)
  }, 1000))
}

function update(item, patch) {
  Object.assign(item, patch)
  save(item)
}

const view = (item) => ({ ...item, received: undefined, uploaded: uploadedBytes(item) })
function uploadedBytes(item) {
  let sum = 0
  for (const n of item.received) sum += chunkSize(item, n)
  return sum
}

async function freeSpace() {
  const s = await fsp.statfs(ROOT)
  return s.bavail * s.bsize - DISK_RESERVE
}

const gb = (bytes) => `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} ГБ`

// ---------- загрузка ----------

function cleanName(raw) {
  const name = String(raw ?? '').normalize('NFC').split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f]/g, '').trim()
  if (!name || name.startsWith('.')) throw new HttpError(400, 'Недопустимое имя файла')
  if (Buffer.byteLength(name) > 200) throw new HttpError(400, 'Слишком длинное имя файла')
  return name
}

async function createUpload({ name: rawName, size, modified }) {
  const name = cleanName(rawName)
  if (!Number.isSafeInteger(size) || size <= 0) throw new HttpError(400, 'Файл пустой')

  // Один и тот же файл всегда получает один id, поэтому после обрыва его можно выбрать снова.
  const id = createHash('sha256').update(`${name}\0${size}\0${modified}`).digest('hex').slice(0, 20)
  const free = await freeSpace()

  if (!items.has(id)) {
    if ([...items.values()].some((i) => i.name === name)) {
      throw new HttpError(409, 'Другой файл с таким именем уже загружен. Удалите его или переименуйте новый')
    }
    let pending = 0
    for (const i of items.values()) if (i.status === 'uploading') pending += i.size - uploadedBytes(i)
    if (size + pending > free) throw new HttpError(507, `Не хватает места: свободно ${gb(Math.max(0, free - pending))}`)
    const item = { id, name, size, status: 'uploading', created: Date.now(), received: new Set() }
    fs.writeFileSync(partPath(id), '')
    items.set(id, item)
    save(item)
  }
  const item = items.get(id)
  return { ...view(item), chunk: CHUNK, received: [...item.received] }
}

async function readBody(req, limit) {
  const parts = []
  let size = 0
  for await (const part of req) {
    size += part.length
    if (size > limit) throw new HttpError(413, 'Слишком большой запрос')
    parts.push(part)
  }
  return Buffer.concat(parts)
}

/** Контрольная сумма FNV-1a, такая же считается в браузере. */
function checksum(bytes) {
  let h = 0x811c9dc5
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193)
  return h >>> 0
}

/** Данные приходят как есть или, если прокси портит двоичное тело, как base64 внутри JSON. */
async function readData(req) {
  const isJson = req.headers['content-type']?.startsWith('application/json')
  const body = await readBody(req, isJson ? MAX_BODY * 1.4 : MAX_BODY)
  if (!isJson) return body
  try {
    return Buffer.from(JSON.parse(body).data, 'base64')
  } catch {
    throw new HttpError(400, 'Неверный JSON')
  }
}

async function putChunks(req, item, n, sum) {
  const body = await readData(req)
  const count = Math.ceil(body.length / CHUNK)
  if (!Number.isInteger(n) || n < 0 || !count || n + count > chunkCount(item)) throw new HttpError(400, 'Неверный номер куска')
  const expected = Math.min(count * CHUNK, item.size - n * CHUNK)
  if (body.length !== expected || checksum(body) !== sum) throw new HttpError(400, 'Кусок повреждён по дороге')

  // Повтор куска, который уже принят, ничего не меняет.
  const numbers = Array.from({ length: count }, (_, i) => n + i)
  if (item.status !== 'uploading' || numbers.every((i) => item.received.has(i))) return view(item)

  const file = await fsp.open(partPath(item.id), 'r+').catch((err) => {
    if (items.get(item.id) !== item) throw new HttpError(404, 'Загрузка удалена')
    if (item.status !== 'uploading') return null
    throw err
  })
  if (!file) return view(item)
  try {
    for (let done = 0; done < body.length; ) {
      done += (await file.write(body, done, body.length - done, n * CHUNK + done)).bytesWritten
    }
  } finally {
    await file.close()
  }

  if (items.get(item.id) !== item) throw new HttpError(404, 'Загрузка удалена')
  if (item.status !== 'uploading') return view(item)
  for (const i of numbers) item.received.add(i)
  if (item.received.size === chunkCount(item)) finishUpload(item)
  else saveSoon(item)
  return view(item)
}

function finishUpload(item) {
  fs.renameSync(partPath(item.id), storedPath(item))
  if (ARCHIVE.test(item.name)) {
    update(item, { status: 'waiting' })
    queueSet(item)
  } else {
    update(item, { status: 'done', path: path.relative(ROOT, storedPath(item)), contents: countKinds([item]) })
  }
}

// ---------- распаковка ----------

/** Ставит набор томов в очередь, как только догрузились все его известные части. */
function queueSet(item, password) {
  const set = [...items.values()].filter((i) => sameSet(i.name, item.name))
  if (set.some((i) => i.status === 'uploading')) return
  const first = set.find((i) => volumeOf(i.name).first)
  if (!first || !['waiting', 'error'].includes(first.status)) return
  update(first, { status: 'queued', error: undefined, needsPassword: undefined })
  enqueue(first, password)
}

let queue = Promise.resolve()
function enqueue(item, password) {
  queue = queue.then(async () => {
    try {
      await unpack(item, password)
    } catch (err) {
      console.error(item.name, err)
      update(item, { status: 'error', error: err.userMessage ?? 'Не удалось распаковать архив', needsPassword: err.needsPassword })
    }
  })
}

function run7z(args, onOutput) {
  return new Promise((resolve, reject) => {
    const child = spawn(SEVEN_ZIP, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    // Ошибки структуры архива команда `l` пишет в начало stdout, вперемешку со свойствами «Имя = значение».
    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8').on('data', (s) => {
      if (stdout.length < 4000) stdout += s
      onOutput?.(s)
    })
    child.stderr.setEncoding('utf8').on('data', (s) => (stderr = (stderr + s).slice(-8000)))
    child.on('error', reject)
    child.on('close', (code) => {
      // Код 1 означает предупреждения: файлы при этом извлечены.
      if (code === 0 || code === 1) return resolve()
      const messages = stdout.split('\n').filter((line) => line.trim() && !line.includes(' = '))
      reject(explain(`${messages.join('\n')}\n${stderr}`, code))
    })
  })
}

function explain(output, code) {
  const err = new Error(`7zz: код ${code}\n${output}`)
  if (/wrong password/i.test(output)) {
    err.userMessage = 'Нужен правильный пароль от архива'
    err.needsPassword = true
  } else if (/missing volume|unexpected end|unavailable (start|data)/i.test(output)) {
    err.userMessage = 'Архив неполный: догрузите остальные части или скачайте его заново'
  } else if (/no space left|not enough space/i.test(output)) {
    err.userMessage = 'На диске закончилось место'
  } else if (/cannot open the file as|is not archive|can.?t open as archive/i.test(output)) {
    err.userMessage = 'Файл повреждён или это не архив'
  } else if (/crc failed|data error/i.test(output)) {
    err.userMessage = 'Архив повреждён: не сошлась контрольная сумма'
  }
  return err
}

async function unpackedSize(archive, pass) {
  let total = 0
  let tail = ''
  await run7z(['l', '-slt', '-spd', pass, '--', archive], (s) => {
    const lines = (tail + s).split('\n')
    tail = lines.pop()
    for (const line of lines) {
      const m = line.match(/^Size = (\d+)/)
      if (m) total += Number(m[1])
    }
  })
  return total
}

async function unpack(item, password = '') {
  const archive = storedPath(item)
  const pass = `-p${password}`
  const base = volumeOf(item.name).set.replace(TARBALL, '').replace(/\.(zip|7z|rar|tar|gz|bz2|xz|zst)$/i, '') || item.id
  let target = path.join(DIR.unpacked, base)
  for (let n = 2; fs.existsSync(target); n++) target = path.join(DIR.unpacked, `${base}-${n}`)
  const tmp = path.join(DIR.state, `${item.id}.unpacking`)

  update(item, { status: 'unpacking', progress: 0 })
  await fsp.rm(tmp, { recursive: true, force: true })
  try {
    const extract = async (from) => {
      const need = await unpackedSize(from, pass)
      const free = await freeSpace()
      if (need > free) {
        throw Object.assign(new Error('disk'), { userMessage: `Для распаковки нужно ${gb(need)}, свободно ${gb(Math.max(0, free))}` })
      }
      await run7z(['x', '-y', '-spd', '-bso0', '-bsp1', pass, `-o${tmp}`, '--', from], (s) => {
        const percent = [...s.matchAll(/(\d+)%/g)].pop()
        if (percent) item.progress = Number(percent[1])
      })
    }
    await extract(archive)
    if (TARBALL.test(item.name)) {
      const inner = fs.readdirSync(tmp)
      if (inner.length === 1) {
        const tar = path.join(tmp, inner[0])
        await extract(tar)
        await fsp.rm(tar)
      }
    }
    const contents = countKinds(await tidy(tmp))
    fs.renameSync(tmp, target)
    // Архив больше не нужен: оригинал остался у пользователя, а место на диске важнее.
    const set = [...items.values()].filter((i) => sameSet(i.name, item.name))
    for (const volume of set) {
      fs.rmSync(storedPath(volume), { force: true })
      if (volume !== item) update(volume, { status: 'merged' })
    }
    update(item, { status: 'done', progress: undefined, path: path.relative(ROOT, target), contents })
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true })
  }
}

/** Чинит права, убирает ссылки и мусор macOS, возвращает список файлов. */
async function tidy(dir) {
  const files = []
  await fsp.chmod(dir, 0o755)
  for (const entry of await fsp.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.name === '__MACOSX' || entry.name === '.DS_Store') await fsp.rm(full, { recursive: true, force: true })
    else if (entry.isDirectory()) files.push(...(await tidy(full)))
    else if (entry.isFile()) {
      await fsp.chmod(full, 0o644)
      files.push({ name: entry.name, size: (await fsp.stat(full)).size })
    } else await fsp.unlink(full)
  }
  return files
}

function countKinds(files) {
  const result = { files: files.length, bytes: 0, models: 0, textures: 0, audio: 0 }
  for (const { name, size } of files) {
    result.bytes += size
    for (const kind in KINDS) if (KINDS[kind].test(name)) result[kind]++
  }
  return result
}

async function remove(item) {
  if (['queued', 'unpacking'].includes(item.status)) throw new HttpError(409, 'Дождитесь конца распаковки')
  items.delete(item.id)
  const doomed = [partPath(item.id), statePath(item.id)]
  for (const volume of [...items.values()]) {
    if (volume.status !== 'merged' || !sameSet(volume.name, item.name)) continue
    items.delete(volume.id)
    doomed.push(statePath(volume.id))
  }
  if (item.path) doomed.push(path.join(ROOT, item.path))
  else if (!['uploading', 'merged'].includes(item.status)) doomed.push(storedPath(item))
  for (const p of doomed) await fsp.rm(p, { recursive: true, force: true })
}

// ---------- HTTP ----------

async function route(req, res) {
  const { pathname, searchParams } = new URL(req.url, 'http://x')
  const json = (body, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  const key = `${req.method} ${pathname}`

  if (key === 'GET /') {
    const html = await fsp.readFile(path.join(HERE, 'index.html'))
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': html.length, 'cache-control': 'no-store' })
    return res.end(html)
  }
  if (key === 'GET /api/items') {
    const list = [...items.values()].filter((i) => i.status !== 'merged').sort((a, b) => b.created - a.created)
    return json({ items: list.map(view), free: Math.max(0, await freeSpace()) })
  }

  const readJson = async () => {
    if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Ожидается JSON')
    try {
      return JSON.parse(await readBody(req, 10_000)) ?? {}
    } catch (err) {
      throw err instanceof HttpError ? err : new HttpError(400, 'Неверный JSON')
    }
  }
  // Проверка, какие запросы доходят целыми через прокси превью.
  if (pathname === '/api/probe' && ['POST', 'PUT'].includes(req.method)) {
    const data = await readData(req)
    return json({ size: data.length, sum: checksum(data) })
  }
  if (key === 'POST /api/log') {
    console.log('браузер:', JSON.stringify(await readJson()).slice(0, 2000))
    return json({})
  }
  if (key === 'POST /api/items') return json(await createUpload(await readJson()))

  const m = pathname.match(/^\/api\/items\/([0-9a-f]{20})(?:\/(chunks|unpack)(?:\/(\d+))?)?$/)
  if (!m) throw new HttpError(404, 'Не найдено')
  const item = items.get(m[1])
  if (!item) throw new HttpError(404, 'Загрузка удалена')
  if (['POST', 'PUT'].includes(req.method) && m[2] === 'chunks') {
    return json(await putChunks(req, item, Number(m[3]), Number(searchParams.get('sum'))))
  }
  if (req.method === 'POST' && m[2] === 'unpack') {
    const { password } = await readJson()
    queueSet(item, password ? String(password) : '')
    return json(view(item))
  }
  if (req.method === 'DELETE' && !m[2]) {
    await remove(item)
    return json({})
  }
  throw new HttpError(405, 'Метод не поддерживается')
}

const server = createServer((req, res) => {
  // Всё, кроме опроса списка, пишем в лог: по нему видно, что прокси превью пропускает, а что нет.
  if (req.url !== '/api/items' || req.method !== 'GET') {
    let bytes = 0
    const started = Date.now()
    req.on('data', (part) => (bytes += part.length))
    res.on('close', () => {
      if (req.url.includes('/chunks/') && res.writableFinished && res.statusCode === 200) return
      const h = req.headers
      console.log(
        new Date().toISOString(), req.method, req.url, `статус=${res.writableFinished ? res.statusCode : 'обрыв'}`,
        `получено=${bytes}`, `заявлено=${h['content-length'] ?? h['transfer-encoding'] ?? '-'}`, `тип=${h['content-type'] ?? '-'}`,
        `${Date.now() - started}мс`, req.url === '/' ? h['user-agent'] : '',
      )
    })
  }
  route(req, res).catch((err) => {
    if (!(err instanceof HttpError) && err.code !== 'ECONNRESET') console.error(err)
    if (res.headersSent || res.destroyed) return res.destroy()
    // Тело могло быть не дочитано, поэтому соединение не переиспользуем.
    res.writeHead(err.status ?? 500, { 'content-type': 'application/json; charset=utf-8', connection: 'close' })
    res.end(JSON.stringify({ error: err.status ? err.message : 'Ошибка на сервере' }))
  })
})
server.requestTimeout = 15 * 60_000 // медленный канал не должен обрывать кусок

// Распаковку, прерванную перезапуском, начинаем заново.
for (const item of items.values()) {
  if (['queued', 'unpacking'].includes(item.status)) {
    update(item, { status: 'queued' })
    enqueue(item)
  }
}

server.listen(PORT, '0.0.0.0', () => console.log(`Загрузчик: порт ${PORT}, файлы в ${ROOT}`))
