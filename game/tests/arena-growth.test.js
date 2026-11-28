// @vitest-environment node
import {test} from "vitest";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {game as Game} from "../src/entities/game";
import {age as Age} from "../src/entities/game";
import { establishedIsland } from './established-island';

test("every released species is a selectable opponent even before its egg is obtained", () => {
  const state = establishedIsland(0);
  const before = JSON.stringify(state);
  for (const spec of Object.values(Game.SPECIES)) {
    for (const level of [1, Game.MAX_LEVEL]) {
      const result = Game.spar(state, spec.id, level, () => 0.5);
      assert.equal(result.ok, true, spec.id);
      assert.equal(result.enemies.length, 1);
      assert.equal(result.enemies[0].species, spec.id);
      assert.equal(result.enemies[0].level, level);
      assert.equal(result.enemies[0].maxHp, Game.stats(spec.id, level, Game.strengthMilestone(level)).hp);
      assert.ok(result.events.length > 0);
      assert.equal(typeof result.win, "boolean");
    }
  }
  assert.equal(JSON.stringify(state), before);
});

test("practice rejects missing opponents and out-of-range levels", () => {
  const state = establishedIsland(0);
  for (const id of ["absent", "toString", null]) assert.equal(Game.spar(state, id, 1).ok, false);
  for (const level of [0, 1.5, Game.MAX_LEVEL + 1, undefined]) assert.equal(Game.spar(state, "ember", level).ok, false);
});

test("the fight distinguishes individuals of the same species", () => {
  const state = establishedIsland(0);
  state.dragons.push({id:"ember~2", species:"ember", level:3});
  assert.equal(Game.setTeam(state, ["ember", "ember~2"]).ok, true);
  const allies = Game.spar(state, "ember", 1, () => 0.5).allies;
  assert.deepEqual(allies.map(d => d.name), ["Искрик", "Искрик №2"]);
  assert.deepEqual(allies.map(d => d.level), [1, 3]);
});

test("combat uses each individual's awakened elements and the practice rival's level", () => {
  const state = establishedIsland(0);
  const species = "dml-5250"; // Академия: Легенда, Свет, Пустота.
  const copies = [undefined, 20, 30].map((awakenedAt, index) => ({
    id: index ? species + "~" + (index + 1) : species, species, level: 30, awakenedAt
  }));
  state.dragons.push(...copies);
  Game.setTeam(state, copies.map(dragon => dragon.id));
  const {events} = Game.spar(state, "grove", 30, () => 0.5);
  const firstHits = copies.map((_, i) => events.find(hit => hit.attacker === "ally-" + i));
  assert.deepEqual(firstHits.map(hit => hit.effective), [1, 1.3, 1]);
  assert.deepEqual(firstHits.map(hit => hit.element.name), ["Легенда", "Свет", "Легенда"]);
  const againstTide = Game.spar(state, "tide", 30, () => 0.5);
  assert.equal(againstTide.events.find(hit => hit.attacker === "ally-2").element.name, "Пустота");

  Game.setTeam(state, ["grove"]);
  for (const [level, multiplier] of [[19, 1], [20, 1.3], [29, 1.3], [30, 1]]) {
    const report = Game.spar(state, species, level, () => 0.5);
    assert.equal(report.events.find(hit => hit.attacker === "npc-0").effective, multiplier);
  }
});

test("every species progresses through three post-hatch forms by feeding", () => {
  for (const spec of Object.values(Game.SPECIES)) {
    const state = establishedIsland(0);
    const dragon = state.dragons.find(d => d.species === spec.id) ?? {id:spec.id, species:spec.id, level:1};
    if (!state.dragons.includes(dragon)) state.dragons.push(dragon);
    const forms = new Set();
    for (let level = 1; level < Game.MAX_LEVEL; level++) {
      const expected = level <= 5 ? "baby" : level <= 10 ? "young" : "adult";
      assert.equal(Age.stage(level).key, expected);
      forms.add(Age.sprite(spec, level));
      const food = Game.feedingOptions(state, dragon.id).find(option => option.element);
      if (level === 20 || level === 30) {
        Game.addFood(state, food.id, Game.feedCost(state, dragon.id));
        assert.equal(Game.strengthen(state, dragon.id, 0, food.id).level, level);
      }
      const portion = Game.feedCost(state, dragon.id);
      assert.equal(Game.addFood(state, food.id, portion), portion);
      const advance = level === 5 || level === 10 ? Game.evolve : Game.feed;
      assert.equal(advance(state, dragon.id, 0, food.id).level, level + 1);
    }
    assert.equal(dragon.strengthenedAt, 30);
    assert.equal(Game.growthInfo(state, dragon.id).action, null);
    assert.equal(forms.size, 3);
    assert.equal(Age.sprite(spec, Game.MAX_LEVEL), spec.sprite);
  }
});

test("every released species has a sprite for each age", () => {
  for (const spec of Object.values(Game.SPECIES)) {
    for (const age of Age.stages) {
      const sprite = Age.sprite(spec, age.minLevel);
      assert.ok(sprite.startsWith('assets/dragons/'));
      assert.ok(fs.existsSync(path.resolve(import.meta.dirname, "../www", sprite)), `Missing released age sprite: ${sprite}`);
    }
  }
});
