// Клавиатура + мышь. Если захват курсора недоступен, работает прицел «по курсору»; геймпад — тоже.
export class Input {
  constructor(el) {
    this.k = new Set(); this.hit = new Set(); this.dx = this.dy = 0; this.fire = this.alt = false; this.locked = false; this.el = el; this.sens = +(localStorage.getItem('st10.sens') ?? 1); this.cx = this.cy = 0; this.wheel = 0; this.free = false; this.active = false
    addEventListener('keydown', (e) => { if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.active) e.preventDefault(); if (!e.repeat) this.hit.add(e.code); this.k.add(e.code) }); addEventListener('keyup', (e) => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); this.fire = this.alt = false })
    addEventListener('mousemove', (e) => { if (this.locked) { if (Math.abs(e.movementX) < 400) { this.dx += e.movementX; this.dy += e.movementY } } else { this.cx = (e.clientX / innerWidth) * 2 - 1; this.cy = (e.clientY / innerHeight) * 2 - 1 } })
    el.addEventListener('mousedown', (e) => { if (!this.active) return; if (!this.locked) this.lock(); if (e.button === 0) this.fire = true; if (e.button === 2) this.alt = true; if (e.button === 1 || e.button > 2) { e.preventDefault(); this.hit.add(e.button === 1 ? 'M1' : 'M4') } }); addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.alt = false })
    addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('wheel', (e) => { if (this.active) this.wheel += Math.sign(e.deltaY) }, { passive: true })
    document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === el; if (this.locked && !l) this.onUnlock?.(); this.locked = l; if (l) this.free = false }); document.addEventListener('pointerlockerror', () => { this.free = true })
  }
  lock() { try { const p = this.el.requestPointerLock?.(); p?.catch?.(() => { this.free = true }); if (!this.el.requestPointerLock) this.free = true } catch { this.free = true } }
  unlock() { this.quiet = true; document.exitPointerLock?.(); setTimeout(() => (this.quiet = false), 200) }
  poll(dt) {
    const k = this.k, h = this.hit, o = { x: (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), y: (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0), jump: h.has('Space'), dive: h.has('KeyV') || h.has('KeyX') || h.has('M4') || h.has('M1'), dash: h.has('KeyQ') || h.has('KeyE'), sprint: k.has('ShiftLeft') || k.has('ShiftRight'), fire: this.fire || k.has('KeyF'), alt: this.alt || k.has('KeyR'), weapon: h.has('Digit1') ? 1 : h.has('Digit2') ? 2 : h.has('Digit3') ? 3 : h.has('Digit4') ? 4 : h.has('Digit5') ? 5 : h.has('Digit6') ? 6 : 0, wheel: this.wheel, cam: h.has('KeyC'), use: h.has('KeyG'), track: h.has('KeyM'), pause: h.has('Escape') || h.has('KeyP'), any: h.size > 0, lx: this.dx * 0.0022 * this.sens, ly: this.dy * 0.0022 * this.sens }
    o.lx += ((k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0)) * dt * 2.4
    if (!this.locked && this.free) { const d = (x) => { const a = Math.abs(x); return a < 0.12 ? 0 : Math.sign(x) * (a - 0.12) ** 1.4 }; o.lx += d(this.cx) * dt * 4.2 * this.sens; o.ly += d(this.cy) * dt * 2.6 * this.sens }
    const g = navigator.getGamepads?.()[0]; if (g) { const z = (v) => (Math.abs(v) < 0.16 ? 0 : v), b = (i) => g.buttons[i]?.pressed, e = (i) => { const p = b(i), w = this['g' + i]; this['g' + i] = p; return p && !w }; o.x += z(g.axes[0]); o.y -= z(g.axes[1]); o.lx += z(g.axes[2]) * dt * 3; o.ly += z(g.axes[3]) * dt * 2.2; o.fire ||= b(7); o.alt ||= b(6); o.jump ||= e(0); o.dash ||= e(1); o.dive ||= e(2); o.sprint ||= b(10) || b(4); if (e(5)) o.wheel++; if (e(9)) o.pause = true; if (e(3)) o.cam = true; if (e(12)) o.use = true; if (e(15)) o.track = true }
    this.dx = this.dy = this.wheel = 0; h.clear(); return o
  }
}
