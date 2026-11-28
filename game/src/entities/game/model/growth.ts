import { age as dragonAge } from './age';
import { feedingOptions } from './food';
import { dragonHome, settleHome } from './production';
import { addPlayerXp, DEN_DRAGON_LEVEL } from './progression';
import { MAX_LEVEL, dragonLabel, owned } from './species';
import { recordTime, reject } from './world';
import type { GameState, StrengthMilestone } from './types';

type GrowthAction = 'feed' | 'evolve' | 'strengthen';
const actions = {
  feed: 'Этому дракону доступно обычное кормление.',
  evolve: 'Дракон готов повзрослеть.',
  strengthen: 'Сначала усильте дракона взрослым кормом его стихии.',
};

export function strengthMilestone(level: number): StrengthMilestone | undefined {
  if (level >= 30) return 30;
  if (level >= 20) return 20;
}

export function levelBonus(strengthenedAt?: StrengthMilestone, stars = 0) {
  const bonus = strengthenedAt === 30 ? 40 : strengthenedAt === 20 ? 20 : 0;
  return (100 + bonus + stars * 5) / 100;
}

export function growthInfo(
  state: GameState,
  id: string,
): { action: GrowthAction | null; cost: number; multiplier: number; milestone?: StrengthMilestone } {
  const dragon = owned(state, id);
  const multiplier = levelBonus(dragon?.strengthenedAt, dragon?.stars);
  if (!dragon) return { action: null, cost: 0, multiplier };
  const next = dragon.strengthenedAt === undefined ? 20 : dragon.strengthenedAt === 20 ? 30 : null;
  const portion = 8 + 6 * dragon.level;
  if (next && dragon.level >= next)
    return { action: 'strengthen', cost: portion * 2, multiplier, milestone: next };
  if (dragon.level >= MAX_LEVEL) return { action: null, cost: 0, multiplier };
  const evolution = dragonAge.stage(dragon.level + 1) !== dragonAge.stage(dragon.level);
  return { action: evolution ? 'evolve' : 'feed', cost: evolution ? portion * 2 : portion, multiplier };
}

export function feedCost(state: GameState, id: string) {
  return growthInfo(state, id).cost;
}

function grow(state: GameState, id: string, action: GrowthAction, now: number, foodId?: string) {
  const dragon = owned(state, id);
  if (!dragon) return reject('Дракона пока нет на острове.');
  const growth = growthInfo(state, id);
  if (!growth.action) return reject('Дракон уже достиг предельного уровня.');
  if (growth.action !== action) return reject(actions[growth.action]);
  const cost = growth.cost;
  const choices = feedingOptions(state, id).filter(
    (food) => action !== 'strengthen' || (food.age === 'adult' && food.element !== null),
  );
  const food =
    foodId === undefined
      ? choices.find((option) => option.amount >= cost)
      : choices.find((option) => option.id === foodId);
  if (!food && foodId !== undefined) return reject('Этот корм не подходит дракону по возрасту или стихии.');
  if (!food || food.amount < cost) return reject('Недостаточно подходящего корма.');
  now = recordTime(state, now);
  const home = action === 'strengthen' ? null : dragonHome(state, id);
  if (home) settleHome(state, home, now);
  if (food.id === 'grain') state.food -= cost;
  else if (food.amount === cost) delete state.foodStock[food.id];
  else state.foodStock[food.id] -= cost;
  if (growth.milestone) {
    dragon.strengthenedAt = growth.milestone;
    const bonus = Math.round(100 * (levelBonus(growth.milestone) - 1));
    const xp = addPlayerXp(state, Math.ceil(dragon.level / 5));
    const message = 'Усиление получено. Постоянный бонус к здоровью и атаке +' + bonus + '%.';
    return { ok: true as const, level: dragon.level, foodId: food.id, xp, message: message + xpNotice(xp) };
  }
  dragon.level += 1;
  const firstPair =
    dragon.level === DEN_DRAGON_LEVEL &&
    state.dragons.filter((d) => d.level >= DEN_DRAGON_LEVEL).length === 2;
  const xp = addPlayerXp(state, Math.ceil(dragon.level / 5) + (firstPair ? 10 : 0));
  let message = dragonLabel(dragon) + ' достиг уровня ' + dragon.level + '.';
  if (action === 'evolve')
    message += ' Новая стадия — ' + dragonAge.stage(dragon.level).name.toLowerCase() + '.';
  return { ok: true as const, level: dragon.level, foodId: food.id, xp, message: message + xpNotice(xp) };
}

function xpNotice(xp: number) {
  return xp ? ' +' + xp + ' XP игрока.' : '';
}

export function feed(state: GameState, id: string, now = Date.now(), foodId?: string) {
  return grow(state, id, 'feed', now, foodId);
}

export function evolve(state: GameState, id: string, now = Date.now(), foodId?: string) {
  return grow(state, id, 'evolve', now, foodId);
}

export function strengthen(state: GameState, id: string, now = Date.now(), foodId?: string) {
  return grow(state, id, 'strengthen', now, foodId);
}
