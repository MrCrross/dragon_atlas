import { buildingAt } from './construction';
import { facilities } from './facilities';
import { crops as CROPS, foods as FOODS, cropDuration } from './farms';
import { addFood } from './food';
import { SPECIES, owned } from './species';
import { tutorial } from './tutorial';
import { HOUR, MAX_RESOURCE, MINUTE, lookup, recordTime, reject } from './world';
import type { Crop, GameState, Habitat } from './types';

export const MAX_BUILDING_LEVEL = 3;

const CROP_STAGES = ['sprout', 'growing', 'flowering', 'ready'];
export const GOLD_CAPS = [0, 90, 240, 540];
const UPGRADE_COSTS = { habitat: [0, 60, 150, 0], farm: [0, 40, 100, 0] };

function upgradeCost(b: NonNullable<ReturnType<typeof buildingAt>>) {
  return b.kind === 'facility' ? facilities.upgradeCost(b.type, b.level) : UPGRADE_COSTS[b.kind][b.level];
}

export function dragonGoldPerHour(species: string, level: number, homeLevel = 1) {
  const s = SPECIES[species];
  const base = s.catalog?.stats.goldPerHour ?? [0, 4, 6, 9][s.affinities.length] * 60;
  return base + (level - 1 + homeLevel - 1) * 60;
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

export function tick(state: GameState, now = Date.now()) {
  now = recordTime(state, now);
  for (const building of state.buildings) {
    if (building.kind === 'habitat') settleHome(state, building, now);
  }
  return state;
}

function cropGrowth(crop: Crop | null | undefined, now: number) {
  if (!crop) return { cropStage: 'idle', cropProgress: 0, remainingMs: 0, canHarvest: false };
  const duration = crop.readyAt - crop.startedAt;
  const elapsed = Math.min(duration, Math.max(0, now - crop.startedAt));
  const cropProgress = elapsed / duration;
  // Each growing stage lasts one third of the crop's own planting interval.
  // Only the exact deadline or a later time can select the final stage.
  const cropStage = CROP_STAGES[Math.floor(cropProgress * (CROP_STAGES.length - 1))];
  return { cropStage, cropProgress, remainingMs: duration - elapsed, canHarvest: cropStage === 'ready' };
}

export function buildingInfo(state: GameState, slot: number, now = Date.now()) {
  const b = buildingAt(state, slot);
  if (!b) return null;
  now = Math.max(state.clockAt, now);
  const home = b.kind === 'habitat';
  const rate = home ? incomePerHour(state, b) : 0;
  return {
    slot,
    x: b.x,
    y: b.y,
    type: b.type,
    kind: b.kind,
    level: b.level,
    residents: home ? b.residents.slice() : [],
    capacity: home ? b.level : 0,
    goldCap: home ? GOLD_CAPS[b.level] : 0,
    storedGold: home ? goldBalance(b, rate, now).storedGold : 0,
    goldPerMinute: rate / 60,
    goldPerHour: rate,
    upgradeCost: upgradeCost(b),
    cropId: b.crop ? b.crop.id : null,
    readyAt: b.crop ? b.crop.readyAt : 0,
    food: b.crop ? b.crop.remaining : 0,
    ...cropGrowth(b.crop, now),
  };
}

export function production(state: GameState, now = Date.now()) {
  const total = { gold: 0, food: 0 };
  for (const b of state.buildings) {
    const info = buildingInfo(state, b.slot, now)!;
    total.gold += info.storedGold;
    if (info.canHarvest) total.food += info.food;
  }
  return total;
}

export function upgradeBuilding(state: GameState, slot: number, now = Date.now()) {
  if (state.tutorial) return reject('Улучшения откроются после первых шагов.');
  const b = buildingAt(state, slot);
  if (!b) return reject('На участке нет постройки.');
  const cost = upgradeCost(b);
  if (!cost) return reject('Постройка уже достигла предельного уровня.');
  if (b.kind === 'facility' && b.type === 'den' && b.breeding)
    return reject('Сначала перенесите яйцо из логова.');
  if (state.gold < cost) return reject('Недостаточно золота для улучшения.');
  now = recordTime(state, now);
  if (b.kind === 'habitat') settleHome(state, b, now);
  state.gold -= cost;
  b.level += 1;
  if (b.kind === 'facility' && b.type === 'hatchery') b.eggs.push(null);
  return { ok: true as const, level: b.level, message: 'Постройка улучшена до уровня ' + b.level + '.' };
}

export function dragonHome(state: GameState, id: string) {
  return state.buildings.find((b): b is Habitat => b.kind === 'habitat' && b.residents.includes(id));
}

export function assignDragon(state: GameState, id: string, slot: number | null, now = Date.now()) {
  if (state.tutorial && slot === null) return reject('Выселение откроется после первых шагов.');
  const dragon = owned(state, id);
  if (!dragon) return reject('Дракона пока нет на острове.');
  const old = dragonHome(state, id);
  const next = slot === null ? null : buildingAt(state, slot);
  if (slot !== null) {
    if (!next || next.kind !== 'habitat') return reject('Выберите жилище для дракона.');
    if (!SPECIES[dragon.species].affinities.includes(next.type))
      return reject('Стихия жилища не подходит этому дракону.');
    if (old === next) return reject('Дракон уже живёт здесь.');
    if (next.residents.length >= next.level) return reject('В жилище нет свободных мест.');
  } else if (!old) return reject('У дракона пока нет жилища.');
  now = recordTime(state, now);
  if (old) {
    settleHome(state, old, now);
    old.residents.splice(old.residents.indexOf(id), 1);
  }
  if (next?.kind === 'habitat') {
    settleHome(state, next, now);
    next.residents.push(id);
    if (state.tutorial === 'settle-ember' && dragon.species === 'ember') {
      next.storedGold = 6;
      state.team.push(id);
      tutorial.advance(state, 'settle-ember');
    } else if (state.tutorial === 'settle-tide' && dragon.species === 'tide') {
      state.team.push(id);
      tutorial.advance(state, 'settle-tide');
    }
  }
  return { ok: true as const, message: next ? 'Дракон заселился в жилище.' : 'Место в жилище освобождено.' };
}

export function collectHabitat(state: GameState, slot: number, now = Date.now()) {
  const b = buildingAt(state, slot);
  if (!b || b.kind !== 'habitat') return reject('Выберите жилище для сбора золота.');
  now = Math.max(state.clockAt, now);
  const gold = Math.min(goldBalance(b, incomePerHour(state, b), now).storedGold, MAX_RESOURCE - state.gold);
  if (!gold) return reject(state.gold >= MAX_RESOURCE ? 'Кошелёк полон.' : 'В жилище пока нет золота.');
  recordTime(state, now);
  settleHome(state, b, now);
  b.storedGold -= gold;
  state.gold += gold;
  tutorial.advance(state, 'collect-gold');
  return { ok: true as const, gold, message: 'Собрано золота: ' + gold + '.' };
}

export function plant(state: GameState, slot: number, id: string, now = Date.now()) {
  if (state.tutorial === 'plant-crop' && id !== 'grain')
    return reject('Для первого посева выберите златозёрку.');
  const b = buildingAt(state, slot);
  if (!b || b.kind !== 'farm') return reject('Для посева нужна ферма.');
  if (b.crop) return reject('Сначала соберите предыдущий урожай.');
  const crop = lookup(CROPS, id);
  if (!crop) return reject('Неизвестная культура.');
  if (crop.farmType !== b.type) return reject('Эту культуру выращивает другая ферма.');
  if (b.level < crop.minLevel) return reject('Для посева нужен уровень фермы ' + crop.minLevel + '.');
  if (state.gold < crop.cost) return reject('Недостаточно золота на семена.');
  now = recordTime(state, now);
  state.gold -= crop.cost;
  b.crop = {
    id,
    startedAt: now,
    readyAt: now + cropDuration(crop, b.level),
    plantedLevel: b.level,
    remaining: crop.food * b.level,
  };
  tutorial.advance(state, 'plant-crop');
  return { ok: true as const, crop: b.crop, message: 'Семена посеяны.' };
}

export function harvest(state: GameState, slot: number, now = Date.now()) {
  const b = buildingAt(state, slot);
  if (!b || b.kind !== 'farm' || !b.crop) return reject('На ферме нечего собирать.');
  now = Math.max(state.clockAt, now);
  if (!cropGrowth(b.crop, now).canHarvest) return reject('Урожай ещё созревает.');
  const foodId = CROPS[b.crop.id].foodId;
  const food = addFood(state, foodId, b.crop.remaining);
  if (!food) return reject('Склад корма полон.');
  recordTime(state, now);
  b.crop.remaining -= food;
  if (!b.crop.remaining) b.crop = null;
  tutorial.advance(state, 'harvest-crop');
  return { ok: true as const, food, foodId, message: FOODS[foodId].name + ' · собрано ' + food + '.' };
}

export function collectAll(state: GameState, now = Date.now()) {
  now = Math.max(state.clockAt, now);
  let gold = 0,
    food = 0;
  for (const b of state.buildings) {
    if (b.kind === 'habitat') {
      const result = collectHabitat(state, b.slot, now);
      if (result.ok) gold += result.gold;
    } else if (b.kind === 'farm') {
      const result = harvest(state, b.slot, now);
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
