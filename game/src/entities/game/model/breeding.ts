import { SPECIES, inheritedElements, known, owned, dragonLabel, newDragon } from './species';
import { recordTime, reject } from './world';
import type { GameState } from './types';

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

export function breedingOptions(idA: string, idB: string) {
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
  return [...offspring].sort();
}

export function breedCost(idA: string, idB: string) {
  if (!known(idA) || !known(idB)) return 0;
  return recipe(idA, idB) === 'aurora' ? 75 : 30;
}

export function breedDuration(id: string) {
  const seconds = SPECIES[id]?.catalog?.timingSeconds.breeding;
  return seconds && seconds > 0 ? seconds * 1000 : BREED_TIME;
}

export function breed(state: GameState, idA: string, idB: string, now = Date.now(), random = Math.random) {
  if (state.breeding) return reject('Логово уже занято.');
  const a = owned(state, idA),
    b = owned(state, idB);
  if (!a || !b) return reject('Оба родителя должны жить на острове.');
  if (a === b) return reject('Выберите двух разных драконов.');
  const cost = breedCost(a.species, b.species);
  if (state.gold < cost) return reject('Недостаточно золота.');
  const choices = breedingOptions(a.species, b.species);
  const id = choices[Math.floor(random() * choices.length)];
  now = recordTime(state, now);
  state.gold -= cost;
  state.breeding = { species: id, parents: [idA, idB], startedAt: now, readyAt: now + breedDuration(id) };
  return { ok: true as const, breeding: state.breeding, message: 'Драконы устроились в логове.' };
}

export function hatchDuration(id: string) {
  const seconds = SPECIES[id]?.catalog?.timingSeconds.hatching;
  return seconds && seconds > 0 ? seconds * 1000 : HATCH_TIME;
}

export function catalogEggCost(id: string) {
  // Island gold buys passage for one egg from the archipelago.
  return known(id) && SPECIES[id].catalog ? 50 : 0;
}

export function buyCatalogEgg(state: GameState, id: string, now = Date.now()) {
  const cost = catalogEggCost(id);
  if (!cost) return reject('Такого яйца нет в атласе.');
  if (state.egg) return reject('Освободите инкубатор для нового яйца.');
  if (state.gold < cost) return reject('Недостаточно золота для доставки яйца.');
  now = recordTime(state, now);
  state.gold -= cost;
  state.egg = { species: id, parents: [], startedAt: now, readyAt: now + hatchDuration(id) };
  return { ok: true as const, egg: state.egg, message: 'Яйцо доставлено в инкубатор.' };
}

export function transferEgg(state: GameState, now = Date.now()) {
  if (!state.breeding) return reject('В логове пока нет яйца.');
  if (state.egg) return reject('Освободите инкубатор, чтобы перенести яйцо.');
  now = Math.max(state.clockAt, now);
  if (state.breeding.readyAt > now) return reject('Яйцо ещё не готово к переносу.');
  recordTime(state, now);
  state.egg = { ...state.breeding, startedAt: now, readyAt: now + hatchDuration(state.breeding.species) };
  state.breeding = null;
  return { ok: true as const, egg: state.egg, message: 'Яйцо перенесено в инкубатор.' };
}

export function hatch(state: GameState, now = Date.now()) {
  if (!state.egg) return reject('В инкубаторе нет яйца.');
  now = Math.max(state.clockAt, now);
  if (now < state.egg.readyAt) return reject('Дракон ещё не вылупился.');
  recordTime(state, now);
  const dragon = newDragon(state, state.egg.species);
  state.egg = null;
  state.dragons.push(dragon);
  return { ok: true as const, dragon, message: 'На острове появился ' + dragonLabel(dragon) + '!' };
}
