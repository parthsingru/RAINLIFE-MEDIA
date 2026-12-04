import { useEffect, useRef, useState } from 'react'

/**
 * Scroll-scrubbed frame sequence (from the scroll-site-generator skill).
 * Loads public/frames/<name>/manifest.json → { count, pattern } and exposes
 * draw(canvas, progress). If the manifest is missing, `available` stays false
 * and the caller renders its procedural fallback instead.
 *
 * Decoding uses createImageBitmap with an <img> fallback (createImageBitmap
 * can throw in hidden tabs / some webviews). Decoded frames live in a sliding
 * window around the playhead to keep memory flat.
 */
type Frame = { kind: 'bitmap'; img: ImageBitmap } | { kind: 'element'; img: HTMLImageElement; url: string }

async function decodeBlob(blob: Blob): Promise<Frame> {
  try {
    return { kind: 'bitmap', img: await createImageBitmap(blob) }
  } catch {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('decode failed'))
      img.src = url
    })
    return { kind: 'element', img, url }
  }
}

const release = (f: Frame) => (f.kind === 'bitmap' ? f.img.close() : URL.revokeObjectURL(f.url))

export function useFrameSequence(name: string) {
  const blobs = useRef<(Blob | null)[]>([])
  const frames = useRef(new Map<number, Frame>())
  const decoding = useRef(new Set<number>())
  const count = useRef(0)
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    let alive = true
    const base = `${import.meta.env.BASE_URL}frames/${name}/`
    ;(async () => {
      let m: { count: number; pattern: string }
      try {
        const res = await fetch(`${base}manifest.json`)
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return
        m = await res.json()
      } catch {
        return
      }
      if (!alive || !m.count) return
      count.current = m.count
      blobs.current = new Array(m.count).fill(null)
      const file = (i: number) =>
        base + m.pattern.replace(/%0(\d)d/, (_, d: string) => String(i + 1).padStart(Number(d), '0'))
      await Promise.all(
        Array.from({ length: m.count }, async (_, i) => {
          try {
            const b = await fetch(file(i)).then((r) => r.blob())
            if (alive) blobs.current[i] = b
          } catch {
            /* skipped frame — nearest decoded frame is shown instead */
          }
        }),
      )
      if (!alive || !blobs.current[0]) return
      try {
        frames.current.set(0, await decodeBlob(blobs.current[0]))
      } catch {
        /* retried by draw */
      }
      if (alive) setAvailable(true)
    })()
    const held = frames.current
    return () => {
      alive = false
      held.forEach(release)
      held.clear()
    }
  }, [name])

  function decode(i: number) {
    if (frames.current.has(i) || decoding.current.has(i) || !blobs.current[i]) return
    decoding.current.add(i)
    decodeBlob(blobs.current[i]!)
      .then((f) => frames.current.set(i, f))
      .catch(() => {})
      .finally(() => decoding.current.delete(i))
  }

  function nearest(i: number) {
    if (frames.current.has(i)) return frames.current.get(i)!
    for (let d = 1; d < count.current; d++) {
      if (frames.current.has(i - d)) return frames.current.get(i - d)!
      if (frames.current.has(i + d)) return frames.current.get(i + d)!
    }
    return null
  }

  /** progress 0..1 → draw matching frame, cover-fit, onto the canvas */
  function draw(canvas: HTMLCanvasElement | null, progress: number) {
    if (!canvas || !count.current) return
    const i = Math.round(Math.min(1, Math.max(0, progress)) * (count.current - 1))
    for (let d = 0; d <= 14; d++) {
      if (i + d < count.current) decode(i + d)
      if (i - d >= 0) decode(i - d)
    }
    if (frames.current.size > 64) {
      for (const [idx, f] of frames.current) {
        if (Math.abs(idx - i) > 32) {
          release(f)
          frames.current.delete(idx)
        }
      }
    }
    const f = nearest(i)
    if (!f) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const cw = Math.round(canvas.clientWidth * dpr)
    const ch = Math.round(canvas.clientHeight * dpr)
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw
      canvas.height = ch
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const s = Math.max(cw / f.img.width, ch / f.img.height)
    const w = f.img.width * s
    const h = f.img.height * s
    ctx.clearRect(0, 0, cw, ch)
    ctx.drawImage(f.img, (cw - w) / 2, (ch - h) / 2, w, h)
  }

  return { available, draw }
}
