// @vitest-environment node
import { expect, it } from 'vitest';
import { facilities, game, shards, tutorial } from '../src/entities/game';
import { createGameStore } from '../src/features/game-session';
import { breedingDen, establishedIsland, hatchery } from './established-island';

it('проходит обучение через игровые команды и продолжает прерванные шаги офлайн', () => {
  const saves = new Map<string, string>();
  const storage = {
    getItem: (key: string) => saves.get(key) ?? null,
    setItem: (key: string, value: string) => {
      saves.set(key, value);
    },
  };
  let now = 1000;
  let session = createGameStore(storage, now);
  const world = () => session.getState().world;
  function reload() {
    session = createGameStore(storage, now);
  }
  function step(expected: string | null) {
    expect(world().tutorial).toBe(expected);
    reload();
    expect(world().tutorial).toBe(expected);
  }
  const act: ReturnType<typeof session.getState>['act'] = (command) => session.getState().act(command);

  expect(world()).toMatchObject({ dragons: [], buildings: [], team: [], food: 0 });
  expect(tutorial.canEnter(world(), 'nursery', 'hatchery')).toBe(false);
  expect(tutorial.canEnter(world(), 'atlas')).toBe(false);
  expect(act((s) => game.buyStarterEgg(s, 'ember', now)).ok).toBe(false);
  expect(act((s) => game.build(s, 0, 'fire', now)).ok).toBe(false);
  expect(act((s) => game.buildAt(s, 'hatchery', 5, 5, now)).ok).toBe(false);
  expect(act((s) => game.buildAt(s, 'hatchery', 73, 30, now)).ok).toBe(true);
  step('buy-ember');
  expect(hatchery(world())).toMatchObject({ x: 73, y: 30 });
  expect(tutorial.canEnter(world(), 'nursery', 'hatchery')).toBe(true);
  expect(tutorial.canEnter(world(), 'nursery')).toBe(false);
  expect(game.STARTERS.map(tutorial.starterEggCost)).toEqual([20, 20, 20]);
  const goldBeforeEgg = world().gold;
  expect(act((s) => game.buyStarterEgg(s, 'ember', now)).ok).toBe(true);
  expect(world().gold).toBe(goldBeforeEgg - 20);
  step('hatch-ember');
  expect(hatchery(world()).eggs[0]?.readyAt).toBe(now + tutorial.firstEggMs);
  expect(act((s) => game.hatch(s, now)).ok).toBe(false);
  now += tutorial.firstEggMs;
  reload();
  expect(act((s) => game.hatch(s, now)).ok).toBe(true);
  step('build-fire');
  expect(world().dragons.map((d) => d.id)).toEqual(['ember']);
  const fire = act((s) => game.buildAt(s, 'fire', 36, 46, now));
  if (!fire.ok) throw new Error(fire.message);
  expect(act((s) => game.assignDragon(s, 'ember', fire.building.slot, now)).ok).toBe(true);
  step('collect-gold');
  expect(act((s) => game.collectAll(s, now)).ok).toBe(false);
  expect(world().tutorial).toBe('collect-gold');
  expect(act((s) => game.collectHabitat(s, fire.building.slot, now)).ok).toBe(true);
  expect(tutorial.canEnter(world(), 'atlas')).toBe(true);
  act((s) => tutorial.visit(s, 'atlas'));
  step('build-farm');
  expect(act((s) => game.build(s, 3, 'farm', now)).ok).toBe(true);
  const planted = act((s) => game.plant(s, 3, 'grain', now));
  expect(planted.ok).toBe(true);
  if (!planted.ok) throw new Error(planted.message);
  step('harvest-crop');
  now = planted.crop.readyAt;
  reload();
  expect(act((s) => game.harvest(s, 3, now)).ok).toBe(true);
  expect(world().food).toBe(180);
  expect(act((s) => game.buyStarterEgg(s, 'tide', now)).ok).toBe(true);
  now += tutorial.firstEggMs;
  reload();
  expect(act((s) => game.hatch(s, now)).ok).toBe(true);
  const water = act((s) => game.buildAt(s, 'water', 59, 43, now));
  if (!water.ok) throw new Error(water.message);
  expect(act((s) => game.assignDragon(s, 'tide', water.building.slot, now)).ok).toBe(true);
  step('call-ship');
  expect(facilities.available(world(), 'den')).toBe(0);
  expect(world().team).toEqual(['ember', 'tide']);
  expect(tutorial.canEnter(world(), 'nursery')).toBe(true);
  expect(tutorial.canEnter(world(), 'expeditions', undefined, now)).toBe(false);
  act((s) => tutorial.visit(s, 'nursery', 'hatchery'));
  expect(world().tutorial).toBe('call-ship');
  expect(act((s) => tutorial.callShip(s, now)).ok).toBe(true);
  expect(act((s) => tutorial.callShip(s, now)).ok).toBe(false);
  step('open-expeditions');
  const arrival = world().shipArrivalAt;
  expect(tutorial.canEnter(world(), 'expeditions', undefined, arrival - 1)).toBe(false);
  now = arrival;
  reload();
  expect(tutorial.canEnter(world(), 'expeditions', undefined, now)).toBe(true);
  act((s) => tutorial.visit(s, 'expeditions', undefined, now));
  step(null);
  expect(world().dragons.map((d) => d.species)).toEqual(['ember', 'tide']);
  expect(act((s) => game.buildAt(s, 'den', 26, 63, now)).ok).toBe(false);
  for (const id of ['ember', 'tide']) {
    for (let level = 1; level < 5; level++) expect(act((s) => game.feed(s, id, now, 'grain')).ok).toBe(true);
    expect(act((s) => game.evolve(s, id, now, 'grain')).ok).toBe(true);
    expect(facilities.available(world(), 'den')).toBe(id === 'ember' ? 0 : 1);
  }
  expect(act((s) => game.buildAt(s, 'den', 26, 63, now)).ok).toBe(true);
  expect(world().buildings.map((b) => b.type)).toEqual(['hatchery', 'fire', 'water', 'farm', 'den']);
  expect(act((s) => game.buyStarterEgg(s, 'grove', now)).ok).toBe(true);
  reload();
  expect(hatchery(world()).eggs[0]?.species).toBe('grove');
});

it('пропускает обучение с сохранением построек, яйца и рейса корабля', () => {
  let json: string;
  const storage = {
    getItem: () => json,
    setItem: (_: string, value: string) => {
      json = value;
    },
  };
  const now = 1000;
  const world = game.create(now);
  expect(game.buildAt(world, 'hatchery', 73, 30, now).ok).toBe(true);
  const delivery = game.buyStarterEgg(world, 'ember', now);
  if (!delivery.ok) throw new Error(delivery.message);
  const gold = world.gold;
  expect(tutorial.skip(world).ok).toBe(true);
  expect(tutorial.canEnter(world, 'atlas')).toBe(true);
  expect(facilities.building(world, 'den')).toBeUndefined();
  expect(tutorial.callShip(world, now).ok).toBe(true);
  game.save(world, storage);
  const later = game.load(storage, now + tutorial.voyageMs);
  expect(later.tutorial).toBeNull();
  expect(later.gold).toBe(gold);
  expect(hatchery(later).eggs[0]?.readyAt).toBe(delivery.egg.readyAt);
  expect(tutorial.shipDocked(later, later.clockAt)).toBe(true);
  expect(game.hatch(later, delivery.egg.readyAt).ok).toBe(true);
  expect(hatchery(later).eggs[0]?.hatchedDragonId).toBe('ember');
});

it('позволяет продать первого детёныша и продолжить игру без обучения', () => {
  const now = 1000;
  const world = game.create(now);
  expect(game.buildAt(world, 'hatchery', 73, 30, now).ok).toBe(true);
  expect(game.buyStarterEgg(world, 'ember', now).ok).toBe(true);
  const readyAt = now + tutorial.firstEggMs;
  expect(game.hatch(world, readyAt).ok).toBe(true);
  expect(game.dragonSaleInfo(world, 'ember')).toEqual({ price: 16, endsTutorial: true });
  expect(game.sellDragon(world, 'ember', readyAt)).toMatchObject({ ok: true, gold: 16 });
  expect(hatchery(world).eggs[0]).toBeNull();
  expect(world.tutorial).toBeNull();
  expect(game.buyStarterEgg(world, 'ember', readyAt).ok).toBe(true);
});

it('выдаёт постройки за первую победу и сохраняет отдельные гнёзда и логова', () => {
  const now = 1000;
  const world = establishedIsland(now);
  world.gold = 1000;
  for (const dragon of world.dragons) dragon.level = 30;
  world.dragons.push({ id: 'ember~2', species: 'ember', level: 30 });
  expect(game.buildAt(world, 'hatchery', 28, 63, now).ok).toBe(false);
  expect(game.buildAt(world, 'den', 47, 31, now).ok).toBe(false);
  for (let stage = 0; stage < 24; stage++) {
    const victory = game.battle(world, stage, () => 0.5);
    if (!victory.ok) throw new Error(victory.message);
    expect(victory.win).toBe(true);
    expect(victory.reward.building).toBe(stage === 7 ? 'hatchery' : stage === 23 ? 'den' : undefined);
  }
  const gold = world.gold;
  const nestSite = game.constructionCells(world, 'hatchery')[0];
  const secondHatchery = game.buildAt(world, 'hatchery', nestSite.x, nestSite.y, now);
  const denSite = game.constructionCells(world, 'den')[0];
  const secondDen = game.buildAt(world, 'den', denSite.x, denSite.y, now);
  if (!secondHatchery.ok || !secondDen.ok) throw new Error('Не удалось разместить награды');
  expect(world.gold).toBe(gold);
  expect(game.buildAt(world, 'hatchery', 18, 47, now).ok).toBe(false);
  const first = hatchery(world);
  expect(game.upgradeBuilding(world, first.slot, now).ok).toBe(true);
  expect(world.gold).toBe(gold - 80);
  expect(first.eggs).toEqual([null, null]);
  for (const id of ['ember', 'tide', 'grove']) expect(game.buyStarterEgg(world, id, now).ok).toBe(true);
  expect(game.buyStarterEgg(world, 'ember', now).ok).toBe(false);
  expect(facilities.building(world, 'hatchery', secondHatchery.building.slot)?.eggs[0]?.species).toBe(
    'grove',
  );
  const denSlot = secondDen.building.slot;
  expect(game.upgradeBuilding(world, denSlot, now).ok).toBe(true);
  expect(game.breed(world, 'ember', 'tide', now, () => 0.5).ok).toBe(true);
  expect(game.breed(world, 'ember', 'grove', now, () => 0.5, denSlot).ok).toBe(false);
  expect(game.breed(world, 'ember~2', 'grove', now, () => 0.5, denSlot).ok).toBe(true);
  const second = facilities.building(world, 'den', denSlot)!;
  expect(second.breeding?.readyAt).toBe(now + 24000);
  expect(game.upgradeBuilding(world, denSlot, now).ok).toBe(false);
  const later = game.load({ getItem: () => JSON.stringify(world), setItem() {} }, now + 1000);
  expect(facilities.building(later, 'den', denSlot)?.breeding).toEqual(second.breeding);
  expect(breedingDen(later).breeding?.readyAt).toBe(now + 30000);
  const end = now + 60000;
  game.assignDragon(later, 'tide', null, end);
  expect(game.hatch(later, end, 1, first.slot)).toMatchObject({ ok: true, dragon: { id: 'tide~2' } });
  expect(game.assignDragon(later, 'tide~2', 1, end).ok).toBe(true);
  expect(hatchery(later).eggs[0]?.species).toBe('ember');
  expect(game.transferEgg(later, end, denSlot)).toMatchObject({ ok: true, slot: first.slot, nest: 1 });
  expect(shards.quote(game, later, 'egg', first.slot, end, 1)?.remainingMs).toBe(60000);
});

it('восстанавливает постройки и яйцо с прежним таймером из резервного сохранения v9', () => {
  const now = 1000;
  const previous = {
    ...game.create(now),
    version: 9,
    tutorial: 'hatch-ember',
    egg: { species: 'ember', parents: [], startedAt: now, readyAt: now + tutorial.firstEggMs },
  };
  const restored = game.load(
    {
      getItem: (key) => (key === game.SAVE_KEY ? '{' : JSON.stringify(previous)),
      setItem() {},
    },
    now + 2000,
  );
  expect(restored.tutorial).toBe('hatch-ember');
  expect(hatchery(restored)).toMatchObject({ x: 76, y: 31, level: 1, eggs: [previous.egg] });
  expect(facilities.building(restored, 'den')).toBeUndefined();
});
