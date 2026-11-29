import { catalogEggCost } from './breeding';
import { releaseHatchedNest } from './facilities';
import { assignFarmWorker } from './farming';
import { assignDragon, dragonHome } from './production';
import { dragonLabel, owned } from './species';
import { tutorial } from './tutorial';
import type { GameState } from './types';
import { recordTime, reject } from './world';

export function dragonSaleInfo(state: GameState, id: string) {
  const dragon = owned(state, id);
  if (!dragon) return null;
  const price = ((tutorial.starterEggCost(dragon.species) || catalogEggCost(dragon.species)) * 4) / 5;
  return { price, endsTutorial: Boolean(state.tutorial) };
}

export function sellDragon(state: GameState, id: string, now = Date.now()) {
  const dragon = owned(state, id);
  const sale = dragonSaleInfo(state, id);
  if (!dragon || !sale) return reject('Дракона пока нет на острове.');
  if (sale.endsTutorial) tutorial.skip(state);
  now = recordTime(state, now);
  if (!state.discoveries.includes(dragon.species)) state.discoveries.push(dragon.species);
  releaseHatchedNest(state, id);
  if (dragonHome(state, id)) assignDragon(state, id, null, now);
  for (const farm of state.buildings) {
    if (farm.kind === 'farm' && farm.workerId === id) assignFarmWorker(state, farm.slot, null, now);
  }
  state.team = state.team.filter((member) => member !== id);
  state.dragons.splice(state.dragons.indexOf(dragon), 1);
  state.gold += sale.price;
  return {
    ok: true as const,
    gold: sale.price,
    message: dragonLabel(dragon) + ' продан. +' + sale.price + ' золота.',
  };
}
