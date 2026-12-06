/**
 * The wind over the entry screen's snow: a steady breeze to the right that gusts and
 * lulls (a few slow, smooth waves summed, never a jolt). Shared by the 2D snow and the
 * 3D snowflakes so they blow together. t in seconds; roughly -0.2 (calm) to 1.3 (gust).
 */
export const windAt = (t: number) => 0.55 + 0.35 * Math.sin(t * 0.21) + 0.25 * Math.sin(t * 0.53 + 1.3) + 0.12 * Math.sin(t * 1.7 + 0.4)
