import { facilities } from './facilities';
import type { GameState, Habitat, ProcessKind } from './types';
import type { game } from './rules';
type ClockRules = Pick<typeof game, 'SPECIES' | 'BUILDINGS' | 'CROPS' | 'buildingInfo' | 'tick'>;

const HOUR = 3600000;
const HOURS = Object.freeze([1, 4, 12, 24]);
const MAX_CRYSTALS = 9999999;
const CRYSTAL_PRICE = Object.freeze({ gold: 2400, food: 3600 });
const PRICES: Readonly<Record<number, { gold: number; food: number }>> = Object.freeze({
  1: { gold: 40, food: 60 },
  4: { gold: 140, food: 210 },
  12: { gold: 360, food: 540 },
  24: { gold: 600, food: 900 },
});

function restoreStock(raw: { boosts?: Record<number, number>; crystals?: number } = {}) {
  return Object.fromEntries(
    HOURS.map((hours) => {
      const value = raw.boosts ? raw.boosts[hours] : hours === 4 ? raw.crystals : 0;
      const count = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 0;
      return [hours, Math.max(0, Math.min(count, MAX_CRYSTALS))];
    }),
  );
}

function grant(state: GameState, hours: number, count = 1) {
  if (!HOURS.includes(hours) || !Number.isSafeInteger(count) || count <= 0) return 0;
  const added = Math.min(count, MAX_CRYSTALS - state.boosts[hours]);
  state.boosts[hours] += added;
  return added;
}

function buy(state: GameState, item: number | 'crystal', payment: 'gold' | 'food') {
  const crystal = item === 'crystal';
  if (!crystal && !HOURS.includes(item)) return { ok: false, message: 'Выберите ускорение.' };
  if (payment !== 'gold' && payment !== 'food')
    return { ok: false, message: 'Выберите золото или общий корм.' };
  const price = (crystal ? CRYSTAL_PRICE : PRICES[item])[payment];
  if (state[payment] < price)
    return {
      ok: false,
      message: 'Для обмена не хватает ' + (payment === 'gold' ? 'золота.' : 'общего корма.'),
    };
  if (crystal) {
    if (state.timeCrystals >= MAX_CRYSTALS) return { ok: false, message: 'Запас кристаллов времени полон.' };
    state.timeCrystals++;
  } else if (!grant(state, item)) return { ok: false, message: 'Запас ускорений на ' + item + ' ч полон.' };
  state[payment] -= price;
  return {
    ok: true,
    message: crystal ? 'Получен кристалл времени.' : 'В запас добавлено ускорение на ' + item + ' ч.',
  };
}

function quote(
  game: ClockRules,
  state: GameState,
  kind: ProcessKind,
  slot: number | null | undefined,
  now = Date.now(),
  nest = 0,
) {
  now = Math.max(now, state.clockAt);
  let remainingMs, name;
  let cooldownMs = 0;
  if (kind === 'breeding' || kind === 'egg') {
    const job =
      kind === 'egg'
        ? facilities.building(state, 'hatchery', slot ?? undefined)?.eggs[nest]
        : facilities.building(state, 'den', slot ?? undefined)?.breeding;
    if (!job) return null;
    name = (kind === 'egg' ? 'Вылупление' : 'Скрещивание') + ' · ' + game.SPECIES[job.species].name;
    remainingMs = job.readyAt - now;
  } else if (kind === 'farm' || kind === 'habitat') {
    const info = game.buildingInfo(state, slot ?? -1, now);
    if (!info || info.kind !== kind) return null;
    if (kind === 'farm') {
      if (!info.cropId) return null;
      name = game.CROPS[info.cropId].name + ' · ферма № ' + ((slot ?? -1) + 1);
      remainingMs = info.remainingMs;
    } else {
      if (!info.goldPerHour) return null;
      const home = state.buildings.find(
        (building): building is Habitat => building.slot === slot && building.kind === 'habitat',
      )!;
      // Production tracks fractions of a coin in hourly units between settlements.
      const accrued = home.goldHourRemainder + (now - home.producedAt) * info.goldPerHour;
      const missing = (info!.goldCap - home.storedGold) * HOUR - accrued;
      name = 'Запас золота · ' + game.BUILDINGS[info.type].name + ' № ' + ((slot ?? -1) + 1);
      remainingMs = Math.ceil(missing / info.goldPerHour);
      cooldownMs = Math.max(0, home.rushReadyAt - now);
    }
  } else return null;
  remainingMs = Math.max(0, remainingMs);
  return { name, remainingMs, cooldownMs };
}

// Each duration is a multiple of the previous one. At each size, consider
// rounding up here or covering the remaining time with smaller items.
function finishPlan(stock: Record<number, number>, remainingMs: number) {
  if (remainingMs <= 0) return null;
  const used: Record<number, number> = {};
  let left = Math.ceil(remainingMs / HOUR),
    leastWaste = Infinity,
    best = null;
  for (const size of HOURS.slice().reverse()) {
    const count = Math.min(stock[size], Math.floor(left / size));
    if (count) used[size] = count;
    left -= count * size;
    if (!left) return used;
    if (count < stock[size] && size - left < leastWaste) {
      leastWaste = size - left;
      best = { ...used, [size]: count + 1 };
    }
  }
  return best;
}

function accelerate(
  game: ClockRules,
  state: GameState,
  kind: ProcessKind,
  slot: number | null | undefined,
  amount: number | 'all' | 'crystal',
  now = Date.now(),
  nest = 0,
) {
  now = Math.max(state.clockAt, now);
  const offer = quote(game, state, kind, slot, now, nest);
  if (!offer || !offer.remainingMs) return { ok: false, message: 'Ожидание уже закончилось.' };
  const crystal = amount === 'crystal';
  if (!crystal && offer.cooldownMs)
    return { ok: false, message: 'Жилище восстанавливается после ускорения.' };
  if (crystal && !state.timeCrystals) return { ok: false, message: 'В запасе нет кристаллов времени.' };
  if (!crystal && amount !== 'all' && !HOURS.includes(amount))
    return { ok: false, message: 'Выберите ускорение.' };
  if (typeof amount === 'number' && HOURS.includes(amount) && !state.boosts[amount])
    return { ok: false, message: 'Такого ускорения нет в запасе.' };
  const used = amount === 'all' ? finishPlan(state.boosts, offer.remainingMs) : { [amount]: 1 };
  if (!used) return { ok: false, message: 'В запасе мало ускорений для завершения.' };
  const skipped =
    crystal || amount === 'all' ? offer.remainingMs : Math.min(offer.remainingMs, amount * HOUR);
  game.tick(state, now);
  if (kind === 'habitat') {
    const home = state.buildings.find(
      (building): building is Habitat => building.slot === slot && building.kind === 'habitat',
    )!;
    const info = game.buildingInfo(state, slot ?? -1, now);
    const credit = home.goldHourRemainder + skipped * info!.goldPerHour;
    home.storedGold = Math.min(info!.goldCap, home.storedGold + Math.floor(credit / HOUR));
    home.goldHourRemainder = home.storedGold === info!.goldCap ? 0 : credit % HOUR;
    home.rushReadyAt = Math.max(home.rushReadyAt, now + skipped);
  } else {
    const job =
      kind === 'farm'
        ? state.buildings.find((building) => building.slot === slot)?.crop
        : kind === 'egg'
          ? facilities.building(state, 'hatchery', slot ?? undefined)?.eggs[nest]
          : facilities.building(state, 'den', slot ?? undefined)?.breeding;
    // Move both boundaries together to preserve the stage and progress calculation.
    if (!job) return { ok: false, message: 'Процесс завершён.' };
    job.startedAt -= skipped;
    job.readyAt -= skipped;
  }
  if (crystal) state.timeCrystals--;
  else for (const [size, count] of Object.entries(used)) state.boosts[Number(size)] -= count;
  return {
    ok: true,
    used,
    skipped,
    message:
      skipped === offer.remainingMs ? 'Ожидание завершено.' : 'Ожидание сокращено на ' + amount + ' ч.',
  };
}

export const shards = {
  PRICES,
  CRYSTAL_PRICE,
  HOURS,
  MAX_CRYSTALS,
  restoreStock,
  grant,
  buy,
  quote,
  finishPlan,
  accelerate,
};
