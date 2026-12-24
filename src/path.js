// Осевая линия трубы. Вся игровая логика живёт в координатах трубы:
//   s — метры вдоль оси, a — угол по окружности (0 = «низ»), h — высота над стенкой.
import { Vector3, Matrix4, Quaternion } from 'three'
/** Длина тихой палубы в начале каждого отсека: сюда не заходят ни враги, ни снаряды. */
export const ZONE = 20
export const R = 6, NEW = 140, LEN = 1316 + NEW * 3
/** Координаты второй версии (9 отсеков) → третья: «Турбина», «Резервуар» и «Архив» вставлены между старыми. */
export const S3 = (s) => s + (s < 308 ? 0 : s < 616 ? NEW : s < 920 ? NEW * 2 : NEW * 3)
const N = LEN + 41, OFF = 20 // запас по краям
const C = [], T = [], U = [], E = []
{
  let p = new Vector3(0, 0, 0), up = new Vector3(0, 1, 0)
  const dir = (s) => { const f = Math.max(0, Math.min(1, (s - 14) / 30)); const yaw = f * (0.55 * Math.sin(s / 62) + 0.3 * Math.sin(s / 27 + 1)), pit = f * (0.32 * Math.sin(s / 48 + 0.6)); return new Vector3(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(yaw) * Math.cos(pit)) }
  p.copy(dir(-OFF)).multiplyScalar(-OFF)
  for (let i = 0; i < N; i++) {
    const t = dir(i - OFF); up = up.clone().addScaledVector(t, -up.dot(t)).normalize()
    C.push(p.clone()); T.push(t); U.push(up.clone()); E.push(new Vector3().crossVectors(t, up)); p.addScaledVector(dir(i - OFF + 0.5), 1)
  }
}
const lerpArr = (A, s, o) => { const x = Math.max(0, Math.min(N - 1.001, s + OFF)), i = Math.floor(x); return o.copy(A[i]).lerp(A[i + 1], x - i) }
export const center = (s, o = new Vector3()) => lerpArr(C, s, o)
export const tangent = (s, o = new Vector3()) => lerpArr(T, s, o).normalize()
const _u = new Vector3(), _e = new Vector3(), _t = new Vector3(), _c = new Vector3(), _d = new Vector3()
/** Радиальное направление наружу для угла a. */
export const radial = (s, a, o = new Vector3()) => { lerpArr(U, s, _u); lerpArr(E, s, _e); return o.copy(_e).multiplyScalar(Math.sin(a)).addScaledVector(_u, -Math.cos(a)).normalize() }
export const point = (s, a, h, o = new Vector3()) => { radial(s, a, o).multiplyScalar(R - h); return o.add(center(s, _c)) }
/** Прямые координаты модуля (x вправо, y вверх, z вдоль) → мир. */
export const bend = (x, y, s, o) => { lerpArr(C, s, o); lerpArr(E, s, _e); lerpArr(U, s, _u); return o.addScaledVector(_e, x).addScaledVector(_u, y) }
export const bendDir = (x, y, z, s, o) => { lerpArr(E, s, _e); lerpArr(U, s, _u); lerpArr(T, s, _t); return o.set(0, 0, 0).addScaledVector(_e, x).addScaledVector(_u, y).addScaledVector(_t, z).normalize() }
/** Оси на поверхности: e — вправо (рост a), n — внутрь трубы («вверх» героя), t — вперёд. */
export function axes(s, a, e, n, t) { radial(s, a, n).negate(); tangent(s, t); e.crossVectors(t, n).normalize(); return e }
const m = new Matrix4(), ax = new Vector3(), an = new Vector3(), at = new Vector3()
/** Кватернион модели (+Z вперёд, +Y вверх), стоящей на стенке. */
export function surfaceQuat(s, a, o = new Quaternion()) { axes(s, a, ax, an, at); ax.negate(); m.makeBasis(ax, an, at); return o.setFromRotationMatrix(m) }
/** Мир → координаты трубы (hint — примерное s). */
export function locate(p, hint, o = {}) {
  let s = hint; for (let i = 0; i < 3; i++) { center(s, _c); tangent(s, _t); s += _d.subVectors(p, _c).dot(_t) }
  center(s, _c); lerpArr(U, s, _u); lerpArr(E, s, _e); _d.subVectors(p, _c); const x = _d.dot(_e), y = _d.dot(_u)
  o.s = s; o.r = Math.hypot(x, y); o.a = Math.atan2(x, -y); o.h = R - o.r; return o
}
export const wrap = (a) => { a %= Math.PI * 2; if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; return a }
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const damp = (k, dt) => 1 - Math.exp(-k * dt)
export const lerp = (a, b, t) => a + (b - a) * t
export const rand = (a = 1, b) => (b == null ? Math.random() * a : a + Math.random() * (b - a))
export function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 } }
