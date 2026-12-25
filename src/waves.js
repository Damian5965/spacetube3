// Ритм игры: тихая палуба → разбитый узел → волна → затишье. Волну всегда запускает игрок, поэтому передохнуть можно в любой момент между ними.
import { SECTORS, inHole } from './level.js'; import { TYPES } from './enemies.js'; import { NAMES } from './foes3.js'; import { ZONE, wrap, clamp, rand } from './path.js'
const $ = (t, n = 1) => Array(n).fill(t), D = Math.PI / 180
/** Состав волн по отсекам: у каждого свой главный враг, третья волна сложнее первой. */
export const WAVES = [
  [$('spider', 4), [...$('runner', 3), ...$('spider', 3), 'runner'], ['heavy', ...$('spider', 3), ...$('runner', 3), 'spider']],
  [['shield', ...$('trooper', 3)], ['shield', 'trooper', 'shield', 'trooper', 'trooper', 'shield'], ['turret', 'shield', 'trooper', 'shield', 'trooper', 'trooper', 'shield', 'turret']],
  [$('stalker', 3), ['stalker', ...$('mine', 3), ...$('stalker', 3)], [...$('stalker', 3), ...$('mine', 3), ...$('stalker', 3)]],
  [['pyro', ...$('runner', 3), 'pyro'], ['pyro', 'runner', 'runner', 'pyro', 'runner', 'pyro'], ['heavy', 'pyro', 'runner', 'runner', 'pyro', 'pyro', 'runner', 'pyro']],
  [$('phantom', 3), ['phantom', ...$('drone', 3), ...$('phantom', 3)], ['phantom', 'phantom', 'drone', 'drone', 'phantom', 'phantom', 'drone', 'phantom']],
  [$('jelly', 3), ['jelly', ...$('mine', 3), 'jelly', 'jelly'], ['jelly', 'jelly', 'mine', 'mine', 'jelly', 'jelly', 'mine', 'jelly']],
  [$('bug', 7), ['spitter', ...$('bug', 5), 'spitter', ...$('bug', 2)], ['spitter', ...$('bug', 4), 'spitter', ...$('bug', 6)]],
  [$('sniper', 3), ['monster', 'monster', 'sniper', 'monster', 'sniper'], ['sniper', 'monster', 'sniper', 'monster', 'monster', 'sniper', 'monster']],
  [$('cube', 3), ['turret', 'cube', 'cube', 'turret', 'cube'], ['cube', 'turret', 'cube', 'cube', 'turret', 'cube']],
  null,
  [$('ray', 3), ['ray', 'trooper', 'trooper', 'ray', 'ray'], ['ray', 'ray', 'trooper', 'echo', 'ray', 'trooper', 'ray', 'echo']],
  null,
]
/** Кого Страж зовёт на помощь, когда теряет узел. */
const GUARD = [['drone', 'drone'], ['heavy', 'drone'], ['spider', 'spider', 'drone']]
/** Кто занимает место далеко от игрока. */
const FAR = { sniper: 20, ray: 18, turret: 15, spitter: 14, cube: 13 }, CAP = 5

export class Waves {
  constructor(G) { this.G = G; this.seen = new Set(); this.enter(0) }
  enter(k) { this.k = k; this.set = WAVES[k]; this.done = 0; this.broken = []; this.list = []; this.ph = this.set ? 'calm' : 'boss'; this.T = 0; this.lock() }
  get total() { return this.set?.length ?? 0 }
  get busy() { return this.ph === 'warn' || this.ph === 'fight' }
  get alive() { return this.G.foes.filter((f) => f.wv && f.hp > 0) }
  get left() { return this.list.length + this.alive.length }
  /** Пока идёт волна, узлы закрыты: две волны сразу не бывает. */
  lock() { const b = this.busy; for (const p of this.G.level?.pylons ?? []) if (p.i === this.k && p.alive) { p.shielded = b; p.g.children[0].material.emissiveIntensity = b ? 0.25 : 1.7 } }
  node(p) {
    this.broken.push(p); if (!this.set) return GUARD[(this.broken.length - 1) % 3].forEach((t, i) => this.G.queue.push({ at: this.G.t + 0.9 + i * 0.6, f: () => this.G.sector === this.k && !this.G.player.dead && this.put(t) })); this.start(this.done)
  }
  start(n) {
    const G = this.G; this.done = n; this.list = [...this.set[n]]; this.ph = 'warn'; this.T = 2.1; this.lock(); G.audio.alarm()
    // в биосекторе и криосекторе капсулы не выдерживают: одна лопается сама
    if (n > 0 && (this.k === 6 || this.k === 7)) G.queue.push({ at: G.t + 1.5, f: () => this.G.sector === this.k && !this.G.player.dead && this.G.caps.auto() })
    const kinds = [...new Set(this.list)]; G.hud.card(`ВОЛНА ${n + 1} ИЗ ${this.total}`, kinds.map((t) => NAMES[t][0]).join(' · ')); const nw = kinds.find((t) => !this.seen.has(t)); for (const t of kinds) this.seen.add(t); if (nw) G.hud.toast(`<b>${NAMES[nw][0]}.</b> ${NAMES[nw][1]}`, 6)
  }
  /** Место для врага: впереди или по кругу, не в пробоине и не вплотную. */
  spot(t) {
    const G = this.G, P = G.player, x = SECTORS[this.k], lo = x.s0 + ZONE + 3, hi = x.s1 - 14, far = FAR[t] ?? 10; let s = lo, a = 0
    for (let i = 0; i < 24; i++) { const ahead = P.s + far > hi ? -1 : i > 12 || Math.random() < 0.2 ? (Math.random() < 0.5 ? 1 : -1) : 1; s = clamp(P.s + ahead * (far + rand(0, 6)), lo, hi); a = wrap(P.a + (Math.random() < 0.5 ? 1 : -1) * rand(0.5, 2.7)); if (Math.abs(s - P.s) < 5 && i < 20) continue; if (!TYPES[t].fly && inHole(s, a, -0.9)) continue; if (this.alive.some((f) => Math.hypot(f.s - s, wrap(f.a - a) * 5) < 2.4)) continue; break }
    return [s, a]
  }
  put(t) { const [s, a] = this.spot(t), f = this.G.spawn(t, s, a / D); f.wv = true; return f }
  update(dt) {
    const G = this.G; if (G.state !== 'play' || G.player.dead || !this.busy) return; this.T -= dt
    if (this.ph === 'warn') { if (this.T > 0) return; this.ph = 'fight'; this.T = 0 }
    const al = this.alive; if (this.list.length) { if (this.T <= 0 && al.length < CAP) { this.put(this.list.shift()); this.T = al.length > 2 ? 1.5 : 0.7 } return }
    if (!al.length) return this.clear()
    // отставшего врага станция переносит ближе, искать его по всему отсеку не нужно
    if (!G.inSafe) for (const f of al) { f.far = Math.abs(f.s - G.player.s) > 38 ? (f.far ?? 0) + dt : 0; if (f.far > 4 && !f.rag) { f.far = 0; [f.s, f.a] = this.spot(f.type); f.vs = f.vc = 0; f.tg = null; f.place(); f.u.in.value = 0; G.fx.flash(f.pos, 0x5080ff, 20, 4); G.audio.zap(6) } }
  }
  clear() {
    const G = this.G, P = G.player; this.done++; const last = this.done >= this.total; this.ph = last ? 'done' : 'calm'; this.lock(); G.fx.clearFoeShots(); G.addScore(250); G.ckScore = G.score; for (let i = 0; i < (P.hp < 60 ? 2 : 1); i++) G.level.drop(P.mid, 0, 0, 0, 'hp'); G.audio.win()
    if (last) { G.level.openDoor(this.k); G.hud.card('ОТСЕК ЧИСТ', 'Дверь открыта. Можно не спешить') } else G.hud.card('ВОЛНА ОТБИТА', 'Затишье. Следующая начнётся, когда разобьёшь узел')
  }
  objective() {
    const S = SECTORS[this.k], G = this.G, n = this.total; if (this.busy) return [`Волна ${this.done + 1} из ${n}`, G.inSafe ? `Ты в безопасности. Ждут за завесой: ${this.left}` : `Осталось врагов: ${this.left}`]
    if (this.ph === 'done') return ['Дверь открыта', 'Беги в следующий отсек']; if (G.inSafe) return ['Тихая палуба', S.name]; return [this.done ? 'Затишье' : S.name, `Разбей узел, начнётся волна ${this.done + 1} из ${n}`]
  }
}

/** Отдых на палубе: скамья, музыкальная станция, лечение. */
const TRACKS = [['amber', 'Янтарный дрейф'], ['neon', 'Невесомость'], ['ice', 'Криосон'], ['aqua', 'Глубина'], ['bio', 'Оранжерея'], ['mist', 'Туман'], ['rift', 'Разлом'], ['void', 'Горизонт событий'], ['data', 'Архив'], ['industrial', 'Магистраль'], ['forge', 'Плавильня'], ['core', 'Реактор']]
export class Rest {
  constructor(G) { this.G = G; this.on = false; this.T = 0 }
  update(dt, I) {
    const G = this.G, P = G.player, d = G.level.decks[G.sector], safe = G.inSafe && !P.dead; G.audio.calm = safe ? 1 : 0
    if (safe !== this.on) { this.on = safe; this.T = 0; if (safe && G.state === 'play') G.audio.shield(); if (!safe) this.hint(null) } if (!safe) return; this.T += dt; P.hp = Math.min(100, P.hp + dt * 7); P.energy = Math.min(100, P.energy + dt * 12)
    const near = (o, r) => Math.hypot(P.s - o.s, wrap(P.a - o.a) * 6) < r, mus = near(d.music, 2.1), bn = near(d.bench, 2.3); if (P.sit) { P.sit.t += dt; this.hint(P.sit.t < 5 ? '<kbd>G</kbd> встать · <kbd>M</kbd> сменить музыку' : null) } else this.hint(mus ? `<kbd>G</kbd> сменить музыку` : bn ? '<kbd>G</kbd> сесть' : null)
    if (I.track || (I.use && mus && !P.sit)) this.next(); else if (I.use && !P.sit && bn) P.sitDown(d)
  }
  next() { const A = this.G.audio, i = TRACKS.findIndex((t) => t[0] === A.theme), [t, n] = TRACKS[(i + 1) % TRACKS.length]; A.theme = t; A.bpm = SECTORS.find((x) => x.theme === t).bpm; A.step = 0; A.pick(); this.G.hud.toast('Играет: ' + n, 3) }
  hint(h) { const e = this.G.hud.e.use; if (this.h === h) return; this.h = h; if (h) e.innerHTML = h; e.classList.toggle('on', !!h) }
}
