/**
 * The floating screens of the home page's gallery chapter (src/three/gallery.ts).
 *
 * Every slot is a clearly labelled placeholder until real media is supplied. To put a
 * real project on a screen, add its file under public/ and set `src`, e.g.
 *   { label: 'Rangrez Holi', src: '/img/work/rangrez-holi.jpg' }
 * Images (.jpg/.png/.webp) and muted looping videos (.mp4/.webm) both work.
 */
export type GallerySlot = { label: string; src?: string }

export const GALLERY: GallerySlot[] = [
  { label: 'Events & Experiences' },
  { label: 'Brand Campaigns' },
  { label: 'Photography & Videography' },
  { label: 'Digital Marketing' },
  { label: 'Rangrez Holi' },
  { label: 'Winter Yard Festival' },
]
