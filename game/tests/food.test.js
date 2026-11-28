// @vitest-environment node
import {test} from "vitest";
import assert from "node:assert/strict";
import {game as game} from "../src/entities/game";

function reload(state, now) {
  return game.load({getItem: key => key === game.SAVE_KEY ? JSON.stringify(state) : null}, now);
}

test("all three ages use distinct diets and reject incompatible portions without charging", () => {
  const state = game.create(0);
  state.dragons.push({id: "mist", species: "mist", level: 5});
  assert.deepEqual(game.foodElements("mist"), ["Пар", "Огонь", "Вода"]);
  game.addFood(state, "water-young", 348);
  game.addFood(state, "steam-adult", 74);
  game.addFood(state, "plant-baby", 100);
  function rejected(action, foodId) {
    const before = JSON.stringify(state);
    assert.equal(action(state, "mist", 100, foodId).ok, false);
    assert.equal(JSON.stringify(state), before);
  }
  rejected(game.evolve, "plant-baby");
  rejected(game.evolve, "water-young");
  rejected(game.evolve, "grain");
  game.addFood(state, "grain", 22);
  rejected(game.feed, "grain");
  assert.equal(game.evolve(state, "mist", 0, "grain").level, 6);
  rejected(game.evolve, "water-young");
  rejected(game.feed, "grain");
  rejected(game.feed, "steam-adult");
  for (let level = 7; level <= 10; level++) {
    assert.equal(game.feed(state, "mist", 0, "water-young").level, level);
  }
  rejected(game.feed, "water-young");
  assert.equal(game.evolve(state, "mist", 0, "water-young").level, 11);
  rejected(game.feed, "water-young");
  assert.equal(game.foodAmount(state, "water-young"), 0);
  assert.equal(game.feed(state, "mist", 0, "steam-adult").level, 12);
  assert.equal(game.foodTotal(state), 100);
});

test("a catalogue dragon uses its actual elements even when housing groups several together", () => {
  const spec = Object.values(game.SPECIES).find(spec => spec.catalog?.elements.includes("Тень") && !spec.catalog.elements.includes("Вода"));
  const state = game.create(0);
  state.dragons.push({ id: spec.id, species: spec.id, level: 11 });
  const diet = game.feedingOptions(state, spec.id);
  assert.deepEqual(new Set(diet.map(food => food.element)), new Set(spec.catalog.elements));
  assert.ok(diet.every(food => food.age === "adult"));
  assert.ok(!diet.some(food => food.element === "Вода"));
});

test("each elemental farm admits only its age-unlocked seeds, grows faster and survives reload", () => {
  const state = game.create(0);
  state.gold = 1000;
  const slot = game.build(state, 4, "farm-fire", 0).building.slot;
  const [baby, young, adult] = game.farmCrops("farm-fire");
  const balance = state.gold;
  for (const id of [young.id, adult.id, "water-baby", "grain"]) {
    assert.equal(game.plant(state, slot, id, 0).ok, false);
  }
  assert.equal(state.gold, balance);
  assert.equal(game.plant(state, slot, baby.id, 0).crop.readyAt, baby.durationMs);
  game.upgradeBuilding(state, slot, 0);
  assert.equal(game.harvest(state, slot, baby.durationMs - 1).ok, false);
  assert.equal(game.harvest(state, slot, baby.durationMs).food, baby.food);
  const second = game.plant(state, slot, young.id, baby.durationMs).crop;
  assert.equal(second.readyAt - second.startedAt, game.cropDuration(young, 2));
  game.upgradeBuilding(state, slot, baby.durationMs);
  const restored = reload(state, second.startedAt);
  assert.equal(game.buildingInfo(restored, slot).type, "farm-fire");
  assert.equal(game.harvest(restored, slot, second.readyAt).food, young.food * 2);
  assert.equal(game.foodAmount(restored, young.id), young.food * 2);
  const third = game.plant(restored, slot, adult.id, second.readyAt).crop;
  assert.equal(third.readyAt - third.startedAt, game.cropDuration(adult, 3));
  assert.ok(game.cropDuration(young, 3) < game.cropDuration(young, 2));
  assert.ok(game.cropDuration(young, 2) < game.cropDuration(young, 1));
});

test("a high-level legacy farm keeps its original crop duration through migration and later saves", () => {
  const old = game.create(10000);
  old.version = 5;
  old.food = 120;
  delete old.foodStock;
  const crop = game.CROPS.berry;
  Object.assign(old.buildings[3], {
    level: 3, crop: {id: crop.id, startedAt: 10000, readyAt: 10000 + crop.durationMs, plantedLevel: 3, remaining: 153}
  });
  const updated = reload(old, 20000);
  const restored = reload(updated, 20000);
  assert.deepEqual(restored.buildings[3].crop, old.buildings[3].crop);
  assert.equal(game.harvest(restored, 3, old.buildings[3].crop.readyAt - 1).ok, false);
  assert.equal(game.harvest(restored, 3, old.buildings[3].crop.readyAt).food, 153);
  assert.equal(game.foodAmount(restored, "grain"), 273);
});

test("common and elemental food share a capacity and a partly collected crop retains its type", () => {
  const state = game.create(0);
  const slot = game.build(state, 4, "farm-water", 0).building.slot;
  const crop = game.plant(state, slot, "water-baby", 0).crop;
  state.food = 9999995;
  assert.equal(game.addFood(state, "shadow-baby", 2), 2);
  assert.equal(game.harvest(state, slot, crop.readyAt).food, 2);
  assert.equal(game.addFood(state, "fire-baby", 999), 0);
  const restored = reload(state, crop.readyAt);
  assert.equal(game.foodTotal(restored), 9999999);
  assert.equal(game.feed(restored, "tide", crop.readyAt, "grain").ok, true);
  assert.equal(game.harvest(restored, slot, crop.readyAt).food, 13);
  assert.equal(game.foodAmount(restored, "water-baby"), 15);
  assert.equal(game.foodAmount(restored, "shadow-baby"), 2);
  assert.deepEqual(reload(restored, crop.readyAt), restored);
});

test("legacy dragon levels migrate once, retaining age, identity and partial progress", () => {
  const old = game.create(0);
  old.version = 5;
  old.dragons = Array.from({length: 12}, (_, i) => ({id: i ? "ember~" + (i + 1) : "ember", species: "ember", level: i + 1}));
  old.team = ["ember~12", "ember~3", "ember"];
  const migrated = reload(old, 0);
  assert.deepEqual(migrated.dragons.slice(0, 12).map(d => d.level), [1, 6, 7, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  assert.deepEqual(migrated.team, old.team);
  assert.deepEqual(reload(migrated, 0), migrated);
  assert.equal(game.growthInfo(migrated, "ember~12").multiplier, 1);
});

test("milestone bonuses apply once to both combatants' health and attack and leave speed progression intact", () => {
  const state = game.create(0);
  const dragon = game.owned(state, "ember");
  const spec = game.SPECIES.ember;
  game.setTeam(state, ["ember"]);
  for (const [level, multiplier] of [[19, 1], [20, 1.2], [21, 1.2], [29, 1.2], [30, 1.4]]) {
    dragon.level = level;
    const stats = game.stats("ember", level);
    assert.deepEqual(stats, {
      hp: Math.round((spec.hp + 15 * (level - 1)) * multiplier),
      attack: Math.round((spec.attack + 4 * (level - 1)) * multiplier),
      speed: spec.speed + 2 * (level - 1)
    });
    const restored = reload(state, 0);
    assert.equal(game.growthInfo(restored, "ember").multiplier, multiplier);
    const battle = game.spar(restored, "ember", level, () => .5);
    for (const fighter of [battle.allies[0], battle.enemies[0]]) {
      assert.equal(fighter.maxHp, stats.hp);
      assert.equal(fighter.attack, stats.attack);
    }
  }
});