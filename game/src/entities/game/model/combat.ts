import { addFood, feedingOptions } from './food';
import { facilities } from './facilities';
import { levelBonus, strengthMilestone } from './growth';
import { shards as TimeShards } from './shards';
import {
  MAX_LEVEL,
  SPECIES,
  activeAffinities,
  activeElements,
  dragonElementLabel,
  dragonLabel,
  elementHomes,
  hasAwakening,
  known,
  owned,
} from './species';
import { tutorial } from './tutorial';
import {
  addPlayerXp,
  addStarMaterials,
  ARENA_PLAYER_LEVEL,
  ARENA_RANKS,
  expeditionXp,
  LEGACY_EXPEDITIONS,
  playerLevel,
  STAR_STEPS,
} from './progression';
import { bounded, goldRoom, reject } from './world';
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

const landmarks = [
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

export type TrainingOpponent = Pick<Dragon, 'species' | 'level'>;
type Opponent = TrainingOpponent & Pick<Dragon, 'stars'>;
const catalogOpponents = Object.values(SPECIES).filter(
  (species) => species.catalog && species.rarity !== 'Босс',
);
const islandOpponents = ['ember', 'tide', 'grove', 'mist', 'bloom', 'amber', 'aurora'];

function seeded(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

function maxStars(level: number) {
  return STAR_STEPS.filter((step) => level >= step.dragon).length;
}

const regions = [
  ['Берег Рассвета', 1, 7, ['Огонь', 'Вода', 'Зелень']],
  ['Ветряные проливы', 7, 10, ['Ветер', 'Земля']],
  ['Медные берега', 10, 14, ['Металл', 'Энергия']],
  ['Горячие ключи', 14, 18, ['Огонь', 'Вода', 'Зелень']],
  ['Сумеречные отмели', 18, 21, ['Свет', 'Тень', 'Пустота']],
  ['Острова преданий', 21, 25, ['Легенда']],
  ['Янтарные рощи', 25, 29, ['Божество', 'Древ']],
  ['Предел исполинов', 29, 33, ['Первород', 'Тиран', 'Земля']],
  ['Полярные воды', 33, 37, ['Свет', 'Вода', 'Ветер']],
  ['Край архипелага', 37, 40, ['Легенда', 'Тиран', 'Древ', 'Божество']],
] as const;
const waypoints = [
  'Высадка',
  'Лагуна',
  'Тропа',
  'Утёсы',
  'Переправа',
  'Роща',
  'Пещеры',
  'Хребет',
  'Перевал',
  'Стражи',
];

export const STAGES = regions.flatMap(([region, from, to, elements], chapter) => {
  const theme = new Set<string>(elements);
  const pool = catalogOpponents.filter((species) =>
    species.catalog!.elements.some((element) => theme.has(element)),
  );
  return waypoints.map((waypoint, local) => {
    const id = chapter * 10 + local;
    const knownStage = landmarks[LEGACY_EXPEDITIONS.findIndex((saved) => saved === id)];
    if (knownStage) return { ...knownStage, id, region, chapter, enemies: knownStage.enemies as Opponent[] };
    const random = seeded(id + 1371);
    const level = Math.round(from + ((to - from) * local) / 9);
    const count = id < 2 ? 1 : id < 7 ? 2 : 3;
    const choices =
      chapter === 0 || (chapter === 1 && local < 3)
        ? islandOpponents.slice(0, chapter ? 6 : 5)
        : pool.map((species) => species.id);
    const enemies: Opponent[] = [];
    for (let i = 0; i < count; i++) {
      const pick = Math.floor(random() * choices.length);
      const [species] = choices.splice(pick, 1);
      const levelOffset = local === 9 && chapter >= 8 ? i : local !== 9 && i > 0 ? 1 : 0;
      const enemyLevel = Math.max(1, level - levelOffset);
      const stars = Math.min(
        maxStars(enemyLevel),
        Math.floor(chapter / 2),
        chapter === 9 && local === 9 && i === 0 ? 4 : 3,
      );
      enemies.push({ species, level: enemyLevel, stars });
    }
    return {
      id,
      name: region + ' · ' + waypoint,
      description:
        local === 9
          ? 'Одолейте стражей, чтобы завершить главу.'
          : 'Исследуйте маршрут и пройдите встречу с местными драконами.',
      region,
      chapter,
      enemies,
      reward: {
        gold: 24 + Math.round(id * 2.4),
        food: 20 + Math.round(id * 1.1),
        boostHours: local === 9 ? [1, 4, 12, 24][Math.floor(chapter / 3)] : 0,
        repeatChance: local === 9 ? [0.2, 0.15, 0.1, 0.05][Math.floor(chapter / 3)] : 0,
      },
    };
  });
});

export function setTeam(state: GameState, ids: string[]) {
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3)
    return reject('В отряде должно быть от одного до трёх драконов.');
  if (new Set(ids).size !== ids.length || !ids.every((id) => owned(state, id)))
    return reject('Нужны разные драконы из коллекции.');
  state.team = ids.slice();
  return { ok: true as const, message: 'Отряд готов.' };
}

export function stats(id: string, level: number, strengthenedAt?: Dragon['strengthenedAt'], stars = 0) {
  const s = SPECIES[id];
  if (!known(id)) return null;
  const n = bounded(level, 1, 1, MAX_LEVEL) - 1;
  const multiplier = levelBonus(strengthenedAt, stars);
  const hp = Math.min(s.hp, 110) + Math.floor(Math.max(0, s.hp - 110) * 0.2);
  const attack = Math.min(s.attack, 24) + Math.floor(Math.max(0, s.attack - 24) * 0.2);
  return {
    hp: Math.round((hp + n * 15) * multiplier),
    attack: Math.round((attack + n * 4) * multiplier),
    speed: s.speed + n * 2,
  };
}

function power({ hp, attack }: { hp: number; attack: number }) {
  return Math.sqrt(hp * attack);
}

export function teamPower(state: GameState) {
  return Math.round(
    state.team.reduce((sum, id) => {
      const dragon = owned(state, id)!;
      return sum + power(stats(dragon.species, dragon.level, dragon.strengthenedAt, dragon.stars)!);
    }, 0),
  );
}

// Fire beats wood, wood beats water, water beats fire. Mixed advantages cancel.
const BEATS: Record<string, string> = { fire: 'wood', wood: 'water', water: 'fire' };
export function affinity(from: string, to: string) {
  return matchup(SPECIES[from].affinities, SPECIES[to].affinities);
}

function matchup(from: string[], to: string[]) {
  let score = 0;
  for (const a of from) {
    for (const b of to) {
      if (BEATS[a] === b) score += 1;
      if (BEATS[b] === a) score -= 1;
    }
  }
  if (score === 0) return 1;
  return score > 0 ? 1.3 : 0.8;
}

function fighter(dragon: Omit<Dragon, 'id'> & { id?: string }, side: 'ally' | 'npc', index: number) {
  const bonus = side === 'ally' ? dragon.strengthenedAt : strengthMilestone(dragon.level);
  const values = stats(dragon.species, dragon.level, bonus, dragon.stars)!;
  // If multiple elements contribute the same advantage, show the newest awakened spell.
  const spells = hasAwakening(dragon.species)
    ? activeElements(dragon)
        .reverse()
        .map((name) => ({ name, affinity: elementHomes[name] }))
    : [];
  return {
    id: side + '-' + index,
    species: dragon.species,
    name: dragon.id ? dragonLabel({ ...dragon, id: dragon.id }) : SPECIES[dragon.species].name,
    elements: dragonElementLabel(dragon),
    level: dragon.level,
    stars: dragon.stars,
    affinities: activeAffinities(dragon),
    spells,
    ...values,
    maxHp: values.hp,
  };
}

function takeTurn(
  attacker: ReturnType<typeof fighter>,
  opponents: ReturnType<typeof fighter>[],
  events: BattleEvent[],
  round: number,
  random: () => number,
) {
  let target = null;
  let best = Infinity;
  let effective = 1;
  for (const candidate of opponents) {
    if (candidate.hp <= 0) continue;
    const multiplier = matchup(attacker.affinities, candidate.affinities);
    const score = candidate.hp / multiplier;
    if (score < best) {
      best = score;
      target = candidate;
      effective = multiplier;
    }
  }
  if (!target) return;
  const critical = random() < 0.1;
  const power = attacker.attack * effective * (critical ? 1.45 : 1) * (0.93 + random() * 0.14);
  const damage = Math.min(target.hp, Math.max(1, Math.round(power)));
  target.hp -= damage;
  const defenses = target.affinities;
  const element = attacker.spells.find((spell) => matchup([spell.affinity], defenses) === effective);
  events.push({
    attacker: attacker.id,
    target: target.id,
    element,
    damage,
    hpAfter: target.hp,
    critical,
    effective,
    round,
  });
}

function opponentFighter(dragon: Opponent, slot: number) {
  return fighter({ ...dragon, awakenedAt: strengthMilestone(dragon.level) }, 'npc', slot);
}

export function battleLineup(state: GameState, opponents: readonly Opponent[]) {
  const allies = state.team.map((id, i) => fighter(owned(state, id)!, 'ally', i));
  const enemies = opponents.map(opponentFighter);
  return { allies, enemies };
}

export function expeditionLineup(state: GameState, stageIndex: number) {
  return battleLineup(state, STAGES[stageIndex].enemies);
}

export function recommendExpeditionTeam(state: Pick<GameState, 'dragons'>, stageIndex: number) {
  return recommendBattleTeam(state, STAGES[stageIndex].enemies.map(opponentFighter));
}

export function recommendBattleTeam(
  state: Pick<GameState, 'dragons'>,
  enemies: readonly Pick<ReturnType<typeof fighter>, 'affinities'>[],
) {
  return state.dragons
    .map((dragon) => {
      const { attack, hp, speed } = stats(dragon.species, dragon.level, dragon.strengthenedAt, dragon.stars)!;
      const affinities = activeAffinities(dragon);
      const damage = enemies.reduce(
        (sum, target) => sum + attack * matchup(affinities, target.affinities),
        0,
      );
      return { id: dragon.id, damage, hp, speed };
    })
    .sort((a, b) => b.damage - a.damage || b.hp - a.hp || b.speed - a.speed)
    .slice(0, 3)
    .map(({ id }) => id);
}

function simulateBattle(state: GameState, opponents: readonly Opponent[], random: () => number) {
  const { allies, enemies } = battleLineup(state, opponents);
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
  return trainingBattle(state, [{ species: speciesId, level }], random);
}

export function trainingBattle(
  state: GameState,
  opponents: readonly TrainingOpponent[],
  random = Math.random,
) {
  if (!tutorial.shipDocked(state)) return reject('Дождитесь экспедиционного корабля.');
  if (!opponents.length || opponents.length > 3) return reject('Выберите от одного до трёх соперников.');
  if (opponents.some(({ species }) => !known(species))) return reject('Выберите соперника из атласа.');
  if (opponents.some(({ level }) => !Number.isInteger(level) || level < 1 || level > MAX_LEVEL))
    return reject('Выберите доступный уровень соперника.');
  return simulateBattle(state, opponents, random);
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
    xp: firstClear ? expeditionXp(stageIndex) : 0,
    materials: firstClear && (stageIndex + 1) % 10 === 0 ? 2 : 0,
    timeCrystals: firstClear && stageIndex === 59 ? 1 : 0,
  };
}

function battleLoot(state: GameState, gold: number, food: number, random: () => number): Reward {
  const member = state.team[Math.floor(random() * state.team.length)];
  const diet = feedingOptions(state, member).filter((crop) => crop.element);
  const crop = diet[Math.floor(random() * diet.length)];
  const foodId = crop?.id ?? 'grain';
  const awarded = Math.min(goldRoom(state), gold);
  state.gold += awarded;
  return { gold: awarded, foodId, food: addFood(state, foodId, food), boostHours: 0 };
}

export function expeditionWon(state: GameState, stage: number) {
  return state.expeditionWins.includes(stage);
}

export function nextExpedition(state: GameState, stage: number) {
  return (
    STAGES.slice(stage + 1, state.cleared + 1).find((item) => !expeditionWon(state, item.id))?.id ?? null
  );
}

export function battle(state: GameState, stageIndex: number, random = Math.random) {
  if (!tutorial.shipDocked(state)) return reject('Дождитесь экспедиционного корабля.');
  if (!Number.isInteger(stageIndex) || !STAGES[stageIndex]) return reject('Неизвестный остров.');
  if (stageIndex > state.cleared) return reject('Сначала пройдите предыдущий остров.');
  const destination = STAGES[stageIndex];
  const result = simulateBattle(state, destination.enemies, random);
  const win = result.win;
  const firstClear = win && !expeditionWon(state, stageIndex);
  let reward: Reward = { gold: 0, food: 0, foodId: null, boostHours: 0 };
  if (win) {
    const loot = expeditionReward(stageIndex, firstClear);
    reward = battleLoot(state, loot.gold, loot.food, random);
    if (
      loot.boostHours &&
      (firstClear || random() < loot.boostChance) &&
      TimeShards.grant(state, loot.boostHours)
    ) {
      reward.boostHours = loot.boostHours;
    }
    if (firstClear) {
      state.expeditionWins.push(stageIndex);
      while (expeditionWon(state, state.cleared)) state.cleared++;
      if (loot.building) reward.building = loot.building;
      reward.xp = addPlayerXp(state, loot.xp);
      reward.materials = addStarMaterials(state, loot.materials);
      reward.timeCrystals = Math.min(loot.timeCrystals, TimeShards.MAX_CRYSTALS - state.timeCrystals);
      state.timeCrystals += reward.timeCrystals;
    } else if (stageIndex >= 79 && (stageIndex + 1) % 10 === 0) {
      state.repeatFinalWins = (state.repeatFinalWins + 1) % 5;
      if (!state.repeatFinalWins) {
        reward.materials = addStarMaterials(state, 1);
      }
    }
  }
  return { ...result, firstClear, reward, stageIndex };
}

// Rank anchors share the ordinary battle rules. Levels and stars adjust the budget
// before combat so that the displayed stats are the actual NPC stats.
const arenaBands = [
  [1, 250, 3, 8],
  [100, 440, 8, 15],
  [250, 700, 15, 21],
  [450, 950, 20, 27],
  [650, 1210, 26, 32],
  [850, 1490, 33, 38],
  [ARENA_RANKS, 1690, 38, 40],
] as const;

function arenaBudget(rank: number) {
  const end = arenaBands.findIndex(([last]) => rank <= last);
  const [last, power, minimum, maximum] = arenaBands[end];
  if (!end) return { power, minimum, maximum };
  const [first, base, low, high] = arenaBands[end - 1];
  const progress = (rank - first) / (last - first);
  return {
    power: Math.round(base + (power - base) * progress),
    minimum: Math.round(low + (minimum - low) * progress),
    maximum: Math.round(high + (maximum - high) * progress),
  };
}

export function arenaReward(rank: number) {
  return {
    gold: 24 + Math.floor(rank / 12),
    food: 20 + Math.floor(rank / 20),
    boostHours: rank % 50 === 0 ? (rank % 200 === 0 ? 12 : 4) : 0,
    xp: rank % 10 === 0 ? 15 : 0,
    materials: rank % 20 === 0 ? 1 : 0,
  };
}

export function arenaOpponent(state: Pick<GameState, 'arenaSeed'>, rank: number) {
  if (!Number.isInteger(rank) || rank < 1 || rank > ARENA_RANKS) return null;
  const budget = arenaBudget(rank);
  const random = seeded(state.arenaSeed ^ Math.imul(rank, 0x9e3779b1));
  const early = rank <= 25;
  const catalog = early
    ? catalogOpponents.filter(
        (s) =>
          s.affinities.length === 1 &&
          s.catalog!.elements.some(
            (element) => element === 'Огонь' || element === 'Вода' || element === 'Зелень',
          ),
      )
    : catalogOpponents;
  const speciesIds = [...islandOpponents.slice(0, early ? 6 : 7), ...catalog.map(({ id }) => id)];
  const entries = speciesIds
    .flatMap((species) => {
      const candidates = [];
      for (let level = budget.minimum; level <= budget.maximum; level++) {
        const limit = maxStars(level);
        for (let stars = rank >= 800 ? 0 : Math.max(0, limit - 1); stars <= limit; stars++) {
          const values = stats(species, level, strengthMilestone(level), stars)!;
          candidates.push({ species, level, stars, power: power(values), speed: values.speed });
        }
      }
      return candidates;
    })
    .sort((a, b) => a.power - b.power);
  type Candidate = (typeof entries)[number];
  let best: Candidate[] = [];
  let bestError = Infinity;

  function closest(target: number) {
    let low = 0;
    let high = entries.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (entries[middle].power < target) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  for (let attempt = 0; attempt < 180; attempt++) {
    const first = entries[Math.floor(random() * entries.length)];
    const second = entries[Math.floor(random() * entries.length)];
    if (first.species === second.species || Math.abs(first.speed - second.speed) > 14) continue;
    const target = budget.power - first.power - second.power;
    const index = closest(target);
    for (let offset = -4; offset <= 4; offset++) {
      const third = entries[index + offset];
      if (!third || third.species === first.species || third.species === second.species) continue;
      if (
        Math.max(first.speed, second.speed, third.speed) - Math.min(first.speed, second.speed, third.speed) >
        14
      )
        continue;
      if (Math.max(first.power, second.power, third.power) > budget.power * 0.43) continue;
      const affinities = [first, second, third].map(({ species }) => SPECIES[species].affinities);
      if (
        early &&
        affinities[0].length === 1 &&
        affinities.every((types) => types.length === 1 && types[0] === affinities[0][0])
      )
        continue;
      const error = Math.abs(third.power - target);
      if (error < bestError) {
        best = [first, second, third];
        bestError = error;
      }
      if (error <= budget.power * 0.025) break;
    }
    if (bestError <= budget.power * 0.025) break;
  }
  // A reproducible fallback keeps the rank playable with a reduced catalogue.
  if (!best.length) {
    const level = Math.round((budget.minimum + budget.maximum) / 2);
    best = islandOpponents.slice(0, 3).map((species) => {
      const stars = maxStars(level);
      const values = stats(species, level, strengthMilestone(level), stars)!;
      return { species, level, stars, power: power(values), speed: values.speed };
    });
  }
  return {
    enemies: best.map(({ species, level, stars }) => ({ species, level, stars })),
    power: Math.round(best.reduce((sum, candidate) => sum + candidate.power, 0)),
    target: budget.power,
  };
}

export function arenaBattle(state: GameState, random = Math.random) {
  if (!tutorial.shipDocked(state) || playerLevel(state) < ARENA_PLAYER_LEVEL)
    return reject('Арена открывается на 8-м уровне игрока после прибытия корабля.');
  if (state.team.length !== 3) return reject('Для Арены выберите троих драконов.');
  const rank = state.arenaCleared + 1;
  const opponent = arenaOpponent(state, rank);
  if (!opponent) return reject('Вы прошли все ранги Арены.');
  const result = simulateBattle(state, opponent.enemies, random);
  let reward: Reward = { gold: 0, food: 0, foodId: null, boostHours: 0 };
  if (result.win) {
    const loot = arenaReward(rank);
    reward = battleLoot(state, loot.gold, loot.food, random);
    if (loot.boostHours && TimeShards.grant(state, loot.boostHours)) reward.boostHours = loot.boostHours;
    state.arenaCleared = rank;
    reward.xp = addPlayerXp(state, loot.xp);
    reward.materials = addStarMaterials(state, loot.materials);
  }
  return { ...result, reward, rank };
}
