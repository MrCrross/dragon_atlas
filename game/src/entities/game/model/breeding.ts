import {
  SPECIES,
  STARTERS,
  discoveredSpecies,
  eggPriceForRarity,
  inheritedElements,
  known,
  owned,
  dragonLabel,
  newDragon,
  parentFoodForRarity,
} from './species';
import { HOUR, recordTime, reject } from './world';
import { facilities, type EggDestination } from './facilities';
import { dragonGoldPerHour } from './production';
import { addPlayerXp, DEN_DRAGON_LEVEL, eggUnlock, playerLevel } from './progression';
import { foodAmount } from './food';
import { tutorial } from './tutorial';
import type { Egg, GameState } from './types';

export const BREED_TIME = 30000;
export const HATCH_TIME = 60000;
export const BREED_FOOD = 'grain';

const HYBRIDS = ['mist', 'bloom', 'amber'];
const RECIPES: Record<string, string> = {
  'ember+tide': 'mist',
  'grove+tide': 'bloom',
  'ember+grove': 'amber',
};

export function recipe(idA: string, idB: string) {
  if (!known(idA) || !known(idB) || idA === idB) return null;
  if (HYBRIDS.includes(idA) && HYBRIDS.includes(idB)) return 'aurora';
  return RECIPES[[idA, idB].sort().join('+')] || null;
}

export function breedingOptions(idA: string, idB: string, state?: GameState) {
  if (!known(idA) || !known(idB)) return [];
  const unlocked = (id: string) => !state || playerLevel(state) >= eggUnlock(id);
  if (idA === idB) return unlocked(idA) ? [idA] : [];
  const classic = recipe(idA, idB);
  if (classic) return unlocked(classic) ? [classic] : [];
  const elementsA = inheritedElements.get(idA)!,
    elementsB = inheritedElements.get(idB)!;
  const combined = new Set([...elementsA, ...elementsB]);
  const offspring = new Set([idA, idB]);
  for (const [id, elements] of inheritedElements) {
    if (
      elements.some((e) => elementsA.includes(e)) &&
      elements.some((e) => elementsB.includes(e)) &&
      elements.every((e) => combined.has(e))
    )
      offspring.add(id);
  }
  return [...offspring].filter(unlocked).sort();
}

export function breedCost(idA: string, idB: string) {
  if (!known(idA) || !known(idB)) return 0;
  return parentFoodForRarity(SPECIES[idA].rarity) + parentFoodForRarity(SPECIES[idB].rarity);
}

export function breedDuration(id: string, level = 1) {
  const seconds = SPECIES[id]?.catalog?.timingSeconds.breeding;
  const base = seconds && seconds > 0 ? seconds * 1000 : BREED_TIME;
  return reducedDuration(base, facilities.timeReduction('den', level));
}

function reducedDuration(base: number, reduction: number) {
  return Math.max(1, Math.round((base * (100 - reduction)) / 100));
}

export function breed(
  state: GameState,
  idA: string,
  idB: string,
  now = Date.now(),
  random = Math.random,
  slot?: number,
) {
  const den = facilities.building(state, 'den', slot);
  if (!den || !tutorial.canEnter(state, 'nursery', 'den'))
    return reject('Сначала постройте логово разведения.');
  if (den.breeding) return reject('Логово уже занято.');
  const a = owned(state, idA),
    b = owned(state, idB);
  if (!a || !b) return reject('Оба родителя должны жить на острове.');
  if (a === b) return reject('Выберите двух разных драконов.');
  if (a.level < DEN_DRAGON_LEVEL || b.level < DEN_DRAGON_LEVEL)
    return reject('Для разведения оба дракона должны достичь 6-го уровня.');
  if (parentBusy(state, idA) || parentBusy(state, idB)) return reject('Один из драконов уже занят в логове.');
  const cost = breedCost(a.species, b.species);
  if (foodAmount(state, BREED_FOOD) < cost) return reject('Недостаточно мягкой смеси.');
  const choices = breedingOptions(a.species, b.species, state);
  if (!choices.length) return reject('Возможное потомство откроется на более высоком уровне игрока.');
  const id = choices[Math.floor(random() * choices.length)];
  now = recordTime(state, now);
  state.food -= cost;
  den.breeding = {
    species: id,
    parents: [idA, idB],
    startedAt: now,
    readyAt: now + breedDuration(id, den.level),
  };
  return { ok: true as const, breeding: den.breeding, message: 'Драконы устроились в логове.' };
}

export function parentBusy(state: GameState, id: string) {
  return state.buildings.some(
    (b) => b.kind === 'facility' && b.type === 'den' && b.breeding?.parents.includes(id),
  );
}

export function hatchDuration(id: string) {
  const seconds = SPECIES[id]?.catalog?.timingSeconds.hatching;
  return seconds && seconds > 0 ? seconds * 1000 : HATCH_TIME;
}

export function catalogEggCost(id: string) {
  if (!known(id) || STARTERS.includes(id)) return 0;
  return eggPriceForRarity(SPECIES[id].rarity, dragonGoldPerHour(id, 1));
}

function incubate(species: string, parents: string[], now: number, base: number, level: number): Egg {
  const duration = reducedDuration(base, facilities.timeReduction('hatchery', level));
  const egg: Egg = { species, parents, startedAt: now, readyAt: now + duration };
  if (base >= 24 * HOUR) egg.earliestReadyAt = now + Math.min(24 * HOUR, Math.ceil(base / 4));
  return egg;
}

function deliverEgg(
  state: GameState,
  id: string,
  cost: number,
  duration: number,
  now: number,
  destination?: EggDestination,
) {
  if (!facilities.building(state, 'hatchery')) return reject('Сначала постройте инкубатор.');
  const place = facilities.freeNest(state, destination);
  if (!place)
    return reject(destination ? 'Выбранное гнездо недоступно.' : 'В инкубаторах нет свободных гнёзд.');
  if (state.gold < cost) return reject('Недостаточно золота для доставки яйца.');
  now = recordTime(state, now);
  state.gold -= cost;
  const { hatchery, nest } = place;
  const egg = incubate(id, [], now, duration, hatchery.level);
  hatchery.eggs[nest] = egg;
  return { ok: true as const, egg, nest, slot: hatchery.slot, message: 'Яйцо доставлено в инкубатор.' };
}

export function buyCatalogEgg(state: GameState, id: string, now = Date.now(), destination?: EggDestination) {
  if (state.tutorial) return reject('Доставка из атласа откроется после первых шагов.');
  const cost = catalogEggCost(id);
  if (!cost) return reject('Такого яйца нет в атласе.');
  const required = eggUnlock(id);
  if (playerLevel(state) < required) return reject('Доставка откроется на уровне игрока ' + required + '.');
  return deliverEgg(state, id, cost, hatchDuration(id), now, destination);
}

export function buyStarterEgg(state: GameState, id: string, now = Date.now(), destination?: EggDestination) {
  if (state.tutorial && tutorial.eggOrder(state) !== id) return reject('Это яйцо пока недоступно.');
  const cost = tutorial.starterEggCost(id);
  if (!cost) return reject('Такого яйца нет в продаже.');
  const required = eggUnlock(id);
  if (playerLevel(state) < required) return reject('Доставка откроется на уровне игрока ' + required + '.');
  const result = deliverEgg(
    state,
    id,
    cost,
    state.tutorial ? tutorial.firstEggMs : hatchDuration(id),
    now,
    destination,
  );
  if (result.ok) {
    if (id === 'ember') tutorial.advance(state, 'buy-ember');
    if (id === 'tide') tutorial.advance(state, 'buy-tide');
  }
  return result;
}

export function transferEgg(state: GameState, now = Date.now(), slot?: number, destination?: EggDestination) {
  const den = facilities.building(state, 'den', slot);
  if (!den?.breeding) return reject('В логове пока нет яйца.');
  if (!facilities.building(state, 'hatchery')) return reject('Сначала постройте инкубатор.');
  const place = facilities.freeNest(state, destination);
  if (!place)
    return reject(destination ? 'Выбранное гнездо недоступно.' : 'В инкубаторах нет свободных гнёзд.');
  now = Math.max(state.clockAt, now);
  if (den.breeding.readyAt > now) return reject('Яйцо ещё не готово к переносу.');
  recordTime(state, now);
  const { species, parents } = den.breeding;
  const { hatchery, nest } = place;
  const egg = incubate(species, parents, now, hatchDuration(species), hatchery.level);
  hatchery.eggs[nest] = egg;
  den.breeding = null;
  return { ok: true as const, egg, nest, slot: hatchery.slot, message: 'Яйцо перенесено в инкубатор.' };
}

export function hatch(state: GameState, now = Date.now(), nest = 0, slot?: number) {
  const hatchery = facilities.building(state, 'hatchery', slot);
  const egg = hatchery?.eggs[nest];
  if (!egg) return reject('В этом гнезде нет яйца.');
  if (egg.hatchedDragonId) return reject('Дракон уже вылупился.');
  now = Math.max(state.clockAt, now);
  if (now < egg.readyAt) return reject('Дракон ещё не вылупился.');
  const reservedIds = facilities.jobs(state).flatMap((job) => job.parents);
  const dragon = newDragon(state, egg.species, reservedIds);
  const first = !discoveredSpecies(state).has(dragon.species);
  recordTime(state, now);
  egg.hatchedDragonId = dragon.id;
  state.dragons.push(dragon);
  if (!state.discoveries.includes(dragon.species)) state.discoveries.push(dragon.species);
  if (first) addPlayerXp(state, 20);
  if (dragon.species === 'ember') tutorial.advance(state, 'hatch-ember');
  if (dragon.species === 'tide') tutorial.advance(state, 'hatch-tide');
  return { ok: true as const, dragon, message: 'Вылупился ' + dragonLabel(dragon) + '!' };
}
