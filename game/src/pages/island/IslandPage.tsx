import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type MouseEvent } from 'react';
import { game } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { Building, CollectionFlight, type Collection } from './Building';
import { Landmark, Road, Terraces, scenery, mapExtent } from './Landscape';
import { Panels, type Panel } from './Panels';
import { Ghost, PlacementBar, placementKey } from './Placement';
import { Care } from './Residents';
import { useCamera } from './camera';
import { picture, sampleGround, type Draft, type Point } from './model';

export function IslandPage(page: PageProps) {
  const { state, act, notice, go, setBack } = page;
  const [timestamp, setTimestamp] = useState(Date.now),
    now = Math.max(timestamp, state.clockAt);
  const [panel, setPanel] = useState<Panel | null>(null),
    [draft, setDraft] = useState<Draft | null>(null);
  const [care, setCare] = useState<string | null>(null),
    [bite, setBite] = useState<{ id: string; time: number } | null>(null);
  const [built, setBuilt] = useState<number | null>(null),
    [collection, setCollection] = useState<Collection | null>(null);
  const camera = useCamera(),
    { view, world } = camera;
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
  const manage = (slot: number) => {
    setCare(null);
    setPanel({ kind: 'building', slot });
  };
  const selectDragon = useCallback(
    (id: string) => {
      notice('');
      setCare(id);
      // Keep touch interactions on the map; keyboard users can immediately act on their selection.
      if (document.activeElement?.matches(':focus-visible'))
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>('.dw-care [data-care-action]:enabled, .dw-care [data-care-close]')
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
  function dismissCare() {
    setCare(null);
    if (care) restore('[data-care-dragon="' + care + '"]');
  }
  function cancel() {
    setDraft(null);
    restore(draft?.slot == null ? '#build-open' : '[data-building="' + draft.slot + '"] .structure');
  }
  useEffect(() => {
    setBack(() => {
      if (panel) {
        setPanel(null);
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
    const rect = world.current!.getBoundingClientRect(),
      center = camera.getCenter();
    const ground = sampleGround(state, type, slot ?? null, center, rect.width / (rect.height || 1));
    const point = original ?? ground.suggestion ?? center;
    setDraft({
      type,
      slot: slot ?? null,
      original: original ? { x: original.x, y: original.y } : null,
      grid: ground.grid,
      end: ground.end,
      x: point.x,
      y: point.y,
    });
    setPanel(null);
    setCare(null);
    requestAnimationFrame(() => view.current?.focus({ preventScroll: true }));
  }
  function setPoint(p: Point) {
    if (!draft) return;
    const x = Math.max(0, Math.min(mapExtent - 4, p.x)),
      y = Math.max(0, Math.min(100, p.y));
    const checked = game.placementCheck(state, draft.type, x, y, draft.slot);
    setDraft({ ...draft, x: checked.x ?? x, y: checked.y ?? y });
  }
  function committed(slot: number) {
    setDraft(null);
    setBuilt(slot);
    restore('[data-building="' + slot + '"] .structure');
  }
  const placement = draft ? { draft, page, setPoint, locate: camera.locate, committed, cancel } : null;
  function collect(slot: number, event: MouseEvent<HTMLButtonElement>) {
    const info = game.buildingInfo(state, slot);
    if (!info) return;
    const start = event.currentTarget.getBoundingClientRect(),
      farm = info.kind === 'farm',
      focus = event.currentTarget === document.activeElement;
    const result = act((s) => (farm ? game.harvest(s, slot) : game.collectHabitat(s, slot)));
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
      setPoint(camera.locate(e.clientX, e.clientY));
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
              <Terraces open={state.territories} onPick={showTerritory} />
              <Road territories={state.territories} buildings={state.buildings} />
              {scenery}
              {state.buildings.map((b) => {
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
              <Landmark
                id="breeding-den"
                x={13}
                y={65}
                title="Логово разведения"
                deadline={state.breeding?.readyAt}
                now={now}
                onOpen={() => go('nursery', 'den')}
              />
              <Landmark
                id="hatchery"
                x={76}
                y={31}
                title="Инкубатор"
                deadline={state.egg?.readyAt}
                now={now}
                onOpen={() => go('nursery', 'hatchery')}
              />
              <Landmark
                id="ship"
                x={90}
                y={94}
                title="Экспедиции"
                now={now}
                onOpen={() => go('expeditions')}
              />
            </div>
            {placement && <Ghost {...placement} />}
          </div>
        </div>
      </div>
      {collection && <CollectionFlight key={collection.time} collection={collection} />}
      <div className="camera-tools" role="group" aria-label="Масштаб карты">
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
      <button
        id="build-open"
        className="build-trigger"
        onClick={() => {
          setCare(null);
          setPanel({ kind: 'catalog' });
        }}
      >
        <img src={picture('hammer')} alt="" />
        <span>Строить</span>
      </button>
      {placement && <PlacementBar {...placement} />}
      {panel && (
        <Panels
          page={page}
          panel={panel}
          now={now}
          close={() => setPanel(null)}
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
