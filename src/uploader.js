// Окно «Ассеты игры»: очередь файлов, передача кусками с повтором, ход конвертации.
const CHUNK = 4 * 1024 ** 2, $ = (s, r = document) => r.querySelector(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const mb = (n) => `${(n / 1048576).toLocaleString('ru', { maximumFractionDigits: 1 })} МБ`;
const api = async (path, opt) => { const r = await fetch(`/api/assets${path}`, opt), j = await r.json().catch(() => { throw new Error('Сервер загрузки недоступен'); }); if (!r.ok && r.status !== 409) throw new Error(j.error); return j; };

export class Uploader {
  constructor() {
    this.d = $('#uploader'); this.jobs = new Map(); this.queue = Promise.resolve(); this.changed = false;
    $('.x', this.d).onclick = () => this.d.close(); const drop = $('.drop', this.d), input = $('input', drop);
    input.onchange = () => { this.add([...input.files]); input.value = ''; };
    for (const e of ['dragover', 'dragenter']) this.d.addEventListener(e, (x) => { x.preventDefault(); drop.classList.add('over'); }); this.d.addEventListener('dragleave', (e) => { if (!this.d.contains(e.relatedTarget)) drop.classList.remove('over'); });
    this.d.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); this.add([...e.dataTransfer.files]); });
    $('footer .primary', this.d).onclick = () => location.reload();
    addEventListener('beforeunload', (e) => { if (this.busy) e.preventDefault(); });
  }
  get busy() { return [...this.jobs.values()].some((j) => !['done', 'error'].includes(j.state)); }
  async open() { this.d.showModal(); await this.refresh(); }
  error(t) { const e = $('.err', this.d); e.hidden = !t; e.textContent = t ?? ''; }
  async refresh() { try { const { slots, manifest } = await api(''); Object.assign(this, { slots, manifest }); this.error(); } catch { this.slots ??= []; this.manifest ??= {}; this.error('Загрузчик работает, когда игра запущена командой npm run dev. В собранной версии он отключён.'); $('.drop', this.d).hidden = true; } this.render(); }
  add(files, slot) { if (!files.length) return; this.error(); for (const f of files) { const j = { key: Math.random(), name: f.name, slot, state: 'wait', p: 0 }; this.jobs.set(j.key, j); this.queue = this.queue.then(() => this.send(f, j)); } this.render(); }
  async send(file, j) {
    try {
      const s = await api('/uploads', { method: 'POST', body: JSON.stringify({ name: file.name, size: file.size, slot: j.slot }) });
      for (const o of this.jobs.values()) if (o !== j && o.slot === s.slot && ['done', 'error'].includes(o.state)) this.jobs.delete(o.key);
      j.slot = s.slot; j.state = 'uploading'; let at = 0, fails = 0;
      while (at < file.size) {
        try { const r = await api(`/uploads/${s.id}?offset=${at}`, { method: 'PUT', body: file.slice(at, at + CHUNK) }); at = r.received; fails = 0; j.p = at / file.size; this.render(); }
        catch (e) { if (++fails > 5) throw new Error(`Передача прервалась: ${e.message}`); await wait(600 * fails); const r = await api(`/uploads/${s.id}`).catch(() => null); if (r) at = r.received; }
      }
      j.state = 'processing'; this.render();
      for (;;) { await wait(700); const r = await api(`/uploads/${s.id}`); j.step = r.step; if (r.state === 'done') { j.state = 'done'; this.changed = true; await this.refresh(); break; } if (r.state === 'error') throw new Error(r.error); this.render(); }
    } catch (e) { j.state = 'error'; j.error = e.message; if (!j.slot) this.error(`${j.name}: ${e.message}`); this.render(); }
  }
  render() {
    const ul = $('.slots', this.d), by = {}; for (const j of this.jobs.values()) if (j.slot) by[j.slot] = j; ul.textContent = '';
    for (const s of this.slots ?? []) {
      const m = this.manifest[s.id], j = by[s.id], li = document.createElement('li'), t = document.createElement('strong'), act = document.createElement('div'), sm = document.createElement('small'); act.className = 'act'; t.textContent = s.title;
      const st = document.createElement('span'); st.className = 'st';
      if (j && j.state !== 'done') { st.textContent = { wait: 'в очереди', uploading: `передача ${Math.round(j.p * 100)}%`, processing: j.step || 'обработка', error: 'ошибка' }[j.state]; if (j.state === 'error') st.classList.add('bad'); } else if (m) { st.textContent = 'загружен'; st.classList.add('ok'); } else st.textContent = 'нет';
      sm.textContent = j?.state === 'error' ? j.error : m ? `${m.credit ? `${m.credit.name}, ${m.credit.author}. ` : `${m.source}. `}${mb(m.bytes)}${m.clips?.length ? `. Анимации: ${m.clips.join(', ')}` : ''}` : s.desc;
      act.append(st);
      if (!j || ['done', 'error'].includes(j.state)) {
        const l = document.createElement('label'), i = document.createElement('input'); l.className = 'pick'; l.textContent = m ? 'Заменить' : 'Выбрать'; i.type = 'file'; i.accept = '.zip,.glb,.fbx'; i.setAttribute('aria-label', `${s.title}: выбрать файл`); i.onchange = () => this.add([...i.files], s.id); l.append(i); act.append(l);
        if (m) { const b = document.createElement('button'); b.className = 'del'; b.textContent = 'Удалить'; b.onclick = async () => { if (!confirm(`Удалить «${s.title}» из игры?`)) return; try { await api(`/${s.id}`, { method: 'DELETE' }); this.changed = true; this.jobs.delete(j?.key); await this.refresh(); } catch (e) { this.error(e.message); } }; act.append(b); }
      }
      li.append(t, act, sm); if (j && ['uploading', 'processing', 'wait'].includes(j.state)) { const p = document.createElement('progress'); if (j.state === 'uploading') p.value = j.p; else if (j.state === 'wait') p.value = 0; li.append(p); } ul.append(li);
    }
    const w = [...this.jobs.values()].filter((j) => j.state === 'wait' && !j.slot).length; $('footer span', this.d).textContent = w ? `Ещё в очереди: ${w}` : ''; $('footer .primary', this.d).hidden = !this.changed || this.busy;
  }
}
