import { age as dragonAge } from './age';
import { foods as FOODS } from './farms';
import { SPECIES, inheritedElements, owned } from './species';
import { MAX_RESOURCE, lookup } from './world';
import type { GameState } from './types';

export function foodElements(speciesId: string) {
  const elements = inheritedElements.get(speciesId);
  if (!elements) return [];
  const spec = SPECIES[speciesId];
  if (!spec.catalog && spec.affinities.length > 1) return [spec.element, ...elements];
  // The four clan dragons have no recorded elements in the catalogue.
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

export function feedingOptions(state: GameState, id: string) {
  const dragon = owned(state, id);
  if (!dragon) return [];
  const age = dragonAge.stage(dragon.level).key;
  const elements = foodElements(dragon.species);
  return Object.values(FOODS)
    .filter((food) => food.age === age && (food.element === null || elements.includes(food.element)))
    .map((food) => ({ ...food, amount: foodAmount(state, food.id) }));
}
