import * as THREE from 'three';
import { projectBent } from './bend.js';
import { WEAPONS } from './game.js';
import { wrap } from './actors/enemies.js';

const $ = (s) => document.querySelector(s), v = new THREE.Vector3();
export class Hud {
  constructor() {
    this.el = $('#hud'); this.hp = $('.hp i'); this.hpt = $('.hp b'); this.en = $('.en i'); this.lives = $('.lives'); this.radar = $('#radar').getContext('2d');
    $('.weapons').innerHTML = WEAPONS.map((w, i) => `<span>${i + 1} ${w.name}</span>`).join(''); this.w = [...document.querySelectorAll('.weapons span')]; this.last = {};
  }
  set(k, val, fn) { if (this.last[k] !== val) { this.last[k] = val; fn(val); } }
  show(el, text, ms) { const e = $(el); e.textContent = text; e.classList.add('on'); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove('on'), ms); }
  sector(n, name) { this.show('.title', name, 2400); this.set('sec', `${n}. ${name}`, (t) => ($('.sec').textContent = t)); }
  toast(t) { this.show('.toast', t, 2200); }
  hitmark() { const a = $('#aim'); a.classList.add('hit'); clearTimeout(a.t); a.t = setTimeout(() => a.classList.remove('hit'), 70); }
  end(win, g) { this.onEnd?.(win, g); }
  update(g) {
    const p = g.player; this.set('hp', Math.ceil(p.hp), (x) => { this.hp.style.transform = `scaleX(${x / 100})`; this.hpt.textContent = x; }); this.set('en', Math.round(p.energy), (x) => (this.en.style.transform = `scaleX(${x / 100})`));
    this.set('lives', p.lives, (n) => (this.lives.innerHTML = [0, 1, 2].map((i) => `<i class="${i < n ? '' : 'off'}"></i>`).join(''))); this.set('score', p.score, (x) => ($('.score b').textContent = x.toLocaleString('ru'))); this.set('combo', p.combo, (x) => ($('.combo').textContent = x > 1 ? `×${(1 + (x - 1) * 0.25).toLocaleString('ru')}` : ''));
    this.set('weapon', p.weapon, (i) => this.w.forEach((e, j) => e.classList.toggle('on', i === j)));
    const s = g.sector, left = s.pylons.filter((e) => e.hp > 0).length; this.set('task', s.cfg.boss ? 'Уничтожь стража' : left ? `Генераторы: ${s.pylons.length - left} из ${s.pylons.length}` : 'Шлюз открыт, иди вперёд', (t) => ($('.task').textContent = t));
    this.set('boss', g.boss ? Math.ceil(g.boss.hp) : -1, (h) => { $('.boss').hidden = h < 0; if (h >= 0) $('.boss i').style.transform = `scaleX(${Math.max(0, h) / g.boss.maxHp})`; });
    const m = g.input.mouse, aim = $('#aim').style; aim.left = `${(m.x + 1) * 50}%`; aim.top = `${(1 - m.y) * 50}%`; const l = $('#lock').style; if (g.target) { projectBent(g.target.pos, g.camera, v); l.display = ''; l.left = `${(v.x + 1) * 50}%`; l.top = `${(1 - v.y) * 50}%`; } else l.display = 'none';
    this.drawRadar(g, p);
  }
  /** Развёртка трубы: угол показывает место на окружности, радиус показывает дистанцию. */
  drawRadar(g, p) {
    const c = this.radar, cam = g.camMode ? 0 : g.camA; c.clearRect(0, 0, 260, 260); c.lineWidth = 2; c.fillStyle = '#05080a99'; c.beginPath(); c.arc(130, 130, 124, 0, 7); c.fill(); c.strokeStyle = '#ffffff40'; for (const r of [124, 82, 40]) { c.beginPath(); c.arc(130, 130, r, 0, 7); c.stroke(); }
    const dot = (a, ds, r, col) => { const q = 118 * (1 - Math.min(1, Math.max(0, ds) / 80) * 0.85), t = wrap(a - cam); c.fillStyle = col; c.beginPath(); c.arc(130 + Math.sin(t) * q, 130 + Math.cos(t) * q, r, 0, 7); c.fill(); };
    for (const k of g.picks) dot(k.a, k.s - p.s, 5, '#46f0d6'); for (const e of g.enemies) if (e.s - p.s < 80 && e.s - p.s > -8) dot(e.a, e.s - p.s, e.type === 'boss' ? 14 : e.type === 'pylon' ? 8 : 6, e.type === 'pylon' ? '#ffd23f' : '#ff4a35'); dot(p.roll, 0, 8, '#fff');
  }
}
