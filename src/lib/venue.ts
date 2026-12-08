/**
 * Shared state between the 3D venue (rendered in the hero) and the things that
 * drive it: the intro walk-in (intro 0→1) and the hero scroll (scroll 0→1).
 * Plain mutable object read every frame — no React re-renders involved.
 */
export const venueInput = { intro: 1, scroll: 0, drone: 0, home: 1, hq: 0 }
// hq: the HQ walk's camera value while it is still the festival grounds that draw it (the plaza)
// drone: 0 = in the crowd, 1 = the aerial shot that closes the intro (with fireworks)
// home: 1 once the intro has handed over: `scroll` then flies the home page journey,
// which starts on the drone shot's last frame

/**
 * While the intro's opaque cover is up (loading + "Enter" gate) nothing of the venue is
 * visible, so it stops rendering: the GPU and main thread stay free and the page (and the
 * cursor) stay smooth. The intro releases it the moment the walk-in starts.
 */
export const venueRun = { paused: false }

/**
 * The site is handed over (the intro has finished, or was skipped / not shown). Heavy
 * extras (the HQ walk's 3D office, the panels' 3D concept visuals) wait for this, so
 * nothing is built while the walk-in plays: a build there freezes frames, and the walk's
 * clock would carry the camera on past them.
 */
let siteOn = false
let siteResolve: () => void = () => {}
const sitePromise = new Promise<void>((r) => (siteResolve = r))
export const markSiteReady = () => {
  if (siteOn) return
  siteOn = true
  siteResolve()
}
export const siteReady = () => siteOn
export const whenSite = () => sitePromise

/**
 * The site's finale borrows the festival's canvas: while `el` is set, the venue draws
 * there (sized to it) the very frame the intro ends on (the aerial with the fireworks),
 * and goes back home when it is cleared. `wake` restarts its loop after a change.
 * `k` is the HQ walk's camera value: the festival flies the walk's own camera (the flight
 * off the roof) until it lands on that frame, so the two scenes cross over without a cut.
 */
export const venueStage: { el: HTMLElement | null; wake?: () => void; k: number } = { el: null, k: 0 }

/**
 * Story beats of the walk-in, as `intro` values. The 3D venue measures them from
 * its own camera path when it loads (so they always match what's on screen);
 * the intro overlay reads them to time captions, the ticket HUD and the music.
 */
export const venueMeta = {
  /** you reach the box office window */
  boxAt: 0.25,
  /** ticket + wristband handed over, you walk on */
  boxEnd: 0.45,
  /** door staff scan the wristband at the gate */
  scanAt: 0.58,
  /** you step out of the tunnel — the drop */
  dropAt: 0.86,
}

// dev only: lets you scrub the walk-in from the console, e.g. __venue.intro = 0.4
if (import.meta.env.DEV) Object.assign(window, { __venue: venueInput, __venueMeta: venueMeta })

/** how far the 3D venue has got with loading, 0..1 (for the entry screen's counter) */
export const venueLoad = { p: 0 }

export type VenueStatus = 'pending' | 'ready' | 'failed'
let status: VenueStatus = 'pending'
const waiters = new Set<(s: VenueStatus) => void>()

export function setVenueStatus(s: VenueStatus) {
  status = s
  if (s === 'ready') venueLoad.p = 1
  waiters.forEach((w) => w(s))
  waiters.clear()
}

/** Resolves once the venue has rendered its first frame (or failed to start). */
export function whenVenue(): Promise<VenueStatus> {
  if (status !== 'pending') return Promise.resolve(status)
  return new Promise((r) => waiters.add(r))
}
