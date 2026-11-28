import { produce } from 'immer';
import { createStore } from 'zustand/vanilla';
import { game, type GameState, type SaveStorage } from '../../entities/game';

interface Session {
  world: GameState;
  saved: boolean;
  act<R>(command: (state: GameState) => R): R;
  refreshProduction(): void;
  persist(): boolean;
  startNewGame(now?: number): boolean;
}

export function createGameStore(storage?: SaveStorage | null, now = Date.now()) {
  return createStore<Session>()((set, get) => ({
    world: game.load(storage, now),
    saved: true,
    act<R>(command: (draft: GameState) => R) {
      const before = get().world;
      let result!: R;
      const world = produce(before, (draft) => {
        const now = Date.now();
        game.settleAutoGold(draft, now);
        game.settleFarms(draft, now);
        const value = command(draft);
        // Results can contain nested draft objects (e.g. a newly built habitat).
        // Copy the small command receipt while the draft is still alive.
        result = value !== null && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value;
        game.settleAutoGold(draft, now);
        game.settleFarms(draft, now, now);
      });
      if (world !== before) set({ world, saved: game.save(world, storage).ok });
      return result;
    },
    refreshProduction() {
      const before = get().world;
      const world = produce(before, (draft) => {
        const now = Date.now();
        game.settleAutoGold(draft, now);
        game.settleFarms(draft, now);
      });
      if (world !== before) set({ world, saved: game.save(world, storage).ok });
    },
    persist() {
      const world = produce(get().world, (draft) => {
        game.tick(draft);
      });
      const saved = game.save(world, storage).ok;
      set({ world, saved });
      return saved;
    },
    startNewGame(now) {
      const world = game.startNewGame(storage, now);
      if (!world) return false;
      set({ world, saved: true });
      return true;
    },
  }));
}
export type GameStore = ReturnType<typeof createGameStore>;
