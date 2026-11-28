import { farms } from './farms';
import { SPECIES, STARTERS } from './species';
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
  { x: 76, y: 31, radius: 6.5, name: 'инкубатор' },
  { x: 90, y: 94, radius: 6.6, name: 'причал' },
  { x: 84.6, y: 82.8, radius: 3.4, name: 'лестница к причалу' },
  { x: 13, y: 65, radius: 6.2, name: 'логово разведения' },
  { x: 88, y: 51, radius: 4.7, name: 'ягодное дерево' },
  { x: 51.5, y: 51, radius: 2, name: 'указатель' },
];
// Coordinates stay in the original map's units so existing buildings never shift.
export const TERRITORIES = [
  { id: 'meadow', name: 'Цветочная терраса', cost: 100, x: 128, y: 55, width: 48, height: 55 },
  { id: 'cove', name: 'Янтарный берег', cost: 220, x: 180, y: 49, width: 42, height: 54 },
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
const TERRACE_SHORES = TERRITORIES.map((t) =>
  TERRACE_EDGE.map(([u, v]) => [t.x + (u - 0.5) * t.width, t.y + (v - 0.5) * t.height]),
);

export const BUILDINGS: Record<string, Plan> = {
  fire: { id: 'fire', kind: 'habitat', name: 'Огненное жилище', element: 'Огонь', cost: 45 },
  water: { id: 'water', kind: 'habitat', name: 'Водное жилище', element: 'Вода', cost: 45 },
  wood: { id: 'wood', kind: 'habitat', name: 'Лесное жилище', element: 'Лес', cost: 45 },
  ...farms,
};

export function newBuilding(slot: number, type: string, now: number, x: number, y: number): Building {
  const base = { slot, type, x, y, level: 1 };
  if (BUILDINGS[type].kind === 'farm') return { ...base, kind: 'farm', crop: null };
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

function foundationRadius(type: string) {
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
  state: Pick<GameState, 'buildings' | 'territories'>,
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
  if (x > 95) {
    const region = TERRACE_SHORES.findIndex((shore) => fitsOnGrass(x, centerY, radius, shore));
    if (region < 0) return { ok: false as const, x, y, message: 'Здесь мало суши для постройки.' };
    if (region >= state.territories)
      return { ok: false as const, x, y, message: 'Сначала откройте эту территорию.' };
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
  const next = TERRITORIES[state.territories];
  if (!next || next.id !== id) return reject('Этот участок сейчас нельзя открыть.');
  if (state.gold < next.cost) return reject('Для расширения не хватает золота.');
  recordTime(state, now);
  state.gold -= next.cost;
  state.territories++;
  return { ok: true as const, message: 'Открыта новая территория — ' + next.name + '.' };
}

function construct(state: GameState, slot: number, type: string, x: number, y: number, now: number) {
  const plan = BUILDINGS[type];
  const spot = placementCheck(state, type, x, y);
  if (!spot.ok) return spot;
  if (state.gold < plan.cost) return reject('Недостаточно золота для строительства.');
  const building = newBuilding(slot, type, recordTime(state, now), spot.x, spot.y);
  state.gold -= plan.cost;
  state.buildings.push(building);
  state.buildings.sort((a, b) => a.slot - b.slot);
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
  while (ids.has(slot)) slot++;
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
