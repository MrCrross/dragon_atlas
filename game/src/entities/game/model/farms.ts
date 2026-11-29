import type { Age, Food, Seed, Plan } from './types';

const MINUTE = 60000;
export const MAX_FARM_LEVEL = 10;
export const FARM_WORKER_LEVEL = 6;
export const FARM_GOLD_RESERVE = 100;
export const FARM_STOCK_TARGET = { baby: 360, young: 600, adult: 2200 } as const;
export const ADULT_CROP_MS = 120 * MINUTE;
export const FARM_PLOT_LEVELS = [1, 3, 6] as const;
export const FARM_UPGRADE_COSTS = [0, 40, 100, 160, 230, 320, 440, 600, 780, 1000, 0];
const speeds = [1, 1.5, 2, 2.1, 2.2, 2.3, 2.4, 2.5, 2.75, 3];
const yields = [1, 2, 3, 3, 3, 4, 4, 4, 4, 5];

const farms: Record<string, Plan> = {
  farm: { id: 'farm', kind: 'farm', name: 'Луговая ферма', element: null, cost: 35 },
};
const foods: Record<string, Food> = {
  grain: { id: 'grain', name: 'Мягкая смесь', element: null, age: 'baby' },
};
const crops: Record<string, Seed> = {};
const seedsByFarm: Record<string, Seed[]> = {};

function crop(
  farmType: string,
  id: string,
  name: string,
  age: Age,
  minLevel: number,
  sprite: string,
  cost: number,
  durationMs: number,
  food: number,
  foodId = id,
) {
  const element = farms[farmType].element;
  const definition = { id, name, farmType, element, age, minLevel, sprite, cost, durationMs, food, foodId };
  crops[id] = definition;
  (seedsByFarm[farmType] ??= []).push(definition);
  if (element) foods[id] = { id, name, age, element };
}

crop('farm', 'grain', 'Златозёрка', 'baby', 1, 'grain', 5, 30000, 15);
crop('farm', 'berry', 'Росная ягода', 'baby', 1, 'berry', 16, 5 * MINUTE, 55, 'grain');
crop('farm', 'pumpkin', 'Медовая тыква', 'baby', 1, 'pumpkin', 38, 30 * MINUTE, 145, 'grain');

// Each row belongs to one element. The last three names follow the dragon's ages.
const elementalFarms = [
  ['fire', 'Огонь', 'Сад тёплых углей', 'Искрозёрна', 'Угольная вишня', 'Лавовый гранат'],
  ['water', 'Вода', 'Приливный сад', 'Капельная ряска', 'Приливная слива', 'Жемчужный лотос'],
  ['plant', 'Зелень', 'Сад лесной опушки', 'Клеверные почки', 'Папоротниковая груша', 'Сердцевина древа'],
  ['wind', 'Ветер', 'Ферма ветряных мельниц', 'Пуховые семена', 'Звонкая брусника', 'Облачная дыня'],
  ['earth', 'Земля', 'Террасный огород', 'Глиняные бобы', 'Кремнёвый орех', 'Самоцветный трюфель'],
  ['metal', 'Металл', 'Огород медных гряд', 'Медные зёрна', 'Стальная лещина', 'Серебряный каштан'],
  ['energy', 'Энергия', 'Грозовая ферма', 'Заряженное просо', 'Грозовая смородина', 'Плод шаровой молнии'],
  ['void', 'Пустота', 'Сад безмолвия', 'Полые семечки', 'Беззвёздная ягода', 'Плод затмения'],
  ['light', 'Свет', 'Рассветная оранжерея', 'Светлые всходы', 'Солнечный персик', 'Сияющий цитрон'],
  ['shadow', 'Тень', 'Сумеречный сад', 'Сумрачный горошек', 'Лунная ежевика', 'Полуночный инжир'],
  ['legend', 'Легенда', 'Сад преданий', 'Зёрна сказок', 'Сказочная морошка', 'Золотое яблоко'],
  ['divine', 'Божество', 'Небесный сад', 'Нектарный рис', 'Медовый лавр', 'Гроздь амброзии'],
  ['ancient', 'Древ', 'Сад окаменелых рощ', 'Янтарные споры', 'Смоляная шишка', 'Янтарный хлебоплод'],
  ['primal', 'Первород', 'Сад первых ростков', 'Зёрна истока', 'Дикая падубника', 'Плод первого древа'],
  ['tyrant', 'Тиран', 'Шиповник исполинов', 'Крепкий нут', 'Клыкастый жёлудь', 'Исполинская айва'],
  ['clan', 'Клан', 'Клановый сад', 'Дружные ростки', 'Парная черешня', 'Плод единства'],
  ['steam', 'Пар', 'Сад горячих ключей', 'Туманные зёрна', 'Дымчатая слива', 'Гейзерная дыня'],
  ['bloom', 'Цветение', 'Сад вечной весны', 'Пыльцевые почки', 'Цветочная земляника', 'Медовая магнолия'],
  ['amber', 'Янтарь', 'Янтарная роща', 'Смоляные капли', 'Янтарная морошка', 'Солнечный жёлудь'],
  ['aurora', 'Сияние', 'Полярная оранжерея', 'Радужное просо', 'Звёздная вишня', 'Полярная груша'],
];
for (const [key, element, name, baby, young, adult] of elementalFarms) {
  const type = 'farm-' + key;
  farms[type] = { id: type, kind: 'farm', element, name, cost: 35 };
  crop(type, key + '-baby', baby, 'baby', 1, 'grain', 5, 30000, 15);
  crop(type, key + '-young', young, 'young', 2, 'berry', 16, 10 * MINUTE, 55);
  crop(type, key + '-adult', adult, 'adult', 3, 'pumpkin', 38, ADULT_CROP_MS, 145);
}

function farmCrops(type: string) {
  return Object.hasOwn(seedsByFarm, type) ? seedsByFarm[type] : [];
}

export function farmGrowthSpeed(level: number) {
  return speeds[level - 1] ?? 1;
}

export function farmYieldMultiplier(level: number) {
  return yields[level - 1] ?? 1;
}

function cropDuration(crop: Seed, level: number) {
  return Math.ceil(crop.durationMs / farmGrowthSpeed(level));
}

function cropYield(crop: Seed, level: number) {
  return crop.food * farmYieldMultiplier(level);
}

export { farms, crops, foods, farmCrops, cropDuration, cropYield };
