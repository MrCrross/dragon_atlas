// @vitest-environment node
import {test} from "vitest";
import assert from "node:assert/strict";
import {game as Game} from "../src/entities/game";
import { breedingAge, breedingDen, buildHabitat, establishedIsland, hatchery } from './established-island';

function reload(state, now) {
  const storage = { getItem: key => key === Game.SAVE_KEY ? JSON.stringify(state) : null };
  return Game.load(storage, now);
}

test("all pairs of released species can breed in either order, including two individuals of one species", () => {
  const ids = Object.keys(Game.SPECIES);
  const state = establishedIsland(0);
  state.dragons = ids.flatMap(species => [
    { id: species, species, level: 6 }, { id: species + "~2", species, level: 6 }
  ]);
  for (let a = 0; a < ids.length; a++) {
    for (let b = a; b < ids.length; b++) {
      const pair = [ids[a], ids[b]], second = a === b ? ids[b] + "~2" : ids[b];
      const candidates = Game.breedingOptions(...pair);
      assert.ok(candidates.length);
      assert.deepEqual(candidates, Game.breedingOptions(pair[1], pair[0]));
      state.food = Game.breedCost(...pair);
      assert.ok(Game.breed(state, pair[0], second, 0, () => 0.5).ok);
      assert.ok(candidates.includes(breedingDen(state).breeding.species));
      assert.equal(breedingDen(state).breeding.readyAt, Game.breedDuration(breedingDen(state).breeding.species));
      breedingDen(state).breeding = null;
    }
  }
});

test("purchased and bred siblings keep separate identity, parents, levels, homes and team slots across relaunch", () => {
  const avocado = "dml-1042";
  let state = establishedIsland(0);
  state.gold = 3 * Game.catalogEggCost(avocado) + 900;
  state.food = 200;
  let now = 0;
  const home = buildHabitat(state, "wood", now);
  assert.ok(Game.upgradeBuilding(state, home.slot, now).ok);
  assert.ok(Game.upgradeBuilding(state, home.slot, now).ok);
  for (const id of [avocado, avocado + "~2"]) {
    assert.ok(Game.buyCatalogEgg(state, avocado, now).ok);
    now += Game.hatchDuration(avocado);
    state = reload(state, now);
    assert.equal(Game.hatch(state, now).dragon.id, id);
    assert.ok(Game.assignDragon(state, id, home.slot, now).ok);
  }
  const copy = avocado + "~2";
  assert.equal(Game.dragonLabel(Game.owned(state, copy)), "Авокадо №2");
  assert.equal(Game.collectionCount(state), 4);
  assert.equal(state.dragons.length, 5);
  assert.ok(Game.feed(state, copy, now).ok);
  assert.equal(Game.owned(state, avocado).level, 1);
  assert.equal(Game.owned(state, copy).level, 2);
  assert.ok(Game.assignDragon(state, "grove", null, now).ok);
  assert.ok(Game.assignDragon(state, copy, 2, now).ok);
  buildHabitat(state, "wood", now);
  assert.equal(Game.buildingInfo(state, 2, now).goldPerHour, Game.SPECIES[avocado].catalog.stats.goldPerHour + 60);
  assert.ok(Game.setTeam(state, [copy, avocado]).ok);
  breedingAge(state, avocado, copy);
  assert.ok(Game.breed(state, avocado, copy, now).ok);
  assert.ok(Game.buyCatalogEgg(state, avocado, now).ok);
  state = reload(state, now);
  assert.deepEqual(breedingDen(state).breeding.parents, [avocado, copy]);
  assert.deepEqual(state.team, [copy, avocado]);
  assert.deepEqual(state.buildings[2].residents, [copy]);
  assert.ok(Game.battle(state, 0).ok);
  now = Math.max(breedingDen(state).breeding.readyAt, hatchery(state).eggs[0].readyAt);
  assert.equal(Game.transferEgg(state, now).ok, false);
  assert.equal(Game.hatch(state, now).dragon.id, avocado + "~3");
  assert.ok(Game.assignDragon(state, avocado + "~3", home.slot, now).ok);
  assert.ok(Game.transferEgg(state, now).ok);
  assert.equal(hatchery(state).eggs[0].readyAt, now + Game.hatchDuration(avocado));
  state = reload(state, now);
  assert.deepEqual(hatchery(state).eggs[0].parents, [avocado, copy]);
  assert.equal(Game.hatch(state, hatchery(state).eggs[0].readyAt).dragon.id, avocado + "~4");
  assert.equal(Game.collectionCount(state), 4);
});

test("the legendary Aurora cannot breed or be ordered before its light habitat unlocks", () => {
  const state = establishedIsland(0);
  const level = Game.eggUnlock("aurora");
  state.xp = Game.xpForLevel(level - 1);
  state.food = 200;
  state.gold = Game.catalogEggCost("aurora");
  state.dragons.push({ id: "mist", species: "mist", level: 6 }, { id: "bloom", species: "bloom", level: 6 });
  assert.deepEqual(Game.activeElements({ species: "aurora" }), ["Свет"]);
  assert.equal(Game.habitatMatches("home-light", { species: "aurora" }), true);
  assert.equal(Game.habitatMatches("fire", { species: "aurora" }), false);
  assert.equal(Game.habitatMatches("home-metal", { species: "dml-2139" }), true);
  assert.equal(Game.habitatMatches("home-clan", { species: "dml-2139" }), false);
  assert.deepEqual(Game.breedingOptions("mist", "bloom", state), []);
  assert.equal(Game.breed(state, "mist", "bloom", 0).ok, false);
  assert.equal(Game.buyCatalogEgg(state, "aurora", 0).ok, false);
  assert.equal(state.food, 200);
  state.xp = Game.xpForLevel(level);
  assert.deepEqual(Game.breedingOptions("mist", "bloom", state), ["aurora"]);
  assert.ok(Game.breedCost("mist", "bloom") > Game.breedCost("ember", "tide"));
  assert.equal(Game.breed(state, "mist", "bloom", 0).ok, true);
});

test("selling an active parent keeps the paid breeding and retires farm and team assignments", () => {
  const state = establishedIsland(0);
  state.gold = 5000;
  breedingAge(state);
  const farm = state.buildings.find(site => site.type === "farm");
  while (farm.level < Game.FARM_WORKER_LEVEL) assert.ok(Game.upgradeBuilding(state, farm.slot, 0).ok);
  assert.ok(Game.assignFarmWorker(state, farm.slot, "ember", 0).ok);
  assert.ok(Game.setFarmCrop(state, farm.slot, 0, "berry", 0).ok);
  const crop = farm.plots[0].crop;
  assert.ok(Game.breed(state, "ember", "tide", 0).ok);
  const job = breedingDen(state).breeding;
  assert.equal(Game.sellDragon(state, "ember", 0).gold, 16);
  assert.equal(farm.workerId, null);
  assert.equal(farm.plots[0].repeatId, null);
  assert.deepEqual(farm.plots[0].crop, crop);
  assert.equal(Game.sellDragon(state, "ember", 0).ok, false);
  const later = reload(state, 0);
  assert.deepEqual(breedingDen(later).breeding, job);
  assert.ok(Game.transferEgg(later, Game.BREED_TIME).ok);
  assert.deepEqual(hatchery(reload(later, Game.BREED_TIME)).eggs[0].parents, job.parents);
  assert.equal(Game.owned(later, "ember"), undefined);
  assert.ok(!later.team.includes("ember"));
  assert.equal(Game.collectionCount(later), 3);
});

test("an old resident keeps its assigned home through primary and backup saves", () => {
  const old = establishedIsland(0);
  old.version = 20;
  const water = old.buildings.find(site => site.type === "water");
  old.dragons.push({ id: "mist", species: "mist", level: 8 });
  water.residents = ["mist"];
  const recovered = Game.load({
    getItem: key => key === Game.SAVE_KEY ? "[" : JSON.stringify(old),
    setItem() {},
  }, 0);
  assert.equal(Game.habitatMatches("water", { species: "mist" }), false);
  assert.deepEqual(Game.buildingInfo(recovered, water.slot).residents, ["mist"]);
  assert.deepEqual(Game.buildingInfo(reload(recovered, 0), water.slot).residents, ["mist"]);
});

test("facility upgrades add nests and speed up new jobs while paid timers survive upgrades and relaunch", () => {
  const now = 1700000000000;
  const old = establishedIsland(now);
  old.version = 22;
  old.gold = 100000;
  old.food = 100;
  breedingAge(old);
  for (const site of [hatchery(old), breedingDen(old)]) {
    for (let level = 2; level <= 3; level++) assert.ok(Game.upgradeBuilding(old, site.slot, now).ok);
  }
  const oldEgg = Game.buyCatalogEgg(old, "mist", now).egg;
  const state = reload(old, now + 1000);
  const incubator = hatchery(state), den = breedingDen(state);
  assert.equal(state.version, 23);
  assert.equal(incubator.eggs.length, 3);
  assert.deepEqual(incubator.eggs[0], oldEgg);
  assert.equal(Game.breedDuration("mist", den.level), 18000);
  for (const [index, nests] of [3, 3, 4, 4, 4, 5, 5].entries()) {
    assert.ok(Game.upgradeBuilding(state, incubator.slot, now + 1000).ok);
    assert.ok(Game.upgradeBuilding(state, den.slot, now + 1000).ok);
    assert.equal(incubator.level, index + 4);
    assert.equal(incubator.eggs.length, nests);
    assert.deepEqual(incubator.eggs[0], oldEgg);
  }
  assert.equal(Game.upgradeBuilding(state, incubator.slot, now + 1000).ok, false);
  assert.equal(Game.upgradeBuilding(state, den.slot, now + 1000).ok, false);

  const start = now + 1000;
  const long = Game.buyCatalogEgg(state, "dml-2188", start, { slot: incubator.slot, nest: 4 });
  assert.ok(long.ok);
  assert.equal(long.egg.readyAt, start + Game.hatchDuration("dml-2188") * 0.6);
  assert.equal(long.egg.earliestReadyAt, start + 24 * 3600000);
  assert.ok(Game.buyStarterEgg(state, "ember", start, { slot: incubator.slot, nest: 3 }).ok);
  assert.equal(incubator.eggs[3].readyAt, start + 36000);

  assert.ok(Game.breed(state, "ember", "tide", start).ok);
  assert.equal(den.breeding.readyAt, start + 9000);
  const destination = { slot: incubator.slot, nest: 1 };
  assert.equal(Game.transferEgg(state, start + 8999, den.slot, destination).ok, false);
  assert.ok(Game.transferEgg(state, start + 9000, den.slot, destination).ok);
  assert.equal(incubator.eggs[1].readyAt, start + 45000);
  assert.ok(Game.breed(state, "ember", "tide", start + 9000).ok);

  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.ok(Game.save(state, storage).ok);
  state.gold++;
  assert.ok(Game.save(state, storage).ok);
  for (const recoverBackup of [false, true]) {
    if (recoverBackup) storage.setItem(Game.SAVE_KEY, "[");
    const reopened = Game.load(storage, start + 10000);
    assert.equal(hatchery(reopened).level, 10);
    assert.deepEqual(hatchery(reopened).eggs, incubator.eggs);
    assert.equal(breedingDen(reopened).level, 10);
    assert.deepEqual(breedingDen(reopened).breeding, den.breeding);
  }
});

test("mixed offspring can inherit elements from both parents and invalid parent selections leave the wallet intact", () => {
  const choices = Game.breedingOptions("dml-1042", "mist");
  assert.ok(choices.includes("dml-518")); // Agave inherits Plant, Fire, Water.
  assert.ok(choices.includes("dml-1042") && choices.includes("mist"));
  assert.ok(!choices.includes("dml-1596")); // Quadwing requires Void, Shadow, Wind.
  const state = establishedIsland(0);
  const before = JSON.stringify(state);
  assert.equal(Game.breed(state, "grove", "grove", 0).ok, false);
  assert.equal(Game.breed(state, "ember", "dml-1042", 0).ok, false);
  assert.equal(JSON.stringify(state), before);
});
