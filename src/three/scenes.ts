/**
 * RAINLIFE MEDIA 3D motion graphics (three.js). Loaded lazily by ThreeStage.
 *
 *  beams     events  — stage light cones sweeping over a crowd
 *  monolith  brand   — sculptural forms orbiting a dark metal slab
 *  lens      photo   — lens stack: rings, glass element, breathing aperture
 *  growth    digital — data bars rising in waves + a climbing signal line
 *  ip        IPs     — the IP's own logo on a floating disc inside orbit rings,
 *                      a particle vortex, sweeping beams and floor pulses in its colours
 *
 * Every scene accepts a `variant` (0..3) that changes angle, palette emphasis
 * and rhythm, so the Work grid never shows the same frame twice.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export type SceneKind = "beams" | "monolith" | "lens" | "growth" | "ip";
/** extra per-scene input (the ip scene takes its logo URL and two brand tones) */
export type SceneOpts = { logo?: string; tones?: [string, string] };
export type Pointer = { x: number; y: number };
export type SceneApi = {
  /** t = seconds, drive = optional 0..1 signal from scroll */
  update: (t: number, dt: number, pointer: Pointer, drive: number) => void;
};
type Ctx = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  variant: number;
  opts: SceneOpts;
};

const LIME = new THREE.Color("#B9F36A");
const PAPER = new THREE.Color("#F5F4EF");
const INK = new THREE.Color("#080808");

/* ------------------------------------------------------------------ helpers */

// one studio environment per renderer, shared by every scene that uses it
const envCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
function envMap(renderer: THREE.WebGLRenderer) {
  let tex = envCache.get(renderer);
  if (!tex) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    tex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    tex.userData.shared = true;
    pmrem.dispose();
    envCache.set(renderer, tex);
  }
  return tex;
}

/** gentle camera parallax toward the pointer around a fixed target */
function parallax(
  camera: THREE.PerspectiveCamera,
  base: THREE.Vector3,
  target: THREE.Vector3,
  p: Pointer,
  k = 0.6,
) {
  camera.position.x += (base.x + p.x * k - camera.position.x) * 0.05;
  camera.position.y += (base.y + p.y * k * 0.6 - camera.position.y) * 0.05;
  camera.position.z += (base.z - camera.position.z) * 0.05;
  camera.lookAt(target);
}

/* -------------------------------------------------------------------- beams */

function beams({ scene, camera, variant }: Ctx): SceneApi {
  const angles = [
    [0, 1.6, 9],
    [-4, 2.4, 8],
    [4, 1.2, 8.5],
    [0, 4.5, 7.5],
  ];
  const [cx, cy, cz] = angles[variant % 4];
  camera.position.set(cx, cy, cz);
  const base = camera.position.clone();
  const target = new THREE.Vector3(0, 1.8, 0);
  scene.fog = new THREE.FogExp2(INK.getHex(), 0.06);

  scene.add(new THREE.AmbientLight(0xffffff, 0.08));

  // crowd silhouettes: bodies + heads + some raised arms
  const COUNT = 260;
  const bodyGeo = new THREE.CapsuleGeometry(0.16, 0.6, 4, 8);
  const headGeo = new THREE.SphereGeometry(0.14, 10, 10);
  const armGeo = new THREE.CapsuleGeometry(0.045, 0.5, 3, 6);
  const crowdMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0b,
    roughness: 0.6,
    metalness: 0.2,
  });
  const bodies = new THREE.InstancedMesh(bodyGeo, crowdMat, COUNT);
  const heads = new THREE.InstancedMesh(headGeo, crowdMat, COUNT);
  const arms = new THREE.InstancedMesh(armGeo, crowdMat, COUNT);
  const people: { x: number; z: number; ph: number; arm: boolean }[] = [];
  for (let i = 0; i < COUNT; i++) {
    people.push({
      x: (Math.random() - 0.5) * 14,
      z: Math.random() * 7 - 1,
      ph: Math.random() * 6.28,
      arm: Math.random() < 0.35,
    });
  }
  scene.add(bodies, heads, arms);

  // stage + light rig
  const stage = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.3, 2.5),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 }),
  );
  stage.position.set(0, 0.15, -3.5);
  scene.add(stage);
  const truss = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.08, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x222222 }),
  );
  truss.position.set(0, 6, -3);
  scene.add(truss);

  const coneMat = (c: THREE.Color) =>
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: c }, uI: { value: 1 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uI; varying vec2 vUv;
        void main(){ float a = pow(max(vUv.y, 0.0), 1.6) * 0.22 * uI; gl_FragColor = vec4(uColor, a); }`,
    });
  const rig: {
    pivot: THREE.Group;
    light: THREE.PointLight;
    speed: number;
    ph: number;
    mat: THREE.ShaderMaterial;
  }[] = [];
  const xs = [-4.5, -1.5, 1.5, 4.5];
  xs.forEach((x, i) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 6, -3);
    const color = (i + variant) % 3 === 0 ? PAPER.clone() : LIME.clone();
    const mat = coneMat(color);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.6, 9, 32, 1, true),
      mat,
    );
    cone.position.y = -4.5;
    pivot.add(cone);
    scene.add(pivot);
    const light = new THREE.PointLight(color, 14, 9, 1.6);
    scene.add(light);
    rig.push({ pivot, light, speed: 0.5 + i * 0.13, ph: i * 1.7, mat });
  });

  // haze
  const hazeN = 500;
  const hp = new Float32Array(hazeN * 3);
  for (let i = 0; i < hazeN; i++) {
    hp[i * 3] = (Math.random() - 0.5) * 14;
    hp[i * 3 + 1] = Math.random() * 6;
    hp[i * 3 + 2] = (Math.random() - 0.5) * 8;
  }
  const hazeGeo = new THREE.BufferGeometry();
  hazeGeo.setAttribute("position", new THREE.BufferAttribute(hp, 3));
  const haze = new THREE.Points(
    hazeGeo,
    new THREE.PointsMaterial({
      color: PAPER,
      size: 0.03,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
  );
  scene.add(haze);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3(1, 1, 1);
  const v = new THREE.Vector3();

  return {
    update(t, _dt, p) {
      people.forEach((pp, i) => {
        const bob = Math.max(0, Math.sin(t * 4 + pp.ph)) * 0.08;
        v.set(pp.x, 0.55 + bob, pp.z);
        m.compose(v, q.identity(), s);
        bodies.setMatrixAt(i, m);
        v.set(pp.x, 1.25 + bob, pp.z);
        m.compose(v, q.identity(), s);
        heads.setMatrixAt(i, m);
        if (pp.arm) {
          e.set(0, 0, Math.sin(t * 3 + pp.ph) * 0.35 + 0.2);
          q.setFromEuler(e);
          v.set(pp.x + 0.18, 1.45 + bob, pp.z);
          m.compose(v, q, s);
        } else {
          m.makeScale(0, 0, 0);
        }
        arms.setMatrixAt(i, m);
      });
      bodies.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
      arms.instanceMatrix.needsUpdate = true;

      rig.forEach((r) => {
        const sw = Math.sin(t * r.speed + r.ph) * 0.55;
        const tilt = Math.cos(t * r.speed * 0.7 + r.ph) * 0.25;
        r.pivot.rotation.set(tilt, 0, sw);
        // where the beam hits the floor
        r.light.position.set(
          r.pivot.position.x + Math.sin(sw) * 5.5,
          0.6,
          r.pivot.position.z + Math.sin(tilt) * 5.5 + 2,
        );
        r.mat.uniforms.uI.value = 0.75 + Math.sin(t * 2.3 + r.ph) * 0.25;
      });
      haze.rotation.y = t * 0.02;
      parallax(camera, base, target, p, 0.9);
    },
  };
}

/* ----------------------------------------------------------------- monolith */

function monolith({ scene, camera, renderer, variant }: Ctx): SceneApi {
  scene.environment = envMap(renderer);
  camera.position.set(
    variant % 2 ? 3.2 : -0.6,
    0.6 + (variant > 1 ? 1.2 : 0),
    6.2,
  );
  const base = camera.position.clone();
  const target = new THREE.Vector3(0, 0, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.15));
  const rim = new THREE.PointLight(LIME, 40, 12);
  rim.position.set(-2.5, 1.5, -2);
  scene.add(rim);
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(3, 4, 5);
  scene.add(key);

  const metal = new THREE.MeshStandardMaterial({
    color: 0x151515,
    metalness: 0.95,
    roughness: 0.22,
    envMapIntensity: 0.9,
  });
  const hero =
    variant % 2
      ? new THREE.Mesh(
          new THREE.TorusKnotGeometry(0.9, 0.28, 220, 32, 2, 3),
          metal,
        )
      : new THREE.Mesh(new RoundedBoxGeometry(1.3, 2.8, 0.45, 6, 0.12), metal);
  scene.add(hero);

  const limeMat = new THREE.MeshStandardMaterial({
    color: LIME,
    emissive: LIME,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const paperMat = new THREE.MeshStandardMaterial({
    color: PAPER,
    roughness: 0.5,
    metalness: 0.1,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transmission: 1,
    roughness: 0.05,
    thickness: 0.6,
    ior: 1.45,
  });
  const orbiters = [
    new THREE.Mesh(new THREE.SphereGeometry(0.32, 48, 48), limeMat),
    new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.1, 24, 64), paperMat),
    new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 48), glass),
    new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), limeMat),
    new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.4, 0.4, 4, 0.06), glass),
  ];
  orbiters.forEach((o) => scene.add(o));

  return {
    update(t, _dt, p) {
      hero.rotation.y = t * 0.3;
      hero.rotation.x = Math.sin(t * 0.5) * 0.15;
      hero.position.y = Math.sin(t * 0.8) * 0.08;
      orbiters.forEach((o, i) => {
        const a = t * (0.35 + i * 0.05) + (i / orbiters.length) * Math.PI * 2;
        const r = 1.9 + (i % 2) * 0.45;
        o.position.set(
          Math.cos(a) * r,
          Math.sin(t * 0.9 + i) * 0.7,
          Math.sin(a) * r * 0.6,
        );
        o.rotation.set(t * 0.6 + i, t * 0.4, 0);
      });
      rim.intensity = 30 + Math.sin(t * 1.4) * 12;
      parallax(camera, base, target, p, 0.7);
    },
  };
}

/* --------------------------------------------------------------------- lens */

function lens({ scene, camera, renderer, variant }: Ctx): SceneApi {
  scene.environment = envMap(renderer);
  const views = [
    [0, 0, 6],
    [3.8, 1.2, 4.4],
    [-3.2, -1, 4.8],
    [0.8, 2.6, 5],
  ];
  const [vx, vy, vz] = views[variant % 4];
  camera.position.set(vx, vy, vz);
  const base = camera.position.clone();
  const target = new THREE.Vector3(0, 0, -0.6);

  scene.add(new THREE.AmbientLight(0xffffff, 0.12));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(3, 3, 4);
  scene.add(key);
  const rimL = new THREE.PointLight(LIME, 30, 10);
  rimL.position.set(-2, 2, 1);
  scene.add(rimL);

  const group = new THREE.Group();
  scene.add(group);
  const barrel = new THREE.MeshStandardMaterial({
    color: 0x121212,
    metalness: 0.9,
    roughness: 0.3,
  });
  const limeRing = new THREE.MeshStandardMaterial({
    color: LIME,
    emissive: LIME,
    emissiveIntensity: 0.6,
  });
  for (let i = 0; i < 7; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(
        1.25 + (i % 3) * 0.08,
        0.06 + (i === 2 ? 0.03 : 0),
        24,
        96,
      ),
      i === 2 ? limeRing : barrel,
    );
    ring.position.z = -i * 0.28;
    group.add(ring);
  }
  // lens glass elements
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transmission: 1,
    roughness: 0.02,
    thickness: 0.5,
    ior: 1.5,
    iridescence: 0.6,
    iridescenceIOR: 1.3,
  });
  for (let i = 0; i < 3; i++) {
    const el = new THREE.Mesh(new THREE.SphereGeometry(1.15, 64, 32), glass);
    el.scale.set(1, 1, 0.16);
    el.position.z = -0.2 - i * 0.6;
    group.add(el);
  }
  // aperture blades
  const blades: THREE.Mesh[] = [];
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0);
  bladeShape.quadraticCurveTo(0.6, 0.15, 1.1, 0);
  bladeShape.lineTo(0.9, 0.55);
  bladeShape.quadraticCurveTo(0.4, 0.5, 0, 0);
  const bladeGeo = new THREE.ShapeGeometry(bladeShape, 12);
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x0c0c0c,
    metalness: 0.6,
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const aperture = new THREE.Group();
  aperture.position.z = -1.05;
  for (let i = 0; i < 7; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.z = (i / 7) * Math.PI * 2;
    const b = new THREE.Mesh(bladeGeo, bladeMat);
    pivot.add(b);
    aperture.add(pivot);
    blades.push(b);
  }
  group.add(aperture);
  // sensor glow
  const sensor = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.6),
    new THREE.MeshBasicMaterial({
      color: LIME,
      transparent: true,
      opacity: 0.25,
    }),
  );
  sensor.position.z = -2.2;
  group.add(sensor);

  return {
    update(t, _dt, p) {
      const open = 0.5 + Math.sin(t * 0.9) * 0.5; // breathing aperture
      blades.forEach((b) => {
        b.position.set(0.25 + open * 0.55, 0, 0);
        b.rotation.z = 0.9 - open * 0.6;
      });
      aperture.rotation.z = t * 0.2;
      group.rotation.y = Math.sin(t * 0.3) * 0.25;
      group.rotation.x = Math.cos(t * 0.25) * 0.12;
      (sensor.material as THREE.MeshBasicMaterial).opacity = 0.15 + open * 0.25;
      parallax(camera, base, target, p, 0.6);
    },
  };
}

/* ------------------------------------------------------------------- growth */

function growth({ scene, camera, variant }: Ctx): SceneApi {
  const views = [
    [7, 6, 7],
    [-7, 5, 7.5],
    [0, 9, 8],
    [8.5, 3.2, 3],
  ];
  const [vx, vy, vz] = views[variant % 4];
  camera.position.set(vx, vy, vz);
  const base = camera.position.clone();
  const target = new THREE.Vector3(0, 1.2, 0);
  scene.fog = new THREE.Fog(INK.getHex(), 10, 24);

  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(4, 8, 3);
  scene.add(key);
  const rimL = new THREE.PointLight(LIME, 25, 14);
  rimL.position.set(-3, 3, -3);
  scene.add(rimL);

  const G = 11;
  const gap = 0.62;
  const bars = new THREE.InstancedMesh(
    new RoundedBoxGeometry(0.46, 1, 0.46, 2, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.2,
    }),
    G * G,
  );
  scene.add(bars);
  const col = new THREE.Color();
  const BASE = INK.clone().lerp(new THREE.Color(0x2a2a2a), 0.6);
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const q = new THREE.Quaternion();

  // the "signal" line climbing over the bars
  const pts = Array.from(
    { length: 9 },
    (_, i) =>
      new THREE.Vector3(
        -3.2 + i * 0.8,
        0.8 + Math.pow(i / 8, 1.6) * 3.6,
        2.4 - i * 0.5,
      ),
  );
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 160, 0.04, 8),
    new THREE.MeshBasicMaterial({ color: LIME }),
  );
  tube.geometry.setDrawRange(0, 0);
  scene.add(tube);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 24, 24),
    new THREE.MeshBasicMaterial({ color: LIME }),
  );
  scene.add(head);
  const total = tube.geometry.index ? tube.geometry.index.count : 0;

  return {
    update(t, _dt, p) {
      let k = 0;
      for (let i = 0; i < G; i++)
        for (let j = 0; j < G; j++) {
          const x = (i - (G - 1) / 2) * gap;
          const z = (j - (G - 1) / 2) * gap;
          const d = Math.hypot(x, z);
          const h =
            0.3 +
            (Math.sin(t * 1.4 - d * 1.2 + variant) * 0.5 + 0.5) *
              (2.6 - d * 0.35) +
            Math.max(0, (x + z) * 0.25);
          const hh = Math.max(0.1, h);
          v.set(x, hh / 2, z);
          s.set(1, hh, 1);
          m.compose(v, q, s);
          bars.setMatrixAt(k, m);
          const tt = Math.min(1, hh / 3.2);
          col.copy(BASE).lerp(LIME, tt * tt);
          bars.setColorAt(k, col);
          k++;
        }
      bars.instanceMatrix.needsUpdate = true;
      if (bars.instanceColor) bars.instanceColor.needsUpdate = true;

      const prog = (t * 0.18) % 1.25;
      const draw = Math.min(1, prog);
      tube.geometry.setDrawRange(0, Math.floor(total * draw));
      head.position.copy(curve.getPointAt(Math.min(0.999, draw)));
      head.visible = prog < 1.15;
      parallax(camera, base, target, p, 1);
    },
  };
}

/* ----------------------------------------------------------------------- ip */

function ip({ scene, camera, opts }: Ctx): SceneApi {
  const [toneA, toneB] = (opts.tones ?? ["#B9F36A", "#F5F4EF"]).map(
    (c) => new THREE.Color(c),
  );
  camera.position.set(0, 0.9, 9);
  const base = camera.position.clone();
  const target = new THREE.Vector3(0, 0.6, 0);
  scene.fog = new THREE.FogExp2(INK.getHex(), 0.045);
  const add = (m: THREE.Material) =>
    Object.assign(m, {
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });

  // the logo: a flat disc facing the camera, the supplied image shown as is (round badge → circle UVs)
  const hero = new THREE.Group();
  hero.position.y = 0.9;
  scene.add(hero);
  const discMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
    transparent: true,
    opacity: 0,
  });
  if (opts.logo) {
    new THREE.TextureLoader().load(opts.logo, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      discMat.map = tex;
      discMat.needsUpdate = true;
    });
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.25, 96), discMat);
  hero.add(disc);
  // halo + rim behind the badge
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 64),
    add(
      new THREE.ShaderMaterial({
        uniforms: {
          cA: { value: toneA },
          cB: { value: LIME },
          t: { value: 0 },
        },
        vertexShader:
          "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `
          uniform vec3 cA; uniform vec3 cB; uniform float t; varying vec2 vUv;
          void main(){
            float d = length(vUv - 0.5) * 2.0;
            float a = atan(vUv.y - 0.5, vUv.x - 0.5);
            float glow = smoothstep(1.0, 0.45, d) * 0.55;
            float rays = pow(0.5 + 0.5 * sin(a * 9.0 + t * 0.8), 6.0) * smoothstep(1.0, 0.5, d) * 0.35;
            vec3 col = mix(cA, cB, 0.5 + 0.5 * sin(t * 0.5 + d * 3.0));
            gl_FragColor = vec4(col * (glow + rays), 1.0);
          }`,
      }),
    ),
  );
  halo.position.z = -0.05;
  hero.add(halo);
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(1.27, 1.34, 96),
    new THREE.MeshBasicMaterial({ color: LIME, toneMapped: false }),
  );
  hero.add(rim);

  // orbit rings, tilted, each with a bright "satellite"
  const rings: { g: THREE.Group; speed: number }[] = [];
  [
    { r: 2.0, tilt: [1.15, 0.2], c: LIME, speed: 0.5 },
    { r: 2.45, tilt: [1.35, -0.5], c: toneA, speed: -0.35 },
    { r: 2.9, tilt: [1.0, 0.7], c: toneB, speed: 0.25 },
  ].forEach(({ r, tilt, c, speed }) => {
    const g = new THREE.Group();
    g.rotation.set(tilt[0], tilt[1], 0);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.008, 6, 160),
      add(
        new THREE.MeshBasicMaterial({
          color: c,
          opacity: 0.7,
          toneMapped: false,
        }),
      ),
    );
    const sat = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 12, 12),
      new THREE.MeshBasicMaterial({ color: c, toneMapped: false }),
    );
    sat.position.x = r;
    const satGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 12),
      add(new THREE.MeshBasicMaterial({ color: c, opacity: 0.25 })),
    );
    sat.add(satGlow);
    g.add(ring, sat);
    hero.add(g);
    rings.push({ g, speed });
  });

  // particle vortex in the IP's colours
  const N = 1400;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const seeds: { r: number; a: number; y: number; s: number }[] = [];
  const palette = [toneA, toneB, LIME, PAPER];
  for (let i = 0; i < N; i++) {
    const r = 1.6 + Math.pow(Math.random(), 0.7) * 5;
    seeds.push({
      r,
      a: Math.random() * Math.PI * 2,
      y: (Math.random() - 0.5) * 4.5,
      s: (0.15 + Math.random() * 0.35) / Math.sqrt(r),
    });
    const c = palette[i % palette.length];
    col.set([c.r, c.g, c.b], i * 3);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(
    pGeo,
    add(
      new THREE.PointsMaterial({
        size: 0.045,
        vertexColors: true,
        opacity: 0.85,
        sizeAttenuation: true,
      }),
    ),
  );
  points.position.y = 0.9;
  scene.add(points);

  // floor: dark mirror-ish disc with grid lines and expanding pulse rings
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(14, 64),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t: { value: 0 }, cA: { value: toneA }, cL: { value: LIME } },
      vertexShader:
        "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: `
        uniform float t; uniform vec3 cA; uniform vec3 cL; varying vec2 vP;
        void main(){
          float d = length(vP);
          vec2 g = abs(fract(vP * 1.0) - 0.5);
          float grid = (1.0 - smoothstep(0.0, 0.03, min(g.x, g.y))) * 0.12;
          float pulse = 0.0;
          for (int i = 0; i < 3; i++) {
            float r = mod(t * 1.6 + float(i) * 4.0, 12.0);
            pulse += smoothstep(0.12, 0.0, abs(d - r)) * (1.0 - r / 12.0);
          }
          float fade = smoothstep(13.0, 2.0, d);
          vec3 c = cL * grid + mix(cL, cA, 0.5) * pulse * 0.8;
          gl_FragColor = vec4(c, (grid + pulse * 0.8) * fade);
        }`,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.6;
  scene.add(floor);

  // sweeping light beams from above
  const beamGeo = new THREE.ConeGeometry(1.1, 9, 32, 1, true);
  beamGeo.translate(0, -4.5, 0);
  const beamsGrp: THREE.Mesh[] = [];
  [-3.2, 3.2, -1.2, 1.2].forEach((x, i) => {
    const m = new THREE.Mesh(
      beamGeo,
      add(
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { c: { value: i % 2 ? toneA : LIME } },
          vertexShader:
            "varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
          fragmentShader:
            "uniform vec3 c; varying float vY; void main(){ float a = smoothstep(-9.0, 0.0, vY) * 0.16; gl_FragColor = vec4(c * a, 1.0); }",
        }),
      ),
    );
    m.position.set(x, 6.5, -2.5);
    scene.add(m);
    beamsGrp.push(m);
  });

  let fadeIn = 0;
  return {
    update(t, dt, p, drive) {
      if (discMat.map) fadeIn = Math.min(1, fadeIn + dt * 1.5);
      discMat.opacity = fadeIn;
      hero.position.y = 0.9 + Math.sin(t * 0.9) * 0.12;
      // the badge only leans a few degrees toward the pointer: it stays face-on and legible
      hero.rotation.y += (p.x * 0.12 - hero.rotation.y) * 0.05;
      hero.rotation.x += (-p.y * 0.08 - hero.rotation.x) * 0.05;
      (halo.material as THREE.ShaderMaterial).uniforms.t.value = t;
      (floor.material as THREE.ShaderMaterial).uniforms.t.value = t;
      rings.forEach((r, i) => (r.g.rotation.z = t * r.speed + i));
      const spin = 1 + drive * 2;
      for (let i = 0; i < N; i++) {
        const sd = seeds[i];
        const a = sd.a + t * sd.s * spin;
        pos[i * 3] = Math.cos(a) * sd.r;
        pos[i * 3 + 1] = sd.y + Math.sin(t * 0.6 + sd.a * 3) * 0.15;
        pos[i * 3 + 2] = Math.sin(a) * sd.r * 0.55 - 0.5;
      }
      pGeo.attributes.position.needsUpdate = true;
      beamsGrp.forEach((b, i) => {
        b.rotation.z = Math.sin(t * 0.5 + i * 1.7) * 0.45;
        b.rotation.x = Math.cos(t * 0.4 + i) * 0.2;
      });
      parallax(camera, base, target, p, 0.9);
    },
  };
}

export const SCENES: Record<SceneKind, (ctx: Ctx) => SceneApi> = {
  beams,
  monolith,
  lens,
  growth,
  ip,
};

/** Free every GPU resource the scene holds. */
export function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
  });
  if (scene.environment && !scene.environment.userData.shared) scene.environment.dispose();
}

export { THREE };
