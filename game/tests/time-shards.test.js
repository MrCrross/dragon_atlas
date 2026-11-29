// @vitest-environment node
import {test} from "vitest";
import assert from "node:assert/strict";
import {game as game} from "../src/entities/game";
import {shards} from "../src/entities/game";
import { breedingAge, breedingDen, buildHabitat, establishedIsland, hatchery } from './established-island';

const start = 1700000000000;
const hour = 3600000;
const longEgg = Object.keys(game.SPECIES).find(id => game.hatchDuration(id) > 42 * hour);

test("Set costs twelve hours of base income rounded up, and incubation retains a full day", () => {
  const state = establishedIsland(start);
  const id = "dml-2188";
  state.gold = 180;
  assert.equal(game.buyCatalogEgg(state, id, start).ok, false);
  assert.equal(game.catalogEggCost(id), 12150);
  state.gold = game.catalogEggCost(id);
  assert.ok(game.buyCatalogEgg(state, id, start).ok);
  assert.equal(hatchery(state).eggs[0].earliestReadyAt, start + 24 * hour);
});

function storage() {
  const values = new Map();
  return {getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)};
}

test("legacy crystals migrate to 4h once and save alongside all other durations", () => {
  const store = storage();
  const legacy = establishedIsland(start);
  delete legacy.boosts;
  legacy.version = 5;
  legacy.crystals = 3;
  legacy.timeCrystals = 50;
  store.setItem(game.SAVE_KEY, JSON.stringify(legacy));
  const state = game.load(store, start);
  assert.equal(state.timeCrystals, 0);
  assert.deepEqual(state.boosts, {1: 0, 4: 3, 12: 0, 24: 0});
  for (const duration of shards.HOURS) assert.equal(shards.grant(state, duration), 1);
  assert.equal(game.save(state, store).ok, true);
  assert.deepEqual(game.load(store, start).boosts, {1: 1, 4: 4, 12: 1, 24: 1});
  assert.equal(game.load(store, start).timeCrystals, 0);
  assert.deepEqual(shards.restoreStock({crystals: 55, boosts: {1: Infinity, 4: -5, 12: 2.2, 24: 1e15}}),
    {1: 0, 4: 0, 12: 2, 24: shards.MAX_CRYSTALS});
});

test("rare time crystals are bought with gold or common food and persist independently of timed boosts", () => {
  const state = establishedIsland(start);
  const store = storage();
  assert.equal(state.timeCrystals, 0);
  delete state.timeCrystals;
  store.setItem(game.SAVE_KEY, JSON.stringify(state));
  assert.equal(game.load(store, start).timeCrystals, 0);
  state.timeCrystals = 0;
  state.boosts[4] = 3;
  state.foodStock = {"fire-baby": 10000};
  assert.deepEqual(shards.CRYSTAL_PRICE, {gold: 2400, food: 3600});
  assert.deepEqual(shards.PRICES, {1: {gold: 40, food: 60}, 4: {gold: 140, food: 210}, 12: {gold: 360, food: 540}, 24: {gold: 600, food: 900}});
  for (const currency of ["gold", "food"]) {
    const initialCount = state.timeCrystals;
    state[currency] = shards.CRYSTAL_PRICE[currency] - 1;
    assert.equal(shards.buy(state, "crystal", currency).ok, false);
    assert.equal(state[currency], shards.CRYSTAL_PRICE[currency] - 1);
    assert.equal(state.timeCrystals, initialCount);
    state[currency]++;
    assert.equal(shards.buy(state, "crystal", currency).ok, true);
    assert.equal(state[currency], 0);
    assert.equal(state.timeCrystals, initialCount + 1);
  }
  assert.deepEqual(state.foodStock, {"fire-baby": 10000});
  assert.equal(game.save(state, store).ok, true);
  const loaded = game.load(store, start);
  assert.equal(loaded.timeCrystals, 2);
  assert.deepEqual(loaded.boosts, {1: 0, 4: 3, 12: 0, 24: 0});
  state.timeCrystals = shards.MAX_CRYSTALS;
  state.gold = shards.CRYSTAL_PRICE.gold;
  assert.equal(shards.buy(state, "crystal", "gold").ok, false);
  assert.equal(state.gold, shards.CRYSTAL_PRICE.gold);
});

test("one rare crystal skips available time for the selected process and preserves mandatory incubation", () => {
  const state = establishedIsland(start);
  const store = storage();
  state.boosts[4] = 2;
  state.gold += game.catalogEggCost(longEgg);
  assert.ok(game.buyCatalogEgg(state, longEgg, start).ok);
  breedingAge(state, "ember", "grove");
  assert.ok(game.breed(state, "ember", "grove", start).ok);
  assert.ok(game.plant(state, 3, "grain", start).ok);
  const processes = [["egg", null], ["breeding", null], ["farm", 3], ["habitat", 0]];
  const times = () => processes.map(([kind, slot]) => shards.quote(game, state, kind, slot, start).remainingMs);
  const deadlines = times();
  assert.ok(deadlines[0] > 42 * hour);
  const earliest = hatchery(state).eggs[0].earliestReadyAt;
  const minimum = earliest - start;
  assert.equal(shards.accelerate(game, state, "egg", null, "crystal", start).ok, false);
  state.timeCrystals = processes.length;
  for (const [index, [kind, slot]] of processes.entries()) {
    const result = shards.accelerate(game, state, kind, slot, "crystal", start);
    const remaining = index === 0 ? minimum : 0;
    assert.equal(result.skipped, deadlines[index] - remaining);
    assert.deepEqual(result.used, {crystal: 1});
    deadlines[index] = remaining;
    assert.deepEqual(times(), deadlines);
    assert.equal(shards.accelerate(game, state, kind, slot, "crystal", start).ok, false);
    assert.equal(state.timeCrystals, processes.length - index - 1);
    assert.equal(state.boosts[4], 2);
  }
  assert.ok(game.save(state, store).ok);
  const loaded = game.load(store, start);
  assert.equal(loaded.timeCrystals, 0);
  assert.equal(game.hatch(loaded, earliest - 1).ok, false);
  assert.ok(game.harvest(loaded, 3, start).ok);
  assert.ok(game.collectHabitat(loaded, 0, start).ok);
  game.assignDragon(loaded, "tide", null, start);
  game.assignDragon(loaded, "grove", null, start);
  assert.ok(game.hatch(loaded, earliest).ok);
  assert.ok(game.sellDragon(loaded, longEgg, earliest).ok);
  assert.ok(game.transferEgg(loaded, earliest).ok);
  assert.equal(loaded.boosts[4], 2);
});

test("timed boosts and crystals shorten only the selected dragon's awakening and its unlocked diet survives reload", () => {
  const state = establishedIsland(start);
  const species = "dml-5250";
  const dragons = [species, species + "~2"].map(id => ({ id, species, level: 20 }));
  state.dragons.push(...dragons);
  state.gold = 3000;
  const home = buildHabitat(state, "home-legend", start);
  assert.ok(game.upgradeBuilding(state, home.slot, start).ok);
  assert.ok(game.upgradeBuilding(state, home.slot, start).ok);
  for (const dragon of dragons) {
    assert.ok(game.assignDragon(state, dragon.id, home.slot, start).ok);
    assert.ok(game.startAwakening(state, dragon.id, start).ok);
  }
  const [first, second] = dragons;
  const due = first.awakeningReadyAt;
  shards.grant(state, 4);
  assert.equal(shards.accelerate(game, state, "awakening", second.id, 4, start).skipped, 4 * hour);
  assert.equal(first.awakeningReadyAt, due);
  assert.equal(second.awakeningReadyAt, due - 4 * hour);
  state.timeCrystals = 1;
  assert.ok(shards.accelerate(game, state, "awakening", second.id, "crystal", start).ok);
  assert.equal(shards.quote(game, state, "awakening", second.id, start).remainingMs, 0);
  assert.equal(shards.quote(game, state, "awakening", first.id, start).remainingMs, 24 * hour);
  assert.equal(shards.quote(game, state, "awakening", 2, start), null);
  assert.equal(shards.quote(game, state, "egg", second.id, start), null);
  assert.equal(shards.accelerate(game, state, "awakening", second.id, "crystal", start).ok, false);
  const store = storage();
  game.save(state, store);
  const restored = game.load(store, start);
  assert.deepEqual(game.feedingOptions(restored, second.id).map(food => food.element), ["Легенда"]);
  assert.ok(game.claimAwakening(restored, second.id, start).ok);
  assert.deepEqual(game.feedingOptions(restored, first.id).map(food => food.element), ["Легенда"]);
  assert.deepEqual(new Set(game.feedingOptions(restored, second.id).map(food => food.element)), new Set(["Легенда", "Свет"]));
  assert.equal(shards.quote(game, restored, "awakening", second.id, start), null);
});

test("a crystal can fill an accumulating habitat during ordinary boost recovery", () => {
  const state = establishedIsland(start);
  state.boosts[1] = 2;
  state.timeCrystals = 2;
  assert.ok(shards.accelerate(game, state, "habitat", 0, 1, start).ok);
  assert.equal(shards.accelerate(game, state, "habitat", 0, "crystal", start).ok, false);
  assert.ok(game.collectHabitat(state, 0, start).ok);
  assert.equal(shards.accelerate(game, state, "habitat", 0, 1, start).ok, false);
  assert.ok(shards.accelerate(game, state, "habitat", 0, "crystal", start).ok);
  const info = game.buildingInfo(state, 0, start);
  assert.equal(info.storedGold, info.goldCap);
  assert.equal(state.boosts[1], 1);
  assert.equal(state.timeCrystals, 1);
});

test("each larger duration costs less per hour in both currencies and purchases debit only when credited", () => {
  const state = establishedIsland(start);
  assert.deepEqual(shards.HOURS, [1, 4, 12, 24]);
  assert.ok(shards.PRICES[1].gold <= state.gold);
  for (const payment of ["gold", "food"]) {
    let lastRate = Infinity;
    for (const duration of shards.HOURS) {
      const price = shards.PRICES[duration][payment];
      assert.ok(price / duration < lastRate);
      lastRate = price / duration;
      const previousCount = state.boosts[duration];
      state[payment] = price - 1;
      assert.equal(shards.buy(state, duration, payment).ok, false);
      assert.equal(state.boosts[duration], previousCount);
      assert.equal(state[payment], price - 1);
      state[payment] = price;
      assert.equal(shards.buy(state, duration, payment).ok, true);
      assert.equal(state[payment], 0);
      assert.equal(state.boosts[duration], previousCount + 1);
    }
  }
  for (const payment of ["crystals", "__proto__"]) assert.equal(shards.buy(state, 1, payment).ok, false);
  for (const value of ["1", 3, -1, 0]) assert.equal(shards.grant(state, value), 0);
  for (const count of [-1, 0.4, Infinity]) assert.equal(shards.grant(state, 4, count), 0);
  state.boosts[1] = shards.MAX_CRYSTALS - 1;
  assert.equal(shards.grant(state, 1, 5), 1);
  state.gold = shards.PRICES[1].gold;
  assert.equal(shards.buy(state, 1, "gold").ok, false);
  assert.equal(state.gold, shards.PRICES[1].gold);
});

test("a crystal shortens only its selected timer and saved eggs keep the shorter deadline", () => {
  const store = storage();
  const state = establishedIsland(start);
  state.gold += game.catalogEggCost(longEgg);
  for (const duration of shards.HOURS) shards.grant(state, duration);
  assert.equal(game.buyCatalogEgg(state, longEgg, start).ok, true);
  breedingAge(state, "ember", "grove");
  assert.equal(game.breed(state, "ember", "grove", start).ok, true);
  const den = {...breedingDen(state).breeding};
  const naturalEnd = hatchery(state).eggs[0].readyAt;
  let skipped = 0;
  for (const duration of shards.HOURS) {
    const single = shards.accelerate(game, state, "egg", null, duration, start);
    assert.equal(single.skipped, duration * hour);
    assert.deepEqual(single.used, {[duration]: 1});
    assert.equal(state.boosts[duration], 0);
    skipped += single.skipped;
  }
  assert.equal(hatchery(state).eggs[0].readyAt, naturalEnd - skipped);
  assert.deepEqual(breedingDen(state).breeding, den);
  game.save(state, store);
  const restored = game.load(store, start);
  assert.deepEqual(hatchery(restored).eggs[0], hatchery(state).eggs[0]);
  const offer = shards.quote(game, restored, "egg", null, start);
  assert.equal(offer.remainingMs, naturalEnd - start - skipped);
  assert.equal(shards.accelerate(game, restored, "egg", null, "all", start).ok, false);
  assert.equal(hatchery(restored).eggs[0].readyAt, hatchery(state).eggs[0].readyAt);
  const needed = Math.ceil(offer.skippableMs / hour);
  shards.grant(restored, 1, needed);
  assert.deepEqual(shards.accelerate(game, restored, "egg", null, "all", start).used, {1: needed});
  assert.equal(game.hatch(restored, start).ok, false);
  game.assignDragon(restored, "tide", null, start);
  game.assignDragon(restored, "grove", null, start);
  assert.equal(game.hatch(restored, hatchery(restored).eggs[0].earliestReadyAt).ok, true);
  assert.equal(restored.boosts[1], 0);
});

test("bulk completion uses the least stored time and prefers fewer items on ties", () => {
  const stock = {1: 1, 4: 2, 12: 1, 24: 1};
  assert.deepEqual(shards.finishPlan(stock, 8 * hour + 1), {4: 2, 1: 1});
  assert.deepEqual(shards.finishPlan(stock, 11 * hour), {12: 1});
  assert.deepEqual(shards.finishPlan(stock, 16 * hour), {12: 1, 4: 1});
  assert.deepEqual(shards.finishPlan({...stock, 12: 2}, 24 * hour), {24: 1});
  assert.equal(shards.finishPlan(stock, 46 * hour), null);
});

test("rushing a short job finishes only its current step and never charges a ready job", () => {
  const state = establishedIsland(start);
  buildHabitat(state, "home-amber", start);
  state.boosts[1] = 3;
  breedingAge(state, "ember", "grove");
  assert.equal(game.breed(state, "ember", "grove", start).ok, true);
  const before = breedingDen(state).breeding.readyAt - start;
  assert.equal(shards.accelerate(game, state, "breeding", null, 1, start).skipped, before);
  assert.equal(shards.accelerate(game, state, "breeding", null, "all", start).ok, false);
  assert.equal(state.boosts[1], 2);
  assert.equal(game.transferEgg(state, start).ok, true);
  assert.equal(game.hatch(state, start).ok, false);
  assert.equal(shards.accelerate(game, state, "egg", null, 1, start).ok, true);
  assert.equal(game.hatch(state, start).ok, true);
  assert.equal(state.boosts[1], 1);
  assert.equal(shards.accelerate(game, state, "egg", null, 1, start).ok, false);
  assert.equal(state.boosts[1], 1);
});

test("accelerated crops can be harvested once after reload, including a backward clock", () => {
  const state = establishedIsland(start);
  state.boosts[1] = 2;
  assert.equal(game.plant(state, 3, "grain", start).ok, true);
  const now = start + 12345;
  game.tick(state, now);
  const total = game.CROPS.grain.durationMs;
  assert.equal(shards.accelerate(game, state, "farm", 3, 1, start).skipped, total - 12345);
  const store = storage();
  game.save(state, store);
  const restored = game.load(store, start);
  assert.equal(game.buildingInfo(restored, 3, start).cropProgress, 1);
  assert.equal(shards.accelerate(game, restored, "farm", 3, 1, start).ok, false);
  assert.equal(game.harvest(restored, 3, start).food, game.CROPS.grain.food);
  assert.equal(game.harvest(restored, 3, start).ok, false);
  assert.equal(restored.boosts[1], 1);
});

test("habitat acceleration respects fractions, capacity, empty homes and the natural island clock", () => {
  const state = establishedIsland(start);
  state.boosts[4] = 2;
  const later = start + 4150;
  const other = game.buildingInfo(state, 1, later);
  const before = game.buildingInfo(state, 0, later);
  const cost = shards.quote(game, state, "habitat", 0, later);
  assert.equal(cost.remainingMs, (before.goldCap - 6) * hour / before.goldPerHour - 4150);
  assert.equal(shards.accelerate(game, state, "habitat", 0, "all", later).skipped, cost.remainingMs);
  const filled = game.buildingInfo(state, 0, later);
  assert.equal(filled.storedGold, filled.goldCap);
  assert.equal(state.clockAt, later);
  assert.deepEqual(game.buildingInfo(state, 1, later), other);
  assert.equal(shards.accelerate(game, state, "habitat", 0, 4, later).ok, false);
  assert.equal(game.collectHabitat(state, 0, later).gold, filled.goldCap);
  game.assignDragon(state, "ember", null, later);
  for (const [kind, slot] of [["habitat", 0], ["habitat", 3], ["farm", 0], ["farm", 3], ["farm", 100]]) {
    assert.equal(shards.quote(game, state, kind, slot, later), null);
    assert.equal(shards.accelerate(game, state, kind, slot, 4, later).ok, false);
  }
  assert.equal(state.boosts[4], 1);
});

test("a habitat cannot sell the same skipped time again after collection, relocation or reload", () => {
  const state = establishedIsland(start);
  const store = storage();
  shards.grant(state, 1, 3);
  const first = shards.accelerate(game, state, "habitat", 0, 1, start);
  assert.ok(first.skipped > 0 && first.skipped < hour);
  assert.ok(game.collectHabitat(state, 0, start).ok);
  assert.equal(game.moveBuilding(state, 0, 42.71, 35.2, start).ok, true);
  game.save(state, store);
  const loaded = game.load(store, start - hour);
  assert.equal(shards.quote(game, loaded, "habitat", 0, start).cooldownMs, first.skipped);
  assert.equal(shards.accelerate(game, loaded, "habitat", 0, 1, start + first.skipped - 1).ok, false);
  assert.equal(loaded.boosts[1], 2);
  assert.equal(shards.accelerate(game, loaded, "habitat", 1, 1, start).ok, true);
  const availableAt = start + first.skipped;
  assert.ok(game.collectHabitat(loaded, 0, availableAt).gold > 0);
  assert.equal(shards.accelerate(game, loaded, "habitat", 0, 1, availableAt).ok, true);
});
