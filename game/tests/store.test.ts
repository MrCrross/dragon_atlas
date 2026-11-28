// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { game, type SaveStorage } from '../src/entities/game';
import { createGameStore } from '../src/features/game-session';

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe('локальное сохранение', () => {
  it('записывает команду один раз и сохраняет ссылки на неизменившиеся части снимка', () => {
    const storage = memory(),
      store = createGameStore(storage, 100);
    const before = store.getState().world;
    let changes = 0;
    store.subscribe(() => {
      changes++;
    });
    const result = store.getState().act((s) => game.feed(s, 'ember', 100, 'grain'));
    const after = store.getState().world;
    expect(result.ok).toBe(true);
    expect(changes).toBe(1);
    expect(before.dragons[0].level).toBe(1);
    expect(after.dragons[0].level).toBe(2);
    expect(after.dragons[1]).toBe(before.dragons[1]);
    expect(after.foodStock).toBe(before.foodStock);
    expect(createGameStore(storage, 100).getState().world).toEqual(after);
    expect(store.getState().act((s) => game.plant(s, 0, 'grain', 100)).ok).toBe(false);
    expect(changes).toBe(1);
    expect(store.getState().world).toBe(after);
  });
  it('откатывает незавершённую команду и отдаёт результат после завершения транзакции', () => {
    const storage = memory(),
      store = createGameStore(storage, 100);
    const { act, world } = store.getState();
    expect(() =>
      act((s) => {
        s.gold -= 80;
        throw new Error('interrupted');
      }),
    ).toThrow('interrupted');
    expect(store.getState().world).toBe(world);
    expect(storage.data.size).toBe(0);
    const report = act((s) => game.plant(s, 3, 'grain', 100));
    expect(report.ok && report.crop.id).toBe('grain');
  });
  it('читает прежний JSON и использует резервную копию при повреждении основной записи', () => {
    const storage = memory();
    const old = game.create(100);
    old.gold = 147;
    old.food = 40;
    old.dragons[0].level = 2;
    storage.setItem('dragon-atlas.v1', JSON.stringify(old));
    const store = createGameStore(storage, 100);
    store.getState().act((s) => game.plant(s, 3, 'grain', 100));
    expect(JSON.parse(storage.getItem('dragon-atlas.v1.previous')!)).toEqual(old);
    storage.setItem('dragon-atlas.v1', '{');
    expect(createGameStore(storage, 100).getState().world).toEqual(old);
  });
  it('сохраняет прогресс в памяти при переполнении хранилища и повторяет запись', () => {
    let full = true;
    const storage = memory();
    const flaky: SaveStorage = {
      getItem: storage.getItem,
      setItem(key, value) {
        if (full) throw new Error('quota');
        storage.setItem(key, value);
      },
    };
    const store = createGameStore(flaky);
    store.getState().act((s) => game.feed(s, 'ember'));
    expect(store.getState().saved).toBe(false);
    expect(store.getState().world.food).toBe(40);
    full = false;
    expect(store.getState().persist()).toBe(true);
    expect(createGameStore(storage).getState().world.food).toBe(40);
  });
});
