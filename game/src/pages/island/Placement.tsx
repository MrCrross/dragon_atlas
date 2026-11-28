import { FoodMark } from '../../entities/food';
import { useEffect, useRef, type PointerEvent, type KeyboardEvent } from 'react';
import { game } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { mapLayer, picture, sprite, type Draft, type Point } from './model';

type PlacementProps = {
  draft: Draft;
  page: PageProps;
  setPoint: (point: Point) => void;
  locate: (x: number, y: number) => Point;
  committed: (slot: number) => void;
  cancel: () => void;
};
function useSpot({ draft, page }: PlacementProps) {
  const check = game.placementCheck(page.state, draft.type, draft.x, draft.y, draft.slot);
  const unchanged = draft.original?.x === draft.x && draft.original?.y === draft.y;
  return { check, unchanged };
}
export function commitPlacement(p: PlacementProps) {
  const { draft, page } = p;
  if (draft.original?.x === draft.x && draft.original?.y === draft.y) return;
  const result = page.act((s) =>
    draft.slot === null
      ? game.buildAt(s, draft.type, draft.x, draft.y)
      : game.moveBuilding(s, draft.slot, draft.x, draft.y),
  );
  page.notice(result.message);
  if (result.ok && 'building' in result && result.building) p.committed(result.building.slot);
}
const arrows: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};
export function placementKey(e: KeyboardEvent<HTMLDivElement>, p: PlacementProps) {
  if (e.target !== e.currentTarget) return;
  const delta = arrows[e.key];
  if (delta) {
    e.preventDefault();
    const step = game.PLACEMENT_STEP * (e.shiftKey ? 3 : 1);
    p.setPoint({
      x: p.draft.x + delta.x * step,
      y: p.draft.y + delta.y * step,
    });
    e.currentTarget
      .querySelector('.placement-ghost')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    commitPlacement(p);
  }
}
export function Ghost(p: PlacementProps) {
  const { draft, locate, setPoint, page } = p,
    { check } = useSpot(p);
  const plan = game.BUILDINGS[draft.type],
    held = useRef<{ id: number; offset: Point } | null>(null);
  const footprint = game.buildingFootprint(draft.type, draft.x, draft.y);
  const info = draft.slot === null ? null : game.buildingInfo(page.state, draft.slot);
  function grab(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || e.isPrimary === false) return;
    e.stopPropagation();
    const at = locate(e.clientX, e.clientY);
    held.current = { id: e.pointerId, offset: { x: draft.x - at.x, y: draft.y - at.y } };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.classList.add('held');
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (held.current?.id !== e.pointerId) return;
    const at = locate(e.clientX, e.clientY);
    setPoint({ x: at.x + held.current.offset.x, y: at.y + held.current.offset.y });
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (held.current?.id === e.pointerId) {
      held.current = null;
      e.currentTarget.classList.remove('held');
    }
  }
  return (
    <>
      <svg className="placement-grid" aria-hidden {...mapLayer(draft.bounds)} preserveAspectRatio="none">
        <defs>
          <pattern id="island-tiles" patternUnits="userSpaceOnUse" width="4" height="3.4">
            <path className="placement-mesh" d="M0 0 4 3.4M0 3.4 4 0" />
          </pattern>
        </defs>
        <path className="placement-cells" d={draft.grid} />
        <path fill="url(#island-tiles)" d={draft.grid} />
      </svg>
      <svg
        className={'placement-base' + (check.ok ? '' : ' blocked')}
        style={mapLayer(footprint).style}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path d="M50 0 100 50 50 100 0 50Z" />
      </svg>
      <div
        className={
          'map-object grid-building placement-ghost ' +
          (plan.kind === 'farm' ? 'farm' : plan.id === 'den' ? 'breeding-den' : plan.id) +
          (check.ok ? '' : ' blocked')
        }
        aria-hidden
        style={{ left: draft.x + '%', top: draft.y + '%' }}
        onPointerDown={grab}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onClick={(e) => e.stopPropagation()}
      >
        <img
          className="ghost-art"
          alt=""
          draggable={false}
          src={sprite(info || { type: draft.type, level: 1 })}
        />
        {plan.kind === 'farm' && plan.element && (
          <span className="farm-map-mark">
            <FoodMark element={plan.element} />
          </span>
        )}
        <span className="ghost-handle">
          <Icon name="move" size={14} />
        </span>
      </div>
    </>
  );
}
export function PlacementBar(p: PlacementProps) {
  const { draft, cancel } = p,
    { check, unchanged } = useSpot(p),
    plan = game.BUILDINGS[draft.type];
  const bar = useRef<HTMLElement>(null);
  const actions = useRef({ commit: () => commitPlacement(p), cancel });
  useEffect(() => {
    actions.current = { commit: () => commitPlacement(p), cancel };
  }, [p, cancel]);
  // Android WebView can suppress the click immediately following a drag.
  useEffect(() => {
    const node = bar.current!;
    let press: { button: HTMLButtonElement; x: number; y: number; id: number } | null = null;
    function start(e: TouchEvent) {
      const button = (e.target as Element).closest('button'),
        t = e.touches[0];
      press =
        button && !button.disabled && e.touches.length === 1
          ? { button, x: t.clientX, y: t.clientY, id: t.identifier }
          : null;
    }
    function reset() {
      press = null;
    }
    function end(e: TouchEvent) {
      const p = press;
      press = null;
      const t = e.changedTouches[0];
      if (
        !p ||
        !t ||
        e.touches.length ||
        t.identifier !== p.id ||
        p.button.disabled ||
        Math.hypot(t.clientX - p.x, t.clientY - p.y) > 10 ||
        !p.button.contains(document.elementFromPoint(t.clientX, t.clientY))
      )
        return;
      e.preventDefault();
      if (p.button.id === 'confirm-place') actions.current.commit();
      else actions.current.cancel();
    }
    node.addEventListener('touchstart', start, { passive: true });
    node.addEventListener('touchend', end, { passive: false });
    node.addEventListener('touchcancel', reset);
    return () => {
      node.removeEventListener('touchstart', start);
      node.removeEventListener('touchend', end);
      node.removeEventListener('touchcancel', reset);
    };
  }, []);
  return (
    <section ref={bar} id="place-prompt" aria-label="Размещение постройки">
      <span className="place-emblem" aria-hidden>
        <Icon name="pin" size={24} />
      </span>
      <div className="place-copy">
        <small className="place-mode">{draft.slot === null ? 'Строительство' : 'Перенос'}</small>
        <strong>{plan.name}</strong>
        <span className={'place-status' + (check.ok ? '' : ' place-error')} role="status">
          {!check.ok
            ? check.message
            : unchanged
              ? 'Укажите новое место на карте'
              : 'Коснитесь земли или перетащите постройку'}
        </span>
      </div>
      <button
        id="confirm-place"
        aria-label={
          draft.slot === null ? (plan.cost ? `Построить за ${plan.cost} золота` : 'Построить') : 'Переместить'
        }
        disabled={!check.ok || unchanged}
        onClick={() => commitPlacement(p)}
      >
        <Icon name="check" size={18} />
        {draft.slot === null ? 'Построить' : 'Переместить'}
        {draft.slot === null && plan.cost > 0 && (
          <span className="place-price">
            <img alt="золота" src={picture('coin')} />
            {plan.cost}
          </span>
        )}
      </button>
      <button
        className="cancel-placement"
        id="cancel-place"
        aria-label="Отменить размещение"
        onClick={cancel}
      >
        <Icon name="close" size={18} />
      </button>
    </section>
  );
}
