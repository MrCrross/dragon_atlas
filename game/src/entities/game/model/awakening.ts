import { dragonHome } from './production';
import { hasAwakening, inheritedElements, owned } from './species';
import type { Dragon, GameState } from './types';
import { HOUR, recordTime, reject } from './world';

export const AWAKENING_STEPS = [
  { level: 20, currency: 'gold', cost: 750, durationMs: 24 * HOUR },
  { level: 30, currency: 'timeCrystals', cost: 1, durationMs: 48 * HOUR },
] as const;

export function nextAwakening(dragon: Dragon) {
  if (!hasAwakening(dragon.species) || dragon.awakenedAt === 30) return null;
  const step = dragon.awakenedAt === 20 ? 1 : 0;
  const element = inheritedElements.get(dragon.species)![step + 1];
  return { ...AWAKENING_STEPS[step], element };
}

export function awakeningInfo(state: GameState, id: string, now = Date.now()) {
  const dragon = owned(state, id);
  const next = dragon && nextAwakening(dragon);
  if (!dragon || !next) return null;
  const readyAt = dragon.awakeningReadyAt;
  return {
    ...next,
    housed: !!dragonHome(state, id),
    readyAt,
    remainingMs: readyAt === undefined ? 0 : Math.max(0, readyAt - Math.max(now, state.clockAt)),
  };
}

export function startAwakening(state: GameState, id: string, now = Date.now()) {
  const info = awakeningInfo(state, id, now);
  if (!info) return reject('У этого дракона нет стихий для пробуждения.');
  if (info.readyAt !== undefined) return reject('Пробуждение уже началось.');
  const dragon = owned(state, id)!;
  if (dragon.level < info.level) return reject('Для пробуждения нужен уровень ' + info.level + '.');
  if (!info.housed) return reject('Поселите дракона в жилище для пробуждения.');
  if (state[info.currency] < info.cost)
    return reject(
      info.currency === 'gold' ? 'Для пробуждения не хватает золота.' : 'Нужен кристалл времени.',
    );
  dragon.awakeningReadyAt = recordTime(state, now) + info.durationMs;
  state[info.currency] -= info.cost;
  return { ok: true as const, message: 'Началось пробуждение стихии «' + info.element + '».' };
}

export function claimAwakening(state: GameState, id: string, now = Date.now()) {
  const info = awakeningInfo(state, id, now);
  if (!info || info.readyAt === undefined) return reject('У дракона нет начатого пробуждения.');
  if (info.remainingMs) return reject('Пробуждение ещё продолжается.');
  recordTime(state, now);
  const dragon = owned(state, id)!;
  dragon.awakenedAt = info.level;
  if (!dragon.strengthenedAt || dragon.strengthenedAt < info.level) dragon.strengthenedAt = info.level;
  delete dragon.awakeningReadyAt;
  return { ok: true as const, message: 'Пробуждена стихия «' + info.element + '».' };
}
