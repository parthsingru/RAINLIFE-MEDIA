import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { isTouch, prefersReducedMotion } from "../lib/gsap";
import { readBeat } from "../lib/soundtrack";
import type { SceneKind, SceneOpts } from "../three/scenes";

// Scenes are built one at a time, each in an idle moment, so a section with several
// (Work has four) doesn't stall the scroll while they all compile at once.
let buildQueue: Promise<void> = Promise.resolve();
// building a scene (shader compile, geometry upload) costs a frame or two, so wait for a
// gap in scrolling first; a slow, constant scroll still gets its scenes after ~1.2 s
let lastScroll = 0;
if (typeof window !== "undefined")
  window.addEventListener("scroll", () => (lastScroll = performance.now()), { passive: true });
const scrollQuiet = () =>
  new Promise<void>((r) => {
    const t0 = performance.now();
    const check = () =>
      performance.now() - lastScroll > 140 || performance.now() - t0 > 1200
        ? r()
        : setTimeout(check, 80);
    check();
  });
const whenIdle = () =>
  scrollQuiet().then(
    () =>
      new Promise<void>((r) =>
        "requestIdleCallback" in window
          ? window.requestIdleCallback(() => r(), { timeout: 400 })
          : setTimeout(r, 60),
      ),
  );
// how many scenes are animating right now; with 3+ on screen each drops to ~30 fps
let animating = 0;

/**
 * Mounts one 3D motion-graphic scene.
 * - three.js is code-split: it only downloads when the first scene nears the viewport.
 * - Renders only while on screen; the WebGL context is released when the element
 *   scrolls far away (keeps the number of live contexts low, important on iPhone).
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
  const resumeRef = useRef<(() => void) | null>(null);
  const optsKey = JSON.stringify(opts ?? {});
  useEffect(() => {
    activeRef.current = active;
    resumeRef.current?.();
  }, [active]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const reduced = prefersReducedMotion();
    const touch = isTouch();
    let alive = true;
    let near = false;
    let onScreen = false;
    const isVisible = () => onScreen && !document.hidden && activeRef.current;
    let raf = 0;
    let teardown: (() => void) | null = null;
    let starting = false;

    const pointer = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      target.y = -((e.clientY - r.top) / r.height - 0.5) * 2;
    };

    async function start() {
      if (teardown || starting) return;
      starting = true;
      try {
        const mod = await import("../three/scenes");
        const slot = buildQueue.then(whenIdle);
        buildQueue = slot;
        await slot;
        if (!alive || !near || !el) return;
        const { THREE, SCENES, disposeScene } = mod;
        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        });
        renderer.setPixelRatio(
          Math.min(window.devicePixelRatio || 1, touch ? 1 : 1.25),
        );
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.setClearColor(0x000000, 0);
        const canvas = renderer.domElement;
        canvas.setAttribute("aria-hidden", "true");
        canvas.style.cssText =
          "position:absolute;inset:0;width:100%;height:100%;display:block";
        el.appendChild(canvas);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
        const api = SCENES[kind]({
          scene,
          camera,
          renderer,
          variant,
          opts: JSON.parse(optsKey),
        });

        const resize = () => {
          const w = el.clientWidth || 1;
          const h = el.clientHeight || 1;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        resize();
        renderer.compile(scene, camera); // compile now, not on the first visible frame
        const ro = new ResizeObserver(resize);
        ro.observe(el);

        const clock = new THREE.Clock();
        const t0 = variant * 7.3; // de-sync variants
        let acc = 0;
        let counted = false;
        const count = (on: boolean) => {
          if (on !== counted) {
            animating += on ? 1 : -1;
            counted = on;
          }
        };
        const frame = () => {
          const raw = clock.getDelta();
          // budget: when three or more scenes are on screen, each renders at ~30 fps
          if (animating >= 3) {
            acc += raw;
            if (acc < 1 / 31) {
              if (isVisible() && !reduced) raf = requestAnimationFrame(frame);
              else count(false);
              return;
            }
          }
          const dt = Math.min(0.05, animating >= 3 ? acc : raw);
          acc = 0;
          pointer.x += (target.x - pointer.x) * 0.06;
          pointer.y += (target.y - pointer.y) * 0.06;
          api.update(t0 + clock.elapsedTime, dt, pointer, drive?.current ?? 0);
          // with the soundtrack on, the tile's light flares on each kick
          const music = readBeat();
          renderer.toneMappingExposure = 1.05 + music.kick * 0.45 + music.level * 0.15;
          renderer.render(scene, camera);
          if (isVisible() && !reduced) raf = requestAnimationFrame(frame);
          else count(false);
        };
        const loop = () => {
          cancelAnimationFrame(raf);
          count(false);
          if (reduced) {
            // one settled still frame
            for (let i = 0; i < 40; i++)
              api.update(t0 + 2 + i / 30, 1 / 30, pointer, drive?.current ?? 0);
            renderer.render(scene, camera);
          } else if (isVisible()) {
            clock.getDelta();
            count(true);
            raf = requestAnimationFrame(frame);
          } else if (!activeRef.current) {
            count(false);
            // paused: keep one current frame so it isn't blank when uncovered
            api.update(
              t0 + clock.elapsedTime,
              1 / 60,
              pointer,
              drive?.current ?? 0,
            );
            renderer.render(scene, camera);
          }
        };
        if (!touch)
          window.addEventListener("pointermove", onMove, { passive: true });

        teardown = () => {
          cancelAnimationFrame(raf);
          count(false);
          ro.disconnect();
          window.removeEventListener("pointermove", onMove);
          disposeScene(scene);
          renderer.dispose();
          renderer.forceContextLoss();
          canvas.remove();
          teardown = null;
          resume = null;
          resumeRef.current = null;
        };
        resume = loop;
        resumeRef.current = loop;
        loop();
        el.dataset.ready = "1";
      } catch {
        if (alive) setFailed(true);
      } finally {
        starting = false;
      }
    }
    let resume: (() => void) | null = null;

    // near viewport → build; far away → release GPU
    const nearIO = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        if (near) start();
        else teardown?.();
      },
      // generous margin: build well before arrival, and don't rebuild on every small scroll back
      { rootMargin: "100% 0px 100% 0px" },
    );
    // actually on screen → animate
    const visIO = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      resume?.();
    });
    nearIO.observe(el);
    visIO.observe(el);
    const onVis = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else resume?.();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      alive = false;
      nearIO.disconnect();
      visIO.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      teardown?.();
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
