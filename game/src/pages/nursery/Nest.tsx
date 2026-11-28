import { useEffect, useState } from 'react';
import { DragonPortrait } from '../../entities/dragon';
import {
  facilities,
  game,
  tutorial,
  type Dragon,
  type Egg,
  type FacilityBuilding,
} from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { duration, facilityImage } from './model';

function useJobTime(job: Egg | null, clockAt: number) {
  const [now, setNow] = useState(Date.now);
  const deadline = job?.readyAt;
  const current = Math.max(clockAt, now);
  const waiting = deadline !== undefined && current < deadline;
  useEffect(() => {
    if (!waiting) return;
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 500);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [waiting, deadline]);
  return current;
}

interface NestProps extends Pick<PageProps, 'state' | 'act' | 'notice' | 'openShards' | 'go'> {
  building: FacilityBuilding;
  nest: number;
  onTransfer(slot: number, nest: number): void;
  onHatch(): void;
}

export function Nest({ state, act, notice, openShards, go, building, nest, onTransfer, onHatch }: NestProps) {
  const den = building.type === 'den';
  const job = den ? building.breeding : (building.eggs[nest] ?? null);
  const hatchery = facilities.building(state, 'hatchery');
  const full = facilities.freeNest(state) === null;
  const now = useJobTime(job, state.clockAt);
  const ready = Boolean(job && job.readyAt <= now);
  const offer = den ? null : tutorial.eggOrder(state);
  const parents =
    job?.parents.map((id) => game.owned(state, id)).filter((d): d is Dragon => Boolean(d)) ?? [];
  const child = job && game.SPECIES[job.species];
  const title = den
    ? job
      ? ready
        ? 'Яйцо готово к переносу'
        : 'Родители в логове'
      : 'Свободное логово'
    : job
      ? ready
        ? 'Пора вылупляться'
        : 'Яйцо в гнезде'
      : 'Свободное гнездо';
  function finish() {
    if (den) {
      const result = act((draft) => game.transferEgg(draft, Date.now(), building.slot));
      notice(result.message);
      if (result.ok) onTransfer(result.slot, result.nest);
    } else {
      const result = act((draft) => game.hatch(draft, Date.now(), nest, building.slot));
      notice(result.message);
      if (result.ok) onHatch();
    }
  }
  return (
    <section className="panel nursery-nest">
      <div className="nursery-art nursery-diorama">
        <img className="nursery-facility" src={facilityImage(building.type, Boolean(job))} alt="" />
        {job &&
          den &&
          (ready ? (
            <img className="nest-resident nest-only" src="assets/settlement/egg.webp" alt="" />
          ) : (
            parents.map((dragon, index) => (
              <DragonPortrait
                key={dragon.id}
                className={'nest-resident nest-' + index}
                species={dragon.species}
                level={dragon.level}
              />
            ))
          ))}
        {job && !den && ready && (
          <DragonPortrait className="nest-resident nest-only" species={job.species} level={1} />
        )}
      </div>
      <div className="nursery-nest-info">
        <h2>{title}</h2>
        {job && child ? (
          <>
            <p>
              {den
                ? 'Потомство пары — ' + child.name + '.'
                : ready
                  ? child.name + ' готов поселиться на острове.'
                  : 'Внутри растёт ' + child.name + '.'}
            </p>
            {ready ? (
              <>
                <button
                  className="btn nursery-action"
                  data-transfer={den ? '' : undefined}
                  data-hatch={den ? undefined : ''}
                  disabled={den && full}
                  onClick={finish}
                >
                  <Icon name="egg" />
                  {den ? 'Перенести в инкубатор' : 'Вылупить дракона'}
                </button>
                {den &&
                  full &&
                  (hatchery ? (
                    <p className="nursery-shortage">Освободите гнездо в инкубаторе.</p>
                  ) : (
                    <button className="btn secondary nursery-action" onClick={() => go('home', 'build')}>
                      Построить инкубатор
                    </button>
                  ))}
              </>
            ) : (
              <>
                <div className="nursery-countdown">
                  <span>
                    <Icon name="clock" />
                    {den ? 'До появления яйца' : 'До вылупления'}
                  </span>
                  <strong data-remaining="">{duration(job.readyAt - now)}</strong>
                </div>
                <progress
                  className="nursery-progress"
                  max={100}
                  aria-label="Готовность яйца"
                  value={Math.max(
                    0,
                    Math.min(100, ((now - job.startedAt) * 100) / Math.max(1, job.readyAt - job.startedAt)),
                  )}
                />
                {!state.tutorial && (
                  <button
                    className="btn secondary nursery-action"
                    data-nursery-rush=""
                    onClick={() =>
                      den
                        ? openShards('breeding', building.slot)
                        : openShards('egg', building.slot, undefined, nest)
                    }
                  >
                    Ускорить
                  </button>
                )}
              </>
            )}
          </>
        ) : offer ? (
          <>
            <p>Купите яйцо, чтобы начать инкубацию. Это займёт {duration(tutorial.firstEggMs)}.</p>
            <button
              className="btn nursery-action"
              disabled={state.gold < tutorial.starterEggCost(offer)}
              onClick={() => {
                const result = act((draft) => game.buyStarterEgg(draft, offer));
                notice(result.message);
              }}
            >
              <Icon name="egg" /> Купить яйцо · {game.SPECIES[offer].name} · {tutorial.starterEggCost(offer)}{' '}
              золота
            </button>
          </>
        ) : (
          <p>
            {den
              ? 'Выберите двух драконов с острова. Когда появится яйцо, перенесите его в инкубатор.'
              : state.tutorial
                ? 'Следующая задача ждёт на острове.'
                : 'Перенесите яйцо из логова разведения или закажите доставку яйца в Атласе.'}
          </p>
        )}
        {!den && !job && !state.tutorial && !tutorial.canEnter(state, 'nursery', 'den') && (
          <button className="btn secondary nursery-action" onClick={() => go('atlas')}>
            Выбрать яйцо в Атласе
          </button>
        )}
      </div>
    </section>
  );
}
