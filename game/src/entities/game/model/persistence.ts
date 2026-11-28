import { breedDuration, breedingOptions, hatchDuration } from './breeding';
import { STAGES } from './combat';
import {
  BUILDINGS,
  LEGACY_SITES,
  TERRITORIES,
  migrateBuildingPosition,
  newBuilding,
  placementCheck,
  startingBuildings,
} from './construction';
import { crops as CROPS, cropDuration } from './farms';
import { facilities, facilityTypes, legacyFacilitySites } from './facilities';
import { addFood } from './food';
import { strengthMilestone } from './growth';
import { GOLD_CAPS, MAX_BUILDING_LEVEL, tick } from './production';
import { shards as TimeShards } from './shards';
import { MAX_LEVEL, SPECIES, STARTERS, known, owned } from './species';
import { tutorial } from './tutorial';
import { HOUR, MAX_RESOURCE, MINUTE, bounded, lookup } from './world';
import type { Building, Crop, Egg, GameState, Habitat, SaveStorage } from './types';

export const SAVE_KEY = 'dragon-atlas.v1'; // Keep the original key across schema upgrades.
const BACKUP_KEY = SAVE_KEY + '.previous';
const SAVE_VERSION = 10;

// Historical JSON fields are validated during restoration before entering the live store.
type RawBuilding = Omit<Habitat, 'kind' | 'crop'> & {
  crop?: Crop;
  kind?: string;
  goldRemainder?: number;
  eggs?: (Egg | null)[];
  breeding?: Egg | null;
};
interface HistoricalSave extends Omit<GameState, 'buildings'> {
  buildings: RawBuilding[];
  egg?: Egg | null;
  breeding?: Egg | null;
  stock?: Partial<Record<'gold' | 'food', number>>;
  producedAt?: number;
  crystals?: number;
}

export function create(now = Date.now()): GameState {
  return {
    version: SAVE_VERSION,
    clockAt: now,
    gold: 240,
    food: 0,
    foodStock: {},
    boosts: TimeShards.restoreStock(),
    timeCrystals: 0,
    cleared: 0,
    territories: 0,
    clearedPlots: [],
    tutorial: tutorial.firstStep,
    shipArrivalAt: 0,
    dragons: [],
    team: [],
    buildings: [],
  };
}

// Preserve the last observed game time if the device clock moves backwards.
// Pre-clockAt saves left the same evidence on their buildings, egg and warehouse.
function restoredTime(raw: HistoricalSave, now: number) {
  if (Number.isSafeInteger(raw.clockAt) && raw.clockAt >= 0) return Math.max(now, raw.clockAt);
  const markers = [raw.producedAt, raw.egg?.startedAt, raw.breeding?.startedAt];
  if (Array.isArray(raw.buildings)) {
    for (const b of raw.buildings) {
      if (b) markers.push(b.producedAt, b.crop && b.crop.startedAt);
    }
  }
  for (const time of markers) {
    if (typeof time === 'number' && Number.isSafeInteger(time) && time > now) now = time;
  }
  return now;
}

function restoreBuildings(state: GameState, rawBuildings: unknown, version: number, now: number) {
  if (!Array.isArray(rawBuildings)) return false;
  const assigned = new Set();
  const buildings: Building[] = [];
  for (const raw of rawBuildings as RawBuilding[]) {
    if (
      !raw ||
      !Number.isSafeInteger(raw.slot) ||
      raw.slot < 0 ||
      !lookup(BUILDINGS, raw.type) ||
      buildings.some((b) => b.slot === raw.slot)
    )
      continue;
    const type = raw.type;
    const site = type === 'hatchery' || type === 'den' ? legacyFacilitySites[type] : null;
    if (site && version < 10) continue;
    if (
      (type === 'hatchery' || type === 'den') &&
      buildings.filter((b) => b.type === type).length >= facilities.capacity(state, type)
    )
      return false;
    let point: [number, number] | null = [raw.x, raw.y];
    if (version === 2) point = LEGACY_SITES[raw.slot];
    else if (version < 7) point = migrateBuildingPosition(raw.type, raw.x, raw.y, state.territories);
    if (!point) return false;
    const position =
      site &&
      point[0] === site.x &&
      point[1] === site.y &&
      !buildings.some((b) => b.x === site.x && b.y === site.y)
        ? { ok: true, x: site.x, y: site.y }
        : placementCheck(
            { buildings, territories: state.territories, clearedPlots: state.clearedPlots },
            type,
            ...point,
          );
    if (!position.ok) return false;
    const building = newBuilding(raw.slot, raw.type, now, position.x, position.y);
    building.level = bounded(raw.level, 1, 1, MAX_BUILDING_LEVEL);
    if (building.kind === 'habitat') {
      building.storedGold = bounded(raw.storedGold, 0, 0, GOLD_CAPS[building.level]);
      const legacyCarry = bounded(raw.goldRemainder, 0, 0, MINUTE - 1) * 60;
      building.goldHourRemainder = bounded(raw.goldHourRemainder, legacyCarry, 0, HOUR - 1);
      building.producedAt = bounded(raw.producedAt, now, 0, now);
      building.rushReadyAt = bounded(raw.rushReadyAt, 0, 0, now + GOLD_CAPS[MAX_BUILDING_LEVEL] * HOUR);
      if (Array.isArray(raw.residents)) {
        for (const id of raw.residents) {
          const dragon = owned(state, id);
          if (!dragon || assigned.has(id) || !SPECIES[dragon.species].affinities.includes(building.type))
            continue;
          building.residents.push(id);
          assigned.add(id);
          if (building.residents.length === building.level) break;
        }
      }
    } else if (building.kind === 'farm' && raw.crop) {
      const crop = lookup(CROPS, raw.crop.id);
      if (crop?.farmType === building.type && Number.isFinite(raw.crop.readyAt)) {
        const level = bounded(raw.crop.plantedLevel, 1, 1, building.level);
        if (level >= crop.minLevel) {
          // Crops planted before farms gained a speed bonus finish on their original schedule.
          const oldInterval = raw.crop.readyAt - raw.crop.startedAt;
          const legacyCrop = building.type === 'farm' && (version < 6 || oldInterval === crop.durationMs);
          const duration = legacyCrop ? crop.durationMs : cropDuration(crop, level);
          const readyAt = bounded(raw.crop.readyAt, now, 0, now + duration);
          const remaining = bounded(raw.crop.remaining, crop.food * level, 1, crop.food * level);
          building.crop = {
            id: crop.id,
            startedAt: readyAt - duration,
            readyAt,
            plantedLevel: level,
            remaining,
          };
        }
      }
    }
    buildings.push(building);
  }
  // Legacy worlds always had these buildings, keeping their IDs when moved.
  if (
    !state.buildings.every((initial) =>
      buildings.some((b) => b.slot === initial.slot && b.type === initial.type),
    )
  )
    return false;
  state.buildings = buildings.sort((a, b) => a.slot - b.slot);
  return true;
}

function migrateIsland(state: GameState, raw: HistoricalSave, now: number) {
  // Settle the v1 warehouse once, including output earned before this upgrade.
  const stock = raw.stock || {};
  const last = bounded(raw.producedAt, now, 0, now);
  const intervals = bounded((now - last) / 15000, 0, 0, 960);
  const rates = { gold: state.dragons.length, food: state.dragons.length - 1 };
  for (const key of ['gold', 'food'] as const) {
    const stored = bounded(stock[key], 0, 0, MAX_RESOURCE);
    const income = Math.min(960 * rates[key], stored + intervals * rates[key]);
    state[key] = Math.min(MAX_RESOURCE, state[key] + income);
  }
  for (const home of state.buildings.filter((b) => b.kind === 'habitat')) home.storedGold = 0;
}

function restore(raw: HistoricalSave, now: number) {
  if (
    !raw ||
    !Number.isInteger(raw.version) ||
    raw.version < 1 ||
    raw.version > SAVE_VERSION ||
    !Array.isArray(raw.dragons)
  )
    return null;
  now = restoredTime(raw, now);
  const state = create(now);
  const legacy = raw.version < 9;
  if (legacy) {
    state.tutorial = null;
    state.gold = 120;
    state.food = 54;
    state.buildings = startingBuildings(now);
  } else {
    if (raw.tutorial !== null && !tutorial.isStep(raw.tutorial)) return null;
    state.tutorial = raw.tutorial;
    state.shipArrivalAt = bounded(raw.shipArrivalAt, 0, 0, now + tutorial.voyageMs);
    if (state.tutorial === 'open-expeditions' && !state.shipArrivalAt) return null;
  }
  state.territories = bounded(raw.territories, 0, 0, TERRITORIES.length);
  const ownedPlots = TERRITORIES.slice(0, state.territories).flatMap((island) =>
    island.plots.map((p) => p.id),
  );
  if (raw.version < 7) state.clearedPlots = ownedPlots;
  else if (Array.isArray(raw.clearedPlots)) {
    state.clearedPlots = [...new Set(raw.clearedPlots.filter((id) => ownedPlots.includes(id)))];
  }
  state.gold = bounded(raw.gold, state.gold, 0, MAX_RESOURCE);
  state.food = bounded(raw.food, state.food, 0, MAX_RESOURCE);
  if (raw.foodStock && typeof raw.foodStock === 'object') {
    for (const [id, quantity] of Object.entries(raw.foodStock)) {
      if (id !== 'grain') addFood(state, id, quantity);
    }
  }
  state.boosts = TimeShards.restoreStock(raw);
  if (raw.version >= 6) state.timeCrystals = bounded(raw.timeCrystals, 0, 0, TimeShards.MAX_CRYSTALS);
  state.cleared = bounded(raw.cleared, 0, 0, STAGES.length);
  state.dragons = [];
  const seen = new Set();
  for (const dragon of raw.dragons) {
    if (!dragon || !known(dragon.species)) continue;
    const id = raw.version < 5 || dragon.id === undefined ? dragon.species : dragon.id;
    if (id !== dragon.species) {
      if (typeof id !== 'string' || !id.startsWith(dragon.species + '~')) continue;
      const suffix = id.slice(dragon.species.length + 1);
      const n = Number(suffix);
      if (!Number.isSafeInteger(n) || n < 2 || String(n) !== suffix) continue;
    }
    if (seen.has(id)) continue;
    seen.add(id);
    const level = bounded(dragon.level, 1, 1, raw.version < 6 ? 12 : MAX_LEVEL);
    // Before v8, reaching a milestone applied its bonus automatically.
    const claimed = raw.version < 8 ? strengthMilestone(level) : dragon.strengthenedAt;
    const restored = { id, species: dragon.species, level };
    state.dragons.push(
      (claimed === 20 || claimed === 30) && level >= claimed
        ? { ...restored, strengthenedAt: claimed }
        : restored,
    );
  }
  if (legacy)
    for (const id of STARTERS) {
      if (!owned(state, id)) state.dragons.push({ id, species: id, level: 1 });
    }
  const team = Array.isArray(raw.team) ? Array.from(new Set(raw.team)).filter((id) => owned(state, id)) : [];
  state.team = team.length ? team.slice(0, 3) : legacy ? STARTERS.slice() : [];
  if (raw.version === 1) migrateIsland(state, raw, now);
  else if (!restoreBuildings(state, raw.buildings, raw.version, now)) return null;
  if (raw.version < 10) {
    // Older islands used fixed scenery for the hatchery and den.
    let slot = Math.max(LEGACY_SITES.length - 1, ...state.buildings.map((b) => b.slot)) + 1;
    for (const type of facilityTypes) {
      const present =
        type === 'hatchery'
          ? state.tutorial !== 'build-hatchery'
          : !state.tutorial || ['open-nursery', 'call-ship', 'open-expeditions'].includes(state.tutorial);
      if (present) {
        const { x, y } = legacyFacilitySites[type];
        state.buildings.push(newBuilding(slot++, type, now, x, y));
      }
    }
    if (!state.tutorial && !state.shipArrivalAt) state.shipArrivalAt = 1;
  }
  function restoreEgg(job: Egg | null | undefined, denLevel?: number) {
    if (!job || !known(job.species) || !Number.isFinite(job.readyAt) || !Array.isArray(job.parents))
      return null;
    const imported =
      denLevel === undefined &&
      job.parents.length === 0 &&
      (SPECIES[job.species].catalog || (!legacy && tutorial.starterEggCost(job.species)));
    const parents = job.parents.map((id) => owned(state, id));
    const bred =
      parents.length === 2 &&
      parents[0] &&
      parents[1] &&
      parents[0] !== parents[1] &&
      breedingOptions(parents[0].species, parents[1].species).includes(job.species);
    if (!imported && !bred) return null;
    const guided =
      (state.tutorial === 'hatch-ember' && job.species === 'ember') ||
      (state.tutorial === 'hatch-tide' && job.species === 'tide');
    const duration =
      denLevel !== undefined
        ? breedDuration(job.species, denLevel)
        : guided
          ? tutorial.firstEggMs
          : hatchDuration(job.species);
    const readyAt = bounded(job.readyAt, now, 0, now + duration);
    return {
      species: job.species,
      parents: job.parents.slice(),
      startedAt: readyAt - duration,
      readyAt,
    };
  }
  const rawFacilities =
    raw.version < 10
      ? new Map<number, RawBuilding>()
      : new Map(
          raw.buildings.filter((b) => b?.type === 'den' || b?.type === 'hatchery').map((b) => [b.slot, b]),
        );
  for (const building of facilities.list(state)) {
    const saved = rawFacilities.get(building.slot);
    if (building.type === 'den')
      building.breeding = restoreEgg(raw.version < 10 ? raw.breeding : saved?.breeding, building.level);
    else {
      const eggs = raw.version < 10 ? [raw.egg] : Array.isArray(saved?.eggs) ? saved.eggs : [];
      building.eggs = Array.from({ length: building.level }, (_, nest) => restoreEgg(eggs[nest]));
    }
  }
  tick(state, now);
  if (raw.version < 6) {
    // Settle old habitat income first, then preserve each dragon's age and progress.
    for (const dragon of state.dragons) {
      if (dragon.level >= 4) dragon.level += 7;
      else if (dragon.level >= 2) dragon.level += 4;
    }
  }
  return state;
}

export function load(storage?: SaveStorage | null, now = Date.now()) {
  try {
    const store = storage === undefined ? globalThis.localStorage : storage;
    if (store) {
      for (const key of [SAVE_KEY, BACKUP_KEY]) {
        try {
          const value = store.getItem(key);
          if (!value) continue;
          const state = restore(JSON.parse(value), now);
          if (state) return state;
        } catch (_) {
          /* An interrupted or damaged record can fall back to the backup. */
        }
      }
    }
  } catch (_) {
    /* Storage may be unavailable for the current host. */
  }
  return create(now);
}

export function save(state: GameState, storage?: SaveStorage | null) {
  try {
    const store = storage === undefined ? globalThis.localStorage : storage;
    if (!store) throw new Error();
    const data = JSON.stringify(state);
    const previous = store.getItem(SAVE_KEY);
    if (previous && previous !== data) {
      try {
        const raw = JSON.parse(previous);
        if (restore(raw, Date.now())) store.setItem(BACKUP_KEY, previous);
      } catch (_) {
        /* A failed backup must not prevent writing the current save. */
      }
    }
    store.setItem(SAVE_KEY, data);
    return { ok: true as const, message: 'Прогресс сохранён.' };
  } catch (_) {
    return { ok: false as const, message: 'Устройству не удалось сохранить прогресс.' };
  }
}

export function startNewGame(storage?: SaveStorage | null, now = Date.now()) {
  const state = create(now);
  try {
    const store = storage === undefined ? globalThis.localStorage : storage;
    if (!store) return null;
    const data = JSON.stringify(state);
    const previousBackup = store.getItem(BACKUP_KEY);
    store.setItem(BACKUP_KEY, data);
    try {
      store.setItem(SAVE_KEY, data);
    } catch {
      // Keep the previous fallback if the new primary save could not be written.
      store.setItem(BACKUP_KEY, previousBackup ?? '');
      return null;
    }
    return state;
  } catch {
    return null;
  }
}
