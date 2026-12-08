/**
 * The HQ's plan from above: the rooms stand round a planted courtyard, joined door to door
 * by glass links. Shared by the 3D office (three/hq.ts, which builds each room in its own
 * straight line and then turns it into place) and the page's floor map (HqWalk).
 * Coordinates are the building's own: x across, z away from the plaza (−z), in metres.
 */
/** room i: (centre x, centre z, turn about y); 0 is the plaza, the lobby stays straight in */
export const HQ_PLAN: [number, number, number][] = [
  [0, 6, 0],
  [0, -9, 0], // lobby, straight in from the glass front
  [17, -31, -Math.PI / 2], // studio, east
  [41, -31, -Math.PI / 2], // screening room
  [58, -48, 0], // IP hall, down the far side
  [58, -72, 0], // events room
  [41, -89, Math.PI / 2], // workshop, back west
  [17, -89, Math.PI / 2], // brand room, with the roof terrace
]
/** the glass links, door to door (x, z): link i runs from room i+1's far door to room i+2's near one */
export const HQ_LINKS: [number, number][][] = [
  [[0, -18], [0, -31], [8, -31]],
  [[26, -31], [32, -31]],
  [[50, -31], [58, -31], [58, -39]],
  [[58, -57], [58, -63]],
  [[58, -81], [58, -89], [50, -89]],
  [[32, -89], [26, -89]],
]
/** the courtyard inside the loop */
export const HQ_COURT = { x0: 8, x1: 50, z0: -81, z1: -39 }
/** each room's footprint [x0, x1, z0, z1] (the plaza: the forecourt before the glass front) */
export const HQ_FOOT = HQ_PLAN.map(([cx, cz, a], i) => {
  if (i === 0) return [-11, 11, 0, 12]
  const turned = Math.abs(Math.sin(a)) > 0.5
  const hx = turned ? 9 : 8
  const hz = turned ? 8 : 9
  return [cx - hx, cx + hx, cz - hz, cz + hz]
})
