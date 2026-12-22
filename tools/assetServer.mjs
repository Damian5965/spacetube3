// Плагин Vite: приём архивов кусками, конвертация в фоне, раздача public/assets без кеша.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SLOTS, guessSlot } from './slots.mjs';
import { ASSETS, importAsset, readManifest, removeAsset } from './pipeline.mjs';

const UPLOADS = path.resolve('.cache/uploads');
const MAX_FILE = 1024 ** 3, MAX_CHUNK = 16 * 1024 ** 2;
const jobs = new Map();
let queue = Promise.resolve();

const json = (res, code, body) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)); };
const fail = (code, msg) => Object.assign(new Error(msg), { code });

async function body(req, limit) {
  const parts = []; let n = 0;
  for await (const c of req) { if ((n += c.length) > limit) throw fail(413, 'Слишком большой фрагмент'); parts.push(c); }
  return Buffer.concat(parts);
}
const view = (j) => ({ id: j.id, name: j.name, slot: j.slot, size: j.size, received: j.received, state: j.state, step: j.step, error: j.error, result: j.result });

export async function handle(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(2); // api, assets, ...
  if (req.method === 'GET' && !parts.length) return json(res, 200, { slots: SLOTS.map(({ id, title, desc }) => ({ id, title, desc })), manifest: readManifest(), jobs: [...jobs.values()].map(view) });
  if (req.method === 'DELETE' && parts.length === 1) {
    if (!SLOTS.some((s) => s.id === parts[0])) throw fail(404, 'Нет такого слота');
    removeAsset(parts[0]);
    return json(res, 200, { ok: true });
  }
  if (req.method === 'POST' && parts[0] === 'uploads' && parts.length === 1) {
    const b = JSON.parse((await body(req, 65536)).toString() || '{}');
    const name = path.basename(String(b.name || '')).slice(0, 200), size = Number(b.size);
    if (!/\.(zip|glb|fbx)$/i.test(name)) throw fail(400, 'Нужен файл .zip, .glb или .fbx');
    if (!(size > 0 && size <= MAX_FILE)) throw fail(400, 'Размер файла должен быть до 1 ГБ');
    const slot = b.slot || guessSlot(name);
    if (!SLOTS.some((s) => s.id === slot)) throw fail(422, 'Не удалось определить слот по имени. Выберите его вручную');
    const id = crypto.randomUUID();
    fs.mkdirSync(UPLOADS, { recursive: true });
    const j = { id, name, size, slot, received: 0, state: 'uploading', step: '', file: path.join(UPLOADS, id) };
    fs.writeFileSync(j.file, '');
    jobs.set(id, j);
    return json(res, 200, view(j));
  }
  const j = parts[0] === 'uploads' && jobs.get(parts[1]);
  if (!j) throw fail(404, 'Загрузка не найдена');
  if (req.method === 'GET') return json(res, 200, view(j));
  if (req.method === 'PUT') {
    const offset = Number(url.searchParams.get('offset')), data = await body(req, MAX_CHUNK);
    if (j.state !== 'uploading') return json(res, 200, view(j));
    if (offset !== j.received) return json(res, 409, view(j)); // клиент продолжит с received
    if (offset + data.length > j.size) throw fail(400, 'Получено больше данных, чем заявлено');
    j.received += data.length; // резервируем до записи, чтобы повтор не продублировал кусок
    fs.appendFileSync(j.file, data);
    if (j.received === j.size) {
      j.state = 'queued'; j.step = 'В очереди';
      queue = queue.then(async () => {
        j.state = 'processing';
        try { j.result = await importAsset(j.file, j.slot, j.name, (s) => { j.step = s; }); j.state = 'done'; j.step = 'Готово'; }
        catch (e) { console.error('[assets]', e); j.state = 'error'; j.error = e.message; }
        fs.rmSync(j.file, { force: true });
      });
    }
    return json(res, 200, view(j));
  }
  throw fail(405, 'Метод не поддерживается');
}

const MIME = { '.glb': 'model/gltf-binary', '.json': 'application/json', '.fbx': 'application/octet-stream' };

export function middleware(req, res, next) {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/assets' || url.pathname.startsWith('/api/assets/')) {
    handle(req, res, url).catch((e) => { if (!e.code) console.error('[assets]', e); json(res, typeof e.code === 'number' ? e.code : 500, { error: e.message }); });
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    const f = path.join(ASSETS, path.basename(url.pathname));
    if (!fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', MIME[path.extname(f)] ?? 'application/octet-stream');
    res.setHeader('cache-control', 'no-cache');
    res.setHeader('content-length', fs.statSync(f).size);
    return fs.createReadStream(f).pipe(res);
  }
  next();
}

export const assetServer = () => ({ name: 'spacetube-assets', configureServer: (s) => { s.middlewares.use(middleware); }, configurePreviewServer: (s) => { s.middlewares.use(middleware); } });
