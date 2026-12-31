// Static world layout: points of interest, roads, regions.

export const WORLD_HALF = 800; // world spans [-800, 800] on x and z
export const CELL = 4; // terrain grid resolution (meters)
export const WATER_LEVEL = 0;

export type POIKind =
  | 'village' | 'camp' | 'dungeon' | 'ruin' | 'shrine' | 'stone' | 'lair' | 'farm' | 'tower' | 'mine' | 'rift';

export interface POI {
  id: string;
  name: string;
  kind: POIKind;
  x: number;
  z: number;
  /** radius over which terrain gets flattened (0 = none) */
  flatten: number;
  /** discovery radius */
  discover: number;
}

export const POIS: POI[] = [
  { id: 'oakvale', name: 'Oakvale', kind: 'village', x: 0, z: 150, flatten: 85, discover: 90 },
  { id: 'farms', name: 'Brightfield Farms', kind: 'farm', x: -120, z: 255, flatten: 55, discover: 60 },
  { id: 'banditcamp', name: 'Redfang Hideout', kind: 'camp', x: -360, z: 30, flatten: 38, discover: 70 },
  { id: 'huntercamp', name: "Bram's Hunting Lodge", kind: 'camp', x: 70, z: -200, flatten: 22, discover: 40 },
  { id: 'barrow', name: 'Hollowpeak Barrow', kind: 'dungeon', x: 140, z: -430, flatten: 28, discover: 55 },
  { id: 'watchtower', name: 'Greywatch Tower', kind: 'tower', x: 360, z: -70, flatten: 24, discover: 45 },
  { id: 'lakeshrine', name: 'Shrine of the Still Water', kind: 'shrine', x: 300, z: 340, flatten: 16, discover: 40 },
  { id: 'stones', name: 'The Warden Stones', kind: 'stone', x: -150, z: -110, flatten: 20, discover: 35 },
  { id: 'trolllair', name: 'Frostjaw Hollow', kind: 'lair', x: -240, z: -470, flatten: 26, discover: 50 },
  { id: 'spidergrove', name: 'Webwood Thicket', kind: 'lair', x: 430, z: 120, flatten: 20, discover: 45 },
  { id: 'oldruins', name: 'Sunken Keep Ruins', kind: 'ruin', x: -420, z: 330, flatten: 30, discover: 50 },
  { id: 'saltmere', name: 'Saltmere', kind: 'village', x: 385, z: 250, flatten: 48, discover: 60 },
  { id: 'gnarlroot', name: 'Gnarlroot Warren', kind: 'camp', x: 470, z: 470, flatten: 34, discover: 55 },
  { id: 'cinderrift', name: 'The Cinder Rift', kind: 'rift', x: 400, z: -290, flatten: 32, discover: 55 },
  { id: 'arena', name: 'The Highcrest Pit', kind: 'camp', x: -429, z: 221, flatten: 26, discover: 45 },
  { id: 'ironhold', name: 'Ironhold Mine', kind: 'mine', x: -330, z: -230, flatten: 26, discover: 45 },
  // ---- expansion 3
  { id: 'highcrest', name: 'Highcrest', kind: 'village', x: -510, z: 140, flatten: 62, discover: 75 },
  { id: 'sunfall', name: 'Sunfall Monastery', kind: 'ruin', x: -170, z: 480, flatten: 30, discover: 50 },
  { id: 'thornwall', name: 'Thornwall Keep', kind: 'dungeon', x: 520, z: -430, flatten: 34, discover: 60 },
  { id: 'mirefen', name: 'Mirefen Bog', kind: 'lair', x: 540, z: 10, flatten: 36, discover: 55 },
  { id: 'blackwater', name: 'Blackwater Den', kind: 'camp', x: -300, z: 480, flatten: 28, discover: 50 },
  { id: 'warcamp', name: 'Gorebrand Warcamp', kind: 'camp', x: -520, z: -330, flatten: 36, discover: 60 },
  { id: 'wenncamp', name: "Wenn's Last Camp", kind: 'camp', x: -40, z: -470, flatten: 14, discover: 35 },
  // ---- expansion 4: the frozen north
  { id: 'frostholm', name: 'Frostholm', kind: 'village', x: 600, z: -620, flatten: 72, discover: 75 },
  { id: 'rimehold', name: 'Rimehold Barrow', kind: 'dungeon', x: 220, z: -600, flatten: 26, discover: 50 },
  { id: 'ashvale', name: 'Ashvale', kind: 'ruin', x: -560, z: 600, flatten: 36, discover: 55 },
  { id: 'giantsrest', name: "Grumbold's Rest", kind: 'camp', x: 640, z: 280, flatten: 28, discover: 50 },
  // ---- legendary hunts
  { id: 'eyrie', name: 'Stormcrag Eyrie', kind: 'lair', x: -700, z: -200, flatten: 26, discover: 60 },
  { id: 'ossuary', name: 'The Ossuary Field', kind: 'lair', x: 300, z: 620, flatten: 40, discover: 60 },
  { id: 'ironbellypit', name: "Ironbelly's Pit", kind: 'lair', x: 700, z: -260, flatten: 32, discover: 55 },
  { id: 'moonfang', name: 'Moonfang Glade', kind: 'lair', x: -620, z: -40, flatten: 28, discover: 50 },
  { id: 'weepingchapel', name: 'The Weeping Chapel', kind: 'ruin', x: -60, z: 660, flatten: 26, discover: 50 },
  { id: 'duskspire', name: 'Duskspire', kind: 'dungeon', x: 150, z: 500, flatten: 34, discover: 70 },
  { id: 'obelisk_ash', name: 'The Obelisk of Ash', kind: 'ruin', x: 150, z: -120, flatten: 18, discover: 45 },
  { id: 'obelisk_grief', name: 'The Obelisk of Grief', kind: 'ruin', x: -250, z: 300, flatten: 18, discover: 45 },
  { id: 'obelisk_bone', name: 'The Obelisk of Bone', kind: 'ruin', x: 520, z: 330, flatten: 18, discover: 45 },
];

/** Mountain roads cut as graded passes: the terrain is levelled along them from one end's height to the other's. */
export const PASS_ROADS: [number, number][][] = [
  [[520, -430], [560, -530], [600, -620]],
  [[140, -430], [180, -520], [220, -600]],
];

export const LAKE = { x: 250, z: 230, r: 105 };

/** Road polylines (x,z pairs). */
export const ROADS: [number, number][][] = [
  // the south road -> the black tower of Duskspire
  [[10, 400], [70, 440], [130, 480], [150, 490]],
  // south road into the village (player start)
  [[0, 520], [10, 400], [0, 300], [0, 150]],
  // village -> north -> hunter lodge -> barrow
  [[0, 150], [20, 40], [40, -80], [70, -200], [100, -310], [140, -430]],
  // village -> west -> bandit camp
  [[0, 150], [-100, 120], [-220, 80], [-360, 30]],
  // village -> farms
  [[0, 150], [-60, 210], [-120, 255]],
  // village -> east -> watchtower
  [[0, 150], [120, 100], [240, 20], [360, -70]],
  // east road -> lake shrine (around the lake)
  [[120, 100], [150, 260], [220, 350], [300, 340]],
  // stones path
  [[20, 40], [-60, -40], [-150, -110]],
  // to troll lair
  [[-150, -110], [-200, -280], [-240, -470]],
  // ruins
  [[-220, 80], [-330, 210], [-420, 330]],
  // east road -> Saltmere -> Gnarlroot
  [[240, 20], [330, 120], [385, 250], [430, 360], [470, 470]],
  // watchtower -> Cinder Rift
  [[360, -70], [390, -180], [400, -290]],
  // warden stones -> Ironhold Mine
  [[-150, -110], [-250, -170], [-330, -230]],
  // ---- expansion 3
  [[-360, 30], [-440, 80], [-510, 140]],
  [[-420, 330], [-470, 240], [-510, 140]],
  [[10, 400], [-80, 450], [-170, 480]],
  [[400, -290], [460, -360], [520, -430]],
  [[360, -70], [450, -40], [540, 10]],
  [[-420, 330], [-360, 410], [-300, 480]],
  [[-330, -230], [-430, -280], [-520, -330]],
  [[70, -200], [20, -330], [-40, -470]],
  // ---- expansion 4
  [[-300, 480], [-430, 560], [-560, 600]],
  [[385, 250], [520, 265], [640, 280]],
];

ROADS.push(...PASS_ROADS);
