import type { FacilityBuilding, FacilityType, GameState } from './types';
import { DEN_DRAGON_LEVEL, LEGACY_EXPEDITIONS } from './progression';

export const facilityTypes = ['hatchery', 'den'] as const;
export const facilityPlans = {
  hatchery: { id: 'hatchery', kind: 'facility', name: 'Инкубатор', element: null, cost: 0 },
  den: { id: 'den', kind: 'facility', name: 'Логово разведения', element: null, cost: 0 },
} as const;

export const legacyFacilitySites: Record<FacilityType, { x: number; y: number; radius: number }> = {
  hatchery: { x: 76, y: 31, radius: 6.5 },
  den: { x: 13, y: 65, radius: 6.2 },
};

const levels = {
  hatchery: [
    { cost: 0, reduction: 0, nests: 1 },
    { cost: 80, reduction: 0, nests: 2 },
    { cost: 180, reduction: 0, nests: 3 },
    { cost: 350, reduction: 5, nests: 3 },
    { cost: 650, reduction: 10, nests: 3 },
    { cost: 1000, reduction: 15, nests: 4 },
    { cost: 1600, reduction: 20, nests: 4 },
    { cost: 2500, reduction: 25, nests: 4 },
    { cost: 3800, reduction: 30, nests: 5 },
    { cost: 5600, reduction: 40, nests: 5 },
  ],
  den: [
    { cost: 0, reduction: 0 },
    { cost: 100, reduction: 20 },
    { cost: 220, reduction: 40 },
    { cost: 420, reduction: 45 },
    { cost: 750, reduction: 50 },
    { cost: 1150, reduction: 55 },
    { cost: 1800, reduction: 60 },
    { cost: 2800, reduction: 63 },
    { cost: 4200, reduction: 66 },
    { cost: 6200, reduction: 70 },
  ],
} as const;
const facilityRewardStages = { hatchery: LEGACY_EXPEDITIONS[2], den: LEGACY_EXPEDITIONS[4] };

function list(state: Pick<GameState, 'buildings'>) {
  return state.buildings.filter((b): b is FacilityBuilding => b.kind === 'facility');
}

function building<T extends FacilityType>(state: Pick<GameState, 'buildings'>, type: T, slot?: number) {
  return state.buildings.find(
    (b): b is Extract<FacilityBuilding, { type: T }> =>
      b.kind === 'facility' && b.type === type && (slot === undefined || b.slot === slot),
  );
}

function upgradeCost(type: FacilityType, level: number) {
  return levels[type][level]?.cost ?? 0;
}

function maxLevel(type: FacilityType) {
  return levels[type].length;
}

function nestCount(level: number) {
  return levels.hatchery[level - 1]?.nests ?? 1;
}

function timeReduction(type: FacilityType, level: number) {
  return levels[type][level - 1]?.reduction ?? 0;
}

function capacity(state: GameState, type: FacilityType) {
  const placed = list(state).filter((building) => building.type === type).length;
  const ready =
    type === 'hatchery' || placed > 0 || state.dragons.filter((d) => d.level >= DEN_DRAGON_LEVEL).length >= 2;
  return Math.max(placed, ready ? 1 + Number(state.expeditionWins.includes(facilityRewardStages[type])) : 0);
}

function available(state: GameState, type: FacilityType) {
  return capacity(state, type) - list(state).filter((b) => b.type === type).length;
}

function reward(stage: number) {
  return facilityTypes.find((type) => facilityRewardStages[type] === stage);
}

export interface EggDestination {
  slot: number;
  nest: number;
}

function freeNest(state: GameState, destination?: EggDestination) {
  if (destination) {
    const hatchery = building(state, 'hatchery', destination.slot);
    return hatchery?.eggs[destination.nest] === null ? { hatchery, nest: destination.nest } : null;
  }
  for (const hatchery of list(state)) {
    if (hatchery.type !== 'hatchery') continue;
    const nest = hatchery.eggs.indexOf(null);
    if (nest >= 0) return { hatchery, nest };
  }
  return null;
}

function jobs(state: GameState) {
  return list(state)
    .flatMap((b) => (b.type === 'hatchery' ? b.eggs : [b.breeding]))
    .filter((job) => job !== null);
}

export function releaseHatchedNest(state: GameState, id: string) {
  for (const hatchery of list(state)) {
    if (hatchery.type !== 'hatchery') continue;
    const nest = hatchery.eggs.findIndex((egg) => egg?.hatchedDragonId === id);
    if (nest < 0) continue;
    hatchery.eggs[nest] = null;
    return;
  }
}

function target(type: FacilityType, slot: number, nest?: number) {
  return [type, slot, nest].filter((value) => value !== undefined).join(':');
}

function allowedTarget(
  value: string | undefined,
): { type: FacilityType; slot?: number; nest?: number } | null {
  const [type, slot, nest] = value?.split(':') ?? [];
  if (type !== 'hatchery' && type !== 'den') return null;
  return {
    type,
    slot: slot === undefined ? undefined : Number(slot),
    nest: nest === undefined ? undefined : Number(nest),
  };
}

export const facilities = {
  list,
  building,
  upgradeCost,
  freeNest,
  maxLevel,
  nestCount,
  timeReduction,
  capacity,
  available,
  reward,
  jobs,
  target,
  allowedTarget,
};
