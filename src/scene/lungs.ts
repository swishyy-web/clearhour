import * as THREE from "three";

/** Everything here is in metres. The sculpture stands at the origin, y is up. */
export const BASE = -0.4;
export const TALL = 5.4;
export const MOUTH = new THREE.Vector3(0, 7.9, 0);
const FORK = new THREE.Vector3(0, 4.75, -0.05);

const seeded = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;

/** A point on (r = 1) or inside (r < 1) one lung. t runs from base to apex, a runs around it. */
function lungPoint(side: number, t: number, a: number, r: number, out: THREE.Vector3) {
  const c = Math.cos(a), s = Math.sin(a);
  const girth = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.62))), 0.5);
  let x = c * 1.62, z = s * 1.42;
  // The inner side is flatter, where the heart and airways sit.
  if (c < 0) x *= 0.6;
  // The left lung gives way to the heart.
  if (side < 0) {
    const notch = Math.exp(-(((t - 0.3) / 0.17) ** 2)) * Math.max(0, Math.cos(a - 2.35)) ** 2;
    x += notch * 0.62;
    z -= notch * 0.4;
  }
  let y = t * TALL;
  // The base rests on the domed diaphragm, so its rim hangs lower than its middle.
  y += (1 - girth * r) * 0.75 * Math.max(0, 1 - t * 7) - c * 0.34 * girth * (1 - t) ** 3;
  let groove = 0;
  if (r === 1) {
    const oblique = y - (2.1 - 0.75 * z);
    groove += 0.1 * Math.exp(-((oblique / 0.085) ** 2));
    if (side > 0) groove += 0.09 * Math.exp(-(((y - 2.95) / 0.08) ** 2)) * THREE.MathUtils.smoothstep(z, -0.1, 0.5);
  }
  const k = girth * r * (1 - groove);
  return out.set(side * (1.52 - 0.5 * t + x * k), BASE + y, z * k);
}

export function lungShell(side: number, phone: boolean) {
  const rows = phone ? 72 : 120, cols = phone ? 88 : 150;
  const pos: number[] = [], idx: number[] = [], v = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) {
    const u = j / rows, t = u * u * (3 - 2 * u);
    for (let i = 0; i < cols; i++) pos.push(...lungPoint(side, t, (i / cols) * Math.PI * 2, 1, v).toArray());
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = a + cols, d = b + cols;
      if (side > 0) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * The airway tree. Each branch splits the space it has to supply in two and heads for the
 * middle of each half, which is the usual way to grow lung airways by computer.
 */
export function airwayTree(phone: boolean) {
  const pos: number[] = [], nor: number[] = [], far: number[] = [], idx: number[] = [];
  const tips: THREE.Vector3[] = [];
  const rnd = seeded(91);

  function tube(points: THREE.Vector3[], radii: number[], dist: number[], sides: number) {
    const curve = new THREE.CatmullRomCurve3(points);
    const frames = curve.computeFrenetFrames(points.length - 1);
    points.forEach((p, k) => {
      const first = pos.length / 3;
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const n = frames.normals[k].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[k], Math.sin(a));
        pos.push(p.x + n.x * radii[k], p.y + n.y * radii[k], p.z + n.z * radii[k]);
        nor.push(n.x, n.y, n.z);
        far.push(dist[k]);
        if (k < points.length - 1 && i < sides) {
          const a0 = first + i, b0 = a0 + 1, a1 = a0 + sides + 1, b1 = a1 + 1;
          idx.push(a0, b0, a1, b0, b1, a1);
        }
      }
    });
  }

  function grow(from: THREE.Vector3, dir: THREE.Vector3, r: number, goals: THREE.Vector3[], dist: number, depth: number) {
    const mid = goals.reduce((s, g) => s.add(g), new THREE.Vector3()).divideScalar(goals.length);
    const last = goals.length <= 2 || depth > 9;
    const to = from.clone().lerp(mid, last ? 0.85 : depth === 0 ? 0.42 : 0.45);
    const len = from.distanceTo(to);
    const bend = from.clone().addScaledVector(dir, len * 0.45).lerp(from.clone().lerp(to, 0.5), 0.45);
    const curve = new THREE.QuadraticBezierCurve3(from, bend, to);
    const steps = depth < 3 ? 9 : 5, end = r * (last ? 0.45 : 0.84);
    const pts = curve.getPoints(steps);
    tube(pts, pts.map((_, i) => r + (end - r) * (i / steps)), pts.map((_, i) => dist + (len * i) / steps), r > 0.1 ? 18 : r > 0.04 ? 9 : 6);
    if (last) return void tips.push(to);
    const out = curve.getTangent(1);
    // Split the goals across their widest direction.
    const spread = new THREE.Vector3();
    goals.forEach((g) => spread.add(new THREE.Vector3((g.x - mid.x) ** 2, (g.y - mid.y) ** 2, (g.z - mid.z) ** 2)));
    const axis = spread.x > spread.y && spread.x > spread.z ? "x" : spread.y > spread.z ? "y" : "z";
    const sorted = [...goals].sort((p, q) => p[axis] - q[axis]);
    const cut = Math.max(1, Math.round(sorted.length * (0.42 + rnd() * 0.16)));
    for (const part of [sorted.slice(0, cut), sorted.slice(cut)]) {
      if (part.length) grow(to, out, end * Math.max(0.56, Math.cbrt(part.length / goals.length)) * 0.94, part, dist + len, depth + 1);
    }
  }

  // Windpipe, with its cartilage rings and a flared opening at the top.
  const N = phone ? 220 : 340, RINGS = 17;
  const path = new THREE.CatmullRomCurve3([MOUTH, new THREE.Vector3(0.03, 6.8, 0.05), new THREE.Vector3(-0.02, 5.7, 0.02), FORK]);
  const pts = path.getPoints(N);
  tube(pts, pts.map((_, i) => {
    const k = i / N, ring = Math.pow(0.5 + 0.5 * Math.cos(k * RINGS * Math.PI * 2), 0.45);
    return 0.235 + 0.04 * ring + 0.1 * Math.exp(-k * 26) + 0.02 * k;
  }), pts.map((_, i) => (3.7 * i) / N - 3.7), 48);
  for (const side of [1, -1]) {
    const goals: THREE.Vector3[] = [];
    const n = phone ? 260 : 520;
    for (let i = 0; i < n; i++) goals.push(lungPoint(side, 0.06 + 0.88 * rnd(), rnd() * Math.PI * 2, 0.9 * Math.sqrt(rnd()) * 0.98, new THREE.Vector3()));
    grow(FORK, new THREE.Vector3(side * 0.75, -0.66, 0).normalize(), 0.235, goals, 0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aFar", new THREE.Float32BufferAttribute(far, 1));
  g.setIndex(idx);
  return { geometry: g, tips };
}

/** A person in a thobe, there to show how big the lungs are. Built from stacked oval rings. */
export function visitor() {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], M = 40;
  function loft(rows: [number, number, number, number, number][], color: string, folds = 0) {
    const c = new THREE.Color(color), first = pos.length / 3;
    rows.forEach(([y, rx, rz, x, z]) => {
      for (let i = 0; i < M; i++) {
        const a = (i / M) * Math.PI * 2, f = 1 + folds * Math.max(0, 1 - y / 1.1) * (Math.sin(a * 5 + 1) * 0.6 + Math.sin(a * 9) * 0.4);
        pos.push(x + Math.cos(a) * rx * f, y, z + Math.sin(a) * rz * f);
        col.push(c.r, c.g, c.b);
      }
    });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < M; i++) {
      const a = first + j * M + i, b = first + j * M + ((i + 1) % M);
      idx.push(a, a + M, b, b, a + M, b + M);
    }
  }
  const spline = (keys: [number, number, number, number, number][], n: number) => {
    const out: [number, number, number, number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const f = (i / n) * (keys.length - 1), k = Math.min(keys.length - 2, Math.floor(f)), t = f - k;
      const at = (q: number) => keys[Math.min(keys.length - 1, Math.max(0, q))];
      out.push(keys[0].map((_, c) => {
        const [p0, p1, p2, p3] = [at(k - 1)[c], at(k)[c], at(k + 1)[c], at(k + 2)[c]];
        return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
      }) as [number, number, number, number, number]);
    }
    return out;
  };
  loft(spline([[0.02, 0.235, 0.2, 0, 0.02], [0.4, 0.205, 0.17, 0, 0.01], [0.85, 0.185, 0.145, 0, 0], [1.1, 0.19, 0.135, 0, 0], [1.33, 0.225, 0.125, 0, 0], [1.44, 0.19, 0.105, 0, 0], [1.5, 0.07, 0.07, 0, 0]], 46), "#e9e6dd", 0.07);
  for (const s of [1, -1]) {
    loft(spline([[0.68, 0.05, 0.055, s * 0.222, -0.05], [0.95, 0.056, 0.062, s * 0.232, -0.01], [1.2, 0.062, 0.07, s * 0.212, 0], [1.38, 0.066, 0.072, s * 0.17, 0], [1.43, 0.02, 0.03, s * 0.15, 0]], 24), "#e4e0d6");
    loft(spline([[0.56, 0.012, 0.015, s * 0.216, -0.07], [0.6, 0.03, 0.04, s * 0.22, -0.065], [0.7, 0.03, 0.036, s * 0.222, -0.05]], 10), "#8a5a3a");
  }
  // Head cloth and the black cord that holds it.
  loft(spline([[1.2, 0.2, 0.07, 0, 0.1], [1.36, 0.19, 0.1, 0, 0.06], [1.5, 0.135, 0.125, 0, 0.02], [1.62, 0.108, 0.13, 0, 0], [1.72, 0.092, 0.112, 0, 0], [1.765, 0.05, 0.06, 0, 0], [1.775, 0.002, 0.002, 0, 0]], 40), "#f3f0ea", 0);
  loft([[1.675, 0.104, 0.124, 0, 0], [1.68, 0.114, 0.134, 0, 0], [1.7, 0.113, 0.133, 0, 0], [1.71, 0.098, 0.118, 0, 0]], "#15120f");
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
