import { age as dragonAge } from './age';
import { foods as FOODS } from './farms';
import { SPECIES, activeElements, inheritedElements, known, owned } from './species';
import { MAX_RESOURCE, lookup } from './world';
import type { Dragon, GameState } from './types';

export function foodElements(subject: string | Pick<Dragon, 'species' | 'awakenedAt'>) {
  const speciesId = typeof subject === 'string' ? subject : subject.species;
  if (!known(speciesId)) return [];
  const spec = SPECIES[speciesId];
  if (!spec.catalog) {
    return spec.affinities.length > 1 ? [spec.element, ...inheritedElements.get(speciesId)!] : [spec.element];
  }
  const elements = typeof subject === 'string' ? spec.catalog.elements : activeElements(subject);
  // Clan dragons without recorded elements use the clan diet.
  return elements.length ? elements.slice() : ['Клан'];
}

export function foodTotal(state: GameState) {
  return state.food + Object.values(state.foodStock).reduce((sum, quantity) => sum + quantity, 0);
}

export function foodAmount(state: GameState, id: string) {
  if (!lookup(FOODS, id)) return 0;
  return id === 'grain' ? state.food : state.foodStock[id] || 0;
}

export function addFood(state: GameState, id: string, quantity: number) {
  if (!lookup(FOODS, id) || !Number.isSafeInteger(quantity) || quantity <= 0) return 0;
  const added = Math.min(quantity, MAX_RESOURCE - foodTotal(state));
  if (added <= 0) return 0;
  if (id === 'grain') state.food += added;
  else state.foodStock[id] = foodAmount(state, id) + added;
  return added;
}

export function foodOptions(dragon: Pick<Dragon, 'species' | 'level' | 'awakenedAt'>) {
  const age = dragonAge.stage(dragon.level).key;
  const elements = foodElements(dragon);
  return Object.values(FOODS).filter(
    (food) => food.age === age && (food.element === null || elements.includes(food.element)),
  );
}

export function feedingOptions(state: GameState, id: string) {
  const dragon = owned(state, id);
  return dragon ? foodOptions(dragon).map((food) => ({ ...food, amount: foodAmount(state, food.id) })) : [];
}
