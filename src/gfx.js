// Общие шейдерные надстройки над материалами three: отражающая маска, контурный свет, появление и вспышка урона.
import * as THREE from 'three'
export const TIME = { value: 0 }
const hook = (m, f, key) => { const o = m.onBeforeCompile, k = m._k ?? ''; m._k = k + key; m.onBeforeCompile = (s, r) => { o?.call(m, s, r); f(s) }; m.customProgramCacheKey = () => m._k; return m }
/** Альфа непрозрачного пикселя хранит «зеркальность» для экранных отражений: a = 1 − refl. */
export const refl = (m, v) => hook(m, (s) => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.a=1.-${v.toFixed(3)};`) }, 'r' + v)
/** Свечение только там, где в текстуре есть цвет: mask — выражение от diffuseColor. */
export const glowMask = (m, mask, col, pulse = 0) => hook(m, (s) => { s.uniforms.uT = TIME; s.fragmentShader = 'uniform float uT;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{vec3 q=diffuseColor.rgb;float g=${mask};totalEmissiveRadiance+=vec3(${col})*g*(1.+${pulse.toFixed(2)}*sin(uT*1.7+vMapUv.x*7.+vMapUv.y*5.));}`) }, 'g' + mask + col)
/** Произвольное свечение: code прибавляет к totalEmissiveRadiance. */
export const glowFn = (m, code, key) => hook(m, (s) => { s.uniforms.uT = TIME; s.fragmentShader = 'uniform float uT;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + code) }, 'f' + key)
/** Персонажи: контурный свет цвета отсека, белая вспышка при попадании, сборка из сетки при появлении. */
export const RIM = { value: new THREE.Color(0x6fa8ff) }
export function actor(m, u, rim = 1) {
  return hook(m, (s) => {
    Object.assign(s.uniforms, { uRim: RIM, uHit: u.hit, uIn: u.in, uT: TIME })
    s.vertexShader = 'varying vec3 vObj;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvObj=(modelMatrix*vec4(transformed,1.)).xyz;')
    s.fragmentShader = 'uniform vec3 uRim;uniform float uHit,uIn,uT;varying vec3 vObj;\nfloat aH(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}\n' + s.fragmentShader.replace('#include <opaque_fragment>', `float nv=saturate(dot(normal,normalize(vViewPosition))),rm=pow(1.-nv,3.);outgoingLight+=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),diffuseColor.rgb,.6)*(.03+.26*nv);outgoingLight+=uRim*rm*${rim.toFixed(2)};outgoingLight=mix(vec3(dot(outgoingLight,vec3(.3,.6,.1))),outgoingLight,.7);outgoingLight=mix(outgoingLight,vec3(1.5,1.15,.8),uHit*(.12+.38*rm));
if(uIn<1.){float n=aH(floor(vObj*14.));float e=uIn*1.25-n;if(e<0.)discard;outgoingLight+=vec3(.25,.7,2.)*2.4*smoothstep(.22,.0,e);}
#include <opaque_fragment>`)
  }, 'actor' + rim)
}
export const NOISE = `float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*nn(p);p=p*2.07+3.1;a*=.5;}return s;}`
/** Аддитивный (или обычный) шейдерный материал с туманом сцены. */
export function shader(frag, uniforms = {}, o = {}) {
  return new THREE.ShaderMaterial({ uniforms: { T: TIME, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...o,
    vertexShader: 'varying vec2 u;varying float vD;varying vec3 vN,vV;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);vD=-p.z;vN=normalMatrix*normal;vV=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: `uniform float T;varying vec2 u;varying float vD;varying vec3 vN,vV;${NOISE}\n${frag}` })
}
