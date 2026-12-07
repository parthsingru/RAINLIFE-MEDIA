/**
 * The rooms of the RAINLIFE MEDIA HQ walk, one per section, in walking order. Shared by
 * the page (rail, floor map) and the 3D office (the name plates by each door), so the
 * names always match. Index n is room n of the building, except that the Entrance
 * (Step inside) is read on the lobby's first wall.
 */
export const HQ_ROOM_LIST = [
  { id: 'step-inside', name: 'Entrance' },
  { id: 'about', name: 'Lobby' },
  { id: 'expertise', name: 'Studio' },
  { id: 'work', name: 'Screening room' },
  { id: 'ips', name: 'IP hall' },
  { id: 'events', name: 'Events room' },
  { id: 'approach', name: 'Workshop' },
  { id: 'contact', name: 'Brand room' },
] as const
