import { Activity, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from 'zustand';
import { game } from '../entities/game';
import type { GameStore } from '../features/game-session';
import type { Page, PageProps } from '../features/game-session';
import { IslandPage } from '../pages/island';
import { AtlasPage, DragonDetail } from '../pages/atlas';
import { NurseryPage } from '../pages/nursery';
import { ExpeditionsPage } from '../pages/expeditions';
import { Modal } from '../shared/ui/Modal';
import { Header } from '../widgets/navigation';
import { Inventory, TimeShop, type ShardTarget } from '../widgets/wallet';
import { Help } from '../widgets/help';

type Dialog =
  { type: 'dragon'; id: string } | { type: 'shards'; target: ShardTarget } | { type: 'help' | 'inventory' };
interface Route {
  page: Page;
  target?: string;
  visit: number;
  seenAtlas: boolean;
}
declare global {
  interface Window {
    atlasBack?: () => boolean;
  }
}

// Keep navigation and notifications independent of the active screen's React tree.
const Screens = memo(function Screens({ route, ui }: { route: Route; ui: PageProps }) {
  return (
    <>
      {route.seenAtlas && (
        <Activity mode={route.page === 'atlas' ? 'visible' : 'hidden'}>
          <AtlasPage {...ui} />
        </Activity>
      )}
      {route.page === 'home' && <IslandPage key={route.visit} {...ui} />}
      {route.page === 'nursery' && <NurseryPage key={route.visit} {...ui} />}
      {route.page === 'expeditions' && <ExpeditionsPage key={route.visit} {...ui} />}
    </>
  );
});

export function App({ store }: { store: GameStore }) {
  const state = useStore(store, (s) => s.world);
  const saved = useStore(store, (s) => s.saved);
  const act = store.getState().act;
  const [route, setRoute] = useState<Route>({ page: 'home', visit: 0, seenAtlas: false });
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [message, setMessage] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const backHandler = useRef<(() => boolean) | null>(null);
  const setBack = useCallback<PageProps['setBack']>((handler) => {
    backHandler.current = handler;
  }, []);
  const notice = useCallback((value: string) => {
    window.clearTimeout(timer.current);
    setMessage(value);
    timer.current = window.setTimeout(() => setMessage(''), 2900);
  }, []);
  const closeModal = useCallback(() => setDialog(null), []);
  const openDragon = useCallback((id: string) => setDialog({ type: 'dragon', id }), []);
  const openShards = useCallback<PageProps['openShards']>(
    (kind, slot, onReturn) => setDialog({ type: 'shards', target: { kind, slot, onReturn } }),
    [],
  );
  const inventory = useCallback(() => setDialog({ type: 'inventory' }), []);
  const crystals = useCallback(() => openShards(), [openShards]);
  const help = useCallback(() => setDialog({ type: 'help' }), []);
  const go = useCallback((page: Page, target?: string) => {
    setDialog(null);
    setRoute((old) => ({ page, target, visit: old.visit + 1, seenAtlas: old.seenAtlas || page === 'atlas' }));
    window.scrollTo(0, 0);
  }, []);
  useLayoutEffect(() => {
    document.body.classList.toggle('on-island', route.page === 'home');
    return () => document.body.classList.remove('on-island');
  }, [route.page]);
  useEffect(() => {
    function back() {
      if (dialog) {
        closeModal();
        return true;
      }
      if (backHandler.current?.()) return true;
      if (route.page !== 'home') {
        go('home');
        return true;
      }
      return false;
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && back()) event.preventDefault();
    }
    window.atlasBack = back;
    document.addEventListener('keydown', onKey);
    return () => {
      delete window.atlasBack;
      document.removeEventListener('keydown', onKey);
    };
  }, [route.page, dialog, go, closeModal]);
  useEffect(() => {
    function save() {
      store.getState().persist();
    }
    function visibility() {
      if (document.hidden) save();
    }
    save();
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', save);
      window.clearTimeout(timer.current);
    };
  }, [store]);

  const ui = useMemo<PageProps>(
    () => ({ state, act, notice, go, target: route.target, openDragon, openShards, closeModal, setBack }),
    [state, act, notice, go, route.target, openDragon, openShards, closeModal, setBack],
  );
  const dragon = dialog?.type === 'dragon' ? game.owned(state, dialog.id) : undefined;
  const label =
    dialog?.type === 'dragon'
      ? (game.SPECIES[dragon?.species ?? dialog.id]?.name ?? 'Дракон')
      : dialog?.type === 'shards'
        ? 'Ускорения времени'
        : dialog?.type === 'inventory'
          ? 'Запасы корма'
          : 'Как играть';
  return (
    <>
      <Header
        state={state}
        page={route.page}
        act={act}
        go={go}
        notice={notice}
        inventory={inventory}
        crystals={crystals}
        help={help}
      />
      <main id="main" className="layout">
        <Screens route={route} ui={ui} />
      </main>
      <footer className="site-footer">
        <span className="folio-mark">✧</span>
        <span id="save-status">{saved ? 'Прогресс сохранён на устройстве' : 'Сохранение недоступно'}</span>
      </footer>
      {dialog && (
        <Modal label={label} onClose={closeModal}>
          {dialog.type === 'dragon' && <DragonDetail id={dialog.id} {...ui} />}
          {dialog.type === 'shards' && <TimeShop {...ui} {...dialog.target} />}
          {dialog.type === 'inventory' && <Inventory state={state} />}
          {dialog.type === 'help' && <Help close={closeModal} />}
        </Modal>
      )}
      {createPortal(
        <div id="notice" role="status" aria-live="polite" className={message || !saved ? 'visible' : ''}>
          {!saved ? 'Устройству не удалось сохранить прогресс.' : message}
        </div>,
        document.body,
      )}
    </>
  );
}
