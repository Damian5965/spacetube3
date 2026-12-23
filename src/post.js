// Своя цепочка постобработки: HDR + MSAA → экранные отражения и затенение → светящийся воздух → свечение → объектив и цвет.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'; import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { NOISE } from './gfx.js'
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', V3 = () => new THREE.Vector3(), V4 = () => new THREE.Vector4()
const POS = 'uniform sampler2D tD;uniform mat4 iP;vec3 vp(vec2 q){vec4 p=iP*vec4(vec3(q,texture2D(tD,q).r)*2.-1.,1.);return p.xyz/p.w;}float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}'
const NL = 8, NW = 4, NH = 3
const mat = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, defines, depthTest: false, depthWrite: false, toneMapped: false })
export class Post {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera, ssr: true, blur: true }); const hf = { type: THREE.HalfFloatType }
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...hf, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }); this.half = new THREE.WebGLRenderTarget(4, 4, { ...hf, depthBuffer: false }); this.comp = new THREE.WebGLRenderTarget(4, 4, { ...hf, depthBuffer: false })
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.6, 1.05); this.q = new FullScreenQuad(); const D = this.main.depthTexture, iP = { value: camera.projectionMatrixInverse }, P = { value: camera.projectionMatrix }, T = (this.T = { value: 0 }), px = (this.px = { value: new THREE.Vector2() })
    this.mS = mat({ tC: { value: this.main.texture }, tD: { value: D }, iP, P, T, px }, `uniform sampler2D tC;uniform mat4 P;uniform float T;uniform vec2 px;varying vec2 u;${POS}
float lum(vec3 c){return dot(min(c,vec3(2.)),vec3(.3,.6,.1));}
void main(){float z=texture2D(tD,u).r;if(z>=.99999){gl_FragColor=vec4(0.,0.,0.,1.);return;}
 vec3 p=vp(u),l=vp(u-vec2(px.x,0.)),r=vp(u+vec2(px.x,0.)),b=vp(u-vec2(0.,px.y)),t=vp(u+vec2(0.,px.y));
 vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l,dy=abs(t.z-p.z)<abs(p.z-b.z)?t-p:p-b,n=normalize(cross(dx,dy));float zz=-p.z,j=ign(gl_FragCoord.xy);
 float ao=0.,rad=clamp(.62*P[1][1]*.5/zz,.004,.16);for(int i=0;i<9;i++){float f=(float(i)+.5+j*.5)/9.5,a=float(i)*2.4+j*6.283;vec2 o=vec2(cos(a)*P[0][0]/P[1][1],sin(a))*f*rad;vec3 v=vp(u+o)-p;float d2=dot(v,v);ao+=max(0.,dot(n,v)-.012-zz*.0022)/(d2+.035)*step(d2,1.6);}
 ao=clamp(1.-ao*.085,0.,1.);ao=mix(ao,1.,smoothstep(28.,60.,zz));
 vec4 c0=texture2D(tC,u);float rf=clamp(1.-c0.a,0.,1.);vec3 o=vec3(0.);
 if(rf>.02&&zz<48.){vec3 V=normalize(p);float e=lum(texture2D(tC,u+vec2(px.x*1.5,0.)).rgb)-lum(texture2D(tC,u-vec2(px.x*1.5,0.)).rgb),g=lum(texture2D(tC,u+vec2(0.,px.y*1.5)).rgb)-lum(texture2D(tC,u-vec2(0.,px.y*1.5)).rgb);
  vec3 m=normalize(n-vec3(clamp(e,-.5,.5),clamp(g,-.5,.5),0.)*.16);vec3 R=reflect(V,m);float F=.3+.7*pow(1.-max(dot(-V,m),0.),3.);
  if(dot(R,n)>.02){float s=.12+zz*.012,k=s*(.4+j);vec3 q;vec2 h;float hit=0.;int it=0;for(int i=0;i<STEPS;i++){it=i;q=p+n*.03+R*k;if(q.z>-.15)break;vec4 c=P*vec4(q,1.);h=c.xy/c.w*.5+.5;if(h.x<0.||h.x>1.||h.y<0.||h.y>1.)break;float d=vp(h).z-q.z;if(d>.02&&d<s*2.2+.25){hit=1.;break;}s*=1.16;k+=s;}
   if(hit>0.){float a=k-s,bb=k;for(int i=0;i<4;i++){float md=(a+bb)*.5;q=p+n*.03+R*md;vec4 c=P*vec4(q,1.);h=c.xy/c.w*.5+.5;if(vp(h).z>q.z)bb=md;else a=md;}
    vec2 ed=smoothstep(vec2(0.),vec2(.12),h)*smoothstep(vec2(1.),vec2(.88),h);o=min(texture2D(tC,h).rgb,vec3(2.4))*rf*F*ed.x*ed.y*(1.-float(it)/float(STEPS)*.6)*smoothstep(48.,30.,zz);}}}
 gl_FragColor=vec4(max(o,vec3(0.)),ao);}`, { STEPS: 26 })
    const arr = (n, f) => Array.from({ length: n }, f)
    this.mC = mat({ tC: { value: this.main.texture }, tH: { value: this.half.texture }, tD: { value: D }, iP, T, px, on: { value: 1 }, vol: { value: 1 }, L: { value: arr(NL, V4) }, K: { value: arr(NL, V3) }, iV: { value: camera.matrixWorld } }, `uniform sampler2D tC,tH;uniform float on,vol,T;uniform vec2 px;uniform vec4 L[${NL}];uniform vec3 K[${NL}];uniform mat4 iV;varying vec2 u;${POS}${NOISE}
void main(){vec3 c=texture2D(tC,u).rgb,p=vp(u);float zz=-p.z;if(on>.5){vec4 s=vec4(0.);float w=0.;for(int i=0;i<12;i++){float a=float(i)*2.4,f=sqrt((float(i)+.5)/12.);vec2 q=u+vec2(cos(a),sin(a))*f*px*4.2;float d=abs(vp(q).z+zz);float k=1./(1.+d*d*60./(1.+zz*.3));s+=texture2D(tH,q)*k;w+=k;}s/=max(w,.001);float lm=dot(c,vec3(.3,.6,.1));c*=mix(s.a*s.a,1.,smoothstep(.9,2.6,lm));c+=s.rgb;}
 float D=min(length(p),70.);vec3 d=normalize(p),g=vec3(0.);for(int i=0;i<${NL};i++){if(L[i].w<=0.)continue;float b=dot(L[i].xyz,d),h=sqrt(max(dot(L[i].xyz,L[i].xyz)-b*b,0.)+.35);g+=K[i]*L[i].w*(atan((D-b)/h)+atan(b/h))/h;}
 vec3 wd=mat3(iV)*d,ro=iV[3].xyz;float n=0.;for(int i=1;i<4;i++){vec3 q=ro+wd*min(D,float(i)*4.5);n+=nn(q.xz*.42+vec2(T*.12,q.y*.5))+.5*nn(q.xy*.9-vec2(T*.2,q.z*.4));}n=.45+n*.28;
 c+=g*vol*.0042*n;gl_FragColor=vec4(min(c,vec3(60.)),1.);}`)
    this.mF = mat({ tC: { value: this.comp.texture }, tB: { value: null }, tB2: { value: null }, tD: { value: D }, iP, T, px, RP: { value: new THREE.Matrix4() }, mb: { value: 0 }, dof: { value: 0 }, focus: { value: 3 }, hurt: { value: 0 }, sp: { value: 0 }, low: { value: 0 }, heat: { value: 0 }, flash: { value: 0 }, asp: { value: 1 }, expo: { value: 1.12 }, sh: { value: new THREE.Color(0, 0, 0) }, hi: { value: new THREE.Color(1, 1, 1) }, sat: { value: 1 }, W: { value: arr(NW, V4) }, H: { value: arr(NH, V4) } }, `uniform sampler2D tC,tB,tB2;uniform mat4 RP;uniform float T,mb,dof,focus,hurt,sp,low,heat,flash,asp,expo,sat;uniform vec2 px;uniform vec3 sh,hi;uniform vec4 W[${NW}],H[${NH}];varying vec2 u;${POS}${NOISE}
vec3 aces(vec3 c){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=A*(c*expo/.6);c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);return clamp(B*c,0.,1.);}
void main(){vec2 q=u,d=u-.5;float dark=0.;vec3 rim=vec3(0.);
 for(int i=0;i<${NH};i++)if(H[i].w>0.){vec2 e=(u-H[i].xy)*vec2(asp,1.);float r=length(e),R=H[i].z;float k=H[i].w*R*R/(r*r+R*R*.12);q-=e/vec2(asp,1.)*min(k*1.1,1.6)*smoothstep(R*5.,R*.9,r);dark=max(dark,smoothstep(R*1.02,R*.9,r));}
 for(int i=0;i<${NW};i++)if(W[i].w>0.){vec2 e=(u-W[i].xy)*vec2(asp,1.);float r=length(e),x=(r-W[i].z)/(.03+W[i].z*.22);q-=e/max(r,.001)/vec2(asp,1.)*W[i].w*exp2(-x*x*3.)*sin(clamp(x,-1.,1.)*1.57+1.57)*.05;}
 float zz=-vp(u).z;if(heat>0.)q+=(vec2(nn(u*vec2(26.,17.)+vec2(0.,-T*2.6)),nn(u*vec2(24.,19.)+vec2(7.,-T*2.9)))-.5)*heat*.0065*smoothstep(3.5,16.,zz);
 vec3 c;float rr=dot(d,d);vec2 ca=d*rr*(.010+sp*.012+hurt*.045);
 if(dof>0.){float co=clamp(abs(zz-focus)/zz-.12,0.,1.)*dof;vec3 s=vec3(0.);float w=0.;for(int i=0;i<22;i++){float a=float(i)*2.39996,f=sqrt((float(i)+.5)/22.);vec2 o=vec2(cos(a)/asp,sin(a))*f*.017*co;float z=-vp(q+o).z,k=(z<zz-.8&&abs(z-focus)<1.2)?0.05:1.;vec3 t=texture2D(tC,q+o).rgb;k*=1.+min(dot(t,vec3(.33)),4.)*.6;s+=t*k;w+=k;}c=s/w;}
 else{vec2 v=vec2(0.);if(mb>0.&&zz>4.4){vec4 pr=RP*vec4(vec3(u,texture2D(tD,u).r)*2.-1.,1.);v=(u-(pr.xy/pr.w*.5+.5))*mb;float l=length(v);v*=min(1.,.03/max(l,1e-5));}
  if(dot(v,v)>1e-6){float j=hh(u*731.+T)-.5,w=0.;c=vec3(0.);for(int i=0;i<7;i++){vec2 o=q+v*((float(i)+j)/7.-.5);float k=vp(o).z>-4.?0.:1.;if(i==3)k=1.;c+=texture2D(tC,o).rgb*k;w+=k;}c/=w;c=mix(c,vec3(texture2D(tC,q-ca).r,c.g,texture2D(tC,q+ca).b),.35);}
  else{c=vec3(texture2D(tC,q-ca).r,texture2D(tC,q).g,texture2D(tC,q+ca).b);vec3 bl=(texture2D(tC,q+vec2(px.x,0.)).rgb+texture2D(tC,q-vec2(px.x,0.)).rgb+texture2D(tC,q+vec2(0.,px.y)).rgb+texture2D(tC,q-vec2(0.,px.y)).rgb)*.25;c=max(c+clamp(c-bl,-.12,.12)*.45,0.);}}
 vec3 st=vec3(0.);for(int i=-5;i<6;i++){float f=float(i);st+=texture2D(tB,u+vec2(f*.031,0.)).rgb*exp(-abs(f)*.42);}c+=st*vec3(.5,.72,1.25)*.013;
 vec2 g=1.-u;vec3 gh=texture2D(tB2,mix(vec2(.5),g,.62)).rgb*vec3(.35,.6,1.)+texture2D(tB2,mix(vec2(.5),g,1.55)).rgb*vec3(1.,.55,.3);c+=gh*.016*smoothstep(.75,.15,length(d));
 c*=1.-dark;c+=c*flash+vec3(1.,.8,.6)*flash*.08;c=aces(c);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,sat);c+=sh*(1.-smoothstep(0.,.55,l))*.16;c*=mix(vec3(1.),hi,smoothstep(.25,.9,l));c=mix(c,c*c*(3.-2.*c),.3);
 c*=1.-rr*(.85+sp*.3);c=mix(c,vec3(.75,.04,.02),clamp(rr*2.2*(hurt*.9+low*(.35+.15*sin(T*5.))),0.,.8));c+=(hh(u*vec2(1920.,1080.)+fract(T)*61.)-.5)*.026*(1.-l*.6);gl_FragColor=vec4(c,1.);}`)
    this.vpM = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.first = true
  }
  setSize(w, h, samples) { if (this.main.samples !== samples) { this.main.dispose(); this.main.samples = samples } this.main.setSize(w, h); this.comp.setSize(w, h); this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.bloom.setSize(w, h); this.px.value.set(1 / w, 1 / h); this.mF.uniforms.asp.value = w / h; this.first = true }
  pass(m, rt) { this.q.material = m; this.renderer.setRenderTarget(rt); this.q.render(this.renderer) }
  render(dt) {
    const R = this.renderer, F = this.mF.uniforms, C = this.camera; R.setRenderTarget(this.main); R.clear(); R.render(this.scene, C)
    if (this.ssr) this.pass(this.mS, this.half); this.mC.uniforms.on.value = this.ssr ? 1 : 0; this.pass(this.mC, this.comp)
    this.bloom.render(R, null, this.comp, dt, false); F.tB.value = this.bloom.renderTargetsVertical[2].texture; F.tB2.value = this.bloom.renderTargetsVertical[3].texture
    this.vpM.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); if (this.first) { this.prev.copy(this.vpM); this.first = false } F.RP.value.copy(this.vpM).invert().premultiply(this.prev); this.prev.copy(this.vpM); if (!this.blur) F.mb.value = 0
    this.pass(this.mF, null)
  }
}
