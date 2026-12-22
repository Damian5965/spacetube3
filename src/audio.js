// Синтезированный звук: файлов нет, всё на WebAudio.
export class Audio {
  constructor() { this.muted = localStorage.getItem('st-mute') === '1'; }
  start() {
    if (this.ctx) return this.ctx.resume();
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.out = C.createGain(); this.out.gain.value = this.muted ? 0 : 0.5;
    const comp = C.createDynamicsCompressor(); this.out.connect(comp).connect(C.destination);
    const nb = this.noise = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // гул корабля
    this.amb = C.createGain(); this.amb.gain.value = 0.16; this.amb.connect(this.out); this.ambF = C.createBiquadFilter(); this.ambF.type = 'lowpass'; this.ambF.frequency.value = 220; this.ambF.connect(this.amb);
    for (const f of [41.2, 41.5, 61.8, 82.6]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = C.createGain(); g.gain.value = 0.22; o.connect(g).connect(this.ambF); o.start(); }
    const n = C.createBufferSource(); n.buffer = nb; n.loop = true; const nf = C.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 400; const ng = C.createGain(); ng.gain.value = 0.08; n.connect(nf).connect(ng).connect(this.amb); n.start();
    this.beat = 0; this.next = C.currentTime + 0.1; this.intensity = 0;
  }
  toggle() { this.muted = !this.muted; localStorage.setItem('st-mute', this.muted ? '1' : '0'); if (this.out) this.out.gain.value = this.muted ? 0 : 0.5; return this.muted; }
  tone(f0, f1, dur, type = 'square', vol = 0.2, at = 0) {
    const C = this.ctx; if (!C) return; const t = C.currentTime + at, o = C.createOscillator(), g = C.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur);
  }
  hiss(dur, freq, vol = 0.3, type = 'lowpass', end = freq, at = 0) {
    const C = this.ctx; if (!C) return; const t = C.currentTime + at, s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, end), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur);
  }
  step() { this.tone(150, 60, 0.07, 'square', 0.05); this.hiss(0.05, 2600, 0.05, 'bandpass'); }
  shoot(w) { if (w === 0) { this.tone(980, 210, 0.12, 'sawtooth', 0.1); this.hiss(0.06, 5000, 0.1, 'highpass'); } else if (w === 1) { this.tone(420, 70, 0.22, 'sawtooth', 0.16); this.hiss(0.18, 3000, 0.25, 'lowpass', 400); } else { this.tone(120, 50, 0.4, 'sawtooth', 0.2); this.hiss(0.5, 900, 0.3, 'bandpass', 2400); } }
  hit() { this.tone(1700, 900, 0.05, 'triangle', 0.1); }
  boom(k = 1) { this.hiss(0.8 * k, 1800, 0.55 * Math.min(1.4, k), 'lowpass', 60); this.tone(130, 28, 0.6 * k, 'sine', 0.5); }
  hurt() { this.tone(210, 70, 0.25, 'sawtooth', 0.25); this.hiss(0.2, 900, 0.25); }
  jump() { this.tone(180, 420, 0.14, 'sine', 0.15); this.hiss(0.18, 1200, 0.12, 'bandpass', 3000); }
  flip() { this.tone(90, 520, 0.4, 'triangle', 0.22); }
  land() { this.tone(110, 45, 0.16, 'square', 0.14); this.hiss(0.08, 1500, 0.12); }
  pickup() { this.tone(660, 660, 0.07, 'sine', 0.14); this.tone(990, 990, 0.12, 'sine', 0.14, 0.07); }
  gate() { this.hiss(1.2, 300, 0.4, 'bandpass', 1400); this.tone(60, 120, 1.1, 'sawtooth', 0.12); this.tone(523, 523, 0.14, 'triangle', 0.15); this.tone(784, 784, 0.25, 'triangle', 0.15, 0.14); }
  enemyShot() { this.tone(520, 130, 0.16, 'square', 0.06); }
  music(fight) {
    const C = this.ctx; if (!C) return; this.intensity += ((fight ? 1 : 0.25) - this.intensity) * 0.02; this.ambF.frequency.value = 200 + this.intensity * 320;
    const root = [55, 55, 65.4, 49][(this.beat >> 4) % 4];
    while (this.next < C.currentTime + 0.15) {
      const b = this.beat++, at = Math.max(0, this.next - C.currentTime); this.next += 60 / 116 / 4;
      if (b % 2 === 0) this.tone(root * [1, 1, 2, 1, 1.5, 1, 2, 1][(b >> 1) % 8], root, 0.13, 'sawtooth', 0.05 + 0.05 * this.intensity, at);
      if (this.intensity > 0.5) { if (b % 4 === 0) this.tone(120, 38, 0.14, 'sine', 0.3, at); if (b % 8 === 4) this.hiss(0.12, 2200, 0.13, 'bandpass', 1200, at); if (b % 2) this.hiss(0.03, 8000, 0.04, 'highpass', 8000, at); }
    }
  }
}
