import { addFood, feedingOptions } from './food';
import { facilities } from './facilities';
import { levelBonus, strengthMilestone } from './growth';
import { shards as TimeShards } from './shards';
import { MAX_LEVEL, SPECIES, dragonLabel, known, owned } from './species';
import { tutorial } from './tutorial';
import { MAX_RESOURCE, bounded, reject } from './world';
import type { BattleEvent, Dragon, Fighter, GameState, Reward } from './types';

function stage(
  id: number,
  name: string,
  description: string,
  roster: [string, number][],
  gold: number,
  food: number,
  boostHours: number,
  repeatChance: number,
) {
  const enemies = roster.map(([species, level]) => ({ species, level }));
  return { id, name, description, enemies, reward: { gold, food, boostHours, repeatChance } };
}

export const STAGES = [
  stage(
    0,
    'Тихая бухта',
    'У причала дикий Искрик собирает ракушки. Здесь начинается путь по архипелагу.',
    [['ember', 1]],
    26,
    22,
    1,
    0.2,
  ),
  stage(
    1,
    'Мшистые ступени',
    'За каменной лестницей пара драконов сторожит тропу в зарослях.',
    [
      ['grove', 3],
      ['tide', 2],
    ],
    35,
    28,
    1,
    0.2,
  ),
  stage(
    2,
    'Дымные ключи',
    'Среди горячих источников обитают первые гибриды двух стихий.',
    [
      ['mist', 6],
      ['ember', 4],
      ['grove', 4],
    ],
    46,
    38,
    4,
    0.15,
  ),
  stage(
    3,
    'Сад лотосов',
    'На острове цветущих заводей драконы умеют долго держать оборону.',
    [
      ['bloom', 9],
      ['tide', 8],
      ['grove', 7],
    ],
    58,
    48,
    4,
    0.15,
  ),
  stage(
    4,
    'Янтарный мыс',
    'Отблески панцирей выдают стражей мыса ещё до подхода к берегу.',
    [
      ['amber', 12],
      ['mist', 12],
      ['ember', 11],
    ],
    72,
    60,
    12,
    0.1,
  ),
  stage(
    5,
    'Облачные скалы',
    'Три редких дракона заняли вершины над облаками.',
    [
      ['mist', 17],
      ['bloom', 16],
      ['amber', 16],
    ],
    90,
    74,
    12,
    0.1,
  ),
  stage(
    6,
    'Маяк сияния',
    'Хранитель маяка и его спутники ждут у последней отметки атласа.',
    [
      ['aurora', 22],
      ['amber', 20],
      ['bloom', 20],
    ],
    125,
    94,
    24,
    0.05,
  ),
];

export function setTeam(state: GameState, ids: string[]) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3)
    return reject('В отряде должно быть от одного до трёх драконов.');
  if (new Set(ids).size !== ids.length || !ids.every((id) => owned(state, id)))
    return reject('Нужны разные драконы из коллекции.');
  state.team = ids.slice();
  return { ok: true as const, message: 'Отряд готов.' };
}

export function stats(id: string, level: number, strengthenedAt?: Dragon['strengthenedAt']) {
  const s = SPECIES[id];
  if (!known(id)) return null;
  const n = bounded(level, 1, 1, MAX_LEVEL) - 1;
  const multiplier = levelBonus(strengthenedAt);
  return {
    hp: Math.round((s.hp + n * 15) * multiplier),
    attack: Math.round((s.attack + n * 4) * multiplier),
    speed: s.speed + n * 2,
  };
}

// Fire beats wood, wood beats water, water beats fire. Mixed advantages cancel.
const BEATS: Record<string, string> = { fire: 'wood', wood: 'water', water: 'fire' };
export function affinity(from: string, to: string) {
  let score = 0;
  for (const a of SPECIES[from].affinities) {
    for (const b of SPECIES[to].affinities) {
      if (BEATS[a] === b) score += 1;
      if (BEATS[b] === a) score -= 1;
    }
  }
  if (score === 0) return 1;
  return score > 0 ? 1.3 : 0.8;
}

function fighter(dragon: Omit<Dragon, 'id'> & { id?: string }, side: 'ally' | 'npc', index: number) {
  const bonus = side === 'ally' ? dragon.strengthenedAt : strengthMilestone(dragon.level);
  const values = stats(dragon.species, dragon.level, bonus)!;
  return {
    id: side + '-' + index,
    species: dragon.species,
    name: dragon.id ? dragonLabel({ ...dragon, id: dragon.id }) : SPECIES[dragon.species].name,
    level: dragon.level,
    ...values,
    maxHp: values.hp,
  };
}

function takeTurn(
  attacker: Fighter,
  opponents: Fighter[],
  events: BattleEvent[],
  round: number,
  random: () => number,
) {
  let target = null;
  let best = Infinity;
  for (const candidate of opponents) {
    if (candidate.hp <= 0) continue;
    const score = candidate.hp / affinity(attacker.species, candidate.species);
    if (score < best) {
      best = score;
      target = candidate;
    }
  }
  if (!target) return;
  const effective = affinity(attacker.species, target.species);
  const critical = random() < 0.1;
  const power = attacker.attack * effective * (critical ? 1.45 : 1) * (0.93 + random() * 0.14);
  const damage = Math.min(target.hp, Math.max(1, Math.round(power)));
  target.hp -= damage;
  events.push({
    attacker: attacker.id,
    target: target.id,
    damage,
    hpAfter: target.hp,
    critical,
    effective,
    round,
  });
}

function simulateBattle(
  state: GameState,
  opponents: Pick<Dragon, 'species' | 'level'>[],
  random: () => number,
) {
  const allies = state.team.map((id, i) => fighter(owned(state, id)!, 'ally', i));
  const enemies = opponents.map((dragon, i) => fighter(dragon, 'npc', i));
  const left = allies.map((f) => ({ ...f }));
  const right = enemies.map((f) => ({ ...f }));
  const all = [...left, ...right];
  const events: BattleEvent[] = [];
  const alive = (f: Fighter) => f.hp > 0;
  let round = 1;
  while (left.some(alive) && right.some(alive)) {
    const order = all.filter(alive).map((f) => ({ f, priority: f.speed + random() * 0.99 }));
    order.sort((a, b) => b.priority - a.priority);
    for (const { f } of order) {
      if (f.hp > 0) takeTurn(f, left.includes(f) ? right : left, events, round, random);
    }
    round += 1;
  }
  const win = left.some(alive);
  return { ok: true as const, message: win ? 'Победа!' : 'Отряд отступил.', win, events, allies, enemies };
}

export function spar(state: GameState, speciesId: string, level: number, random = Math.random) {
  if (!tutorial.shipDocked(state)) return reject('Дождитесь экспедиционного корабля.');
  if (!known(speciesId)) return reject('Выберите соперника из атласа.');
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL)
    return reject('Выберите доступный уровень соперника.');
  return simulateBattle(state, [{ species: speciesId, level }], random);
}

export function expeditionReward(stageIndex: number, firstClear: boolean) {
  const { gold, food, boostHours, repeatChance } = STAGES[stageIndex].reward;
  const factor = firstClear ? 1 : 0.4;
  return {
    gold: Math.floor(gold * factor),
    food: Math.floor(food * factor),
    boostHours,
    boostChance: firstClear ? 1 : repeatChance,
    building: firstClear ? facilities.reward(stageIndex) : undefined,
  };
}

export function battle(state: GameState, stageIndex: number, random = Math.random) {
  if (!tutorial.shipDocked(state)) return reject('Дождитесь экспедиционного корабля.');
  if (!Number.isInteger(stageIndex) || !STAGES[stageIndex]) return reject('Неизвестный остров.');
  if (stageIndex > state.cleared) return reject('Сначала пройдите предыдущий остров.');
  const destination = STAGES[stageIndex];
  const result = simulateBattle(state, destination.enemies, random);
  const win = result.win;
  const firstClear = win && state.cleared === stageIndex;
  const reward: Reward = { gold: 0, food: 0, foodId: null, boostHours: 0 };
  if (win) {
    const loot = expeditionReward(stageIndex, firstClear);
    const member = state.team[Math.floor(random() * state.team.length)];
    const diet = feedingOptions(state, member).filter((crop) => crop.element);
    const crop = diet[Math.floor(random() * diet.length)];
    reward.foodId = crop.id;
    reward.food = addFood(state, crop.id, loot.food);
    reward.gold = Math.min(MAX_RESOURCE - state.gold, loot.gold);
    state.gold += reward.gold;
    if ((firstClear || random() < loot.boostChance) && TimeShards.grant(state, loot.boostHours)) {
      reward.boostHours = loot.boostHours;
    }
    if (firstClear) {
      state.cleared += 1;
      if (loot.building) reward.building = loot.building;
    }
  }
  return { ...result, firstClear, reward, stageIndex };
}
