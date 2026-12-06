import { useEffect, useRef, type ReactNode } from 'react'

/**
 * Christmas dressing.
 *  - LogoChristmas wraps the entry-screen wordmark: a Santa cap swaying on the R, a string
 *    of fairy lights hanging under the logo, a small snowman waving beside it and a flurry
 *    of snow falling just around the text. Everything is drawn on top; the logo file
 *    itself is untouched.
 *  - SiteSnow lets snowflake crystals drift down over every page.
 * Motion is slow and soft (lights fade, never blink) and holds still for reduced motion.
 */

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const KEYFRAMES = `
@keyframes xm-glow{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes xm-sway{0%,100%{transform:rotate(-15deg)}50%{transform:rotate(-8deg)}}
@keyframes xm-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes xm-wave{0%,100%{transform:rotate(0deg)}50%{transform:rotate(-22deg)}}
@keyframes xm-hop{0%,100%{transform:translateY(0)}50%{transform:translateY(-4%)}}
.xm-bulb{animation:xm-glow 3.6s ease-in-out infinite}
.xm-cap{transform-origin:20% 85%;animation:xm-sway 4.8s ease-in-out infinite}
.xm-bobble{transform-box:fill-box;transform-origin:center;animation:xm-bob 2.4s ease-in-out infinite}
.xm-arm{transform-box:fill-box;transform-origin:0% 100%;animation:xm-wave 1.8s ease-in-out infinite}
.xm-hop{animation:xm-hop 3.2s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.xm-bulb,.xm-cap,.xm-bobble,.xm-arm,.xm-hop{animation:none}}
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
        s: crys ? maxSize * (0.45 + depth * 0.55) : 1.2 + depth * 2.4,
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
      flakes.forEach((f, i) => {
        f.y += f.v * dt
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

/** snowflake crystals drifting down over every page, beneath the menu */
export function SiteSnow() {
  return <SnowCanvas density={26000} kind="mix" maxSize={22} className="fixed inset-0 z-[85] h-full w-full" />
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

/** the wordmark dressed for Christmas; pass the logo as the child */
export function LogoChristmas({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <style>{KEYFRAMES}</style>
      {/* a flurry just around the text, fading out at its edges */}
      <SnowCanvas
        density={2600}
        kind="mix"
        maxSize={14}
        className="absolute -left-[18%] -top-[45%] h-[190%] w-[136%]"
        style={{ maskImage: 'radial-gradient(closest-side, #000 55%, transparent)', WebkitMaskImage: 'radial-gradient(closest-side, #000 55%, transparent)' }}
      />
      {children}
      <span className="xm-cap pointer-events-none absolute" style={{ width: '26%', aspectRatio: '120 / 100', left: '-3.5%', top: '-44%' }}>
        <SantaCap />
      </span>
      <span className="xm-hop pointer-events-none absolute" style={{ width: '19%', aspectRatio: '160 / 220', right: '-21%', bottom: '-4%' }}>
        <Snowman />
      </span>
      <span className="pointer-events-none absolute -left-[4%] -right-[4%] top-[96%]">
        <FairyLights />
      </span>
    </div>
  )
}
