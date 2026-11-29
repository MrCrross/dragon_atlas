import { Activity, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from 'zustand';
import { facilities, game, tutorial } from '../entities/game';
import type { GameStore } from '../features/game-session';
import type { Page, PageProps } from '../features/game-session';
import { IslandPage } from '../pages/island';
import { AtlasPage, DragonDetail } from '../pages/atlas';
import { NurseryPage } from '../pages/nursery';
import { ExpeditionsPage } from '../pages/expeditions';
import { closeNestedModal, Modal } from '../shared/ui/Modal';
import { Header, IslandNavigation } from '../widgets/navigation';
import { Inventory, TimeShop, type ShardTarget } from '../widgets/wallet';
import { Help } from '../widgets/help';
import { LevelUp } from './LevelUp';

type Dialog =
  | { type: 'dragon'; id: string }
  | { type: 'shards'; target: ShardTarget }
  | { type: 'help' | 'inventory' | 'menu' | 'new-game' | 'skip-tutorial' };
interface Location {
  page: Page;
  target?: string;
  previous?: Location;
}
interface Route extends Location {
  visit: number;
  seenAtlas: boolean;
}
declare global {
  interface Window {
    atlasBack?: () => boolean;
  }
}

// Keep navigation and notifications independent of the active screen's React tree.
const Screens = memo(function Screens({
  route,
  ui,
  onBattleActiveChange,
  onExit,
}: {
  route: Route;
  ui: PageProps;
  onBattleActiveChange: (active: boolean) => void;
  onExit: () => void;
}) {
  return (
    <>
      {route.seenAtlas && (
        <Activity mode={route.page === 'atlas' ? 'visible' : 'hidden'}>
          <AtlasPage {...ui} target={route.page === 'atlas' ? route.target : undefined} onExit={onExit} />
        </Activity>
      )}
      {route.page === 'home' && <IslandPage key={route.visit} {...ui} />}
      {route.page === 'nursery' && <NurseryPage key={route.visit} {...ui} onExit={onExit} />}
      {route.page === 'expeditions' && (
        <ExpeditionsPage
          key={route.visit}
          {...ui}
          onExit={onExit}
          onBattleActiveChange={onBattleActiveChange}
        />
      )}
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
  const [battleActive, setBattleActive] = useState(false);
  const hatchlingWaiting =
    route.page === 'nursery' && facilities.jobs(state).some((job) => job.hatchedDragonId);
  const pendingLevel =
    !battleActive && !hatchlingWaiting && state.seenPlayerLevel < game.playerLevel(state)
      ? state.seenPlayerLevel + 1
      : null;
  const toast = !saved ? 'Устройству не удалось сохранить прогресс.' : pendingLevel === null ? message : '';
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
  const closeLevel = useCallback(() => act(game.acknowledgePlayerLevel), [act]);
  const openDragon = useCallback((id: string) => setDialog({ type: 'dragon', id }), []);
  const openShards = useCallback<PageProps['openShards']>(
    (kind, targetId, onReturn, index, cropReadyAt) => {
      if (store.getState().world.tutorial) {
        notice('Ускорения откроются после первых шагов.');
        return;
      }
      setDialog({ type: 'shards', target: { kind, targetId, onReturn, index, cropReadyAt } });
    },
    [store, notice],
  );
  const inventory = useCallback(() => setDialog({ type: 'inventory' }), []);
  const crystals = useCallback(() => openShards(), [openShards]);
  const openMenu = useCallback(() => setDialog({ type: 'menu' }), []);
  function startNewGame() {
    if (!store.getState().startNewGame()) {
      notice('Не удалось сохранить новую игру. Повторите попытку.');
      return;
    }
    setRoute((old) => ({ page: 'home', visit: old.visit + 1, seenAtlas: false }));
    closeModal();
    window.scrollTo(0, 0);
    notice('Новая игра началась.');
  }
  function skipTutorial() {
    const result = act(tutorial.skip);
    closeModal();
    notice(result.message);
  }
  const go = useCallback(
    (page: Page, target?: string) => {
      const session = store.getState();
      if (!tutorial.canEnter(session.world, page, target)) {
        notice('Этот раздел откроется по ходу обучения.');
        return;
      }
      if (session.world.tutorial) session.act((draft) => tutorial.visit(draft, page, target));
      setDialog(null);
      setRoute((old) => {
        let previous = old.previous;
        const orderingEgg =
          page === 'atlas' && old.page === 'nursery' && facilities.allowedTarget(target)?.type === 'hatchery';
        if (orderingEgg) {
          previous = { page: old.page, target, previous };
        } else if (page !== old.page && page !== 'home') {
          let ancestor = old.previous;
          while (ancestor && ancestor.page !== page) ancestor = ancestor.previous;
          // Island targets open a panel on entry. Only the port is a camera destination.
          const returnTarget = old.page === 'home' && old.target !== 'port' ? undefined : old.target;
          previous = ancestor ? ancestor.previous : { page: old.page, target: returnTarget, previous };
        }
        return {
          page,
          target,
          previous: page === 'home' ? undefined : previous,
          visit: old.visit + 1,
          seenAtlas: old.seenAtlas || page === 'atlas',
        };
      });
      window.scrollTo(0, 0);
    },
    [store, notice],
  );
  const exitSection = useCallback(() => {
    const world = store.getState().world;
    setRoute((old) => {
      const previous = old.previous;
      const location =
        previous && tutorial.canEnter(world, previous.page, previous.target)
          ? previous
          : { page: 'home' as const };
      return { ...location, visit: old.visit + 1, seenAtlas: old.seenAtlas };
    });
    window.scrollTo(0, 0);
  }, [store]);
  useLayoutEffect(() => {
    document.body.dataset.page = route.page;
    document.body.classList.toggle('on-island', route.page === 'home');
    return () => {
      delete document.body.dataset.page;
      document.body.classList.remove('on-island');
    };
  }, [route.page]);
  useEffect(() => {
    function back() {
      if (pendingLevel !== null) {
        closeLevel();
        return true;
      }
      if (closeNestedModal()) return true;
      if (dialog) {
        closeModal();
        return true;
      }
      if (backHandler.current?.()) return true;
      if (route.page !== 'home') {
        exitSection();
        return true;
      }
      return false;
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented && back()) event.preventDefault();
    }
    window.atlasBack = back;
    document.addEventListener('keydown', onKey);
    return () => {
      delete window.atlasBack;
      document.removeEventListener('keydown', onKey);
    };
  }, [pendingLevel, closeLevel, route.page, dialog, exitSection, closeModal]);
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
  const automaticProduction = state.buildings.some(
    (b) =>
      (b.kind === 'farm' && b.workerId && b.plots.some((plot) => plot.repeatId)) ||
      (b.kind === 'habitat' && b.level >= game.HABITAT_AUTO_LEVEL && b.residents.length > 0),
  );
  useEffect(() => {
    if (!automaticProduction) return;
    function update() {
      if (!document.hidden) store.getState().refreshProduction();
    }
    update();
    const interval = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, [automaticProduction, store]);

  const ui = useMemo<PageProps>(
    () => ({ state, act, notice, go, target: route.target, openDragon, openShards, closeModal, setBack }),
    [state, act, notice, go, route.target, openDragon, openShards, closeModal, setBack],
  );
  return (
    <>
      {route.page === 'home' && (
        <Header
          state={state}
          act={act}
          notice={notice}
          inventory={inventory}
          crystals={crystals}
          openMenu={openMenu}
        />
      )}
      <main id="main" className={route.page === 'expeditions' ? 'layout expedition-layout' : 'layout'}>
        <Screens route={route} ui={ui} onExit={exitSection} onBattleActiveChange={setBattleActive} />
      </main>
      {route.page === 'home' && <IslandNavigation state={state} go={go} />}
      {dialog?.type === 'dragon' && (
        <DragonDetail id={dialog.id} {...ui} target={route.page === 'atlas' ? route.target : undefined} />
      )}
      {dialog?.type === 'shards' && <TimeShop {...ui} {...dialog.target} />}
      {dialog?.type === 'inventory' && <Inventory state={state} close={closeModal} />}
      {dialog?.type === 'help' && <Help close={closeModal} />}
      {dialog?.type === 'menu' && (
        <Modal label="Меню игры" onClose={closeModal} className="menu-dialog">
          <div className="menu-copy">
            <div className="menu-actions">
              <button className="btn secondary" onClick={() => setDialog({ type: 'help' })}>
                Как играть
              </button>
              <button className="btn secondary" onClick={() => setDialog({ type: 'new-game' })}>
                Новая игра
              </button>
              {state.tutorial && (
                <button className="btn secondary" onClick={() => setDialog({ type: 'skip-tutorial' })}>
                  Пропустить обучение
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
      {dialog?.type === 'skip-tutorial' && (
        <Modal label="Пропустить обучение?" onClose={closeModal} className="menu-dialog">
          <div className="menu-copy">
            <p>Подсказки исчезнут. Постройки, драконы и текущие таймеры сохранятся.</p>
            <div className="menu-actions">
              <button className="btn secondary" onClick={openMenu}>
                Отмена
              </button>
              <button className="btn" onClick={skipTutorial}>
                Пропустить
              </button>
            </div>
          </div>
        </Modal>
      )}
      {dialog?.type === 'new-game' && (
        <Modal label="Начать новую игру?" onClose={closeModal} className="menu-dialog">
          <div className="menu-copy">
            <p>Текущий прогресс будет удалён. Вы начнёте с нового острова.</p>
            <div className="menu-actions">
              <button className="btn secondary" onClick={openMenu}>
                Отмена
              </button>
              <button className="btn danger" onClick={startNewGame}>
                Начать заново
              </button>
            </div>
          </div>
        </Modal>
      )}
      {pendingLevel !== null && (
        <LevelUp
          key={pendingLevel}
          level={pendingLevel}
          state={state}
          close={closeLevel}
          go={(page, target) => {
            closeLevel();
            go(page, target);
          }}
        />
      )}
      {createPortal(
        <div id="notice" role="status" aria-live="polite" className={toast ? 'visible' : ''}>
          {toast}
        </div>,
        document.body,
      )}
    </>
  );
}
