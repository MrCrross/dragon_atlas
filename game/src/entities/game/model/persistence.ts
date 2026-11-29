import { nextAwakening } from './awakening';
import { breedDuration, catalogEggCost, hatchDuration } from './breeding';
import { arenaReward, STAGES } from './combat';
import {
  BUILDINGS,
  habitatMatches,
  legacyPlacementCheck,
  LEGACY_SITES,
  LINEAR_ISLANDS,
  TERRITORIES,
  migrateBuildingPosition,
  newBuilding,
  placementCheck,
  startingBuildings,
} from './construction';
import { farmCrop, farmWorkerMatches } from './farming';
import { cropDuration, cropYield, FARM_PLOT_LEVELS, FARM_WORKER_LEVEL } from './farms';
import { facilities, facilityTypes, legacyFacilitySites } from './facilities';
import { addFood } from './food';
import { strengthMilestone } from './growth';
import {
  GOLD_CAPS,
  buildingInvestment,
  buildingMaxLevel,
  dragonHome,
  habitatCapacity,
  tick,
} from './production';
import {
  addPlayerXp,
  ARENA_RANKS,
  buildingUnlock,
  DEN_DRAGON_LEVEL,
  elementalEggUnlock,
  expeditionXp,
  ISLAND_LEVELS,
  LEGACY_EXPEDITIONS,
  MAX_PLAYER_LEVEL,
  migratePlayerXp,
  playerLevel,
  STAR_STEPS,
  xpForLevel,
} from './progression';
import { shards as TimeShards } from './shards';
import { MAX_LEVEL, SPECIES, STARTERS, discoveredSpecies, hasAwakening, known, owned } from './species';
import { tutorial } from './tutorial';
import { HOUR, MAX_RESOURCE, MINUTE, bounded, lookup } from './world';
import type { Building, Crop, Dragon, Egg, Farm, FarmPlot, GameState, Habitat, SaveStorage } from './types';

export const SAVE_KEY = 'dragon-atlas.v1'; // Keep the original key across schema upgrades.
const BACKUP_KEY = SAVE_KEY + '.previous';
const SAVE_VERSION = 23;
const expandedBuildingLevels = { farm: 12, habitat: 19, facility: 23 };
const previousEggUnlocks: Record<string, number> = { mist: 1, bloom: 2, amber: 1, aurora: 1, 'dml-2139': 11 };

// Historical JSON fields are validated during restoration before entering the live store.
type RawBuilding = Omit<Habitat, 'kind'> & {
  crop?: Crop;
  plots?: FarmPlot[];
  workerId?: string;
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

function savedBuildingMaxLevel(type: string, version: number) {
  return version >= expandedBuildingLevels[BUILDINGS[type].kind] ? buildingMaxLevel(type) : 3;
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
    expeditionWins: [],
    repeatFinalWins: 0,
    arenaCleared: 0,
    arenaSeed: Math.floor(now) >>> 0,
    xp: 0,
    seenPlayerLevel: 1,
    starMaterials: 0,
    territories: 0,
    clearedPlots: [],
    demolishedLevels: {},
    tutorial: tutorial.firstStep,
    shipArrivalAt: 0,
    dragons: [],
    discoveries: [],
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

function restoreCrop(farm: Farm, raw: Crop | null | undefined, version: number, now: number) {
  if (!raw || !Number.isFinite(raw.readyAt)) return null;
  const level = bounded(raw.plantedLevel, 1, 1, farm.level);
  const seed = farmCrop(farm.type, level, raw.id);
  if (!seed) return null;
  // Older unboosted intervals and shortened deadlines must survive the migration.
  const baseInterval = raw.readyAt - raw.startedAt === seed.durationMs;
  const legacyInterval = farm.type === 'farm' && (version < 6 || baseInterval);
  const currentDuration = legacyInterval ? seed.durationMs : cropDuration(seed, level);
  // An adult crop already paid for retains its original timer after the rebalance.
  const duration =
    seed.age === 'adult'
      ? Math.max(currentDuration, bounded(raw.readyAt - raw.startedAt, currentDuration, 0, 4 * HOUR))
      : currentDuration;
  const readyAt = bounded(raw.readyAt, now, 0, now + duration);
  const yieldAmount = cropYield(seed, level);
  return {
    id: seed.id,
    startedAt: readyAt - duration,
    readyAt,
    plantedLevel: level,
    remaining: bounded(raw.remaining, yieldAmount, 1, yieldAmount),
  };
}

function savedHabitatMatches(type: string, dragon: Dragon) {
  if (habitatMatches(type, dragon)) return true;
  const standard = type === 'fire' || type === 'water' || type === 'wood';
  if (dragon.species === 'aurora') return standard || type === 'home-aurora';
  if (dragon.species === 'dml-2139') return standard || type === 'home-clan';
  return standard && SPECIES[dragon.species].affinities.includes(type);
}

function savedFarmWorkerMatches(type: string, dragon: Dragon) {
  if (farmWorkerMatches(type, dragon)) return true;
  if (dragon.species === 'dml-2139') return type === 'farm-clan';
  return (
    dragon.species === 'aurora' && ['farm-aurora', 'farm-fire', 'farm-water', 'farm-plant'].includes(type)
  );
}

function restoreBuildings(state: GameState, rawBuildings: unknown, version: number, now: number) {
  if (!Array.isArray(rawBuildings)) return false;
  const assigned = new Set();
  const workers = new Set<string>();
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
      buildings.filter((b) => b.type === type).length >= Math.max(1, facilities.capacity(state, type))
    )
      return false;
    const legacyPosition = version < 17 || raw.legacyPosition === true;
    let point: [number, number] | null = [raw.x, raw.y];
    if (version === 2) point = LEGACY_SITES[raw.slot];
    else if (version < 18) {
      point = migrateBuildingPosition(type, raw.x, raw.y, state.territories, version, legacyPosition);
    }
    if (!point) return false;
    const check = legacyPosition ? legacyPlacementCheck : placementCheck;
    const position =
      legacyPosition &&
      site &&
      point[0] === site.x &&
      point[1] === site.y &&
      !buildings.some((b) => b.x === site.x && b.y === site.y)
        ? { ok: true, x: site.x, y: site.y }
        : check(
            { buildings, territories: state.territories, clearedPlots: state.clearedPlots },
            type,
            ...point,
          );
    if (!position.ok || (!legacyPosition && (position.x !== point[0] || position.y !== point[1])))
      return false;
    const building = newBuilding(raw.slot, raw.type, now, position.x, position.y);
    if (legacyPosition) building.legacyPosition = true;
    const maxLevel = savedBuildingMaxLevel(building.type, version);
    building.level = bounded(raw.level, 1, 1, maxLevel);
    const gifted = state.buildings.some((initial) => initial.slot === raw.slot && initial.type === type);
    const estimatedSpend = buildingInvestment(building, gifted ? 0 : BUILDINGS[type].cost);
    building.goldSpent =
      version >= 16 ? bounded(raw.goldSpent, estimatedSpend, 0, MAX_RESOURCE) : estimatedSpend;
    if (building.kind === 'habitat') {
      building.storedGold = bounded(raw.storedGold, 0, 0, GOLD_CAPS[building.level]);
      const legacyCarry = bounded(raw.goldRemainder, 0, 0, MINUTE - 1) * 60;
      building.goldHourRemainder = bounded(raw.goldHourRemainder, legacyCarry, 0, HOUR - 1);
      building.producedAt = bounded(raw.producedAt, now, 0, now);
      building.rushReadyAt = bounded(raw.rushReadyAt, 0, 0, now + GOLD_CAPS[building.level] * HOUR);
      // Old level II and III homes may still have their original residents.
      const capacity = Math.max(habitatCapacity(building.level), Math.min(3, building.level));
      if (Array.isArray(raw.residents)) {
        for (const id of raw.residents) {
          const dragon = owned(state, id);
          if (!dragon || assigned.has(id) || !savedHabitatMatches(building.type, dragon)) continue;
          building.residents.push(id);
          assigned.add(id);
          if (building.residents.length >= capacity) break;
        }
      }
    } else if (building.kind === 'farm') {
      const worker = version >= 12 && raw.workerId && owned(state, raw.workerId);
      if (
        worker &&
        !state.tutorial &&
        building.level >= FARM_WORKER_LEVEL &&
        !workers.has(worker.id) &&
        savedFarmWorkerMatches(building.type, worker)
      ) {
        building.workerId = worker.id;
        workers.add(worker.id);
      }
      const plots = version < 12 ? [{ crop: raw.crop }] : Array.isArray(raw.plots) ? raw.plots : [];
      building.plots = FARM_PLOT_LEVELS.filter((level) => level <= building.level).map((_, index) => {
        const rawPlot = plots[index];
        return {
          crop: restoreCrop(building, rawPlot?.crop, version, now),
          repeatId:
            building.workerId &&
            rawPlot &&
            typeof rawPlot === 'object' &&
            'repeatId' in rawPlot &&
            typeof rawPlot.repeatId === 'string'
              ? (farmCrop(building.type, building.level, rawPlot.repeatId)?.id ?? null)
              : null,
        };
      });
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

function restore(raw: HistoricalSave, now: number, settle = true) {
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
  if (raw.version >= 12) state.clockAt = bounded(raw.clockAt, now, 0, now);
  const legacy = raw.version < 9;
  if (legacy) {
    state.tutorial = null;
    state.gold = 120;
    state.food = 54;
    state.buildings = startingBuildings(now);
  } else {
    if (raw.tutorial !== null && !tutorial.isStep(raw.tutorial)) return null;
    state.tutorial =
      raw.tutorial === 'build-den' || raw.tutorial === 'open-nursery' ? 'call-ship' : raw.tutorial;
    state.shipArrivalAt = bounded(raw.shipArrivalAt, 0, 0, now + tutorial.voyageMs);
    if (state.tutorial === 'open-expeditions' && !state.shipArrivalAt) return null;
  }
  const territoryLimit = raw.version < 14 ? 2 : raw.version < 16 ? LINEAR_ISLANDS.length : TERRITORIES.length;
  state.territories = bounded(raw.territories, 0, 0, territoryLimit);
  const ownedPlots = TERRITORIES.slice(0, state.territories).flatMap((island) =>
    island.plots.map((p) => p.id),
  );
  if (raw.version < 7) state.clearedPlots = ownedPlots;
  else if (Array.isArray(raw.clearedPlots)) {
    state.clearedPlots = [...new Set(raw.clearedPlots.filter((id) => ownedPlots.includes(id)))];
  }
  if (raw.version >= 16 && raw.demolishedLevels && typeof raw.demolishedLevels === 'object') {
    for (const [type, level] of Object.entries(raw.demolishedLevels)) {
      const plan = lookup(BUILDINGS, type);
      if (plan) {
        const maxLevel = savedBuildingMaxLevel(plan.id, raw.version);
        state.demolishedLevels[type] = bounded(level, 0, 0, maxLevel);
      }
    }
  }
  state.gold = bounded(raw.gold, state.gold, 0, raw.version >= 22 ? Number.MAX_SAFE_INTEGER : MAX_RESOURCE);
  state.food = bounded(raw.food, state.food, 0, MAX_RESOURCE);
  if (raw.foodStock && typeof raw.foodStock === 'object') {
    for (const [id, quantity] of Object.entries(raw.foodStock)) {
      if (id !== 'grain') addFood(state, id, quantity);
    }
  }
  state.boosts = TimeShards.restoreStock(raw);
  if (raw.version >= 6) state.timeCrystals = bounded(raw.timeCrystals, 0, 0, TimeShards.MAX_CRYSTALS);
  if (raw.version < 13) {
    state.expeditionWins = LEGACY_EXPEDITIONS.slice(0, bounded(raw.cleared, 0, 0, LEGACY_EXPEDITIONS.length));
    state.cleared = (state.expeditionWins.at(-1) ?? -1) + 1;
  } else {
    state.cleared = bounded(raw.cleared, 0, 0, STAGES.length);
    if (Array.isArray(raw.expeditionWins))
      state.expeditionWins = [
        ...new Set(raw.expeditionWins.filter((id) => Number.isInteger(id) && id >= 0 && id < state.cleared)),
      ];
    state.repeatFinalWins = bounded(raw.repeatFinalWins, 0, 0, 4);
    state.arenaCleared = bounded(raw.arenaCleared, 0, 0, ARENA_RANKS);
    state.arenaSeed = bounded(raw.arenaSeed, Math.floor(state.clockAt) >>> 0, 0, 0xffffffff);
    state.xp =
      raw.version < 17
        ? migratePlayerXp(bounded(raw.xp, 0, 0, xpForLevel(25)))
        : bounded(raw.xp, 0, 0, xpForLevel(MAX_PLAYER_LEVEL));
    state.starMaterials = bounded(raw.starMaterials, 0, 0, MAX_RESOURCE);
  }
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
    const level = bounded(dragon.level, 1, 1, raw.version < 6 ? 12 : raw.version < 13 ? 30 : MAX_LEVEL);
    // Before v8, reaching a milestone applied its bonus automatically.
    const claimed = raw.version < 8 ? strengthMilestone(level) : dragon.strengthenedAt;
    const restored: Dragon = { id, species: dragon.species, level };
    if (raw.version >= 17 && dragon.settledOnce === true) restored.settledOnce = true;
    if ((claimed === 20 || claimed === 30) && level >= claimed) restored.strengthenedAt = claimed;
    const maxStars = STAR_STEPS.filter(
      (step, index) => level >= step.dragon && (index < 3 || restored.strengthenedAt === 30),
    ).length;
    const stars = raw.version >= 13 ? bounded(dragon.stars, 0, 0, maxStars) : 0;
    if (stars) restored.stars = stars;
    if (hasAwakening(restored.species)) {
      // Existing dragons retain the elements available at their earned milestones.
      const awakened = raw.version < 11 ? strengthMilestone(level) : dragon.awakenedAt;
      if ((awakened === 20 || awakened === 30) && level >= awakened) restored.awakenedAt = awakened;
      const readyAt = dragon.awakeningReadyAt;
      if (raw.version >= 11 && typeof readyAt === 'number' && Number.isSafeInteger(readyAt) && readyAt >= 0) {
        const next = nextAwakening(restored);
        if (next && level >= next.level) restored.awakeningReadyAt = Math.min(readyAt, now + next.durationMs);
      }
    }
    state.dragons.push(restored);
  }
  if (legacy)
    for (const id of STARTERS) {
      if (!owned(state, id)) state.dragons.push({ id, species: id, level: 1 });
    }
  if (raw.version >= 21 && Array.isArray(raw.discoveries)) state.discoveries = raw.discoveries.filter(known);
  state.discoveries = [...discoveredSpecies(state)];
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
          : !raw.tutorial || ['open-nursery', 'call-ship', 'open-expeditions'].includes(raw.tutorial);
      if (present) {
        const { x, y } = legacyFacilitySites[type];
        state.buildings.push(newBuilding(slot++, type, now, x, y));
      }
    }
    if (!state.tutorial && !state.shipArrivalAt) state.shipArrivalAt = 1;
  }
  if (raw.version < 17) {
    for (const building of state.buildings) {
      building.legacyPosition = true;
      if (building.kind !== 'habitat') continue;
      for (const id of building.residents) owned(state, id)!.settledOnce = true;
    }
  }
  const hatchedIds = new Set<string>();
  function restoreEgg(job: Egg | null | undefined, denLevel?: number) {
    if (!job || !known(job.species) || !Number.isFinite(job.readyAt) || !Array.isArray(job.parents))
      return null;
    const imported =
      denLevel === undefined &&
      job.parents.length === 0 &&
      (catalogEggCost(job.species) || (!legacy && tutorial.starterEggCost(job.species)));
    // A paid breeding or incubation can outlast ownership of either parent.
    const bred =
      job.parents.length === 2 &&
      job.parents[0] !== job.parents[1] &&
      job.parents.every((id) => {
        if (typeof id !== 'string' || !/^[a-z][a-z\d-]*(?:~(?:[2-9]|[1-9]\d+))?$/.test(id)) return false;
        return denLevel === undefined || raw.version >= 22
          ? known(id.split('~')[0])
          : Boolean(owned(state, id));
      });
    if (!imported && !bred) return null;
    const hatched = raw.version >= 22 && denLevel === undefined ? job.hatchedDragonId : undefined;
    if (hatched !== undefined) {
      if (
        owned(state, hatched)?.species !== job.species ||
        dragonHome(state, hatched) ||
        hatchedIds.has(hatched)
      )
        return null;
      hatchedIds.add(hatched);
    }
    const guided =
      (state.tutorial === 'hatch-ember' && job.species === 'ember') ||
      (state.tutorial === 'hatch-tide' && job.species === 'tide');
    const duration =
      denLevel !== undefined
        ? breedDuration(job.species, denLevel)
        : guided
          ? tutorial.firstEggMs
          : hatchDuration(job.species);
    const readyAt = bounded(job.readyAt, now, 0, hatched ? now : now + duration);
    const earliestReadyAt =
      raw.version >= 19 && denLevel === undefined && duration >= 24 * HOUR
        ? bounded(job.earliestReadyAt, 0, 0, readyAt)
        : 0;
    return {
      species: job.species,
      parents: job.parents.slice(),
      startedAt:
        raw.version >= 23 ? bounded(job.startedAt, readyAt - duration, 0, readyAt) : readyAt - duration,
      readyAt,
      ...(earliestReadyAt ? { earliestReadyAt } : {}),
      ...(hatched ? { hatchedDragonId: hatched } : {}),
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
      building.eggs = Array.from({ length: facilities.nestCount(building.level) }, (_, nest) =>
        restoreEgg(eggs[nest]),
      );
    }
  }
  if (settle) tick(state, now);
  if (raw.version < 6) {
    // Settle old habitat income first, then preserve each dragon's age and progress.
    for (const dragon of state.dragons) {
      if (dragon.level >= 4) dragon.level += 7;
      else if (dragon.level >= 2) dragon.level += 4;
    }
  }
  if (raw.version < 13) {
    const species = [...new Set(state.dragons.map((dragon) => dragon.species))];
    const types = new Set(state.buildings.map((building) => building.type));
    const upgrades = (['habitat', 'farm', 'facility'] as const).reduce(
      (total, kind) =>
        total +
        Math.max(0, ...state.buildings.filter((b) => b.kind === kind).map((b) => Math.min(b.level, 3) - 1)),
      0,
    );
    const experience =
      species.length * 20 +
      types.size * 5 +
      upgrades * 5 +
      state.territories * 15 +
      state.clearedPlots.length * 5 +
      state.expeditionWins.reduce((total, won) => total + expeditionXp(won), 0) +
      (state.dragons.filter((dragon) => dragon.level >= DEN_DRAGON_LEVEL).length >= 2 ? 10 : 0);
    const keepAvailable = Math.max(
      ISLAND_LEVELS[state.territories - 1] ?? 1,
      ...Array.from(types, buildingUnlock),
      ...species.map((id) => previousEggUnlocks[id] ?? elementalEggUnlock(id)),
    );
    state.xp = Math.min(xpForLevel(25), Math.max(experience, xpForLevel(keepAvailable)));
    if (state.xp >= xpForLevel(3)) state.starMaterials = 1;
  }
  const level = playerLevel(state);
  state.seenPlayerLevel = raw.version >= 15 ? bounded(raw.seenPlayerLevel, level, 1, level) : level;
  if (raw.version >= 13 && raw.version < 20 && state.xp === xpForLevel(25)) {
    // Past battles prove a minimum lifetime XP total, even if the former cap discarded XP.
    let battleXp = state.expeditionWins.reduce((total, stage) => total + expeditionXp(stage), 0);
    for (let rank = 1; rank <= state.arenaCleared; rank++) battleXp += arenaReward(rank).xp;
    if (battleXp > state.xp) addPlayerXp(state, battleXp - state.xp);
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
        if (restore(raw, Date.now(), false)) store.setItem(BACKUP_KEY, previous);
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
