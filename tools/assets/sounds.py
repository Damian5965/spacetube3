"""Звуки версии 3: слои из записей Kenney (CC0) + синтез, насыщение и отзвук металлической трубы.
Запуск: python3 tools/assets/sounds.py <папка с WAV 48 кГц из паков Kenney> <путь к ffmpeg>. Результат: public/assets/sfx/*.mp3"""
import sys, os, subprocess, numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly, lfilter
SRC, FF = sys.argv[1], sys.argv[2]; ONLY = sys.argv[3:] ; OUT = 'public/assets/sfx'; SR = 48000; R = np.random.default_rng(7)
T = lambda d: np.arange(int(d * SR)) / SR
def src(n, k=0):
    sr, x = wavfile.read(f'{SRC}/{n}_{k:03d}.wav'); x = x.astype(float) / 32768; return x.mean(1) if x.ndim > 1 else x
def filt(x, lo=None, hi=None, o=2):
    if lo: x = sosfilt(butter(o, lo / (SR / 2), 'high', output='sos'), x)
    if hi: x = sosfilt(butter(o, min(hi, SR * .49) / (SR / 2), 'low', output='sos'), x)
    return x
def pitch(x, r): # r > 1 — выше и короче
    n = int(len(x) / r); return np.interp(np.arange(n) * r, np.arange(len(x)), x)
def env(d, a=.002, tau=.1, hold=0): t = T(d); e = np.minimum(1, t / a) * np.exp(-np.maximum(0, t - a - hold) / tau); return e * np.minimum(1, (d - t) / .01)
def sweep(f0, f1, tau, d): t = T(d); f = f1 + (f0 - f1) * np.exp(-t / tau); return 2 * np.pi * np.cumsum(f) / SR
noise = lambda d: R.uniform(-1, 1, int(d * SR))
sat = lambda x, k: np.tanh(x * k) / np.tanh(k)
def svf(x, fc, q, mode='bp'): # резонансный фильтр с меняющейся частотой
    lo = bp = 0.; out = np.empty(len(x)); f = 2 * np.sin(np.pi * np.minimum(fc, SR / 7) / SR); d = 1 / q
    for i in range(len(x)):
        for _ in range(2):
            lo += f[i] * .5 * bp; hi = x[i] - lo - d * bp; bp += f[i] * .5 * hi
        out[i] = bp if mode == 'bp' else lo if mode == 'lp' else hi
    return out
def mix(*L): # (сигнал, громкость, сдвиг в секундах)
    n = max(int(o * SR) + len(x) for x, g, o in L); y = np.zeros(n)
    for x, g, o in L: i = int(o * SR); y[i:i + len(x)] += x * g
    return y
def tube(sec, bright, seed): # отзвук трубы: частые отражения + металлические моды + диффузный хвост
    r = np.random.default_rng(seed); t = T(sec); out = []
    for ch in range(2):
        h = r.uniform(-1, 1, len(t)) * np.exp(-t / (sec / 5.5)) * np.minimum(1, t / .012) * .5; h = filt(h, 180, bright)
        for i in range(1, 12): k = int((i * .0101 + r.uniform(0, .004)) * SR); h[k] += r.choice([-1, 1]) * .8 * .74 ** i
        for f in (173, 287, 412, 633, 941, 1320): h += .012 * np.sin(2 * np.pi * (f + ch * 1.7) * t + r.uniform(0, 6)) * np.exp(-t / (sec / 7))
        out.append(h / np.sqrt((h ** 2).sum()))
    return out
IR = {'s': tube(.55, 5200, 1), 'm': tube(1.1, 4200, 2), 'l': tube(2.6, 3000, 3)}
def space(x, ir, wet, wide=0): # моно → стерео с отзвуком
    H = IR[ir]; n = len(x) + len(H[0]) - 1; o = []
    for ch in range(2): y = np.zeros(n); d = int(wide * ch * SR); y[d:d + len(x)] += x[:n - d]; o.append(y + fftconvolve(x, H[ch]) * wet)
    return np.stack(o, 1)
# Тембр: (низ до 130 Гц, верх от 1,1 кГц). Без этого на ноутбучных динамиках остаётся только слабый гул
EQ = {'blaster': (.62, 2.1), 'scatter': (.42, 3.2), 'rocket': (.6, 1.7), 'rail': (.4, 3.6), 'hole_shot': (.6, 2.6), 'hole_end': (.6, 2.2), 'boom_big': (.6, 2.6), 'boom': (.6, 1.8), 'foe': (1, 1.6), 'hurt': (.6, 2), 'land': (.6, 2.2), 'impact': (.62, 3.5), 'door': (.7, 1.6), 'step': (.7, 2.2), 'splash': (.6, 1.8), 'pass': (.7, 1.5), 'shield': (1, 2), 'block': (1, 1.8)}
def out(name, x, peak=.9, sec=None):
    if ONLY and not any(name.startswith(o) for o in ONLY): return
    if x.ndim == 1: x = np.stack([x, x], 1)
    if sec: x = x[:int(sec * SR)]
    k = next((v for q, v in EQ.items() if name.startswith(q)), None)
    if k: x = np.stack([c - (1 - k[0]) * filt(c, None, 130, 1) + (k[1] - 1) * filt(c, 1100, None, 1) for c in x.T], 1); x = np.tanh(x / np.abs(x).max() * 1.25)
    e = np.abs(x).max(1); n = np.nonzero(e > e.max() * .004)[0][-1] + 1; x = x[:n]; f = min(int(.03 * SR), n // 3); x[-f:] *= np.linspace(1, 0, f)[:, None] ** 2
    x = x / np.abs(x).max() * peak; p = f'/tmp/_{name}.wav'; wavfile.write(p, SR, (x * 32767).astype(np.int16)); os.makedirs(OUT, exist_ok=True)
    subprocess.run([FF, '-v', 'error', '-y', '-i', p, '-c:a', 'libmp3lame', '-b:a', '112k', f'{OUT}/{name}.mp3'], check=True)
    if os.environ.get('WAV'): os.makedirs(os.environ['WAV'], exist_ok=True); os.replace(p, f"{os.environ['WAV']}/{name}.wav")
    else: os.remove(p)

# --- 1. Бластер: щелчок затвора, плотный «тычок», короткая падающая плазма, отдача
for i in range(5):
    k = [1, 1.05, .96, 1.09, .92][i]; d = .22; ph = sweep(1500 * k, 120 * k, .021, d); body = np.sin(ph + 2.6 * np.sin(ph * 1.503) * env(d, .001, .03)) * env(d, .0008, .05); body = filt(sat(body, 2.6), 150, 6500)
    grit = svf(noise(.12), 700 + 5200 * np.exp(-T(.12) / .02), 2.2) * env(.12, .0005, .022); thump = np.sin(sweep(230 * k, 58, .02, .2)) * env(.2, .001, .05)
    x = mix((filt(pitch(src('impact_metal_medium', i), 1.5 * k), 700), .5, 0), (body, .62, 0), (filt(grit, 900), .5, 0), (sat(thump, 1.8), .85, 0), (pitch(src('impact_punch_medium', i), 1.7), .45, 0), (filt(pitch(src('impact_metal_light', i), 1.3), 1500), .07, .075))
    out(f'blaster{i}', space(sat(x, 1.5), 's', .2, .0004), .82, .55)
# --- 2. Плазма-дробь: двустволка, веер шипящих зарядов
for i in range(3):
    k = [1, .94, 1.06][i]; d = .5; boom = np.sin(sweep(170 * k, 34, .035, d)) * env(d, .001, .13); blast = svf(noise(d), 260 + 9000 * np.exp(-T(d) / .045), .9, 'lp') * env(d, .0008, .1)
    L = [(filt(src('impact_plate_heavy', i), 90), .8, 0), (pitch(src('impact_punch_heavy', i), .9 * k), .9, 0), (sat(boom, 2.4), 1, 0), (blast, .9, 0), (pitch(src('explosion_crunch', 0), 1.5 * k), .45, .004)]
    for j in range(6): f = R.uniform(700, 2100); dd = .26; p = sweep(f * 1.8, f * .35, .06, dd); L.append((np.sin(p + 1.8 * np.sin(p * 2.01)) * env(dd, .003, .07), .13, .006 + j * .009))
    L += [(filt(src('impact_metal_heavy', (i + 1) % 5), 300), .3, .2), (filt(src('impact_metal_medium', i), 500), .22, .29)]
    out(f'scatter{i}', space(sat(mix(*L), 1.7), 'm', .3, .0006), .93, 1.2)
# --- 3. Ракета: выбивной заряд, зажигание, уходящий факел
for i in range(2):
    d = 1.25; t = T(d); jet = src('thruster_fire', i)[SR // 2:SR // 2 + len(t)]; g = np.minimum(1, t / .05) * np.exp(-np.maximum(0, t - .16) / .3); hiss = svf(noise(d), 500 + 3800 * np.exp(-((t - .12) / .22) ** 2), 1.4) * g
    x = mix((src('impact_punch_heavy', i + 1), 1, 0), (filt(src('impact_metal_heavy', i), 200), .55, 0), (sat(jet * 2.4, 1.6) * g, .8, .03), (hiss, .8, .03), (sat(np.sin(sweep(120, 38, .09, .6)) * env(.6, .004, .16), 2), .8, 0), (filt(src('impact_plate_medium', i), 400), .25, .05))
    out(f'rocket{i}', space(sat(x, 1.5), 'm', .28, .0008), .9, 1.7)
# --- 4. Молния: рваный треск, сетевой гул, щелчки пробоя
for i in range(6):
    d = .17; n = int(d * SR); gate = np.zeros(n); j = 0
    while j < n: w = int(R.exponential(.0035) * SR) + 40; gate[j:j + w] = R.uniform(.1, 1) ** 1.6; j += w + int(R.exponential(.0022) * SR)
    imp = np.zeros(n); imp[R.integers(0, n, 34)] = R.uniform(-1, 1, 34) * 9; cr = svf(noise(d) * gate + imp, 2600 + 2600 * gate, 3.2) ; cr = filt(cr, 1100, 11000)
    buzz = np.sign(np.sin(2 * np.pi * 118 * T(d) + 3 * np.sin(2 * np.pi * 59 * T(d)))) * gate; buzz = filt(buzz, 90, 1900)
    x = (sat(cr, 2.2) * .8 + sat(buzz, 1.4) * .5) * env(d, .0008, .1); x = mix((x, 1, 0), (filt(pitch(src('impact_punch_medium', i % 5), 1.6), 80), .5, 0))
    out(f'arc{i}', space(x, 's', .22, .0007), .7, .4)
# --- 5. Рельсотрон: щелчок разряда, сверхзвуковой хлопок, поющий металл, шипящий след
for i in range(2):
    k = [1, .94][i]; zip_ = np.sin(sweep(300, 5200, -.03, .055) if False else 2 * np.pi * np.cumsum(np.linspace(500, 5200, int(.05 * SR))) / SR) * np.linspace(0, 1, int(.05 * SR)) ** 2
    crack = noise(.05) * env(.05, .0003, .007); d = 1.3; ph = sweep(3600 * k, 95, .05, d); beam = filt(sat(np.sin(ph + 3 * np.sin(ph * .5)) * env(d, .0006, .16), 3), 120, 9000); sub = sat(np.sin(sweep(150, 29, .06, 1.1)) * env(1.1, .001, .3), 2.6)
    ring = filt(pitch(src('impact_bell_heavy', i), 1.9 * k), 500); ring = ring * (1 + .5 * np.sin(2 * np.pi * 31 * np.arange(len(ring)) / SR)); fizz = filt(noise(1.4), 3500, 12000) * env(1.4, .02, .3) * (R.uniform(0, 1, int(1.4 * SR)) > .6)
    x = mix((zip_, .3, 0), (crack, 1.3, .05), (beam, .65, .05), (sub, 1.15, .05), (src('laser_large', i), .7, .05), (src('impact_plate_heavy', i), .8, .05), (ring, .35, .06), (fizz, .14, .08), (pitch(src('explosion_crunch', 1), 1.3), .5, .055), (filt(src('impact_metal_heavy', 3), 250), .3, .62), (filt(src('impact_metal_medium', 0), 500), .22, .72))
    out(f'rail{i}', space(sat(x, 1.8), 'l', .34, .0009), .96, 2.6)
# --- 6. Сингулярность: втягивание → глухой выстрел; гул дыры; схлопывание
rev = lambda x: x[::-1].copy()
d = 1.4; growl = np.sin(sweep(46, 92, .5, d) + 3.5 * np.sin(2 * np.pi * 23 * T(d))) * env(d, .02, .4)
x = mix((rev(filt(noise(.2) * env(.2, .001, .06), 200, 3000)), .5, 0), (src('impact_punch_heavy', 0), 1, .19), (sat(np.sin(sweep(260, 30, .1, 1)) * env(1, .002, .28), 2.4), 1.1, .19), (sat(growl, 2.5), .55, .2), (pitch(src('force_field', 1), .7), .6, .19)); out('hole_shot', space(sat(x, 1.4), 'l', .4, .001), .92, 2.4)
d = 2.7; t = T(d); w = .5 + .5 * np.sin(2 * np.pi * (1.2 * t + 1.5 * t * t)); g = np.minimum(1, t / .15) * np.minimum(1, (d - t) / .2)
x = (sat(np.sin(2 * np.pi * 41 * t + 5 * np.sin(2 * np.pi * 20.5 * t)) * .9, 2) + svf(noise(d), 160 + 900 * w + 700 * t, 5) * .9 + np.sin(2 * np.pi * np.cumsum(70 + 60 * t * t) / SR) * .5) * g; L = space(x, 'm', .3); p = np.sin(2 * np.pi * (1.2 * np.arange(len(L)) / SR)); L[:, 0] *= 1 + .5 * p; L[:, 1] *= 1 - .5 * p; out('hole_open', L, .85, 2.9)
x = mix((rev(filt(noise(.42) * env(.42, .002, .14), 150, 5000)), .7, 0), (rev(src('low_frequency_explosion', 1))[-int(.42 * SR):], .5, 0), (src('low_frequency_explosion', 0), 1.2, .38), (src('explosion_crunch', 4), .8, .42), (noise(.06) * env(.06, .0004, .01), 1, .42), (pitch(src('impact_bell_heavy', 1), .5), .35, .42)); out('hole_end', space(sat(x, 1.6), 'l', .4, .001), .96, 3)
# --- Взрывы
for i in range(4):
    d = .9; bl = svf(noise(d), 180 + 7000 * np.exp(-T(d) / .06), .8, 'lp') * env(d, .001, .2); L = [(src('explosion_crunch', [0, 1, 3, 2][i]), .9, 0), (src('low_frequency_explosion', i % 2)[int(.05 * SR):], .75, 0), (bl, .8, 0), (noise(.03) * env(.03, .0003, .006), .9, 0), (src('impact_plate_heavy', i), .5, 0)]
    for j in range(9): L.append((filt(pitch(src(R.choice(['impact_metal_light', 'impact_metal_medium', 'impact_tin_medium']), int(R.integers(0, 5))), R.uniform(.7, 1.6)), 500), R.uniform(.05, .17), .12 + R.exponential(.24)))
    out(f'boom{i}', space(sat(mix(*L), 1.6), 'm', .32, .0008), .92, 2)
x = mix((src('low_frequency_explosion', 0), 1.2, 0), (src('explosion_crunch', 4), 1, 0), (pitch(src('explosion_crunch', 3), .7), .8, .02), (noise(.08) * env(.08, .0004, .015), 1, .0), (sat(np.sin(sweep(110, 24, .2, 2.2)) * env(2.2, .002, .7), 2), .9, 0), *[(filt(pitch(src('impact_plate_medium', j % 5), R.uniform(.6, 1.2)), 200), .2, .25 + R.exponential(.5)) for j in range(10)]); out('boom_big', space(sat(x, 1.7), 'l', .42, .001), .97, 4)
# --- Враги: глуше и ниже, чем пушки героини, чтобы бой читался на слух
for i in range(4):
    k = [1, .93, 1.07, .88][i]; d = .28; ph = sweep(620 * k, 150 * k, .07, d); b = np.sin(ph) * .6 + np.sign(np.sin(ph * .5)) * .35; b = filt(sat(b * env(d, .003, .08), 1.6), 120, 2400); out(f'foe{i}', space(mix((b, .8, 0), (filt(pitch(src('impact_soft_medium', i), 1.3), 100), .5, 0), (svf(noise(.14), 1400 * np.exp(-T(.14) / .06) + 300, 3) * env(.14, .002, .04), .35, 0)), 's', .3, .0005), .7, .6)
# --- Попадания, урон, щит
for i in range(5): out(f'hit{i}', space(mix((filt(src('impact_metal_light', i), 900), .6, 0), (filt(pitch(src('impact_metal_medium', i), 1.2), 200), .5, 0), (noise(.02) * env(.02, .0003, .004), .3, 0)), 's', .12), .6, .22)
for i in range(2): out(f'hurt{i}', space(sat(mix((src('impact_punch_heavy', i + 2), 1, 0), (src('impact_glass_heavy', i), .5, 0), (filt(noise(.3), 300, 2600) * env(.3, .002, .07), .4, 0), (np.sin(2 * np.pi * 2350 * T(.35)) * env(.35, .01, .12), .07, .05)), 2), 's', .25), .9, .7)
for i in range(3): out(f'block{i}', space(mix((filt(pitch(src('impact_bell_heavy', i), 2.1 - i * .15), 600), .5, 0), (pitch(src('force_field', i), 1.8), .6, 0), (filt(src('impact_glass_light', i), 1500), .35, 0)), 'm', .25, .0006), .72, .8)
d = .6; t = T(d); x = np.sin(2 * np.pi * np.cumsum(90 + 210 * (1 - np.exp(-t / .09))) / SR + 1.4 * np.sin(2 * np.pi * 61 * t)) * np.minimum(1, t / .03) * np.exp(-t / .2); out('shield', space(mix((x, .7, 0), (pitch(src('force_field', 0), 1.3), .7, 0), (svf(noise(d), 600 + 4200 * (1 - np.exp(-t / .1)), 4) * np.exp(-t / .16), .3, 0)), 'm', .3, .0008), .7, 1)
# --- Движение: магнитные ботинки, прыжок, перелёт, рывок
for i in range(6): out(f'step{i}', space(mix((filt(pitch(src('footstep_concrete', i % 5), R.uniform(.85, 1)), 60), .7, 0), (filt(pitch(src('impact_metal_heavy', i % 5), R.uniform(1.1, 1.35)), 250), .3, .002), (filt(pitch(src('impact_plate_light', i % 5), R.uniform(.8, 1)), 300), .16, .004), (np.sin(2 * np.pi * 96 * T(.07)) * env(.07, .008, .02), .25, .01)), 's', .16), .7, .3)
wh = lambda d, f0, f1, pk, q=1.2: svf(noise(d), f0 + (f1 - f0) * np.exp(-((T(d) / d - pk) / .25) ** 2), q) * np.sin(np.pi * np.clip(T(d) / d, 0, 1)) ** 1.5
out('jump', space(mix((filt(src('impact_metal_medium', 1), 200), .35, 0), (wh(.35, 300, 2200, .3), .6, 0), (pitch(src('force_field', 2), 1.6), .35, 0)), 's', .2), .6, .6); out('flip', space(mix((wh(.9, 200, 2800, .45), .8, 0), (pitch(src('force_field', 3), .9), .7, 0), (np.sin(sweep(70, 210, .4, .8)) * env(.8, .1, .3), .4, 0)), 'm', .35, .0009), .75, 1.4)
for i in range(2): out(f'dash{i}', space(mix((wh(.36, 400, 3800, .25), .9, 0), (filt(src('thruster_fire', i)[SR:SR + int(.3 * SR)] * env(.3, .01, .09), 100), 1.2, 0), (src('impact_soft_medium', i), .4, 0)), 's', .25, .0008), .72, .7)
for i in range(3): out(f'land{i}', space(mix((src('impact_plate_heavy', i), .7, 0), (src('impact_soft_heavy', i), .8, 0), (filt(src('impact_metal_heavy', i), 200), .3, .01)), 'm', .22), .85, .9)
# --- Окружение
for i in range(4):
    d = .3; n = int(d * SR); g = (R.uniform(0, 1, n // 120 + 1) > .45).repeat(120)[:n]; out(f'zap{i}', space(filt(svf(noise(d) * g, 3200 + 1500 * np.sin(T(d) * 90), 3), 900) * env(d, .001, .07), 's', .3, .001), .6, .6)
for i in range(2): d = 1.1; out(f'flame{i}', space(sat(src('thruster_fire', 3 + i)[SR:SR + int(d * SR)] * 1.6 + svf(noise(d), 500 + 900 * np.exp(-T(d) / .2), .9) * .6, 1.3) * env(d, .05, .35, .25), 'm', .25, .0008), .7, 1.5)
d = 2.3; t = T(d); srv = src('engine_circular', 0)[:len(t)] * np.minimum(1, t / .2) * np.minimum(1, np.maximum(0, 1.75 - t) / .15)
out('door', space(sat(mix((src('impact_metal_heavy', 0), .8, 0), (src('impact_plate_heavy', 1), .9, .05), (filt(srv, 60, 3500), .6, .12), (filt(noise(.9), 1500, 9000) * env(.9, .02, .28), .25, .08), (src('impact_plate_heavy', 4), 1, 1.85), (src('low_frequency_explosion', 1), .5, 1.8)), 1.4), 'l', .3, .001), .88, 3.4)
d = 2.2; t = T(d); L = [(np.sin(2 * np.pi * np.cumsum(180 + R.uniform(200, 900) * np.linspace(0, 1, int(.09 * SR))) / SR) * env(.09, .01, .03), R.uniform(.1, .5), R.uniform(0, 1.9)) for _ in range(34)]; out('bubbles', space(mix((np.zeros(int(d * SR)), 0, 0), *L), 'm', .4), .6, 2.4)
out('splash', space(sat(mix((src('impact_soft_heavy', 0), 1, 0), (svf(noise(1.4), 300 + 6500 * np.exp(-T(1.4) / .12), .8, 'lp') * env(1.4, .003, .35), .9, 0), (filt(noise(1.6), 2500, 9000) * env(1.6, .08, .4), .25, .05), (np.sin(sweep(140, 35, .1, .6)) * env(.6, .002, .2), .7, 0)), 1.3), 'l', .35, .001), .85, 2.6)
# --- Монстр: крик из слоёв с формантами
for i in range(2):
    d = 1.25; t = T(d); f = (240 + 330 * np.exp(-((t - .28) / .22) ** 2)) * [1, .84][i] * (1 + .03 * np.sin(2 * np.pi * 23 * t) + .02 * np.interp(t, np.linspace(0, d, 40), R.uniform(-1, 1, 40))); ph = 2 * np.pi * np.cumsum(f) / SR; s = (ph / 2 / np.pi) % 1 * 2 - 1 + .7 * (((ph * 1.007 / 2 / np.pi) % 1) * 2 - 1) + noise(d) * .7
    y = svf(s, 780 + 500 * np.exp(-((t - .3) / .25) ** 2), 5) + .8 * svf(s, np.full(len(t), 2350.), 7) + .4 * svf(s, np.full(len(t), 3500.), 6); e = np.minimum(1, t / .06) * np.exp(-np.maximum(0, t - .55) / .22); out(f'scream{i}', space(sat(y * e * .8, 2.6), 'l', .4, .001), .8, 2.4)
# --- Кинематографичные: разгон, удар, полёт сквозь трубу
d = 3.4; t = T(d); u = t / d; x = svf(noise(d), 120 + 5200 * u ** 3, 3) * u ** 2.2 + .6 * sat(np.sin(2 * np.pi * np.cumsum(38 + 190 * u ** 3) / SR + 2 * u * np.sin(2 * np.pi * 27 * t)), 2) * u ** 1.4 + .25 * np.sin(2 * np.pi * np.cumsum(420 + 1900 * u ** 4) / SR) * u ** 4; out('riser', space(x * np.minimum(1, (d - t) / .03), 'm', .3, .001), .85, 3.9)
x = mix((src('low_frequency_explosion', 0), 1, 0), (sat(np.sin(sweep(90, 26, .12, 2.6)) * env(2.6, .002, .8), 2.4), 1, 0), (pitch(src('impact_plate_heavy', 0), .55), 1, 0), (pitch(src('impact_bell_heavy', 1), .42), .5, 0), (filt(noise(1.8), 200, 2600) * env(1.8, .002, .4), .35, 0)); out('impact', space(sat(x, 1.5), 'l', .6, .0012), .95, 4.6)
d = 5.2; t = T(d); m = .55 + .45 * np.sin(2 * np.pi * (1.1 * t + .35 * t * t)); x = svf(noise(d), 350 + 1500 * m, 1.8) * .8 + sat(src('space_engine_large', 1)[:len(t)] if len(t) <= 5 * SR else np.tile(src('space_engine_large', 1), 2)[:len(t)], 1.5) * .6 + .3 * np.sin(2 * np.pi * np.cumsum(70 + 55 * m) / SR); g = np.minimum(1, t / .7) * np.minimum(1, (d - t) / .9); L = space(x * g, 'm', .35, .001); q = np.sin(2 * np.pi * .7 * np.arange(len(L)) / SR); L[:, 0] *= 1 + .45 * q; L[:, 1] *= 1 - .45 * q; out('flight', L, .8, 5.6)
out('pass', space(mix((wh(.6, 150, 2400, .5, 1.6), 1, 0), (np.sin(sweep(190, 80, .15, .6)) * np.sin(np.pi * T(.6) / .6) ** 2, .7, 0)), 'm', .3, .0015), .75, 1)
print(len(os.listdir(OUT)), 'файлов', round(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) / 1e6, 2), 'МБ')
