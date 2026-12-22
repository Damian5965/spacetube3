import '@fontsource-variable/oswald';
import './bend.js';
import { Game } from './game.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Uploader } from './uploader.js';
import { loadAssets } from './assets.js';
import { SECTORS } from './world/sectors.js';

const $ = (s) => document.querySelector(s), q = new URLSearchParams(location.search);
const canvas = $('#view'), input = new Input(canvas), audio = new Audio(), hud = new Hud(), up = new Uploader();
const play = $('#play'), cont = $('#continue'), menu = $('#menu'), lead = $('.lead'), title = $('h1'), intro = lead.textContent;
let game;

function setMode(playing) { menu.hidden = playing; $('#hud').hidden = !playing; document.body.classList.toggle('playing', playing); if (playing) document.activeElement?.blur(); }
function mainMenu(t = 'SPACETUBE', text = intro, btn = 'Играть') {
  setMode(false); title.textContent = t; lead.textContent = text; play.textContent = btn; play.onclick = () => run(0);
  const s = Math.min(SECTORS.length - 1, +(localStorage.getItem('st-sector') ?? 0)); cont.hidden = !s; cont.textContent = `Продолжить: ${SECTORS[s].name}`; cont.onclick = () => run(s); play.focus();
}
function run(s) { audio.start(); game.start(s); setMode(true); }
function pause() { game.mode = 'pause'; setMode(false); title.textContent = 'Пауза'; lead.textContent = intro; play.textContent = 'Продолжить'; play.onclick = () => { audio.start(); game.mode = 'play'; setMode(true); }; cont.hidden = false; cont.textContent = 'В главное меню'; cont.onclick = () => { game.reset(0); game.mode = 'menu'; mainMenu(); }; play.focus(); }
hud.onEnd = (win, g) => {
  const t = Math.round(g.time - g.t0), stat = `Счёт ${g.player.score.toLocaleString('ru')}, уничтожено ${g.kills}, время ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}.`;
  mainMenu(win ? 'Ядро захвачено' : 'Скафандр разрушен', stat, 'Играть заново');
};
const muteText = () => ($('#mute').textContent = audio.muted ? 'Звук: выключен' : 'Звук: включён'); muteText();
$('#mute').onclick = () => { audio.toggle(); muteText(); }; $('#assets').onclick = () => up.open();
addEventListener('blur', () => { if (game?.mode === 'play' && !q.has('test')) pause(); });

async function boot() {
  game = new Game(canvas, input, audio, hud);
  const { assets, errors } = await loadAssets((p) => { play.textContent = `Загрузка ${Math.round(p * 100)}%`; });
  play.textContent = 'Сборка корабля…'; await new Promise((r) => setTimeout(r, 30));
  game.init(assets, { forceAutoRig: q.has('autorig') }); play.disabled = false; mainMenu();
  if (errors.length) lead.textContent = `Не удалось открыть ассеты: ${errors.join(', ')}. Загрузите их заново в разделе «Ассеты».`;
  let last = performance.now();
  const frame = (now) => { const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now; /* первый кадр бывает датирован раньше запуска */ if (input.hit('Escape')) { if (game.mode === 'play') pause(); else if (game.mode === 'pause' && !up.d.open) play.click(); } if (game.mode !== 'pause') game.update(dt); input.endFrame(dt); game.render(dt); };
  if (q.has('test')) { game.auto = false; Object.assign(window, { game, input, run, frame, ready: 1 }); } else game.renderer.setAnimationLoop(frame);
}
boot().catch((e) => { console.error(e); play.textContent = 'Ошибка запуска'; lead.textContent = `Не удалось запустить игру: ${e.message}. Проверьте, что в браузере включён WebGL 2.`; });
