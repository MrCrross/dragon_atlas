// @vitest-environment node
import {test} from "vitest";
import assert from "node:assert/strict";
import {game as Game} from "../src/entities/game";
import { breedingAge, breedingDen, establishedIsland, hatchery } from './established-island';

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
      state.gold = Game.breedCost(...pair);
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
  state.gold = 3 * Game.catalogEggCost(avocado) + 300;
  let now = 0;
  for (const id of [avocado, avocado + "~2"]) {
    assert.ok(Game.buyCatalogEgg(state, avocado, now).ok);
    now += Game.hatchDuration(avocado);
    state = reload(state, now);
    assert.equal(Game.hatch(state, now).dragon.id, id);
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
  assert.ok(Game.transferEgg(state, now).ok);
  assert.equal(hatchery(state).eggs[0].readyAt, now + Game.hatchDuration(avocado));
  state = reload(state, now);
  assert.deepEqual(hatchery(state).eggs[0].parents, [avocado, copy]);
  assert.equal(Game.hatch(state, hatchery(state).eggs[0].readyAt).dragon.id, avocado + "~4");
  assert.equal(Game.collectionCount(state), 4);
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
