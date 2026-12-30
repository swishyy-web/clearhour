import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { makeRider } from "./rider";

export interface SceneState {
  /** Hour of day, 0 to 24, may be fractional. */
  hour: number;
  pm25: number;
  feelsF: number;
  /** Pixels-free camera: world positions. */
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  /** 0 to 1: show air being drawn to the rider's face. */
  breath: number;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 0 for very clean air, 1 near 300 µg/m³. Log scale, for looks only. */
export const hazeOf = (pm25: number) => clamp(Math.log(Math.max(pm25, 4) / 4) / Math.log(300 / 4));

const col = (c: string) => new THREE.Color(c);
/** Light through the day: hour, zenith, horizon, sun colour, sun strength, sky fill. */
const LIGHT: [number, THREE.Color, THREE.Color, THREE.Color, number, number][] = (
  [
    [0, "#060d24", "#1b2b52", "#9db8ff", 0.35, 0.5],
    [4.6, "#08122e", "#22335c", "#9db8ff", 0.35, 0.5],
    [6.1, "#4a69a6", "#f4b48c", "#ffa066", 1.9, 0.95],
    [8, "#2b7bd0", "#c4e2f4", "#ffeccf", 3.3, 1.35],
    [12, "#1f6fcb", "#b7dcf3", "#fff6e6", 3.7, 1.5],
    [15.5, "#2b7bcb", "#c9e2ef", "#fff0d4", 3.4, 1.4],
    [17.3, "#3e74b4", "#f7cd98", "#ffb870", 2.8, 1.1],
    [18.4, "#2d3a78", "#f08d62", "#ff7a48", 1.4, 0.85],
    [19.6, "#0a1534", "#2b3764", "#9db8ff", 0.4, 0.55],
    [24, "#060d24", "#1b2b52", "#9db8ff", 0.35, 0.5],
  ] as const
).map(([h, z, o, s, i, f]) => [h, col(z), col(o), col(s), i, f]);

const L = 260;

export function makeCity(canvas: HTMLCanvasElement, phone: boolean) {
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFShadowMap;
  const S = new THREE.Scene();
  const C = new THREE.PerspectiveCamera(35, 1, 0.1, 1200);
  const fog = new THREE.FogExp2("#ffffff", 0.01);
  S.fog = fog;
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* sky */
  const sky = {
    zen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Color() },
    dir: { value: new THREE.Vector3(0, 1, 0) }, haze: { value: 0 }, night: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(900, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: sky, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `uniform vec3 zen,hor,sun,dir;uniform float haze,night;varying vec3 d;
float h3(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5);}
void main(){vec3 n=normalize(d);float h=max(n.y,0.);float reach=mix(7.,1.5,haze);
vec3 c=mix(hor,zen,(1.-exp(-h*reach))*mix(1.,.55,haze*haze));
float s=max(dot(n,dir),0.);float disc=smoothstep(.9991,.9995,s)*mix(1.,.55,haze);
c+=sun*(disc*mix(5.,.9,haze)+pow(s,mix(220.,40.,haze))*.4+pow(s,8.)*.13)*(1.-night*.75);
vec3 g=floor(n*230.);float st=step(.9985,h3(g))*smoothstep(.05,.4,h);c+=vec3(.9)*st*night*(1.-haze);
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    }),
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  S.add(dome);

  const sun = new THREE.DirectionalLight("#fff", 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 90 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const hemi = new THREE.HemisphereLight("#fff", "#a58c6c", 1);
  S.add(sun, sun.target, hemi);
  const lampGlow = new THREE.PointLight("#ffc985", 0, 26, 1.6);
  const beam = new THREE.SpotLight("#ffe9bf", 0, 34, 0.42, 0.7, 1.2);
  beam.position.set(0.6, 1.03, 0);
  beam.target.position.set(12, 0, 0);
  S.add(lampGlow, beam, beam.target);

  /* reflections: one soft studio sky, dimmed at night */
  {
    const e = new THREE.Scene();
    e.add(new THREE.Mesh(
      new THREE.SphereGeometry(50, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: "varying vec3 d;void main(){float y=normalize(d).y;vec3 c=y>0.?mix(vec3(1.25,1.2,1.1),vec3(.35,.6,1.),pow(y,.5)):vec3(.42,.36,.3);c+=vec3(3.)*smoothstep(.93,.97,dot(normalize(d),normalize(vec3(.3,.8,.5))));gl_FragColor=vec4(c,1.);}",
      }),
    ));
    const P = new THREE.PMREMGenerator(R);
    S.environment = P.fromScene(e, 0.02).texture;
    P.dispose();
  }

  /* ground and road */
  const near = new THREE.Group(), far = new THREE.Group();
  S.add(near, far);
  const flat = (w: number, d: number, y: number, z: number, m: THREE.Material) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    o.rotation.x = -Math.PI / 2;
    o.position.set(0, y, z);
    o.receiveShadow = true;
    S.add(o);
  };
  flat(1800, 1800, -0.06, 0, new THREE.MeshStandardMaterial({ color: "#c9ae86", roughness: 1 }));
  const asphalt = document.createElement("canvas");
  asphalt.width = 512;
  asphalt.height = 512;
  {
    const g = asphalt.getContext("2d")!;
    g.fillStyle = "#4b4d52";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "0,0,0"},${rnd() * 0.09})`;
      g.fillRect(rnd() * 512, rnd() * 512, 2, 2);
    }
    g.fillStyle = "#e8e4da";
    g.fillRect(0, 22, 512, 7);
    g.fillRect(0, 483, 512, 7);
    g.fillStyle = "#f1ede2";
    for (const y of [176, 330]) g.fillRect(0, y, 210, 8);
  }
  const roadMap = new THREE.CanvasTexture(asphalt);
  roadMap.colorSpace = THREE.SRGBColorSpace;
  roadMap.wrapS = THREE.RepeatWrapping;
  roadMap.repeat.x = 600 / 9;
  roadMap.anisotropy = 16;
  flat(600, 11, 0, -1.4, new THREE.MeshStandardMaterial({ map: roadMap, roughness: 0.92 }));
  const tiles = document.createElement("canvas");
  tiles.width = tiles.height = 256;
  {
    const g = tiles.getContext("2d")!;
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
      const l = 72 + rnd() * 9;
      g.fillStyle = `hsl(33 24% ${l}%)`;
      g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62);
    }
  }
  const tileMap = new THREE.CanvasTexture(tiles);
  tileMap.colorSpace = THREE.SRGBColorSpace;
  tileMap.wrapS = tileMap.wrapT = THREE.RepeatWrapping;
  tileMap.repeat.set(600 / 4, 2);
  tileMap.anisotropy = 8;
  const pave = new THREE.MeshStandardMaterial({ map: tileMap, roughness: 0.9 });
  for (const z of [-11.4, 8.6]) {
    const o = new THREE.Mesh(new THREE.BoxGeometry(600, 0.17, 9), pave);
    o.position.set(0, 0.085, z);
    o.receiveShadow = true;
    S.add(o);
  }

  /* buildings: windows are drawn by the shader, so they stay sharp at any size */
  const U = { night: { value: 0 }, skyc: { value: new THREE.Color() } };
  const facade = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  facade.onBeforeCompile = (s) => {
    s.uniforms.night = U.night;
    s.uniforms.skyc = U.skyc;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float sd;varying vec3 fp;varying vec3 fn;varying float fs;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nfp=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));fn=normal;fs=sd;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float night;uniform vec3 skyc;varying vec3 fp;varying vec3 fn;varying float fs;float hs(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}float glass=0.,lit=0.;")
      .replace("#include <color_fragment>", `#include <color_fragment>
{float id=floor(fs*997.+.5);float u=abs(fn.x)>.5?fp.z:fp.x;vec2 cell=fs<.33?vec2(2.1,3.4):fs<.66?vec2(3.2,3.4):vec2(1.35,3.4);vec2 q=vec2(u+40.,fp.y-.4)/cell;vec2 f=fract(q),w=fwidth(q)+.0001;
vec2 lo=fs<.33?vec2(.24,.28):fs<.66?vec2(.03,.34):vec2(.12,.07),hi=fs<.33?vec2(.76,.8):fs<.66?vec2(.97,.86):vec2(.88,.93);
vec2 m=smoothstep(lo-w,lo+w,f)*(1.-smoothstep(hi-w,hi+w,f));float avg=(hi.x-lo.x)*(hi.y-lo.y);glass=mix(m.x*m.y,avg,smoothstep(.25,.8,max(w.x,w.y)))*step(abs(fn.y),.5)*step(.6,fp.y);
float r=hs(vec3(floor(q),id));lit=glass*step(.6,r)*(.35+.65*hs(vec3(floor(q)+3.,id)));
vec3 gl=mix(vec3(.05,.08,.11),skyc,.34+.2*r);diffuseColor.rgb=mix(diffuseColor.rgb,gl,glass*.88);}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.18,glass);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mix(vec3(1.,.66,.32),vec3(.75,.86,1.),step(.8,hs(vec3(floor((fp.y-.4)/3.4),floor(fs*997.+.5),7.))))*lit*night*1.15;");
  };
  type Block = { x: number; y: number; z: number; w: number; h: number; d: number; c: THREE.Color; s: number };
  const shades = ["#e9dfcd", "#d8c6a8", "#f2ece0", "#c9b08c", "#b9c3c9", "#dcd3c5", "#a9876a"].map(col);
  const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const place = (list: Block[], period: number, parent: THREE.Group) => {
    const g = unit.clone(), n = list.length * 3, sd = new Float32Array(n), o = new THREE.InstancedMesh(g, facade, n);
    const m = new THREE.Matrix4();
    list.forEach((b, i) => {
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k;
        m.makeScale(b.w, b.h, b.d).setPosition(b.x + (k - 1) * period, b.y, b.z);
        o.setMatrixAt(j, m);
        o.setColorAt(j, b.c);
        sd[j] = b.s;
      }
    });
    g.setAttribute("sd", new THREE.InstancedBufferAttribute(sd, 1));
    o.frustumCulled = false;
    parent.add(o);
  };
  const row = (period: number, z: number, h: () => number, wide: [number, number], gap: number, out: Block[]) => {
    let x = 0;
    while (x < period - wide[0] * 0.8) {
      const w = Math.min(period - x, mix(wide[0], wide[1], rnd())), H = h(), d = mix(9, 16, rnd());
      const c = shades[Math.floor(rnd() * shades.length)], s = rnd(), Z = z + Math.sign(z) * d / 2;
      const cx = x + w / 2;
      out.push({ x: cx, y: 0, z: Z, w: w - 1.2, h: H, d, c, s });
      if (H > 14) out.push({ x: cx, y: H, z: Z, w: w * 0.62, h: H * 0.28, d: d * 0.7, c, s });
      else out.push({ x: cx + w * 0.2, y: H, z: Z, w: 2.4, h: 2, d: 2.6, c, s: 0.1 });
      out.push({ x: cx, y: H, z: Z + d / 2 - 0.2, w: w - 1.2, h: 0.7, d: 0.35, c, s: 0.1 });
      x += w + (rnd() > 0.55 ? gap : 0.6);
    }
  };
  const street: Block[] = [];
  row(L, -19, () => mix(5, 13, rnd() ** 1.3), [9, 16], 13, street);
  row(L, -46, () => mix(10, 34, rnd() ** 2), [12, 20], 16, street);
  row(L, 26, () => mix(8, 24, rnd()), [10, 18], 8, street);
  place(street, L, near);
  const FAR = 900, skyline: Block[] = [];
  row(FAR, -110, () => mix(16, 82, rnd() ** 3), [16, 30], 14, skyline);
  row(FAR, -190, () => mix(30, 170, rnd() ** 4), [18, 34], 20, skyline);
  place(skyline, FAR, far);

  /* a small mosque in one of the gaps */
  {
    const white = new THREE.MeshStandardMaterial({ color: "#f4efe4", roughness: 0.7 });
    const parts = [
      new THREE.BoxGeometry(11, 6, 9).translate(0, 3, 0),
      new THREE.SphereGeometry(3.3, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 6.6, 0),
      new THREE.CylinderGeometry(3.4, 3.4, 0.8, 32).translate(0, 6.3, 0),
      new THREE.CylinderGeometry(0.85, 1, 19, 16).translate(7.6, 9.5, 1),
      new THREE.CylinderGeometry(1.5, 1.2, 0.8, 16).translate(7.6, 15.5, 1),
      new THREE.ConeGeometry(1, 3.4, 16).translate(7.6, 20.7, 1),
    ].map((g) => g.toNonIndexed());
    const g = mergeGeometries(parts);
    for (let k = -1; k < 2; k++) {
      const o = new THREE.Mesh(g, white);
      o.position.set(70 + k * L, 0, -21);
      near.add(o);
    }
  }

  /* palms and street lamps */
  const spread = (g: THREE.BufferGeometry, m: THREE.Material, spots: [number, number, number, number][], shadow = true) => {
    const o = new THREE.InstancedMesh(g, m, spots.length * 3), t = new THREE.Object3D();
    spots.forEach(([x, z, ry, s], i) => {
      for (let k = 0; k < 3; k++) {
        t.position.set(x + (k - 1) * L, 0.1, z);
        t.rotation.y = ry;
        t.scale.setScalar(s);
        t.updateMatrix();
        o.setMatrixAt(i * 3 + k, t.matrix);
      }
    });
    o.castShadow = shadow;
    o.frustumCulled = false;
    near.add(o);
    return o;
  };
  const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0.12, 2, 0.05], [0.1, 4, 0], [0.3, 6, 0.05]].map((p) => new THREE.Vector3(...p))), 14, 0.17, 9);
  const fronds: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 17; i++) {
    const seg = 9, a = i * 2.4, lift = mix(0.95, -0.35, i / 16), len = mix(2.1, 2.9, rnd()), p: number[] = [], idx: number[] = [];
    for (let j = 0; j <= seg; j++) {
      const k = j / seg, r = k * len, y = Math.sin(lift) * r - k * k * 1.55, wd = Math.sin(Math.PI * Math.min(1, k * 0.93 + 0.07)) * 0.34;
      p.push(r * Math.cos(lift), y - wd * 0.55, -wd, r * Math.cos(lift), y, 0, r * Math.cos(lift), y - wd * 0.55, wd);
      if (j < seg) {
        const b = j * 3;
        for (const s of [0, 1]) idx.push(b + s, b + s + 1, b + s + 3, b + s + 1, b + s + 4, b + s + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    fronds.push(g.rotateY(a).translate(0.3, 6, 0.05));
  }
  const palms: [number, number, number, number][] = [];
  const lamps: [number, number, number, number][] = [];
  for (let i = 0; i < 20; i++) {
    palms.push([i * 13 + rnd() * 2, -8.6, rnd() * 6, mix(0.85, 1.15, rnd())]);
    palms.push([i * 13 + 6 + rnd() * 2, 11.6, rnd() * 6, mix(0.85, 1.15, rnd())]);
  }
  for (let i = 0; i < 10; i++) lamps.push([i * 26 + 7, -7.5, 0, 1]);
  spread(trunk, new THREE.MeshStandardMaterial({ color: "#8a6b4c", roughness: 1 }), palms);
  spread(mergeGeometries(fronds), new THREE.MeshStandardMaterial({ color: "#4d7a3c", roughness: 0.8, side: THREE.DoubleSide }), palms);
  const pole = mergeGeometries([
    new THREE.CylinderGeometry(0.06, 0.1, 7, 10).translate(0, 3.5, 0),
    new THREE.CylinderGeometry(0.04, 0.05, 2.6, 8).rotateX(Math.PI / 2).translate(0, 7, 1.2),
  ].map((g) => g.toNonIndexed()));
  spread(pole, new THREE.MeshStandardMaterial({ color: "#39424c", roughness: 0.6 }), lamps);
  const bulb = new THREE.MeshStandardMaterial({ color: "#fff3d6", emissive: "#ffd08a", emissiveIntensity: 0 });
  spread(new RoundedBoxGeometry(0.34, 0.1, 0.8, 3, 0.04).translate(0, 6.95, 2.4), bulb, lamps, false);

  /* passing cars */
  const profile = (pts: [number, number][], w: number, b: number) => {
    const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
    const g = new THREE.ExtrudeGeometry(s, { depth: w - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4 });
    return g.translate(0, 0, -(w - 2 * b) / 2);
  };
  const carBody = profile([[-2.05, 0.38], [-2.05, 0.85], [-1.4, 0.95], [1.05, 0.93], [2.05, 0.76], [2.1, 0.38]], 1.75, 0.1);
  const cabin = profile([[-1.55, 0.95], [-1.05, 1.38], [0.35, 1.38], [1.0, 0.95]], 1.5, 0.08);
  const tyre = new THREE.CylinderGeometry(0.33, 0.33, 1.84, 22).rotateX(Math.PI / 2);
  const black = new THREE.MeshStandardMaterial({ color: "#0e1216", roughness: 0.3 });
  const cars = ["#ece9e2", "#8c2f2a", "#a9b3ba", "#d8b45a"].map((c, i) => {
    const g = new THREE.Group();
    for (const [geo, m, x, y] of [
      [carBody, new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.4, clearcoat: 1 }), 0, 0], [cabin, black, 0, 0],
      [tyre, black, -1.3, 0.33], [tyre, black, 1.3, 0.33],
    ] as const) {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, 0);
      o.castShadow = true;
      g.add(o);
    }
    for (const [x, m] of [[2.17, bulb], [-2.13, new THREE.MeshStandardMaterial({ color: "#7a1512", emissive: "#ff2418", emissiveIntensity: 0.5 })]] as const)
      for (const z of [-0.6, 0.6]) {
        const o = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.34), m);
        o.position.set(x, 0.7, z);
        g.add(o);
      }
    g.rotation.y = Math.PI;
    g.position.z = -4.6;
    g.userData.x = i * 47 + (i % 2) * 11;
    S.add(g);
    return g;
  });

  const rider = makeRider();
  S.add(rider.group);

  /* dust: how many specks show follows the hour's PM2.5 */
  const N = phone ? 2600 : 6000;
  const pos = new Float32Array(N * 3), rand = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos.set([rnd(), rnd(), rnd()], i * 3);
    rand[i] = i / N;
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  dg.setAttribute("r", new THREE.BufferAttribute(rand, 1));
  const D = {
    t: { value: 0 }, trv: { value: 0 }, amount: { value: 0 }, px: { value: 900 }, tint: { value: new THREE.Color() },
    mouth: { value: rider.mouth }, breath: { value: 0 },
  };
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({
    uniforms: D, transparent: true, depthWrite: false,
    vertexShader: `attribute float r;uniform float t,trv,amount,px,breath;uniform vec3 mouth;varying float al;
void main(){vec3 box=vec3(17.,6.5,12.);float drift=trv*.55;vec3 p=position*box;
p.x-=drift*(.7+.6*fract(r*77.));p.y+=sin(t*.7+r*90.)*.35;p.z+=sin(t*.5+r*140.)*.4;
vec3 c=cameraPosition*vec3(.6,0.,.6)+vec3(0.,.1,0.);p=mod(p-c+box*vec3(.5,0.,.5),box)+c-box*vec3(.5,0.,.5);
float pull=step(fract(r*31.7),.3)*breath;float k=fract(t*.42+r*53.);vec3 from=mouth+vec3(.35+1.5*fract(r*17.),(fract(r*29.)-.5)*1.5,(fract(r*41.)-.5)*1.6);
vec3 q=mix(from,mouth,1.-pow(1.-k,1.7));p=mix(p,q,step(.5,pull));
al=step(r,amount)*(.35+.65*fract(r*13.));al*=mix(1.,smoothstep(0.,.15,k)*smoothstep(1.,.86,k),step(.5,pull));
vec4 m=viewMatrix*vec4(p,1.);float z=-m.z;al*=smoothstep(.25,1.2,z);
gl_PointSize=clamp(px*mix(.007,.02,fract(r*7.))/z,1.4,px*.022)*mix(1.,.95,step(.5,pull));gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform vec3 tint;varying float al;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.12,d)*al;if(a<.01)discard;gl_FragColor=vec4(tint,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }));
  dust.frustumCulled = false;
  S.add(dust);

  const dustDay = col("#d0a063"), dustNight = col("#4a3d33"), tmp = new THREE.Color(), white = col("#ffffff");
  let travel = 0, time = 0;

  return {
    size(w: number, h: number, quality = 1) {
      const d = Math.min(devicePixelRatio || 1, phone ? 1.5 : 1.75) * quality;
      R.setPixelRatio(d);
      R.setSize(w, h, false);
      D.px.value = h * d;
      C.aspect = w / h;
      C.updateProjectionMatrix();
    },
    draw(s: SceneState, dt: number) {
      time += dt;
      travel += dt * 8.5;
      const h = ((s.hour % 24) + 24) % 24;
      let i = 1;
      while (i < LIGHT.length - 1 && h > LIGHT[i][0]) i++;
      const a = LIGHT[i - 1], b = LIGHT[i], k = clamp((h - a[0]) / (b[0] - a[0]));
      const haze = hazeOf(s.pm25), thick = haze ** 1.5;
      const day = smooth(4.8, 7, h) * (1 - smooth(17.8, 19.5, h)), night = 1 - day;
      const hot = smooth(84, 110, s.feelsF) * day;
      sky.zen.value.lerpColors(a[1], b[1], k);
      sky.hor.value.lerpColors(a[2], b[2], k);
      tmp.lerpColors(dustNight, dustDay, day);
      sky.hor.value.lerp(tmp, thick * 0.92);
      sky.zen.value.lerp(tmp, thick * 0.72);
      sky.sun.value.lerpColors(a[3], b[3], k);
      sky.haze.value = thick;
      sky.night.value = night;
      const ang = ((h - 6) / 12) * Math.PI, up = Math.sin(ang);
      sky.dir.value.set(Math.cos(ang) * 0.75, day > 0.02 ? Math.max(up, -0.1) * 0.8 : 0.42, -0.72).normalize();
      fog.color.copy(sky.hor.value);
      fog.density = mix(0.002, 0.056, thick);
      U.night.value = night;
      U.skyc.value.copy(sky.hor.value);

      sun.color.copy(sky.sun.value).lerp(tmp, thick * 0.3);
      sun.intensity = mix(a[4], b[4], k) * mix(1, 0.42, thick) * (1 + hot * 0.18);
      sun.position.set(Math.cos(ang) * 22 * (day > 0.02 ? 1 : 0.3), day > 0.02 ? Math.max(6, up * 34) : 30, 20);
      hemi.intensity = mix(a[5], b[5], k) * mix(1, 1.25, thick);
      hemi.color.copy(sky.hor.value).lerp(white, 0.35);
      S.environmentIntensity = mix(0.1, 0.62, day) * mix(1, 0.7, thick);
      R.toneMappingExposure = mix(1.25, 0.96, day) + hot * 0.08;
      bulb.emissiveIntensity = night * 6;

      near.position.x = -(travel % L);
      far.position.x = -((travel * 0.12) % FAR);
      roadMap.offset.x = (travel / 9) % 1;
      tileMap.offset.x = (travel / 4) % 1;
      const gap = 26, phase = ((((travel - 7) % gap) + gap) % gap);
      const lx = phase < gap / 2 ? -phase : gap - phase;
      lampGlow.position.set(lx, 6.4, -4.4);
      lampGlow.intensity = night * 85;
      beam.intensity = night * 60;
      for (const c of cars) {
        const x = (((c.userData.x - travel * 1.9) % 190) + 190) % 190;
        c.position.x = x - 85;
      }
      rider.update(time, travel, dt > 0 ? 1 : 0, night);

      D.t.value = time;
      D.trv.value = travel;
      D.amount.value = mix(0.015, 1, haze ** 1.5);
      D.breath.value = s.breath;
      D.tint.value.copy(tmp).lerp(white, day * 0.42).multiplyScalar(mix(0.8, 1.15, day));

      C.position.set(...s.pos);
      C.fov = s.fov;
      C.updateProjectionMatrix();
      C.lookAt(...s.look);
      dome.position.copy(C.position);
      R.render(S, C);
    },
    dispose() {
      S.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        for (const x of [m.material].flat()) x?.dispose?.();
      });
      R.dispose();
    },
  };
}
