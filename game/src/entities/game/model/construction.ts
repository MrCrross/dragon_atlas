import { farms } from './farms';
import { foodElements } from './food';
import { addPlayerXp, buildingUnlock, ISLAND_LEVELS, playerLevel } from './progression';
import { facilities, facilityPlans, legacyFacilitySites } from './facilities';
import { SPECIES, STARTERS, elementHomes } from './species';
import { tutorial } from './tutorial';
import { lookup, recordTime, reject } from './world';
import type { Building, GameState, Plan } from './types';

// In older saves the building's ID also identified its fixed position.
export const LEGACY_SITES: [number, number][] = [
  [36, 46],
  [59, 43],
  [47, 63],
  [68, 62],
  [28, 63],
  [47, 31],
  [18, 47],
  [57, 76],
  [77, 47],
  [29, 30],
];
export const PLOT_COUNT = LEGACY_SITES.length;
export const PLACEMENT_STEP = 1;
// The outer rows have wider islands. Leave water between the illustrated cliffs and surf.
const MIDDLE_ROW_SPACING = 132;
const OUTER_ROW_SPACING = 168;
const ROW_SPACING = 144;
// Outline of the grass on assets/settlement/island.webp, in map percentages.
const SHORE = [
  [10, 34],
  [15, 28],
  [18, 23],
  [24, 20],
  [32, 17.5],
  [45, 17],
  [63, 16.5],
  [78, 16],
  [84, 20],
  [89, 24.5],
  [91, 31],
  [90.8, 40],
  [91.5, 46],
  [89.5, 53],
  [90, 62],
  [88, 67],
  [83, 70.5],
  [79, 74.5],
  [71, 75.5],
  [67, 79],
  [60, 80],
  [52, 79],
  [43, 81],
  [39, 79.5],
  [32, 78],
  [27, 76.5],
  [21, 72.5],
  [17, 67],
  [15, 64],
  [10, 61],
  [9.5, 54],
  [10.5, 45],
  [10, 40],
];
// Coordinates mark the front of the foundation. Scale the y-axis to measure distances on the ground.
const DEPTH_SCALE = 0.68;
const HABITAT_RADIUS = 6.8;
const FARM_RADIUS = 6.3;
const LANDMARKS = [
  { x: 90, y: 94, radius: 6.6, name: 'причал' },
  { x: 84.6, y: 82.8, radius: 3.4, name: 'лестница к причалу' },
  { x: 88, y: 51, radius: 4.7, name: 'ягодное дерево' },
  { x: 51.5, y: 51, radius: 2, name: 'указатель' },
];
interface Clearing {
  id: string;
  name: string;
  kind: 'grove' | 'rocks';
  x: number;
  y: number;
  radius: number;
  cost: number;
}

function territory(
  id: string,
  name: string,
  cost: number,
  column: number,
  row: number,
  plots: Clearing[],
  width = 126,
  art = 'terrace',
  bridgeFrom: string | null = null,
) {
  const x = 50 + column * (row === 0 ? MIDDLE_ROW_SPACING : OUTER_ROW_SPACING);
  const y = 50 + row * ROW_SPACING;
  return {
    id,
    name,
    cost,
    x,
    y,
    width,
    height: Math.round((width * 112) / 106),
    art,
    bridgeFrom,
    plots: plots.map((plot) => ({ ...plot, id: id + '-' + plot.id, x: x + plot.x, y: y + plot.y })),
  };
}

// The center is a landing where construction can begin immediately after purchase.
export const TERRITORIES = [
  territory('meadow', 'Цветочная терраса', 100, -1, 0, [
    { id: 'hazel', name: 'Орешник', kind: 'grove', x: -26, y: 2, radius: 13, cost: 15 },
    { id: 'granite', name: 'Гранитные валуны', kind: 'rocks', x: 24, y: 2, radius: 14, cost: 25 },
    { id: 'birches', name: 'Берёзовая роща', kind: 'grove', x: -3, y: -16, radius: 13, cost: 30 },
    { id: 'boulders', name: 'Каменная осыпь', kind: 'rocks', x: 1, y: 22, radius: 13, cost: 35 },
  ]),
  territory(
    'cove',
    'Янтарный берег',
    220,
    1,
    0,
    [
      { id: 'shale', name: 'Сланцевые глыбы', kind: 'rocks', x: -25, y: 1, radius: 14, cost: 25 },
      { id: 'copse', name: 'Густая роща', kind: 'grove', x: 25, y: 3, radius: 14, cost: 35 },
      { id: 'amber', name: 'Янтарные камни', kind: 'rocks', x: 1, y: -16, radius: 12, cost: 40 },
      { id: 'thicket', name: 'Лесная чаща', kind: 'grove', x: -3, y: 22, radius: 13, cost: 45 },
    ],
    126,
    'cove',
  ),
  territory(
    'pine',
    'Сосновый остров',
    480,
    0,
    -1,
    [
      { id: 'pines', name: 'Старые сосны', kind: 'grove', x: -35, y: 2, radius: 14, cost: 55 },
      { id: 'quartz', name: 'Кварцевые валуны', kind: 'rocks', x: 30, y: -1, radius: 14, cost: 65 },
      { id: 'fern', name: 'Заросли папоротника', kind: 'grove', x: -7, y: -23, radius: 14, cost: 75 },
      { id: 'flint', name: 'Кремнёвая осыпь', kind: 'rocks', x: 4, y: 26, radius: 14, cost: 85 },
    ],
    142,
    'cove',
  ),
  territory(
    'wind',
    'Ветряные холмы',
    820,
    0,
    1,
    [
      { id: 'chalk', name: 'Меловые глыбы', kind: 'rocks', x: -34, y: 3, radius: 14, cost: 85 },
      { id: 'juniper', name: 'Можжевеловый лес', kind: 'grove', x: 31, y: 1, radius: 14, cost: 95 },
      { id: 'slabs', name: 'Каменные плиты', kind: 'rocks', x: -4, y: -24, radius: 14, cost: 110 },
      { id: 'willow', name: 'Ивовая роща', kind: 'grove', x: 5, y: 28, radius: 14, cost: 125 },
    ],
    150,
  ),
  territory(
    'sun',
    'Солнечное плато',
    1250,
    -1,
    -1,
    [
      { id: 'limestone', name: 'Известняковые скалы', kind: 'rocks', x: -36, y: -1, radius: 15, cost: 125 },
      { id: 'acacia', name: 'Заросли акации', kind: 'grove', x: 35, y: 3, radius: 15, cost: 140 },
      { id: 'sandstone', name: 'Плиты песчаника', kind: 'rocks', x: 0, y: -25, radius: 15, cost: 155 },
      { id: 'woods', name: 'Роща на склоне', kind: 'grove', x: -4, y: 32, radius: 15, cost: 170 },
    ],
    162,
    'terrace',
    'pine',
  ),
  territory(
    'ivory',
    'Белые скалы',
    1650,
    1,
    -1,
    [
      { id: 'marble', name: 'Мраморные обломки', kind: 'rocks', x: -34, y: 3, radius: 14, cost: 165 },
      { id: 'spruce', name: 'Еловая роща', kind: 'grove', x: 31, y: 1, radius: 14, cost: 175 },
      { id: 'pebbles', name: 'Белая осыпь', kind: 'rocks', x: -4, y: -24, radius: 14, cost: 190 },
      { id: 'alders', name: 'Ольховая чаща', kind: 'grove', x: 5, y: 28, radius: 14, cost: 205 },
    ],
    150,
    'cove',
    'pine',
  ),
  territory(
    'fern',
    'Папоротниковый остров',
    2050,
    -1,
    1,
    [
      { id: 'thicket', name: 'Папоротниковая чаща', kind: 'grove', x: -36, y: -1, radius: 15, cost: 200 },
      { id: 'slate', name: 'Сланцевые плиты', kind: 'rocks', x: 35, y: 3, radius: 15, cost: 215 },
      { id: 'ferns', name: 'Старые папоротники', kind: 'grove', x: 0, y: -25, radius: 15, cost: 230 },
      { id: 'basalt', name: 'Базальтовый склон', kind: 'rocks', x: -4, y: 32, radius: 15, cost: 245 },
    ],
    162,
    'terrace',
    'wind',
  ),
  territory(
    'lagoon',
    'Лазурная лагуна',
    2500,
    1,
    1,
    [
      { id: 'coral', name: 'Коралловые глыбы', kind: 'rocks', x: -36, y: -1, radius: 15, cost: 235 },
      { id: 'palms', name: 'Пальмовая роща', kind: 'grove', x: 35, y: 3, radius: 15, cost: 250 },
      { id: 'shells', name: 'Ракушечные скалы', kind: 'rocks', x: 0, y: -25, radius: 15, cost: 265 },
      { id: 'mangroves', name: 'Мангровые заросли', kind: 'grove', x: -4, y: 32, radius: 15, cost: 280 },
    ],
    162,
    'cove',
    'wind',
  ),
];

export function territoryAt(x: number, y: number) {
  if (insideShore(x, y, SHORE)) return -1;
  const land = TERRACE_SHORES.findIndex((shore) => insideShore(x, y, shore));
  if (land >= 0) return land;
  const row = Math.round((y - 50) / ROW_SPACING);
  const spacing = row === 0 ? MIDDLE_ROW_SPACING : OUTER_ROW_SPACING;
  const column = Math.round((x - 50) / spacing);
  return TERRITORIES.findIndex((t) => t.x === 50 + column * spacing && t.y === 50 + row * ROW_SPACING);
}
const TERRACE_EDGE = [
  [0.06, 0.43],
  [0.22, 0.31],
  [0.35, 0.19],
  [0.48, 0.16],
  [0.62, 0.2],
  [0.77, 0.32],
  [0.94, 0.43],
  [0.92, 0.51],
  [0.78, 0.65],
  [0.52, 0.79],
  [0.35, 0.72],
  [0.17, 0.62],
  [0.07, 0.52],
];
function terraceShore(t: { x: number; y: number; width: number; height: number }) {
  return TERRACE_EDGE.map(([u, v]) => [t.x + (u - 0.5) * t.width, t.y + (v - 0.5) * t.height]);
}
const TERRACE_SHORES = TERRITORIES.map(terraceShore);

const habitats = [
  ['fire', 'Огонь', 'Огненное жилище'],
  ['water', 'Вода', 'Водное жилище'],
  ['wood', 'Лес', 'Лесное жилище'],
  ['home-wind', 'Ветер', 'Ветренное жилище'],
  ['home-earth', 'Земля', 'Земляное жилище'],
  ['home-metal', 'Металл', 'Металлическое жилище'],
  ['home-energy', 'Энергия', 'Энергетическое жилище'],
  ['home-void', 'Пустота', 'Жилище Пустоты'],
  ['home-light', 'Свет', 'Световое жилище'],
  ['home-shadow', 'Тень', 'Теневое жилище'],
  ['home-legend', 'Легенда', 'Жилище Легенд'],
  ['home-divine', 'Божество', 'Жилище Божеств'],
  ['home-ancient', 'Древ', 'Жилище Древних'],
  ['home-primal', 'Первород', 'Первородное жилище'],
  ['home-tyrant', 'Тиран', 'Жилище Тиранов'],
  ['home-clan', 'Клан', 'Клановое жилище'],
  ['home-steam', 'Пар', 'Паровое жилище'],
  ['home-bloom', 'Цветение', 'Жилище Цветений'],
  ['home-amber', 'Янтарь', 'Янтарное жилище'],
  ['home-aurora', 'Сияние', 'Полярное жилище'],
] as const;

export const BUILDINGS: Record<string, Plan> = {
  ...Object.fromEntries(
    habitats.map(([id, element, name]) => [id, { id, element, name, kind: 'habitat' as const, cost: 45 }]),
  ),
  ...farms,
  ...facilityPlans,
};

export function newBuilding(
  slot: number,
  type: string,
  now: number,
  x: number,
  y: number,
  goldSpent = 0,
): Building {
  const base = { slot, type, x, y, level: 1, goldSpent };
  if (BUILDINGS[type].kind === 'farm')
    return { ...base, kind: 'farm', plots: [{ crop: null, repeatId: null }], workerId: null };
  if (type === 'hatchery') return { ...base, kind: 'facility', type, eggs: [null] };
  if (type === 'den') return { ...base, kind: 'facility', type, breeding: null };
  return {
    ...base,
    kind: 'habitat',
    residents: [],
    storedGold: 0,
    goldHourRemainder: 0,
    producedAt: now,
    rushReadyAt: 0,
  };
}

export function startingBuildings(now: number): Building[] {
  const buildings: Building[] = STARTERS.map((id, slot) => {
    const building = newBuilding(slot, SPECIES[id].affinities[0], now, ...LEGACY_SITES[slot]);
    if (building.kind !== 'habitat') throw new Error('Invalid starter habitat');
    building.residents.push(id);
    building.storedGold = 6;
    return building;
  });
  buildings.push(newBuilding(3, 'farm', now, ...LEGACY_SITES[3]));
  return buildings;
}

export function buildingAt(state: GameState, slot: number) {
  return state.buildings.find((building) => building.slot === slot);
}

export function habitatMatches(
  type: string,
  dragon: Pick<GameState['dragons'][number], 'species' | 'awakenedAt'>,
) {
  if (type.startsWith('home-'))
    return foodElements(dragon).some((element) => element === BUILDINGS[type]?.element);
  return SPECIES[dragon.species].affinities.includes(type);
}

export function habitatStyle(type: string) {
  const element = BUILDINGS[type]?.element;
  return type.startsWith('home-') && element ? (elementHomes[element] ?? 'wood') : type;
}

function foundationRadius(type: string) {
  if (type === 'hatchery' || type === 'den') return legacyFacilitySites[type].radius;
  return BUILDINGS[type].kind === 'farm' ? FARM_RADIUS : HABITAT_RADIUS;
}

function foundationY(y: number, radius: number) {
  return y - radius * DEPTH_SCALE + 0.5;
}

// The closest point in the diamond's metric is an endpoint or a crossing of either axis.
function diamondEdgeDistance(ax: number, ay: number, bx: number, by: number) {
  let distance = Math.min(Math.abs(ax) + Math.abs(ay), Math.abs(bx) + Math.abs(by));
  if (ax * bx < 0) distance = Math.min(distance, Math.abs((ay * bx - by * ax) / (bx - ax)));
  if (ay * by < 0) distance = Math.min(distance, Math.abs((ax * by - bx * ay) / (by - ay)));
  return distance;
}

// Point-in-polygon plus an exact edge check to keep the entire foundation on shore.
function fitsOnGrass(x: number, y: number, radius: number, shore: number[][], diamond = false) {
  let inside = false;
  const py = y / DEPTH_SCALE;
  for (let i = 0, j = shore.length - 1; i < shore.length; j = i++) {
    const [ax, ay] = shore[j],
      [bx, by] = shore[i];
    const dx = bx - ax,
      dy = (by - ay) / DEPTH_SCALE;
    const px = x - ax,
      qy = py - ay / DEPTH_SCALE;
    if (diamond) {
      if (diamondEdgeDistance(px, qy, px - dx, qy - dy) < radius) return false;
    } else {
      const t = Math.max(0, Math.min(1, (px * dx + qy * dy) / (dx * dx + dy * dy)));
      if ((px - t * dx) ** 2 + (qy - t * dy) ** 2 < radius * radius) return false;
    }
    if (ay > y !== by > y && x < ax + ((y - ay) * dx) / (by - ay)) inside = !inside;
  }
  return inside;
}

const OLD_TERRACES = [
  { x: 128, y: 55, width: 48, height: 55 },
  { x: 180, y: 49, width: 42, height: 54 },
];
const OLD_TERRACE_SHORES = OLD_TERRACES.map(terraceShore);

export const LINEAR_ISLANDS = [
  { x: 157, y: 54, width: 106 },
  { x: -58, y: 47, width: 106 },
  { x: -192, y: 48, width: 142 },
  { x: 296, y: 54, width: 150 },
  { x: 466, y: 54, width: 162 },
];
const WIDE_GRID_ISLANDS = [
  [-115, 50],
  [215, 50],
  [50, -100],
  [50, 200],
  [-115, -100],
  [215, -100],
  [-115, 200],
  [215, 200],
].map(([x, y], index) => ({
  x,
  y,
  width: index < 2 ? 106 : TERRITORIES[index].width,
  height: index < 2 ? 112 : TERRITORIES[index].height,
}));
const COMPACT_GRID_ISLANDS = TERRITORIES.map(({ x, y, width, height }) => ({
  x: 50 + Math.sign(x - 50) * 132,
  y: 50 + Math.sign(y - 50) * 102,
  width,
  height,
}));
const COMPACT_GRID_SHORES = COMPACT_GRID_ISLANDS.map(terraceShore);

export function migrateBuildingPosition(
  type: string,
  x: number,
  y: number,
  territories: number,
  version: number,
  legacyPosition: boolean,
): [number, number] | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (version < 7 && x >= 0 && x <= 95) return [x, y];
  const radius = foundationRadius(type);
  const centerY = legacyPosition ? foundationY(y, radius) : foundationCenterY(type, y);
  let former: { x: number; y: number }[];
  let region: number;
  if (version < 7) {
    former = OLD_TERRACES;
    region = OLD_TERRACE_SHORES.findIndex((shore) => fitsOnGrass(x, centerY, radius, shore));
  } else if (version < 16) {
    former = LINEAR_ISLANDS;
    region = LINEAR_ISLANDS.findIndex((island) => Math.abs(x - island.x) <= island.width / 2);
  } else if (version === 16) {
    former = WIDE_GRID_ISLANDS;
    region = WIDE_GRID_ISLANDS.findIndex(
      (island) =>
        Math.abs(x - island.x) <= island.width / 2 && Math.abs(centerY - island.y) <= island.height / 2,
    );
  } else {
    if (insideShore(x, centerY, SHORE)) return [x, y];
    former = COMPACT_GRID_ISLANDS;
    region = COMPACT_GRID_SHORES.findIndex((shore) => insideShore(x, centerY, shore));
  }
  if (version >= 7 && region < 0) return [x, y];
  if (region < 0 || region >= territories) return null;
  // Keep each foundation at the same offset within the island that originally contained it.
  return [x - former[region].x + TERRITORIES[region].x, y - former[region].y + TERRITORIES[region].y];
}

function foundationsOverlap(
  x: number,
  centerY: number,
  radius: number,
  other: { x: number; y: number },
  otherRadius: number,
) {
  const dx = other.x - x;
  const dy = (foundationY(other.y, otherRadius) - centerY) / DEPTH_SCALE;
  return dx * dx + dy * dy < (radius + otherRadius) ** 2;
}

export function legacyPlacementCheck(
  state: Pick<GameState, 'buildings' | 'territories' | 'clearedPlots'>,
  type: string,
  x: number,
  y: number,
  ignoreSlot: number | null = null,
) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false as const, x: null, y: null, message: 'Выберите место на карте.' };
  }
  x = Math.round(x * 2) / 2;
  y = Math.round(y * 2) / 2;
  if (!lookup(BUILDINGS, type)) return { ok: false as const, x, y, message: 'Неизвестная постройка.' };
  const radius = foundationRadius(type);
  const centerY = foundationY(y, radius);
  const region = territoryAt(x, centerY);
  if (region >= 0) {
    if (!fitsOnGrass(x, centerY, radius, TERRACE_SHORES[region]))
      return { ok: false as const, x, y, message: 'Здесь мало суши для постройки.' };
    if (region >= state.territories)
      return { ok: false as const, x, y, message: 'Сначала купите этот остров.' };
    for (const plot of TERRITORIES[region].plots) {
      if (
        !state.clearedPlots.includes(plot.id) &&
        foundationsOverlap(x, centerY, radius, plot, plot.radius)
      ) {
        return { ok: false as const, x, y, message: 'Сначала расчистите участок «' + plot.name + '».' };
      }
    }
  } else if (!fitsOnGrass(x, centerY, radius, SHORE)) {
    return { ok: false as const, x, y, message: 'Здесь мало суши для постройки.' };
  }
  for (const site of LANDMARKS) {
    if (foundationsOverlap(x, centerY, radius, site, site.radius)) {
      return { ok: false as const, x, y, message: 'Здесь находится ' + site.name + '.' };
    }
  }
  for (const b of state.buildings) {
    if (
      b.slot !== ignoreSlot &&
      (b.legacyPosition
        ? foundationsOverlap(x, centerY, radius, b, foundationRadius(b.type))
        : touchesCircle(b.x, foundationCenterY(b.type, b.y), foundationRadius(b.type), x, centerY, radius))
    ) {
      return { ok: false as const, x, y, message: 'Слишком близко к другой постройке.' };
    }
  }
  return { ok: true as const, x, y, message: 'Здесь можно разместить постройку.' };
}

function insideShore(x: number, y: number, shore: number[][]) {
  let inside = false;
  for (let i = 0, j = shore.length - 1; i < shore.length; j = i++) {
    const [ax, ay] = shore[j];
    const [bx, by] = shore[i];
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
  }
  return inside;
}

function foundationCenterY(type: string, y: number) {
  return y - foundationRadius(type) * DEPTH_SCALE;
}

export function buildingFootprint(type: string, x: number, y: number) {
  const radius = foundationRadius(type);
  const height = 2 * radius * DEPTH_SCALE;
  return { x: x - radius, y: y - height, width: 2 * radius, height };
}

function touchesCircle(x: number, y: number, radius: number, cx: number, cy: number, circleRadius: number) {
  const dx = Math.abs(cx - x),
    dy = Math.abs(cy - y) / DEPTH_SCALE;
  if (dx + dy <= radius) return true;
  // Project onto the nearest edge of the diamond, clamped to its endpoints.
  const edgeX = Math.max(0, Math.min(radius, (dx - dy + radius) / 2));
  return (dx - edgeX) ** 2 + (dy - (radius - edgeX)) ** 2 < circleRadius ** 2;
}

type BuildingGround = Pick<GameState, 'buildings' | 'territories' | 'clearedPlots'>;

function placementIssue(
  state: BuildingGround,
  type: string,
  x: number,
  y: number,
  region: number,
  ignoreSlot: number | null,
) {
  const radius = foundationRadius(type);
  const centerY = foundationCenterY(type, y);
  const shore = TERRACE_SHORES[region] ?? SHORE;
  if (!fitsOnGrass(x, centerY, radius, shore, true)) return 'Здесь мало суши для постройки.';
  if (region >= state.territories) return 'Сначала купите этот остров.';
  const plot = TERRITORIES[region]?.plots.find(
    (item) =>
      !state.clearedPlots.includes(item.id) && touchesCircle(x, centerY, radius, item.x, item.y, item.radius),
  );
  if (plot) return 'Сначала расчистите участок «' + plot.name + '».';
  const site = LANDMARKS.find((item) =>
    touchesCircle(x, centerY, radius, item.x, foundationY(item.y, item.radius), item.radius),
  );
  if (site) return 'Здесь находится ' + site.name + '.';
  const occupied = state.buildings.some((b) => {
    if (b.slot === ignoreSlot) return false;
    const otherRadius = foundationRadius(b.type);
    if (b.legacyPosition) {
      return touchesCircle(x, centerY, radius, b.x, foundationY(b.y, otherRadius), otherRadius);
    }
    const distance = Math.abs(b.x - x) + Math.abs(foundationCenterY(b.type, b.y) - centerY) / DEPTH_SCALE;
    return distance < radius + otherRadius;
  });
  return occupied ? 'Основание пересекается с другой постройкой.' : null;
}

export function placementCheck(
  state: BuildingGround,
  type: string,
  x: number,
  y: number,
  ignoreSlot: number | null = null,
) {
  if (!Number.isFinite(x) || !Number.isFinite(y))
    return { ok: false as const, x: null, y: null, message: 'Выберите место на карте.' };
  x = PLACEMENT_STEP * Math.round(x / PLACEMENT_STEP);
  y = PLACEMENT_STEP * Math.round(y / PLACEMENT_STEP);
  if (!lookup(BUILDINGS, type)) return { ok: false as const, x, y, message: 'Неизвестная постройка.' };
  const region = territoryAt(x, foundationCenterY(type, y));
  const issue = placementIssue(state, type, x, y, region, ignoreSlot);
  return issue
    ? { ok: false as const, x, y, message: issue }
    : { ok: true as const, x, y, message: 'Здесь можно разместить постройку.' };
}

export function constructionCells(
  state: BuildingGround,
  type: string,
  slot: number | null = null,
  region?: number,
) {
  const cells: { x: number; y: number }[] = [];
  if (!lookup(BUILDINGS, type)) return cells;
  const { width, height } = buildingFootprint(type, 0, 0);
  for (let i = -1; i < state.territories; i++) {
    if (region !== undefined && i !== region) continue;
    const shore = TERRACE_SHORES[i] ?? SHORE;
    const left = Math.ceil(Math.min(...shore.map(([x]) => x)) + width / 2);
    const right = Math.floor(Math.max(...shore.map(([x]) => x)) - width / 2);
    const top = Math.ceil(Math.min(...shore.map(([, y]) => y)) + height);
    const bottom = Math.floor(Math.max(...shore.map(([, y]) => y)));
    for (let y = top; y <= bottom; y += PLACEMENT_STEP) {
      for (let x = left; x <= right; x += PLACEMENT_STEP) {
        if (!placementIssue(state, type, x, y, i, slot) && territoryAt(x, y - height / 2) === i)
          cells.push({ x, y });
      }
    }
  }
  return cells;
}

export function expandIsland(state: GameState, id: string, now = Date.now()) {
  if (state.tutorial) return reject('Расширение откроется после первых шагов.');
  const next = TERRITORIES[state.territories];
  if (!next || next.id !== id) return reject('Этот остров сейчас нельзя купить.');
  const required = ISLAND_LEVELS[state.territories];
  if (playerLevel(state) < required)
    return reject('Для покупки острова нужен уровень игрока ' + required + '.');
  if (state.gold < next.cost) return reject('Для покупки острова не хватает золота.');
  recordTime(state, now);
  state.gold -= next.cost;
  state.territories++;
  addPlayerXp(state, 15);
  return { ok: true as const, message: 'Куплен остров «' + next.name + '».' };
}

export function clearPlot(state: GameState, id: string, now = Date.now()) {
  const plot = TERRITORIES.slice(0, state.territories)
    .flatMap((island) => island.plots)
    .find((p) => p.id === id);
  if (!plot) return reject('Участок недоступен для расчистки.');
  if (state.clearedPlots.includes(id)) return reject('Участок уже расчищен.');
  if (state.gold < plot.cost) return reject('Для расчистки не хватает золота.');
  recordTime(state, now);
  state.gold -= plot.cost;
  state.clearedPlots.push(id);
  addPlayerXp(state, 5);
  return { ok: true as const, message: 'Участок «' + plot.name + '» расчищен.' };
}

function construct(state: GameState, slot: number, type: string, x: number, y: number, now: number) {
  if (!tutorial.canBuild(state, type)) return reject('Сначала завершите текущий шаг обучения.');
  const plan = BUILDINGS[type];
  const spot = placementCheck(state, type, x, y);
  if (!spot.ok) return spot;
  const required = buildingUnlock(type);
  if (playerLevel(state) < required) return reject('Для постройки нужен уровень игрока ' + required + '.');
  if (type === 'den' && facilities.capacity(state, 'den') === 0)
    return reject('Вырастите двух драконов до 6-го уровня, чтобы получить Логово разведения.');
  if ((type === 'hatchery' || type === 'den') && facilities.available(state, type) <= 0)
    return reject('Дополнительные постройки открываются за прохождение экспедиций.');
  if (state.gold < plan.cost) return reject('Недостаточно золота для строительства.');
  const building = newBuilding(slot, type, recordTime(state, now), spot.x, spot.y, plan.cost);
  const first = !state.demolishedLevels[type] && !state.buildings.some((item) => item.type === type);
  state.gold -= plan.cost;
  state.buildings.push(building);
  if (first) addPlayerXp(state, 5);
  if (type === 'hatchery') tutorial.advance(state, 'build-hatchery');
  if (type === 'den') tutorial.advance(state, 'build-den');
  state.buildings.sort((a, b) => a.slot - b.slot);
  if (type === 'fire') tutorial.advance(state, 'build-fire');
  if (type === 'farm') tutorial.advance(state, 'build-farm');
  if (type === 'water') tutorial.advance(state, 'build-water');
  return { ok: true as const, building, message: 'Строительство завершено.' };
}

export function build(state: GameState, slot: number, type: string, now = Date.now()) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= PLOT_COUNT) return reject('Неизвестный участок.');
  if (buildingAt(state, slot)) return reject('Участок уже занят.');
  const [x, y] = LEGACY_SITES[slot];
  if (placementCheck(state, type, x, y).ok) return construct(state, slot, type, x, y, now);
  const distance = (p: { x: number; y: number }) => (p.x - x) ** 2 + (p.y - y) ** 2;
  const spot = constructionCells(state, type, null, -1).sort((a, b) => distance(a) - distance(b))[0];
  return construct(state, slot, type, spot?.x ?? x, spot?.y ?? y, now);
}

export function buildAt(state: GameState, type: string, x: number, y: number, now = Date.now()) {
  // IDs are independent of coordinates. Keep IDs used by existing saves and UI.
  const ids = new Set(state.buildings.map((b) => b.slot));
  let slot = 0;
  if ((type === 'hatchery' || type === 'den') && facilities.building(state, type)) {
    // The reward appears after the already placed building in the nursery.
    slot = Math.max(...ids) + 1;
  } else {
    while (ids.has(slot)) slot++;
  }
  return construct(state, slot, type, x, y, now);
}

export function moveBuilding(state: GameState, slot: number, x: number, y: number, now = Date.now()) {
  const building = buildingAt(state, slot);
  if (!building) return reject('Постройка не найдена.');
  const spot = placementCheck(state, building.type, x, y, slot);
  if (!spot.ok) return spot;
  recordTime(state, now);
  building.x = spot.x;
  building.y = spot.y;
  delete building.legacyPosition;
  return { ok: true as const, building, message: 'Постройка перенесена.' };
}
