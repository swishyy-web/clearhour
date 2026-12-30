import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

type V3 = [number, number, number];
const v = (a: V3) => new THREE.Vector3(...a);

/** The delivery rider and scooter, modelled in code. Faces +x, wheels on y = 0. */
export function makeRider() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const wheels: THREE.Object3D[] = [];
  const mat = (color: string, roughness = 0.5, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, ...extra });
  const paint = { clearcoat: 1, clearcoatRoughness: 0.12 };
  const M = {
    shell: mat("#f3f1ea", 0.35, paint),
    blue: mat("#1f4fd8", 0.45, { clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    dark: mat("#14181d", 0.6),
    tyre: mat("#0d0f12", 0.9),
    metal: mat("#c3c9cf", 0.25, { metalness: 1 }),
    jacket: mat("#1f4fd8", 0.85),
    stripe: mat("#ffffff", 0.4),
    trousers: mat("#263241", 0.9),
    skin: mat("#a86f4c", 0.7),
    helmet: mat("#ffffff", 0.25, paint),
    visor: mat("#0b1420", 0.08, { clearcoat: 1 }),
    lamp: new THREE.MeshStandardMaterial({ color: "#fff6dc", emissive: "#ffe6ae", emissiveIntensity: 0.6 }),
    tail: new THREE.MeshStandardMaterial({ color: "#8f1010", emissive: "#ff2a1c", emissiveIntensity: 0.8 }),
  };
  const add = (g: THREE.BufferGeometry, m: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], parent: THREE.Object3D = body) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...p);
    mesh.rotation.set(...r);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 5, r);
  /** Side profile drawn in x and y, given thickness across z with soft edges. */
  const slab = (draw: (s: THREE.Shape) => void, width: number, bevel: number) => {
    const s = new THREE.Shape();
    draw(s);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 6, curveSegments: 20,
    });
    g.translate(0, 0, -(width - bevel * 2) / 2);
    return g;
  };
  const tube = (points: V3[], r: number, m: THREE.Material, parent: THREE.Object3D = body) =>
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(v)), 24, r, 12), m, [0, 0, 0], [0, 0, 0], parent);
  const limb = (a: V3, b: V3, ra: number, rb: number, m: THREE.Material) => {
    const A = v(a), B = v(b), d = B.clone().sub(A);
    const mesh = add(new THREE.CylinderGeometry(rb, ra, d.length(), 20), m);
    mesh.position.copy(A).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    add(new THREE.SphereGeometry(ra, 20, 14), m, a);
    add(new THREE.SphereGeometry(rb, 20, 14), m, b);
  };

  // wheels
  for (const x of [0.66, -0.6]) {
    const w = new THREE.Group();
    w.position.set(x, 0.24, 0);
    add(new THREE.TorusGeometry(0.175, 0.068, 18, 40), M.tyre, [0, 0, 0], [0, 0, 0], w);
    add(new THREE.CylinderGeometry(0.13, 0.13, 0.07, 28), M.metal, [0, 0, 0], [Math.PI / 2, 0, 0], w);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.08, 10), M.dark, [Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0], [Math.PI / 2, 0, 0], w);
    }
    body.add(w);
    wheels.push(w);
  }

  // rear shell, floor, front shield
  add(slab((s) => {
    s.moveTo(-0.9, 0.52);
    s.bezierCurveTo(-0.86, 0.72, -0.6, 0.78, -0.3, 0.74);
    s.bezierCurveTo(-0.14, 0.72, -0.1, 0.62, -0.1, 0.34);
    s.lineTo(-0.3, 0.32);
    s.bezierCurveTo(-0.36, 0.56, -0.74, 0.6, -0.84, 0.44);
    s.closePath();
  }, 0.36, 0.06), M.shell);
  add(box(0.5, 0.07, 0.34, 0.03), M.dark, [0.1, 0.3, 0]);
  add(box(0.5, 0.05, 0.37, 0.02), M.shell, [0.1, 0.26, 0]);
  add(slab((s) => {
    s.moveTo(0.3, 0.27);
    s.bezierCurveTo(0.42, 0.3, 0.44, 0.5, 0.4, 0.95);
    s.lineTo(0.48, 0.97);
    s.bezierCurveTo(0.58, 0.62, 0.56, 0.4, 0.42, 0.24);
    s.closePath();
  }, 0.42, 0.035), M.shell);
  add(slab((s) => {
    s.absarc(0.66, 0.24, 0.285, 0.15, Math.PI * 0.86, false);
    s.absarc(0.66, 0.24, 0.255, Math.PI * 0.86, 0.15, true);
  }, 0.17, 0.02), M.shell);
  add(box(0.03, 0.3, 0.1, 0.012), M.blue, [0.535, 0.66, 0], [0, 0, 0.14]);
  for (const z of [-0.075, 0.075]) limb([0.66, 0.24, z], [0.47, 0.78, z * 0.6], 0.02, 0.022, M.metal);
  add(box(0.62, 0.11, 0.3, 0.05), M.dark, [-0.4, 0.82, 0], [0, 0, 0.03]);
  tube([[-0.12, 0.2, 0.17], [-0.4, 0.18, 0.2], [-0.82, 0.27, 0.21]], 0.035, M.metal);
  limb([-0.56, 0.27, 0.22], [-0.86, 0.33, 0.22], 0.05, 0.055, M.dark);
  add(box(0.05, 0.07, 0.2, 0.02), M.tail, [-0.92, 0.6, 0]);

  // head and handlebar
  add(box(0.2, 0.19, 0.26, 0.08), M.shell, [0.44, 1.02, 0], [0, 0, 0.2]);
  add(new THREE.SphereGeometry(0.075, 24, 16), M.lamp, [0.51, 1.03, 0]).scale.set(0.6, 1, 1);
  tube([[0.28, 1.1, -0.34], [0.38, 1.09, -0.16], [0.4, 1.08, 0], [0.38, 1.09, 0.16], [0.28, 1.1, 0.34]], 0.016, M.metal);
  for (const z of [-0.33, 0.33]) {
    limb([0.33, 1.1, z * 0.85], [0.26, 1.1, z * 1.1], 0.024, 0.024, M.dark);
    tube([[0.36, 1.1, z * 0.75], [0.36, 1.2, z * 0.95], [0.35, 1.28, z * 1.05]], 0.008, M.metal);
    add(new THREE.SphereGeometry(0.055, 20, 14), M.dark, [0.35, 1.31, z * 1.08]).scale.set(0.35, 0.8, 1.2);
  }

  // delivery box, with the app's clock on both sides
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1f4fd8";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = g.fillStyle = "#fff";
  g.lineWidth = 17;
  g.lineCap = "round";
  g.beginPath();
  g.arc(128, 128, 70, 0, Math.PI * 2);
  g.moveTo(128, 84);
  g.lineTo(128, 128);
  g.lineTo(160, 148);
  g.stroke();
  const logo = new THREE.CanvasTexture(c);
  logo.colorSpace = THREE.SRGBColorSpace;
  logo.anisotropy = 8;
  add(box(0.52, 0.5, 0.5, 0.045), M.blue, [-0.78, 1.16, 0]);
  add(box(0.54, 0.035, 0.52, 0.015), M.stripe, [-0.78, 1.33, 0]);
  const face = mat("#ffffff", 0.5, { map: logo });
  add(new THREE.PlaneGeometry(0.34, 0.34), face, [-0.78, 1.11, 0.2515]);
  add(new THREE.PlaneGeometry(0.34, 0.34), face, [-0.78, 1.11, -0.2515], [0, Math.PI, 0]);
  add(new THREE.PlaneGeometry(0.34, 0.34), face, [-1.0415, 1.11, 0], [0, -Math.PI / 2, 0]);
  add(box(0.4, 0.03, 0.3, 0.01), M.metal, [-0.76, 0.9, 0]);

  // rider
  for (const s of [-1, 1]) {
    limb([-0.32, 0.94, 0.1 * s], [0.1, 0.84, 0.15 * s], 0.105, 0.078, M.trousers);
    limb([0.1, 0.84, 0.15 * s], [0.12, 0.44, 0.13 * s], 0.076, 0.052, M.trousers);
    add(box(0.27, 0.1, 0.11, 0.045), M.dark, [0.17, 0.385, 0.13 * s]);
    limb([-0.2, 1.42, 0.19 * s], [0.02, 1.16, 0.27 * s], 0.078, 0.058, M.jacket);
    limb([0.02, 1.16, 0.27 * s], [0.26, 1.13, 0.31 * s], 0.056, 0.042, M.jacket);
    add(new THREE.SphereGeometry(0.052, 18, 14), M.dark, [0.3, 1.13, 0.32 * s]);
  }
  const torso = add(new THREE.CapsuleGeometry(0.17, 0.32, 10, 28), M.jacket, [-0.27, 1.2, 0], [0, 0, -0.17]);
  torso.scale.set(0.82, 1, 1.12);
  const band = add(new THREE.CylinderGeometry(0.175, 0.175, 0.05, 32, 1, true), M.stripe, [-0.275, 1.17, 0], [0, 0, -0.17]);
  band.scale.set(0.83, 1, 1.13);
  add(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 18), M.skin, [-0.2, 1.51, 0], [0, 0, -0.25]);

  const head = new THREE.Group();
  head.position.set(-0.15, 1.67, 0);
  body.add(head);
  add(new THREE.SphereGeometry(0.108, 28, 20), M.skin, [0.02, -0.02, 0], [0, 0, 0], head).scale.set(1, 1.12, 0.88);
  add(new THREE.SphereGeometry(0.155, 36, 26, 0, Math.PI * 2, 0, Math.PI * 0.56), M.helmet, [-0.01, 0.02, 0], [0, 0, 0.12], head).scale.set(1.08, 1, 0.94);
  add(new THREE.SphereGeometry(0.16, 30, 12, Math.PI * 0.54, Math.PI * 0.92, Math.PI * 0.37, Math.PI * 0.17), M.visor, [0, 0.02, 0], [0, 0, 0], head).scale.set(1.1, 1.02, 0.95);
  add(new THREE.SphereGeometry(0.02, 14, 10), M.skin, [0.128, -0.035, 0], [0, 0, 0], head).scale.set(1.1, 1.5, 0.9);
  for (const z of [-0.093, 0.093]) add(new THREE.SphereGeometry(0.024, 14, 10), M.skin, [0.0, -0.03, z], [0, 0, 0], head).scale.set(0.8, 1.3, 0.5);
  tube([[0.0, 0.0, 0.112], [0.02, -0.09, 0.09], [0.05, -0.142, 0], [0.02, -0.09, -0.09], [0.0, 0.0, -0.112]], 0.007, M.dark, head);
  add(new THREE.TorusGeometry(0.152, 0.011, 10, 40), M.blue, [-0.012, 0.0, 0], [Math.PI / 2, -0.12, 0], head).scale.set(1.08, 0.95, 1);

  return {
    group,
    /** Where air is drawn in, in world space at rest. */
    mouth: new THREE.Vector3(0, 1.6, 0),
    update(t: number, travel: number, motion: number, night: number) {
      for (const w of wheels) w.rotation.z = -travel / 0.24;
      body.position.y = Math.sin(t * 9) * 0.006 * motion;
      body.rotation.x = Math.sin(t * 0.7) * 0.022 * motion;
      body.rotation.z = Math.sin(t * 1.9) * 0.005 * motion;
      head.rotation.y = Math.sin(t * 0.45) * 0.16 * motion;
      M.lamp.emissiveIntensity = 0.6 + night * 5;
      M.tail.emissiveIntensity = 0.6 + night * 3;
    },
  };
}
