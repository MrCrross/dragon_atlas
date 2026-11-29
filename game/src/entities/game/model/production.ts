import { BUILDINGS, buildingAt, habitatMatches } from './construction';
import { facilities, releaseHatchedNest } from './facilities';
import { cropInfo, harvestFarm, settleFarms } from './farming';
import {
  FARM_PLOT_LEVELS,
  FARM_UPGRADE_COSTS,
  FARM_WORKER_LEVEL,
  MAX_FARM_LEVEL,
  farmCrops,
  farmGrowthSpeed,
  farmYieldMultiplier,
} from './farms';
import { addFood } from './food';
import { addPlayerXp, COLLECT_ALL_PLAYER_LEVEL, farmUpgradeUnlock, playerLevel } from './progression';
import { SPECIES, owned } from './species';
import { tutorial } from './tutorial';
import { HOUR, MAX_RESOURCE, MINUTE, goldRoom, recordTime, reject } from './world';
import type { Building, Dragon, GameState, Habitat } from './types';

export const MAX_HABITAT_LEVEL = 10;
export const HABITAT_AUTO_LEVEL = 6;

export const GOLD_CAPS = [0, 90, 240, 540, 900, 1400, 2200, 3400, 5000, 7400, 11000];
const HABITAT_UPGRADE_COSTS = [0, 60, 150, 350, 650, 1000, 1600, 2500, 3800, 5600, 0];
const HABITAT_LEVEL_GOLD_BONUS = 60;
const AUTO_GOLD_WINDOW = 8 * HOUR;

export function habitatCapacity(level: number) {
  return FARM_PLOT_LEVELS.filter((required) => required <= level).length;
}

export function buildingUpgradeUnlock(kind: Building['kind'], level: number) {
  return kind === 'facility' ? 1 : farmUpgradeUnlock(level);
}

function upgradeCost(type: string, level: number) {
  if (type === 'hatchery' || type === 'den') return facilities.upgradeCost(type, level);
  return (BUILDINGS[type].kind === 'farm' ? FARM_UPGRADE_COSTS : HABITAT_UPGRADE_COSTS)[level];
}

export function buildingMaxLevel(type: string) {
  if (type === 'hatchery' || type === 'den') return facilities.maxLevel(type);
  return BUILDINGS[type].kind === 'farm' ? MAX_FARM_LEVEL : MAX_HABITAT_LEVEL;
}

export function buildingLevelInfo(type: string, level: number) {
  const { kind } = BUILDINGS[type];
  const entry = { level, cost: upgradeCost(type, level - 1), required: buildingUpgradeUnlock(kind, level) };
  if (kind === 'habitat') {
    return {
      ...entry,
      kind,
      capacity: habitatCapacity(level),
      goldCap: GOLD_CAPS[level],
      goldBonus: (level - 1) * HABITAT_LEVEL_GOLD_BONUS,
      autoCollect: level >= HABITAT_AUTO_LEVEL,
    };
  }
  if (kind === 'farm') {
    return {
      ...entry,
      kind,
      plots: FARM_PLOT_LEVELS.filter((required) => required <= level).length,
      speed: farmGrowthSpeed(level),
      yieldMultiplier: farmYieldMultiplier(level),
      autoSow: level >= FARM_WORKER_LEVEL,
      newCrops: farmCrops(type).filter((crop) => crop.minLevel === level),
    };
  }
  return {
    ...entry,
    kind,
    reduction: facilities.timeReduction(type === 'den' ? 'den' : 'hatchery', level),
    nests: type === 'hatchery' ? facilities.nestCount(level) : null,
  };
}

export function buildingInvestment(building: Building, base: number) {
  let paid = base;
  for (let level = 1; level < building.level; level++) paid += upgradeCost(building.type, level);
  return paid;
}

export function dragonGoldPerHour(species: string, level: number, homeLevel = 1) {
  const base = SPECIES[species].goldPerHour;
  return base + (level - 1) * 60 + (homeLevel - 1) * HABITAT_LEVEL_GOLD_BONUS;
}

function incomePerHour(state: GameState, home: Habitat) {
  return home.residents.reduce((total, id) => {
    const dragon = owned(state, id)!;
    return total + dragonGoldPerHour(dragon.species, dragon.level, home.level);
  }, 0);
}

function goldBalance(home: Habitat, rate: number, now: number) {
  const cap = GOLD_CAPS[home.level];
  // Integer hourly units retain the exact rates and fractions across saves.
  const elapsed = Math.min(Math.max(0, now - home.producedAt), cap * MINUTE);
  const credit = home.goldHourRemainder + Math.floor(elapsed) * rate;
  const storedGold = Math.min(cap, home.storedGold + Math.floor(credit / HOUR));
  const goldHourRemainder = storedGold === cap ? 0 : credit % HOUR;
  return { storedGold, goldHourRemainder };
}

export function settleHome(state: GameState, home: Habitat, now: number) {
  Object.assign(home, goldBalance(home, incomePerHour(state, home), now));
  home.producedAt = Math.max(home.producedAt, now);
}

export function settleAutoGold(state: GameState, now = Date.now()) {
  now = Math.max(state.clockAt, now);
  for (const home of state.buildings) {
    if (home.kind !== 'habitat' || home.level < HABITAT_AUTO_LEVEL) continue;
    const elapsed = Math.max(0, Math.min(now - home.producedAt, AUTO_GOLD_WINDOW));
    const credit = home.goldHourRemainder + Math.floor(elapsed) * incomePerHour(state, home);
    const earned = Math.floor(credit / HOUR);
    const collected = Math.min(home.storedGold + earned, goldRoom(state));
    if (!earned && !collected) continue;
    state.gold += collected;
    const cap = GOLD_CAPS[home.level];
    home.storedGold = Math.min(cap, home.storedGold + earned - collected);
    home.goldHourRemainder = home.storedGold === cap ? 0 : credit % HOUR;
    home.producedAt = Math.max(now, home.producedAt);
  }
}

export function tick(state: GameState, now = Date.now()) {
  settleAutoGold(state, now);
  settleFarms(state, now);
  now = recordTime(state, now);
  for (const building of state.buildings) {
    if (building.kind === 'habitat' && building.level < HABITAT_AUTO_LEVEL) settleHome(state, building, now);
  }
  return state;
}

export function buildingInfo(state: GameState, slot: number, now = Date.now()) {
  const b = buildingAt(state, slot);
  if (!b) return null;
  now = Math.max(state.clockAt, now);
  const home = b.kind === 'habitat';
  const rate = home ? incomePerHour(state, b) : 0;
  const storedGold = home
    ? b.level >= HABITAT_AUTO_LEVEL && state.gold < MAX_RESOURCE
      ? b.storedGold
      : goldBalance(b, rate, now).storedGold
    : 0;
  const plots =
    b.kind === 'farm' ? b.plots.map(({ crop, repeatId }) => ({ ...cropInfo(crop, now), repeatId })) : [];
  const ready = plots.filter((plot) => plot.canHarvest);
  const firstCrop = ready[0] ?? plots.find((plot) => plot.cropId) ?? cropInfo(null, now);
  return {
    slot,
    x: b.x,
    y: b.y,
    legacyPosition: b.legacyPosition,
    type: b.type,
    kind: b.kind,
    level: b.level,
    residents: home ? b.residents.slice() : [],
    capacity: home ? Math.max(habitatCapacity(b.level), b.residents.length) : 0,
    goldCap: home ? GOLD_CAPS[b.level] : 0,
    storedGold,
    goldPerMinute: rate / 60,
    goldPerHour: rate,
    upgradeCost: upgradeCost(b.type, b.level),
    ...firstCrop,
    plots,
    workerId: b.kind === 'farm' ? b.workerId : null,
    readyPlots: ready.length,
    readyFood: ready.reduce((sum, plot) => sum + plot.food, 0),
  };
}

export function production(state: GameState, now = Date.now()) {
  const total = { gold: 0, food: 0 };
  for (const b of state.buildings) {
    const info = buildingInfo(state, b.slot, now)!;
    total.gold += info.storedGold;
    total.food += info.readyFood;
  }
  return total;
}

export function upgradeBuilding(state: GameState, slot: number, now = Date.now()) {
  if (state.tutorial) return reject('Улучшения откроются после первых шагов.');
  const b = buildingAt(state, slot);
  if (!b) return reject('На участке нет постройки.');
  const cost = upgradeCost(b.type, b.level);
  if (!cost) return reject('Постройка уже достигла предельного уровня.');
  const required = buildingUpgradeUnlock(b.kind, b.level + 1);
  if (playerLevel(state) < required) return reject('Для улучшения нужен уровень игрока ' + required + '.');
  if (b.kind === 'facility' && b.type === 'den' && b.breeding)
    return reject('Сначала перенесите яйцо из логова.');
  settleFarms(state, now);
  if (state.gold < cost) return reject('Недостаточно золота для улучшения.');
  now = recordTime(state, now);
  if (b.kind === 'habitat') settleHome(state, b, now);
  state.gold -= cost;
  b.goldSpent += cost;
  b.level += 1;
  if (
    b.level <= 3 &&
    !state.buildings.some((other) => other !== b && other.kind === b.kind && other.level >= b.level) &&
    !Object.entries(state.demolishedLevels).some(
      ([type, level]) => BUILDINGS[type].kind === b.kind && level >= b.level,
    )
  ) {
    addPlayerXp(state, 5);
  }
  if (b.kind === 'facility' && b.type === 'hatchery' && b.eggs.length < facilities.nestCount(b.level))
    b.eggs.push(null);
  if (b.kind === 'farm' && FARM_PLOT_LEVELS.some((level) => level === b.level))
    b.plots.push({ crop: null, repeatId: null });
  return { ok: true as const, level: b.level, message: 'Постройка улучшена до уровня ' + b.level + '.' };
}

export function demolitionInfo(state: GameState, slot: number, now = Date.now()) {
  const building = buildingAt(state, slot);
  if (!building) return null;
  const refund = Math.floor((building.goldSpent * 4) / 5);
  const storedGold =
    building.kind === 'habitat'
      ? goldBalance(building, incomePerHour(state, building), Math.max(state.clockAt, now)).storedGold
      : 0;
  let problem = null;
  if (state.tutorial) problem = 'Снос доступен после первых шагов.';
  else if (building.kind === 'facility') {
    if (building.type === 'hatchery' && building.eggs.some(Boolean))
      problem = 'Сначала вылупите все яйца в инкубаторе.';
    if (building.type === 'den' && building.breeding) problem = 'Сначала перенесите яйцо из логова.';
  }
  if (!problem && state.gold + refund + storedGold > MAX_RESOURCE)
    problem = 'Освободите место в казне, чтобы получить всё золото.';
  return { refund, storedGold, problem };
}

export function demolishBuilding(state: GameState, slot: number, now = Date.now()) {
  const building = buildingAt(state, slot);
  if (!building) return reject('Постройка не найдена.');
  const { refund, storedGold, problem } = demolitionInfo(state, slot, now)!;
  if (problem) return reject(problem);
  state.buildings.splice(state.buildings.indexOf(building), 1);
  state.demolishedLevels[building.type] = Math.max(
    state.demolishedLevels[building.type] ?? 0,
    building.level,
  );
  state.gold += refund + storedGold;
  recordTime(state, now);
  return {
    ok: true as const,
    refund,
    storedGold,
    message:
      'Постройка снесена. Возвращено золота: ' +
      refund +
      (storedGold ? '. Собрано: ' + storedGold : '') +
      '.',
  };
}

export function dragonHome(state: GameState, id: string) {
  return state.buildings.find((b): b is Habitat => b.kind === 'habitat' && b.residents.includes(id));
}

export function freeHabitats(state: GameState, dragon: Pick<Dragon, 'species' | 'awakenedAt'>) {
  return state.buildings.filter(
    (home): home is Habitat =>
      home.kind === 'habitat' &&
      home.residents.length < habitatCapacity(home.level) &&
      habitatMatches(home.type, dragon),
  );
}

export function assignDragon(state: GameState, id: string, slot: number | null, now = Date.now()) {
  if (state.tutorial && slot === null) return reject('Выселение откроется после первых шагов.');
  const dragon = owned(state, id);
  if (!dragon) return reject('Дракона пока нет на острове.');
  const old = dragonHome(state, id);
  const next = slot === null ? null : buildingAt(state, slot);
  if (slot !== null) {
    if (!next || next.kind !== 'habitat') return reject('Выберите жилище для дракона.');
    if (!habitatMatches(next.type, dragon)) return reject('Стихия жилища не подходит этому дракону.');
    if (old === next) return reject('Дракон уже живёт здесь.');
    if (next.residents.length >= habitatCapacity(next.level)) return reject('В жилище нет свободных мест.');
  } else if (!old) return reject('У дракона пока нет жилища.');
  now = recordTime(state, now);
  if (old) {
    settleHome(state, old, now);
    old.residents.splice(old.residents.indexOf(id), 1);
  }
  let xp = 0;
  if (next?.kind === 'habitat') {
    settleHome(state, next, now);
    next.residents.push(id);
    releaseHatchedNest(state, id);
    if (!dragon.settledOnce) {
      dragon.settledOnce = true;
      xp = addPlayerXp(state, 3);
    }
    if (state.tutorial === 'settle-ember' && dragon.species === 'ember') {
      next.storedGold = 6;
      state.team.push(id);
      tutorial.advance(state, 'settle-ember');
    } else if (state.tutorial === 'settle-tide' && dragon.species === 'tide') {
      state.team.push(id);
      addFood(state, 'grain', 165);
      tutorial.advance(state, 'settle-tide');
    }
  }
  const message = next ? 'Дракон заселился в жилище.' : 'Место в жилище освобождено.';
  return { ok: true as const, xp, message: xp ? message + ' +' + xp + ' XP игрока.' : message };
}

export function collectHabitat(state: GameState, slot: number, now = Date.now()) {
  const b = buildingAt(state, slot);
  if (!b || b.kind !== 'habitat') return reject('Выберите жилище для сбора золота.');
  now = Math.max(state.clockAt, now);
  const gold = Math.min(goldBalance(b, incomePerHour(state, b), now).storedGold, goldRoom(state));
  if (!gold) return reject(state.gold >= MAX_RESOURCE ? 'Кошелёк полон.' : 'В жилище пока нет золота.');
  recordTime(state, now);
  settleHome(state, b, now);
  b.storedGold -= gold;
  state.gold += gold;
  tutorial.advance(state, 'collect-gold');
  return { ok: true as const, gold, message: 'Собрано золота: ' + gold + '.' };
}

export function collectAll(state: GameState, now = Date.now()) {
  if (playerLevel(state) < COLLECT_ALL_PLAYER_LEVEL)
    return reject('«Собрать всё» откроется на ' + COLLECT_ALL_PLAYER_LEVEL + '-м уровне игрока.');
  now = Math.max(state.clockAt, now);
  let gold = 0,
    food = 0;
  for (const b of state.buildings) {
    if (b.kind === 'habitat') {
      const result = collectHabitat(state, b.slot, now);
      if (result.ok) gold += result.gold;
    } else if (b.kind === 'farm') {
      const result = harvestFarm(state, b.slot, now);
      if (result.ok) food += result.food;
    }
  }
  const collected = [];
  if (gold) collected.push(gold + ' золота');
  if (food) collected.push(food + ' корма');
  if (collected.length)
    return { ok: true as const, gold, food, message: 'Собрано ' + collected.join(' и ') + '.' };
  const waiting = production(state, now);
  if (waiting.gold && waiting.food) return reject('Кошелёк и склад корма полны.');
  if (waiting.gold) return reject('Кошелёк полон.');
  if (waiting.food) return reject('Склад корма полон.');
  return reject('На острове пока нечего собирать.');
}
