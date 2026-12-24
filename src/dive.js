// Shootdodge: прыжок рыбкой в сторону с замедлением времени, стрельбой в полёте и падением на пол; полёт в пробоину.
import * as THREE from 'three'
import { HOLES } from './level.js'; import { R, point, surfaceQuat, radial, tangent, axes, wrap, clamp, damp, lerp, rand } from './path.js'
const V = () => new THREE.Vector3(), v = V(), v2 = V(), v3 = V(), e = V(), n = V(), t = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), ease = (k) => k * k * (3 - 2 * k)
export const DIVE_COST = 34
export const dive = {
  startDive(ds, dc) {
    const G = this.G; if (this.adr < DIVE_COST) { G.audio.empty(); G.hud.pop('НЕТ АДРЕНАЛИНА', 1); return } this.adr -= DIVE_COST; this.dive = { ph: 'air', t: 0, ds, dc, k: 0, kills: 0 }; this.vs = ds * 8.4; this.vc = dc * 8.4; this.vh = 4.3; this.h = Math.max(this.h, 0.05); this.ground = false; this.flip = 0; this.shOn = false; this.stepD = 0; G.audio.dash(); G.audio.slowmo(true); G.stats.dives = (G.stats.dives ?? 0) + 1; this.boot(12); this.cam.shake = Math.max(this.cam.shake, 0.12)
    G.fx.streaks(this.root.position, 14, 0xffc890, 5, this.up, 0.9, 3, 0.012, 0.5)
  },
  diveTick(dt) {
    const D = this.dive, G = this.G; if (!D) return; D.t += dt
    if (D.ph === 'air') {
      D.k = Math.min(1, D.k + dt * 5.5); this.vs = D.ds * 8.4; this.vc = D.dc * 8.4; for (const f of G.foes) if (f.hp > 0 && f.def && !f.rag && f.pos.distanceTo(this.mid) < 0.75 + f.r * 0.6) { v.copy(tangent(this.s, v)).multiplyScalar(D.ds * 6).addScaledVector(radial(this.s, this.a + Math.PI / 2, v2), D.dc * 6).addScaledVector(this.up, 2.5); f.knock(v.clone(), 1.2); G.audio.any('land', 3, 0.8) }
      if (this.h < -0.4 || this.dead) return this.endDive(); if (this.ground) { D.ph = 'slide'; D.t = 0; this.cam.shake = Math.max(this.cam.shake, 0.3); G.audio.slowmo(false); for (let i = 0; i < 6; i++) G.fx.smoke(this.mid, v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)), 0x5a5048, 0.4, 0.8, 0.35, 2.4); G.fx.streaks(this.mid, 16, 0xffa050, 5, this.up, 0.9, 4, 0.012, 0.5) }
    } else if (D.ph === 'slide') { const k = Math.exp(-3.4 * D.t); this.vs = D.ds * 6.5 * k; this.vc = D.dc * 6.5 * k; if (D.t > 0.62) { D.ph = 'up'; D.t = 0 } } else { this.vs *= 1 - damp(10, dt); this.vc *= 1 - damp(10, dt); D.k = 1 - D.t / 0.42; if (D.k <= 0) this.endDive() }
  },
  endDive() { if (this.dive?.ph === 'air') this.G.audio.slowmo(false); this.dive = null },
  /** Тело вытянуто вдоль прыжка, грудь повёрнута к прицелу. */
  divePose() {
    const D = this.dive, k = ease(clamp(D.k, 0, 1)), F = this.fwd ?? tangent(this.s, v3); axes(this.s, this.a, e, n, t); const d = v.copy(t).multiplyScalar(D.ds).addScaledVector(e, D.dc).addScaledVector(n, D.ph === 'air' ? clamp(this.vh * 0.06, -0.22, 0.25) : 0.02).normalize(), fd = F.dot(d), y = d.clone(), z = v2.copy(F).addScaledVector(n, -fd * 1.4); z.addScaledVector(y, -z.dot(y)).normalize(); const x = v3.crossVectors(y, z); q.setFromRotationMatrix(m4.makeBasis(x, y, z)); this.root.quaternion.slerp(q, k)
    const c = D.ph === 'air' ? lerp(0.95, 0.42, k) : lerp(0.95, 0.24, k); point(this.s, this.a, this.h + c, this.mid); this.root.position.copy(this.mid).addScaledVector(v.set(0, 1, 0).applyQuaternion(this.root.quaternion), -0.95)
  },
  // --- вынесло в пробоину ---
  startOut() { const G = this.G; this.outT = 0.001; this.iT = 9; this.dive && this.endDive(); this.shOn = false; this.ground = false; this.flip = 1; this.outP = G.camera.position.clone(); this.outV = radial(this.s, this.a, V()).multiplyScalar(4).addScaledVector(tangent(this.s, v), this.vs * 0.12); this.outX = this.mid.clone(); this.outA = V().set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); this.outQ = this.root.quaternion.clone(); G.audio.vacuum(true); G.hud.pop('РАЗГЕРМЕТИЗАЦИЯ', 0, 1.6); { const h = HOLES.find((x) => this.s > x.s0 - 0.6 && this.s < x.s1 + 0.6); point(h ? (h.s0 + h.s1) / 2 - Math.cos(this.yaw) * 0.6 : this.s, this.a, 2.1, this.outP) } this.outU = tangent(this.s, V()).multiplyScalar(Math.sign(Math.cos(this.yaw)) || 1); G.hud.e.hud.classList.remove('on'); this.cam.shake = 0.6 },
  outTick(dt) {
    const G = this.G; this.outT += dt; this.outX.addScaledVector(this.outV, dt); this.mid.copy(this.outX); this.root.quaternion.copy(q.setFromAxisAngle(this.outA, this.outT * 2.1)).multiply(this.outQ); this.root.position.copy(this.outX).addScaledVector(v.set(0, 1, 0).applyQuaternion(this.root.quaternion), -0.95); this.up.copy(radial(this.s, this.a, v).negate()); this.speed = 0; this.aimW = 0; this.aim = null; this.dashT = 0; this.animate(dt, false, this.body); this.bootL.position.copy(this.outX).addScaledVector(this.outU, 1.2).addScaledVector(this.up, 1.4); this.bootL.color.set(0xdcecff); this.bootL.intensity = 14; if (Math.random() < 0.5) G.fx.p(v.copy(this.outX).add(v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.4)), v3.copy(this.outV).multiplyScalar(0.3), 0xbfe4ff, 0.2, 0.8, 1); if (this.outT > 1.5) { this.outT = 0; this.bootL.color.set(0xffa040); G.audio.vacuum(false); G.hud.e.hud.classList.add('on'); G.fx.white = Math.max(G.fx.white, 0.35); this.fell() }
  },
  outCam(dt, cam) { cam.position.lerp(this.outP, damp(4, dt)); m4.lookAt(cam.position, this.outX, this.outU); cam.quaternion.slerp(q2.setFromRotationMatrix(m4), damp(9, dt)); this.cam.fov = lerp(this.cam.fov, 58, damp(3, dt)); cam.fov = this.cam.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld() },
}
void surfaceQuat; void wrap; void R
