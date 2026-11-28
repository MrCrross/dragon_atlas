import { render } from '@testing-library/react';
import { useStore } from 'zustand';
import { vi } from 'vitest';
import type { ReactNode } from 'react';
import { game, type GameState } from '../src/entities/game';
import type { PageProps } from '../src/features/game-session';
import { createGameStore } from '../src/features/game-session/store';
import { establishedIsland } from './established-island';

export function renderScreen(screen: (props: PageProps) => ReactNode, prepare?: (draft: GameState) => void) {
  const values = new Map([[game.SAVE_KEY, JSON.stringify(establishedIsland())]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  const store = createGameStore(storage);
  const act = store.getState().act;
  if (prepare) act(prepare);
  const navigation = {
    act,
    go: vi.fn(),
    notice: vi.fn(),
    openDragon: vi.fn(),
    openShards: vi.fn(),
    closeModal: vi.fn(),
    setBack: vi.fn(),
  };
  function Screen() {
    const state = useStore(store, (session) => session.world);
    return screen({ ...navigation, state });
  }
  const view = render(<Screen />);
  return { ...view, ...navigation, world: () => store.getState().world, storage };
}
