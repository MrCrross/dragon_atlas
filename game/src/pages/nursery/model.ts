import { facilities as facilityRules, game, type Dragon, type GameState } from '../../entities/game';

export const facilities = { den: 'Логово разведения', hatchery: 'Инкубатор' };
export type Facility = keyof typeof facilities;
export type Pair = [string, string];

export function facilityImage(facility: Facility, hasEgg: boolean) {
  const sprite = facility === 'den' ? 'breeding-den' : hasEgg ? 'hatchery' : 'hatchery-empty';
  return 'assets/settlement/' + sprite + '.webp';
}

export function duration(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  if (seconds >= 86400)
    return Math.floor(seconds / 86400) + ' д ' + Math.floor((seconds % 86400) / 3600) + ' ч';
  if (seconds >= 3600) return Math.floor(seconds / 3600) + ' ч ' + Math.floor((seconds % 3600) / 60) + ' мин';
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function firstPair(state: GameState, parents: Dragon[]): Pair {
  const first = new Map<string, string>();
  for (const dragon of parents) {
    if (!first.has(dragon.species)) first.set(dragon.species, dragon.id);
  }
  const native = game.NATIVE_SPECIES.filter((id) => first.has(id));
  const pending = new Set(facilityRules.jobs(state).map((egg) => egg.species));
  for (let i = 0; i < native.length; i++) {
    for (let j = i + 1; j < native.length; j++) {
      const child = game.recipe(native[i], native[j]);
      if (
        child &&
        !first.has(child) &&
        !pending.has(child) &&
        game.eggUnlock(child) <= game.playerLevel(state)
      ) {
        return [first.get(native[i])!, first.get(native[j])!];
      }
    }
  }
  // A pair can also consist of two dragons of the same species.
  return [parents[0].id, parents[1].id];
}
