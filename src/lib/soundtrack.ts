/**
 * Intro soundtrack. The audio file is NOT bundled: put your own licensed copy at
 * public/audio/soundtrack.mp3 (or change SOUNDTRACK.src). Without the file the
 * intro simply runs silent.
 *
 * `dropAt` is the moment in the track (seconds) that should land on the visual
 * drop — when you step out of the tunnel into the show. Playback starts early
 * enough that the two line up.
 */
export const SOUNDTRACK = {
  src: 'audio/soundtrack.mp3',
  /** 5:46 — the drop */
  dropAt: 5 * 60 + 46,
  volume: 0.85,
  /** volume once the visitor has scrolled past the hero */
  quietVolume: 0.3,
}

type Listener = (s: { available: boolean; playing: boolean }) => void
let audio: HTMLAudioElement | null = null
let available = false
let probed: Promise<boolean> | null = null
let target = SOUNDTRACK.volume
let fadeRaf = 0
const listeners = new Set<Listener>()
// dev only: inspect playback from the console, e.g. __soundtrack()?.currentTime
if (import.meta.env.DEV) (window as unknown as { __soundtrack: () => HTMLAudioElement | null }).__soundtrack = () => audio
const emit = () => listeners.forEach((l) => l({ available, playing: !!audio && !audio.paused }))

export function onSoundtrack(l: Listener) {
  listeners.add(l)
  l({ available, playing: !!audio && !audio.paused })
  return () => void listeners.delete(l)
}

/**
 * Checks the file exists. A plain HEAD request, not a media event: iPhones load no
 * audio data at all until the visitor taps, and on a slow connection the media
 * events can lag far behind. The music then streams from its cue point on Enter.
 */
export function probeSoundtrack(): Promise<boolean> {
  if (probed) return probed
  probed = (async () => {
    let ok = false
    try {
      const ctrl = new AbortController()
      const id = window.setTimeout(() => ctrl.abort(), 15000)
      const r = await fetch(SOUNDTRACK.src, { method: 'HEAD', signal: ctrl.signal })
      window.clearTimeout(id)
      ok = r.ok && (r.headers.get('content-type') ?? '').startsWith('audio')
    } catch {
      ok = false
    }
    if (ok) {
      const a = new Audio()
      a.preload = 'metadata'
      a.src = SOUNDTRACK.src
      audio = a
      available = true
      a.addEventListener('play', emit)
      a.addEventListener('pause', emit)
      a.addEventListener('ended', emit)
    }
    emit()
    return ok
  })()
  return probed
}

/**
 * Unlock the track inside a click when the walk-in will start a little later (the 3D is
 * still loading): a silent play-and-pause lets playSoundtrack() start it without a click.
 */
export function primeSoundtrack() {
  if (!audio) return
  const a = audio
  try {
    ensureGraph()
    setVol(0)
    a.play()
      .then(() => a.pause())
      .catch(() => {})
  } catch {
    /* ignore: the walk-in then runs without music */
  }
}

/**
 * Must be called from a click (browsers block audio otherwise). `leadIn` is how
 * many seconds after now the drop should hit. Resolves once audio is playing.
 */
export async function playSoundtrack(leadIn: number): Promise<boolean> {
  if (!audio) return false
  try {
    const cue = Math.max(0, SOUNDTRACK.dropAt - leadIn)
    ensureGraph()
    setVol(0)
    audio.currentTime = cue
    const started = performance.now()
    await audio.play()
    // iPhones can ignore a seek made before the file has loaded: seek again once playing,
    // allowing for the time the start took so the drop still lands on cue
    const want = cue + (performance.now() - started) / 1000
    if (Math.abs(audio.currentTime - want) > 0.25) audio.currentTime = want
    fadeTo(SOUNDTRACK.volume, 1.2)
    return true
  } catch {
    return false
  }
}

function fadeTo(v: number, seconds: number) {
  target = v
  cancelAnimationFrame(fadeRaf)
  if (!audio) return
  const a = audio
  const from = getVol(a)
  const start = performance.now()
  const step = (now: number) => {
    const k = Math.min(1, (now - start) / (seconds * 1000))
    setVol(Math.min(1, Math.max(0, from + (target - from) * k)))
    if (k < 1) fadeRaf = requestAnimationFrame(step)
  }
  fadeRaf = requestAnimationFrame(step)
}

/** Duck the music once the visitor reads the rest of the page. */
export function setSoundtrackQuiet(quiet: boolean) {
  if (!audio || audio.paused) return
  const v = quiet ? SOUNDTRACK.quietVolume : SOUNDTRACK.volume
  if (v !== target) fadeTo(v, 0.8)
}

export function toggleSoundtrack() {
  if (!audio) return
  if (audio.paused) {
    ensureGraph()
    setVol(0)
    void audio.play().then(() => fadeTo(SOUNDTRACK.volume, 0.6))
  } else {
    audio.pause()
  }
}

/* ------------------------------------------------------------ beat analysis
 * While the soundtrack plays, the page's visuals pulse with it. The audio runs
 * through a Web Audio analyser; each frame we read the bass band and turn it
 * into two numbers that anything can read for free:
 *   level — smoothed bass energy, 0..1 (the "breathing")
 *   kick  — jumps to 1 on each kick drum, then decays (the "hit")
 * Visuals read `readBeat()` inside their own animation loops. When the music
 * is off (or Web Audio is unavailable) `active` is false and both stay at 0.
 */
export const beat = { active: false, level: 0, kick: 0, bass: 0, kicks: 0, time: 0 }
if (import.meta.env.DEV) Object.assign(window, { __beat: beat })
let ctx: AudioContext | null = null
let analyser: AnalyserNode | null = null
let bins: Uint8Array<ArrayBuffer> | null = null
let graphFailed = false
let gain: GainNode | null = null
// volume goes through a Web Audio gain node when there is one: iPhones ignore audio.volume
function getVol(a: HTMLAudioElement) {
  return gain ? gain.gain.value : a.volume
}
function setVol(v: number) {
  if (gain) gain.gain.value = v
  else if (audio) audio.volume = v
}
let lastRead = 0
let avg = 0
let lastKick = 0

/** Builds the audio graph. Must run inside a click, before audio.play(). */
function ensureGraph() {
  if (!audio || graphFailed) return
  try {
    if (!ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      ctx = new Ctx()
      const src = ctx.createMediaElementSource(audio)
      analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      analyser.smoothingTimeConstant = 0.15
      bins = new Uint8Array(analyser.frequencyBinCount)
      // the analyser listens before the volume control, so ducking doesn't change what it hears
      gain = ctx.createGain()
      src.connect(analyser)
      analyser.connect(gain)
      gain.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    graphFailed = true
  }
}

/** Cheap to call many times a frame: the analyser is sampled at most every 12 ms. */
export function readBeat() {
  const now = performance.now()
  if (now - lastRead < 12) return beat
  const dt = Math.min(0.1, (now - lastRead) / 1000)
  lastRead = now
  const on = !!audio && !audio.paused && !!analyser && !!bins
  beat.active = on
  if (!on) {
    beat.level *= 0.9
    beat.kick *= 0.85
    return beat
  }
  beat.time = audio!.currentTime
  analyser!.getByteFrequencyData(bins!)
  // bins are ~21.5 Hz apart at 44.1 kHz: 2..5 ≈ 43–110 Hz, where the kick drum lives
  let sum = 0
  for (let i = 2; i <= 5; i++) sum += bins![i]
  const bass = Math.min(1, sum / 4 / 255)
  beat.bass = bass
  avg += (bass - avg) * Math.min(1, dt * 3)
  // byte spectra sit high (they're in dB): music playing reads ~0.75..0.98
  const lvl = Math.min(1, Math.max(0, (bass - 0.72) / 0.26))
  beat.level += (lvl - beat.level) * Math.min(1, dt * 10)
  // a kick: the bass jumps above its recent average
  if (bass > 0.6 && bass - avg > 0.035 && now - lastKick > 250) {
    lastKick = now
    beat.kick = 1
    beat.kicks++
  } else {
    beat.kick *= Math.exp(-dt * 6)
  }
  return beat
}

/** Short synthesised "access granted" beep for the wristband scan (no file needed). */
export function scanBeep() {
  if (!audio || audio.paused) return
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    ;[0, 0.11].forEach((at, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = i ? 1760 : 1320
      g.gain.setValueAtTime(0, ctx.currentTime + at)
      g.gain.linearRampToValueAtTime(0.12, ctx.currentTime + at + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.09)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + at)
      o.stop(ctx.currentTime + at + 0.1)
    })
    window.setTimeout(() => void ctx.close(), 600)
  } catch {
    /* no Web Audio — skip the beep */
  }
}
