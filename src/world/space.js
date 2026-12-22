// Космос за стеклом: небо, планета с облаками и атмосферой, обломки станции.
import * as THREE from 'three';
import { rnd, srand } from './textures.js';

const NOISE = /* glsl */`
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;

/** Рендерит функцию направления в равнопромежуточную текстуру один раз при старте. */
function bake(renderer, w, h, body) {
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, wrapS: THREE.RepeatWrapping });
  const m = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 vUv;${NOISE}
      void main(){float a=(vUv.x-.5)*6.2831853,b=(vUv.y-.5)*3.14159265;vec3 d=vec3(cos(b)*cos(a),sin(b),-cos(b)*sin(a));${body}}`,
    depthTest: false,
  });
  const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
  renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(null);
  m.dispose();
  return rt.texture;
}

/** Ищет в загруженных сценах небо и планету по именам мешей и материалов, забирает их текстуры. */
export function findSpaceMaps(assets) {
  const out = {}; const drop = [];
  for (const a of Object.values(assets)) a.scene.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    const m = [].concat(o.material)[0], n = `${o.name} ${o.parent?.name ?? ''} ${m.name}`, map = m.emissiveMap ?? m.map;
    const kind = /planet|earth/i.test(n) ? 'planet' : /sky.?(box|dome|sphere)?\b|galaxy|nebula|milky|star(s|field|map)|(outer|deep).?space|space.?(sky|dome|sphere|bg|background)/i.test(n) ? 'sky' : null;
    if (kind) { if (map) out[kind] ??= map; drop.push(o); }
  });
  for (const o of drop) o.removeFromParent(); // иначе купол неба закроет отсек изнутри
  return out;
}

export class Space {
  constructor(renderer, maps = {}) {
    this.group = new THREE.Group();
    const sky = maps.sky ?? bake(renderer, 2048, 1024, /* glsl */`
      float n=fbm(d*2.2),m=fbm(d*4.+n*2.);
      vec3 c=vec3(.004,.007,.016)+vec3(.05,.10,.22)*pow(m,3.5)*2.+vec3(.24,.05,.17)*pow(max(0.,n-.45),2.)*2.2;
      gl_FragColor=vec4(c,1.);`);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false }));
    this.sky.renderOrder = -10;
    srand(99);
    const N = 2600, p = new Float32Array(N * 3), c = new Float32Array(N * 3), z = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = rnd() * 2 - 1, a = rnd() * 6.283, r = Math.sqrt(1 - u * u), b = 0.35 + rnd() ** 6 * 3, w = rnd();
      p.set([r * Math.cos(a) * 850, u * 850, r * Math.sin(a) * 850], i * 3); c.set([b * (0.75 + w * 0.3), b * 0.92, b * (1.15 - w * 0.3)], i * 3); z[i] = 1.2 + rnd() ** 8 * 4;
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); sg.setAttribute('color', new THREE.BufferAttribute(c, 3)); sg.setAttribute('size', new THREE.BufferAttribute(z, 1));
    this.stars = new THREE.Points(sg, new THREE.ShaderMaterial({
      vertexShader: 'attribute float size;attribute vec3 color;varying vec3 c;void main(){c=color;gl_PointSize=size;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*smoothstep(1.,.2,d),1.);}',
      // не transparent: иначе Three рисует их после корпуса, поверх трубы
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
    }));
    this.stars.renderOrder = -9;

    const surf = maps.planet ?? bake(renderer, 2048, 1024, /* glsl */`
      float l=fbm(d*2.6+3.),e=fbm(d*9.);float land=smoothstep(.50,.56,l+e*.12);
      vec3 sea=mix(vec3(.012,.05,.13),vec3(.03,.14,.24),smoothstep(.36,.52,l));
      vec3 g=mix(vec3(.10,.12,.06),vec3(.26,.20,.12),e);g=mix(g,vec3(.7),smoothstep(.72,.9,abs(d.y)+e*.2));
      vec3 w=d+.28*vec3(fbm(d*3.),fbm(d*3.+5.),fbm(d*3.+9.));float cl=smoothstep(.47,.74,fbm(w*5.)*.7+fbm(w*13.)*.42);
      gl_FragColor=vec4(mix(sea,g,land),cl);`);
    const planetU = { map: { value: surf }, clouds: { value: maps.planet ? 0 : 1 }, sun: { value: new THREE.Vector3(-0.35, 0.75, 0.55).normalize() } };
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(400, 128, 96), new THREE.ShaderMaterial({
      uniforms: planetU,
      vertexShader: 'varying vec3 n,v;varying vec2 u;void main(){u=uv;n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: `uniform sampler2D map;uniform float clouds;uniform vec3 sun;varying vec3 n,v;varying vec2 u;
        void main(){vec4 t=texture2D(map,u);t.a*=clouds;vec3 N=normalize(n);float l=max(0.,dot(N,sun)),f=pow(1.-max(0.,dot(N,v)),3.);
        float sh=texture2D(map,u+vec2(.002,-.002)).a*clouds;
        float spec=pow(max(0.,dot(reflect(-sun,N),v)),24.)*.5*(1.-t.a);
        vec3 c=mix(t.rgb*(1.-sh*.45)+spec,vec3(.5,.56,.64),t.a)*(l*.62+.012);
        c=mix(c,vec3(.12,.38,.95)*(l*.9+.02),f*.8);gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        }`, depthTest: false, depthWrite: false, fog: false,
    }));
    this.planet.renderOrder = -8;
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(414, 128, 96), new THREE.ShaderMaterial({
      uniforms: planetU,
      vertexShader: 'varying vec3 n,v;void main(){n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);v=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: 'uniform vec3 sun;varying vec3 n,v;void main(){vec3 N=normalize(n);float a=pow(max(0.,dot(N,v))*3.1,3.);float l=smoothstep(-.25,.6,dot(N,sun));gl_FragColor=vec4(vec3(.16,.48,1.)*min(a,1.4)*l,1.);}',
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
    }));
    this.atmo.renderOrder = -9;
    this.group.add(this.sky, this.stars, this.atmo, this.planet);
    this.debris = new THREE.Group();
  }

  /** Обломки снаружи: астероиды и модули станции из ассета пользователя. */
  buildDebris(ranges, module, metal) {
    srand(5);
    const rock = new THREE.IcosahedronGeometry(1, 3), pos = rock.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); v.multiplyScalar(0.8 + 0.2 * Math.sin(v.x * 5 + 1) * Math.cos(v.y * 4) + 0.12 * Math.sin(v.z * 9)); pos.setXYZ(i, v.x, v.y, v.z); }
    rock.computeVertexNormals();
    const rocks = new THREE.InstancedMesh(rock, new THREE.MeshStandardMaterial({ color: 0x4a4642, roughness: 0.95, fog: false }), ranges.length * 46);
    rocks.frustumCulled = false;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
    let k = 0;
    for (const [a, b] of ranges) {
      for (let i = 0; i < 46; i++) {
        const t = rnd() * 6.283, r = 18 + rnd() * 60, sz = 0.3 + rnd() ** 4 * 4;
        m.compose(v.set(Math.cos(t) * r, Math.sin(t) * r, -(a + rnd() * (b - a))), q.setFromEuler(e.set(rnd() * 6, rnd() * 6, rnd() * 6)), s.set(sz, sz * (0.7 + rnd() * 0.5), sz));
        rocks.setMatrixAt(k++, m);
      }
      for (let i = 0; i < 5; i++) {
        const w = new THREE.Group(), t = 0.4 + i * 1.3 + rnd() * 0.5, r = 34 + rnd() * 26;
        if (module) for (let j = 0; j < 2; j++) { const c = module.clone(); c.position.z = j * 12; w.add(c); }
        for (let j = 0; j < 7; j++) { const beam = new THREE.Mesh(new THREE.BoxGeometry(0.4 + rnd(), 0.4 + rnd(), 8 + rnd() * 16), metal); beam.position.set((rnd() - 0.5) * 12, (rnd() - 0.5) * 12, rnd() * 16); beam.rotation.set(rnd() * 3, rnd() * 3, 0); w.add(beam); }
        w.position.set(Math.cos(t) * r, Math.sin(t) * r, -(a + ((i + 0.5) / 5) * (b - a))); w.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
        w.userData.spin = (rnd() - 0.5) * 0.06; this.debris.add(w);
      }
    }
    this.rocks = rocks; this.debris.add(rocks);
  }

  update(dt, camera, time) {
    const z = camera.position.z;
    this.group.position.set(camera.position.x, camera.position.y, z);
    this.planet.position.set(-150, -405, -230); this.atmo.position.copy(this.planet.position);
    this.planet.rotation.set(0.5, time * 0.004 + z * 0.0004, 0.35);
    for (const w of this.debris.children) if (w.userData.spin) { w.rotation.x += w.userData.spin * dt; w.rotation.y += w.userData.spin * dt; w.visible = Math.abs(w.position.z - z) < 190; }
  }
}
