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

const upgrades = { hatchery: [0, 80, 180], den: [0, 100, 220] };
const reductions = [0, 0, 20, 40];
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
  return upgrades[type][level] ?? 0;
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

function breedingReduction(level: number) {
  return reductions[level] ?? 0;
}

export const facilities = {
  list,
  building,
  upgradeCost,
  freeNest,
  breedingReduction,
  capacity,
  available,
  reward,
  jobs,
  target,
  allowedTarget,
};
