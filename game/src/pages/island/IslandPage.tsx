import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type MouseEvent,
} from 'react';
import { facilities, game, tutorial } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { Building, CollectionFlight, type Collection } from './Building';
import { FirstSteps, type GuideAction } from './FirstSteps';
import { ExpeditionShip, Landmark, Road, Terraces, atlasSite, dock, scenery } from './Landscape';
import { Panels, type Panel } from './Panels';
import { Ghost, PlacementBar, placementKey } from './Placement';
import { Care } from './Residents';
import { useCamera } from './camera';
import { boundsFor, picture, placementGround, type Draft, type Point } from './model';

export function IslandPage(page: PageProps) {
  const { state, act, notice, go, setBack } = page;
  const territory = game.TERRITORIES.find((t) => page.target === 'island:' + t.id);
  const building = state.buildings.find((b) => page.target === 'building-' + b.slot);
  const targetX = territory?.x ?? building?.x;
  const targetY = territory?.y ?? building?.y;
  const [timestamp, setTimestamp] = useState(Date.now),
    now = Math.max(timestamp, state.clockAt);
  const [panel, setPanel] = useState<Panel | null>(() => {
      if (page.target === 'build') return { kind: 'catalog' };
      if (page.target?.startsWith('build:')) {
        const [, plan, dragonId] = page.target.split(':');
        if (Object.hasOwn(game.BUILDINGS, plan)) return { kind: 'catalog', plan, dragonId };
      }
      if (territory) return { kind: 'territory', id: territory.id };
      return building ? { kind: 'building', slot: building.slot } : null;
    }),
    [draft, setDraft] = useState<Draft | null>(null);
  const [care, setCare] = useState<string | null>(null),
    [bite, setBite] = useState<{ id: string; time: number } | null>(null);
  const [built, setBuilt] = useState<number | null>(null),
    [collection, setCollection] = useState<Collection | null>(null);
  const step = state.tutorial;
  const visibleTerritories = step
    ? state.territories
    : Math.max(
        state.territories,
        game.ISLAND_LEVELS.filter((level) => level <= game.playerLevel(state)).length,
      );
  const camera = useCamera(visibleTerritories),
    { view, world, center } = camera;
  const canBuild =
    !step ||
    Boolean(tutorial.buildPlan(state)) ||
    (tutorial.canBuild(state, 'den') && facilities.available(state, 'den') > 0);
  const shipAtPort = tutorial.shipDocked(state, now);
  const canSignal = tutorial.canCallShip(state);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    left: number;
    top: number;
    active: boolean;
  } | null>(null);
  const suppress = useRef(0),
    lastPick = useRef<{ time: number; x: number; y: number } | null>(null);
  const arranging = !!draft;
  useLayoutEffect(() => {
    if (targetX !== undefined && targetY !== undefined) center(targetX, targetY);
    else if (page.target === 'port' || step === 'open-expeditions' || (state.shipArrivalAt && !shipAtPort))
      center(dock.x + 5, dock.y - 6);
    else if (step === 'build-hatchery') center(50, 51);
  }, [center, page.target, step, state.shipArrivalAt, shipAtPort, targetX, targetY]);
  useEffect(() => {
    const update = () => setTimestamp(Date.now());
    let timer: ReturnType<typeof setInterval> | undefined;
    function sync() {
      clearInterval(timer);
      if (!document.hidden) {
        update();
        timer = setInterval(update, 1000);
      }
    }
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  useEffect(() => {
    document.body.classList.toggle('arranging-island', arranging);
    return () => document.body.classList.remove('arranging-island');
  }, [arranging]);
  useEffect(() => {
    if (bite) {
      const t = setTimeout(
        () => setBite(null),
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 240 : 1300,
      );
      return () => clearTimeout(t);
    }
  }, [bite]);
  useEffect(() => {
    if (collection) {
      const t = setTimeout(() => setCollection(null), 1100);
      return () => clearTimeout(t);
    }
  }, [collection]);
  useEffect(() => {
    if (built !== null) {
      const t = setTimeout(() => setBuilt(null), 450);
      return () => clearTimeout(t);
    }
  }, [built]);

  const dragons = useMemo(() => new Map(state.dragons.map((d) => [d.id, d])), [state.dragons]);
  const selectedDragon = care ? dragons.get(care) : null;
  const showTerritory = useCallback((id: string) => {
    setCare(null);
    setPanel({ kind: 'territory', id });
  }, []);
  const showPlot = useCallback((id: string, plot: string) => {
    setCare(null);
    setPanel({ kind: 'plot', id, plot });
  }, []);
  const manage = (slot: number, plot?: number) => {
    setCare(null);
    setPanel({ kind: 'building', slot, plot });
  };
  const selectDragon = useCallback(
    (id: string) => {
      notice('');
      setCare(id);
      // Keep touch interactions on the map and move keyboard focus into the food choices.
      if (document.activeElement?.matches(':focus-visible'))
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>('.dw-care .food-picker input:checked, .dw-care [data-care-close]')
            ?.focus({ preventScroll: true }),
        );
    },
    [notice],
  );
  function restore(selector: string) {
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }),
    );
  }
  function openCatalog() {
    setCare(null);
    setPanel({ kind: 'catalog' });
  }
  function guide(action: GuideAction) {
    switch (action) {
      case 'hatchery':
        go('nursery', 'hatchery');
        break;
      case 'nursery':
        go('nursery', 'den');
        break;
      case 'atlas':
        center(atlasSite.x, atlasSite.y);
        restore('.landmark.atlas .structure');
        break;
      case 'signal': {
        center(dock.x + 5, dock.y - 6);
        const result = act((draft) => tutorial.callShip(draft));
        notice(result.message);
        break;
      }
      case 'port':
        center(dock.x + 5, dock.y - 6);
        if (shipAtPort) restore('.landmark.ship .structure');
        break;
      default: {
        const site = state.buildings.find((building) => building.type === action);
        if (site) {
          center(site.x, site.y);
          manage(site.slot);
        }
      }
    }
  }
  function dismissCare() {
    setCare(null);
    if (care) restore('[data-care-dragon="' + care + '"]');
  }
  function cancel() {
    setDraft(null);
    restore(draft?.slot == null ? '#build-open' : '[data-building="' + draft.slot + '"] .structure');
  }
  function closePanel() {
    setPanel(null);
    if (panel?.kind === 'settle') restore('[data-building="' + panel.slot + '"] .structure');
    if (panel?.kind === 'demolish') restore('#build-open');
  }
  useEffect(() => {
    setBack(() => {
      if (panel?.kind === 'demolish') {
        setPanel({ kind: 'building', slot: panel.slot });
        return true;
      }
      if (panel) {
        closePanel();
        return true;
      }
      if (care) {
        dismissCare();
        return true;
      }
      if (draft) {
        cancel();
        return true;
      }
      return false;
    });
    return () => setBack(null);
  }, [setBack, panel, care, draft]);
  function place(type: string, slot?: number) {
    const original = slot === undefined ? null : game.buildingInfo(state, slot);
    const dragon =
      panel?.kind === 'catalog' && panel.dragonId ? game.owned(state, panel.dragonId) : undefined;
    const settler =
      slot === undefined &&
      game.BUILDINGS[type].kind === 'habitat' &&
      dragon &&
      game.habitatMatches(type, dragon)
        ? dragon.id
        : undefined;
    const rect = world.current!.getBoundingClientRect(),
      center = camera.getCenter();
    const depth = game.buildingFootprint(type, 0, 0).height / 2;
    const ground = placementGround(
      state,
      type,
      slot ?? null,
      original ? { x: original.x, y: original.y - depth } : center,
      rect.width / (rect.height || 1),
    );
    const raw = original?.legacyPosition
      ? (ground.suggestion ?? original)
      : (original ?? ground.suggestion ?? { x: center.x, y: center.y + depth });
    const spot = game.placementCheck(state, type, raw.x, raw.y, slot);
    setDraft({
      type,
      slot: slot ?? null,
      settleDragonId: settler,
      original: original ? { x: original.x, y: original.y } : null,
      grid: ground.grid,
      bounds: ground.bounds,
      x: spot.x ?? raw.x,
      y: spot.y ?? raw.y,
    });
    setPanel(null);
    setCare(null);
    requestAnimationFrame(() => view.current?.focus({ preventScroll: true }));
  }
  function setPoint(p: Point) {
    if (!draft) return;
    const mapBounds = boundsFor(visibleTerritories);
    const x = Math.max(mapBounds.x, Math.min(mapBounds.x + mapBounds.width, p.x)),
      y = Math.max(mapBounds.y, Math.min(mapBounds.y + mapBounds.height, p.y));
    const checked = game.placementCheck(state, draft.type, x, y, draft.slot);
    setDraft({ ...draft, x: checked.x ?? x, y: checked.y ?? y });
  }
  function committed(slot: number) {
    setDraft(null);
    setBuilt(slot);
    if (draft?.settleDragonId) setPanel({ kind: 'settle', slot, dragonId: draft.settleDragonId });
    else restore('[data-building="' + slot + '"] .structure');
  }
  const placement = draft ? { draft, page, setPoint, locate: camera.locate, committed, cancel } : null;
  function collect(slot: number, event: MouseEvent<HTMLButtonElement>) {
    const info = game.buildingInfo(state, slot);
    if (!info) return;
    const start = event.currentTarget.getBoundingClientRect(),
      farm = info.kind === 'farm',
      focus = event.currentTarget === document.activeElement;
    const result = act((s) => (farm ? game.harvestFarm(s, slot) : game.collectHabitat(s, slot)));
    notice(result.message);
    if (!result.ok) return;
    if (event.detail > 0) lastPick.current = { x: event.clientX, y: event.clientY, time: performance.now() };
    const amount = ('food' in result ? result.food : 'gold' in result ? result.gold : 0) || 0;
    setCollection({ slot, start, farm, amount, time: performance.now() });
    if (focus) restore('[data-building="' + slot + '"] .structure');
  }
  function pointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: e.currentTarget.scrollLeft,
      top: e.currentTarget.scrollTop,
      active: false,
    };
  }
  function pointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!e.buttons) {
      pointerUp(e);
      return;
    }
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!d.active && Math.hypot(dx, dy) < 6) return;
    d.active = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.classList.add('dragging');
    e.currentTarget.scrollLeft = d.left - dx;
    e.currentTarget.scrollTop = d.top - dy;
  }
  function pointerUp(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.active) suppress.current = performance.now() + 50;
    drag.current = null;
    e.currentTarget.classList.remove('dragging');
  }
  function clickMap(e: MouseEvent<HTMLDivElement>) {
    const last = lastPick.current,
      target = e.target as Element;
    if (
      (suppress.current && performance.now() < suppress.current) ||
      (last &&
        e.detail > 0 &&
        performance.now() - last.time < 350 &&
        Math.hypot(e.clientX - last.x, e.clientY - last.y) < 14)
    ) {
      e.stopPropagation();
      e.preventDefault();
      return;
    }
    if (placement && !target.closest('.placement-ghost')) {
      const point = camera.locate(e.clientX, e.clientY);
      const depth = game.buildingFootprint(placement.draft.type, 0, 0).height / 2;
      setPoint({ x: point.x, y: point.y + depth });
      e.stopPropagation();
      return;
    }
    if (care && !target.closest('[data-care-dragon]')) setCare(null);
  }
  return (
    <section className="island-screen" aria-label="Остров Рассвета">
      <div
        className="map-view"
        ref={view}
        tabIndex={0}
        aria-label="Карта острова. Для перемещения прокручивайте карту."
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerUp}
        onClickCapture={clickMap}
        onDragStart={(e) => e.preventDefault()}
        onKeyDown={(e) => placement && placementKey(e, placement)}
      >
        <div className="map-bed">
          <div className={'map-world' + (draft ? ' is-placing' : '')} ref={world}>
            <div style={{ display: 'contents' }} inert={arranging}>
              {!step && (
                <Terraces
                  open={state.territories}
                  visible={visibleTerritories}
                  cleared={state.clearedPlots}
                  onPick={showTerritory}
                  onPickPlot={showPlot}
                />
              )}
              <Road territories={state.territories} buildings={state.buildings} />
              {scenery}
              {state.buildings.map((b) => {
                if (b.kind === 'facility') {
                  const hatchery = b.type === 'hatchery';
                  const hatchlingNest = hatchery ? b.eggs.findIndex((egg) => egg?.hatchedDragonId) : -1;
                  const deadline = hatchery
                    ? b.eggs.reduce<number | undefined>(
                        (earliest, egg) => (egg ? Math.min(earliest ?? egg.readyAt, egg.readyAt) : earliest),
                        undefined,
                      )
                    : b.breeding?.readyAt;
                  return (
                    <Landmark
                      key={b.slot}
                      id={hatchery ? 'hatchery' : 'breeding-den'}
                      x={b.x}
                      y={b.y}
                      title={game.BUILDINGS[b.type].name}
                      deadline={deadline}
                      readyLabel={hatchlingNest >= 0 ? 'Детёныш' : undefined}
                      now={now}
                      slot={b.slot}
                      legacyPosition={b.legacyPosition}
                      origin={draft?.slot === b.slot}
                      onOpen={() => manage(b.slot)}
                      onReady={() =>
                        go(
                          'nursery',
                          facilities.target(b.type, b.slot, hatchlingNest >= 0 ? hatchlingNest : undefined),
                        )
                      }
                    />
                  );
                }
                const info = game.buildingInfo(state, b.slot, now);
                return (
                  info && (
                    <Building
                      key={b.slot}
                      info={info}
                      dragons={dragons}
                      paused={!!panel || arranging}
                      care={care}
                      bite={bite}
                      origin={draft?.slot === b.slot}
                      built={built === b.slot}
                      collection={collection}
                      select={selectDragon}
                      manage={manage}
                      collect={collect}
                    />
                  )
                );
              })}
              {tutorial.canEnter(state, 'atlas') && (
                <Landmark
                  id="atlas"
                  {...atlasSite}
                  title="Открыть атлас на острове"
                  now={now}
                  onOpen={() => go('atlas')}
                />
              )}
              {(state.shipArrivalAt > 0 || canSignal) && (
                <ExpeditionShip
                  key={state.shipArrivalAt}
                  arrivalAt={state.shipArrivalAt || null}
                  now={now}
                  onSignal={() => guide('signal')}
                  onOpen={() => go('expeditions')}
                />
              )}
            </div>
            {placement && <Ghost {...placement} />}
          </div>
        </div>
      </div>
      {collection && <CollectionFlight key={collection.time} collection={collection} />}
      {step && !placement && <FirstSteps step={step} sailing={!shipAtPort} onAction={guide} />}
      <div className="camera-tools" role="group" aria-label="Масштаб карты">
        {!step && canSignal && (
          <button onClick={() => guide('port')} aria-label="К причалу" title="К причалу">
            <Icon name="compass" size={19} />
          </button>
        )}
        <button
          data-camera="in"
          disabled={camera.zoom >= 1.59}
          onClick={() => camera.change('in')}
          aria-label="Приблизить"
        >
          <Icon name="plus" size={19} />
        </button>
        <button
          data-camera="out"
          disabled={camera.zoom <= 0.55}
          onClick={() => camera.change('out')}
          aria-label="Отдалить"
        >
          <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden>
            <path d="M5 12h14" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>
        <button data-camera="home" onClick={() => camera.change('home')} aria-label="К центру острова">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden
          >
            <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </div>
      {canBuild && (
        <button id="build-open" className="build-trigger" onClick={openCatalog}>
          <img src={picture('hammer')} alt="" />
          <span>Строить</span>
        </button>
      )}
      {placement && <PlacementBar {...placement} />}
      {panel && (
        <Panels
          page={page}
          panel={panel}
          now={now}
          close={closePanel}
          show={setPanel}
          place={place}
          center={camera.center}
        />
      )}
      {selectedDragon && (
        <Care
          key={selectedDragon.id}
          page={page}
          dragon={selectedDragon}
          biteAt={bite?.id === selectedDragon.id ? bite.time : null}
          onClose={dismissCare}
          onFed={() => setBite({ id: selectedDragon.id, time: performance.now() })}
        />
      )}
    </section>
  );
}
