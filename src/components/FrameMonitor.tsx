import { useEffect, useRef } from 'react'
import { flagsOff } from '../lib/testflags'

/**
 * Test readout (only with ?monitor=1 in the address): frame rate, the slowest frame of the
 * last second, a running count of stalls (frames over 50 ms), and the 3D canvas size and
 * resolution, with the time of every change. Plain text, no effects, so it can't add
 * flicker of its own.
 */
export default function FrameMonitor() {
  const box = useRef<HTMLPreElement>(null)
  useEffect(() => {
    const t0 = performance.now()
    let last = t0
    let frames = 0
    let worst = 0
    let stalls = 0
    let shown = t0
    let size = ''
    const changes: string[] = []
    let raf = 0
    const tick = (now: number) => {
      const gap = now - last
      last = now
      frames++
      worst = Math.max(worst, gap)
      if (gap > 50) stalls++
      const cv = document.querySelector<HTMLCanvasElement>('main canvas, canvas')
      if (cv) {
        const s = `${cv.width}×${cv.height} (${(cv.width / Math.max(1, cv.clientWidth)).toFixed(2)}x)`
        if (s !== size) {
          if (size) changes.unshift(`${((now - t0) / 1000).toFixed(1)}s → ${s}`)
          size = s
        }
      }
      if (now - shown > 500 && box.current) {
        const fps = (frames * 1000) / (now - shown)
        box.current.textContent = [
          `fps ${fps.toFixed(0)}   slowest ${worst.toFixed(0)} ms   stalls ${stalls}`,
          `canvas ${size}`,
          `off: ${flagsOff.length ? flagsOff.join(', ') : 'nothing'}`,
          ...changes.slice(0, 4).map((c) => `size ${c}`),
        ].join('\n')
        frames = 0
        worst = 0
        shown = now
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <pre
      ref={box}
      aria-hidden="true"
      className="pointer-events-none fixed left-2 top-2 z-[2147483000] m-0 bg-black px-2 py-1 font-mono text-[11px] leading-4 text-lime"
    />
  )
}
