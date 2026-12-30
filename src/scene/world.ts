import * as THREE from "three";
import { COMMON, DUNES } from "./glsl";
import { MOUTH, BASE, TALL, airwayTree, lungShell, visitor } from "./lungs";
import type { Triple } from "./shots";

export interface SceneState {
  hour: number;
  /** Hours between solar noon and sunset, so sunrise fits the place and date. */
  half: number;
  pm25: number;
  /** How full of sand the lungs are, 0 to 1. */
  fill: number;
  pos: Triple; look: Triple; fov: number;
  /** 0 on the dunes, 1 inside the airway. */
  inside: number;
  /** Darkening behind the text, 0 to 1: on the left, or at the top of tall screens. */
  shade: number; tall: boolean;
  /** Progress down the airway, 0 to 1. */
  depth: number;
}

const HF = THREE.HalfFloatType, V3 = THREE.Vector3;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** Haze grows with the logarithm of PM2.5, so clean and very dirty hours both look different. */
export const dustOf = (pm25: number) => clamp(Math.log(Math.max(pm25, 5) / 5) / Math.log(70));

/** Sky colours by sun height in degrees. */
const LIGHT = [
  { e: -14, zen: "#071436", mid: "#1b3c7c", hor: "#4a6cab", sun: "#a9c4ff", I: 2.5, amb: "#4763a8", dust: "#6a6488", night: 1 },
  { e: -4, zen: "#132a66", mid: "#8a5a86", hor: "#ff8a5c", sun: "#ff8a58", I: 2.4, amb: "#6a5f92", dust: "#c26a48", night: 0.4 },
  { e: 3, zen: "#1b3a78", mid: "#a9738a", hor: "#ff9d5c", sun: "#ff8a42", I: 4.2, amb: "#6a6a94", dust: "#d9783a", night: 0 },
  { e: 16, zen: "#1552a6", mid: "#6fa6cf", hor: "#f0c795", sun: "#ffbd78", I: 5.2, amb: "#7c9cc4", dust: "#dc8c42", night: 0 },
  { e: 50, zen: "#0b4da8", mid: "#4f96d2", hor: "#cfdcdc", sun: "#ffe9c8", I: 5.4, amb: "#8fb4dc", dust: "#cf8a42", night: 0 },
].map((k) => ({ ...k, zen: new THREE.Color(k.zen), mid: new THREE.Color(k.mid), hor: new THREE.Color(k.hor), sun: new THREE.Color(k.sun), amb: new THREE.Color(k.amb), dust: new THREE.Color(k.dust) }));

/** A tiling 3D noise texture, used by the storm, the smoke and the airway walls. */
function noiseVolume() {
  const N = 64, d = new Uint8Array(N ** 3 * 2);
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const grids = [4, 8, 16].map((n) => ({ n, v: Float32Array.from({ length: n ** 3 }, rnd) }));
  const f = (x: number) => x * x * (3 - 2 * x);
  const cells = [4, 8, 16].map((n) => ({ n, v: Float32Array.from({ length: n ** 3 * 3 }, rnd) }));
  const puff = ({ n, v }: { n: number; v: Float32Array }, x: number, y: number, z: number) => {
    const px = (x / N) * n, py = (y / N) * n, pz = (z / N) * n, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    let best = 9;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const at = 3 * (((cz + k + n) % n) * n * n + ((cy + j + n) % n) * n + ((cx + i + n) % n));
      best = Math.min(best, (cx + i + v[at] - px) ** 2 + (cy + j + v[at + 1] - py) ** 2 + (cz + k + v[at + 2] - pz) ** 2);
    }
    return Math.max(0, 1 - best);
  };
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    let sum = 0, w = 0.56;
    for (const { n, v } of grids) {
      const p = [x, y, z].map((q) => (q / N) * n), c = p.map(Math.floor), k = p.map((q, j) => f(q - c[j]));
      const at = (a: number, b: number, e: number) => v[((c[2] + e) % n) * n * n + ((c[1] + b) % n) * n + ((c[0] + a) % n)];
      const l = (a: number, b: number, t: number) => a + (b - a) * t;
      sum += w * l(l(l(at(0, 0, 0), at(1, 0, 0), k[0]), l(at(0, 1, 0), at(1, 1, 0), k[0]), k[1]), l(l(at(0, 0, 1), at(1, 0, 1), k[0]), l(at(0, 1, 1), at(1, 1, 1), k[0]), k[1]), k[2]);
      w *= 0.5;
    }
    d[2 * i] = clamp((sum - 0.18) / 0.62) * 255;
    d[2 * i + 1] = clamp(puff(cells[0], x, y, z) * 0.6 + puff(cells[1], x, y, z) * 0.27 + puff(cells[2], x, y, z) * 0.13) * 255;
  }
  const t = new THREE.Data3DTexture(d, N, N, N);
  t.format = THREE.RGFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export function makeWorld(canvas: HTMLCanvasElement, phone: boolean) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  if (!R.extensions.has("EXT_color_buffer_float") && !R.extensions.has("EXT_color_buffer_half_float")) throw new Error("no float targets");
  R.extensions.get("OES_texture_float_linear");
  R.toneMapping = THREE.NoToneMapping;
  R.outputColorSpace = THREE.LinearSRGBColorSpace;
  R.autoClear = false;
  const cam = new THREE.PerspectiveCamera(35, 1, 0.05, 3000);
  const u = <T,>(value: T) => ({ value });
  const U = {
    uT: u(0), uDust: u(0.4), uNight: u(0), uFill: u(0.5), uBreath: u(0), uDirt: u(0.5), uRes: u(new THREE.Vector2(1, 1)),
    uZen: u(new THREE.Color()), uMid: u(new THREE.Color()), uHor: u(new THREE.Color()), uSunC: u(new THREE.Color()), uDustC: u(new THREE.Color()), uAmb: u(new THREE.Color()),
    uSun: u(new V3(0, 1, 0)), uVol: u(noiseVolume()),
    uEye: u(new V3()), uF: u(new V3()), uX: u(new V3()), uY: u(new V3()), uDepth: u(0), uShade: u(new THREE.Vector2()), uZero: u(0),
    tHeight: u<THREE.Texture | null>(null), tShade: u<THREE.Texture | null>(null), tSky: u<THREE.Texture | null>(null), tEnv: u<THREE.Texture | null>(null),
    tScene: u<THREE.Texture | null>(null), tBack: u<THREE.Texture | null>(null), tIn: u<THREE.Texture | null>(null), tBloom: u<THREE.Texture | null>(null), uPx: u(new THREE.Vector2()), uMix: u(0),
  };
  const trash: { dispose(): void }[] = [R, U.uVol.value];
  const keep = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);

  // Full-screen passes.
  const flat = new THREE.Scene(), flatCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)));
  quad.frustumCulled = false;
  flat.add(quad);
  const screen = (body: string, extra = {}) => keep(new THREE.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false, ...extra,
    vertexShader: "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: `${COMMON} varying vec2 v; uniform vec3 uEye, uF, uX, uY; uniform sampler2D tHeight, tShade, tSky, tEnv, tScene, tIn, tBloom; uniform vec2 uPx, uShade; uniform float uMix, uDepth;
      vec3 look(){ vec2 n = v*2.-1.; return normalize(uF + uX*n.x + uY*n.y); }\n${body}`,
  }));
  const run = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => { quad.material = m; R.setRenderTarget(to); R.render(flat, flatCam); };
  const target = (w: number, h: number, o: THREE.RenderTargetOptions = {}) => keep(new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o }));

  /* ---- dunes: height once, sun shadows when the sun moves ---- */
  const SPAN = 900, HN = phone ? 1024 : 2048;
  const full = R.extensions.has("EXT_color_buffer_float") && R.extensions.has("OES_texture_float_linear");
  const height = target(HN, HN, { type: full ? THREE.FloatType : HF });
  // The sculpture stands on a flattened shoulder of its dune.
  run(screen(`${DUNES} void main(){ vec2 p = (v-.5)*${SPAN}.; float h = duneH(p) - duneH(vec2(0.)); float r = length(p*vec2(1.,.85)); h = mix(h*.04, h, smoothstep(3., 34., r)); vec2 k = vec2(abs(p.x)-1.4, p.y); h += .26*exp(-dot(k*vec2(.55,.6),k*vec2(.55,.6))) + .10*vn(p*.8); h -= .9*smoothstep(8., 26., p.y)*(1.-smoothstep(40.,80.,p.y)); gl_FragColor = vec4(h, 0., 0., 1.); }`), height);
  U.tHeight.value = height.texture;
  const LAND = `float hAt(vec2 p){ return textureLod(tHeight, p/${SPAN}. + .5, 0.).r; }`;
  const shade = target(phone ? 512 : 1024, phone ? 512 : 1024);
  U.tShade.value = shade.texture;
  const shadeM = screen(`${LAND} void main(){ vec2 p = (v-.5)*${SPAN}.; float h = hAt(p) + .12, k = 1.; vec3 s = uSun; float t = 1.;
    for(int i=0;i<52;i++){ vec3 q = vec3(p.x, h, p.y) + s*t; float g = q.y - hAt(q.xz); k = min(k, .5 + .5*g/(.045*t)); if(k<=0.||q.y>60.) break; t *= 1.105; t += .35; }
    k = clamp(k,0.,1.); gl_FragColor = vec4(k*k*(3.-2.*k), 0., 0., 1.); }`);

  const rings = phone ? 190 : 300, spokes = phone ? 260 : 420, gp: number[] = [], gi: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const r = 0.4 * Math.pow(1100, j / rings);
    for (let i = 0; i < spokes; i++) gp.push(Math.cos((i / spokes) * 6.283185) * r, 0, Math.sin((i / spokes) * 6.283185) * r);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < spokes; i++) {
    const a = j * spokes + i, b = j * spokes + ((i + 1) % spokes);
    gi.push(a, b, a + spokes, b, b + spokes, a + spokes);
  }
  const ground = keep(new THREE.BufferGeometry());
  ground.setAttribute("position", new THREE.Float32BufferAttribute(gp, 3));
  ground.setIndex(gi);

  const three = new THREE.Scene();
  const mat = (vertex: string, fragment: string, extra = {}) => keep(new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `${COMMON} uniform sampler2D tHeight; uniform vec3 uEye; varying vec3 P, N; ${LAND}
      vec3 swell(vec3 p){ vec3 c = vec3(sign(p.x)*1.3, 1.2, 0.); float k = smoothstep(5.6, 4.4, p.y); return p + (p-c)*vec3(.03,.018,.045)*uBreath*k; }\n${vertex}`,
    fragmentShader: `${COMMON} uniform sampler2D tHeight, tShade, tEnv, tScene, tBack; uniform vec3 uEye; varying vec3 P, N; ${LAND}
      vec3 env(vec3 d, float l){ return textureLod(tEnv, vec2(atan(d.z, d.x)/(2.*PI)+.5, asin(clamp(d.y,-1.,1.))/PI+.5), l).rgb; }\n${fragment}`,
    ...extra,
  }));

  const sand = new THREE.Mesh(ground, mat(
    `uniform float uZero; void main(){ vec2 c = uEye.xz; P = vec3(position.x + c.x, 0., position.z + c.y); P.y = hAt(P.xz); N = vec3(0.,1.,0.); gl_Position = projectionMatrix*viewMatrix*vec4(P, 1.); }`,
    /* glsl */ `
    /** Light that the glass lungs block and focus, from the path length through two ellipsoids. */
    vec2 lungShade(vec3 p){ float a = 0., f = 0.;
      for(int i=0;i<2;i++){ vec3 r = vec3(1.2, 2.6, 1.25), c = vec3(i==0?1.4:-1.4, ${(BASE + TALL * 0.46).toFixed(2)}, 0.);
        vec3 o = (p-c)/r, d = uSun/r; float A = dot(d,d), B = dot(o,d), q = 1. - (dot(o,o) - B*B/A);
        if(-B > 0.){ a = max(a, smoothstep(-.05,.3,q)); f += smoothstep(.55,1.,q); } }
      vec2 e = p.xz + uSun.xz/max(uSun.y,.08)*(6.8-p.y); a = max(a, .8*(1.-smoothstep(.0,.5,abs(e.x)))*step(length(e),2.2));
      return vec2(a, f); }
    float ripple(vec2 p, float D){
      vec2 q = p + (vec2(vn(p*.55), vn(p*.55+9.))-.5)*1.5 + (vec2(vn(p*2.1), vn(p*2.1+4.))-.5)*.22;
      float x = dot(q, vec2(.32,.95))*1.45; float s = fract(x + vn(p*.9)*.35); float w = s < .68 ? s/.68 : (1.-s)/.32; w = w*w*(3.-2.*w);
      float x2 = dot(q, vec2(-.18,.98))*5.6 + vn(p*3.)*.8; float w2 = .5+.5*sin(x2*6.283);
      return (w*.034 + w2*.0045*(1.-smoothstep(4.,14.,D))) * (.35 + .9*smoothstep(.3,.7,vn(p*.11+2.))); }
    void main(){
      float D = length(P-uEye); vec3 V = (uEye-P)/D; vec2 p = P.xz;
      float e = max(.45, D*.006); vec2 g = vec2(hAt(p+vec2(e,0.))-hAt(p-vec2(e,0.)), hAt(p+vec2(0.,e))-hAt(p-vec2(0.,e)))/(2.*e);
      float steep = length(g), fade = (1.-smoothstep(25.,110.,D))*(1.-smoothstep(.42,.62,steep));
      float px = max(length(fwidth(p))*.6, .006);
      if(fade > .01){ float r0 = ripple(p,D); g += vec2(ripple(p+vec2(px,0.),D)-r0, ripple(p+vec2(0.,px),D)-r0)/px*fade; }
      vec3 n = normalize(vec3(-g.x, 1., -g.y));
      float sh = textureLod(tShade, p/${SPAN}.+.5, 0.).r; vec2 ls = lungShade(P);
      float nl = max(dot(n,uSun),0.), warm = pow(max(dot(-V,uSun),0.),4.);
      float grain = h21(floor(p*mix(260.,60.,smoothstep(2.,14.,D))));
      vec3 alb = mix(vec3(.60,.335,.155), vec3(.74,.475,.255), fbm(p*.07+3.)); alb *= .93 + .14*grain*(1.-smoothstep(6.,30.,D)); alb = mix(alb, alb*vec3(.82,.72,.66), smoothstep(.0,.25,.5-vn(p*.4))*.35);
      float veil = 1. - .72*uDust*uDust; // dust scatters direct sun into the whole sky
      vec3 sun = uSunC*veil*sh; float hole = 1. - ls.x*(.42 + .35*uFill);
      vec3 c = alb*(sun*nl*hole + mix(uAmb, uDustC*.75, uDust*.8)*(.55+.45*n.y)*(1.-.32*ls.x) + uSunC*.045*(1.-sh)*veil);
      c += alb*vec3(1.,.72,.42)*uSunC*veil*sh*ls.y*(1.-uFill*.9)*pow(vn(p*2.2+vec2(uT*.03,0.))*1.25,5.)*.55; // light focused by clear glass
      c += uSunC*veil*sh*pow(max(dot(reflect(-uSun,n),V),0.),18.)*.10*warm;
      float glint = step(.9965,h21(floor(p*130.)+7.))*(1.-smoothstep(3.,22.,D)); c += uSunC*veil*sh*glint*pow(max(dot(normalize(n+(vec3(h21(floor(p*130.)),.4,h21(floor(p*130.)+3.))-.5)*1.3),normalize(V+uSun)),0.),22.)*2.4;
      // sand streaming over the crests
      vec2 w = vec2(dot(p,vec2(.95,.32)), dot(p,vec2(-.32,.95))); float st = fbm(vec2(w.x*.12-uT*.9, w.y*1.1+fbm(w*.12-uT*.12)*2.)); st = smoothstep(.52,.8,st)*smoothstep(9.,30.,D)*(.25+.75*uDust);
      c = mix(c, uDustC*(.35+.8*sh)*(.6+warm), st*.55);
      c = hazed(c, uEye, P); gl_FragColor = vec4(c, D); }`));
  sand.frustumCulled = false;
  three.add(sand);

  /* ---- the sculpture ---- */
  const tree = airwayTree(phone);
  keep(tree.geometry);
  const flesh = new THREE.Mesh(tree.geometry, mat(
    "attribute float aFar; varying float F; void main(){ P = swell(position); N = normal; F = aFar; gl_Position = projectionMatrix*viewMatrix*vec4(P,1.); }",
    /* glsl */ `varying float F; void main(){
      vec3 V = normalize(uEye-P), n = normalize(N); if(!gl_FrontFacing) n = -n;
      float nl = dot(n,uSun), wrap = pow(nl*.5+.5, 1.6), rim = pow(1.-max(dot(n,V),0.), 3.), veil = 1.-.6*uDust*uDust;
      float k = clamp((F+3.7)/9., 0., 1.); float band = F < 0. ? pow(.5+.5*cos((F+3.7)/3.7*17.*6.28318), .5) : .35; vec3 clean = mix(vec3(.72,.10,.09), vec3(.98,.50,.38), clamp(k*.6 + band*.62, 0., 1.)), foul = mix(vec3(.20,.13,.09), vec3(.36,.22,.13), k);
      float spot = smoothstep(.25,.75, uDirt*1.2 - .3 + (fbm(P.xy*5.+P.z*4.)-.5)*.9);
      vec3 alb = mix(clean, foul, spot*.85);
      vec3 c = alb*(uSunC*veil*(wrap*.5) + mix(uAmb,uDustC*.7,uDust*.7)*.75) + alb*uSunC*veil*pow(max(dot(-V,uSun),0.),2.)*.35;
      c += (env(reflect(-V,n),3.)*.35 + uSunC*veil*pow(max(dot(reflect(-uSun,n),V),0.),50.)*.7)*(1.-spot)*(.12+rim);
      c += mix(vec3(1.,.30,.16), clean, .5)*(1.-.75*spot)*(.10 + 1.5*uNight)*(.6+.4*band);
      gl_FragColor = vec4(hazed(c,uEye,P), length(P-uEye)); }`, { side: THREE.DoubleSide }));
  const man = new THREE.Mesh(keep(visitor()), mat(
    "attribute vec3 color; varying vec3 K; uniform float uZero; void main(){ vec3 q = position; q.x += sin(uT*.8)*.006*q.y; P = q*1.02 + vec3(-4.3, 0., 2.2); P.y += hAt(P.xz*vec2(1.)) - .03; N = normal; K = color; gl_Position = projectionMatrix*viewMatrix*vec4(P,1.); }",
    "varying vec3 K; void main(){ vec3 V = normalize(uEye-P), n = normalize(N); float veil = 1.-.6*uDust*uDust, rim = pow(1.-max(dot(n,V),0.),3.); vec3 c = K*(uSunC*veil*max(dot(n,uSun),0.)*.8 + mix(uAmb,uDustC*.7,uDust*.7)*(1.0+.35*n.y)) + uSunC*veil*rim*max(dot(-V,uSun)*.5+.5,0.)*.7; gl_FragColor = vec4(hazed(c,uEye,P), length(P-uEye)); }"));
  flesh.frustumCulled = man.frustumCulled = false;
  three.add(flesh, man);

  const shells = [1, -1].map((s) => keep(lungShell(s, phone)));
  const SHELLV = "void main(){ P = swell(position); N = normal; gl_Position = projectionMatrix*viewMatrix*vec4(P,1.); }";
  const backM = mat(SHELLV, "void main(){ gl_FragColor = vec4(normalize(N), length(P-uEye)); }", { side: THREE.BackSide });
  const glassM = mat(SHELLV, /* glsl */ `
    uniform vec2 uPx;
    float level(vec2 q){ return ${BASE.toFixed(2)} + uFill*${(TALL * 0.93).toFixed(2)} + (vn(q*1.6)-.5)*.16 + (vn(q*5.)-.5)*.03 - .16*length(q-vec2(sign(q.x)*1.3,0.)); }
    void main(){
      vec3 V = normalize(P-uEye), n = normalize(N); vec2 uv = gl_FragCoord.xy*uPx;
      vec4 back = texture2D(tBack, uv); float D = length(P-uEye), exit = max(back.a, D+.02), seen = texture2D(tScene, uv).a;
      if(seen < D-.05) discard;
      float cosN = clamp(-dot(V,n),0.,1.), fres = .035 + .965*pow(1.-cosN, 4.2), edge = pow(1.-cosN, 2.2);
      // light bends most near the rim, like blown glass
      mat3 vm = mat3(viewMatrix); vec2 bend = (vm*n).xy*vec2(uPx.x/uPx.y,1.)*(.012 + .075*edge);
      vec3 through = vec3(texture2D(tScene, uv-bend*.93).r, texture2D(tScene, uv-bend).g, texture2D(tScene, uv-bend*1.08).b);
      float veil = 1.-.6*uDust*uDust; vec3 sunL = uSunC*veil, ambL = mix(uAmb,uDustC*.7,uDust*.7);
      // march through the inside: smoke above, sand below
      float inner = min(exit, seen), len = inner - D; vec3 acc = vec3(0.); float T = 1.; const int S = ${phone ? 16 : 26}; float dt = len/float(S), j = h21(gl_FragCoord.xy + fract(uT)*61.);
      float fwd = pow(max(dot(V,uSun),0.),3.); bool hit = false; vec3 q;
      for(int i=0;i<S;i++){ q = P + V*(float(i)+j)*dt; float L = level(q.xz);
        if(uFill > .004 && q.y < L){ hit = true; if(i>0){ vec3 a = q - V*dt, b = q; for(int k=0;k<5;k++){ vec3 m = (a+b)*.5; if(m.y < level(m.xz)) b = m; else a = m; } q = b; } else q = P; break; }
        float m = smoke(q*.16 + vec3(0.,-uT*.018,uT*.008)); float d = smoothstep(.62-.34*uDirt,.95,m + .10*smoothstep(1.6,0.,q.y-L))*uDirt*2.1;
        if(d>.002){ float lit = clamp(.55 + (m - smoke((q+uSun*.5)*.16 + vec3(0.,-uT*.018,uT*.008)))*3.2, .12, 1.3); float a = 1.-exp(-d*dt); acc += T*a*vec3(.95,.60,.32)*(sunL*(lit*.42+fwd*.5) + ambL*.75); T *= 1.-a; } }
      vec3 inside = through;
      if(hit){ bool top = q.y > level(q.xz)-.05 && distance(q,P) > .03; float e=.03; vec3 sn = top ? normalize(vec3(level(q.xz-vec2(e,0.))-level(q.xz+vec2(e,0.)), 2.*e, level(q.xz-vec2(0.,e))-level(q.xz+vec2(0.,e)))) : n;
        float gr = h21(floor(q.xy*95.)+floor(q.z*95.)), band = fbm(vec2(q.x*.8+q.z*.6, q.y*5.)); vec3 alb = mix(vec3(.50,.235,.075), vec3(.90,.55,.23), smoothstep(.3,.7,band))*(.8+.4*gr);
        float depthIn = top ? 1. : smoothstep(0.,1.4, level(q.xz)-q.y);
        float li = max(dot(sn,uSun),0.) + .22*pow(max(dot(sn,uSun)*.5+.5,0.),2.); inside = alb*(sunL*li*.85 + ambL*.95 + sunL*(.07+fwd*.2)); inside += sunL*step(.985,gr)*.25*li; }
      else inside *= mix(vec3(1.), vec3(.93,.975,1.), min(1.,len*.3));
      vec3 c = inside*T + acc;
      // glass: sky reflections, sun highlights, a faint oily film at the rim
      vec3 r = reflect(V,n); vec3 rc = r.y > 0. ? env(r, 1.2) : mix(env(vec3(r.x,.03,r.z),2.), vec3(.55,.32,.16)*(sunL*.35+ambL), .75);
      vec3 film = .5+.5*cos(6.283*(cosN*1.5 + vec3(0.,.33,.67) + n.y*.4));
      c = mix(c, rc*mix(vec3(1.), .55+film*.9, .28), fres*.86); c += edge*edge*(.12*ambL + .05*sunL);
      float sp = max(dot(r,uSun),0.); c += uSunC*veil*(pow(sp,900.)*14. + pow(sp,60.)*.16);
      vec3 rb = reflect(-uSun, -normalize(back.rgb)); c += sunL*pow(max(dot(rb,-V),0.),80.)*.5*(hit?0.:1.)*T;
      vec3 soft = normalize(uSun*vec3(-1.,1.,-1.)+vec3(0.,.4,1.2)); c += ambL*smoothstep(.955,.975,dot(r,soft))*.55; // a broad window of sky light
      gl_FragColor = vec4(hazed(c,uEye,P), D); }`, { depthTest: false, depthWrite: false });
  const backs = new THREE.Scene(), glass = new THREE.Scene();
  const panes = shells.map((g, i) => {
    const b = new THREE.Mesh(g, backM), f = new THREE.Mesh(g, glassM);
    b.frustumCulled = f.frustumCulled = false;
    f.userData.x = i ? -1.4 : 1.4;
    backs.add(b);
    glass.add(f);
    return f;
  });

  /* ---- dust in the wind; some of it is drawn into the windpipe, some trickles down inside ---- */
  const count = phone ? 2600 : 6500, seed = new Float32Array(count * 4), spot = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random();
    const t = tree.tips[(Math.random() * tree.tips.length) | 0];
    spot.set([t.x, t.y, t.z], i * 3);
  }
  const dustG = keep(new THREE.BufferGeometry());
  dustG.setAttribute("position", new THREE.BufferAttribute(spot, 3));
  dustG.setAttribute("aS", new THREE.BufferAttribute(seed, 4));
  const dust = new THREE.Points(dustG, mat(/* glsl */ `
    attribute vec4 aS; varying float A, G; uniform vec2 uPx;
    void main(){ vec3 q; float kind = aS.w, size = 1.; A = 1.; G = 0.;
      if(kind < .42){ // open air
        vec3 box = vec3(46.,17.,40.); vec3 c = uEye + vec3(0.,4.,-14.); q = vec3(aS.x*box.x + uT*(1.4+3.*aS.z), aS.y*box.y + sin(uT*.5+aS.x*40.)*.4, aS.z*box.z);
        q = mod(q - c + box*.5, box) + c - box*.5; A = step(aS.y*.97+aS.x*.03, .02+uDust*1.1)*(.12+.4*uDust); size = .45+.8*aS.x; }
      else if(kind < .78){ // drawn into the windpipe
        float s = fract(aS.x + uT*(.05+.05*aS.y)), r = (1.-s); float a = aS.z*6.283 + s*7.; vec3 m = vec3(${MOUTH.x}., ${MOUTH.y.toFixed(1)}, 0.);
        q = m + vec3(cos(a)*r*r*5.2 - r*r*4.5, .05 + r*(1.2+3.*aS.y)*r + r*.35, sin(a)*r*r*3.4)*1.; if(s>.93) q = mix(q, m-vec3(0.,1.2,0.), (s-.93)/.07);
        A = smoothstep(0.,.25,s)*(1.-smoothstep(.95,1.,s))*step(aS.w*0.+aS.y, .06+uDirt*1.05); size = .8; }
      else { // falling inside
        float s = fract(aS.x + uT*(.10+.1*aS.y)); float L = ${BASE.toFixed(2)} + uFill*${(TALL * 0.93).toFixed(2)}; q = position + vec3(sin(aS.z*40.+uT)*.03,0.,0.); q.y = mix(position.y, L-.05, s*s);
        A = step(L, position.y)*smoothstep(0.,.1,s)*uDirt; size = .62; G = 1.; }
      P = q; N = vec3(0.,1.,0.); vec4 mv = viewMatrix*vec4(q,1.); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(size*.03*projectionMatrix[1][1]/uPx.y*.5/max(.4,-mv.z), 1., 9.); A *= smoothstep(.4,2.,-mv.z); }`,
    /* glsl */ `varying float A, G; uniform vec2 uPx; void main(){ vec2 c = gl_PointCoord-.5; float r = dot(c,c)*4.; if(r>1.||A<.01) discard; float D = length(P-uEye);
      if(G < .5 && texture2D(tScene, gl_FragCoord.xy*uPx).a < D) discard; vec3 V = (P-uEye)/D; float f = pow(max(dot(V,uSun),0.),6.);
      vec3 l = mix(uDustC*1.1, uSunC*.55, .45)*(.75+1.6*f) + uAmb*.15; gl_FragColor = vec4(l, (1.-r)*A*.9); }`,
    { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  dust.frustumCulled = false;
  const motes = new THREE.Scene();
  motes.add(dust);

  /* ---- sky and the dust wall behind the dunes ---- */
  const STORM = (steps: number) => /* glsl */ `
    /** A wall of dust. Its height follows PM2.5. */
    float heap(vec3 q){ return texture(uVol,q).g*.62 + texture(uVol,q*2.6+.3).g*.27 + texture(uVol,q*7.1+.6).g*.11; }
    vec4 storm(vec3 d, float j){ float H = mix(-26., 150., smoothstep(.30,1.,uDust)); if(H < 5. || d.y < -.03) return vec4(0.);
      float T = 1.; vec3 c = vec3(0.); float t = 300., dt = 230./float(${steps});
      if(d.y*t > H*1.7) return vec4(0.);
      float ph = pow(max(dot(d,uSun),0.),4.); vec3 drift = vec3(uT*.0022,-uT*.0036,uT*.0012);
      for(int i=0;i<${steps};i++){ vec3 p = d*(t+dt*(float(i)+j)); vec3 q = p*vec3(.0034,.0040,.0034) + drift + (vol(p*.0021)-.5)*.10; float m = heap(q);
        float top = H*(.55+.95*vol(vec3(p.xz*.0013,.3+uT*.0005))), up = max(p.y,0.)/top, dn = smoothstep(0.,.07, m - .26 - .60*up*up + .14*float(i)/float(${steps}));
        if(dn > .01){ float m2 = heap(q + normalize(uSun+vec3(0.,.8,0.))*vec3(.035)); float li = clamp(.40+(m-m2)*2.7 + (m-.5)*.7, 0., 1.); li *= .30+.80*clamp(up,0.,1.); float a = 1.-exp(-dn*dt*.11);
          c += T*a*(uDustC*mix(vec3(.30,.225,.18), vec3(.92,.86,.80), li) + uSunC*(1.-uNight)*(li*li*.075 + li*ph*.30)); T *= 1.-a; if(T<.02) break; } }
      c = mix(c, uDustC*.66*(1.-T), .85*exp(-max(d.y,0.)*11.));
      return vec4(c, 1.-T); }`;
  const SKY = (steps: number, dir: string) => `${STORM(steps)} void main(){ vec3 d = ${dir}; float h = max(d.y,0.); vec3 c = air(d);
      float s = max(dot(d,uSun),0.); vec2 q = d.xz/(h+.16); float w = fbm(q*.5+2.), k = fbm(q*vec2(.55,1.5)+w*2.+uT*.002), k2 = fbm(q*vec2(.55,1.5)+w*2.+uT*.002+normalize(uSun.xz+1e-4)*.14);
      float a = smoothstep(.47,.86,k)*smoothstep(.03,.28,h)*.8*(1.-uDust*.75); vec3 cl = mix(uMid*.9, uSunC*.22+uHor*.62, clamp(.55+(k-k2)*4.,0.,1.)) + uSunC*.12*pow(s,6.); c = mix(c, cl, a*(1.-.7*uNight));
      vec2 sq = vec2(atan(d.z,d.x)*160., d.y*260.); float star = step(.9965,h21(floor(sq)))*smoothstep(.45,.0,length(fract(sq)-.5)); c += star*uNight*(1.-uDust)*smoothstep(.02,.25,h)*1.3;
      c += uSunC*(smoothstep(.99955,.99985,s)*(uNight>.5?2.2:9.)*(1.-.75*uDust) + pow(s,1400.)*1.4 + pow(s,180.)*.35)*(1.-uNight*.5);
      vec4 st = storm(d, h21(gl_FragCoord.xy+fract(uT*7.)*13.)*.9); c = mix(c, st.rgb/max(st.a,1e-3), st.a);
      c = mix(c, air(normalize(vec3(d.x,.015,d.z))), exp(-h*60.)*.5);
      gl_FragColor = vec4(max(c,0.), 2900.); }`;
  const env = target(256, 128, { wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  U.tEnv.value = env.texture;
  const envM = screen(SKY(12, "vec3(cos((v.y-.5)*PI)*cos((v.x-.5)*2.*PI), sin((v.y-.5)*PI), cos((v.y-.5)*PI)*sin((v.x-.5)*2.*PI))"));
  const skyM = screen(SKY(phone ? 22 : 44, "look()"));
  const sky = target(2, 2);
  U.tSky.value = sky.texture;
  const skyDraw = screen("void main(){ gl_FragColor = vec4(texture2D(tSky, v).rgb, 2900.); }");

  /* ---- inside the airway ---- */
  const insideM = screen(/* glsl */ `
    const float LEN = 26.;
    vec3 mid(float z){ return vec3(sin(z*.23)*.55 + sin(z*.11)*.5, cos(z*.19)*.42, z); }
    float tube(vec3 p, out float ring){ vec3 c = mid(p.z); vec2 q = p.xy-c.xy; float a = atan(q.y,q.x);
      ring = .5+.5*sin(p.z*5.2 + .35*sin(a*2.+p.z*.4)); float w = 1.15 - .16*pow(ring,2.2)*(.75+.25*cos(a)) + .07*sin(a*3.+p.z*.6);
      float split = smoothstep(LEN-9., LEN, p.z); float d1 = w - length(q);
      if(split > 0.){ float o = split*1.55; float da = length(q-vec2(o,0.)), db = length(q+vec2(o,0.)); float w2 = w*mix(1.,.80,split); d1 = w2 - min(da,db); float k=.22; float h = clamp(.5+.5*(da-db)/k,0.,1.); d1 = w2 - (mix(da,db,h)-k*h*(1.-h)); }
      return d1; }
    float map(vec3 p){ float r; float d = tube(p,r); return d - (vol(p*.33)-.5)*.13 - (vol(p*1.3)-.5)*.035 - (vol(p*4.1)-.5)*.007; }
    void main(){
      float z = uDepth*(LEN-5.5) + .4; vec3 o = mid(z), f = normalize(mid(z+1.6)-o), x = normalize(cross(vec3(0.,1.,0.),f)), y = cross(f,x);
      vec2 n = (v*2.-1.)*vec2(uRes.x/uRes.y,1.); vec3 d = normalize(f*1.05 + x*n.x + y*n.y);
      float t = .05, g; for(int i=0;i<${phone ? 56 : 84};i++){ g = map(o+d*t); if(g < .004*t || t > 24.) break; t += g*.72; }
      vec3 p = o+d*t; float e = .012+.002*t; vec3 N = normalize(vec3(map(p+vec3(e,0,0))-map(p-vec3(e,0,0)), map(p+vec3(0,e,0))-map(p-vec3(0,e,0)), map(p+vec3(0,0,e))-map(p-vec3(0,0,e))));
      float ring; tube(p,ring);
      // daylight follows from the mouth behind, and light glows through the wall
      vec3 L1 = normalize(o + f*1.5 + y*.55 + x*.3 - p), L2 = normalize(mid(p.z+5.)-p); float a1 = 1./(1.+.035*t*t);
      float vein = smoothstep(.030,.0,abs(vol(p*.50+.4)-.5))*.8 + smoothstep(.022,.0,abs(vol(p*1.15+.1)-.5))*.5;
      vec3 tissue = mix(vec3(.46,.045,.05), vec3(.90,.36,.27), smoothstep(.05,.9,ring)); tissue = mix(tissue, vec3(.52,.04,.07), vein*.55);
      float soot = uDirt*smoothstep(.60,.86, vol(p*1.3+3.)*.35 + vol(p*4.3)*.30 + vol(p*9.7)*.22 + (1.-ring)*.20 + uDirt*.06); tissue = mix(tissue, vec3(.17,.10,.06), soot*.9);
      vec3 day = mix(vec3(1.,.86,.72), vec3(1.,.66,.36), uDirt)*1.45;
      vec3 c = tissue*(day*a1*(max(dot(N,L1),0.)*.75+.18) + vec3(1.,.32,.20)*(.10+.42*pow(max(dot(N,L2)*.5+.5,0.),3.)));
      c += tissue*vec3(1.,.25,.14)*pow(1.-ring,2.)*.42*(1.-soot);
      vec3 R1 = reflect(d,N); float wet = vol(p*2.3)*.6+.5; c += day*(pow(max(dot(R1,L1),0.),70.)*1.0*wet + pow(max(dot(R1,L1),0.),10.)*.09)*(1.-soot*.8)*a1;
      c += vec3(1.,.62,.50)*pow(1.-max(dot(-d,N),0.),3.5)*.30;
      vec3 far = mix(vec3(.95,.26,.16), vec3(.60,.27,.10), uDirt)*.42; c = mix(c, far, 1.-exp(-t*mix(.06,.10,uDirt)));
      // drifting smoke and streaming grains
      float T = 1.; vec3 A = vec3(0.); float j = h21(gl_FragCoord.xy+fract(uT)*31.); float tm = min(t,13.);
      for(int i=0;i<14;i++){ vec3 q = o+d*tm*(float(i)+j)/14.; float m = smoothstep(.74-.24*uDirt,1.,smoke(q*vec3(.24,.24,.12)-vec3(0.,0.,uT*.055))); float a = 1.-exp(-m*uDirt*tm/14.*.85); A += T*a*vec3(.92,.55,.27)*(.35+.55/(1.+.1*tm)); T *= 1.-a; }
      c = c*T + A;
      for(int i=0;i<${phone ? 5 : 8};i++){ float fi = float(i), Z = .55 + 1.1*(fi + 1. - fract(uT*.9)), id = fi + floor(uT*.9);
        vec3 q = o + d*(Z/dot(d,f)); if(Z/dot(d,f) > t) continue; vec2 s = vec2(dot(q-o,x),dot(q-o,y)); s = s*3.1 + vec2(h21(vec2(id,1.)),h21(vec2(id,2.)))*40.; vec2 ce = floor(s); float r = h21(ce+id*3.7);
        if(r < .05+uDirt*.62){ vec2 w = fract(s)-.5 - (vec2(h21(ce+id),h21(ce+id+5.))-.5)*.6; float sz = mix(.03,.21,pow(h21(ce+id+9.),6.)); float an = atan(w.y,w.x); float rr = length(w)*(1.+.13*sin(an*2.+r*30.)+.09*sin(an*3.+r*70.)+.04*sin(an*7.+r*9.));
          float blur = .012+.05*abs(Z-3.)/3.*sz*3.; float a = smoothstep(sz+blur,sz-blur,rr)*smoothstep(.45,1.1,Z)*smoothstep(8.5,5.,Z); float li = .5+.5*dot(normalize(vec3(w/sz,.6)),normalize(vec3(-.4,.7,.5))); vec3 gc = mix(vec3(.16,.09,.05), vec3(1.05,.66,.34), li*li); c = mix(c, gc, a*.95); } }
      gl_FragColor = vec4(max(c,0.), 1.); }`);
  const inner = target(2, 2);

  /* ---- bloom and the final grade ---- */
  const BL = 5, bloom = Array.from({ length: BL }, () => target(2, 2));
  const down = screen("void main(){ vec3 c = vec3(0.); for(int i=0;i<4;i++){ vec2 o = vec2(i%2==0?-1.:1., i<2?-1.:1.)*uPx; c += min(texture2D(tIn, v+o).rgb, vec3(30.)); } c *= .25; float l = max(c.r,max(c.g,c.b)); c *= mix(1., smoothstep(.75,2.2,l), uMix); gl_FragColor = vec4(c,1.); }");
  const up = screen("void main(){ vec3 c = vec3(0.); for(int i=0;i<8;i++){ float a = float(i)*.7854; c += texture2D(tIn, v+vec2(cos(a),sin(a))*uPx*1.6).rgb; } gl_FragColor = vec4(c*.125*uMix, 1.); }", { transparent: true, blending: THREE.AdditiveBlending });
  const grade = screen(/* glsl */ `
    vec3 film(vec3 x){ x *= .82; const mat3 a = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x = a*x; x = (x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(b*x,0.,1.); }
    void main(){ vec2 q = v-.5; vec3 c = texture2D(tIn, v).rgb + texture2D(tBloom, v).rgb*.16; c *= 1.-dot(q,q)*.42;
      // Multiplying keeps the colours rich behind the text, where a dark overlay would grey them.
      float veil = mix(1.-smoothstep(.12,.66,v.x), smoothstep(.34,.72,v.y), uShade.y); c *= mix(vec3(1.), vec3(.30,.27,.27), veil*uShade.x); c = film(c*1.12); c = mix(vec3(dot(c,vec3(.2126,.7152,.0722))), c, 1.09);
      c = pow(c, vec3(1./2.2)); c += (h21(gl_FragCoord.xy+fract(uT)*97.)-.5)*.022; gl_FragColor = vec4(c,1.); }`);
  const copy = screen("void main(){ gl_FragColor = texture2D(tIn, v); }");
  const blend = screen("uniform sampler2D tBack; void main(){ gl_FragColor = vec4(mix(texture2D(tIn,v).rgb, texture2D(tBloom,v).rgb, uMix), 1.); }");

  const main = target(2, 2, { depthBuffer: true, samples: phone ? 2 : 4 }), still = target(2, 2), back = target(2, 2, { depthBuffer: true }), final = target(2, 2, { samples: phone ? 2 : 4 }), joined = target(2, 2);
  U.tScene.value = still.texture;
  U.tBack.value = back.texture;
  const px = { value: new THREE.Vector2() };
  glassM.uniforms = { ...U, uPx: px };
  (dust.material as THREE.ShaderMaterial).uniforms = { ...U, uPx: px };

  let W = 2, H = 2, shadeKey = "", tick = 0;
  function size(w: number, h: number, quality: number) {
    // Text is HTML and stays sharp, so the scene can stop at about two million pixels.
    const dpr = Math.min(devicePixelRatio || 1, phone ? 1.6 : 1.5, Math.sqrt(2e6 / (w * h))) * quality;
    W = Math.max(2, Math.round(w * dpr));
    H = Math.max(2, Math.round(h * dpr));
    R.setSize(W, H, false);
    [main, still, final, joined].forEach((t) => t.setSize(W, H));
    back.setSize(W >> 1, H >> 1);
    sky.setSize(Math.ceil(W * (phone ? 0.6 : 0.8)), Math.ceil(H * (phone ? 0.6 : 0.8)));
    inner.setSize(Math.ceil(W * 0.72), Math.ceil(H * 0.72));
    bloom.forEach((t, i) => t.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
    U.uRes.value.set(W, H);
    px.value.set(1 / W, 1 / H);
    cam.aspect = W / H;
  }

  const lerpC = (to: THREE.Color, a: THREE.Color, b: THREE.Color, k: number) => to.copy(a).lerp(b, k);
  function light(hour: number, half: number) {
    // The sun rises behind on the left and sets behind on the right, so the glass is always lit from the back.
    const day = (hour - 12 + half) / (2 * half), away = Math.abs(((hour + 12) % 24) - 12) - (12 - half);
    const elev = day >= 0 && day <= 1 ? Math.sin(day * Math.PI) * 50 : -14 * clamp(Math.min(Math.abs(hour - 12 + half), Math.abs(hour - 12 - half), Math.abs(away)) / 1.4);
    let i = 0;
    while (i < LIGHT.length - 2 && elev > LIGHT[i + 1].e) i++;
    const a = LIGHT[i], b = LIGHT[i + 1], k = clamp((elev - a.e) / (b.e - a.e));
    lerpC(U.uZen.value, a.zen, b.zen, k); lerpC(U.uMid.value, a.mid, b.mid, k); lerpC(U.uHor.value, a.hor, b.hor, k);
    lerpC(U.uAmb.value, a.amb, b.amb, k); lerpC(U.uDustC.value, a.dust, b.dust, k);
    lerpC(U.uSunC.value, a.sun, b.sun, k).multiplyScalar(a.I + (b.I - a.I) * k);
    U.uNight.value = a.night + (b.night - a.night) * k;
    const moon = elev < -7, e = THREE.MathUtils.degToRad(moon ? 32 : Math.max(elev, 1.5)), az = moon ? -1.9 : -Math.PI / 2 + (clamp(day, 0, 1) - 0.5) * 2.3;
    U.uSun.value.set(Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az));
  }

  const eye = new V3(), ahead = new V3();
  function draw(s: SceneState, dt: number) {
    U.uT.value += dt;
    U.uDust.value = dustOf(s.pm25);
    U.uFill.value = s.fill;
    U.uDirt.value = clamp(s.fill * 1.25);
    U.uBreath.value = Math.sin(U.uT.value * 1.25);
    U.uDepth.value = s.depth;
    U.uShade.value.set(s.shade, s.tall ? 1 : 0);
    light(s.hour, s.half);
    eye.set(...s.pos);
    eye.y = Math.max(eye.y, 0.7);
    const sway = U.uT.value * 0.35;
    eye.x += Math.sin(sway) * 0.12;
    eye.y += Math.sin(sway * 1.3) * 0.05;
    cam.position.copy(eye);
    cam.fov = s.fov;
    cam.lookAt(ahead.set(...s.look));
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const tan = Math.tan(THREE.MathUtils.degToRad(s.fov / 2)), m = cam.matrixWorld.elements;
    U.uEye.value.copy(eye);
    U.uX.value.set(m[0], m[1], m[2]).multiplyScalar(tan * cam.aspect);
    U.uY.value.set(m[4], m[5], m[6]).multiplyScalar(tan);
    U.uF.value.set(-m[8], -m[9], -m[10]);

    let from: THREE.WebGLRenderTarget = final;
    if (s.inside < 1) {
      const key = U.uSun.value.toArray().map((x) => x.toFixed(3)).join();
      if (key !== shadeKey) { shadeKey = key; run(shadeM, shade); }
      if (tick++ % 6 === 0) run(envM, env);
      run(skyM, sky);
      R.setRenderTarget(main);
      R.clear();
      run(skyDraw, main);
      R.render(three, cam);
      U.tIn.value = main.texture;
      run(copy, still);
      R.setRenderTarget(back);
      R.setClearColor(0, 0);
      R.clear();
      R.render(backs, cam);
      U.tIn.value = still.texture;
      run(copy, final);
      panes.forEach((p) => { p.renderOrder = -Math.hypot(eye.x - p.userData.x, eye.z); });
      R.render(glass, cam);
      R.render(motes, cam);
    }
    if (s.inside > 0) {
      run(insideM, inner);
      U.tIn.value = final.texture;
      U.tBloom.value = inner.texture;
      U.uMix.value = s.inside;
      run(blend, joined);
      from = joined;
    }
    let src = from;
    bloom.forEach((t, i) => {
      U.tIn.value = src.texture;
      U.uPx.value.set(0.5 / src.width, 0.5 / src.height);
      U.uMix.value = i ? 0 : 1;
      run(down, t);
      src = t;
    });
    for (let i = BL - 1; i > 0; i--) {
      U.tIn.value = bloom[i].texture;
      U.uPx.value.set(1 / bloom[i].width, 1 / bloom[i].height);
      U.uMix.value = 0.9;
      run(up, bloom[i - 1]);
    }
    U.tIn.value = from.texture;
    U.tBloom.value = bloom[0].texture;
    run(grade, null);
  }

  return { size, draw, dispose: () => trash.forEach((x) => x.dispose()) };
}
