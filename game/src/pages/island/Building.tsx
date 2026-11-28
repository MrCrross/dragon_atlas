import { FoodMark } from '../../entities/food';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { DragonPortrait, type DragonLane } from '../../entities/dragon';
import { game, type Dragon } from '../../entities/game';
import { Resident } from './Residents';
import { duration, picture, sprite, number, type BuildingInfo } from './model';
import { position } from './Landscape';

export type Collection = { slot: number; amount: number; farm: boolean; start: DOMRect; time: number };
const buildingLevels = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const floors: readonly (readonly DragonLane[])[] = [
  [[29, 70, 64, 79, 36]],
  [
    [24, 38, 69, 82, 30],
    [62, 77, 63, 74, 28],
  ],
  [
    [25, 34, 78, 83, 25],
    [66, 75, 78, 83, 25],
    [48, 52, 55, 58, 21],
  ],
];
function StructureArt({ url }: { url: string }) {
  const [previous, setPrevious] = useState<string | null>(null),
    [last, setLast] = useState(url);
  if (last !== url) {
    setLast(url);
    setPrevious(last);
  }
  useEffect(() => {
    if (!previous) return;
    const timer = setTimeout(() => setPrevious(null), 600);
    return () => clearTimeout(timer);
  }, [previous]);
  return (
    <>
      <img className="structure-art" draggable={false} src={url} alt="" />
      {previous && (
        <img
          key={previous}
          className="farm-growth-previous fading"
          alt=""
          aria-hidden
          src={previous}
          draggable={false}
          onAnimationEnd={() => setPrevious(null)}
        />
      )}
    </>
  );
}
type BuildingProps = {
  info: BuildingInfo;
  dragons: Map<string, Dragon>;
  care: string | null;
  bite: { id: string; time: number } | null;
  paused: boolean;
  origin: boolean;
  built: boolean;
  collection: Collection | null;
  manage: (slot: number, plot?: number) => void;
  collect: (slot: number, e: MouseEvent<HTMLButtonElement>) => void;
  select: (id: string) => void;
};
export function Building({
  info,
  dragons,
  care,
  bite,
  paused,
  origin,
  built,
  collection,
  manage,
  collect,
  select,
}: BuildingProps) {
  const plan = game.BUILDINGS[info.type],
    farm = plan.kind === 'farm';
  const autoGold = info.kind === 'habitat' && info.level >= game.HABITAT_AUTO_LEVEL;
  const amount = farm ? info.readyFood : info.storedGold;
  const worker = info.workerId ? dragons.get(info.workerId) : undefined;
  const freePlot = info.plots.findIndex((plot) => !plot.cropId && !plot.repeatId);
  const name = plan.name + ' № ' + (info.slot + 1);
  const action = amount
    ? 'Собрать ' +
      number(amount) +
      (farm
        ? info.readyPlots === 1 && info.cropId
          ? ' · ' + game.FOODS[game.CROPS[info.cropId].foodId].name
          : ' корма'
        : ' золота')
    : '';
  const caption =
    action ||
    (farm && info.cropId ? game.CROPS[info.cropId].name + ' · ' + duration(info.remainingMs) : name);
  const residents = info.residents.flatMap((id) => dragons.get(id) ?? []);
  const lanes = floors[Math.min(floors.length, residents.length) - 1] || [];
  return (
    <div
      data-building={info.slot}
      className={
        'map-object built ' +
        (info.legacyPosition ? '' : 'grid-building ') +
        (farm ? 'farm' : game.habitatStyle(info.type)) +
        (origin ? ' move-origin' : '') +
        (built ? ' just-built' : '')
      }
      style={position(info)}
    >
      <button
        className="structure"
        data-plot={info.slot}
        aria-label={
          name + ', уровень ' + info.level + ' · ' + (action || (info.cropId ? caption : 'Открыть'))
        }
        onClick={(e) => (amount ? collect(info.slot, e) : manage(info.slot))}
      >
        {farm ? (
          <StructureArt url={sprite(info)} />
        ) : (
          <img className="structure-art" draggable={false} src={sprite(info)} alt="" />
        )}
        {(farm || info.type.startsWith('home-')) && plan.element && (
          <span className="farm-map-mark" title={plan.element}>
            <FoodMark element={plan.element} />
          </span>
        )}
        {worker && (
          <span className="farm-worker-mark" title={game.dragonLabel(worker) + ' работает на ферме'}>
            <DragonPortrait species={worker.species} level={worker.level} draggable={false} />
          </span>
        )}
        {farm && info.cropId && !amount && (plan.element || info.level >= game.FARM_PLOT_LEVELS[1]) && (
          <span className="farm-map-growth" aria-hidden="true">
            <span style={{ width: info.cropProgress * 100 + '%' }} />
          </span>
        )}
        {info.level > 1 && <span className="building-level">{buildingLevels[info.level]}</span>}
        <span className="map-caption">{caption}</span>
      </button>
      {residents.length > 0 && (
        <span className="dw-floor">
          {residents.map((d, index) => (
            <Resident
              key={d.id}
              dragon={d}
              lane={lanes[index]}
              index={index}
              selected={care === d.id}
              paused={paused}
              biteAt={bite?.id === d.id ? bite.time : null}
              onSelect={select}
            />
          ))}
        </span>
      )}
      <div className="map-yield">
        <button
          hidden={!amount}
          className={'yield-token ' + (farm ? 'ripe' : 'gold')}
          data-pick={info.slot}
          data-amount={amount}
          aria-label={action + ' · ' + name}
          title={action}
          onClick={(e) => collect(info.slot, e)}
        >
          <span className="token-figure">
            <img src={picture(farm ? 'fruit' : 'coin')} alt="" draggable={false} />
          </span>
          <span className="token-amount">{number(amount)}</span>
        </button>
        {farm && (
          <button
            hidden={!!amount || freePlot === -1}
            className="yield-bubble sow"
            data-plot={info.slot}
            aria-label={'Выбрать семена для фермы № ' + (info.slot + 1)}
            onClick={() => manage(info.slot, freePlot)}
          >
            <img draggable={false} alt="" src={picture('seed')} />
          </button>
        )}
      </div>
      <button
        hidden={!amount && !autoGold}
        className="map-manage"
        data-plot={info.slot}
        aria-label={'Управление: ' + name}
        title="Управление постройкой"
        onClick={() => manage(info.slot)}
      >
        <span aria-hidden>•••</span>
      </button>
      {collection?.slot === info.slot && (
        <span key={collection.time} className="yield-pop" aria-hidden>
          +{number(collection.amount)}
        </span>
      )}
    </div>
  );
}
export function CollectionFlight({ collection }: { collection: Collection }) {
  const layer = useRef<HTMLDivElement>(null);
  const { start, farm } = collection;
  const x = start.left + start.width / 2,
    y = start.top + start.height / 2;
  useEffect(() => {
    const hud = document.getElementById(farm ? 'balance-food' : 'balance-gold');
    if (
      !hud ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      !layer.current ||
      typeof Element.prototype.animate !== 'function'
    )
      return;
    const dst = hud.getBoundingClientRect(),
      dx = dst.left + dst.width / 2 - x,
      dy = dst.top + dst.height / 2 - y;
    const animations = Array.from(layer.current.querySelectorAll('img')).map((node, i) =>
      node.animate(
        [
          { transform: 'translate(-50%,-50%) scale(.85)', opacity: 1 },
          {
            transform: 'translate(' + (0.28 * dx + (i - 1) * 22) + 'px,' + (0.28 * dy - 32) + 'px) scale(1)',
            opacity: 1,
            offset: 0.35,
          },
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.38)', opacity: 0 },
        ],
        { duration: 620, delay: i * 64, easing: 'ease-in', fill: 'both' },
      ),
    );
    return () => animations.forEach((a) => a.cancel());
  }, [farm, x, y]);
  return (
    <div aria-hidden className="collection-fx" ref={layer}>
      {[0, 1, 2].map((i) => (
        <img key={i} src={picture(farm ? 'fruit' : 'coin')} alt="" style={{ left: x, top: y, opacity: 0 }} />
      ))}
    </div>
  );
}
