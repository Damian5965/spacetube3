// Отсеки третьей версии: «Турбина» (туман и вентиляторы), «Резервуар» (подводная галерея), «Архив» (чёрное стекло и световые шлюзы).
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { onWall } from './builder.js'; import { SECTORS, HOLES } from './level.js'
import { R, ZONE, point, radial, center, tangent, surfaceQuat, wrap, rng, clamp, rand, damp } from './path.js'
import { refl, shader, glowFn } from './gfx.js'
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), D = Math.PI / 180, v = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4()
const BLADES = 5, BW = 0.226, sec = (id) => SECTORS.find((x) => x.id === id)
export const bladeHit = (f, a, m = 0) => { const p = (Math.PI * 2) / BLADES, d = wrap(a - f.ang), k = d - Math.round(d / p) * p; return Math.abs(k) < BW + m }
export const inGap = (g, a) => Math.abs(wrap(a - g.ang)) < g.half
export const extra3 = {
  newMats(t) {
    const M = this.mats, std = (o) => new THREE.MeshStandardMaterial(o), e = (k, i) => ({ envMap: this.env[k], envMapIntensity: i })
    M.mist.amber = new THREE.MeshBasicMaterial({ color: C(0xffa040, 1.5) })
    M.aqua.wet = refl(std({ ...e('aqua', 0.7), map: t.metal, normalMap: t.metal_n, color: C(0x7a959c, 1.4), metalness: 0.8, roughness: 0.22 }), 0.7)
    M.aqua.glass.opacity = 0.16; M.aqua.shell = std({ ...e('aqua', 0.6), map: t.moss, normalMap: t.moss_n, color: C(0xa8b8a8, 1.1), roughness: 0.7, metalness: 0.1 })
    // чёрное стекло: бегущие строки и импульсы по стыкам
    const pat = (k) => `{vec2 p=vMapUv*vec2(1.,1.);float cx=floor(p.x*14.),r=fract(sin(cx*91.7+${k}.)*4375.5),y=p.y*22.+uT*(1.2+r*3.)*(r>.5?1.:-1.),cy=floor(y);float h=fract(sin(cx*12.9+cy*78.2)*43758.5);vec2 f=fract(vec2(p.x*14.,y));float g=step(.62,h)*step(.72,r)*smoothstep(.2,.3,f.x)*smoothstep(.8,.7,f.x)*smoothstep(.2,.35,f.y)*smoothstep(.8,.65,f.y);float ln=smoothstep(.018,.004,abs(fract(p.x*2.)-.5))*(.05+.9*pow(fract(p.y*.32-uT*.35+floor(p.x*2.)*.37),14.));totalEmissiveRadiance+=vec3(.55,.85,1.)*(g*.34*(.35+.65*fract(h*17.))+ln*1.3);}`
    M.data.slab = glowFn(refl(std({ ...e('data', 0.9), map: t.panel, normalMap: t.panel_n, normalScale: new THREE.Vector2(0.35, 0.35), color: C(0x2a3036, 1), metalness: 0.7, roughness: 0.16 }), 0.75), pat(1), 'd1')
    M.data.rack = glowFn(refl(std({ ...e('data', 0.8), map: t.panel, color: C(0x1c2126, 1), metalness: 0.8, roughness: 0.3 }), 0.4), '{vec2 p=vMapUv*vec2(9.,16.),i=floor(p),f=fract(p);float h=fract(sin(dot(i,vec2(12.9,78.2)))*43758.5),b=step(.55,h)*step(.4,fract(h*9.+uT*(.3+h)));totalEmissiveRadiance+=mix(vec3(.4,.85,1.),vec3(1.,.25,.35),step(.93,h))*b*smoothstep(.5,.2,length(f-.5))*1.1;}', 'd2')
    M.data.line = new THREE.MeshBasicMaterial({ color: C(0xbfeaff, 1.15) }); M.data.hot = new THREE.MeshBasicMaterial({ color: C(0xff4a6a, 1.5) })
  },
  build_mist(b, x) {
    const M = this.mats.mist, r = rng(3301), box = new THREE.BoxGeometry(1, 1, 1); let n = 0
    for (let s = x.s0; s < x.s1 - 0.1; s += 7, n++) {
      const L = Math.min(7, x.s1 - s); b.ring(M.metal, s, [[-0.45, 6.15], [-0.45, 5.88], [-0.3, 5.74], [0.3, 5.74], [0.45, 5.88], [0.45, 6.15]], 64, 2.2); if (n % 2) b.ring(M.hazard, s, [[-0.2, 5.735], [0.2, 5.735]], 18, 0.7, (n * 70) * D, (n * 70 + 90) * D)
      if (n % 2 === 0) this.lampS(s + 3.5)
      for (let k = 0; k < 8; k++) { const a0 = k * 45 * D, z = r(); b.patch(z < 0.34 ? M.ridge : z < 0.68 ? M.dark : M.metal, s, s + L, a0, a0 + 45 * D, R, z < 0.34 ? 0.8 : 3.4, 8, 5) }
      for (const a of [15, 100, 190, 285]) { if ([0.6, 3.5, 6.4].some((z) => b.inHole(a * D, s + z)) || HOLES.some((h) => h.s0 < s + L && h.s1 > s && Math.abs(wrap(a * D - h.a)) < h.w + 0.1)) continue; b.add(M.pipe, new THREE.CylinderGeometry(0.19, 0.19, L, 14).rotateX(Math.PI / 2), onWall(a * D, 0.05, 0, 1, L / 2), s); b.add(M.dark, box, onWall(a * D, 0.1, 0, 1, 2.2).multiply(new THREE.Matrix4().makeScale(0.7, 0.36, 0.4)), s); if (n % 2 === 0) b.add(M.lamp, box, onWall(a * D, 0.3, 0, 1, 2.2).multiply(new THREE.Matrix4().makeScale(0.36, 0.05, 0.18)), s) }
      if (n % 3 === 2) b.flush()
    }
    // оборванные кабели и трубы поперёк шахты: в тумане видны силуэтами
    const P = (a, h, z) => new THREE.Vector3(Math.sin(a) * (R - h), -Math.cos(a) * (R - h), z)
    for (let i = 0; i < 22; i++) { const a = r() * 6.28, z = x.s0 + 9 + i * 5.7, da = 1.3 + r() * 1.3, p0 = P(a, 0, z), p1 = P(a + da, 0, z + (r() - 0.5) * 4), c = p0.clone().add(p1).multiplyScalar(0.5); c.x *= 0.95; c.y *= 0.95; if (Math.hypot(c.x, c.y) > 3.9) continue; b.add(M.dark, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, c, p1), 20, 0.03 + r() * 0.08, 7), null, 0) }
    b.flush(); this.crates(b, x, [[14, 40], [15.2, 52], [38, -110], [70, 80], [88, 170], [112, -30], [130, 100]])
  },
  build_aqua(b, x) {
    const M = this.mats.aqua, r = rng(8123), box = new THREE.BoxGeometry(1, 1, 1), pipe = new THREE.CylinderGeometry(0.06, 0.06, 1, 8).rotateX(Math.PI / 2); let n = 0
    for (let s = x.s0; s < x.s1 - 0.1; s += 7, n++) {
      const L = Math.min(7, x.s1 - s); b.ring(M.metal, s, [[-0.4, 6.35], [-0.4, 5.9], [-0.24, 5.78], [0.24, 5.78], [0.4, 5.9], [0.4, 6.35]], 72, 1.8); b.ring(M.lamp, s, [[0.405, 5.98], [0.42, 5.94]], 72); b.ring(M.pipe, s, [[-0.56, 5.98], [-0.48, 5.92], [-0.4, 5.92]], 64); if (n % 2 === 0) this.lampS(s + 3.5)
      for (let k = 0; k < 6; k++) {
        const ab = (k * 60 + 30) * D, a0 = ab + 0.06, a1 = ab + 60 * D - 0.06, am = (a0 + a1) / 2
        if (!b.inHole(ab, s + 1) && !b.inHole(ab, s + 3.5) && !b.inHole(ab, s + 6)) { b.add(M.wet, box, onWall(ab, 0.05, 0, 1, L / 2).multiply(new THREE.Matrix4().makeScale(0.6, 0.17, L)), s, false, 1); for (const o of [-1, 1]) b.add(M.pipe, pipe, onWall(ab + o * 0.075, 0.06, 0, 1, L / 2).multiply(new THREE.Matrix4().makeScale(1, 1, L)), s); if ((n + k) % 3 === 0) b.add(M.lamp, box, onWall(ab, 0.15, 0, 1, L / 2).multiply(new THREE.Matrix4().makeScale(0.12, 0.05, 1.6)), s) }
        const solid = (k === 5 || k === 0) ? n % 3 === 1 : r() < 0.13; if (solid) { b.patch(M.wet, s + 0.4, s + L - 0.4, a0, a1, R, 2.6, 8, 5); b.patch(M.hazard, s + 0.45, s + 0.95, a0 + 0.04, a1 - 0.04, R - 0.007, 0.9) } else b.patch(M.glass, s + 0.4, s + L - 0.4, a0, a1, R, 4, 12, 5)
        // ракушки и водоросли снаружи на балках
        if (r() < 0.7) b.patch(M.shell, s + r() * 3, s + 3.5 + r() * 3, ab - 0.12, ab + 0.12, R + 0.16, 1.4, 4, 5, (a, z) => 0.05 * Math.sin(z * 5 + a * 20))
      }
      if (n % 3 === 2) b.flush()
    } b.flush(); this.crates(b, x, [[16, 20], [52, -30], [64, 150], [96, 0], [112, 100]]); this.sea(x)
  },
  /** Вода за стеклом: глубина с лучами, медузы, водоросли, пузыри и левиафан. */
  sea(x) {
    const g = (this.seaG = new THREE.Group()), r = rng(515), fade = 'float w=exp(-vD*.034);', mid = (x.s0 + x.s1) / 2; this.scene.add(g)
    const deep = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { T: { value: 0 } }, vertexShader: 'varying vec3 d;void main(){d=position/400.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float T;varying vec3 d;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){vec3 e=normalize(d);float y=e.y;vec3 c=mix(vec3(.001,.006,.014),vec3(.006,.075,.105),smoothstep(-.75,.35,y));c=mix(c,vec3(.05,.33,.36),pow(clamp(y,0.,1.),2.2));vec2 q=e.xz/max(y+.42,.12);float ray=n(q*3.6+T*.07)*n(q*7.3-T*.05);c+=vec3(.10,.42,.42)*smoothstep(.16,.6,ray)*smoothstep(-.32,.75,y)*.5;gl_FragColor=vec4(c,1.);}` })); deep.renderOrder = -10; deep.frustumCulled = false; g.add(deep); this.deep = deep
    // водоросли
    const kg = new THREE.PlaneGeometry(0.7, 1, 1, 14).translate(0, 0.5, 0), kelp = new THREE.InstancedMesh(kg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { T: { value: 0 } }, vertexShader: 'uniform float T;varying vec2 u;varying float vD,k;void main(){u=uv;vec4 o=instanceMatrix*vec4(0.,0.,0.,1.);k=fract(o.x*.37+o.z*.21);vec4 p=instanceMatrix*vec4(position,1.);float b=uv.y*uv.y;p.x+=sin(T*.7+uv.y*5.+k*6.3)*b*1.9;p.z+=cos(T*.55+uv.y*4.+k*9.)*b*1.6;p=modelViewMatrix*p;vD=-p.z;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec2 u;varying float vD,k;void main(){float e=abs(u.x-.5)*2.;if(e>.45+.5*abs(sin(u.y*26.+k*7.)))discard;float w=exp(-vD*.05);vec3 c=mix(vec3(.01,.05,.03),vec3(.08,.2,.07),u.y)*(1.-e*.5);gl_FragColor=vec4(mix(vec3(.004,.04,.055),c,w),1.);}' }), 170)
    for (let i = 0; i < 170; i++) { const s = x.s0 - 8 + r() * 156, side = r() < 0.5 ? -1 : 1; center(s, v).addScaledVector(radial(s, side * (0.95 + r() * 0.5), v2), 11 + r() * 13); v.y -= 6 + r() * 4; const h = 8 + r() * 13; m4.compose(v, q.setFromAxisAngle(v3.set(0, 1, 0), r() * 6), v2.set(0.8 + r(), h, 1)); kelp.setMatrixAt(i, m4) } kelp.frustumCulled = false; g.add(kelp); this.kelp = kelp
    // медузы
    const bell = new THREE.SphereGeometry(1, 20, 10, 0, 6.283, 0, 1.75), tn = 9, tp = [], ti = []; for (let i = 0; i < tn; i++) { const a = i / tn * 6.283, l = 2.2 + (i % 3) * 0.9; for (let j = 0; j <= 8; j++) { const w = 0.05 * (1 - j / 9); for (const o of [-1, 1]) tp.push(Math.cos(a) * 0.62 - Math.sin(a) * w * o, -0.1 - (j / 8) * l, Math.sin(a) * 0.62 + Math.cos(a) * w * o); if (j < 8) { const k = (i * 9 + j) * 2; ti.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) } } }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(tp.map((_, i) => (i % 3 === 1 ? 0 : 1)), 3)); tg.setIndex(ti)
    const jm = (tent) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { T: { value: 0 } }, vertexShader: `uniform float T;varying vec3 nn,vw,p0;varying float vD,k;void main(){vec4 o=instanceMatrix*vec4(0.,0.,0.,1.);k=fract(o.x*.31+o.z*.17);float t=T*(1.1+k*.6)+k*20.,pu=sin(t);vec3 p=position;p0=p;${tent ? 'float l=-p.y;p.xz*=1.-.16*pu*exp(-l*.6);p.x+=sin(t*.7-l*1.6)*l*.16;p.z+=cos(t*.6-l*1.4)*l*.16;' : 'float e=smoothstep(.6,-.2,p.y);p.xz*=1.-.2*pu*e;p.y*=.72+.12*pu;'}vec4 w=instanceMatrix*vec4(p,1.);w.y+=sin(t)*.35+sin(T*.2+k*9.)*1.4;w=modelViewMatrix*w;vD=-w.z;vw=normalize(-w.xyz);nn=normalize(normalMatrix*mat3(instanceMatrix)*normal);gl_Position=projectionMatrix*w;}`, fragmentShader: `uniform float T;varying vec3 nn,vw,p0;varying float vD,k;void main(){vec3 c=mix(vec3(.2,.85,1.),vec3(1.,.35,.75),step(.55,k));${fade}${tent ? 'float a=exp(p0.y*.55)*.5;' : 'float f=pow(max(0.,1.-abs(dot(normalize(nn),vw))),1.7);float a=.07+f*.8+smoothstep(.12,.0,abs(p0.y+.12))*.5+smoothstep(.35,.0,length(p0.xz))*.35;'}gl_FragColor=vec4(c*a*w*.62,1.);}` })
    this.jelly = [bell, tg].map((geo, j) => { const m = new THREE.InstancedMesh(geo, jm(j), 34); m.frustumCulled = false; m.renderOrder = 1; g.add(m); return m }); for (let i = 0; i < 34; i++) { const s = x.s0 - 4 + r() * 148; center(s, v).addScaledVector(radial(s, r() * 6.28, v2), 8.6 + r() * 11); const k = 0.5 + r() * 1.1; m4.compose(v, q.set((r() - 0.5) * 0.5, r(), (r() - 0.5) * 0.5, 1).normalize(), v2.set(k, k, k)); this.jelly.forEach((m) => m.setMatrixAt(i, m4)) }
    // пузыри и взвесь вокруг камеры
    const N = 900, pp = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) pp[i] = r(); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); pg.setAttribute('p', new THREE.BufferAttribute(pp, 4)); this.motes = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { T: { value: 0 }, c: { value: new THREE.Vector3() }, H: this.fx.uH }, vertexShader: 'attribute vec4 p;uniform float T,H;uniform vec3 c;varying float a,b;void main(){b=step(.86,p.w);vec3 q=p.xyz*44.+vec3(sin(T*.3+p.w*40.),T*mix(.12,2.4,b)*(0.5+p.w),cos(T*.25+p.w*30.));q=mod(q-c,44.)-22.+c;vec4 w=viewMatrix*vec4(q,1.);a=smoothstep(22.,8.,length(q-c))*smoothstep(6.6,7.6,length(q-c));gl_PointSize=mix(.05,.16,b)*(0.5+p.w)*H/max(.3,-w.z);gl_Position=projectionMatrix*w;}', fragmentShader: 'varying float a,b;void main(){float r=length(gl_PointCoord-.5)*2.;float f=mix(smoothstep(1.,.0,r),smoothstep(1.,.85,r)*smoothstep(.5,.95,r)+.08*step(r,1.),b);gl_FragColor=vec4(vec3(.45,.9,1.)*f*a*.45,1.);}' })); this.motes.frustumCulled = false; g.add(this.motes)
    // левиафан: тёмный силуэт с огнями вдоль бока
    const prof = [[0, -1], [0.05, -0.97], [0.12, -0.8], [0.1, -0.62], [0.34, -0.42], [0.72, -0.12], [0.96, 0.22], [1, 0.5], [0.86, 0.76], [0.5, 0.94], [0, 1]].map(([a, y]) => new THREE.Vector2(a * 2.7, y * 13)), bg = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(48), 26).rotateX(Math.PI / 2), fin = new THREE.Shape(); fin.moveTo(0, 0); fin.quadraticCurveTo(3.4, -1.6, 5.4, -5); fin.quadraticCurveTo(2, -3.8, 0, -3.4)
    const wm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { T: { value: 0 } }, vertexShader: 'uniform float T;varying vec3 nn,vw,p0;varying float vD;void main(){vec3 p=position;p0=p;p.y*=.84;float z=p.z/13.;p.y+=sin(T*.9+z*2.2)*pow(max(0.,.5-z*.5),1.6)*3.;vec4 w=modelViewMatrix*vec4(p,1.);vD=-w.z;vw=normalize(-w.xyz);nn=normalize(normalMatrix*normal);gl_Position=projectionMatrix*w;}', fragmentShader: 'uniform float T;varying vec3 nn,vw,p0;varying float vD;void main(){float w=exp(-vD*.036),f=pow(max(0.,1.-abs(dot(normalize(nn),vw))),2.5);vec3 c=vec3(.006,.028,.038)+vec3(.05,.24,.28)*f+vec3(.03,.1,.1)*max(0.,nn.y);float z=p0.z*1.1,d=length(vec2(fract(z)-.5,(p0.y+.35+.25*sin(p0.z*.5))*2.2));c+=vec3(.25,.95,1.)*smoothstep(.3,.05,d)*step(-10.,p0.z)*step(p0.z,10.5)*(.35+.65*sin(T*1.6-p0.z*.6)*sin(T*1.6-p0.z*.6));float e=length(vec2(p0.z-10.2,p0.y-.1));c+=vec3(1.,.75,.35)*smoothstep(.34,.2,e)*1.2;gl_FragColor=vec4(mix(vec3(.004,.045,.06),c,w),1.);}' })
    const W = (this.whale = new THREE.Group()), fg = new THREE.ShapeGeometry(fin, 8).rotateX(-Math.PI / 2); W.add(new THREE.Mesh(bg, wm)); for (const o of [-1, 1]) { const f = new THREE.Mesh(fg, wm); f.scale.x = o; f.position.set(o * 1.9, -0.8, 5); W.add(f); const t = new THREE.Mesh(fg, wm); t.scale.set(o * 0.8, 1, 0.8); t.position.set(0, 0, -11.6); W.add(t) } W.traverse((o) => (o.frustumCulled = false)); g.add(W); this.whaleS = x.s0 - 60; this.seaMats = [deep.material, kelp.material, ...this.jelly.map((m) => m.material), this.motes.material, wm]
    // стайка рыб: тело-конус и хвост, одна геометрия на всех, шевелятся в шейдере
    const body = new THREE.ConeGeometry(0.16, 0.62, 7).rotateX(Math.PI / 2), tail = new THREE.ConeGeometry(0.15, 0.28, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.42)
    const fishMat = new THREE.MeshStandardMaterial({ color: 0x8fd8e8, metalness: 0.5, roughness: 0.35, emissive: 0x0d3b46, emissiveIntensity: 1.1 })
    fishMat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = { value: 0 }; this.fishU = sh.uniforms.uT
      sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17;
        #else
          float ph = 0.0;
        #endif
        transformed.x += sin(uT * 2.2 + ph) * 0.06 * (0.6 + position.z);
        transformed.y += cos(uT * 1.7 + ph) * 0.04;`)
    }
    fishMat.customProgramCacheKey = () => 'fish8'
    const fishG = mergeGeometries([body, tail], false), nf = 130, fish = new THREE.InstancedMesh(fishG, fishMat, nf)
    for (let i = 0; i < nf; i++) { const fs = x.s0 + 4 + r() * 140, an = r() * 6.2832, rr = 8.5 + r() * 13, k = 0.55 + r() * 1.1
      center(fs, v).addScaledVector(radial(fs, an, v2), rr); v.y += (r() - 0.5) * 6
      m4.compose(v, q.setFromAxisAngle(v3.set(0, 1, 0), r() * 6.2832), v2.set(k, k, k)); fish.setMatrixAt(i, m4) }
    fish.frustumCulled = false; g.add(fish); this.fish = fish
  },
  build_data(b, x) {
    const M = this.mats.data, r = rng(1010), box = new THREE.BoxGeometry(1, 1, 1); let n = 0
    for (let s = x.s0; s < x.s1 - 0.1; s += 5, n++) {
      b.ring(M.dark, s, [[-0.16, 6.1], [-0.16, 5.9], [0.16, 5.9], [0.16, 6.1]], 60, 2); b.ring(n % 4 === 0 ? M.hot : M.line, s, [[-0.018, 5.895], [0.018, 5.895]], 72); if (n % 2 === 0) this.lampS(s + 2.5)
      for (let k = 0; k < 10; k++) { const a0 = k * 36 * D, dip = r() < 0.2; b.patch(M.slab, s, s + 5, a0 + 0.008, a0 + 36 * D - 0.008, R + (dip ? 0.03 : 0), 3.77, 5, 3) } b.ring(M.dark, s, [[0, 6.14], [5, 6.14]], 40, 3)
      if (n % 4 === 3) b.flush()
    }
    // стойки серверов: укрытия по обе стороны от дорожки
    const racks = [[13, 60], [13, -70], [13, 175], [22, 20], [37, 110], [37, 145], [47, -30], [47, -60], [58, 60], [58, 95], [61, -140], [73, 10], [75, 130], [75, -100], [87, 170], [87, 200], [94, 40], [94, -45], [108, 0], [108, 32], [111, 140], [117, -80], [130, 60], [130, -60]]
    for (const [s, a] of racks) { const h = 1.5 + r() * 0.9, m = onWall(a * D, h / 2 - 0.05, 0, 1); b.add(M.rack, box, m.clone().multiply(new THREE.Matrix4().makeScale(1.25, h, 0.75)), x.s0 + s, false, 1); b.add(M.line, box, onWall(a * D, h - 0.03, 0, 1).multiply(new THREE.Matrix4().makeScale(1.27, 0.025, 0.77)), x.s0 + s); this.collide(x.s0 + s, a * D, 0.62, h) } b.flush()
    // кубы памяти на оси
    const N = 260, m = (this.cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.data?.rack ?? M.rack, N)); this.cubeD = []; for (let i = 0; i < N; i++) { const c = [34, 78, 116][i % 3], a = r() * 6.28, y = r() * 2 - 1; this.cubeD.push({ s: x.s0 + c, d: new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)), g: new THREE.Vector3(Math.round(r() * 4 - 2), Math.round(r() * 4 - 2), Math.round(r() * 4 - 2)).multiplyScalar(0.36), k: 0.1 + r() * 0.22, o: r() * 6 }) } m.frustumCulled = false; m.userData = { s0: x.s0, s1: x.s1 }; this.scene.add(m); this.chunksExtra.push(m)
  },
  addFans() {
    this.fans = []; const M = this.mats.mist, x = sec('mist'), g0 = new THREE.BoxGeometry(1, 4.4, 0.1, 4, 8, 1), p = g0.attributes.position; for (let i = 0; i < p.count; i++) { const rr = p.getY(i) + 3.35, l = p.getX(i) * 2 * BW * rr * (0.75 + 0.25 * rr / 5.5); p.setXYZ(i, l, -rr, p.getZ(i) + l * 0.42) } g0.computeVertexNormals()
    ;[[32, 0.62, 0.8], [64, -0.75, -2.2], [94, 0.55, 2.4], [127, -0.9, 0.3]].forEach(([ds, w, la], i) => {
      const s = x.s0 + ds, g = new THREE.Group(), spin = new THREE.Group(); center(s, g.position); surfaceQuat(s, 0, g.quaternion); g.add(spin); for (let k = 0; k < BLADES; k++) { const m = new THREE.Mesh(g0, k % 2 ? M.metal : M.dark); m.rotation.z = -k / BLADES * Math.PI * 2; m.castShadow = true; spin.add(m) }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 0.9, 24).rotateX(Math.PI / 2), M.metal); spin.add(hub); const cap = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.05, 6, 40), M.red); cap.position.z = -0.46; spin.add(cap)
      for (const a of [0.4, 0.4 + Math.PI]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5.9, 8).translate(0, -2.95, 0), M.dark); t.rotation.z = a; t.position.z = 0.75; g.add(t) }
      const L = center(s + 5, new THREE.Vector3()).addScaledVector(radial(s + 5, la, v), 2.4), lamp = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({ color: C(0xffe0b8, 2), side: THREE.DoubleSide })); lamp.position.copy(L); lamp.quaternion.copy(surfaceQuat(s + 5, 0)); lamp.userData = { s0: s, s1: s }; this.scene.add(lamp); this.chunksExtra.push(lamp)
      g.userData = { s0: s, s1: s }; this.scene.add(g); this.chunksExtra.push(g); this.fans.push({ s, w, ang: i, spin, L, c: center(s), e: new THREE.Vector3().copy(radial(s, Math.PI / 2, v)), u: radial(s, Math.PI, new THREE.Vector3()) })
    })
  },
  addGates() {
    this.gates = []; const x = sec('data'); for (const [ds, w, half] of [[23, 0.45, 0.75], [54, -0.55, 0.7], [91, 0.65, 0.66], [119, -0.75, 0.66]]) {
      const s = x.s0 + ds, u = { ang: { value: 0 }, half: { value: half }, hit: { value: 0 } }, m = new THREE.Mesh(new THREE.RingGeometry(0.35, 5.98, 96, 4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { T: this.plateU, ...u }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float T,ang,half,hit;varying vec2 p;void main(){float r=length(p),a=atan(-p.x,-p.y)-ang;a=abs(mod(a+3.14159,6.28318)-3.14159);float o=smoothstep(half-.02,half+.02,a);float g1=smoothstep(.05,.0,abs(fract(r*2.4)-.5)*.42),g2=smoothstep(.06,.0,abs(fract(a*7.6394)-.5)*r*.13);float sc=.35+.65*pow(fract(r*.22-T*.45),6.);vec3 c=vec3(.5,.85,1.)*(max(g1,g2)*sc*.8+.035)*o;float e=smoothstep(.09,.0,abs(a-half)*r);c+=vec3(1.,.28,.4)*e*1.5;c+=vec3(1.,.3,.4)*hit*o*max(g1,g2);gl_FragColor=vec4(c*smoothstep(5.98,5.9,r),1.);}'.replaceAll('half', 'hf') }))
      m.material.uniforms.hf = u.half; center(s, m.position); surfaceQuat(s, 0, m.quaternion); m.renderOrder = 5; m.userData = { s0: s, s1: s }; this.scene.add(m); this.chunksExtra.push(m); this.gates.push({ s, w, half, ang: ds, u })
    }
  },
  /** Порыв ветра в «Турбине»: сила 0..1. */
  wind(s) { const x = sec('mist'); if (s < x.s0 + ZONE + 2 || s > x.s1 - 4) return 0; const c = this.time.value % 10; return clamp(Math.min(c - 5.6, 9.6 - c) * 1.4, 0, 1) },
  updateNew(dt, t, s, cam) {
    const fx = this.fx, X = sec('mist'), A = sec('aqua'), Q = sec('data')
    if (s > X.s0 - 60 && s < X.s1 + 10) { for (const f of this.fans) { f.ang = wrap(f.ang + f.w * dt * (1 + this.wind(s) * 0.4)); f.spin.rotation.z = -f.ang } const w = this.wind(s); if (w > 0.1) for (let i = 0; i < 3; i++) if (Math.random() < dt * 60 * w) { const z = s + rand(2, 18); center(z, v).addScaledVector(radial(z, rand(6.28), v2), rand(1, 5.6)); tangent(z, v3).multiplyScalar(-rand(14, 24)); if (Math.random() < 0.5) fx.streaks(v, 1, 0x9fc8d4, 20, v3.normalize(), 0.05, 0.5, 0.008, 0.8); else fx.smoke(v, v3, 0x5a7a84, 0.7, 1.2, 0.12, 2) } }
    const on = s > A.s0 - 8 && s < A.s1 + 8; this.seaG.visible = on; if (on) {
      for (const m of this.seaMats) m.uniforms.T.value = t; if (this.fishU) this.fishU.value = t; this.deep.position.copy(cam.position); this.motes.material.uniforms.c.value.copy(cam.position); this.whaleS += dt * 5.5; if (this.whaleS > A.s1 + 90) this.whaleS = A.s0 - 70; const z = this.whaleS, a = Math.PI / 2 + Math.sin(t * 0.09) * 0.7; center(z, v).addScaledVector(radial(z, a, v2), 17 + Math.sin(t * 0.13) * 4); this.whale.position.copy(v); tangent(z, v3); this.whale.lookAt(v3.add(v)); if (Math.abs(z - s) < 26 && !this.sang) { this.sang = true; this.audio.whale?.() } if (z < A.s0 - 50) this.sang = false }
    if (this.cubes.visible && s > Q.s0 - 30) { this.cubeD.forEach((c, i) => { const k = clamp(Math.sin(t * 0.5 + (c.s % 7)) * 1.6 + 0.4, 0, 1), e = k * k * (3 - 2 * k), rr = 1.6 + Math.sin(t * 0.8 + c.o) * 0.35; center(c.s, v).addScaledVector(v2.copy(c.d).multiplyScalar(rr).lerp(c.g, e), 1); q.setFromAxisAngle(c.d, (1 - e) * (t * 0.7 + c.o)); this.cubes.setMatrixAt(i, m4.compose(v, q, v2.setScalar(c.k + (0.34 - c.k) * e))) }); this.cubes.instanceMatrix.needsUpdate = true }
    if (s > Q.s0 - 40) for (const g of this.gates) { g.ang = wrap(g.ang + g.w * dt); g.u.ang.value = g.ang; g.u.hit.value *= 1 - damp(5, dt) }
  },
}
