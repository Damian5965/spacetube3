// Космос за стеклом: звёзды, туманность, Земля из NightClub (T_BackgroundSpace), дневная планета, обломки.
import * as THREE from 'three'
import { A } from './assets.js'; import { shader } from './gfx.js'; import { LEN, S3, center, tangent, radial, rng } from './path.js'
import { SECTORS } from './level.js'
const BH = S3(1115)
import { SIDE } from './deck.js'
const DECK_VIEW = { 0: 'nebula', 1: 'night', 2: 'day', 3: 'hole', 4: 'nebula', 5: 'nebula', 6: 'nebula', 7: 'day', 8: 'night', 9: 'hole', 10: 'nebula', 11: 'nebula' }
/** Оттенок туманности под тему отсека: одна фотография, разные цвета за окном. */
const NEB = { amber: [1.05, 0.82, 0.62], neon: [1.1, 0.72, 1.2], aqua: [0.62, 1.0, 1.15], bio: [0.72, 1.12, 0.72], rift: [1.15, 0.78, 0.95], void: [0.9, 0.78, 1.25] }
const NOISE = `float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*ns(p);p=p*2.03+7.1;a*=.5;}return s;}`
/** Один раз считаем дорогой шейдер в текстуру, дальше рисуем бесплатно. */
function bake(renderer, w, h, frag) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.NoColorSpace }); rt.texture.wrapS = THREE.RepeatWrapping
  const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 vUv;${NOISE}\nvec3 sph(){float a=vUv.x*6.2831853,b=(vUv.y-.5)*3.1415926;return vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a));}\n${frag}` })); sc.add(q)
  renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(null); q.geometry.dispose(); q.material.dispose(); return rt.texture
}
export class Space {
  constructor(scene, renderer) {
    this.root = new THREE.Group(); scene.add(this.root)
    const sky = bake(renderer, 2048, 1024, `void main(){vec3 d=sph();float n=fbm(d*2.3+3.),m=fbm(d*5.+9.);vec3 c=vec3(.004,.006,.014);c+=vec3(.05,.02,.11)*pow(smoothstep(.45,.8,n),2.)*1.6;c+=vec3(.0,.05,.09)*pow(smoothstep(.5,.85,m*n*1.9),2.)*1.5;
      vec3 g=floor(d*170.);float r=h3(g+.5);vec3 f=fract(d*170.)-.5;float st=step(.9935,r)*smoothstep(.32,.0,length(f));c+=st*mix(vec3(.6,.75,1.),vec3(1.,.8,.6),h3(g+3.))*(.35+fract(r*917.)*1.);gl_FragColor=vec4(pow(c,vec3(.4545)),1.);}`)
    sky.colorSpace = THREE.SRGBColorSpace; const flat = (m) => { m.fog = false; m.depthWrite = false; m.toneMapped = true; return m }
    // SRGB для RT не декодируется аппаратно — делаем это в материале
    const skyM = flat(new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { t: { value: sky }, k: { value: 1 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D t;uniform float k;varying vec2 vUv;void main(){gl_FragColor=vec4(pow(texture2D(t,vUv).rgb,vec3(2.2))*k,1.);}' }))
    this.skyM = skyM; this.sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), skyM); this.sky.renderOrder = -10; this.root.add(this.sky)
    // Ночная Земля пользователя: дуга горизонта на изогнутой панели (сложение, чёрный = прозрачный)
    const eg = new THREE.PlaneGeometry(5200, 1500, 1, 1); const uv = eg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.05 + uv.getX(i) * 0.9, 0.56 + uv.getY(i) * 0.22)
    this.earth = new THREE.Mesh(eg, flat(new THREE.MeshBasicMaterial({ map: A.tex.earth, blending: THREE.AdditiveBlending, transparent: true, color: new THREE.Color(3.4, 3.8, 4.8) }))); this.earth.renderOrder = -9; this.root.add(this.earth)
    // Туманность (фото пользователя) за стеклом: аддитивная, поэтому края картинки не видно
    this.neb = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flat(new THREE.MeshBasicMaterial({ map: A.tex.nebula, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.95, depthWrite: false })))
    this.neb.scale.setScalar(5200); this.neb.renderOrder = -9; this.root.add(this.neb)
    // Дневная планета
    const day = bake(renderer, 2048, 1024, `void main(){vec3 d=sph();float l=fbm(d*2.1+1.7)+.35*fbm(d*7.)-.16;float land=smoothstep(.52,.56,l);vec3 sea=mix(vec3(.01,.05,.14),vec3(.02,.16,.28),smoothstep(.35,.54,l));vec3 gr=mix(vec3(.1,.13,.06),vec3(.36,.27,.16),fbm(d*9.));vec3 c=mix(sea,gr,land);
      vec3 q=d+.35*vec3(fbm(d*3.),fbm(d*3.+5.),fbm(d*3.+9.));float cl=smoothstep(.47,.74,fbm(q*3.6+vec3(0,d.y*2.,0))*.75+fbm(q*13.)*.3);c=mix(c,vec3(.93,.96,1.),cl*.95);gl_FragColor=vec4(pow(c,vec3(.4545)),1.);}`)
    const atm = `uniform sampler2D t;uniform vec3 L;uniform vec3 A;uniform float k;varying vec2 vUv;varying vec3 vN,vV;`
    this.sun = new THREE.Vector3(0.45, 0.55, 0.35).normalize()
    this.planet = new THREE.Group(); const pu = { t: { value: day }, L: { value: this.sun }, A: { value: new THREE.Color(0.25, 0.6, 1.5) }, k: { value: 1 } }; this.pu = pu
    const vs = 'varying vec2 vUv;varying vec3 vN,vV;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}'
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1000, 96, 64), flat(new THREE.ShaderMaterial({ uniforms: pu, vertexShader: vs, fragmentShader: atm + 'void main(){vec3 n=normalize(vN);float d=max(dot(n,L),0.);vec3 c=pow(texture2D(t,vUv).rgb,vec3(2.2));float f=pow(max(0.,1.-max(dot(n,normalize(vV)),0.)),3.);c=c*(d*1.5+.015)+A*f*(d*.9+.08);gl_FragColor=vec4(c*k,1.);}' })))
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1045, 96, 64), flat(new THREE.ShaderMaterial({ uniforms: pu, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, vertexShader: vs, fragmentShader: atm + 'void main(){vec3 n=normalize(vN);float r=max(dot(-n,normalize(vV)),0.);float f=smoothstep(0.,.42,r);float d=max(dot(n,L)+.25,0.);gl_FragColor=vec4(A*pow(max(0.,f),2.2)*d*1.6*k,1.);}' })))
    ball.renderOrder = -9; halo.renderOrder = -8; this.planet.add(ball, halo); this.ball = ball; this.root.add(this.planet)
    this.debris(scene); this.blackHole(renderer)
  }
  debris(scene) {
    const r = rng(77), M = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Vector3(), d = new THREE.Vector3()
    let g = new THREE.IcosahedronGeometry(1, 3); { const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.75 + 0.28 * Math.sin(v.x * 3.1 + 1) * Math.cos(v.y * 2.7) + 0.13 * Math.sin(v.z * 7 + v.x * 5) + 0.05 * Math.sin(v.y * 15); p.setXYZ(i, v.x * k * 1.2, v.y * k, v.z * k * 0.9) } g.computeVertexNormals() }
    const mat = new THREE.MeshStandardMaterial({ color: 0x5b5450, map: A.tex.metal, roughness: 0.95, metalness: 0.05, fog: false }); this.rocks = new THREE.InstancedMesh(g, mat, 420); let i = 0
    for (; i < 420; i++) { const s = r() * (LEN + 14), a = r() * 7, k = 26 + r() * r() * 190; center(s, c).addScaledVector(radial(s, a, d), k); q.set(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize(); const z = 0.4 + r() * r() * 5 * (k / 60); this.rocks.setMatrixAt(i, M.compose(c, q, d.set(z, z, z))) }
    this.rocks.frustumCulled = false; scene.add(this.rocks)
    // Обломки той же модульной станции
    this.wrecks = []; const src = A.gltf.exterior.scene
    for (const [s, a, k, z] of [[60, 1.9, 62, 2.2], [118, -1.5, 80, 3.2], [150, 2.8, 110, 4], [501, -1.9, 60, 2.2], [556, 1.7, 85, 3.4], [596, 2.9, 70, 2.4], [660, -2.2, 90, 3.4], [730, 1.8, 70, 2.6], [1070, -1.4, 45, 2.4], [1110, 1.6, 60, 3], [1160, -2.4, 52, 2.2], [1230, 2, 60, 3]].map(([s, ...q]) => [S3(s), ...q])) { const o = src.clone(true); o.traverse((m) => { if (m.isMesh) { m.material = m.material.clone(); m.material.fog = false; m.material.envMapIntensity = 0.35; m.material.side = THREE.DoubleSide } }); center(s, o.position).addScaledVector(radial(s, a, d), k); o.quaternion.set(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize(); o.scale.setScalar(z); o.userData.s = s; o.userData.w = (r() - 0.5) * 0.03; scene.add(o); this.wrecks.push(o) }
  }
  /** Чёрная дыра: траектории лучей считаем один раз в текстуру, а диск рисуем поверх — шейдер дешёвый.
   *  В текстуре 1280² гладко фильтруется, поэтому нет пикселей; горячее пятно и мерцание оживляют диск. */
  blackHole(renderer) {
    const N = 2048, rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }), sc = new THREE.Scene()
    sc.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 u;void main(){float th=.16;vec3 F=vec3(0.,sin(th),-cos(th))*-1.;vec3 cam=vec3(0.,sin(th)*30.,cos(th)*30.),f=normalize(-cam),r=vec3(1.,0.,0.),up=cross(r,f);vec3 p=cam,v=normalize(f+(r*u.x+up*u.y)*.62);p+=v*14.;vec3 hv=cross(p,v);float h2=dot(hv,hv);vec4 o=vec4(0.);int n=0;for(int i=0;i<420;i++){float R=length(p);if(R<1.)break;if(R>34.)break;float dt=clamp(R*.035,.02,.5);vec3 q=p+v*dt;if(p.y*q.y<0.){vec3 h=mix(p,q,p.y/(p.y-q.y));float d=length(h);if(d>2.4&&d<13.){if(n==0)o.xy=h.xz;else if(n==1)o.zw=h.xz;n++;}}v+=-1.5*h2*q/pow(length(q),5.)*dt;p=q;}gl_FragColor=o;}` })))
    renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(null)
    const m = shader(`uniform sampler2D t;
float ang(float a){return atan(sin(a),cos(a));}
vec3 em(vec2 h,float k){float r=length(h);if(r<2.5)return vec3(0.);float a=atan(h.y,h.x),w=7./pow(r,1.5);float tt=T*w*.55;
  vec2 c=mat2(cos(tt),sin(tt),-sin(tt),cos(tt))*h;
  float n=fb(c*1.15+vec2(r*1.8))*.55+fb(vec2(r*5.5,3.))*.75+fb(c*4.6+vec2(r*9.,T*.06))*.32;
  float s=smoothstep(2.6,3.4,r)*smoothstep(12.6,6.,r);
  float dp=pow(max(0.,1.+.62*h.x/r/sqrt(max(r-1.,.5))*1.35),3.4);
  vec3 col=mix(vec3(1.,.36,.09),vec3(1.,.8,.55),clamp(dp*.55-.1+2./r,0.,1.));
  float g=pow(max(0.,n),2.6);
  // горячее пятно: одно яркое пятно обходит диск по орбите, диск перестаёт быть неподвижным
  float hot=exp(-pow(ang(a-(T*.42+1.1))*2.6,2.))*exp(-pow((r-3.5)*1.05,2.))*1.5;
  float fl=.93+.07*sin(T*1.35+r*.6)+.04*sin(T*3.1-r*1.3);
  return col*s*(g+.12)*pow(max(0.,n),.7)*1.65*dp*(3.4/r)*k*fl+col*hot*s*1.2; }
vec4 S(vec2 q){return texture2D(t,q);}
void main(){vec2 px=vec2(1./2048.);vec3 c=vec3(0.);for(int i=0;i<4;i++){vec4 s=S(u+vec2(i==0||i==2?-.42:.42,i<2?-.42:.42)*px);c+=em(s.xy,1.)+em(s.zw,.8);}c*=.25;
  vec2 d=(u-.5)*2.;float r=length(d),bh=smoothstep(.147,.139,r);
  float g=exp(-r*4.2)*.16;
  // фотонное кольцо: тонкая яркая дуга у самой тени
  float pr=exp(-pow((r-.156)*115.,2.))+.35*exp(-pow((r-.176)*42.,2.));
  c+=vec3(1.,.52,.22)*(g+pr*.55)*(1.-bh);
  gl_FragColor=vec4(c*smoothstep(1.,.75,r),max(bh,clamp(max(c.r,c.g),0.,1.)));}`, { t: { value: rt.texture } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })
    m.toneMapped = true; this.bh = new THREE.Mesh(new THREE.PlaneGeometry(6200, 6200), m); this.bh.renderOrder = -9; this.root.add(this.bh)
  }
  /** kind: 'day' | 'night' | 'off' — что видно за стеклом. */
  /** Светило ставится прямо напротив скамьи тихой палубы; в закрытых отсеках космос виден только оттуда. */
  /** 'sea' — в «Резервуаре» за стеклом вода, а не космос: звёздное небо там выключено совсем. */
  setMode(kind, k) { this.dv = null; if (kind === 'off' && DECK_VIEW[k]) kind = DECK_VIEW[k]; const space = kind !== 'off' && kind !== 'sea'; if (k != null && space) { const s = SECTORS[k].s0 + 11; this.dv = radial(s, (SIDE[k] ?? 1) * 2.12, new THREE.Vector3()).addScaledVector((this.dt = tangent(s, new THREE.Vector3())), 0.12) } this.kind = kind; this.root.visible = space; this.rocks.visible = space; this.planet.visible = kind === 'day'; this.earth.visible = kind === 'night'; this.bh.visible = kind === 'hole'; this.neb.visible = kind === 'nebula'
    if (kind === 'nebula' && k != null) this.neb.material.color.setRGB(...(NEB[SECTORS[k].theme] ?? [1, 1, 1])) }
  update(dt, cam, s) {
    this.root.position.copy(cam.position)
    if (this.kind === 'day' && this.dl !== this.dv) { this.dl = this.dv; if (this.dv) { this.pu.L.value = this.dt.clone().multiplyScalar(0.95).addScaledVector(this.dv, -0.3).normalize(); this.pu.k.value = 0.5 } } // свет сбоку, чтобы диск не слепил
    if (this.kind === 'day') { this.dv ? this.planet.position.copy(this.dv).multiplyScalar(1750) : this.planet.position.set(-1150, -560, -900); this.planet.rotation.y += dt * 0.004 }
    if (this.kind === 'night') { this.dv ? this.earth.position.copy(this.dv).multiplyScalar(2300) : this.earth.position.set(-900, -560, -2100); this.earth.lookAt(cam.position.x, cam.position.y, cam.position.z) }
    if (this.kind === 'hole') { const k = this.bhK ??= [0.75, -0.8, -0.45], t = tangent(BH), a = radial(BH, Math.PI / 2), b = radial(BH, 0); this.bh.position.set(0, 0, 0).addScaledVector(t, 1700 * k[0]).addScaledVector(a, 1700 * k[1]).addScaledVector(b, -1700 * k[2]); if (this.dv) this.bh.position.copy(this.dv).multiplyScalar(2300); this.bh.up.copy(radial(BH, 2.6)); this.bh.lookAt(cam.position) }
    // на тихой палубе окно светлее комнаты: небо и туманность чуть поднимаем
    const q = this.safe ?? 0; this.skyM.uniforms.k.value = 1 + 0.4 * q; if (this.neb.visible) { this.neb.material.opacity = 0.8 + 0.35 * q; this.dv ? this.neb.position.copy(this.dv).multiplyScalar(2000) : this.neb.position.set(-1500, 300, -1400); this.neb.lookAt(cam.position) }
    for (const w of this.wrecks) { w.visible = this.kind !== 'off' && Math.abs(w.userData.s - s) < 170; w.rotateY(w.userData.w * dt) }
  }
}
