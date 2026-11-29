import catalogData from './catalog.json';
import type { CatalogEntry, Dragon, GameState, Species } from './types';

export const MAX_LEVEL = 40;

export const STARTERS = ['ember', 'tide', 'grove'];

const rarityPrices = new Map<
  string,
  { minimum: number; hours: number; parentFood: number; playerLevel: number; starter?: number }
>([
  ['Обычный', { minimum: 150, hours: 1, parentFood: 15, playerLevel: 1, starter: 20 }],
  ['Редкий', { minimum: 350, hours: 2, parentFood: 35, playerLevel: 2 }],
  ['Эпический', { minimum: 800, hours: 3, parentFood: 80, playerLevel: 5 }],
  ['Легендарный', { minimum: 1600, hours: 6, parentFood: 160, playerLevel: 9 }],
  ['Величайший', { minimum: 3200, hours: 12, parentFood: 320, playerLevel: 13 }],
  ['Босс', { minimum: 6400, hours: 16, parentFood: 640, playerLevel: 17 }],
]);
const rarityOrder = [...rarityPrices.keys()];

export function rarityRank(rarity: string) {
  const rank = rarityOrder.indexOf(rarity);
  return rank < 0 ? rarityOrder.length : rank;
}

export function eggPriceForRarity(rarity: string, hourlyIncome?: number) {
  const price = rarityPrices.get(rarity) ?? rarityPrices.get('Редкий')!;
  if (hourlyIncome === undefined) return price.starter ?? 0;
  return Math.ceil(Math.max(price.minimum, price.hours * hourlyIncome) / 50) * 50;
}

export function parentFoodForRarity(rarity: string) {
  return (rarityPrices.get(rarity) ?? rarityPrices.get('Редкий')!).parentFood;
}

export function eggRarityUnlock(rarity: string) {
  return (rarityPrices.get(rarity) ?? rarityPrices.get('Редкий')!).playerLevel;
}

function species(
  id: string,
  name: string,
  element: string,
  description: string,
  rarity: string,
  color: string,
  affinities: string[],
  hp: number,
  attack: number,
  speed: number,
  goldPerHour = [0, 240, 360, 540][affinities.length],
): Species {
  return {
    id,
    name,
    element,
    description,
    rarity,
    color,
    affinities,
    hp,
    attack,
    speed,
    goldPerHour,
    sprite: 'assets/dragons/' + id + '.webp',
  };
}

export const SPECIES: Record<string, Species> = {
  ember: species(
    'ember',
    'Искрик',
    'Огонь',
    'Греет базальтовые утёсы на рассвете. На бегу с кончика хвоста слетают искры.',
    'Обычный',
    '#ee955d',
    ['fire'],
    72,
    18,
    17,
  ),
  tide: species(
    'tide',
    'Приливник',
    'Вода',
    'Дремлет в приливных заводях. Перед штормом его гребень светится под водой.',
    'Обычный',
    '#5cb8cf',
    ['water'],
    87,
    15,
    14,
  ),
  grove: species(
    'grove',
    'Листокрыл',
    'Зелень',
    'Прячет гнездо в кронах. Весной на перепонках крыльев распускаются почки.',
    'Обычный',
    '#79b878',
    ['wood'],
    79,
    16,
    16,
  ),
  mist: species(
    'mist',
    'Туманник',
    'Пар',
    'Над тёплыми источниками от его дыхания поднимается серебристый туман.',
    'Редкий',
    '#94a9cf',
    ['fire', 'water'],
    84,
    20,
    18,
  ),
  bloom: species(
    'bloom',
    'Лотосник',
    'Цветение',
    'Его легко спутать с цветком, пока он не нырнёт за светящимся мотыльком.',
    'Редкий',
    '#a9be80',
    ['water', 'wood'],
    102,
    16,
    16,
  ),
  amber: species(
    'amber',
    'Янтарник',
    'Янтарь',
    'Лесная смола застывает на его чешуе, образуя тёплый золотистый панцирь.',
    'Редкий',
    '#deb16b',
    ['fire', 'wood'],
    95,
    19,
    14,
  ),
  aurora: species(
    'aurora',
    'Сиянокрыл',
    'Свет',
    'Выше облаков его крылья ловят звёздный свет и отражают его на архипелаг.',
    'Легендарный',
    '#bc92db',
    ['fire'],
    106,
    22,
    19,
    540,
  ),
};

export const NATIVE_SPECIES = Object.keys(SPECIES);
// Battle affinities also describe standard residences in older saves.
export const elementHomes: Record<string, string> = {
  Огонь: 'fire',
  Энергия: 'fire',
  Свет: 'fire',
  Тиран: 'fire',
  Божество: 'fire',
  Вода: 'water',
  Ветер: 'water',
  Тень: 'water',
  Пустота: 'water',
  Первород: 'water',
  Зелень: 'wood',
  Земля: 'wood',
  Металл: 'wood',
  Древ: 'wood',
  Легенда: 'wood',
};
const catalog: CatalogEntry[] = catalogData;
for (const row of catalog) {
  const homes = [...new Set(row.elements.map((element) => elementHomes[element]).filter(Boolean))];
  const s = species(
    row.id,
    row.nameRu,
    row.elements.join(' · ') || 'Стихия неизвестна',
    '',
    row.rarity || 'Редкость неизвестна',
    row.visualCues.palette[0] || '#818c75',
    homes.length ? homes : ['fire', 'water', 'wood'],
    row.stats.health ?? 79,
    row.stats.attack ?? 16,
    16,
    row.stats.goldPerHour ?? (row.id === 'dml-2139' ? 540 : undefined),
  );
  s.catalog = row;
  SPECIES[row.id] = s;
}

// Native elements are expressed in the same vocabulary as the catalogue so
// an island dragon can pass its elements on to catalogue offspring and vice versa.
const nativeElements: Record<string, string> = { fire: 'Огонь', water: 'Вода', wood: 'Зелень' };
export const inheritedElements = new Map(
  Object.values(SPECIES).map((s) => [
    s.id,
    s.catalog
      ? s.catalog.elements
      : s.id === 'aurora'
        ? [s.element]
        : s.affinities.map((home) => nativeElements[home]),
  ]),
);

const awakeningElements = new Set(['Легенда', 'Божество', 'Древ', 'Тиран']);
type IndividualElements = Pick<Dragon, 'species' | 'awakenedAt'>;

export function hasAwakening(speciesId: string) {
  const row = SPECIES[speciesId]?.catalog;
  return (
    !!row && row.rarity !== 'Босс' && row.elements.length === 3 && awakeningElements.has(row.elements[0])
  );
}

export function activeElements(dragon: IndividualElements) {
  const spec = SPECIES[dragon.species];
  if (spec && !spec.catalog) return [spec.element];
  const elements = inheritedElements.get(dragon.species) ?? [];
  if (!hasAwakening(dragon.species)) return elements.slice();
  const count = dragon.awakenedAt === 30 ? 3 : dragon.awakenedAt === 20 ? 2 : 1;
  return elements.slice(0, count);
}

export function activeAffinities(dragon: IndividualElements) {
  if (!hasAwakening(dragon.species)) return SPECIES[dragon.species].affinities;
  return [...new Set(activeElements(dragon).map((element) => elementHomes[element]))];
}

export function dragonElementLabel(dragon: IndividualElements) {
  return hasAwakening(dragon.species) ? activeElements(dragon).join(' · ') : SPECIES[dragon.species].element;
}

export function known(id: unknown): id is string {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(SPECIES, id);
}

export function owned(state: GameState, id: string) {
  return state.dragons.find((dragon) => dragon.id === id);
}

export function dragonLabel(dragon: Dragon) {
  const number = dragon.id.split('~')[1];
  return SPECIES[dragon.species].name + (number ? ' №' + number : '');
}

export function collectionCount(state: GameState) {
  return discoveredSpecies(state).size;
}

export function discoveredSpecies({ discoveries, dragons }: Pick<GameState, 'discoveries' | 'dragons'>) {
  return new Set([...discoveries, ...dragons.map((dragon) => dragon.species)]);
}

export function newDragon(state: GameState, species: string, reservedIds: readonly string[]) {
  const ids = new Set([...reservedIds, ...state.dragons.map((dragon) => dragon.id)]);
  let id = species;
  for (let number = 2; ids.has(id); number++) id = species + '~' + number;
  return { id, species, level: 1 };
}
