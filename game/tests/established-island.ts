import { facilities, game, type GameState } from '../src/entities/game';

export const hatchery = (state: GameState) => facilities.building(state, 'hatchery')!;
export const breedingDen = (state: GameState) => facilities.building(state, 'den')!;

export function establishedSave(now = Date.now()) {
  return {
    version: 8,
    clockAt: now,
    gold: 120,
    food: 54,
    dragons: game.STARTERS.map((id) => ({ id, species: id, level: 1 })),
    team: game.STARTERS.slice(),
    buildings: [
      { slot: 0, type: 'fire', x: 36, y: 46, residents: ['ember'], storedGold: 6 },
      { slot: 1, type: 'water', x: 59, y: 43, residents: ['tide'], storedGold: 6 },
      { slot: 2, type: 'wood', x: 47, y: 63, residents: ['grove'], storedGold: 6 },
      { slot: 3, type: 'farm', x: 68, y: 62 },
    ],
  };
}

export function establishedIsland(now = Date.now()) {
  const state = game.load({ getItem: () => JSON.stringify(establishedSave(now)), setItem() {} }, now);
  state.xp = game.xpForLevel(25);
  state.seenPlayerLevel = game.playerLevel(state);
  return state;
}

export function breedingAge(state: GameState, ...ids: string[]) {
  for (const dragon of state.dragons)
    if (!ids.length || ids.includes(dragon.id)) dragon.level = Math.max(dragon.level, game.DEN_DRAGON_LEVEL);
}

export function buildHabitat(state: GameState, type: string, now = state.clockAt) {
  const cell = game.constructionCells(state, type)[0];
  if (!cell) throw new Error('No placement for ' + type);
  const result = game.buildAt(state, type, cell.x, cell.y, now);
  if (!result.ok || result.building.kind !== 'habitat') throw new Error(result.message);
  return result.building;
}

export function legacyFarmFields(state: GameState) {
  return {
    ...state,
    buildings: state.buildings.map((building) => {
      if (building.kind !== 'farm') return building;
      const { plots, workerId, ...site } = building;
      return { ...site, crop: plots[0].crop };
    }),
  };
}
