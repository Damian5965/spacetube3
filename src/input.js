import * as THREE from 'three';

export class Input {
  constructor(el) {
    this.keys = new Set(); this.pressed = new Set(); this.mouse = new THREE.Vector2(0, 0); this.fire = this.shield = false; this.stick = new THREE.Vector2(); this.touch = false; this.mouseIdle = 99;
    addEventListener('keydown', (e) => { if (e.target.closest?.('input,select,textarea')) return; if (!e.repeat) this.pressed.add(e.code); this.keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && !e.target.closest?.('button')) e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.fire = this.shield = false; });
    addEventListener('mousemove', (e) => { this.mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); this.mouseIdle = 0; });
    el.addEventListener('mousedown', (e) => { if (e.button === 0) this.fire = true; if (e.button === 2) this.shield = true; }); addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) this.shield = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('wheel', (e) => { this.wheel = Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    this.setupTouch();
  }
  setupTouch() {
    const root = document.querySelector('#touch'), pad = root.querySelector('.stick'), nub = pad.firstElementChild; let id = null;
    addEventListener('touchstart', () => { if (!this.touch) { this.touch = true; document.body.classList.add('touch'); } }, { passive: true });
    const move = (e) => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2; this.stick.set(x, y).clampLength(0, 1); nub.style.transform = `translate(${this.stick.x * 40}px,${-this.stick.y * 40}px)`; };
    pad.addEventListener('pointerdown', (e) => { id = e.pointerId; pad.setPointerCapture(id); move(e); }); pad.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
    const end = () => { id = null; this.stick.set(0, 0); nub.style.transform = ''; }; pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    root.querySelectorAll('button').forEach((b) => { const k = b.dataset.k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (k === 'fire') this.fire = true; else if (k === 'shield') this.shield = true; else this.pressed.add(k); }); const up = () => { if (k === 'fire') this.fire = false; if (k === 'shield') this.shield = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); });
  }
  move(out) {
    const k = this.keys, a = (...c) => (c.some((x) => k.has(x)) ? 1 : 0);
    out.set(a('KeyD', 'ArrowRight') - a('KeyA', 'ArrowLeft'), a('KeyW', 'ArrowUp') - a('KeyS', 'ArrowDown')); if (out.lengthSq() > 1) out.normalize(); return out.add(this.stick).clampLength(0, 1);
  }
  get sprint() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.stick.length() > 0.95; }
  hit(c) { return this.pressed.has(c); }
  endFrame(dt) { this.pressed.clear(); this.wheel = 0; this.mouseIdle += dt; }
}
