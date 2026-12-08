import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { isTouch, prefersReducedMotion } from "../lib/gsap";
import { readBeat } from "../lib/soundtrack";
import { whenSite } from "../lib/venue";
import type { SceneApi, SceneKind, SceneOpts } from "../three/scenes";

/**
 * All 3D tiles on the page share ONE WebGL renderer (one GPU context). Each tile keeps its
 * own scene and a plain 2D canvas; every frame the shared renderer draws a tile's scene
 * into a corner of its own canvas and the pixels are copied across (a fast GPU copy).
 *
 * Why: a context per tile meant building a new one (shaders, environment map) every time
 * a tile scrolled back into view, which stuttered the scroll, and the builds waited for
 * scrolling to stop, so tiles stayed blank. Now a scene is built once, the first time it
 * comes near, and simply stops drawing while it's off screen.
 */
type Mod = typeof import("../three/scenes");
type Stage = {
  scene: import("three").Scene;
  camera: import("three").PerspectiveCamera;
  api: SceneApi;
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  el: HTMLElement;
  t0: number;
  time: number;
  pointer: { x: number; y: number };
  target: { x: number; y: number };
  drive?: MutableRefObject<number>;
  visible: () => boolean;
  w: number;
  h: number;
};

let shared: { mod: Mod; renderer: import("three").WebGLRenderer } | null = null;
const stages = new Set<Stage>();
let raf = 0;
let frameNo = 0;
let last = 0;
const touch = typeof window !== "undefined" && isTouch();
const DPR_CAP = () => Math.min(window.devicePixelRatio || 1, touch ? 1 : 1.25);

async function getShared() {
  if (shared) return shared;
  const mod = await import("../three/scenes");
  if (shared) return shared;
  const { THREE } = mod;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setPixelRatio(1); // sizes below are already in device pixels
  renderer.setClearColor(0x000000, 0);
  renderer.setScissorTest(true);
  shared = { mod, renderer };
  return shared;
}

/** draw one stage: render into the bottom-left corner of the shared canvas, copy it over */
function draw(s: Stage, dt: number) {
  const { renderer } = shared!;
  const gl = renderer.domElement;
  const { w, h } = s;
  if (!w || !h) return;
  // the shared canvas only ever grows, so switching between tiles never reallocates it
  if (gl.width < w || gl.height < h) renderer.setSize(Math.max(gl.width, w), Math.max(gl.height, h), false);
  s.pointer.x += (s.target.x - s.pointer.x) * 0.06;
  s.pointer.y += (s.target.y - s.pointer.y) * 0.06;
  s.time += dt;
  s.api.update(s.t0 + s.time, dt, s.pointer, s.drive?.current ?? 0);
  // with the soundtrack on, the tile's light flares on each kick
  const music = readBeat();
  renderer.toneMappingExposure = 1.05 + music.kick * 0.18 + music.level * 0.07;
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, w, h);
  renderer.setScissor(0, 0, w, h);
  renderer.clear();
  renderer.render(s.scene, s.camera);
  s.ctx.clearRect(0, 0, w, h);
  s.ctx.drawImage(gl, 0, gl.height - h, w, h, 0, 0, w, h);
}

function loop(now: number) {
  raf = 0;
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
  last = now;
  const live = [...stages].filter((s) => s.visible());
  if (!live.length) {
    last = 0;
    return;
  }
  frameNo++;
  // with three or more on screen, each draws every other frame (~30 fps), staggered so
  // the work per frame stays even
  live.forEach((s, i) => {
    if (live.length >= 3 && (frameNo + i) % 2) return;
    draw(s, live.length >= 3 ? dt * 2 : dt);
  });
  raf = requestAnimationFrame(loop);
}
const wake = () => {
  if (!raf) raf = requestAnimationFrame(loop);
};

// Scenes are built one at a time, each in an idle moment, so a section with several
// (Work has four) never builds them all in the same frame.
let buildQueue: Promise<void> = Promise.resolve();
const idle = () =>
  new Promise<void>((r) =>
    "requestIdleCallback" in window
      ? window.requestIdleCallback(() => r(), { timeout: 200 })
      : setTimeout(r, 30),
  );

/**
 * Mounts one 3D motion-graphic scene.
 * - three.js is code-split: it only downloads when the first scene nears the viewport.
 * - Built once when it first comes near, then only drawn while on screen.
 * - Reduced motion: a single still frame, no animation loop.
 * - `drive` (optional) feeds a 0..1 signal such as scroll progress into the scene.
 */
export default function ThreeStage({
  kind,
  variant = 0,
  drive,
  className = "",
  label,
  opts,
  active = true,
}: {
  kind: SceneKind;
  variant?: number;
  /** per-scene input, e.g. the ip scene's logo and tones */
  opts?: SceneOpts;
  /** false pauses rendering (e.g. a stacked frame that is currently covered) */
  active?: boolean;
  drive?: MutableRefObject<number>;
  className?: string;
  label?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const activeRef = useRef(active);
  const optsKey = JSON.stringify(opts ?? {});
  useEffect(() => {
    activeRef.current = active;
    if (active) wake();
  }, [active]);

  useEffect(() => {
    const hostEl = host.current;
    if (!hostEl) return;
    const el: HTMLElement = hostEl;
    const reduced = prefersReducedMotion();
    let alive = true;
    let onScreen = false;
    let stage: Stage | null = null;
    let building = false;

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    const ctx = canvas.getContext("2d");

    const onMove = (e: PointerEvent) => {
      if (!stage || !onScreen) return;
      const r = el.getBoundingClientRect();
      stage.target.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      stage.target.y = -((e.clientY - r.top) / r.height - 0.5) * 2;
    };

    const resize = () => {
      if (!stage) return;
      const dpr = DPR_CAP();
      const w = Math.max(1, Math.round((el.clientWidth || 1) * dpr));
      const h = Math.max(1, Math.round((el.clientHeight || 1) * dpr));
      if (w === stage.w && h === stage.h) return;
      stage.w = canvas.width = w;
      stage.h = canvas.height = h;
      stage.camera.aspect = w / h;
      stage.camera.updateProjectionMatrix();
      if (reduced || !activeRef.current) draw(stage, 0); // keep a current still
      else wake();
    };
    const ro = new ResizeObserver(resize);

    async function build() {
      if (stage || building || !ctx) return;
      building = true;
      try {
        // never while the intro walk-in plays (its frames must not stall)
        await whenSite();
        if (!alive) return;
        const { mod, renderer } = await getShared();
        const slot = buildQueue.then(idle);
        buildQueue = slot;
        await slot;
        if (!alive) return;
        const { THREE, SCENES } = mod;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
        const api = SCENES[kind]({ scene, camera, renderer, variant, opts: JSON.parse(optsKey) });
        renderer.compile(scene, camera); // compile now, not on the first visible frame
        const st: Stage = {
          scene,
          camera,
          api,
          ctx,
          canvas,
          el,
          t0: variant * 7.3, // de-sync variants
          time: 0,
          pointer: { x: 0, y: 0 },
          target: { x: 0, y: 0 },
          drive,
          visible: () => onScreen && !document.hidden && activeRef.current && !reduced,
          w: 0,
          h: 0,
        };
        stage = st;
        el.appendChild(canvas);
        ro.observe(el);
        resize();
        if (reduced) {
          // one settled still frame
          for (let i = 0; i < 40; i++) api.update(st.t0 + 2 + i / 30, 1 / 30, st.pointer, drive?.current ?? 0);
          draw(st, 0);
        } else {
          draw(st, 1 / 60); // never show an empty tile, even before the loop picks it up
          stages.add(st);
          wake();
        }
        el.dataset.ready = "1";
      } catch {
        if (alive) setFailed(true);
      } finally {
        building = false;
      }
    }

    // build well before it arrives; animate only while actually on screen. "Near" is judged
    // by the whole section, so a tile that is clipped away until its turn (the IPs stack
    // reveals frames one by one) is already built when it is revealed
    const nearIO = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) build();
      },
      { rootMargin: "150% 0px 150% 0px" },
    );
    const visIO = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) wake();
    });
    nearIO.observe(el.closest("section") ?? el);
    visIO.observe(el);
    if (!touch) window.addEventListener("pointermove", onMove, { passive: true });
    const onVis = () => !document.hidden && wake();
    document.addEventListener("visibilitychange", onVis);

    return () => {
      alive = false;
      nearIO.disconnect();
      visIO.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVis);
      if (stage) {
        stages.delete(stage);
        shared?.mod.disposeScene(stage.scene);
        stage = null;
      }
      canvas.remove();
    };
  }, [kind, variant, drive, optsKey]);

  return (
    <div
      ref={host}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`relative overflow-hidden ${className}`}
    >
      {failed && <div className="placeholder-tile absolute inset-0" />}
    </div>
  );
}
