// @vitest-environment node
import { expect, it } from 'vitest';
import { facilities, game, type GameState } from '../src/entities/game';
import { breedingDen, buildHabitat, establishedIsland } from './established-island';

function memory() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
  };
}

function maxTeam(state: GameState) {
  for (const dragon of state.dragons) {
    dragon.level = 40;
    dragon.stars = 4;
    dragon.strengthenedAt = 30;
  }
}

it('enforces rarity and the first available habitat for egg orders even with enough gold', () => {
  const legendaryWithFire = 'dml-6058';
  const cases = [
    [legendaryWithFire, 9],
    ['aurora', 9],
    ['dml-1596', 5],
    ['dml-5250', 13],
  ] as const;
  for (const [species, level] of cases) {
    const state = establishedIsland(0);
    const price = game.catalogEggCost(species);
    state.gold = price;
    state.xp = game.xpForLevel(level) - 1;
    expect(game.eggUnlock(species)).toBe(level);
    expect(game.buyCatalogEgg(state, species, 0)).toMatchObject({
      ok: false,
      message: 'Доставка откроется на уровне игрока ' + level + '.',
    });
    expect(state.gold).toBe(price);
    const incubator = facilities.building(state, 'hatchery')!;
    expect(incubator.eggs[0]).toBeNull();
    state.xp++;
    expect(game.buyCatalogEgg(state, species, 0).ok).toBe(true);
    expect(incubator.eggs[0]?.species).toBe(species);
  }
});

it('rewards growth by dragon level and first settlement once per individual across reloads', () => {
  const state = establishedIsland(0);
  state.xp = game.xpForLevel(10);
  state.food = 1000;
  const home = state.buildings[0];
  const dragon = game.owned(state, 'ember')!;
  expect(game.assignDragon(state, dragon.id, null, 0)).toMatchObject({ ok: true, xp: 0 });
  expect(game.assignDragon(state, dragon.id, home.slot, 0)).toMatchObject({ ok: true, xp: 0 });
  expect(game.assignDragon(state, dragon.id, home.slot, 0).ok).toBe(false);
  for (let level = 2; level <= 5; level++)
    expect(game.feed(state, dragon.id, 0)).toMatchObject({ ok: true, level, xp: 1 });
  expect(game.feed(state, dragon.id, 0).ok).toBe(false);
  expect(game.evolve(state, dragon.id, 0)).toMatchObject({ ok: true, level: 6, xp: 2 });
  dragon.level = 39;
  dragon.strengthenedAt = 30;
  game.addFood(state, 'fire-adult', 242);
  expect(game.feed(state, dragon.id, 0)).toMatchObject({ ok: true, level: 40, xp: 8 });
  expect(game.feed(state, dragon.id, 0).ok).toBe(false);
  expect(game.assignDragon(state, dragon.id, null, 0).ok).toBe(true);
  const newDragon = { id: 'ember~2', species: 'ember', level: 1 };
  state.dragons.push(newDragon);
  expect(game.assignDragon(state, newDragon.id, home.slot, 0)).toMatchObject({ ok: true, xp: 3 });
  expect(game.assignDragon(state, newDragon.id, null, 0).ok).toBe(true);
  const storage = memory();
  game.save(state, storage);
  const loaded = game.load(storage, 0);
  expect(game.assignDragon(loaded, newDragon.id, home.slot, 0)).toMatchObject({ ok: true, xp: 0 });
  expect(loaded.xp - game.xpForLevel(10)).toBe(17);
});

it('compacts a v16 archipelago and preserves level progress, paid land and active farm timers', () => {
  const state = establishedIsland(0);
  const { x, y } = game.TERRITORIES[2];
  const bank = memory();
  const old = {
    ...state,
    version: 16,
    xp: 300,
    seenPlayerLevel: 7,
    territories: 3,
    buildings: state.buildings.map((b) => ({ ...b, ...(b.slot === 3 ? { x: 50, y: -100 } : {}) })),
  };
  expect(game.plant(old, 3, 'grain', 0).ok).toBe(true);
  bank.setItem(game.SAVE_KEY, '{');
  bank.setItem(game.SAVE_KEY + '.previous', JSON.stringify(old));
  const restored = game.load(bank, 0);
  const progress = game.playerProgress(restored);
  expect(progress).toMatchObject({ level: 8, xp: 332, from: 305, to: 365 });
  expect(restored.seenPlayerLevel).toBe(7);
  expect(restored.gold).toBe(old.gold);
  expect(restored.territories).toBe(3);
  expect(restored.buildings[3]).toMatchObject({ x, y });
  expect(game.buildingInfo(restored, 3, 0)?.readyAt).toBe(game.buildingInfo(old, 3, 0)?.readyAt);
  expect(game.owned(restored, 'ember')?.settledOnce).toBe(true);
  game.save(restored, bank);
  expect(game.load(bank, 0)).toEqual(restored);
});

it('separates v17 islands and keeps buildings at their offsets on the same islands', () => {
  const state = establishedIsland(0);
  state.territories = 8;
  state.clearedPlots = game.TERRITORIES.flatMap((island) => island.plots.map((plot) => plot.id));
  const pine = game.TERRITORIES[2];
  const sun = game.TERRITORIES[4];
  expect(game.moveBuilding(state, 3, pine.x + 7, pine.y + 3, 0).ok).toBe(true);
  expect(game.plant(state, 3, 'grain', 0).ok).toBe(true);
  expect(game.moveBuilding(state, 0, sun.x - 8, sun.y + 4, 0).ok).toBe(true);
  const old = {
    ...state,
    version: 17,
    buildings: state.buildings.map((b) =>
      b.slot === 3 ? { ...b, x: 57, y: -49 } : b.slot === 0 ? { ...b, x: -90, y: -48 } : b,
    ),
  };
  const bank = memory();
  bank.setItem(game.SAVE_KEY, JSON.stringify(old));
  expect(game.load(bank, 0)).toEqual(state);
  bank.setItem(game.SAVE_KEY + '.previous', JSON.stringify(old));
  bank.setItem(game.SAVE_KEY, '{');
  const restored = game.load(bank, 0);
  expect(restored).toEqual(state);
  game.save(restored, bank);
  expect(game.load(bank, 0)).toEqual(state);
});

it('unlocks elemental plans and awards each crossed level once from gameplay', () => {
  const state = game.create(0);
  state.tutorial = null;
  state.gold = 300;
  expect(game.build(state, 1, 'farm-water', 0)).toMatchObject({ ok: false });
  expect(game.build(state, 3, 'hatchery', 0).ok).toBe(true);
  expect(game.build(state, 0, 'fire', 0).ok).toBe(true);
  const egg = game.buyStarterEgg(state, 'ember', 0);
  if (!egg.ok) throw new Error(egg.message);
  const gold = state.gold;
  expect(game.hatch(state, egg.egg.readyAt).ok).toBe(true);
  expect(game.assignDragon(state, 'ember', 0, egg.egg.readyAt).ok).toBe(true);
  expect(game.playerProgress(state)).toEqual({ level: 2, xp: 33, from: 30, to: game.xpForLevel(3) });
  expect(state.gold).toBe(gold + game.levelReward(2).gold);
  expect(game.foodAmount(state, 'water-baby')).toBe(game.levelReward(2).food);
  expect(game.build(state, 1, 'farm-water', egg.egg.readyAt).ok).toBe(true);
  const secondHome = buildHabitat(state, 'fire');
  const second = game.buyStarterEgg(state, 'ember', egg.egg.readyAt);
  if (!second.ok) throw new Error(second.message);
  expect(game.hatch(state, second.egg.readyAt).ok).toBe(true);
  expect(game.assignDragon(state, 'ember~2', secondHome.slot, second.egg.readyAt).ok).toBe(true);
  expect(state.xp).toBe(41);
  expect(game.build(state, 4, 'farm-water', second.egg.readyAt).ok).toBe(true);
  expect(state.xp).toBe(41);
  for (let level = 2; level <= game.MAX_PLAYER_LEVEL; level++) {
    const reward = game.levelReward(level);
    expect(reward.food).toBeGreaterThan(game.levelReward(level - 1).food);
    expect(reward.gold).toBeGreaterThan(game.levelReward(level - 1).gold);
    if (level % 5 === 0) expect(reward.boostHours).toBeGreaterThan(0);
  }
});

it('credits previously capped campaign and Arena XP from an old save or backup once', () => {
  const old = establishedIsland(0);
  old.version = 19;
  old.cleared = game.STAGES.length;
  old.expeditionWins = game.STAGES.map(({ id }) => id);
  old.arenaCleared = 1000;
  const bank = memory();
  bank.setItem(game.SAVE_KEY, '{');
  bank.setItem(game.SAVE_KEY + '.previous', JSON.stringify(old));
  const migrated = game.load(bank, 0);
  expect(migrated).toMatchObject({ xp: 3850, seenPlayerLevel: 25, cleared: 100, arenaCleared: 1000 });
  const rewards = [26, 27, 28].map(game.levelReward);
  expect(migrated.gold).toBe(old.gold + rewards.reduce((total, reward) => total + reward.gold, 0));
  expect(game.save(migrated, bank).ok).toBe(true);
  expect(game.load(bank, 0)).toEqual(migrated);

  old.arenaCleared = 0;
  bank.setItem(game.SAVE_KEY, JSON.stringify(old));
  expect(game.load(bank, 0)).toMatchObject({ xp: old.xp, gold: old.gold, seenPlayerLevel: 25 });
  old.version = 16;
  old.xp = 2030;
  bank.setItem(game.SAVE_KEY, JSON.stringify(old));
  expect(game.playerLevel(game.load(bank, 0))).toBe(25);
});

it('gates later farm upgrades and employs a compatible teenager without removing its home', () => {
  const state = establishedIsland(0);
  state.xp = 0;
  state.gold = 5000;
  expect(game.build(state, 4, 'farm-fire', 0).ok).toBe(true);
  expect(game.upgradeBuilding(state, 4, 0).ok).toBe(true);
  expect(game.upgradeBuilding(state, 4, 0).ok).toBe(true);
  expect(game.upgradeBuilding(state, 4, 0).message).toContain('6');
  state.xp = game.xpForLevel(6);
  for (let level = 4; level <= 5; level++) expect(game.upgradeBuilding(state, 4, 0).ok).toBe(true);
  expect(game.upgradeBuilding(state, 4, 0).message).toContain('9');
  state.xp = game.xpForLevel(9);
  expect(game.upgradeBuilding(state, 4, 0).ok).toBe(true);
  expect(game.assignFarmWorker(state, 4, 'ember', 0).ok).toBe(false);
  game.owned(state, 'tide')!.level = 6;
  game.owned(state, 'ember')!.level = 6;
  expect(game.assignFarmWorker(state, 4, 'tide', 0).ok).toBe(false);
  expect(game.assignFarmWorker(state, 4, 'ember', 0).ok).toBe(true);
  expect(game.buildingInfo(state, 0, 0)?.residents).toContain('ember');
  expect(game.setFarmCrop(state, 4, 2, 'fire-adult', 0).ok).toBe(true);
  const bank = memory();
  game.save(state, bank);
  const deadline = game.buildingInfo(state, 4, 0)!.plots[2].readyAt;
  const restored = game.load(bank, deadline);
  expect(game.foodAmount(restored, 'fire-adult')).toBe(game.cropYield(game.CROPS['fire-adult'], 6));
  expect(game.buildingInfo(restored, 4, deadline)?.plots[2].readyAt).toBeGreaterThan(deadline);
});

it('opens eight islands in the requested order around the starter island', () => {
  const state = establishedIsland(0);
  state.gold = 10_000;
  const layouts = game.TERRITORIES.map(({ x, y }) => [Math.sign(x - 50), Math.sign(y - 50)]);
  expect(layouts).toEqual([
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]);
  const last = game.TERRITORIES.at(-1)!;
  expect(game.expandIsland(state, last.id, 0).ok).toBe(false);
  for (const island of game.TERRITORIES.slice(0, -1))
    expect(game.expandIsland(state, island.id, 0).ok).toBe(true);
  state.xp = game.xpForLevel(24);
  expect(game.expandIsland(state, last.id, 0).message).toContain('25');
  expect(game.buildAt(state, 'water', last.x, last.y, 0).ok).toBe(false);
  state.xp = game.xpForLevel(25);
  expect(game.placementCheck({ ...state, buildings: [] }, 'water', 36, 43).ok).toBe(true);
  expect(game.expandIsland(state, last.id, 0).ok).toBe(true);
  const plot = last.plots[0];
  expect(game.buildAt(state, 'water', plot.x, plot.y, 0).ok).toBe(false);
  expect(game.clearPlot(state, plot.id, 0).ok).toBe(true);
  expect(game.buildAt(state, 'water', plot.x, plot.y, 0).ok).toBe(true);
  const bank = memory();
  game.save(state, bank);
  const restored = game.load(bank, 0);
  expect(restored.territories).toBe(8);
  expect(restored.clearedPlots).toContain(plot.id);
  expect(restored.buildings).toEqual(state.buildings);
});

it('moves v15 buildings to the same spots within their islands from either save slot', () => {
  const state = establishedIsland(0);
  const bank = memory();
  const originalCenters = [
    [157, 54],
    [-58, 47],
    [-192, 48],
    [296, 54],
    [466, 54],
  ];
  state.territories = originalCenters.length;
  state.gold = 1000;
  const pinePlot = game.TERRITORIES[2].plots[0];
  state.clearedPlots = game.TERRITORIES.slice(0, state.territories).flatMap((island) =>
    island.plots.map((plot) => plot.id),
  );
  const sites = originalCenters.map(([x, y], i) => {
    const island = game.TERRITORIES[i];
    const point = i === 2 ? pinePlot : island;
    const result = game.buildAt(state, 'farm', point.x, point.y, 0);
    if (!result.ok) throw new Error(result.message);
    if (i === 2) expect(game.plant(state, result.building.slot, 'grain', 0).ok).toBe(true);
    return { slot: result.building.slot, x: x + point.x - island.x, y: y + point.y - island.y };
  });
  const old = {
    ...state,
    version: 15,
    clearedPlots: [pinePlot.id],
    buildings: state.buildings.map((b) => ({ ...b, ...sites.find((site) => site.slot === b.slot) })),
  };
  const json = JSON.stringify(old);
  bank.setItem(game.SAVE_KEY, json);
  const migrated = game.load(bank, 0);
  expect(migrated.buildings.map(({ goldSpent, legacyPosition, ...site }) => site)).toEqual(
    state.buildings.map(({ goldSpent, legacyPosition, ...site }) => site),
  );
  expect(migrated.clearedPlots).toEqual([pinePlot.id]);
  expect(migrated.territories).toBe(5);
  expect(migrated.gold).toBe(state.gold);
  bank.setItem(game.SAVE_KEY + '.previous', json);
  bank.setItem(game.SAVE_KEY, '{');
  expect(game.load(bank, 0)).toEqual(migrated);
});
it('preserves individuals and combines four stars with the two completed strength milestones', () => {
  const state = establishedIsland(0);
  state.xp = game.xpForLevel(3);
  state.gold = 1000;
  state.starMaterials = 6;
  const dragon = game.owned(state, 'ember')!;
  dragon.level = 10;
  expect(game.upgradeStar(state, dragon.id).ok).toBe(false);
  dragon.level = 30;
  expect(game.upgradeStar(state, dragon.id).ok).toBe(true);
  expect(game.upgradeStar(state, dragon.id).ok).toBe(false);
  state.xp = game.xpForLevel(17);
  expect(game.upgradeStar(state, dragon.id).ok).toBe(true);
  expect(game.upgradeStar(state, dragon.id).ok).toBe(true);
  dragon.strengthenedAt = 20;
  expect(game.upgradeStar(state, dragon.id).ok).toBe(false);
  expect(game.feed(state, dragon.id, 0).ok).toBe(false);
  game.addFood(state, 'fire-adult', 376 + 2150);
  expect(game.strengthen(state, dragon.id, 0, 'fire-adult').ok).toBe(true);
  expect(game.upgradeStar(state, dragon.id).ok).toBe(true);
  expect(game.upgradeStar(state, dragon.id).ok).toBe(false);
  expect(state.starMaterials).toBe(0);
  expect(game.owned(state, 'tide')?.stars).toBeUndefined();
  for (let level = 31; level <= 40; level++)
    expect(game.feed(state, dragon.id, 0)).toMatchObject({ ok: true, level });
  expect(game.feed(state, dragon.id, 0).ok).toBe(false);
  expect(game.foodAmount(state, 'fire-adult')).toBe(0);
  expect(game.levelBonus(dragon.strengthenedAt, dragon.stars)).toBe(1.6);
  expect(game.stats('ember', 40, 30, 4)).toEqual({
    hp: Math.round((72 + 39 * 15) * 1.6),
    attack: Math.round((18 + 39 * 4) * 1.6),
    speed: 17 + 39 * 2,
  });
  const bank = memory();
  game.save(state, bank);
  expect(game.owned(game.load(bank, 0), 'ember')).toEqual(dragon);
});

it('migrates named victories and unfinished breeding from the backup without awarding them twice', () => {
  const old = establishedIsland(0);
  old.version = 12;
  old.cleared = 5;
  breedingDen(old).breeding = { species: 'mist', parents: ['ember', 'tide'], startedAt: 0, readyAt: 30000 };
  const bank = memory();
  bank.setItem(game.SAVE_KEY, '{');
  bank.setItem(game.SAVE_KEY + '.previous', JSON.stringify(old));
  const state = game.load(bank, 0);
  expect(state.expeditionWins).toEqual([0, 3, 7, 15, 23]);
  expect(state.cleared).toBe(24);
  expect(state.gold).toBe(old.gold);
  expect(facilities.available(state, 'hatchery')).toBe(1);
  expect(breedingDen(state).breeding).toEqual(breedingDen(old).breeding);
  expect(game.transferEgg(state, 30000).ok).toBe(true);
  expect(game.breed(state, 'ember', 'tide', 30000).ok).toBe(false);
  maxTeam(state);
  const repeat = game.battle(state, 7, () => 0.5);
  expect(repeat).toMatchObject({ win: true, firstClear: false });
  expect(game.battle(state, 1, () => 0.5)).toMatchObject({ win: true, firstClear: true });
  expect(state.expeditionWins).toContain(1);
  game.save(state, bank);
  expect(game.load(bank, 30000).expeditionWins).toEqual(state.expeditionWins);
});

it('builds 100 reachable expeditions and close-to-budget opponents at all 1000 Arena ranks', () => {
  expect(game.STAGES).toHaveLength(100);
  const rewards = game.STAGES.map(({ id }) => game.expeditionReward(id, true));
  expect(rewards.reduce((sum, reward) => sum + reward.xp, 0)).toBe(2350);
  expect(rewards.reduce((sum, reward) => sum + reward.materials, 0)).toBe(20);
  for (const stage of game.STAGES) {
    expect(stage.enemies.length).toBeGreaterThan(0);
    for (const enemy of stage.enemies) expect(game.SPECIES[enemy.species]).toBeTruthy();
  }
  const state = game.create(73241);
  let lastTarget = 0;
  for (let rank = 1; rank <= game.ARENA_RANKS; rank++) {
    const rival = game.arenaOpponent(state, rank)!;
    expect(rival.enemies).toHaveLength(3);
    expect(new Set(rival.enemies.map((enemy) => enemy.species)).size).toBe(3);
    expect(rival.target).toBeGreaterThanOrEqual(lastTarget);
    expect(Math.abs(rival.power - rival.target) / rival.target, 'rank ' + rank).toBeLessThanOrEqual(0.04);
    lastTarget = rival.target;
  }
  expect(game.arenaOpponent(state, 0)).toBeNull();
  expect(game.arenaOpponent(state, 1001)).toBeNull();
});

it('settles each Arena rank once, with stable previews and separate progress after reload', () => {
  const state = establishedIsland(27000);
  state.xp = 0;
  expect(game.arenaBattle(state).ok).toBe(false);
  state.xp = game.xpForLevel(8);
  state.team.pop();
  expect(game.arenaBattle(state).ok).toBe(false);
  state.team.push('grove');
  expect(game.arenaBattle(state, () => 0.5)).toMatchObject({ win: false, rank: 1 });
  expect(state.arenaCleared).toBe(0);
  maxTeam(state);
  state.arenaCleared = 19;
  const team = game.arenaOpponent(state, 20)!.enemies;
  const before = state.starMaterials;
  const result = game.arenaBattle(state, () => 0.5);
  expect(result).toMatchObject({ win: true, rank: 20, reward: { xp: 15, materials: 1 } });
  expect(state.arenaCleared).toBe(20);
  expect(state.starMaterials).toBe(before + 1);
  expect(state.cleared).toBe(0);
  expect(state.xp).toBe(game.xpForLevel(8) + 15);
  const bank = memory();
  game.save(state, bank);
  const restored = game.load(bank, 27000);
  expect(game.arenaOpponent(restored, 20)?.enemies).toEqual(team);
  expect(restored.arenaCleared).toBe(20);
  expect(game.arenaBattle(restored, () => 0.5)).toMatchObject({ win: true, rank: 21, reward: { xp: 0 } });
});
