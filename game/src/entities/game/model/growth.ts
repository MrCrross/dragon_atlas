import { age as dragonAge } from './age';
import { feedingOptions } from './food';
import { dragonHome, settleHome } from './production';
import { MAX_LEVEL, dragonLabel, owned } from './species';
import { recordTime, reject } from './world';
import type { GameState } from './types';

export function levelBonus(level: number | undefined) {
  if (level && level >= 30) return 1.4;
  if (level && level >= 20) return 1.2;
  return 1;
}

export function growthInfo(state: GameState, id: string) {
  const dragon = owned(state, id);
  const multiplier = levelBonus(dragon?.level);
  if (!dragon || dragon.level >= MAX_LEVEL) return { action: null, cost: 0, multiplier };
  const evolution = dragonAge.stage(dragon.level + 1) !== dragonAge.stage(dragon.level);
  const cost = (8 + 6 * dragon.level) * (evolution ? 2 : 1);
  return { action: evolution ? ('evolve' as const) : ('feed' as const), cost, multiplier };
}

export function feedCost(state: GameState, id: string) {
  return growthInfo(state, id).cost;
}

function grow(state: GameState, id: string, action: 'feed' | 'evolve', now: number, foodId?: string) {
  const dragon = owned(state, id);
  if (!dragon) return reject('Дракона пока нет на острове.');
  const growth = growthInfo(state, id);
  if (!growth.action) return reject('Дракон уже достиг предельного уровня.');
  if (growth.action !== action)
    return reject(
      growth.action === 'evolve' ? 'Дракон готов к эволюции.' : 'Эволюция доступна на 5-м и 10-м уровнях.',
    );
  const cost = growth.cost;
  const choices = feedingOptions(state, id);
  const food =
    foodId === undefined
      ? choices.find((option) => option.amount >= cost)
      : choices.find((option) => option.id === foodId);
  if (!food && foodId !== undefined) return reject('Этот корм не подходит дракону по возрасту или стихии.');
  if (!food || food.amount < cost) return reject('Недостаточно подходящего корма.');
  now = recordTime(state, now);
  const home = dragonHome(state, id);
  if (home) settleHome(state, home, now);
  if (food.id === 'grain') state.food -= cost;
  else if (food.amount === cost) delete state.foodStock[food.id];
  else state.foodStock[food.id] -= cost;
  dragon.level += 1;
  let message = dragonLabel(dragon) + ' достиг уровня ' + dragon.level + '.';
  if (action === 'evolve')
    message += ' Новая стадия — ' + dragonAge.stage(dragon.level).name.toLowerCase() + '.';
  const multiplier = levelBonus(dragon.level);
  if (multiplier > growth.multiplier)
    message += ' Здоровье и атака усилены на ' + Math.round(100 * (multiplier - 1)) + '%.';
  return { ok: true as const, level: dragon.level, foodId: food.id, message };
}

export function feed(state: GameState, id: string, now = Date.now(), foodId?: string) {
  return grow(state, id, 'feed', now, foodId);
}

export function evolve(state: GameState, id: string, now = Date.now(), foodId?: string) {
  return grow(state, id, 'evolve', now, foodId);
}
