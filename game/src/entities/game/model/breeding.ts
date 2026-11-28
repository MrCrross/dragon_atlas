import {
  SPECIES,
  eggPriceForRarity,
  inheritedElements,
  known,
  owned,
  dragonLabel,
  newDragon,
} from './species';
import { HOUR, recordTime, reject } from './world';
import { facilities, type EggDestination } from './facilities';
import { dragonGoldPerHour } from './production';
import { addPlayerXp, DEN_DRAGON_LEVEL, eggUnlock, playerLevel } from './progression';
import { tutorial } from './tutorial';
import type { Egg, GameState } from './types';

export const BREED_TIME = 30000;
export const HATCH_TIME = 60000;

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
  if (idA === idB) return [idA];
  const classic = recipe(idA, idB);
  if (classic) return [classic];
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
  return [...offspring].filter((id) => !state || playerLevel(state) >= eggUnlock(id)).sort();
}

export function breedCost(idA: string, idB: string) {
  if (!known(idA) || !known(idB)) return 0;
  return recipe(idA, idB) === 'aurora' ? 75 : 30;
}

export function breedDuration(id: string, level = 1) {
  const seconds = SPECIES[id]?.catalog?.timingSeconds.breeding;
  const base = seconds && seconds > 0 ? seconds * 1000 : BREED_TIME;
  return Math.max(1, Math.round((base * (100 - facilities.breedingReduction(level))) / 100));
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
  if (state.gold < cost) return reject('Недостаточно золота.');
  const choices = breedingOptions(a.species, b.species, state);
  if (!choices.length) return reject('Для возможного потомства пока закрыты стихийные постройки.');
  const id = choices[Math.floor(random() * choices.length)];
  now = recordTime(state, now);
  state.gold -= cost;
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
  const species = known(id) ? SPECIES[id] : undefined;
  return species?.catalog ? eggPriceForRarity(species.rarity, dragonGoldPerHour(id, 1)) : 0;
}

function incubate(species: string, parents: string[], now: number, duration: number): Egg {
  const egg: Egg = { species, parents, startedAt: now, readyAt: now + duration };
  if (duration >= 24 * HOUR) egg.earliestReadyAt = now + Math.min(24 * HOUR, Math.ceil(duration / 4));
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
  const egg = incubate(id, [], now, duration);
  const { hatchery, nest } = place;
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
  const egg = incubate(species, parents, now, hatchDuration(species));
  const { hatchery, nest } = place;
  hatchery.eggs[nest] = egg;
  den.breeding = null;
  return { ok: true as const, egg, nest, slot: hatchery.slot, message: 'Яйцо перенесено в инкубатор.' };
}

export function hatch(state: GameState, now = Date.now(), nest = 0, slot?: number) {
  const hatchery = facilities.building(state, 'hatchery', slot);
  const egg = hatchery?.eggs[nest];
  if (!hatchery || !egg) return reject('В этом гнезде нет яйца.');
  now = Math.max(state.clockAt, now);
  if (now < egg.readyAt) return reject('Дракон ещё не вылупился.');
  recordTime(state, now);
  const dragon = newDragon(state, egg.species);
  hatchery.eggs[nest] = null;
  const first = !state.dragons.some((item) => item.species === dragon.species);
  state.dragons.push(dragon);
  if (first) addPlayerXp(state, 20);
  if (dragon.species === 'ember') tutorial.advance(state, 'hatch-ember');
  if (dragon.species === 'tide') tutorial.advance(state, 'hatch-tide');
  return { ok: true as const, dragon, message: 'На острове появился ' + dragonLabel(dragon) + '!' };
}
