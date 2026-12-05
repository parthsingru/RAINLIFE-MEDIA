export const INSTAGRAM_URL = 'https://www.instagram.com/rainlifemedia/?hl=en'

/** Instagram posts embedded in "Ideas in motion" (shown via Instagram's embed, never downloaded). */
export const IG_POSTS = [
  { code: 'DgaGOjcjX0Y', label: 'Rainlife Media × Raasta Nagpur' },
  { code: 'DghDNaQCKwP', label: 'Winter Yard Festival × Rainlife Media' },
] as const
export const LOGO_SRC = `${import.meta.env.BASE_URL}img/rainlife-media-logo.jpg`

export const NAV_LINKS = [
  { href: '#about', label: 'About' },
  { href: '#expertise', label: 'Expertise' },
  { href: '#work', label: 'Work' },
  { href: '#ips', label: 'IPs' },
  { href: '#approach', label: 'Approach' },
  { href: '#contact', label: 'Contact' },
] as const

export const SERVICES = [
  {
    no: '01',
    title: 'Events & Experiences',
    short: 'Conceptualisation, event planning, management and execution.',
    long: 'From the first concept sketch to the final cue on the night — we shape moments people step into, remember and talk about.',
    tags: ['Concept', 'Planning', 'Production', 'On-ground execution'],
    motif: 'beams',
  },
  {
    no: '02',
    title: 'Digital Marketing',
    short: 'Creative campaigns, digital strategies and brand growth.',
    long: 'Strategy and creativity in the same room — campaigns built around a clear idea and a clear goal for growth.',
    tags: ['Strategy', 'Campaigns', 'Performance', 'Growth'],
    motif: 'graph',
  },
  {
    no: '03',
    title: 'Content Production',
    short: 'Photography, videography, filmmaking and creative production.',
    long: 'Stills, film and social-first content crafted with a cinematic eye — made to stop the scroll and hold the frame.',
    tags: ['Photography', 'Videography', 'Film', 'Direction'],
    motif: 'aperture',
  },
  {
    no: '04',
    title: 'Influencer Marketing',
    short: 'Influencer collaborations, creator partnerships and brand activations.',
    long: 'The right voices for the right brand — partnerships that feel natural to creators and meaningful to their audiences.',
    tags: ['Creators', 'Partnerships', 'Activations', 'Collaborations'],
    motif: 'network',
  },
  {
    no: '05',
    title: 'Social Media Management',
    short: 'Content strategy, social media presence and community building.',
    long: 'A consistent, recognisable presence — content rhythms, platform-native storytelling and communities that grow.',
    tags: ['Content strategy', 'Presence', 'Community', 'Calendars'],
    motif: 'grid',
  },
] as const

export type Service = (typeof SERVICES)[number]

export const WORK_CATEGORIES = [
  'Events & Experiences',
  'Brand Campaigns',
  'Photography & Videography',
  'Digital Marketing',
] as const

/**
 * One full-screen frame of an IP. `src` is a file inside public/img/ips/<slug>/.
 * Images (.webp/.jpg) and muted looping clips (.mp4, with a `poster`) both work.
 */
export type IpMedia = { src: string; alt: string; poster?: string }

/**
 * RAINLIFE MEDIA's own properties. Every entry in `media` becomes a scroll
 * transition in the IPs section. With no media, a styled "imagery coming
 * soon" frame shows.
 */
export type IP = {
  slug: string
  name: string
  handle: string
  /** the IP's own round logo badge (public/img/ips/<slug>/logo.webp), shown as supplied */
  logo: string
  /** colours taken from the IP's logo, used for glows and the placeholder frame */
  tones: [string, string]
  media: IpMedia[]
}

export const IPS: IP[] = [
  {
    slug: 'rangrez-holi',
    name: 'Rangrez Holi',
    handle: 'rangrezholi',
    logo: 'logo.webp',
    tones: ['#f8075f', '#ffe100'],
    media: [
      { src: 'loop.mp4', poster: 'loop-poster.webp', alt: 'Rangrez Holi highlights: colour cannons, confetti and a dancing crowd' },
      { src: '01-stage.webp', alt: 'Rangrez Holi main stage under the striped colour canopy, with the crowd below' },
      { src: '02-crowd.webp', alt: 'Friends covered in Holi colours cheering at Rangrez Holi' },
      { src: '03-rangrez-2025.webp', alt: 'The Rangrez 2025 stage set' },
    ],
  },
  {
    slug: 'winteryard-festival',
    name: 'Winter Yard Festival',
    handle: 'winteryardfestival',
    logo: 'logo.webp',
    tones: ['#c0161f', '#f1dfc0'],
    media: [],
  },
  {
    slug: 'rainlife-studios',
    name: 'RainLife Studios',
    handle: 'rainlifestudios',
    logo: 'logo.webp',
    tones: ['#f5f4ef', '#6b6b68'],
    media: [],
  },
]

export const igUrl = (handle: string) => `https://www.instagram.com/${handle}/`
export const ipImage = (ip: IP, file: string) => `${import.meta.env.BASE_URL}img/ips/${ip.slug}/${file}`

export const APPROACH = [
  {
    no: '01',
    title: 'Understand',
    text: 'We start by listening — to your brand, your audience and the outcome you need. Every strong idea begins with the right question.',
  },
  {
    no: '02',
    title: 'Strategise',
    text: 'We turn insight into direction: a clear plan, a sharp creative idea and the channels that will carry it furthest.',
  },
  {
    no: '03',
    title: 'Create',
    text: 'Concepts, content and experiences crafted with care — where strategy becomes something people can see and feel.',
  },
  {
    no: '04',
    title: 'Execute',
    text: 'Detail-obsessed delivery, on screen and on ground. We manage the moving parts so the work lands exactly as imagined.',
  },
  {
    no: '05',
    title: 'Impact',
    text: 'We measure what matters and learn from it — so every idea moves people, and every project moves your brand forward.',
  },
] as const
