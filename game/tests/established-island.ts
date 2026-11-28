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
  return game.load({ getItem: () => JSON.stringify(establishedSave(now)), setItem() {} }, now);
}
