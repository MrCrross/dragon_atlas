import { Fragment, memo, useState, type CSSProperties } from 'react';
import { game, tutorial, type GameState } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
import { boundsFor, duration, mapLayer, picture, type Point, type Territory } from './model';

export function position({ x, y }: Point): CSSProperties {
  // Reserve the lowest layers for the landscape, including on islands with negative y.
  return { left: x + '%', top: y + '%', zIndex: 400 + Math.round(y * 2) };
}

const joints = [
  [44, 51],
  [49, 51],
  [54, 49],
  [58, 46],
  [62, 42],
  [68, 38],
  [73, 34],
  [56, 56],
  [60, 60],
  [66, 64.5],
  [73, 69],
  [79, 72],
];
const network =
  'M44 51 Q49 52 54 49 Q60 45 62 42 Q64 40 68 38 Q72 36 76 30 M49 51 Q51 51 56 56 L60 60 Q66 66 73 69 Q79 71 84 77';

function bridgeEnds(t: Territory) {
  const from = game.TERRITORIES.find((other) => other.id === t.bridgeFrom);
  const origin = from ?? { x: 50, y: 50 };
  const side = Math.sign(t.x - origin.x);
  if (side) {
    const shore = from ? 0.43 : 0.41;
    const home = from
      ? { x: from.x + side * from.width * shore, y: from.y - from.height * 0.06 }
      : { x: 50 + side * 40, y: 46 };
    return { origin, home, island: { x: t.x - side * t.width * shore, y: t.y - t.height * 0.06 } };
  }
  const north = t.y < origin.y;
  return {
    origin,
    home: { x: 50, y: north ? 18 : 77 },
    island: { x: t.x, y: t.y + t.height * (north ? 0.27 : -0.31) },
  };
}

export const Road = memo(function Road({
  buildings,
  territories,
}: Pick<GameState, 'buildings' | 'territories'>) {
  const sections = game.TERRITORIES.slice(0, territories);
  const roads = buildings.map((b) => {
    const territory = sections[game.territoryAt(b.x, b.y)];
    const distance = (p: number[]) => ((b.x - p[0]) * 1.5) ** 2 + (b.y - p[1]) ** 2;
    const [x, y] = territory
      ? [territory.x, territory.y]
      : joints.reduce((a, p) => (distance(a) < distance(p) ? a : p));
    return 'M' + b.x + ' ' + (b.y - 1) + ' Q' + Math.round((b.x + x) / 2) + ' ' + b.y + ' ' + x + ' ' + y;
  });
  const trails = sections.map((t) => {
    const { home, island, origin } = bridgeEnds(t);
    return `M${origin.x} ${origin.y} L${home.x} ${home.y} M${island.x} ${island.y} L${t.x} ${t.y}`;
  });
  const d = [network, ...roads, ...trails].join(' ');
  return (
    <svg
      className="island-lanes"
      {...mapLayer(boundsFor(territories))}
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} stroke="#929046" strokeWidth="1.62" opacity=".45" />
        <path d={d} stroke="#cfb673" strokeWidth="1.42" opacity=".88" />
        <path d={d} stroke="#ebcd85" strokeWidth="1.08" opacity=".92" />
        <path d={d} stroke="#fbedb4" strokeWidth=".31" strokeDasharray=".22 .79 .55 1.3" opacity=".65" />
      </g>
    </svg>
  );
});

function Bridge({ t }: { t: Territory }) {
  const { home, island } = bridgeEnds(t);
  const [start, end] = home.x <= island.x ? [home, island] : [island, home];
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const steps = Math.max(1, Math.round(length * 1.5));
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const f = i / steps;
    return { x: f * length, y: Math.sin(f * Math.PI) * 0.66 };
  });
  const line = (offset: number, sag = 0) =>
    points
      .map(
        ({ x, y }, i) => (i ? 'L' : 'M') + x + ' ' + (y + offset + sag * Math.sin((Math.PI * (i % 5)) / 5)),
      )
      .join(' ');
  const rope = line(-3.7, 0.38) + ' ' + line(-0.92, 0.38);
  return (
    <svg
      aria-hidden="true"
      className="territory-bridge"
      {...mapLayer({
        x: Math.min(start.x, end.x) - 5,
        y: Math.min(start.y, end.y) - 5,
        width: Math.abs(dx) + 10,
        height: Math.abs(dy) + 10,
      })}
      preserveAspectRatio="none"
    >
      <g fill="none" transform={`translate(${start.x} ${start.y}) rotate(${angle})`}>
        <path d={line(0.28)} stroke="#705033" strokeWidth="3.35" />
        {points.map(({ x, y }, i) => (
          <Fragment key={i}>
            <path
              d={'M' + x + ' ' + (y - 1.35) + 'l.35 2.7'}
              stroke={i % 3 ? '#dca261' : '#be804a'}
              strokeWidth={length / steps - 0.08}
            />
            {(i % 5 === 0 || i === steps) && (
              <path
                d={'M' + x + ' ' + (y + 1.5) + 'l-.12 -2.55M' + x + ' ' + (y - 1.3) + 'l-.12 -2.55'}
                stroke="#715031"
                strokeWidth=".42"
              />
            )}
          </Fragment>
        ))}
        <path d={rope} stroke="#80623d" strokeWidth=".36" />
        <path d={rope} stroke="#f6d991" strokeWidth=".19" />
      </g>
    </svg>
  );
}

export const Terraces = memo(function Terraces({
  open,
  visible,
  cleared,
  onPick,
  onPickPlot,
}: {
  open: number;
  visible: number;
  cleared: string[];
  onPick: (id: string) => void;
  onPickPlot: (islandId: string, plotId: string) => void;
}) {
  return (
    <>
      {game.TERRITORIES.slice(0, visible).map((t, i) => {
        const locked = i >= open;
        return (
          <Fragment key={t.id}>
            <img
              className={'terrace-art island-color-' + t.id + (locked ? ' unexplored' : '')}
              src={picture(t.art)}
              alt=""
              draggable={false}
              style={{
                left: t.x - t.width / 2 + '%',
                top: t.y - t.height / 2 + '%',
                width: t.width + '%',
                height: t.height + '%',
              }}
            />
            {!locked && <Bridge t={t} />}
            {t.plots
              .filter((plot) => !cleared.includes(plot.id))
              .map((plot) => {
                const style = { ...position(plot), width: 2 * plot.radius + '%' };
                const art = <img alt="" draggable={false} src={picture('clearing-' + plot.kind)} />;
                return locked ? (
                  <div key={plot.id} className="plot-obstacle unavailable" style={style} aria-hidden>
                    {art}
                  </div>
                ) : (
                  <button
                    key={plot.id}
                    className="plot-obstacle"
                    style={style}
                    data-plot={plot.id}
                    aria-label={'Расчистить участок «' + plot.name + '» за ' + plot.cost + ' золота'}
                    onClick={() => onPickPlot(t.id, plot.id)}
                  >
                    {art}
                    <span className="plot-price">
                      <Icon name="coin" size={14} />
                      {plot.cost}
                    </span>
                  </button>
                );
              })}
            <button
              data-territory={t.id}
              className={'territory-sign' + (locked ? ' locked' : '')}
              style={{ left: t.x + '%', top: (locked ? t.y : t.y + t.height * 0.33) + '%' }}
              onClick={() => onPick(t.id)}
              aria-label={
                i > open
                  ? 'Сначала купите остров «' + game.TERRITORIES[i - 1].name + '»'
                  : locked
                    ? t.name + ' · ' + t.cost + ' золота'
                    : t.name
              }
            >
              <Icon name={locked ? 'lock' : 'pin'} size={15} />
              <span>{t.name}</span>
              {i === open && (
                <span className="sign-price">
                  <Icon name="coin" size={14} />
                  {t.cost}
                </span>
              )}
            </button>
          </Fragment>
        );
      })}
    </>
  );
});

export const scenery = (
  <>
    {[
      ['berry-tree', 88, 51, 9.4],
      ['port-steps', 84.6, 82.8, 6.6],
    ].map(([id, x, y, width]) => (
      <img
        key={id}
        className="map-scenery"
        alt=""
        draggable={false}
        src={picture(String(id))}
        style={{ ...position({ x: Number(x), y: Number(y) }), width: width + '%' }}
      />
    ))}
  </>
);

type SiteProps = {
  id: 'ship' | 'breeding-den' | 'hatchery' | 'atlas';
  title: string;
  x: number;
  y: number;
  onOpen: () => void;
  deadline?: number;
  readyLabel?: string;
  now: number;
  slot?: number;
  legacyPosition?: boolean;
  origin?: boolean;
  onReady?: () => void;
};
export function Landmark({
  id,
  title,
  x,
  y,
  onOpen,
  deadline,
  readyLabel,
  now,
  slot,
  legacyPosition,
  origin,
  onReady,
}: SiteProps) {
  const facility = id === 'hatchery' ? 'hatchery' : id === 'breeding-den' ? 'den' : undefined;
  const ready = deadline !== undefined && now >= deadline;
  const note = ready
    ? (readyLabel ?? (id === 'hatchery' ? 'Вылупить' : 'Перенести'))
    : duration((deadline ?? now) - now);
  return (
    <div
      className={
        'map-object landmark ' +
        id +
        (facility && !legacyPosition ? ' grid-building' : '') +
        (origin ? ' move-origin' : '')
      }
      data-building={slot}
      style={position({ x, y })}
    >
      <button
        className="structure"
        data-nursery-site={facility}
        data-go={id === 'ship' ? 'expeditions' : id === 'atlas' ? 'atlas' : undefined}
        onClick={onOpen}
        aria-label={title}
      >
        <img
          draggable={false}
          src={picture(id === 'atlas' ? 'waypost' : id === 'hatchery' && !deadline ? 'hatchery-empty' : id)}
          alt=""
        />
        {id === 'atlas' && (
          <span className="atlas-marker">
            <Icon name="book" size={17} />
          </span>
        )}
        <span className="map-caption">{id === 'atlas' ? 'Атлас' : title}</span>
      </button>
      {facility && !!deadline && (
        <div className={'map-yield nest-flag' + (ready ? ' ready' : '')} id={facility + '-flag'}>
          <button
            className="yield-bubble"
            data-nursery-site={facility}
            onClick={onReady ?? onOpen}
            aria-label={title + ' · ' + note}
          >
            <img alt="" src={picture('egg')} />
            <small>{note}</small>
          </button>
        </div>
      )}
    </div>
  );
}

export const atlasSite = { x: 51.5, y: 51 };
export const dock = { x: 90, y: 94 };

export function ExpeditionShip({
  arrivalAt,
  now,
  onOpen,
  onSignal,
}: {
  arrivalAt: number | null;
  now: number;
  onOpen: () => void;
  onSignal: () => void;
}) {
  const [delay] = useState(() =>
    arrivalAt === null ? 0 : Math.max(0, Math.min(tutorial.voyageMs, now - arrivalAt + tutorial.voyageMs)),
  );
  if (arrivalAt !== null && now >= arrivalAt)
    return <Landmark id="ship" {...dock} title="Экспедиционный корабль" now={now} onOpen={onOpen} />;
  return (
    <div className="map-object ship at-sea" style={position(dock)}>
      <img className="pier-art" src={picture('ship')} alt="" draggable={false} />
      {arrivalAt === null && (
        <button className="dock-signal" aria-label="Подать сигнал с причала" onClick={onSignal}>
          <Icon name="compass" size={16} /> Подать сигнал
        </button>
      )}
      {arrivalAt !== null && (
        <img
          className="sailing-art"
          src={picture('ship')}
          alt=""
          draggable={false}
          style={{ animationDuration: tutorial.voyageMs + 'ms', animationDelay: -delay + 'ms' }}
        />
      )}
    </div>
  );
}
