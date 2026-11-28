import type { GameState, ProcessKind } from '../../entities/game';

export type Page = 'home' | 'atlas' | 'nursery' | 'expeditions';
export interface PageProps {
  state: GameState;
  act: <R>(command: (draft: GameState) => R) => R;
  notice: (message: string) => void;
  go: (page: Page, target?: string) => void;
  target?: string;
  openDragon: (id: string) => void;
  openShards: (
    kind?: ProcessKind,
    target?: number | string,
    onReturn?: () => void,
    index?: number,
    cropReadyAt?: number,
  ) => void;
  closeModal: () => void;
  setBack: (handler: (() => boolean) | null) => void;
}

export { createGameStore, type GameStore } from './store';
