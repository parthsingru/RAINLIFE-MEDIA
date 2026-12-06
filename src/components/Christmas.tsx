import { useEffect, useRef, type ReactNode } from 'react'
import { prefersReducedMotion } from '../lib/gsap'
import { windAt } from '../lib/wind'

/**
 * Christmas dressing.
 *  - LogoChristmas wraps the entry-screen wordmark: a Santa cap swaying on the R, a snowman
 *    waving beside it, fairy lights with swinging baubles underneath, stars twinkling
 *    around the letters and Santa's sleigh gliding past above. Everything is drawn on top;
 *    the logo file itself is untouched.
 *  - EntrySnow lets snowflakes drift down over the entry screen (and nowhere else).
 * Motion is slow and soft (lights fade, never blink) and holds still in the site's calm mode.
 */

// follows the site's own calm mode (chosen with "Reduce motion"), like everything else
const reduced = () => prefersReducedMotion()

const KEYFRAMES = `
@keyframes xm-glow{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes xm-sway{0%,100%{transform:rotate(-15deg)}50%{transform:rotate(-8deg)}}
@keyframes xm-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes xm-wave{0%,100%{transform:rotate(0deg)}50%{transform:rotate(-22deg)}}
@keyframes xm-hop{0%,100%{transform:translateY(0)}50%{transform:translateY(-4%)}}
@keyframes xm-swing{0%,100%{transform:rotate(9deg)}50%{transform:rotate(-9deg)}}
@keyframes xm-twinkle{0%,100%{transform:scale(0) rotate(0deg);opacity:0}45%,55%{transform:scale(1) rotate(45deg);opacity:1}}
@keyframes xm-fly{0%{transform:translate(-130%,30%) rotate(-6deg);opacity:0}6%{opacity:1}44%{opacity:1}50%{transform:translate(300%,-40%) rotate(-10deg);opacity:0}100%{transform:translate(300%,-40%);opacity:0}}
@keyframes xm-trail{0%,100%{opacity:.15}50%{opacity:1}}
.xm-bauble{transform-box:view-box;animation:xm-swing 3s ease-in-out infinite}
.xm-star{transform-box:fill-box;transform-origin:center;animation:xm-twinkle 3.2s ease-in-out infinite}
.xm-sleigh{animation:xm-fly 16s ease-in-out infinite;animation-delay:1.5s;opacity:0}
.xm-trail{animation:xm-trail 1.2s ease-in-out infinite}
.xm-bulb{animation:xm-glow 3.6s ease-in-out infinite}
.xm-cap{transform-origin:20% 85%;animation:xm-sway 4.8s ease-in-out infinite}
.xm-bobble{transform-box:fill-box;transform-origin:center;animation:xm-bob 2.4s ease-in-out infinite}
.xm-arm{transform-box:fill-box;transform-origin:0% 100%;animation:xm-wave 1.8s ease-in-out infinite}
.xm-hop{animation:xm-hop 3.2s ease-in-out infinite}
html:not(.force-motion) :is(.xm-bulb,.xm-cap,.xm-bobble,.xm-arm,.xm-hop,.xm-bauble,.xm-star,.xm-trail){animation:none}html:not(.force-motion) .xm-sleigh{display:none}html[data-xm3d] .xm-svg{display:none}
`

/** a snowflake crystal drawn once to a small canvas, then stamped many times */
function crystal(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const m = size / 2
  const R = m * 0.78
  g.translate(m, m)
  g.strokeStyle = 'rgba(255,255,255,0.95)'
  g.lineCap = 'round'
  g.shadowColor = 'rgba(200,225,255,0.9)'
  g.shadowBlur = size * 0.08
  g.lineWidth = Math.max(1.6, size * 0.05)
  for (let k = 0; k < 6; k++) {
    g.save()
    g.rotate((k * Math.PI) / 3)
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, -R)
    for (const [at, len] of [
      [0.45, 0.28],
      [0.7, 0.2],
    ]) {
      g.moveTo(0, -R * at)
      g.lineTo(-R * len, -R * (at + len * 0.9))
      g.moveTo(0, -R * at)
      g.lineTo(R * len, -R * (at + len * 0.9))
    }
    g.stroke()
    g.restore()
  }
  g.fillStyle = 'rgba(255,255,255,0.95)'
  g.beginPath()
  g.arc(0, 0, size * 0.06, 0, Math.PI * 2)
  g.fill()
  return c
}

type Flake = { x: number; y: number; s: number; v: number; a: number; sway: number; ph: number; f: number; rot: number; spin: number; kind: number }

/**
 * Falling snow on a canvas that fills its box. `kind` 'soft' draws round flakes,
 * 'crystal' six-armed snowflakes, 'mix' both.
 */
function SnowCanvas({ density, kind, maxSize, className = '', style }: { density: number; kind: 'soft' | 'crystal' | 'mix'; maxSize: number; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const sprite = crystal(96)
    let w = 0
    let h = 0
    const fit = () => {
      w = cv.clientWidth
      h = cv.clientHeight
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    fit()
    const make = (y?: number): Flake => {
      const depth = Math.random()
      const crys = kind === 'crystal' || (kind === 'mix' && Math.random() < 0.45)
      return {
        x: Math.random() * w,
        y: y ?? Math.random() * h,
        s: crys ? maxSize * (0.45 + depth * 0.55) : 0.7 + depth * 1.5,
        v: 12 + depth * 30,
        a: 0.35 + depth * 0.5,
        sway: 6 + Math.random() * 20,
        ph: Math.random() * Math.PI * 2,
        f: 0.25 + Math.random() * 0.45,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.6,
        kind: crys ? 1 : 0,
      }
    }
    const flakes = Array.from({ length: Math.max(8, Math.round((w * h) / density)) }, () => make())
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h)
      for (const f of flakes) {
        const x = f.x + Math.sin(t * f.f + f.ph) * f.sway
        ctx.globalAlpha = f.a
        if (f.kind) {
          ctx.save()
          ctx.translate(x, f.y)
          ctx.rotate(f.rot + t * f.spin)
          ctx.drawImage(sprite, -f.s / 2, -f.s / 2, f.s, f.s)
          ctx.restore()
        } else {
          const g = ctx.createRadialGradient(x, f.y, 0, x, f.y, f.s * 1.8)
          g.addColorStop(0, 'rgba(255,255,255,1)')
          g.addColorStop(1, 'rgba(255,255,255,0)')
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(x, f.y, f.s * 1.8, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1
    }
    if (reduced()) {
      draw(0)
      return
    }
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // blown sideways by the same gusting wind as the 3D snowflakes
      const wind = windAt(now / 1000)
      flakes.forEach((f, i) => {
        f.y += f.v * dt
        f.x += wind * (22 + f.v * 1.6) * dt
        if (f.x > w + 24) f.x -= w + 48
        else if (f.x < -24) f.x += w + 48
        if (f.y - f.s > h) flakes[i] = make(-f.s)
      })
      draw(now / 1000)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    window.addEventListener('resize', fit)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', fit)
    }
  }, [density, kind, maxSize])
  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none ${className}`} style={style} />
}

/** snowflake crystals and soft flakes over the whole entry screen */
export function EntrySnow() {
  return <SnowCanvas density={9000} kind="soft" maxSize={22} className="absolute inset-0 h-full w-full" />
}

/**
 * The 3D layer over the entry screen (hat, snowman, lights, ornaments, ice crystals; see
 * three/christmas.ts). three.js loads on demand; while it runs, the flat SVG versions of
 * the hat, snowman and lights step aside. If WebGL is unavailable they simply stay.
 */
export function Christmas3D() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    let handle: { stop: () => void } | null = null
    let cancelled = false
    const cover = cv.closest('[data-cover]') as HTMLElement | null
    const isVisible = () => {
      if (!cover) return true
      const cs = getComputedStyle(cover)
      return cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.01
    }
    const getLogo = () => (cover ?? document).querySelector<HTMLElement>('[data-logo] [role="img"]')
    import('../three/christmas')
      .then(({ startChristmas3D }) => {
        if (cancelled) return
        handle = startChristmas3D(cv, getLogo, isVisible, prefersReducedMotion())
        document.documentElement.dataset.xm3d = '1'
      })
      .catch(() => {
        /* no WebGL: the flat versions stay */
      })
    return () => {
      cancelled = true
      handle?.stop()
      delete document.documentElement.dataset.xm3d
    }
  }, [])
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 h-full w-full" />
}

/** a Santa cap, drawn to sit tilted on the top of the R */
function SantaCap() {
  return (
    <svg viewBox="0 0 120 100" aria-hidden="true" className="h-full w-full overflow-visible">
      <defs>
        <linearGradient id="xmCapRed" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e8333a" />
          <stop offset="1" stopColor="#a5141c" />
        </linearGradient>
        <radialGradient id="xmFur" cx="0.4" cy="0.35" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dfe3ea" />
        </radialGradient>
      </defs>
      <path d="M14 78 C 26 46, 46 18, 72 12 C 92 8, 106 22, 104 40 C 96 30, 84 28, 76 34 C 70 48, 76 66, 92 78 Z" fill="url(#xmCapRed)" />
      <path d="M40 40 C 52 26, 64 20, 74 20" stroke="#ff6b6b" strokeOpacity="0.45" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle className="xm-bobble" cx="104" cy="44" r="10" fill="url(#xmFur)" />
      <rect x="6" y="70" width="94" height="20" rx="10" fill="url(#xmFur)" transform="rotate(-4 53 80)" />
    </svg>
  )
}

/** a small snowman that waves */
function Snowman() {
  return (
    <svg viewBox="0 0 160 220" aria-hidden="true" className="h-full w-full overflow-visible">
      <defs>
        <radialGradient id="xmBall" cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#e6ebf3" />
          <stop offset="1" stopColor="#b9c3d3" />
        </radialGradient>
      </defs>
      <path d="M48 118 L 14 132 M 24 128 L 12 120" stroke="#5a3b24" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path className="xm-arm" d="M112 118 L 146 86 M 136 95 L 150 98" stroke="#5a3b24" strokeWidth="4" strokeLinecap="round" fill="none" />
      <circle cx="80" cy="172" r="44" fill="url(#xmBall)" />
      <circle cx="80" cy="114" r="32" fill="url(#xmBall)" />
      <circle cx="80" cy="66" r="24" fill="url(#xmBall)" />
      {[104, 120, 160, 180].map((y) => (
        <circle key={y} cx="80" cy={y} r="3.4" fill="#1b1d22" />
      ))}
      <path d="M58 86 Q 80 96 102 86 L 102 94 Q 80 104 58 94 Z" fill="#c6f432" />
      <path d="M92 92 L 100 122 L 90 122 L 84 96 Z" fill="#a9d61f" />
      <circle cx="72" cy="60" r="3" fill="#1b1d22" />
      <circle cx="88" cy="60" r="3" fill="#1b1d22" />
      <path d="M80 66 L 100 70 L 80 72 Z" fill="#f08a24" />
      {[70, 75, 80, 85, 90].map((x, i) => (
        <circle key={x} cx={x} cy={78 - Math.abs(i - 2) * 1.4} r="1.6" fill="#1b1d22" />
      ))}
      <rect x="56" y="40" width="48" height="6" rx="2" fill="#16171b" />
      <rect x="64" y="14" width="32" height="28" rx="3" fill="#16171b" />
      <rect x="64" y="34" width="32" height="5" fill="#c62b33" />
    </svg>
  )
}

const BULBS = ['#ff4b4b', '#c6f432', '#ffd34d', '#5fb4ff', '#ff8ad8', '#fff3d6']

/** a string of fairy lights hanging in a gentle sag; the bulbs fade in a slow chase */
function FairyLights({ count = 16, sag = 26 }: { count?: number; sag?: number }) {
  const pts = Array.from({ length: count }, (_, i) => {
    const u = (i + 0.5) / count
    return { x: u * 1000, y: 10 + Math.sin(u * Math.PI) * sag, c: BULBS[i % BULBS.length] }
  })
  return (
    <svg viewBox={`0 0 1000 ${sag + 40}`} aria-hidden="true" className="block h-auto w-full overflow-visible">
      <path d={`M0 10 Q 500 ${10 + sag * 2} 1000 10`} stroke="#3a4a2e" strokeWidth="3" fill="none" />
      {/* baubles hanging between the bulbs, swinging */}
      {pts
        .filter((_, i) => i % 3 === 1)
        .map((p, i) => {
          const x = p.x + 31
          const y = 10 + Math.sin((x / 1000) * Math.PI) * sag
          const c = ['#d9283a', '#e7b23a', '#3d8bff', '#c6f432', '#d9283a', '#e7b23a'][i % 6]
          return (
            <g key={`b${i}`} className="xm-bauble" style={{ transformOrigin: `${x}px ${y}px`, animationDelay: `${-i * 0.7}s` }}>
              <line x1={x} y1={y} x2={x} y2={y + 34} stroke="#9aa3ae" strokeWidth="2" />
              <rect x={x - 5} y={y + 32} width="10" height="7" rx="1.5" fill="#c9b27a" />
              <circle cx={x} cy={y + 54} r="17" fill={c} />
              <ellipse cx={x - 6} cy={y + 47} rx="5" ry="3.5" fill="#fff" opacity="0.55" />
            </g>
          )
        })}
      {pts.map((p, i) => (
        <g key={i} className="xm-bulb" style={{ animationDelay: `${-((i * 0.45) % 3.6)}s` }}>
          <ellipse cx={p.x} cy={p.y + 14} rx="22" ry="22" fill={p.c} opacity="0.25" />
          <rect x={p.x - 4} y={p.y - 2} width="8" height="8" fill="#33402b" />
          <ellipse cx={p.x} cy={p.y + 14} rx="7.5" ry="11" fill={p.c} />
        </g>
      ))}
    </svg>
  )
}

/** little four-point stars that twinkle softly around and over the letters */
const STARS: [number, number, number, number][] = [
  // x %, y %, size px, delay s
  [6, 4, 16, 0],
  [33, -14, 12, 1.1],
  [52, 30, 14, 2.3],
  [74, -10, 18, 0.6],
  [97, 22, 13, 1.7],
  [41, 70, 11, 2.8],
  [66, 58, 15, 0.3],
  [20, 66, 12, 1.4],
  [88, 70, 14, 2.0],
  [112, -6, 12, 2.6],
  [-10, 40, 12, 0.9],
]
function Stars() {
  return (
    <>
      {STARS.map(([x, y, s, d], i) => (
        <svg
          key={i}
          viewBox="-10 -10 20 20"
          aria-hidden="true"
          className="pointer-events-none absolute overflow-visible"
          style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, marginLeft: -s / 2, marginTop: -s / 2 }}
        >
          <g className="xm-star" style={{ animationDelay: `${d}s` }}>
            <circle r="6" fill="#fff4c9" opacity="0.25" />
            <path d="M0 -10 Q 1.3 -1.3 10 0 Q 1.3 1.3 0 10 Q -1.3 1.3 -10 0 Q -1.3 -1.3 0 -10 Z" fill="#fff8de" />
          </g>
        </svg>
      ))}
    </>
  )
}

/** Santa in his sleigh behind two reindeer, a warm silhouette with a glittering trail */
function Sleigh() {
  const deer = (x: number) => (
    <g fill="#f3e6c4">
      <ellipse cx={x + 16} cy="30" rx="13" ry="5.5" />
      <path d={`M${x + 26} 28 L ${x + 33} 18 L ${x + 36} 20 L ${x + 30} 30 Z`} />
      <circle cx={x + 36} cy="17" r="4" />
      <path d={`M${x + 35} 13 l -2 -7 m 1 3 l -4 -2 M${x + 38} 13 l 1 -7 m -0.5 3 l 4 -2`} stroke="#f3e6c4" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d={`M${x + 6} 33 l -6 7 M${x + 10} 34 l -2 9 M${x + 22} 34 l 4 8 M${x + 26} 32 l 8 5`} stroke="#f3e6c4" strokeWidth="2.2" strokeLinecap="round" />
    </g>
  )
  return (
    <svg viewBox="-60 0 300 60" aria-hidden="true" className="block h-auto w-full overflow-visible">
      {/* glitter trail */}
      {[-50, -38, -27, -17, -8].map((x, i) => (
        <circle key={x} className="xm-trail" style={{ animationDelay: `${-i * 0.25}s` }} cx={x + 150} cy={36 + i * 0.8 - 4} r={1.2 + i * 0.35} fill="#ffe08a" />
      ))}
      {deer(20)}
      {deer(64)}
      {/* reins */}
      <path d="M58 20 Q 90 30 104 18 M148 26 Q 120 30 104 18" stroke="#f3e6c4" strokeWidth="1" fill="none" opacity="0.8" />
      {/* sleigh and Santa */}
      <circle cx="172" cy="15" r="5.5" fill="#f3e6c4" />
      <path d="M166 13 L 172 4 L 178 12 Z" fill="#e8333a" />
      <path d="M150 22 H 194 Q 204 22 206 12 L 210 12 Q 208 36 188 38 H 156 Q 148 38 150 22 Z" fill="#e8333a" />
      <path d="M146 44 H 198 Q 208 44 210 36" stroke="#f3e6c4" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M160 38 v 6 M188 38 v 6" stroke="#f3e6c4" strokeWidth="2" />
    </svg>
  )
}

/** the wordmark dressed for Christmas; pass the logo as the child */
export function LogoChristmas({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <style>{KEYFRAMES}</style>
      {/* Santa's sleigh gliding past above the logo now and then */}
      <span className="pointer-events-none absolute -top-[110%] left-0 w-[42%]">
        <span className="xm-sleigh block">
          <Sleigh />
        </span>
      </span>
      {children}
      <span className="xm-svg">
        <Stars />
      </span>
      <span className="xm-svg xm-cap pointer-events-none absolute" style={{ width: '26%', aspectRatio: '120 / 100', left: '-3.5%', top: '-44%' }}>
        <SantaCap />
      </span>
      <span className="xm-svg xm-hop pointer-events-none absolute" style={{ width: '19%', aspectRatio: '160 / 220', right: '-21%', bottom: '-4%' }}>
        <Snowman />
      </span>
      <span className="xm-svg pointer-events-none absolute -left-[4%] -right-[4%] top-[96%]">
        <FairyLights />
      </span>
    </div>
  )
}
