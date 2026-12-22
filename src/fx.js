// Частицы, трассеры и вспышки света. Всё в пулах, без выделений памяти в кадре.
import * as THREE from 'three';

const N = 3000, BN = 220;
const c = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), d = new THREE.Vector3(), v = new THREE.Vector3();

export class Fx {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.info = new Float32Array(N * 2); this.life = new Float32Array(N); this.max = new Float32Array(N).fill(1); this.size = new Float32Array(N); this.drag = new Float32Array(N); this.k = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('info', new THREE.BufferAttribute(this.info, 2));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { h: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: '#include <common>\nattribute vec3 color;attribute vec2 info;uniform float h;varying vec4 c;void main(){c=vec4(color,info.y);vec3 transformed=position;\n#include <project_vertex>\ngl_PointSize=info.y<=0.?0.:min(400.,info.x*h/-mvPosition.z);}',
      fragmentShader: 'varying vec4 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c.rgb*c.a*pow(max(0.,1.-d),1.8),1.);}',
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 6; scene.add(this.points);
    this.bolts = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.09, 1.1, 4, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ fog: false }), BN);
    this.bolts.setColorAt(0, c.set(0)); this.bolts.frustumCulled = false; this.bolts.count = 0; scene.add(this.bolts);
    this.lights = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffffff, 0, 22, 1.7); scene.add(l); return { l, t: 0, d: 1, k: 0 }; }); this.li = 0;
    this.rings = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.visible = false; scene.add(m); return { m, t: 0, d: 1, r: 1, col: new THREE.Color() }; }); this.ri = 0;
  }
  spawn(pos, vel, color, size, life, drag = 1.5, boost = 1) {
    const i = this.k = (this.k + 1) % N; c.set(color).multiplyScalar(boost);
    this.p.set([pos.x, pos.y, pos.z], i * 3); this.v.set([vel.x, vel.y, vel.z], i * 3); this.col.set([c.r, c.g, c.b], i * 3); this.size[i] = size; this.life[i] = this.max[i] = life; this.drag[i] = drag;
  }
  burst(pos, n, color, speed, size, life, boost = 3) { for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(speed * (0.25 + Math.random())); this.spawn(pos, v, color, size * (0.5 + Math.random()), life * (0.4 + Math.random() * 0.8), 2.5, boost); } }
  flash(pos, color, k = 60, dur = 0.18) { const f = this.lights[this.li = (this.li + 1) % this.lights.length]; f.l.position.copy(pos); f.l.color.set(color); f.k = k; f.t = f.d = dur; }
  shell(pos, color, r, dur = 0.35) { const f = this.rings[this.ri = (this.ri + 1) % this.rings.length]; f.m.position.copy(pos); f.col.set(color); f.r = r; f.t = f.d = dur; f.m.visible = true; }
  explode(pos, color = 0xff7a2a, k = 1) {
    this.burst(pos, 46 * k, 0xffb060, 9 * k, 0.3, 0.7, 4); this.burst(pos, 30 * k, color, 5 * k, 0.85 * k, 0.5, 1.6); this.burst(pos, 14 * k, 0x553322, 2.5, 1.9 * k, 1.1, 0.5);
    this.flash(pos, 0xffa860, 160 * k, 0.32); this.shell(pos, 0xff8a40, 2.6 * k);
  }
  drawBolts(list) {
    let n = 0;
    for (const b of list) { if (n >= BN) break; d.copy(b.v).normalize(); m4.compose(b.p, q.setFromUnitVectors(z, d), one.set(b.w, b.w, b.len)); this.bolts.setMatrixAt(n, m4); this.bolts.setColorAt(n++, b.color); }
    this.bolts.count = n; this.bolts.instanceMatrix.needsUpdate = true; this.bolts.instanceColor.needsUpdate = true;
  }
  update(dt) {
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) { this.info[i * 2 + 1] = 0; continue; }
      this.life[i] -= dt; const k = Math.exp(-this.drag[i] * dt), t = Math.max(0, this.life[i] / this.max[i]);
      for (let j = 0; j < 3; j++) { this.v[i * 3 + j] *= k; this.p[i * 3 + j] += this.v[i * 3 + j] * dt; }
      this.info[i * 2] = this.size[i] * (1.3 - t * 0.3); this.info[i * 2 + 1] = t * t;
    }
    for (const a of ['position', 'color', 'info']) this.points.geometry.attributes[a].needsUpdate = true;
    for (const f of this.lights) { f.t = Math.max(0, f.t - dt); f.l.intensity = f.k * (f.t / f.d) ** 2; }
    for (const f of this.rings) if (f.m.visible) { f.t -= dt; const t = Math.max(0, f.t / f.d); f.m.scale.setScalar(Math.max(0.01, f.r * (1 - t * t))); f.m.material.color.copy(f.col).multiplyScalar(t * t * 1.2); f.m.visible = f.t > 0; }
  }
}
