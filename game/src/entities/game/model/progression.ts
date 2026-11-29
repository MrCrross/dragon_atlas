import { age } from './age';
import { crops, farms } from './farms';
import { addFood } from './food';
import { activeElements, eggRarityUnlock, SPECIES } from './species';
import { goldRoom, grantBoost, MAX_RESOURCE, reject } from './world';
import type { Dragon, GameState } from './types';

const previousThresholds = [
  0, 30, 75, 105, 140, 180, 225, 275, 330, 390, 455, 525, 600, 680, 765, 855, 950, 1050, 1160, 1280, 1410,
  1550, 1700, 1860, 2030,
];
const thresholds = [
  0, 30, 80, 115, 155, 200, 250, 305, 365, 430, 505, 590, 685, 785, 895, 1015, 1145, 1290, 1445, 1615, 1795,
  2010, 2260, 2545, 2860, 3160, 3470, 3800, 4160, 4540,
];

export function migratePlayerXp(xp: number) {
  const next = previousThresholds.findIndex((required) => required > xp);
  if (next < 0) return thresholds[previousThresholds.length - 1];
  const previous = previousThresholds[next - 1];
  const fraction = (xp - previous) / (previousThresholds[next] - previous);
  return thresholds[next - 1] + Math.floor(fraction * (thresholds[next] - thresholds[next - 1]));
}
const farmUnlocks: Record<string, number> = {
  fire: 1,
  water: 2,
  plant: 3,
  earth: 4,
  wind: 4,
  metal: 5,
  energy: 5,
  steam: 6,
  bloom: 6,
  amber: 7,
  light: 9,
  shadow: 9,
  void: 11,
  clan: 11,
  legend: 13,
  divine: 15,
  ancient: 15,
  primal: 17,
  tyrant: 17,
  aurora: 20,
};

export const DEN_DRAGON_LEVEL = age.stages[1].minLevel;
export const MAX_PLAYER_LEVEL = thresholds.length;
export const COLLECT_ALL_PLAYER_LEVEL = 4;
export const ARENA_PLAYER_LEVEL = 8;
export const ARENA_RANKS = 1000;
export const ISLAND_LEVELS = [3, 7, 11, 15, 19, 21, 23, 25] as const;
export const LEGACY_EXPEDITIONS = [0, 3, 7, 15, 23, 38, 54] as const;

export function playerLevel({ xp }: Pick<GameState, 'xp'>) {
  const next = thresholds.findIndex((required) => required > xp);
  return next < 0 ? MAX_PLAYER_LEVEL : next;
}

export function playerProgress(state: GameState) {
  const level = playerLevel(state);
  return { level, xp: state.xp, from: thresholds[level - 1], to: thresholds[level] ?? null };
}

export function acknowledgePlayerLevel(state: GameState) {
  if (state.seenPlayerLevel < playerLevel(state)) state.seenPlayerLevel++;
}

export function buildingUnlock(type: string) {
  if (type === 'wood') return farmUnlocks.plant;
  return farmUnlocks[type.replace(/^(farm|home)-/, '')] ?? 1;
}

export function elementalEggUnlock(species: string) {
  const elements = activeElements({ species });
  const sources = Object.values(farms).filter((farm) => farm.element && elements.includes(farm.element));
  return sources.length ? Math.min(...sources.map((farm) => buildingUnlock(farm.id))) : 1;
}

export function eggUnlock(species: string) {
  const spec = SPECIES[species];
  return spec ? Math.max(elementalEggUnlock(species), eggRarityUnlock(spec.rarity)) : 1;
}

export function farmUpgradeUnlock(level: number) {
  return [1, 1, 1, 6, 6, 9, 9, 12, 16, 20][level - 1] ?? 1;
}

export function levelReward(level: number) {
  const newFarms = Object.keys(farmUnlocks).filter((key) => farmUnlocks[key] === level);
  const foodIds = newFarms.length
    ? newFarms.map((key) => crops[key + (level < 6 ? '-baby' : level < 13 ? '-young' : '-adult')].foodId)
    : ['grain'];
  const food = 20 + level * 12;
  const boostHours =
    level % 5 === 0
      ? level >= 20
        ? 24
        : level >= 10
          ? 12
          : 4
      : !newFarms.length && level !== ARENA_PLAYER_LEVEL
        ? level >= 13
          ? 4
          : 1
        : 0;
  return {
    gold: 20 + level * 15,
    food,
    foodIds,
    foods: foodIds.map((id, index) => ({
      id,
      amount: Math.floor(food / foodIds.length) + Number(index < food % foodIds.length),
    })),
    boostHours,
    materials: level === STAR_STEPS[0].player ? 1 : 0,
    elements: newFarms.map((key) => farms['farm-' + key].element),
  };
}

export function addPlayerXp(state: GameState, amount: number) {
  const experience = state.xp;
  const before = playerLevel(state);
  state.xp = Math.min(state.xp + amount, thresholds.at(-1)!);
  const after = playerLevel(state);
  for (let level = before + 1; level <= after; level++) {
    const reward = levelReward(level);
    state.gold += Math.min(goldRoom(state), reward.gold);
    reward.foods.forEach(({ id, amount }) => addFood(state, id, amount));
    if (reward.boostHours) grantBoost(state, reward.boostHours);
    if (reward.materials) addStarMaterials(state, reward.materials);
  }
  return state.xp - experience;
}

export function xpForLevel(level: number) {
  return thresholds[level - 1] ?? 0;
}

export function expeditionXp(stage: number) {
  return 12 + Math.floor(stage / 10) * 2 + ((stage + 1) % 10 === 0 ? 25 : 0);
}

export function addStarMaterials(state: GameState, amount: number) {
  const added = Math.min(MAX_RESOURCE - state.starMaterials, amount);
  state.starMaterials += added;
  return added;
}

export const STAR_STEPS = [
  { player: 3, dragon: 11, materials: 1, gold: 60 },
  { player: 8, dragon: 16, materials: 1, gold: 120 },
  { player: 13, dragon: 24, materials: 2, gold: 240 },
  { player: 17, dragon: 30, materials: 2, gold: 360 },
] as const;

export function starInfo(state: GameState, dragon: Dragon) {
  const stars = dragon.stars ?? 0;
  const next = STAR_STEPS[stars];
  if (!next) return null;
  const reason =
    playerLevel(state) < next.player
      ? 'Нужен уровень игрока ' + next.player + '.'
      : dragon.level < next.dragon
        ? 'Нужен уровень дракона ' + next.dragon + '.'
        : stars === 3 && dragon.strengthenedAt !== 30
          ? 'Завершите второе усиление.'
          : state.starMaterials < next.materials
            ? 'Недостаточно звёздных материалов.'
            : state.gold < next.gold
              ? 'Недостаточно золота.'
              : null;
  return { ...next, reason };
}

export function upgradeStar(state: GameState, id: string) {
  const dragon = state.dragons.find((item) => item.id === id);
  if (!dragon) return reject('Дракона пока нет на острове.');
  const next = starInfo(state, dragon);
  if (!next) return reject('У дракона уже четыре звезды.');
  if (next.reason) return reject(next.reason);
  state.starMaterials -= next.materials;
  state.gold -= next.gold;
  dragon.stars = (dragon.stars ?? 0) + 1;
  return { ok: true as const, message: 'Звезда получена. Здоровье и атака дополнительно +5%.' };
}
