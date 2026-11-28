import { useEffect, useState } from 'react';
import { DragonPortrait } from '../../entities/dragon';
import { game, type Dragon, type Egg } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { duration, facilityImage, type Facility } from './model';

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

interface NestProps extends Pick<PageProps, 'state' | 'act' | 'notice' | 'openShards'> {
  facility: Facility;
  onTransfer(): void;
  onHatch(): void;
}

export function Nest({ state, act, notice, openShards, facility, onTransfer, onHatch }: NestProps) {
  const den = facility === 'den';
  const job = den ? state.breeding : state.egg;
  const now = useJobTime(job, state.clockAt);
  const ready = Boolean(job && job.readyAt <= now);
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
    const result = act((draft) => (den ? game.transferEgg(draft) : game.hatch(draft)));
    notice(result.message);
    if (result.ok) (den ? onTransfer : onHatch)();
  }
  return (
    <section className="panel nursery-nest">
      <div className="nursery-art nursery-diorama">
        <img className="nursery-facility" src={facilityImage(facility, Boolean(state.egg))} alt="" />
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
                  disabled={den && Boolean(state.egg)}
                  onClick={finish}
                >
                  <Icon name="egg" />
                  {den ? 'Перенести в инкубатор' : 'Вылупить дракона'}
                </button>
                {den && state.egg && (
                  <p className="nursery-shortage">Сначала заберите дракона из инкубатора.</p>
                )}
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
                <button
                  className="btn secondary nursery-action"
                  data-nursery-rush=""
                  onClick={() => openShards(den ? 'breeding' : 'egg')}
                >
                  Ускорить
                </button>
              </>
            )}
          </>
        ) : (
          <p>
            {den
              ? 'Выберите двух драконов с острова. Когда появится яйцо, перенесите его в инкубатор.'
              : 'Перенесите яйцо из логова разведения или закажите доставку яйца в атласе.'}
          </p>
        )}
      </div>
    </section>
  );
}
