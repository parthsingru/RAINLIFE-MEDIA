# RAINLIFE MEDIA — website

React + Vite + Tailwind CSS v4 + GSAP/ScrollTrigger + Lenis smooth scroll.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/ (relative paths — host anywhere, incl. a sub-folder)
```

## Sections (src/sections)

| # | Section | Interaction |
|---|---------|-------------|
| 1 | Intro (`components/Intro.tsx`) | ~20 s first-person "venue film": arrival plaza with RAINLIFE MEDIA banners and a queue line → stop at the box office, where a RAINLIFE MEDIA ticket and wristband are handed to you (held in view) → wristband scanned at the gate → LED tunnel → open-air show with lights and lasers (white flash on the music drop). Letterbox bars, POV HUD, timecode, four captions. Skip button; shown once per browser session (`?intro=1` replays it). Without WebGL: a simple logo reveal. |
| 2 | Hero | Pinned 2 screens. The live 3D venue keeps playing behind the headline; scroll cranes the camera up over the crowd (confetti burst at chapter two), two story captions, then straight into About (no blank hand-off screen). |
| 3 | About | Pinned headline whose words light up with scroll, intro copy, disciplines marquee. |
| 4 | Expertise | Five editorial rows, each with its own hover effect + animated motif card following the cursor (desktop); tap accordion on touch. |
| 5 | Manifesto | Pinned; each "we don't just…" is struck through and answered; drifting lime light, counter + progress. |
| 6 | Work | Category filter, masked reveals, parallax. **Every tile is a real-time 3D "Concept visual", not a project.** |
| 7 | Approach | Horizontal pinned scroll on desktop, vertical on mobile. |
| 8 | Contact | Scaling headline, rising lime horizon, magnetic "Connect with us" → Instagram. |
| 9 | Footer | Logo, About / Services / Portfolio / Approach, Instagram, ©. |

Global: custom cursor + magnetic buttons (desktop only), nav that hides on scroll down and turns
ink-on-paper over light sections, skip-to-content link, `prefers-reduced-motion` support.

## Reduced motion

The full experience is the default, even when Windows reports "reduce motion" (often it just
means animation effects were switched off for speed). Visitors whose OS asks for less motion get
a "Reduce motion" choice on the entry screen; that switches to a calm static version (no pinning,
no smooth scroll) and is remembered. The footer has a switch back ("Turn animations on").
`?motion=0` / `?motion=1` set the mode from the URL.

## The 3D venue (intro + hero)

`src/three/venue.ts`, hosted by `components/Venue.tsx`, driven by `lib/venue.ts`
(`venueInput.intro` 0→1 = the walk-in, `venueInput.scroll` 0→1 = hero scroll). Everything is
procedural, synced to a 124 BPM clock: gate with the original logo, LED tunnel chase, stage
with truss, line arrays and an LED wall (logo, beat chevrons, light sweeps), moving heads in fan / wave /
chase patterns, lasers, sky searchlights, ~1,300-person crowd with phone lights, CO2 jets,
confetti cannons and rain. Desktop adds bloom; mobile uses fewer fixtures and people.

- The walk-in waits at the door for an **Enter** click: guests walk in ahead of you, door staff
  scan your wristband ("All access"), then the tunnel and the drop.
- **Soundtrack:** put your own licensed audio file at `public/audio/soundtrack.mp3`. The intro
  starts it so the track's drop (`SOUNDTRACK.dropAt`, default 5:46, in `src/lib/soundtrack.ts`)
  lands exactly as you step out of the tunnel. The cover then offers "Enter with sound" and
  "Enter without sound"; a Sound on/off toggle stays bottom-centre, and the music ducks once
  you scroll past the hero. No file → silent "Enter the show". Commercial tracks need a
  licence to be used on a public business website.
- Replay the intro: add `?intro=1`. Force full motion: `?motion=1`.
- Dev only: scrub the walk-in from the console, e.g. `__venue.intro = 0.4`.
- Walk length / caption text: `WALK` and `CAPTIONS` in `components/Intro.tsx`. Beat timing
  (box office stop, gate scan, drop) is measured from the camera path in `three/venue.ts`
  (`BOX_AT`, `BOX_END`) and shared through `venueMeta` in `lib/venue.ts`, so captions and the
  music cue always match the picture.
- Ticket and wristband artwork are drawn in `three/venue.ts` (`ticketTex`, `bandTex`); the
  original logo file is placed on them as-is.

## People in the venue (character models)

The nearest crowd rows (48 on desktop, 16 on mobile), the guests walking in, the two door staff
and the box office crew are animated characters from Quaternius' **Ultimate Modular Men Pack**
(CC0, `public/models/crowd/LICENSE.txt`). The crew wear the Suit character recoloured black with a
lime tie, with the original logo file on the chest and back (`src/three/cast.ts`); the crew member
reaches across the counter while your pass is handed over. Everyone further back stays a code-built
silhouette, and if the models fail to load within 12 s the whole venue falls back to silhouettes.

The GLBs (about 3.5 MB together) are built from the original downloads with
`node scripts/slim-models.mjs`: it keeps only the Idle / Idle_Neutral / Wave / Walk / Interact
animations, merges each guest's colours into one palette texture, joins parts to cut draw calls and
compresses with meshopt. Put the source `.gltf` files in `models-src/quaternius/` (not committed).

## 3D motion graphics

All visuals are generated live with three.js (`src/three/scenes.ts`, rendered by
`components/ThreeStage.tsx`). three.js loads lazily in its own chunk; each scene creates its WebGL
context only near the viewport, renders only while visible, and disposes when far away. Reduced
motion shows one still frame.

| Scene | Where | Idea |
|---|---|---|
| `beams` | About (variant) | Stage beams over a crowd |
| `beams` | Work · Events & Experiences | Stage beams over a crowd |
| `monolith` | Work · Brand Campaigns | Brand object with orbiting forms |
| `lens` | Work · Photography & Videography | Lens elements and an aperture |
| `growth` | Work · Digital Marketing | Rising data bars and a growth line |

## Our IPs section (`sections/Ips.tsx`)

A pinned full-screen stage for Rangrez Holi, Winter Yard Festival and RainLife Studios, each linking
to its Instagram. Each IP's own round logo (`public/img/ips/<slug>/logo.webp`, cut from the supplied
artwork without changes) appears beside its name, in the jump list and footer, and large on frames
that are still waiting for photos. Each new IP rises in like a stage curtain; extra images of the same IP wipe in from the side
while the previous frame sinks back.

To add media: put files in `public/img/ips/<slug>/` (slugs: `rangrez-holi`, `winteryard-festival`,
`rainlife-studios`) and list them in that IP's `media` array in `src/lib/site.ts`, e.g.
`{ src: '01.webp', alt: '…' }` or, for a muted loop, `{ src: 'loop.mp4', poster: 'loop-poster.webp', alt: '…' }`.
Every entry becomes one transition. Until then a styled frame labelled "Imagery coming soon" shows.

Rangrez Holi uses a 9.5 s silent loop (0:25–0:34.5) and three stills (0:44.5, 0:48, 0:54) taken from
the supplied highlight film. Shots with the "PREVIEW" watermark and the closing credit card were left out.

## Replacing with real work

- **Portfolio** — `src/sections/Work.tsx`. Replace the `<ThreeStage>` in a tile with an `<img loading="lazy">`
  or `<video muted playsinline loop preload="none">` once approved project media exists, and drop the
  "Concept visual" chip for that tile.
- **Logo** — `public/img/rainlife-media-logo.jpg` (original file, untouched). `components/Logo.tsx` only
  frames the wordmark area and shows it on black. A transparent PNG/SVG of the logo would let it sit
  directly on the light sections too.

## Adding the AI hero film (scroll-site-generator skill)

The hero already supports a scroll-scrubbed film. Drop frames into `public/frames/hero/` with a
`manifest.json` like `{ "count": 300, "pattern": "frame_%04d.webp" }` and the hero swaps the rain
canvas for the film automatically. Frames are produced by the skill's `build_master.py`
(needs a valid Higgsfield `HF_KEY=key:secret` in the skill's `.env`).
