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
// Foundations use the same perspective on every zoom level. Coordinates are
// at the front of the sprite, and ground distances use an elliptical footprint.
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
  x: number,
  y: number,
  plots: Clearing[],
  width = 106,
  art = 'terrace',
) {
  return {
    id,
    name,
    cost,
    x,
    y,
    width,
    height: Math.round((width * 112) / 106),
    art,
    plots: plots.map((plot) => ({ ...plot, id: id + '-' + plot.id, x: x + plot.x, y: y + plot.y })),
  };
}

// The center is a landing where construction can begin immediately after purchase.
export const TERRITORIES = [
  territory('meadow', 'Цветочная терраса', 100, 157, 54, [
    { id: 'hazel', name: 'Орешник', kind: 'grove', x: -26, y: 2, radius: 13, cost: 15 },
    { id: 'granite', name: 'Гранитные валуны', kind: 'rocks', x: 24, y: 2, radius: 14, cost: 25 },
    { id: 'birches', name: 'Берёзовая роща', kind: 'grove', x: -3, y: -16, radius: 13, cost: 30 },
    { id: 'boulders', name: 'Каменная осыпь', kind: 'rocks', x: 1, y: 22, radius: 13, cost: 35 },
  ]),
  territory(
    'cove',
    'Янтарный берег',
    220,
    -58,
    47,
    [
      { id: 'shale', name: 'Сланцевые глыбы', kind: 'rocks', x: -25, y: 1, radius: 14, cost: 25 },
      { id: 'copse', name: 'Густая роща', kind: 'grove', x: 25, y: 3, radius: 14, cost: 35 },
      { id: 'amber', name: 'Янтарные камни', kind: 'rocks', x: 1, y: -16, radius: 12, cost: 40 },
      { id: 'thicket', name: 'Лесная чаща', kind: 'grove', x: -3, y: 22, radius: 13, cost: 45 },
    ],
    106,
    'cove',
  ),
  territory(
    'pine',
    'Сосновый остров',
    480,
    -192,
    48,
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
    296,
    54,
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
    466,
    54,
    [
      { id: 'limestone', name: 'Известняковые скалы', kind: 'rocks', x: -36, y: -1, radius: 15, cost: 125 },
      { id: 'acacia', name: 'Заросли акации', kind: 'grove', x: 35, y: 3, radius: 15, cost: 140 },
      { id: 'sandstone', name: 'Плиты песчаника', kind: 'rocks', x: 0, y: -25, radius: 15, cost: 155 },
      { id: 'woods', name: 'Роща на склоне', kind: 'grove', x: -4, y: 32, radius: 15, cost: 170 },
    ],
    162,
  ),
];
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

export function newBuilding(slot: number, type: string, now: number, x: number, y: number): Building {
  const base = { slot, type, x, y, level: 1 };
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

// Point-in-polygon plus exact distance to each edge in ground coordinates.
// Testing the whole foundation prevents its sides hanging over cliffs.
function fitsOnGrass(x: number, y: number, radius: number, shore: number[][]) {
  let inside = false;
  const py = y / DEPTH_SCALE;
  for (let i = 0, j = shore.length - 1; i < shore.length; j = i++) {
    const [ax, ay] = shore[j],
      [bx, by] = shore[i];
    const dx = bx - ax,
      dy = (by - ay) / DEPTH_SCALE;
    const px = x - ax,
      qy = py - ay / DEPTH_SCALE;
    const t = Math.max(0, Math.min(1, (px * dx + qy * dy) / (dx * dx + dy * dy)));
    if ((px - t * dx) ** 2 + (qy - t * dy) ** 2 < radius * radius) return false;
    if (ay > y !== by > y && x < ax + ((y - ay) * dx) / (by - ay)) inside = !inside;
  }
  return inside;
}

const OLD_TERRACES = [
  { x: 128, y: 55, width: 48, height: 55 },
  { x: 180, y: 49, width: 42, height: 54 },
];
const OLD_TERRACE_SHORES = OLD_TERRACES.map(terraceShore);

export function migrateBuildingPosition(
  type: string,
  x: number,
  y: number,
  territories: number,
): [number, number] | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x >= 0 && x <= 95) return [x, y];
  const radius = foundationRadius(type);
  const region = OLD_TERRACE_SHORES.findIndex((shore) =>
    fitsOnGrass(x, foundationY(y, radius), radius, shore),
  );
  if (region < 0 || region >= territories) return null;
  // Translate all foundations on a purchased terrace together, preserving their spacing.
  return [
    x - OLD_TERRACES[region].x + TERRITORIES[region].x,
    y - OLD_TERRACES[region].y + TERRITORIES[region].y,
  ];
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

export function placementCheck(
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
  const region = TERRITORIES.findIndex((t) => Math.abs(x - t.x) <= t.width / 2);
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
    if (b.slot !== ignoreSlot && foundationsOverlap(x, centerY, radius, b, foundationRadius(b.type))) {
      return { ok: false as const, x, y, message: 'Слишком близко к другой постройке.' };
    }
  }
  return { ok: true as const, x, y, message: 'Здесь можно разместить постройку.' };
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
  const building = newBuilding(slot, type, recordTime(state, now), spot.x, spot.y);
  const first = !state.buildings.some((item) => item.type === type);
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
  return construct(state, slot, type, ...LEGACY_SITES[slot], now);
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
  return { ok: true as const, building, message: 'Постройка перенесена.' };
}
