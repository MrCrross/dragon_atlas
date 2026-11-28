import { produce } from 'immer';
import { createStore } from 'zustand/vanilla';
import { game, type GameState, type SaveStorage } from '../../entities/game';

interface Session {
  world: GameState;
  saved: boolean;
  act<R>(command: (state: GameState) => R): R;
  persist(): boolean;
}

export function createGameStore(storage?: SaveStorage | null, now = Date.now()) {
  return createStore<Session>()((set, get) => ({
    world: game.load(storage, now),
    saved: true,
    act<R>(command: (draft: GameState) => R) {
      const before = get().world;
      let result!: R;
      const world = produce(before, (draft) => {
        const value = command(draft);
        // Results can contain nested draft objects (e.g. a newly built habitat).
        // Copy the small command receipt while the draft is still alive.
        result = value !== null && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value;
      });
      if (world !== before) set({ world, saved: game.save(world, storage).ok });
      return result;
    },
    persist() {
      const world = produce(get().world, (draft) => {
        game.tick(draft);
      });
      const saved = game.save(world, storage).ok;
      set({ world, saved });
      return saved;
    },
  }));
}
export type GameStore = ReturnType<typeof createGameStore>;
