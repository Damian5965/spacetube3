// Музыка синтезируется на лету. Оружие, взрывы, шаги и кино: сэмплы из tools/assets/sounds.py (слои Kenney CC0 + синтез);
// если сэмпл ещё не раскодирован, звучит простой синтез.
import { A } from './assets.js'
export class Audio {
  constructor() { this.vol = +(localStorage.getItem('st10.vol') ?? 0.7); this.bpm = 100; this.intensity = 0; this.theme = 'amber'; this.calm = 0; this.ck = 0 }
  start() {
    if (this.c) { this.c.resume(); return } try { this.c = new (window.AudioContext || window.webkitAudioContext)() } catch { return } const c = this.c
    this.out = c.createGain(); this.out.gain.value = this.vol; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; this.out.connect(comp).connect(c.destination)
    this.fxg = c.createGain(); this.fxg.gain.value = 0.9; this.mus = c.createGain(); this.mus.gain.value = 0.42
    const len = c.sampleRate * 2.4, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) } const rv = (this.rv = c.createConvolver()); rv.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.33; rv.connect(rg).connect(this.out)
    const mf = (this.mf = c.createBiquadFilter()); mf.type = 'lowpass'; mf.frequency.value = 20000; const sf = (this.sf = c.createBiquadFilter()); sf.type = 'lowpass'; sf.frequency.value = 20000; this.fxg.connect(this.out); this.fxg.connect(rv); this.mus.connect(mf).connect(this.out); mf.connect(rv)
    const nb = (this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1
    // гул станции
    const o1 = c.createOscillator(), o2 = c.createOscillator(), dg = c.createGain(), lp = c.createBiquadFilter(); o1.type = 'sawtooth'; o1.frequency.value = 41; o2.type = 'sawtooth'; o2.frequency.value = 41.6; lp.type = 'lowpass'; lp.frequency.value = 130; dg.gain.value = 0.16; o1.connect(lp); o2.connect(lp); lp.connect(dg).connect(this.out); o1.start(); o2.start()
    this.next = c.currentTime + 0.1; this.step = 0
    // сэмплы идут своим каналом: мягкий компрессор держит плотность, музыка под выстрелы не проседает
    const sc = c.createDynamicsCompressor(); sc.threshold.value = -12; sc.ratio.value = 5; sc.attack.value = 0.002; sc.release.value = 0.12; this.smp = c.createGain(); this.smp.gain.value = 0.85; this.master = c.createGain(); this.master.gain.value = this.vol; this.smp.connect(sf).connect(sc).connect(this.master).connect(c.destination); const sr = c.createGain(); sr.gain.value = 0.16; this.smp.connect(sr).connect(rv)
    this.buf = {}; this.live = new Set(); this.last = {}
    for (const n in A.sfx) c.decodeAudioData(A.sfx[n].slice(0)).then((b) => { const d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 0.004) i++; this.buf[n] = { b, o: Math.max(0, i / b.sampleRate - 0.001) } }).catch(() => {}) // o: тишина, которую добавил кодек
  }
  /** Сыграть сэмпл. Возвращает false, если его ещё нет. */
  sfx(n, { vol = 1, rate = 1, at = 0, pan = 0 } = {}) { const c = this.c, x = this.buf?.[n]; if (!c || !x) return false; const s = c.createBufferSource(), g = c.createGain(), T = c.currentTime + at; s.buffer = x.b; s.playbackRate.value = rate * (this.rk ?? 1); g.gain.value = vol; s.connect(g); if (pan) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.smp) } else g.connect(this.smp); s.start(T, x.o); if (x.b.duration > 1.3) { const e = { s, g }; this.live.add(e); s.onended = () => this.live.delete(e) } return true }
  /** Случайный вариант без повтора подряд, с лёгким разбросом высоты. */
  any(n, k, vol = 1, spread = 0.05, o = {}) { let i; do i = (Math.random() * k) | 0; while (k > 1 && i === this.last?.[n]); if (this.last) this.last[n] = i; return this.sfx(n + i, { vol, ...o, rate: (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * spread) }) }
  /** Замедление: выстрелы ниже тоном, музыка уходит под воду, слышно сердце. */
  slowmo(on) { this.rk = on ? 0.62 : 1; if (!this.c) return; const T = this.c.currentTime; this.mf.frequency.setTargetAtTime(on ? 420 : 20000, T, on ? 0.06 : 0.25); clearInterval(this.hb); if (on) { this.sfx('flip', { vol: 0.5, rate: 0.8 }); const b = () => { this.tone(62, 38, 0.16, 0.5, 'sine'); this.tone(56, 34, 0.18, 0.36, 'sine', 0.19) }; b(); this.hb = setInterval(b, 760); setTimeout(() => this.rk < 1 && this.slowmo(false), 6000) } }
  /** В космосе звука почти нет: только дыхание и пульс. */
  vacuum(on) { if (!this.c) return; const T = this.c.currentTime; if (on) { this.sfx('door', { vol: 0.8, rate: 1.7 }); this.noise(0.9, 0.5, 3200, 300, 0.7, 'bandpass') } for (const f of [this.mf, this.sf]) f.frequency.setTargetAtTime(on ? 190 : 20000, T + (on ? 0.25 : 0), on ? 0.12 : 0.2); if (on) { this.tone(58, 36, 0.18, 0.5, 'sine', 0.6); this.tone(58, 36, 0.18, 0.5, 'sine', 1.2) } }
  /** Шум уходящего воздуха у пробоины, k: 0…1. */
  hiss(k) { const c = this.c; if (!c) return; if (!this.hs) { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.nb; n.loop = true; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.7; g.gain.value = 0; n.connect(f).connect(g).connect(this.fxg); n.start(); this.hs = { f, g } } this.hs.g.gain.setTargetAtTime(k * 0.13, c.currentTime, 0.15); this.hs.f.frequency.setTargetAtTime(500 + k * 1500, c.currentTime, 0.2) }
  cut() { for (const e of this.live ?? []) { e.g.gain.setTargetAtTime(0, this.c.currentTime, 0.06); e.s.stop(this.c.currentTime + 0.4) } }
  pump(k, t = 0.25) { if (!this.mus) return; const g = this.mus.gain, T = this.c.currentTime; g.cancelScheduledValues(T); g.setTargetAtTime(this.mv * (1 - k), T, 0.01); g.setTargetAtTime(this.mv, T + 0.07, t) }
  setVol(v) { this.vol = v; localStorage.setItem('st10.vol', v); if (this.out) for (const g of [this.out, this.master]) g.gain.setTargetAtTime(v, this.c.currentTime, 0.05) }
  duck(p) { if (this.mus) this.mus.gain.setTargetAtTime(p ? 0.12 : this.mv, this.c.currentTime, p ? 0.2 : 0.6) }
  tone(f0, f1, t, g, type = 'square', at = 0, dst) { const c = this.c; if (!c) return; const o = c.createOscillator(), a = c.createGain(), T = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), T + t); a.gain.setValueAtTime(0.0001, T); a.gain.linearRampToValueAtTime(g, T + 0.004); a.gain.exponentialRampToValueAtTime(0.0001, T + t); o.connect(a).connect(dst ?? this.fxg); o.start(T); o.stop(T + t + 0.02) }
  noise(t, g, f0, f1, q = 0.8, type = 'lowpass', at = 0, dst) { const c = this.c; if (!c) return; const n = c.createBufferSource(), a = c.createGain(), f = c.createBiquadFilter(), T = c.currentTime + at; n.buffer = this.nb; n.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, T); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), T + t); a.gain.setValueAtTime(g, T); a.gain.exponentialRampToValueAtTime(0.0001, T + t); n.connect(f).connect(a).connect(dst ?? this.fxg); n.start(T, Math.random()); n.stop(T + t + 0.02) }
  blaster() { const L = (this.side = !this.side); if (this.any('blaster', 5, 0.62, 0.035, { pan: L ? -0.16 : 0.16 })) return; const k = 0.95 + Math.random() * 0.1; this.tone(1250 * k, 170, 0.13, 0.13, 'sawtooth'); this.tone(2400 * k, 400, 0.05, 0.06); this.noise(0.05, 0.12, 6000, 1200) }
  scatter() { if (this.any('scatter', 3, 0.95)) return this.pump(0.35); this.tone(520, 60, 0.3, 0.22, 'sawtooth'); this.noise(0.28, 0.4, 3800, 200); this.tone(110, 40, 0.3, 0.35, 'sine') }
  rocket() { if (this.any('rocket', 2, 0.85)) return this.pump(0.25); this.noise(0.7, 0.3, 500, 2600, 1.5, 'bandpass'); this.tone(160, 60, 0.3, 0.25, 'sawtooth') }
  arc(soft) { if (this.any('arc', 6, soft ? 0.22 : 0.5, 0.09)) return; this.noise(0.09, soft ? 0.12 : 0.2, 7000, 2500, 3, 'bandpass'); this.tone(90 + Math.random() * 60, 60, 0.09, soft ? 0.06 : 0.14, 'sawtooth'); this.tone(2600 + Math.random() * 1600, 900, 0.05, 0.035, 'square') }
  rail() { if (this.any('rail', 2, 1, 0.02)) return this.pump(0.6, 0.45); this.tone(3200, 90, 0.35, 0.22, 'sawtooth'); this.tone(95, 28, 0.6, 0.6, 'sine'); this.noise(0.5, 0.5, 9000, 300); this.tone(1800, 2400, 0.7, 0.03, 'triangle', 0.08) }
  hole(big) { if (this.sfx(big ? 'hole_open' : 'hole_shot', { vol: big ? 0.8 : 0.95 })) return this.pump(0.5, 0.7); this.tone(48, 150, 1.6, 0.4, 'sine'); this.tone(410, 60, 1.3, 0.12, 'sawtooth'); this.noise(big ? 2.2 : 0.8, 0.28, 300, 2400, 3, 'bandpass') }
  holeEnd() { if (this.sfx('hole_end')) return this.pump(0.7, 0.6); this.explode(1.3) }
  whale() { for (const [f, t] of [[92, 0], [61, 2.4]]) { this.tone(f, f * 0.62, 3.4, 0.16, 'sine', t); this.tone(f * 2.02, f * 1.3, 3, 0.05, 'triangle', t + 0.1) } }
  /** Стекло капсулы: звонкий удар, хруст и шипение выходящей жидкости. */
  glass() { if (this.any('block', 3, 0.85, 0.05, { rate: 0.5 }) && this.sfx('impact', { vol: 0.55, rate: 1.35 })) return; this.tone(1900, 620, 0.22, 0.12, 'triangle'); this.noise(0.3, 0.16, 8000, 2600, 1.4, 'highpass') }
  splash(k = 1) { if (this.sfx('splash', { vol: 0.5 * k, rate: 0.95 + Math.random() * 0.15 })) { this.any('bubbles', 1, 0.22 * k, 0.08, { rate: 1 }); return } this.noise(0.5, 0.24 * k, 1800, 380, 0.9, 'lowpass'); this.tone(180, 70, 0.3, 0.12, 'sine') }
  gate() { this.any('zap', 4, 0.8); this.any('block', 3, 0.5, 0.05, { rate: 0.7 }) }
  clang() { this.any('land', 3, 0.9, 0.05, { rate: 1.3 }); this.any('block', 3, 0.35, 0.05, { rate: 0.6 }) }
  flame(wet) { if (this.any('flame', 2, 0.32, 0.08, { rate: wet ? 1.5 : 1 })) return; this.noise(0.9, 0.16, 700, 300, 0.8, 'lowpass'); this.noise(0.35, 0.09, 2600, 900, 1, 'bandpass') }
  zap(d = 5) { if (this.any('zap', 4, 0.7 / (1 + d * 0.16), 0.1)) return; const g = 0.16 / (1 + d * 0.16); this.noise(0.08, g, 8000, 3000, 3, 'bandpass'); this.tone(130, 80, 0.12, g * 0.7, 'sawtooth') }
  spit() { this.tone(210, 640, 0.14, 0.12, 'triangle'); this.noise(0.2, 0.16, 500, 1500, 5, 'bandpass') }
  explode(k = 1) { const N = k > 1.2 ? this.sfx('boom_big', { vol: 0.95, rate: 0.95 + Math.random() * 0.1 }) : this.any('boom', 4, Math.min(1, 0.45 + k * 0.45), 0.07, { rate: 1.12 - k * 0.12 }); if (N) return this.pump(Math.min(0.6, 0.35 * k)); this.noise(0.9 * k, 0.75 * Math.min(1, k), 2200, 60); this.tone(120, 26, 0.65, 0.6 * Math.min(1, k), 'sine'); this.noise(0.12, 0.35, 8000, 900) }
  hit() { if (this.any('hit', 5, 0.26, 0.08)) return; this.tone(900, 500, 0.05, 0.07, 'triangle'); this.noise(0.05, 0.1, 5000, 2000, 2, 'bandpass') }
  hurt() { if (this.any('hurt', 2, 0.9)) return; this.tone(260, 70, 0.25, 0.3, 'sawtooth'); this.noise(0.2, 0.3, 1800, 200) }
  step1(run) { if (this.any('step', 6, 0.3 * run, 0.06, { pan: (this.fs = !this.fs) ? -0.1 : 0.1 })) return; const p = 0.85 + Math.random() * 0.3; this.tone(150 * p, 70, 0.07, 0.11 * run, 'triangle'); this.noise(0.05, 0.09 * run, 2600 * p, 700, 3, 'bandpass'); this.tone(820 * p, 780, 0.12, 0.016 * run, 'sine') }
  jump() { if (this.sfx('jump', { vol: 0.5 })) return; this.tone(190, 520, 0.16, 0.12, 'triangle'); this.noise(0.18, 0.12, 900, 3000, 1, 'bandpass') }
  flip() { if (this.sfx('flip', { vol: 0.7 })) return; this.tone(120, 700, 0.55, 0.16, 'sine'); this.noise(0.6, 0.2, 300, 3400, 1.2, 'bandpass') }
  land(k = 1) { if (this.any('land', 3, Math.min(1, 0.5 * k + 0.1))) return; this.tone(110, 45, 0.16, 0.35 * k, 'sine'); this.noise(0.09, 0.22 * k, 2400, 400); this.tone(640, 600, 0.25, 0.03, 'sine') }
  dash() { if (this.any('dash', 2, 0.6)) return; this.noise(0.3, 0.25, 700, 3000, 1.2, 'bandpass') }
  pick(hp) { const b = hp ? 520 : 700; [0, 0.05, 0.1].forEach((t, i) => this.tone(b * [1, 1.25, 1.5][i], b * [1, 1.25, 1.5][i], 0.12, 0.09, 'triangle', t)) }
  shield() { if (this.sfx('shield', { vol: 0.5 })) return; this.tone(220, 440, 0.25, 0.13, 'triangle') }
  block() { if (this.any('block', 3, 0.6)) return; this.tone(1500, 600, 0.15, 0.13, 'triangle'); this.noise(0.08, 0.15, 6000, 3000, 2, 'bandpass') }
  empty() { this.tone(140, 120, 0.08, 0.12, 'square') }
  foe() { if (this.any('foe', 4, 0.4, 0.06)) return; this.tone(420, 130, 0.17, 0.09, 'sawtooth') }
  beep() { this.tone(1100, 1100, 0.07, 0.13, 'square') }
  servo() { this.tone(180 + Math.random() * 120, 320, 0.09, 0.03, 'sawtooth') }
  scream() { if (this.any('scream', 2, 0.7, 0.08)) return; const c = this.c; if (!c) return; for (const [f, g] of [[330, 0.2], [495, 0.12], [710, 0.1]]) { this.tone(f * 1.5, f * 0.55, 1.1, g, 'sawtooth') } this.noise(1.1, 0.45, 1500, 700, 5, 'bandpass'); this.noise(0.9, 0.3, 3100, 1800, 7, 'bandpass') }
  moan() { this.tone(150, 105, 0.9, 0.07, 'sawtooth'); this.noise(0.8, 0.07, 600, 380, 6, 'bandpass') }
  door() { if (this.sfx('door', { vol: 0.8 })) return; this.noise(1.6, 0.35, 200, 900, 1.5, 'bandpass'); this.tone(60, 95, 1.4, 0.3, 'sawtooth'); [0.1, 0.4, 0.7].forEach((t) => this.tone(880, 880, 0.12, 0.08, 'square', t)); this.noise(0.4, 0.4, 3000, 200, 1, 'lowpass', 1.3) }
  alarm() { [0, 0.45, 0.9].forEach((t) => this.tone(520, 380, 0.36, 0.12, 'sawtooth', t)) }
  boss() { this.sfx('impact', { vol: 0.9 }); this.tone(70, 32, 2, 0.6, 'sawtooth'); this.noise(1.8, 0.4, 900, 90) }
  win() { [0, 4, 7, 12, 16, 19].forEach((n, i) => this.tone(262 * 2 ** (n / 12), 262 * 2 ** (n / 12), 0.7, 0.12, 'triangle', i * 0.13)) }
  /** Планировщик музыки: бас, арпеджио, ударные; плотность растёт в бою. */
  music(level) {
    const c = this.c; if (!c || c.state !== 'running') return; if (this.ck !== this.calm) { this.ck = this.calm; this.duck(false) } if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05
    while (this.next < c.currentTime + 0.12) {
      const at = this.next - c.currentTime, s = this.step % 64, bar = Math.floor(s / 16), d = 60 / this.bpm / 4, I = this.intensity, calm = this.calm > 0, club = this.theme === 'neon' && !calm, core = !calm && ['core', 'void', 'forge', 'data'].includes(this.theme)
      const root = { amber: 45, industrial: 43, neon: 45, ice: 40, core: 41, forge: 38, bio: 47, rift: 40, void: 36, mist: 38, aqua: 43, data: 42 }[this.theme], prog = { amber: [0, -4, 3, -2], industrial: [0, 0, 1, -2], neon: [0, -4, 3, -5], ice: [0, 5, -4, -2], core: [0, 1, 0, -2], forge: [0, 0, 3, 1], bio: [0, 5, -2, 3], rift: [0, -4, 1, -2], void: [0, 1, 3, -1], mist: [0, 1, -2, 0], aqua: [0, 5, 3, -4], data: [0, 0, 3, -2] }[this.theme][bar], hz = (n) => 440 * 2 ** ((n - 69) / 12), b = root + prog
      if (s % 16 === 0) for (const n of [12, 15 + (prog === 3 || prog === -4 ? 1 : 0), 19]) this.pad(hz(b + n), d * 16, at)
      if (calm) this.quiet(s, b, d, at, hz, level); else if (club ? s % 2 === 0 && s % 4 !== 0 : [0, 3, 6, 10, 12].includes(s % 16)) this.tone(hz(b - (s % 8 === 6 ? 0 : 12)), hz(b - 12), d * 1.7, 0.26, 'sawtooth', at, this.bassF())
      if (!calm) if (!['ice', 'aqua', 'mist'].includes(this.theme) || s % 2 === 0) { const ar = [0, 7, 12, 15, 19, 15, 12, 7][(s * (club ? 3 : 1)) % 8]; if (I > 0.25 || s % 4 === 0 || club) this.tone(hz(b + 24 + ar), hz(b + 24 + ar), d * 1.5, 0.028 + I * 0.02, 'square', at, this.mus) }
      if (!calm && (club || I > 0.3 || core) && s % 4 === 0) { this.tone(150, 38, 0.22, 0.6, 'sine', at, this.mus); if (level) setTimeout(() => (level.beat.value = 1), at * 1000) } else if (!calm && s % 4 === 0 && level) setTimeout(() => (level.beat.value = 0.5), at * 1000)
      if (!calm && (club || I > 0.3) && s % 8 === 4) this.noise(0.16, 0.3, 4200, 900, 1, 'bandpass', at, this.mus); if (!calm && (club || I > 0.15) && s % 2 === (club ? 0 : 1)) this.noise(0.035, 0.1, 9000, 7000, 1, 'highpass', at, this.mus)
      this.step++; this.next += d
    }
  }
  /** Спокойная версия темы: без ударных, долгий бас, колокольчики с эхом. */
  quiet(s, b, d, at, hz, level) {
    if (s % 16 === 0) { this.tone(hz(b - 12), hz(b - 12), d * 15, 0.2, 'sine', at, this.mus); this.tone(hz(b), hz(b), d * 12, 0.05, 'triangle', at, this.mus); if (level) setTimeout(() => (level.beat.value = 0.45), at * 1000) }
    const m = [12, -1, -1, 19, -1, -1, 24, -1, 22, -1, -1, 15, -1, 19, -1, -1][s % 16]; if (m < 0 || (s > 31 && s % 16 === 3)) return; const n = b + 12 + m + (s >= 48 && s % 16 === 6 ? 3 : 0), g = 0.075; for (let i = 0; i < 4; i++) { const t = at + i * d * 3, k = g * 0.45 ** i; this.tone(hz(n), hz(n), 1.6, k, 'sine', t, this.mus); this.tone(hz(n + 12), hz(n + 12), 0.7, k * 0.3, 'triangle', t, this.mus) }
  }
  get mv() { return this.calm ? 0.62 : 0.42 }
  bassF() { if (!this._bf) { this._bf = this.c.createBiquadFilter(); this._bf.type = 'lowpass'; this._bf.Q.value = 6; this._bf.connect(this.mus) } this._bf.frequency.setTargetAtTime(260 + this.intensity * 900, this.c.currentTime, 0.3); return this._bf }
  pad(f, t, at) { const c = this.c, T = c.currentTime + at, a = c.createGain(), l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 900; a.gain.setValueAtTime(0.0001, T); a.gain.linearRampToValueAtTime(0.035, T + t * 0.35); a.gain.linearRampToValueAtTime(0.0001, T + t * 1.1); l.connect(a).connect(this.mus); for (const k of [0.996, 1.004]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * k; o.connect(l); o.start(T); o.stop(T + t * 1.15) } }
}
