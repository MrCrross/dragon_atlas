// @vitest-environment node
import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { game, shards, type GameState } from '../src/entities/game';
import { createGameStore } from '../src/features/game-session';
import { breedingAge, establishedIsland, legacyFarmFields } from './established-island';

const maxStock = 9_999_999;
const start = 100_000;
const info = (state: GameState, slot = 3, now = start) => game.buildingInfo(state, slot, now)!;
const reload = (state: GameState, now: number) =>
  game.load({ getItem: () => JSON.stringify(state), setItem() {} }, now);

function world() {
  const state = establishedIsland(start);
  breedingAge(state);
  state.gold = 10_000;
  return state;
}

function levelUp(state: GameState, slot: number, level: number) {
  for (let next = info(state, slot).level + 1; next <= level; next++)
    expect(game.upgradeBuilding(state, slot, start)).toMatchObject({ ok: true, level: next });
}

it('gives each farm type its own sprite and opens separate fields at levels 3 and 6', () => {
  const types = Object.values(game.BUILDINGS).filter((plan) => plan.kind === 'farm');
  expect(types).toHaveLength(21);
  for (const { id, element } of types) {
    const file = element ? 'farms/' + id : 'farm-idle';
    expect(existsSync(new URL('../www/assets/settlement/' + file + '.webp', import.meta.url)), id).toBe(true);
  }
  expect(existsSync(new URL('../www/assets/settlement/farms/farm-meadow.webp', import.meta.url))).toBe(true);
  const state = world();
  const crop = game.CROPS.grain;
  const durations = Array.from({ length: 10 }, (_, i) => game.cropDuration(crop, i + 1));
  expect(durations.every((duration, i) => i === 0 || duration < durations[i - 1])).toBe(true);
  expect(game.plant(state, 3, crop.id, start, 1).ok).toBe(false);
  levelUp(state, 3, 3);
  expect(info(state).plots).toHaveLength(2);
  expect(game.plant(state, 3, crop.id, start, 2).ok).toBe(false);
  levelUp(state, 3, game.FARM_WORKER_LEVEL - 1);
  expect(game.assignFarmWorker(state, 3, 'ember', start).ok).toBe(false);
  levelUp(state, 3, game.FARM_WORKER_LEVEL);
  expect(info(state).plots).toHaveLength(3);
  levelUp(state, 3, 10);
  expect(info(state).upgradeCost).toBe(0);
  expect(game.upgradeBuilding(state, 3, start).ok).toBe(false);
  levelUp(state, 0, 3);
  expect(game.upgradeBuilding(state, 0, start).ok).toBe(false);
});

it('accelerates and harvests different fields independently and totals all ripe crops', () => {
  const state = world();
  levelUp(state, 3, 6);
  state.boosts[1] = 1;
  expect(game.plant(state, 3, 'grain', start).ok).toBe(true);
  expect(game.plant(state, 3, 'pumpkin', start, 1).ok).toBe(true);
  expect(game.plant(state, 3, 'berry', start, 2).ok).toBe(true);
  const [grain, pumpkin, berry] = info(state).plots;
  expect(shards.quote(game, state, 'farm', 3, start, 1)?.name).toContain('грядка 2');
  expect(shards.accelerate(game, state, 'farm', 3, 1, start, 1, pumpkin.readyAt).ok).toBe(true);
  expect(info(state).plots.map((plot) => plot.readyAt)).toEqual([grain.readyAt, start, berry.readyAt]);
  expect(game.harvest(state, 3, start, 1)).toMatchObject({ ok: true, food: pumpkin.food });
  expect(game.harvest(state, 3, start, 1).ok).toBe(false);
  expect(game.production(state, berry.readyAt).food).toBe(grain.food + berry.food);
  expect(game.collectAll(state, berry.readyAt)).toMatchObject({ ok: true, food: grain.food + berry.food });
});

it('assigns an eligible dragon to a single farm while preserving its home and ongoing cultures', () => {
  const state = world();
  expect(game.build(state, 4, 'farm-fire', start).ok).toBe(true);
  levelUp(state, 3, 8);
  levelUp(state, 4, 8);
  state.dragons.push({ id: 'mist', species: 'mist', level: 6 });
  expect(game.farmWorkers(state, 4).map((dragon) => dragon.id)).toEqual(['ember', 'mist']);
  expect(game.assignFarmWorker(state, 4, 'tide', start).ok).toBe(false);
  expect(game.assignFarmWorker(state, 4, 'ember', start).ok).toBe(true);
  expect(game.assignFarmWorker(state, 3, 'ember', start).ok).toBe(false);
  expect(info(state, 0).residents).toContain('ember');
  expect(game.assignFarmWorker(state, 3, 'tide', start).ok).toBe(true);
  expect(game.setFarmCrop(state, 4, 0, 'water-baby', start).ok).toBe(false);
  expect(game.setFarmCrop(state, 4, 1, 'fire-baby', start).ok).toBe(true);
  const crop = info(state, 4).plots[1];
  expect(game.assignFarmWorker(state, 4, null, start).ok).toBe(true);
  expect(info(state, 4).plots[1]).toEqual({ ...crop, repeatId: null });
  expect(info(reload(state, start), 3).workerId).toBe('tide');
});

it('replays paid cycles in deadline order offline and prevents a stale acceleration from hitting the next crop', () => {
  const state = world();
  levelUp(state, 3, 8);
  game.assignFarmWorker(state, 3, 'ember', start);
  state.gold = game.FARM_GOLD_RESERVE + 35;
  state.food = 0;
  state.boosts[1] = 1;
  game.setFarmCrop(state, 3, 0, 'grain', start);
  game.setFarmCrop(state, 3, 1, 'berry', start);
  const [grain, berry] = info(state).plots;
  const firstRepeat = reload(state, grain.readyAt);
  expect(info(firstRepeat).plots[0].readyAt).toBeGreaterThan(grain.readyAt);
  expect(shards.accelerate(game, firstRepeat, 'farm', 3, 1, grain.readyAt, 0, grain.readyAt).ok).toBe(false);
  const later = start + 4 * (grain.readyAt - start);
  const restored = reload(state, later);
  expect(restored.gold).toBe(game.FARM_GOLD_RESERVE + 4);
  expect(restored.food).toBe(state.food + 3 * grain.food);
  expect(info(restored, 3, later).plots.map((plot) => plot.cropId)).toEqual([null, 'berry', null]);
  expect(reload(restored, later)).toEqual(restored);
  expect(shards.accelerate(game, restored, 'farm', 3, 1, later, 0, grain.readyAt).ok).toBe(false);
  expect(restored.boosts[1]).toBe(1);
  expect(game.buildingInfo(restored, 3, later)!.plots[1].readyAt).toBe(berry.readyAt);
  game.settleFarms(restored, berry.readyAt);
  expect(restored.food).toBe(state.food + 3 * grain.food + berry.food);
});

it('keeps partial yields at a full warehouse and resumes sowing when stock and seed gold are available', () => {
  const state = world();
  levelUp(state, 3, 8);
  game.assignFarmWorker(state, 3, 'ember', start);
  state.gold = game.FARM_GOLD_RESERVE + 5;
  game.setFarmCrop(state, 3, 1, 'grain', start);
  const crop = info(state).plots[1];
  state.food = maxStock - 2;
  const pausedAt = crop.readyAt + 86_400_000;
  const paused = reload(state, pausedAt);
  expect(paused.food).toBe(maxStock);
  expect(info(paused).plots[1].food).toBe(crop.food - 2);
  const storage = { getItem: () => JSON.stringify(paused), setItem() {} };
  const store = createGameStore(storage, pausedAt);
  store.getState().act((s) => {
    s.food = 0;
  });
  expect(info(store.getState().world).plots[1].cropId).toBeNull();
  store.getState().act((s) => {
    s.gold += 5;
  });
  const resumed = store.getState().world;
  expect(resumed.gold).toBe(game.FARM_GOLD_RESERVE);
  expect(info(resumed).plots[1].readyAt).toBe(resumed.clockAt + game.cropDuration(game.CROPS.grain, 8));

  const funded = { ...paused, gold: game.FARM_GOLD_RESERVE + 25 };
  const full = createGameStore({ getItem: () => JSON.stringify(funded), setItem() {} }, pausedAt);
  full.getState().act((s) => {
    s.food = 0;
  });
  const restarted = full.getState().world;
  expect(restarted.food).toBe(crop.food - 2);
  expect(restarted.gold).toBe(game.FARM_GOLD_RESERVE + 20);
  expect(info(restarted).plots[1].readyAt).toBe(restarted.clockAt + game.cropDuration(game.CROPS.grain, 8));
});

it('caps overnight stock across all automatic plots and leaves enough gold for other actions', () => {
  const state = world();
  levelUp(state, 3, game.FARM_WORKER_LEVEL);
  expect(game.assignFarmWorker(state, 3, 'ember', start).ok).toBe(true);
  state.food = 0;
  state.gold = 500;
  for (let index = 0; index < 3; index++)
    expect(game.setFarmCrop(state, 3, index, 'grain', start).ok).toBe(true);
  const morning = reload(state, start + 86_400_000);
  expect(morning.food).toBe(360);
  expect(morning.gold).toBe(470);
  expect(info(morning).plots.every((plot) => plot.cropId === null)).toBe(true);
  morning.food -= 120;
  morning.gold = game.FARM_GOLD_RESERVE + 4;
  game.settleFarms(morning);
  expect(info(morning).plots.every((plot) => plot.cropId === null)).toBe(true);
  morning.gold++;
  game.settleFarms(morning);
  expect(morning.gold).toBe(game.FARM_GOLD_RESERVE);
  expect(info(morning).plots.filter((plot) => plot.cropId === 'grain')).toHaveLength(1);
});

it('keeps the deadline of a paid adult crop when loading the previous balance', () => {
  const state = world();
  expect(game.build(state, 4, 'farm-fire', start).ok).toBe(true);
  levelUp(state, 4, 3);
  const result = game.plant(state, 4, 'fire-adult', start);
  if (!result.ok) throw new Error(result.message);
  result.crop.readyAt = start + 2 * (result.crop.readyAt - start);
  state.version = 13;
  const restored = reload(state, start + 8_000);
  expect(info(restored, 4).readyAt).toBe(result.crop.readyAt);
  expect(game.harvest(restored, 4, result.crop.readyAt - 1).ok).toBe(false);
  expect(game.harvest(restored, 4, result.crop.readyAt).ok).toBe(true);
  expect(game.plant(restored, 4, 'fire-adult', result.crop.readyAt)).toMatchObject({
    ok: true,
    crop: { readyAt: result.crop.readyAt + game.cropDuration(game.CROPS['fire-adult'], 3) },
  });
});

it('restores a v11 backup with a partly collected crop and unlocks the second slot without charging', () => {
  const state = world();
  levelUp(state, 3, 3);
  const planted = game.plant(state, 3, 'berry', start);
  if (!planted.ok) throw new Error(planted.message);
  state.food = maxStock - 10;
  game.harvest(state, 3, planted.crop.readyAt);
  const old = legacyFarmFields(state);
  const storage = {
    getItem: (key: string) => (key === game.SAVE_KEY ? '{' : JSON.stringify({ ...old, version: 11 })),
    setItem() {},
  };
  const loaded = game.load(storage, planted.crop.readyAt);
  expect(loaded.gold).toBe(state.gold);
  expect(info(loaded).plots).toEqual(info(state).plots);
  expect(info(loaded).workerId).toBeNull();
  expect(reload(loaded, planted.crop.readyAt)).toEqual(loaded);
});
