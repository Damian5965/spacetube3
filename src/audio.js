// Весь звук синтезируется на лету: ни одного файла.
export class Audio {
  constructor() { this.vol = +(localStorage.getItem('st4.vol') ?? 0.7); this.bpm = 100; this.intensity = 0; this.theme = 'amber' }
  start() {
    if (this.c) { this.c.resume(); return } try { this.c = new (window.AudioContext || window.webkitAudioContext)() } catch { return } const c = this.c
    this.out = c.createGain(); this.out.gain.value = this.vol; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; this.out.connect(comp).connect(c.destination)
    this.fxg = c.createGain(); this.fxg.gain.value = 0.9; this.mus = c.createGain(); this.mus.gain.value = 0.42
    const len = c.sampleRate * 2.4, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2) } const rv = (this.rv = c.createConvolver()); rv.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.33; rv.connect(rg).connect(this.out)
    this.fxg.connect(this.out); this.fxg.connect(rv); this.mus.connect(this.out); this.mus.connect(rv)
    const nb = (this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1
    // гул станции
    const o1 = c.createOscillator(), o2 = c.createOscillator(), dg = c.createGain(), lp = c.createBiquadFilter(); o1.type = 'sawtooth'; o1.frequency.value = 41; o2.type = 'sawtooth'; o2.frequency.value = 41.6; lp.type = 'lowpass'; lp.frequency.value = 130; dg.gain.value = 0.16; o1.connect(lp); o2.connect(lp); lp.connect(dg).connect(this.out); o1.start(); o2.start()
    this.next = c.currentTime + 0.1; this.step = 0
  }
  setVol(v) { this.vol = v; localStorage.setItem('st4.vol', v); if (this.out) this.out.gain.setTargetAtTime(v, this.c.currentTime, 0.05) }
  duck(p) { if (this.mus) this.mus.gain.setTargetAtTime(p ? 0.12 : 0.42, this.c.currentTime, 0.2) }
  tone(f0, f1, t, g, type = 'square', at = 0, dst) { const c = this.c; if (!c) return; const o = c.createOscillator(), a = c.createGain(), T = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), T + t); a.gain.setValueAtTime(0.0001, T); a.gain.linearRampToValueAtTime(g, T + 0.004); a.gain.exponentialRampToValueAtTime(0.0001, T + t); o.connect(a).connect(dst ?? this.fxg); o.start(T); o.stop(T + t + 0.02) }
  noise(t, g, f0, f1, q = 0.8, type = 'lowpass', at = 0, dst) { const c = this.c; if (!c) return; const n = c.createBufferSource(), a = c.createGain(), f = c.createBiquadFilter(), T = c.currentTime + at; n.buffer = this.nb; n.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, T); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), T + t); a.gain.setValueAtTime(g, T); a.gain.exponentialRampToValueAtTime(0.0001, T + t); n.connect(f).connect(a).connect(dst ?? this.fxg); n.start(T, Math.random()); n.stop(T + t + 0.02) }
  blaster() { const k = 0.95 + Math.random() * 0.1; this.tone(1250 * k, 170, 0.13, 0.13, 'sawtooth'); this.tone(2400 * k, 400, 0.05, 0.06); this.noise(0.05, 0.12, 6000, 1200) }
  scatter() { this.tone(520, 60, 0.3, 0.22, 'sawtooth'); this.noise(0.28, 0.4, 3800, 200); this.tone(110, 40, 0.3, 0.35, 'sine') }
  rocket() { this.noise(0.7, 0.3, 500, 2600, 1.5, 'bandpass'); this.tone(160, 60, 0.3, 0.25, 'sawtooth') }
  arc(soft) { this.noise(0.09, soft ? 0.12 : 0.2, 7000, 2500, 3, 'bandpass'); this.tone(90 + Math.random() * 60, 60, 0.09, soft ? 0.06 : 0.14, 'sawtooth'); this.tone(2600 + Math.random() * 1600, 900, 0.05, 0.035, 'square') }
  rail() { this.tone(3200, 90, 0.35, 0.22, 'sawtooth'); this.tone(95, 28, 0.6, 0.6, 'sine'); this.noise(0.5, 0.5, 9000, 300); this.tone(1800, 2400, 0.7, 0.03, 'triangle', 0.08) }
  hole(big) { this.tone(48, 150, 1.6, 0.4, 'sine'); this.tone(410, 60, 1.3, 0.12, 'sawtooth'); this.noise(big ? 2.2 : 0.8, 0.28, 300, 2400, 3, 'bandpass') }
  flame() { this.noise(0.9, 0.16, 700, 300, 0.8, 'lowpass'); this.noise(0.35, 0.09, 2600, 900, 1, 'bandpass') }
  zap(d = 5) { const g = 0.16 / (1 + d * 0.16); this.noise(0.08, g, 8000, 3000, 3, 'bandpass'); this.tone(130, 80, 0.12, g * 0.7, 'sawtooth') }
  spit() { this.tone(210, 640, 0.14, 0.12, 'triangle'); this.noise(0.2, 0.16, 500, 1500, 5, 'bandpass') }
  explode(k = 1) { this.noise(0.9 * k, 0.75 * Math.min(1, k), 2200, 60); this.tone(120, 26, 0.65, 0.6 * Math.min(1, k), 'sine'); this.noise(0.12, 0.35, 8000, 900) }
  hit() { this.tone(900, 500, 0.05, 0.07, 'triangle'); this.noise(0.05, 0.1, 5000, 2000, 2, 'bandpass') }
  hurt() { this.tone(260, 70, 0.25, 0.3, 'sawtooth'); this.noise(0.2, 0.3, 1800, 200) }
  step1(run) { const p = 0.85 + Math.random() * 0.3; this.tone(150 * p, 70, 0.07, 0.11 * run, 'triangle'); this.noise(0.05, 0.09 * run, 2600 * p, 700, 3, 'bandpass'); this.tone(820 * p, 780, 0.12, 0.016 * run, 'sine') }
  jump() { this.tone(190, 520, 0.16, 0.12, 'triangle'); this.noise(0.18, 0.12, 900, 3000, 1, 'bandpass') }
  flip() { this.tone(120, 700, 0.55, 0.16, 'sine'); this.noise(0.6, 0.2, 300, 3400, 1.2, 'bandpass') }
  land(k = 1) { this.tone(110, 45, 0.16, 0.35 * k, 'sine'); this.noise(0.09, 0.22 * k, 2400, 400); this.tone(640, 600, 0.25, 0.03, 'sine') }
  dash() { this.noise(0.3, 0.25, 700, 3000, 1.2, 'bandpass') }
  pick(hp) { const b = hp ? 520 : 700; [0, 0.05, 0.1].forEach((t, i) => this.tone(b * [1, 1.25, 1.5][i], b * [1, 1.25, 1.5][i], 0.12, 0.09, 'triangle', t)) }
  shield() { this.tone(220, 440, 0.25, 0.13, 'triangle') }
  block() { this.tone(1500, 600, 0.15, 0.13, 'triangle'); this.noise(0.08, 0.15, 6000, 3000, 2, 'bandpass') }
  empty() { this.tone(140, 120, 0.08, 0.12, 'square') }
  foe() { this.tone(420, 130, 0.17, 0.09, 'sawtooth') }
  beep() { this.tone(1100, 1100, 0.07, 0.13, 'square') }
  servo() { this.tone(180 + Math.random() * 120, 320, 0.09, 0.03, 'sawtooth') }
  scream() { const c = this.c; if (!c) return; for (const [f, g] of [[330, 0.2], [495, 0.12], [710, 0.1]]) { this.tone(f * 1.5, f * 0.55, 1.1, g, 'sawtooth') } this.noise(1.1, 0.45, 1500, 700, 5, 'bandpass'); this.noise(0.9, 0.3, 3100, 1800, 7, 'bandpass') }
  moan() { this.tone(150, 105, 0.9, 0.07, 'sawtooth'); this.noise(0.8, 0.07, 600, 380, 6, 'bandpass') }
  door() { this.noise(1.6, 0.35, 200, 900, 1.5, 'bandpass'); this.tone(60, 95, 1.4, 0.3, 'sawtooth'); [0.1, 0.4, 0.7].forEach((t) => this.tone(880, 880, 0.12, 0.08, 'square', t)); this.noise(0.4, 0.4, 3000, 200, 1, 'lowpass', 1.3) }
  alarm() { [0, 0.45, 0.9].forEach((t) => this.tone(520, 380, 0.36, 0.12, 'sawtooth', t)) }
  boss() { this.tone(70, 32, 2, 0.6, 'sawtooth'); this.noise(1.8, 0.4, 900, 90) }
  win() { [0, 4, 7, 12, 16, 19].forEach((n, i) => this.tone(262 * 2 ** (n / 12), 262 * 2 ** (n / 12), 0.7, 0.12, 'triangle', i * 0.13)) }
  /** Планировщик музыки: бас, арпеджио, ударные; плотность растёт в бою. */
  music(level) {
    const c = this.c; if (!c || c.state !== 'running') return; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05
    while (this.next < c.currentTime + 0.12) {
      const at = this.next - c.currentTime, s = this.step % 64, bar = Math.floor(s / 16), d = 60 / this.bpm / 4, I = this.intensity, club = this.theme === 'neon', core = ['core', 'void', 'forge'].includes(this.theme)
      const root = { amber: 45, industrial: 43, neon: 45, ice: 40, core: 41, forge: 38, bio: 47, rift: 40, void: 36 }[this.theme], prog = { amber: [0, -4, 3, -2], industrial: [0, 0, 1, -2], neon: [0, -4, 3, -5], ice: [0, 5, -4, -2], core: [0, 1, 0, -2], forge: [0, 0, 3, 1], bio: [0, 5, -2, 3], rift: [0, -4, 1, -2], void: [0, 1, 3, -1] }[this.theme][bar], hz = (n) => 440 * 2 ** ((n - 69) / 12), b = root + prog
      if (s % 16 === 0) for (const n of [12, 15 + (prog === 3 || prog === -4 ? 1 : 0), 19]) this.pad(hz(b + n), d * 16, at)
      if (club ? s % 2 === 0 && s % 4 !== 0 : [0, 3, 6, 10, 12].includes(s % 16)) this.tone(hz(b - (s % 8 === 6 ? 0 : 12)), hz(b - 12), d * 1.7, 0.26, 'sawtooth', at, this.bassF())
      if (this.theme !== 'ice' || s % 2 === 0) { const ar = [0, 7, 12, 15, 19, 15, 12, 7][(s * (club ? 3 : 1)) % 8]; if (I > 0.25 || s % 4 === 0 || club) this.tone(hz(b + 24 + ar), hz(b + 24 + ar), d * 1.5, 0.028 + I * 0.02, 'square', at, this.mus) }
      if ((club || I > 0.3 || core) && s % 4 === 0) { this.tone(150, 38, 0.22, 0.6, 'sine', at, this.mus); if (level) setTimeout(() => (level.beat.value = 1), at * 1000) } else if (s % 4 === 0 && level) setTimeout(() => (level.beat.value = 0.5), at * 1000)
      if ((club || I > 0.3) && s % 8 === 4) this.noise(0.16, 0.3, 4200, 900, 1, 'bandpass', at, this.mus); if ((club || I > 0.15) && s % 2 === (club ? 0 : 1)) this.noise(0.035, 0.1, 9000, 7000, 1, 'highpass', at, this.mus)
      this.step++; this.next += d
    }
  }
  bassF() { if (!this._bf) { this._bf = this.c.createBiquadFilter(); this._bf.type = 'lowpass'; this._bf.Q.value = 6; this._bf.connect(this.mus) } this._bf.frequency.setTargetAtTime(260 + this.intensity * 900, this.c.currentTime, 0.3); return this._bf }
  pad(f, t, at) { const c = this.c, T = c.currentTime + at, a = c.createGain(), l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 900; a.gain.setValueAtTime(0.0001, T); a.gain.linearRampToValueAtTime(0.035, T + t * 0.35); a.gain.linearRampToValueAtTime(0.0001, T + t * 1.1); l.connect(a).connect(this.mus); for (const k of [0.996, 1.004]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * k; o.connect(l); o.start(T); o.stop(T + t * 1.15) } }
}
