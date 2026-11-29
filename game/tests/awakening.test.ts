// @vitest-environment node
import { expect, it } from 'vitest';
import { game, type Dragon } from '../src/entities/game';
import { buildHabitat, establishedIsland } from './established-island';

const adatz = 'dml-5296';
const day = 24 * 60 * 60 * 1000;

function collection(level: number) {
  const state = establishedIsland(0);
  const home = buildHabitat(state, 'home-ancient', 0);
  const dragon: Dragon = { id: adatz, species: adatz, level };
  state.dragons.push(dragon, { ...dragon, id: adatz + '~2' });
  return { state, dragon, home };
}

function storage() {
  const records = new Map<string, string>();
  return {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
  };
}

it('hatches exactly 58 eligible species with the first catalogue element open', () => {
  const groups: Record<string, number> = {};
  for (const species of Object.values(game.SPECIES)) {
    if (!game.hasAwakening(species.id)) continue;
    const state = establishedIsland(0);
    game.assignDragon(state, 'ember', null, 0);
    game.assignDragon(state, 'tide', null, 0);
    game.assignDragon(state, 'grove', null, 0);
    state.gold = game.catalogEggCost(species.id);
    expect(game.buyCatalogEgg(state, species.id, 0).ok).toBe(true);
    const hatch = game.hatch(state, game.hatchDuration(species.id));
    if (!hatch.ok) throw new Error(hatch.message);
    const elements = species.catalog!.elements;
    expect(game.activeElements(hatch.dragon)).toEqual([elements[0]]);
    expect(game.awakeningInfo(state, hatch.dragon.id)).toMatchObject({ level: 20, element: elements[1] });
    groups[elements[0]] = (groups[elements[0]] ?? 0) + 1;
  }
  expect(groups).toEqual({ Легенда: 44, Божество: 9, Древ: 4, Тиран: 1 });
  for (const id of ['aurora', 'dml-6050', 'dml-653', 'dml-766']) expect(game.hasAwakening(id)).toBe(false);
  expect(game.activeElements({ species: 'dml-6050' })).toEqual(['Первород', 'Энергия', 'Ветер']);
});

it('checks level, home and wallet, charges once, and opens elements in order for the selected copy', () => {
  const { state, dragon, home } = collection(19);
  const copy = game.owned(state, adatz + '~2')!;
  state.gold = 750;
  expect(game.startAwakening(state, 'missing', 0).ok).toBe(false);
  expect(game.startAwakening(state, 'ember', 0).ok).toBe(false);
  expect(game.claimAwakening(state, dragon.id, 0).ok).toBe(false);
  expect(game.startAwakening(state, dragon.id, 0).ok).toBe(false);
  dragon.level = 20;
  expect(game.startAwakening(state, dragon.id, 0).ok).toBe(false);
  expect(game.assignDragon(state, dragon.id, home.slot, 0).ok).toBe(true);
  state.gold--;
  expect(game.startAwakening(state, dragon.id, 0).ok).toBe(false);
  expect(state.gold).toBe(749);
  state.gold++;
  expect(game.startAwakening(state, dragon.id, 100).ok).toBe(true);
  expect(game.startAwakening(state, dragon.id, 100).ok).toBe(false);
  expect(state.gold).toBe(0);
  expect(game.activeElements(dragon)).toEqual(['Древ']);
  expect(game.claimAwakening(state, dragon.id, day + 99).ok).toBe(false);
  expect(game.claimAwakening(state, dragon.id, day + 100).ok).toBe(true);
  expect(game.activeElements(dragon)).toEqual(['Древ', 'Пустота']);
  expect(dragon.strengthenedAt).toBe(20);
  expect(game.claimAwakening(state, dragon.id, day + 100).ok).toBe(false);
  dragon.level = 29;
  expect(game.startAwakening(state, dragon.id, day + 100).ok).toBe(false);
  dragon.level = 30;
  expect(game.startAwakening(state, dragon.id, day + 100).ok).toBe(false);
  state.timeCrystals = 1;
  // A backwards device clock cannot shorten a new or running timer.
  expect(game.startAwakening(state, dragon.id, 0).ok).toBe(true);
  expect(game.awakeningInfo(state, dragon.id, 0)).toMatchObject({
    remainingMs: 2 * day,
    readyAt: 3 * day + 100,
  });
  expect(state.timeCrystals).toBe(0);
  dragon.strengthenedAt = 30;
  expect(game.claimAwakening(state, dragon.id, 3 * day + 100).ok).toBe(true);
  expect(game.activeElements(dragon)).toEqual(['Древ', 'Пустота', 'Энергия']);
  expect(game.activeElements(copy)).toEqual(['Древ']);
  expect(game.growthInfo(state, dragon.id).multiplier).toBe(1.4);
  expect(game.awakeningInfo(state, dragon.id)).toBeNull();
  expect(game.startAwakening(state, dragon.id).ok).toBe(false);
});

it('restores a pending paid awakening from the current save and backup, including after an offline wait', () => {
  const { state, dragon, home } = collection(30);
  dragon.awakenedAt = 20;
  dragon.strengthenedAt = 20;
  expect(game.assignDragon(state, dragon.id, home.slot, 0).ok).toBe(true);
  state.timeCrystals = 1;
  expect(game.startAwakening(state, dragon.id, 0).ok).toBe(true);
  const store = storage();
  expect(game.save(state, store).ok).toBe(true);
  expect(game.awakeningInfo(game.load(store, day), dragon.id, day)?.remainingMs).toBe(day);
  const afterWait = game.load(store, 3 * day);
  expect(game.activeElements(game.owned(afterWait, dragon.id)!)).toHaveLength(2);
  expect(game.claimAwakening(afterWait, dragon.id, 3 * day).ok).toBe(true);
  expect(game.save(afterWait, store).ok).toBe(true);
  expect(game.owned(game.load(store, 3 * day), dragon.id)?.awakenedAt).toBe(30);
  store.setItem(game.SAVE_KEY, '{');
  const backup = game.load(store, 3 * day);
  expect(backup.timeCrystals).toBe(0);
  expect(game.awakeningInfo(backup, dragon.id, 3 * day)).toMatchObject({ remainingMs: 0, readyAt: 2 * day });
  expect(game.claimAwakening(backup, dragon.id, 3 * day).ok).toBe(true);
});

it('migrates v10 milestones once and rejects impossible progress in later saves', () => {
  const { state } = collection(19);
  state.dragons = [19, 20, 29, 30].map((level, i) => ({
    id: i ? adatz + '~' + (i + 1) : adatz,
    species: adatz,
    level,
  }));
  state.dragons[3].strengthenedAt = 20;
  const store = storage();
  store.setItem(game.SAVE_KEY, JSON.stringify({ ...state, version: 10 }));
  const updated = game.load(store, 0);
  expect(updated.dragons.map((d) => d.awakenedAt)).toEqual([undefined, 20, 20, 30]);
  expect(updated.dragons[3].strengthenedAt).toBe(20);
  Object.assign(updated.dragons[0], { awakenedAt: 30, awakeningReadyAt: 0 });
  Object.assign(updated.dragons[1], { awakenedAt: undefined, awakeningReadyAt: 0 });
  Object.assign(updated.dragons[2], { awakeningReadyAt: day });
  Object.assign(updated.dragons[3], { awakeningReadyAt: day });
  store.setItem(game.SAVE_KEY, JSON.stringify(updated));
  const restored = game.load(store, 0);
  expect(restored.dragons.map((d) => d.awakenedAt)).toEqual([undefined, undefined, 20, 30]);
  expect(restored.dragons.map((d) => d.awakeningReadyAt)).toEqual([undefined, 0, undefined, undefined]);
  expect(game.claimAwakening(restored, restored.dragons[1].id, 0).ok).toBe(true);
});
