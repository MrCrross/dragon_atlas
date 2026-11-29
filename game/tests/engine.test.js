// @vitest-environment node
import {test} from "vitest";
import assert from "node:assert/strict";
import artStatus from "../art-status.json";
import {game as Game} from "../src/entities/game";
import catalog from "../src/entities/game/model/catalog.json";
import { breedingAge, breedingDen, buildHabitat, establishedIsland, hatchery, legacyFarmFields } from './established-island';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
}

function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

test("each inhabited home accrues its own capped gold while an unplanted farm stays empty", () => {
  const state = establishedIsland(0);
  assert.deepEqual(Game.production(state, 0), { gold: 18, food: 0 });
  assert.equal(Game.collectHabitat(state, 3, 0).ok, false);
  for (const slot of [0, 1, 2]) assert.equal(Game.collectHabitat(state, slot, 0).gold, 6);
  assert.equal(Game.collectHabitat(state, 0, 14999).ok, false);
  Game.tick(state, 16000);
  assert.deepEqual(Game.production(state, 30000), { gold: 6, food: 0 });
  assert.equal(Game.collectHabitat(state, 0, 30000).gold, 2);
  assert.equal(Game.collectHabitat(state, 0, 30000).ok, false);
  const storage = memoryStorage();
  Game.save(state, storage);
  const later = 30 * 86400000;
  const away = Game.load(storage, later);
  assert.deepEqual(Game.production(away, later), { gold: 270, food: 0 });
  assert.equal(Game.collectHabitat(away, 1, later).gold, 90);
  assert.equal(Game.buildingInfo(away, 1, later + 14999).storedGold, 0);
  assert.equal(Game.collectHabitat(away, 1, later + 15000).gold, 1);
  assert.equal(away.food, 54);
});

test("a hatchling waits through relaunch and can move to a suitable home when one is built", () => {
  const state = establishedIsland(0);
  breedingAge(state, "ember", "tide");
  assert.equal(Game.recipe("tide", "ember"), "mist");
  assert.equal(Game.breed(state, "ember", "ember", 0).ok, false);
  assert.equal(Game.breed(state, "ember", "tide", 0).ok, true);
  assert.equal(state.gold, 120);
  assert.equal(state.food, 24);
  assert.equal(Game.breed(state, "tide", "grove", 0).ok, false);
  assert.equal(Game.hatch(state, Game.BREED_TIME - 1).ok, false);
  const store = memoryStorage();
  Game.save(state, store);
  let restored = Game.load(store, Game.BREED_TIME);
  assert.equal(Game.hatch(restored, Game.BREED_TIME).ok, false);
  assert.equal(Game.transferEgg(restored, Game.BREED_TIME).ok, true);
  const now = Game.BREED_TIME + Game.HATCH_TIME;
  assert.equal(Game.hatch(restored, now - 1).ok, false);
  assert.equal(Game.hatch(restored, now).dragon.species, "mist");
  assert.equal(hatchery(restored).eggs[0].hatchedDragonId, "mist");
  assert.equal(Game.freeHabitats(restored, Game.owned(restored, "mist")).length, 0);
  assert.ok(Game.save(restored, store).ok);
  assert.equal(hatchery(Game.load(store, now)).eggs[0].hatchedDragonId, "mist");
  Game.tick(restored, now + 1);
  assert.ok(Game.save(restored, store).ok);
  store.setItem(Game.SAVE_KEY, "[");
  restored = Game.load(store, now);
  assert.equal(hatchery(restored).eggs[0].hatchedDragonId, "mist");
  assert.equal(Game.hatch(restored, now).ok, false);
  assert.equal(Game.buyStarterEgg(restored, "grove", now).ok, false);
  const home = buildHabitat(restored, "home-steam", now);
  assert.equal(Game.assignDragon(restored, "mist", 1, now).ok, false);
  assert.equal(hatchery(restored).eggs[0].hatchedDragonId, "mist");
  assert.equal(Game.assignDragon(restored, "mist", home.slot, now).ok, true);
  assert.equal(hatchery(restored).eggs[0], null);
  assert.equal(Game.breed(restored, "ember", "tide", now).ok, false);
  assert.deepEqual(home.residents, ["mist"]);
  assert.equal(Game.buildingInfo(restored, home.slot, now + 60000).storedGold, 6);
});

test("all seven native species can be bred using island resources and local time", () => {
  const state = establishedIsland(0);
  state.food = 200;
  state.gold = 300;
  breedingAge(state);
  let now = 86400000;
  for (const slot of [0, 1, 2]) Game.collectHabitat(state, slot, now);
  for (const [a, b, id, home] of [
    ["tide", "ember", "mist", "home-steam"], ["tide", "grove", "bloom", "home-bloom"],
    ["ember", "grove", "amber", "home-amber"], ["bloom", "amber", "aurora", "home-light"]
  ]) {
    const habitat = buildHabitat(state, home, now);
    assert.equal(Game.breed(state, a, b, now).ok, true);
    now += Game.BREED_TIME;
    assert.equal(Game.transferEgg(state, now).ok, true);
    now += Game.HATCH_TIME;
    assert.equal(Game.hatch(state, now).dragon.id, id);
    assert.ok(Game.assignDragon(state, id, habitat.slot, now).ok);
    breedingAge(state, id);
  }
  assert.deepEqual(new Set(state.dragons.map(d => d.id)), new Set(Game.NATIVE_SPECIES));
  assert.equal(Game.setTeam(state, ["mist", "aurora", "bloom"]).ok, true);
  assert.equal(Game.setTeam(state, ["mist", "mist"]).ok, false);
  assert.equal(Game.setTeam(state, []).ok, false);
});

test("finished catalog species are playable and pending species stay unavailable", () => {
  const ready = artStatus.ready.map(s => s.id);
  const pending = artStatus.pending.map(s => s.id);
  assert.equal(ready.length + pending.length, artStatus.catalogTotal);
  assert.equal(new Set([...ready, ...pending]).size, artStatus.catalogTotal);
  assert.deepEqual(ready, catalog.map(s => s.id));
  assert.deepEqual(Object.keys(Game.SPECIES), [...Game.NATIVE_SPECIES, ...ready]);
  const state = establishedIsland(0);
  const store = memoryStorage();
  let now = 0;
  for (const id of Game.STARTERS) Game.assignDragon(state, id, null, now);
  for (const id of pending) {
    assert.equal(Game.buyCatalogEgg(state, id, now).ok, false);
  }
  for (const row of catalog) {
    const s = Game.SPECIES[row.id];
    assert.equal(s.name, row.nameRu);
    assert.deepEqual(s.catalog.stats, row.stats);
    assert.deepEqual(s.catalog.elements, row.elements);
    assert.deepEqual(s.catalog.acquisition, row.acquisition);
    assert.deepEqual(s.catalog.timingSeconds, row.timingSeconds);
    const cost = Game.catalogEggCost(s.id);
    assert.ok(cost >= Game.dragonGoldPerHour(s.id, 1));
    state.gold = cost - 1;
    assert.equal(Game.buyCatalogEgg(state, s.id, now).ok, false);
    assert.equal(state.gold, cost - 1);
    assert.equal(hatchery(state).eggs[0], null);
    state.gold = cost;
    const result = Game.buyCatalogEgg(state, s.id, now);
    assert.ok(result.ok);
    assert.equal(state.gold, 0);
    now += Game.hatchDuration(s.id);
    assert.equal(hatchery(state).eggs[0].readyAt, now);
    assert.equal(Game.hatch(state, now - 1).ok, false);
    assert.equal(Game.hatch(state, now).dragon.id, s.id);
    const existingHome = Game.freeHabitats(state, { species: s.id })[0];
    const plan = Object.values(Game.BUILDINGS).find(plan => Game.habitatMatches(plan.id, { species: s.id }));
    assert.ok(plan, s.name);
    state.gold = plan.cost;
    const home = existingHome ?? buildHabitat(state, plan.id, now);
    assert.ok(Game.assignDragon(state, s.id, home.slot, now).ok);
    assert.ok(Game.assignDragon(state, s.id, null, now).ok);
    if (!existingHome) assert.ok(Game.demolishBuilding(state, home.slot, now).ok);
    assert.ok(s.affinities.length && s.affinities.every(a => Game.BUILDINGS[a]?.kind === "habitat"));
    assert.equal(s.hp, row.stats.health ?? 79);
    assert.equal(s.attack, row.stats.attack ?? 16);
    assert.ok(Game.setTeam(state, [s.id]).ok);
    assert.ok(Game.battle(state, 0, seeded(9)).ok);
    assert.equal(Game.buyCatalogEgg(state, s.id, now).ok, false);
  }
  assert.ok(Game.save(state, store).ok);
  assert.deepEqual(Game.load(store, now).dragons, state.dragons);
  assert.deepEqual(Game.load(store, now).team, state.team);
});

test("every Atlas species has a home for each active element across awakening stages", () => {
  const homes = Object.values(Game.BUILDINGS).filter(plan => plan.kind === "habitat");
  for (const species of Object.values(Game.SPECIES)) {
    const elements = species.catalog?.elements ?? [species.element];
    assert.ok(elements.length, species.name);
    for (const [awakenedAt, count] of [[undefined, 1], [20, 2], [30, 3]]) {
      const expected = Game.hasAwakening(species.id) ? elements.slice(0, count) : elements;
      const dragon = { species: species.id, awakenedAt };
      const available = homes.filter(plan => Game.habitatMatches(plan.id, dragon));
      assert.deepEqual(new Set(available.map(plan => plan.element)), new Set(expected), species.name);
    }
  }
  for (const species of ["dml-766", "dml-2136", "dml-1144"])
    assert.deepEqual(Game.activeElements({ species }), ["Клан"]);
});

test("the ten single-element Fandom species retain their reference rarity and base stats", () => {
  // Health, attack and hourly gold at level one, from the ten source cards.
  const entries = [
    ["Огонь", "Обычный", 194, 63, 210],
    ["Ветер", "Обычный", 198, 62, 200],
    ["Земля", "Редкий", 214, 58, 210],
    ["Вода", "Редкий", 210, 60, 180],
    ["Зелень", "Редкий", 208, 61, 240],
    ["Металл", "Редкий", 216, 58, 255],
    ["Энергия", "Редкий", 192, 65, 280],
    ["Пустота", "Редкий", 206, 62, 320],
    ["Свет", "Редкий", 208, 63, 360],
    ["Тень", "Редкий", 194, 66, 360],
  ];
  for (const [name, rarity, hp, attack, income] of entries) {
    const matches = Object.values(Game.SPECIES).filter(species => species.catalog && species.name === name);
    assert.equal(matches.length, 1, name);
    const [species] = matches;
    assert.equal(species.rarity, rarity, name);
    assert.deepEqual(Game.activeElements({ species: species.id }), [name]);
    assert.equal(Game.hasAwakening(species.id), false, name);
    assert.equal(species.hp, hp, name);
    assert.equal(species.attack, attack, name);
    assert.equal(Game.dragonGoldPerHour(species.id, 1), income, name);
  }
});

test("an imported egg keeps its full deadline after reloading and fractional income after moving", () => {
  const id = "dml-1596", state = establishedIsland(0), store = memoryStorage();
  assert.equal(Game.buyCatalogEgg(state, "__proto__", 0).ok, false);
  assert.equal(Game.buyCatalogEgg(state, "ember", 0).ok, false);
  const temp = buildHabitat(state, "home-wind", 0);
  const destination = buildHabitat(state, "home-void", 0);
  state.gold = Game.catalogEggCost(id) + 40;
  assert.ok(Game.buyCatalogEgg(state, id, 1000).ok);
  const readyAt = hatchery(state).eggs[0].readyAt;
  assert.ok(readyAt > 86400000);
  assert.equal(Game.buyCatalogEgg(state, id, 1000).ok, false);
  assert.equal(state.gold, 40);
  assert.ok(Game.save(state, store).ok);
  const reloaded = Game.load(store, 4000);
  assert.deepEqual(hatchery(reloaded).eggs[0], hatchery(state).eggs[0]);
  assert.equal(Game.hatch(reloaded, readyAt).dragon.id, id);
  assert.ok(Game.assignDragon(reloaded, id, temp.slot, readyAt).ok);
  assert.equal(Game.assignDragon(reloaded, "tide", null, readyAt).ok, true);
  assert.equal(Game.assignDragon(reloaded, id, 1, readyAt).ok, false);
  assert.equal(Game.assignDragon(reloaded, id, destination.slot, readyAt).ok, true);
  assert.equal(Game.buildingInfo(reloaded, destination.slot, readyAt).goldPerHour, 640);
  Game.collectHabitat(reloaded, destination.slot, readyAt);
  Game.tick(reloaded, readyAt + 1234);
  Game.save(reloaded, store);
  const later = Game.load(store, readyAt + 1500);
  assert.equal(Game.collectHabitat(later, destination.slot, readyAt + 5624).ok, false);
  assert.equal(Game.collectHabitat(later, destination.slot, readyAt + 5625).gold, 1);
});

test("an old resident keeps its home after reload and cannot be reassigned to a mismatched home", () => {
  const state = establishedIsland(0), store = memoryStorage();
  const id = "dml-1596";
  assert.ok(Game.assignDragon(state, "tide", null, 0).ok);
  state.dragons.push({ id, species: id, level: 1 });
  state.buildings.find(b => b.slot === 1).residents.push(id);
  assert.ok(Game.save(state, store).ok);
  const loaded = Game.load(store, 0);
  assert.deepEqual(Game.buildingInfo(loaded, 1, 0).residents, [id]);
  assert.ok(Game.assignDragon(loaded, id, null, 0).ok);
  assert.equal(Game.assignDragon(loaded, id, 1, 0).ok, false);
});
test("construction and moves enforce plot limits, capacity, element and a single residence", () => {
  const state = establishedIsland(0);
  for (const [slot, type] of [[0, "wood"], [10, "water"], [2.1, "farm"], [4, "__proto__"]]) {
    assert.equal(Game.build(state, slot, type, 0).ok, false);
  }
  assert.equal(state.gold, 120);
  assert.equal(Game.build(state, 4, "fire", 0).ok, true);
  assert.equal(Game.build(state, 4, "wood", 0).ok, false);
  assert.equal(Game.build(state, 5, "farm", 0).ok, true);
  assert.equal(Game.build(state, 6, "water", 0).ok, false);
  assert.equal(Game.upgradeBuilding(state, 0, 0).ok, false);
  assert.equal(Game.buildingInfo(state, 6, 0), null);
  Game.collectHabitat(state, 0, 0);
  for (const slot of [0, 1, 3, 9]) assert.equal(Game.assignDragon(state, "ember", slot, 7500).ok, false);
  assert.equal(Game.assignDragon(state, "mist", 4, 7500).ok, false);
  assert.equal(Game.assignDragon(state, "ember", 4, 7500).ok, true);
  assert.deepEqual(Game.buildingInfo(state, 0, 22500).residents, []);
  assert.equal(Game.collectHabitat(state, 0, 22500).ok, false);
  assert.equal(Game.collectHabitat(state, 4, 22500).gold, 1);
  assert.equal(Game.assignDragon(state, "ember", 0, 22500).ok, true);
  assert.equal(Game.feed(state, "ember", 30000).ok, true);
  assert.equal(Game.buildingInfo(state, 0, 42000).storedGold, 2);
  assert.equal(Game.assignDragon(state, "ember", null, 42000).ok, true);
  assert.equal(Game.buildingInfo(state, 0, 500000).storedGold, 2);
  assert.equal(Game.buildingInfo(state, 4, 500000).goldPerMinute, 0);
  assert.equal(Game.assignDragon(state, "ember", null, 500000).ok, false);
});

test("habitat upgrades never retroactively increase the production rate or storage cap", () => {
  const state = establishedIsland(0);
  const late = 86400000;
  Game.collectHabitat(state, 1, late);
  Game.collectHabitat(state, 2, late);
  assert.equal(Game.upgradeBuilding(state, 0, late).level, 2);
  assert.equal(Game.buildingInfo(state, 0, late).storedGold, 90);
  assert.equal(Game.buildingInfo(state, 0, late).goldPerMinute, 5);
  assert.equal(Game.upgradeBuilding(state, 0, late + 60000).level, 3);
  assert.equal(Game.buildingInfo(state, 0, late + 60000).storedGold, 95);
  assert.equal(Game.buildingInfo(state, 0, late + 60000).capacity, 2);
  assert.equal(Game.buildingInfo(state, 0, late + 60000).goldCap, 540);
  assert.equal(Game.upgradeBuilding(state, 0, late + 60000).ok, false);
  assert.equal(Game.buildingInfo(state, 0, late + 60000).upgradeCost, 350);
});

test("level six homes collect in the background and level ten survives a fallback restore", () => {
  const state = establishedIsland(0);
  state.gold = 50_000;
  const stock = memoryStorage();
  const hour = 3_600_000;
  for (let level = 2; level <= 5; level++) assert.equal(Game.upgradeBuilding(state, 0, 0).level, level);
  const before = state.gold;
  Game.tick(state, hour);
  assert.equal(state.gold, before);
  assert.equal(Game.buildingInfo(state, 0, hour).capacity, 2);
  assert.equal(Game.upgradeBuilding(state, 0, hour).level, 6);
  const occupied = Game.buildingInfo(state, 0, hour);
  assert.equal(occupied.capacity, 3);
  const wallet = state.gold;
  Game.tick(state, 2 * hour);
  assert.equal(state.gold, wallet + occupied.storedGold + occupied.goldPerHour);
  assert.equal(Game.buildingInfo(state, 0, 2 * hour).storedGold, 0);
  for (let level = 7; level <= 10; level++)
    assert.equal(Game.upgradeBuilding(state, 0, 2 * hour).level, level);
  assert.equal(Game.upgradeBuilding(state, 0, 2 * hour).ok, false);
  assert.ok(Game.save(state, stock).ok);
  const max = Game.buildingInfo(state, 0, 2 * hour);
  const late = 12 * hour;
  const resumed = Game.load(stock, late);
  assert.equal(resumed.gold, state.gold + max.goldPerHour * 8);
  assert.equal(Game.buildingInfo(resumed, 0, late).level, 10);
  assert.ok(Game.save(resumed, stock).ok);
  stock.setItem(Game.SAVE_KEY, 'unreadable');
  assert.deepEqual(Game.load(stock, late), resumed);
});

test("legacy residents remain through reload, and released places obey the new capacity", () => {
  const state = establishedIsland(0);
  const stock = memoryStorage();
  state.version = 18;
  for (const id of ["ember~2", "ember~3"]) state.dragons.push({ id, species: "ember", level: 1 });
  const home = state.buildings.find(building => building.slot === 0);
  home.level = 3;
  home.residents.push("ember~2", "ember~3");
  stock.setItem(Game.SAVE_KEY, JSON.stringify(state));
  const migrated = Game.load(stock, 0);
  assert.ok(Game.save(migrated, stock).ok);
  const reloaded = Game.load(stock, 0);
  assert.deepEqual(Game.buildingInfo(reloaded, 0, 0).residents, ["ember", "ember~2", "ember~3"]);
  assert.ok(Game.assignDragon(reloaded, "ember~3", null, 0).ok);
  assert.equal(Game.assignDragon(reloaded, "ember~3", 0, 0).ok, false);
  assert.equal(Game.buildingInfo(reloaded, 0, 0).capacity, 2);
});

test("farms grow independently, settle offline and use the level paid for at planting", () => {
  const state = establishedIsland(0);
  assert.equal(Game.build(state, 4, "farm", 0).ok, true);
  assert.equal(Game.plant(state, 2, "grain", 0).ok, false);
  assert.equal(Game.plant(state, 3, "toString", 0).ok, false);
  assert.equal(Game.plant(state, 3, "grain", 0).ok, true);
  assert.equal(Game.plant(state, 3, "berry", 0).ok, false);
  assert.equal(Game.plant(state, 4, "berry", 0).ok, true);
  assert.equal(Game.upgradeBuilding(state, 3, 10000).level, 2);
  assert.equal(Game.harvest(state, 3, 29999).ok, false);
  const store = memoryStorage();
  Game.save(state, store);
  const ready = Game.load(store, 30000);
  assert.equal(Game.production(ready, 30000).food, 15);
  assert.equal(Game.buildingInfo(ready, 3, 30000).canHarvest, true);
  assert.equal(Game.harvest(ready, 3, 30000).food, 15);
  assert.equal(Game.harvest(ready, 3, 30000).ok, false);
  assert.equal(Game.buildingInfo(ready, 4, 30000).canHarvest, false);
  assert.equal(Game.plant(ready, 3, "grain", 30000).ok, true);
  assert.equal(Game.buildingInfo(ready, 3, 30000).food, 30);
  assert.equal(Game.harvest(ready, 3, 900000).food, 30);
  assert.equal(Game.harvest(ready, 4, 900000).food, 55);
  assert.equal(Game.harvest(ready, 4, 900000).ok, false);
  assert.equal(Game.production(ready, 900000).food, 0);
});

test("every crop changes stage at the third boundaries and yields only at full progress", () => {
  for (const crop of Object.values(Game.CROPS)) {
    const planted = 123456;
    const state = establishedIsland(planted);
    state.gold = 1000;
    const slot = crop.farmType === "farm" ? 3 : Game.build(state, 4, crop.farmType, planted).building.slot;
    for (let level = 1; level < crop.minLevel; level++) {
      assert.equal(Game.upgradeBuilding(state, slot, planted).ok, true);
    }
    const status = now => {
      const { cropStage, cropProgress, remainingMs, canHarvest } = Game.buildingInfo(state, slot, now);
      return [cropStage, cropProgress, remainingMs, canHarvest];
    };
    assert.deepEqual(status(planted), ["idle", 0, 0, false]);
    assert.equal(Game.plant(state, slot, crop.id, planted).ok, true);
    const duration = Game.cropDuration(crop, crop.minLevel);
    const yieldAmount = crop.food * crop.minLevel;
    for (const [elapsed, stage] of [
      [-1, "sprout"], [0, "sprout"], [duration / 3 - 1, "sprout"],
      [duration / 3, "growing"], [duration * 2 / 3 - 1, "growing"],
      [duration * 2 / 3, "flowering"], [duration - 1, "flowering"],
      [duration, "ready"], [duration + 86400000, "ready"]
    ]) {
      const now = planted + elapsed;
      const age = Math.max(0, Math.min(elapsed, duration));
      assert.deepEqual(status(now), [stage, age / duration, duration - age, stage === "ready"], crop.id);
      assert.equal(Game.production(state, now).food, stage === "ready" ? yieldAmount : 0);
      if (stage !== "ready") assert.equal(Game.harvest(state, slot, now).ok, false);
    }
    const ready = planted + duration;
    assert.equal(Game.harvest(state, slot, ready).food, yieldAmount);
    assert.deepEqual(status(ready), ["idle", 0, 0, false]);
    assert.equal(Game.harvest(state, slot, ready).ok, false);
  }
});

test("older and current offline saves project growth and settle each tapped building once", () => {
  for (const version of [2, 3]) {
    const planted = 250000;
    const state = establishedIsland(planted);
    Game.plant(state, 3, "berry", planted);
    state.version = version;
    if (version === 2) {
      delete state.clockAt;
      for (const building of state.buildings) { delete building.x; delete building.y; }
    }
    const storage = memoryStorage();
    storage.setItem(Game.SAVE_KEY, JSON.stringify(legacyFarmFields(state)));
    const later = planted + Game.CROPS.berry.durationMs * 2 / 3;
    const growing = Game.load(storage, later);
    const info = Game.buildingInfo(growing, 3, planted);
    assert.equal(info.cropStage, "flowering");
    assert.equal(info.remainingMs, Game.CROPS.berry.durationMs / 3);
    assert.equal(Game.harvest(growing, 3, planted).ok, false);
    const nextDay = planted + 86400000;
    const ready = Game.load(storage, nextDay);
    assert.equal(Game.buildingInfo(ready, 3, planted).cropProgress, 1);
    assert.equal(Game.harvest(ready, 3, planted).food, Game.CROPS.berry.food);
    assert.equal(Game.collectHabitat(ready, 0, planted).gold, 90);
    const collected = JSON.stringify(ready);
    for (const tap of [planted, nextDay, nextDay + 1]) {
      assert.equal(Game.harvest(ready, 3, tap).ok, false);
      assert.equal(Game.collectHabitat(ready, 0, tap).ok, false);
    }
    assert.equal(JSON.stringify(ready), collected);
    assert.equal(Game.save(ready, storage).ok, true);
    const reopened = Game.load(storage, planted);
    assert.equal(Game.buildingInfo(reopened, 3, planted).cropStage, "idle");
    assert.equal(Game.harvest(reopened, 3, planted).ok, false);
    assert.equal(Game.collectHabitat(reopened, 0, planted).ok, false);
    assert.equal(reopened.gold, state.gold + 90);
    assert.equal(reopened.food, state.food + Game.CROPS.berry.food);
  }
});

test("mature produce and gold above the wallet limit remain on their original plots", () => {
  const state = establishedIsland(0);
  Game.plant(state, 3, "grain", 0);
  state.gold = 9999998;
  state.food = 9999997;
  assert.equal(Game.collectHabitat(state, 0, 30000).gold, 1);
  assert.equal(Game.collectHabitat(state, 0, 30000).ok, false);
  assert.equal(Game.buildingInfo(state, 0, 30000).storedGold, 7);
  assert.equal(Game.harvest(state, 3, 30000).food, 2);
  assert.equal(Game.harvest(state, 3, 30000).ok, false);
  const storage = memoryStorage();
  Game.save(state, storage);
  const restored = Game.load(storage, 30000);
  assert.equal(Game.buildingInfo(restored, 3, 30000).food, 13);
  Game.feed(restored, "ember", 30000);
  assert.equal(Game.harvest(restored, 3, 30000).food, 13);
});

test("one island tap collects all ready buildings at the same time and leaves other buildings untouched", () => {
  const state = establishedIsland(0);
  state.gold = 400;
  for (const slot of [4, 5, 6]) assert.equal(Game.build(state, slot, "farm", 0).ok, true);
  assert.equal(Game.build(state, 7, "fire", 0).ok, true);
  for (const [slot, crop] of [[3, "grain"], [4, "berry"], [6, "grain"]]) {
    assert.equal(Game.plant(state, slot, crop, 0).ok, true);
  }
  const storage = memoryStorage();
  Game.save(state, storage);
  const away = Game.load(storage, 29999);
  const untouched = away.buildings.filter(b => [4, 5, 7].includes(b.slot));
  const before = JSON.stringify(untouched);
  const result = Game.collectAll(away, 30000);
  assert.equal(result.ok, true);
  assert.equal(result.gold, 24);
  assert.equal(result.food, 30);
  assert.equal(away.gold, state.gold + result.gold);
  assert.equal(away.food, state.food + result.food);
  assert.equal(JSON.stringify(untouched), before);
  assert.equal(Game.production(away, 30000).food, 0);
  const after = JSON.stringify(away);
  assert.equal(Game.collectAll(away, 30001).ok, false);
  assert.equal(Game.collectAll(away, 0).ok, false);
  assert.equal(JSON.stringify(away), after);
});

test("bulk collection fills each wallet independently and preserves overflow on its source building", () => {
  const state = establishedIsland(0);
  Game.build(state, 4, "farm", 0);
  for (const slot of [3, 4]) Game.plant(state, slot, "grain", 0);
  const max = 9999999;
  state.gold = max - 10;
  state.food = max - 17;
  const first = Game.collectAll(state, 30000);
  assert.equal(first.ok, true);
  assert.equal(first.gold, 10);
  assert.equal(first.food, 17);
  assert.equal(state.gold, max);
  assert.equal(state.food, max);
  const snapshot = JSON.stringify(state);
  assert.equal(Game.collectAll(state, 30000).ok, false);
  assert.equal(JSON.stringify(state), snapshot);
  assert.deepEqual([0, 1, 2].map(slot => Game.buildingInfo(state, slot, 30000).storedGold), [0, 6, 8]);
  assert.equal(Game.buildingInfo(state, 3, 30000).cropStage, "idle");
  assert.equal(Game.buildingInfo(state, 4, 30000).food, 13);
  const storage = memoryStorage();
  Game.save(state, storage);
  const restored = Game.load(storage, 0);
  Game.feed(restored, "ember", 0);
  const foodOnly = Game.collectAll(restored, 0);
  assert.equal(foodOnly.gold, 0);
  assert.equal(foodOnly.food, 13);
  Game.upgradeBuilding(restored, 3, 0);
  const goldOnly = Game.collectAll(restored, 0);
  assert.equal(goldOnly.gold, 14);
  assert.equal(goldOnly.food, 0);
  assert.deepEqual(Game.production(restored, 0), { gold: 0, food: 0 });
});

test("v1 migration preserves the campaign, team, egg and uncollected offline earnings once", () => {
  const old = {
    version: 1, gold: 9, food: 22, cleared: 3, stock: { gold: 7, food: 2 }, producedAt: 1000,
    dragons: [...Game.STARTERS, "mist"].map((id, i) => ({ id, species: id, level: i + 1 })), team: ["mist", "tide"],
    egg: { species: "amber", parents: ["grove", "ember"], startedAt: 5000, readyAt: 65000 }
  };
  const store = memoryStorage();
  store.setItem(Game.SAVE_KEY, JSON.stringify(old));
  const now = 32000;
  const state = Game.load(store, now);
  assert.equal(state.version, Game.create(now).version);
  assert.deepEqual(state.dragons, old.dragons.map((dragon, i) => ({
    ...dragon, ...i < 3 && { settledOnce: true }, level: [1, 6, 7, 11][i]
  })));
  assert.deepEqual(state.team, old.team);
  assert.deepEqual(hatchery(state).eggs[0], old.egg);
  assert.equal(state.cleared, 8);
  assert.deepEqual(state.expeditionWins, [0, 3, 7]);
  assert.equal(state.gold, 9 + 7 + 2 * 4);
  assert.equal(state.food, 22 + 2 + 2 * 3);
  assert.deepEqual(Game.production(state, now), { gold: 0, food: 0 });
  assert.deepEqual(state.buildings.flatMap(b => b.residents || []), Game.STARTERS);
  Game.save(state, store);
  assert.deepEqual(Game.load(store, now), state);
});

test("placement snaps in single units and rejects unavailable ground without charging", () => {
  const state = establishedIsland(0);
  const before = JSON.stringify(state);
  for (const [x, y] of [
    [0, 0], [50, 95], [45, 85], [13, 45], [76, 31], [90, 94], [84.6, 82.8],
    [13, 65], [88, 51], [51.5, 51], [28, 45], [30, 47], [-20, 40], [1000, 4000], [null, undefined], [NaN, Infinity]
  ]) {
    assert.equal(Game.placementCheck(state, "farm", x, y).ok, false);
    assert.equal(Game.buildAt(state, "farm", x, y, 123).ok, false);
  }
  assert.equal(Game.buildAt(state, "toString", 42, 33, 123).ok, false);
  assert.equal(JSON.stringify(state), before);
  const preview = Game.placementCheck(state, "farm", 42.71, 35.2);
  assert.deepEqual([preview.ok, preview.x, preview.y], [true, 43, 35]);
  const result = Game.buildAt(state, "farm", 42.71, 35.2, 123);
  assert.deepEqual([result.building.slot, result.building.x, result.building.y], [4, preview.x, preview.y]);
  assert.equal(state.gold, 120 - Game.BUILDINGS.farm.cost);
  assert.equal(Game.buildAt(state, "water", 42.71, 35.2, 123).ok, false);
  assert.equal(Game.placementCheck(state, "farm", 43, 35, 4).ok, true);
});

test("buildings can share a former grid cell when their foundations do not overlap", () => {
  const state = Game.create(0), storage = memoryStorage();
  state.tutorial = null;
  assert.equal(Game.buildAt(state, "farm", 39, 34, 0).ok, true);
  const gold = state.gold;
  assert.equal(Game.buildAt(state, "farm", 47, 37, 0).ok, false);
  assert.equal(state.gold, gold);
  assert.equal(Game.buildAt(state, "farm", 48, 38, 0).ok, true);
  Game.save(state, storage);
  assert.deepEqual(Game.load(storage, 0), state);
});

test("moving homes and planted farms preserves residents, production fractions, crop deadline and wallet", () => {
  const state = establishedIsland(0);
  Game.upgradeBuilding(state, 0, 6500);
  Game.feed(state, "ember", 11000);
  Game.plant(state, 3, "berry", 12000);
  const farm = state.buildings[3];
  const home = state.buildings[0];
  const originalCrop = { ...farm.plots[0].crop };
  const { legacyPosition, ...originalHome } = home;
  const originalWallet = [state.gold, state.food];
  const income = Game.buildingInfo(state, 0, 18000);
  const beforeFailure = JSON.stringify(state);
  assert.equal(Game.moveBuilding(state, 0, farm.x, farm.y, 19000).ok, false);
  assert.equal(Game.moveBuilding(state, 50, 42.5, 35, 19000).ok, false);
  assert.equal(JSON.stringify(state), beforeFailure);
  assert.equal(Game.moveBuilding(state, 0, 42.71, 35.2, 18000).building, home);
  assert.deepEqual(home, { ...originalHome, x: 43, y: 35 });
  assert.deepEqual(Game.buildingInfo(state, 0, 18000), { ...income, x: 43, y: 35, legacyPosition: undefined });
  assert.equal(Game.moveBuilding(state, 3, originalHome.x, originalHome.y, 19000).ok, true);
  assert.deepEqual(farm.plots[0].crop, originalCrop);
  assert.deepEqual([state.gold, state.food], originalWallet);
  assert.equal(Game.placementCheck(state, "water", 68, 62).ok, true);
  const store = memoryStorage();
  Game.save(state, store);
  const loaded = Game.load(store, 20000);
  assert.deepEqual(loaded.buildings[3], farm);
  assert.equal(Game.collectHabitat(loaded, 0, 60000).gold, Game.buildingInfo(state, 0, 60000).storedGold);
  assert.equal(Game.harvest(loaded, 3, originalCrop.readyAt - 1).ok, false);
  assert.equal(Game.harvest(loaded, 3, originalCrop.readyAt).food, 55);
});

test("v2 migration preserves all ten old buildings and recovers an invalid grid layout from backup", () => {
  const old = establishedIsland(0);
  old.gold = 1300;
  for (let slot = 4; slot < 10; slot++) assert.equal(Game.build(old, slot, "fire", 0).ok, true);
  Game.upgradeBuilding(old, 4, 5000);
  Game.assignDragon(old, "ember", 4, 8000);
  Game.plant(old, 3, "berry", 12000);
  old.version = 2;
  for (const b of old.buildings) { delete b.x; delete b.y; }
  const store = memoryStorage();
  store.setItem(Game.SAVE_KEY, JSON.stringify(legacyFarmFields(old)));
  const migrated = Game.load(store, 15000);
  assert.equal(migrated.version, Game.create(15000).version);
  const points = migrated.buildings.filter(b => b.kind !== "facility").map(b => [b.x, b.y]);
  assert.equal(points.length, 10);
  assert.equal(new Set(points.map(String)).size, 10);
  assert.deepEqual(migrated.buildings[4].residents, ["ember"]);
  assert.equal(migrated.buildings[4].level, 2);
  assert.deepEqual(migrated.buildings[3].plots[0].crop, old.buildings[3].plots[0].crop);
  const [empty, destination] = Game.constructionCells(migrated, "fire");
  const more = Game.buildAt(migrated, "fire", empty.x, empty.y, 16000);
  assert.equal(more.building.slot, 12);
  assert.equal(Game.moveBuilding(migrated, more.building.slot, destination.x, destination.y, 18000).ok, true);
  Game.save(migrated, store);
  const loaded = Game.load(store, 18000);
  assert.deepEqual(loaded.buildings.filter(b => b.kind !== "facility").map(b => [b.x,b.y]), [...points, [destination.x,destination.y]]);
  const broken = JSON.parse(store.getItem(Game.SAVE_KEY));
  Object.assign(broken.buildings[3], { x: broken.buildings[0].x, y: broken.buildings[0].y });
  store.setItem(Game.SAVE_KEY, JSON.stringify(broken));
  const recovered = Game.load(store, 18000);
  assert.deepEqual(recovered.buildings.filter(b => b.kind !== "facility").map(b => [b.x, b.y]), points);
  assert.deepEqual(recovered.buildings[3].plots[0].crop, old.buildings[3].plots[0].crop);
});

test("clock rollback across process restart never repeats gold or shortens farming and breeding", () => {
  const state = establishedIsland(0);
  breedingAge(state, "ember", "tide");
  const last = 60000;
  assert.equal(Game.collectHabitat(state, 0, last).gold, 15);
  Game.plant(state, 3, "grain", last);
  Game.breed(state, "ember", "tide", last);
  const store = memoryStorage();
  Game.save(state, store);
  const back = Game.load(store, 0);
  assert.equal(Game.buildingInfo(back, 0, last).storedGold, 0);
  assert.equal(Game.collectHabitat(back, 0, last).ok, false);
  assert.equal(breedingDen(back).breeding.readyAt, 90000);
  assert.equal(Game.transferEgg(back, 89999).ok, false);
  assert.equal(Game.harvest(back, 3, 89999).ok, false);
  assert.equal(Game.harvest(back, 3, 90000).food, 15);
  assert.equal(Game.transferEgg(back, 90000).ok, true);
  assert.equal(hatchery(back).eggs[0].readyAt, 150000);
  assert.equal(Game.collectHabitat(back, 0, 90000).gold, 4);
  // Actions while the wall clock is still behind use the same island clock.
  Game.build(back, 4, "fire", 0);
  Game.assignDragon(back, "ember", 4, 0);
  Game.plant(back, 3, "grain", 0);
  assert.equal(Game.buildingInfo(back, 3, 0).readyAt, 120000);
  assert.equal(Game.collectHabitat(back, 4, 90000).ok, false);
  assert.equal(Game.collectHabitat(back, 4, 105000).gold, 2);
  assert.equal(Game.harvest(back, 3, 120000).food, 15);
  buildHabitat(back, "home-steam", 120000);
  assert.equal(Game.hatch(back, 149999).ok, false);
  assert.equal(Game.hatch(back, 150000).ok, true);
});

test("island expansions unlock new ground in order and retain relocated and new buildings", () => {
  const state = establishedIsland(0), storage = memoryStorage();
  const [meadow,cove] = Game.TERRITORIES;
  const initial = JSON.stringify(state);
  assert.equal(Game.expandIsland(state, "cove", 42).ok, false);
  assert.equal(Game.moveBuilding(state, 3, meadow.x, meadow.y, 42).ok, false);
  assert.equal(JSON.stringify(state), initial);
  assert.equal(Game.expandIsland(state, "meadow", 42).ok, true);
  assert.equal(state.gold, 20);
  assert.equal(Game.expandIsland(state, "meadow", 43).ok, false);
  assert.equal(Game.expandIsland(state, "cove", 43).ok, false);
  assert.equal(Game.plant(state, 3, "grain", 44).ok, true);
  assert.equal(Game.moveBuilding(state, 3, meadow.x, meadow.y + 5, 45).ok, true);
  assert.equal(Game.placementCheck(state, "fire", meadow.x, meadow.y + 5).ok, false);
  assert.equal(Game.placementCheck(state, "fire", 101, 67).ok, false);
  assert.equal(Game.placementCheck(state, "fire", cove.x, cove.y).ok, false);
  Game.collectAll(state, 86400000);
  assert.equal(Game.expandIsland(state, "cove", 86400000).ok, true);
  assert.equal(Game.buildAt(state, "fire", cove.x, cove.y + 5, 86400000).ok, true);
  assert.equal(Game.assignDragon(state, "ember", 4, 86400000).ok, true);
  assert.equal(Game.plant(state, 3, "berry", 86400000).ok, true);
  Game.save(state, storage);
  const loaded = Game.load(storage, 86400000);
  assert.deepEqual(loaded, state);
  assert.equal(Game.expandIsland(loaded, "cove", 86400001).ok, false);
  assert.equal(Game.harvest(loaded, 3, 86400000 + Game.CROPS.berry.durationMs).food, 55);
});

test("purchased islands have a landing and independently clearable construction ground", () => {
  const state = establishedIsland(0), storage = memoryStorage();
  const [west, east] = Game.TERRITORIES;
  assert.ok(west.x < 0 && east.x > 100);
  assert.equal(Game.clearPlot(state, west.plots[0].id, 5).ok, false);
  state.gold = west.cost;
  assert.ok(Game.expandIsland(state, west.id, 10).ok);
  const before = JSON.stringify(state);
  assert.equal(Game.clearPlot(state, west.plots[0].id, 20).ok, false);
  assert.equal(Game.clearPlot(state, east.plots[0].id, 20).ok, false);
  assert.equal(Game.clearPlot(state, "absent", 20).ok, false);
  assert.equal(JSON.stringify(state), before);
  state.gold = 1000;
  assert.ok(Game.expandIsland(state, east.id, 20).ok);
  for (const island of [west, east]) {
    assert.ok(Game.placementCheck(state, "wood", island.x, island.y + 5).ok);
    for (const plot of [...island.plots].reverse()) {
      assert.equal(Game.buildAt(state, "farm", plot.x, plot.y, 25).ok, false);
      assert.equal(Game.moveBuilding(state, 3, plot.x, plot.y, 25).ok, false);
      const costBefore = state.gold;
      assert.ok(Game.clearPlot(state, plot.id, 30).ok);
      assert.ok(Game.placementCheck(state, "farm", plot.x, plot.y).ok);
      assert.equal(Game.clearPlot(state, plot.id, 50).ok, false);
      assert.equal(state.gold, costBefore - plot.cost);
      Game.save(state, storage);
      const resumed = Game.load(storage, 30);
      assert.equal(resumed.gold, state.gold);
      assert.deepEqual(resumed.clearedPlots, state.clearedPlots);
      for (const other of island.plots) {
        assert.equal(Game.placementCheck(resumed, "farm", other.x, other.y).ok, resumed.clearedPlots.includes(other.id));
      }
    }
  }
  const plot = west.plots[0];
  assert.ok(Game.buildAt(state, "wood", plot.x, plot.y, 30).ok);
  Game.tick(state, 30);
  Game.save(state, storage);
  assert.deepEqual(Game.load(storage, 30), state);
});

test("each fully cleared island offers at least most of the building space of the starting island", () => {
  const state = establishedIsland(0);
  state.buildings = [];
  state.gold = Game.TERRITORIES.reduce((sum, island) =>
    sum + island.cost + island.plots.reduce((cost, plot) => cost + plot.cost, 0), 0);
  function available({ x: centerX, y: centerY, width, height }) {
    let count = 0;
    for (let x = centerX - width / 2; x <= centerX + width / 2; x += 2) {
      for (let y = centerY - height / 2; y <= centerY + height / 2; y += 2) {
        if (Game.placementCheck(state, "farm", x, y).ok) count++;
      }
    }
    return count;
  }
  const home = available({ x: 50, y: 50, width: 100, height: 100 });
  for (const island of Game.TERRITORIES) {
    assert.ok(Game.expandIsland(state, island.id).ok);
    const landing = available(island);
    for (const plot of island.plots) assert.ok(Game.clearPlot(state, plot.id).ok);
    const cleared = available(island);
    assert.ok(landing > 0 && landing < cleared, island.name);
    assert.ok(cleared >= landing * 1.3, island.name);
    assert.ok(cleared >= home * 0.8);
  }
});

test("v6 terrace buildings and paid land survive migration from either save slot", () => {
  const old = establishedIsland(0), storage = memoryStorage();
  old.version = 6;
  delete old.clearedPlots;
  old.territories = 2;
  old.gold = 387;
  Game.plant(old, 3, "grain", 0);
  Object.assign(old.buildings[0], { x: 121, y: 54 });
  Object.assign(old.buildings[1], { x: 136, y: 55 });
  Object.assign(old.buildings[3], { x: 180, y: 49 });
  storage.setItem(Game.SAVE_KEY, JSON.stringify(legacyFarmFields(old)));
  const migrated = Game.load(storage, 0);
  const [west, east] = Game.TERRITORIES;
  const positions = [[west.x - 7, west.y - 1], [west.x + 8, west.y], [47, 63], [east.x, east.y]];
  assert.equal(migrated.version, Game.create(0).version);
  assert.equal(migrated.gold, old.gold);
  assert.equal(migrated.territories, 2);
  assert.deepEqual(migrated.clearedPlots, [west, east].flatMap(island => island.plots.map(p => p.id)));
  assert.deepEqual(migrated.buildings.filter(b => b.kind !== "facility"), old.buildings.filter(b => b.kind !== "facility").map((b, i) => ({ ...b, x: positions[i][0], y: positions[i][1] })));
  Game.save(migrated, storage);
  assert.deepEqual(Game.load(storage, 0), migrated);
  storage.setItem(Game.SAVE_KEY, "{");
  assert.deepEqual(Game.load(storage, 0), migrated);

  old.territories = 1;
  Object.assign(old.buildings[3], { x: 68, y: 62 });
  storage.setItem(Game.SAVE_KEY, JSON.stringify(old));
  const firstIsland = Game.load(storage, 0);
  assert.deepEqual(firstIsland.clearedPlots, west.plots.map(p => p.id));
  assert.equal(Game.expandIsland(firstIsland, east.id, 1).ok, false);
  firstIsland.xp = Game.xpForLevel(7);
  assert.ok(Game.expandIsland(firstIsland, east.id, 1).ok);
  assert.equal(Game.placementCheck(firstIsland, "farm", east.plots[0].x, east.plots[0].y).ok, false);
});

test("demolition refunds paid construction and upgrades, collects stored gold and preserves dragons and earned XP", () => {
  const state = Game.create(0), storage = memoryStorage();
  state.tutorial = null;
  state.xp = 160;
  state.gold = 500;
  state.dragons = [{ id: "ember", species: "ember", level: 1 }];
  const { building } = Game.buildAt(state, "fire", 36, 46, 0);
  assert.ok(Game.assignDragon(state, "ember", building.slot, 0).ok);
  assert.ok(Game.upgradeBuilding(state, building.slot, 0).ok);
  assert.ok(Game.upgradeBuilding(state, building.slot, 0).ok);
  assert.equal(state.gold, 245);
  assert.equal(state.xp, 178);
  Game.save(state, storage);

  const before = Game.load(storage, 60000);
  const result = Game.demolishBuilding(before, building.slot, 60000);
  assert.equal(result.refund, 204);
  assert.equal(result.storedGold, 6);
  assert.equal(before.gold, 455);
  assert.equal(before.dragons.length, 1);
  assert.equal(before.buildings.length, 0);
  assert.equal(Game.demolishBuilding(before, building.slot, 60000).ok, false);
  Game.save(before, storage);
  const restored = Game.load(storage, 60000);
  assert.ok(Game.buildAt(restored, "fire", 36, 46, 60000).ok);
  assert.ok(Game.upgradeBuilding(restored, building.slot, 60000).ok);
  assert.ok(Game.upgradeBuilding(restored, building.slot, 60000).ok);
  assert.equal(Game.assignDragon(restored, "ember", building.slot, 60000).xp, 0);
  assert.equal(restored.xp, 178);
});

test("a legacy incubating egg retains its deadline while the den can prepare a second egg", () => {
  const old = establishedIsland(1000), storage = memoryStorage();
  old.version = 3; delete old.breeding; delete old.territories;
  old.egg = { species: "mist", parents: ["ember", "tide"], startedAt: 1000, readyAt: 61000 };
  storage.setItem(Game.SAVE_KEY, JSON.stringify(old));
  const state = Game.load(storage, 10001);
  assert.deepEqual(hatchery(state).eggs[0], old.egg);
  state.xp = Game.xpForLevel(6);
  state.gold = 300;
  state.food = 60;
  const home = buildHabitat(state, "home-steam", 10001);
  const secondHome = buildHabitat(state, "home-steam", 10001);
  breedingAge(state, "ember", "tide");
  assert.equal(Game.breed(state, "tide", "ember", 10001).ok, true);
  assert.equal(Game.breed(state, "tide", "grove", 10001).ok, false);
  assert.equal(Game.transferEgg(state, 40001).ok, false);
  Game.save(state, storage);
  const later = Game.load(storage, 62000);
  assert.deepEqual(breedingDen(later).breeding, breedingDen(state).breeding);
  assert.deepEqual(hatchery(later).eggs[0], old.egg);
  assert.equal(Game.hatch(later, 62000).dragon.species, "mist");
  assert.ok(Game.assignDragon(later, "mist", home.slot, 62000).ok);
  assert.equal(Game.transferEgg(later, 62000).ok, true);
  assert.equal(Game.transferEgg(later, 62000).ok, false);
  assert.equal(later.food, 30);
  assert.equal(Game.hatch(later, 121999).ok, false);
  assert.deepEqual(Game.hatch(later, 122000).dragon, { id: "mist~2", species: "mist", level: 1 });
  assert.ok(Game.assignDragon(later, "mist~2", secondHome.slot, 122000).ok);
  assert.deepEqual(Game.buildingInfo(later, home.slot).residents, ["mist"]);
  assert.deepEqual(Game.buildingInfo(later, secondHome.slot).residents, ["mist~2"]);
});

test("backup recovery with a rolled-back clock preserves the snapshot's settled gold and crop deadline", () => {
  const state = establishedIsland(0);
  Game.collectHabitat(state, 1, 120000);
  Game.plant(state, 3, "berry", 120000);
  const wallet = state.gold;
  const store = memoryStorage();
  Game.save(state, store);
  Game.feed(state, "tide", 130000);
  Game.save(state, store);
  store.setItem(Game.SAVE_KEY, "{");
  const backup = Game.load(store, 0);
  assert.equal(backup.gold, wallet);
  assert.equal(Game.collectHabitat(backup, 1, 120000).ok, false);
  assert.equal(Game.buildingInfo(backup, 3, 0).readyAt, 420000);
  Game.save(backup, store);
  const again = Game.load(store, 120000);
  assert.equal(Game.harvest(again, 3, 419999).ok, false);
  assert.equal(Game.harvest(again, 3, 420000).food, 55);
  assert.equal(Game.harvest(again, 3, 420000).ok, false);
});

test("feeding checks currency, ownership and level limit before charging", () => {
  const state = establishedIsland(0);
  const before = state.food;
  const cost = Game.feedCost(state, "ember");
  assert.equal(Game.feed(state, "ember").level, 2);
  assert.equal(state.food, before - cost);
  state.food = 0;
  assert.equal(Game.feed(state, "tide").ok, false);
  assert.equal(Game.feed(state, "aurora").ok, false);
  for (const foodId of ["fire-baby", "fire-young", "fire-adult"]) Game.addFood(state, foodId, 6000);
  for (let level = 2; level < Game.MAX_LEVEL; level++) {
    if (level === 20 || level === 30) assert.equal(Game.strengthen(state, "ember").level, level);
    const advance = level === 5 || level === 10 ? Game.evolve : Game.feed;
    assert.equal(advance(state, "ember").level, level + 1);
  }
  assert.equal(state.dragons[0].level, Game.MAX_LEVEL);
  assert.equal(Game.strengthen(state, "ember").ok, false);
  assert.equal(Game.feedCost(state, "ember"), 0);
  const full = JSON.stringify(state);
  assert.equal(Game.feed(state, "ember").ok, false);
  assert.equal(Game.evolve(state, "ember").ok, false);
  assert.equal(JSON.stringify(state), full);
});

test("a battle replay accounts for every hit, persists rewards and unlocks only the next stage", () => {
  const state = establishedIsland(0);
  assert.equal(Game.battle(state, 1).ok, false);
  const result = Game.battle(state, 0, seeded(42));
  assert.equal(result.win, true);
  const hp = Object.fromEntries([...result.allies, ...result.enemies].map(f => [f.id, f.hp]));
  for (const hit of result.events) {
    assert.ok(hp[hit.attacker] > 0 && hp[hit.target] > 0);
    assert.equal(hp[hit.target] - hit.damage, hit.hpAfter);
    hp[hit.target] = hit.hpAfter;
  }
  assert.ok(result.enemies.every(e => hp[e.id] === 0));
  assert.equal(state.cleared, 1);
  assert.equal(state.gold, 120 + Game.STAGES[0].reward.gold);
  assert.ok(result.reward.foodId);
  assert.ok(state.team.some(id => Game.feedingOptions(state, id).some(food => food.id === result.reward.foodId && food.element)));
  assert.equal(Game.foodAmount(state, result.reward.foodId), Game.STAGES[0].reward.food);
  assert.equal(result.reward.boostHours, 1);
  assert.equal(state.boosts[1], 1);
  const store = memoryStorage();
  Game.save(state, store);
  const restored = Game.load(store, 0);
  assert.deepEqual(restored, state);
  const repeat = Game.battle(restored, 0, () => 0.5);
  assert.equal(repeat.firstClear, false);
  assert.equal(repeat.reward.food, Math.floor(Game.STAGES[0].reward.food * 0.4));
  assert.equal(repeat.reward.boostHours, 0);
  assert.equal(restored.boosts[1], 1);
  const luckyRepeat = Game.battle(restored, 0, () => 0.01);
  assert.equal(luckyRepeat.reward.boostHours, 1);
  assert.equal(restored.boosts[1], 2);
  assert.equal(restored.cleared, 1);
});

test("losing a stage grants nothing and a trained starter team can finish the campaign", () => {
  const state = establishedIsland(0);
  state.cleared = Game.STAGES.length - 1;
  Game.setTeam(state, ["ember"]);
  const before = JSON.stringify(state);
  assert.equal(Game.battle(state, state.cleared, seeded(1)).win, false);
  assert.equal(JSON.stringify(state), before);
  state.cleared = 0;
  let now = 0;
  for (const [index, dragon] of state.dragons.entries()) {
    now += 86400000;
    Game.collectAll(state, now);
    const babyFood = Game.feedingOptions(state, dragon.id).find(food => food.element);
    const slot = 4 + index;
    assert.ok(Game.build(state, slot, Game.CROPS[babyFood.id].farmType, now).ok);
    for (const [age, target] of [["baby", 6], ["young", 11], ["adult", 40]]) {
      if (age !== "baby") assert.ok(Game.upgradeBuilding(state, slot, now).ok);
      while (dragon.level < target) {
        const food = Game.feedingOptions(state, dragon.id).find(food => food.element);
        assert.equal(food.age, age);
        const { action, cost } = Game.growthInfo(state, dragon.id);
        if (food.amount < cost) {
          const planted = Game.plant(state, slot, food.id, now);
          assert.ok(planted.ok, planted.message);
          now = planted.crop.readyAt;
          assert.ok(Game.collectAll(state, now).food);
        } else {
          const progress = Game[action](state, dragon.id, now, food.id);
          assert.ok(progress.ok, progress.message);
        }
      }
    }
    assert.equal(dragon.level, 40);
    state.gold += 780;
    state.starMaterials += 6;
    for (let i = 0; i < 4; i++) assert.ok(Game.upgradeStar(state, dragon.id).ok);
  }
  Game.setTeam(state, Game.STARTERS);
  for (const stage of Game.STAGES) {
    let result;
    for (let attempt = 0; attempt < 12 && !result?.win; attempt++)
      result = Game.battle(state, stage.id, seeded(42 + Math.imul(attempt, 0x9e3779b1)));
    assert.ok(result.win, stage.name);
    assert.equal(result.reward.boostHours, stage.reward.boostHours);
    assert.equal(Game.CROPS[result.reward.foodId].age, "adult");
  }
  assert.equal(state.cleared, Game.STAGES.length);
});

test("invalid saves recover from a backup, normalize a damaged roster and handle write errors", () => {
  const storage = memoryStorage();
  const state = establishedIsland(1000);
  Game.save(state, storage);
  Game.feed(state, "tide");
  Game.save(state, storage);
  storage.setItem(Game.SAVE_KEY, "{");
  assert.deepEqual(Game.load(storage, 1000), establishedIsland(1000));
  const damaged = { ...state, version: 8, cleared: -10, egg: { species: "__proto__", parents: ["ember", "tide"] },
    dragons: [{ species: "toString" }, { species: "mist", level: 99 }], team: ["bogus", "mist", "mist"] };
  storage.setItem(Game.SAVE_KEY, JSON.stringify(damaged));
  const recovered = Game.load(storage, 1000);
  assert.deepEqual(recovered.team, ["mist"]);
  assert.deepEqual(recovered.dragons.map(d => d.id), ["mist", ...Game.STARTERS]);
  assert.equal(recovered.dragons[0].level, 30);
  assert.equal(hatchery(recovered).eggs[0], null);
  assert.equal(Game.save(state, { getItem() { throw Error("unavailable"); } }).ok, false);
});
