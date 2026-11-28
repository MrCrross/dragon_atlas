import { breedDuration, breedingOptions, hatchDuration } from './breeding';
import { STAGES } from './combat';
import {
  BUILDINGS,
  LEGACY_SITES,
  TERRITORIES,
  newBuilding,
  placementCheck,
  startingBuildings,
} from './construction';
import { crops as CROPS, cropDuration } from './farms';
import { addFood } from './food';
import { GOLD_CAPS, MAX_BUILDING_LEVEL, tick } from './production';
import { shards as TimeShards } from './shards';
import { MAX_LEVEL, SPECIES, STARTERS, known, owned } from './species';
import { HOUR, MAX_RESOURCE, MINUTE, bounded, lookup } from './world';
import type { Building, Crop, GameState, Habitat, SaveStorage } from './types';

export const SAVE_KEY = 'dragon-atlas.v1'; // Keep the original key across schema upgrades.
const BACKUP_KEY = SAVE_KEY + '.previous';

// Historical JSON fields are validated during restoration before entering the live store.
type RawBuilding = Omit<Habitat, 'kind' | 'crop'> & { crop?: Crop; kind?: string; goldRemainder?: number };
interface HistoricalSave extends Omit<GameState, 'buildings'> {
  buildings: RawBuilding[];
  stock?: Partial<Record<'gold' | 'food', number>>;
  producedAt?: number;
  crystals?: number;
}

export function create(now = Date.now()): GameState {
  return {
    version: 6,
    clockAt: now,
    gold: 120,
    food: 54,
    foodStock: {},
    boosts: TimeShards.restoreStock(),
    timeCrystals: 0,
    cleared: 0,
    territories: 0,
    dragons: STARTERS.map((id) => ({ id, species: id, level: 1 })),
    team: STARTERS.slice(),
    breeding: null,
    egg: null,
    buildings: startingBuildings(now),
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
    const point: [number, number] = version === 2 ? LEGACY_SITES[raw.slot] : [raw.x, raw.y];
    if (!point) return false;
    const position = placementCheck({ buildings, territories: state.territories }, raw.type, ...point);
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
    } else if (raw.crop) {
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
  // The four starter buildings keep their IDs when moved.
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
  if (!raw || ![1, 2, 3, 4, 5, 6].includes(raw.version) || !Array.isArray(raw.dragons)) return null;
  now = restoredTime(raw, now);
  const state = create(now);
  state.territories = bounded(raw.territories, 0, 0, TERRITORIES.length);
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
    state.dragons.push({
      id,
      species: dragon.species,
      level: bounded(dragon.level, 1, 1, raw.version < 6 ? 12 : MAX_LEVEL),
    });
  }
  for (const id of STARTERS) {
    if (!owned(state, id)) state.dragons.push({ id, species: id, level: 1 });
  }
  const team = Array.isArray(raw.team) ? Array.from(new Set(raw.team)).filter((id) => owned(state, id)) : [];
  state.team = team.length ? team.slice(0, 3) : STARTERS.slice();
  if (raw.version === 1) migrateIsland(state, raw, now);
  else if (!restoreBuildings(state, raw.buildings, raw.version, now)) return null;
  // All eggs in versions 1–3 were already incubating for a full minute.
  for (const key of ['egg', 'breeding'] as const) {
    const job = raw[key];
    if (!job || !known(job.species) || !Number.isFinite(job.readyAt) || !Array.isArray(job.parents)) continue;
    const imported = key === 'egg' && SPECIES[job.species].catalog && job.parents.length === 0;
    const parents = job.parents.map((id) => owned(state, id));
    const bred =
      parents.length === 2 &&
      parents[0] &&
      parents[1] &&
      parents[0] !== parents[1] &&
      breedingOptions(parents[0].species, parents[1].species).includes(job.species);
    if (!imported && !bred) continue;
    const duration = key === 'egg' ? hatchDuration(job.species) : breedDuration(job.species);
    const readyAt = bounded(job.readyAt, now, 0, now + duration);
    state[key] = {
      species: job.species,
      parents: job.parents.slice(),
      startedAt: readyAt - duration,
      readyAt,
    };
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
