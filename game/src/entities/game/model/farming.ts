import { age } from './age';
import { buildingAt } from './construction';
import {
  cropDuration,
  cropYield,
  crops,
  FARM_GOLD_RESERVE,
  FARM_STOCK_TARGET,
  FARM_WORKER_LEVEL,
  farms,
  foods,
} from './farms';
import { addFood, foodAmount, foodElements, foodTotal } from './food';
import { owned } from './species';
import { tutorial } from './tutorial';
import type { Crop, Dragon, Farm, FarmPlot, GameState, Seed } from './types';
import { lookup, MAX_RESOURCE, recordTime, reject } from './world';

const CROP_STAGES = ['sprout', 'growing', 'flowering', 'ready'];

export function farmPlot(farm: Farm, index: number) {
  return Number.isInteger(index) && index >= 0 ? farm.plots[index] : undefined;
}

export function farmCrop(type: string, level: number, id: string) {
  const crop = lookup(crops, id);
  return crop?.farmType === type && crop.minLevel <= level ? crop : null;
}

export function farmWorkerMatches(type: string, dragon: Dragon) {
  const { element } = farms[type];
  return element === null || foodElements(dragon).includes(element);
}

export function farmWorkers(state: GameState, slot: number) {
  const farm = buildingAt(state, slot);
  if (farm?.kind !== 'farm' || farm.level < FARM_WORKER_LEVEL) return [];
  const workingElsewhere = new Set(
    state.buildings.flatMap((b) => (b.kind === 'farm' && b !== farm && b.workerId ? [b.workerId] : [])),
  );
  return state.dragons.filter(
    (dragon) =>
      !workingElsewhere.has(dragon.id) &&
      (dragon.id === farm.workerId || age.stage(dragon.level).key !== 'baby') &&
      farmWorkerMatches(farm.type, dragon),
  );
}

export function cropInfo(crop: Crop | null, now: number) {
  if (!crop)
    return {
      cropId: null,
      readyAt: 0,
      food: 0,
      cropStage: 'idle',
      cropProgress: 0,
      remainingMs: 0,
      canHarvest: false,
    };
  const duration = crop.readyAt - crop.startedAt;
  const elapsed = Math.min(duration, Math.max(0, now - crop.startedAt));
  const cropProgress = elapsed / duration;
  return {
    cropId: crop.id,
    readyAt: crop.readyAt,
    food: crop.remaining,
    cropStage: CROP_STAGES[Math.floor(cropProgress * (CROP_STAGES.length - 1))],
    cropProgress,
    remainingMs: duration - elapsed,
    canHarvest: elapsed === duration,
  };
}

function sow(state: GameState, farm: Farm, plot: FarmPlot, seed: Seed, now: number) {
  state.gold -= seed.cost;
  const crop = {
    id: seed.id,
    startedAt: now,
    readyAt: now + cropDuration(seed, farm.level),
    plantedLevel: farm.level,
    remaining: cropYield(seed, farm.level),
  };
  plot.crop = crop;
  return crop;
}

function gather(state: GameState, plot: FarmPlot, crop: Crop) {
  const foodId = crops[crop.id].foodId;
  const food = addFood(state, foodId, crop.remaining);
  crop.remaining -= food;
  if (!crop.remaining) plot.crop = null;
  return { food, foodId };
}

export function settleFarms(state: GameState, now = Date.now(), since = state.clockAt) {
  const from = Math.max(state.clockAt, since);
  now = Math.max(now, from);
  const jobs: { farm: Farm; plot: FarmPlot; seed: Seed }[] = [];
  for (const farm of state.buildings) {
    if (farm.kind !== 'farm' || !farm.workerId) continue;
    for (const plot of farm.plots) {
      const seed = plot.repeatId && farmCrop(farm.type, farm.level, plot.repeatId);
      if (seed) jobs.push({ farm, plot, seed });
    }
  }
  if (!jobs.length) return;
  const pending = new Map<string, number>();
  function reserve(foodId: string, amount: number) {
    pending.set(foodId, (pending.get(foodId) ?? 0) + amount);
  }
  for (const { plot } of jobs) {
    if (plot.crop) reserve(crops[plot.crop.id].foodId, plot.crop.remaining);
  }
  function canSow(seed: Seed) {
    return (
      state.gold >= seed.cost + FARM_GOLD_RESERVE &&
      foodAmount(state, seed.foodId) + (pending.get(seed.foodId) ?? 0) < FARM_STOCK_TARGET[seed.age]
    );
  }
  let space = MAX_RESOURCE - foodTotal(state);
  let changed = false;
  // Process the earliest harvest first, including cycles completed while the app was closed.
  // An empty plot that was waiting for resources starts when they are available again.
  while (space > 0) {
    let next: (typeof jobs)[number] | undefined;
    let at = Infinity;
    for (const job of jobs) {
      const crop = job.plot.crop;
      if (!crop && !canSow(job.seed)) continue;
      const deadline = crop ? Math.max(from, crop.readyAt) : now;
      if (deadline <= now && deadline < at) {
        next = job;
        at = deadline;
      }
    }
    if (!next) break;
    const { farm, plot, seed } = next;
    if (plot.crop) {
      const { food, foodId } = gather(state, plot, plot.crop);
      reserve(foodId, -food);
      space -= food;
    }
    if (space && !plot.crop && canSow(seed)) {
      const planted = sow(state, farm, plot, seed, at);
      reserve(seed.foodId, planted.remaining);
    }
    changed = true;
  }
  if (changed) recordTime(state, now);
}

export function assignFarmWorker(state: GameState, slot: number, id: string | null, now = Date.now()) {
  const farm = buildingAt(state, slot);
  if (state.tutorial || farm?.kind !== 'farm' || farm.level < FARM_WORKER_LEVEL)
    return reject('Назначение дракона открывается на ' + FARM_WORKER_LEVEL + '-м уровне фермы.');
  if (farm.workerId === id) return reject(id ? 'Этот дракон уже работает здесь.' : 'Ферма уже свободна.');
  if (id !== null && !farmWorkers(state, slot).some((dragon) => dragon.id === id))
    return reject('Выберите свободного дракона подходящей стихии с 6-го уровня.');
  settleFarms(state, now);
  farm.workerId = id;
  recordTime(state, now);
  if (id === null) {
    for (const plot of farm.plots) plot.repeatId = null;
  }
  return { ok: true as const, message: id ? 'Дракон назначен на ферму.' : 'Дракон освобождён от работы.' };
}

export function setFarmCrop(
  state: GameState,
  slot: number,
  index: number,
  id: string | null,
  now = Date.now(),
) {
  const farm = buildingAt(state, slot);
  if (farm?.kind !== 'farm' || !farm.workerId) return reject('Сначала назначьте дракона на ферму.');
  const plot = farmPlot(farm, index);
  if (!plot) return reject('Эта грядка ещё закрыта.');
  if (id !== null && !farmCrop(farm.type, farm.level, id))
    return reject('Выберите доступную культуру этой фермы.');
  settleFarms(state, now);
  plot.repeatId = id;
  now = recordTime(state, now);
  settleFarms(state, now);
  return { ok: true as const, message: id ? 'Автопосев настроен.' : 'Грядка переведена в ручной режим.' };
}

export function plant(state: GameState, slot: number, id: string, now = Date.now(), index = 0) {
  if (state.tutorial === 'plant-crop' && id !== 'grain')
    return reject('Для первого посева выберите златозёрку.');
  const farm = buildingAt(state, slot);
  if (farm?.kind !== 'farm') return reject('Для посева нужна ферма.');
  const plot = farmPlot(farm, index);
  if (!plot) return reject('Эта грядка ещё закрыта.');
  if (plot.repeatId) return reject('Для этой грядки включён автопосев.');
  if (plot.crop) return reject('Сначала соберите предыдущий урожай.');
  const seed = lookup(crops, id);
  if (!seed) return reject('Неизвестная культура.');
  if (seed.farmType !== farm.type) return reject('Эту культуру выращивает другая ферма.');
  if (farm.level < seed.minLevel) return reject('Для посева нужен уровень фермы ' + seed.minLevel + '.');
  settleFarms(state, now);
  if (state.gold < seed.cost) return reject('Недостаточно золота на семена.');
  const crop = sow(state, farm, plot, seed, recordTime(state, now));
  tutorial.advance(state, 'plant-crop');
  return { ok: true as const, crop, message: 'Семена посеяны.' };
}

export function harvest(state: GameState, slot: number, now = Date.now(), index = 0) {
  const farm = buildingAt(state, slot);
  const plot = farm?.kind === 'farm' ? farmPlot(farm, index) : undefined;
  if (!plot?.crop) return reject('На ферме нечего собирать.');
  now = Math.max(state.clockAt, now);
  if (plot.crop.readyAt > now) return reject('Урожай ещё созревает.');
  const { food, foodId } = gather(state, plot, plot.crop);
  if (!food) return reject('Склад корма полон.');
  recordTime(state, now);
  if (state.tutorial === 'harvest-crop') addFood(state, 'grain', 165);
  tutorial.advance(state, 'harvest-crop');
  return { ok: true as const, food, foodId, message: foods[foodId].name + ' · собрано ' + food + '.' };
}

export function harvestFarm(state: GameState, slot: number, now = Date.now()) {
  const farm = buildingAt(state, slot);
  if (farm?.kind !== 'farm') return reject('На ферме нечего собирать.');
  if (farm.plots.length === 1) return harvest(state, slot, now);
  now = Math.max(state.clockAt, now);
  let food = 0;
  for (let index = 0; index < farm.plots.length; index++) {
    const result = harvest(state, slot, now, index);
    if (result.ok) food += result.food;
  }
  if (food) return { ok: true as const, food, message: 'Собрано корма: ' + food + '.' };
  if (farm.plots.some(({ crop }) => crop && crop.readyAt <= now)) return reject('Склад корма полон.');
  if (farm.plots.some(({ crop }) => crop)) return reject('Урожай ещё созревает.');
  return reject('На ферме нечего собирать.');
}
