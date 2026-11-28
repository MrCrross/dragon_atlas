import { DragonPortrait } from '../../entities/dragon';
import { game, type Egg, type FacilityBuilding, type GameState } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
import { duration, facilityImage } from './model';

interface NestProps {
  building: FacilityBuilding;
  nest: number;
  job: Egg | null;
  now: number;
  finish: () => void;
  rush?: () => void;
  full?: boolean;
}

export function NestActions({ building, job, now, finish, rush, full }: NestProps) {
  if (!job) return null;
  const den = building.type === 'den';
  if (job.readyAt <= now) {
    return (
      <button
        type="button"
        className="btn nursery-action"
        disabled={den && full}
        data-transfer={den ? '' : undefined}
        data-hatch={den ? undefined : ''}
        onClick={finish}
      >
        <Icon name="egg" />
        {den ? 'Перенести в инкубатор' : 'Вылупить дракона'}
      </button>
    );
  }
  const progress = Math.max(0, Math.min(1, (now - job.startedAt) / Math.max(1, job.readyAt - job.startedAt)));
  return (
    <>
      <div className="nursery-countdown">
        <span>{den ? 'До появления яйца' : 'До вылупления'}</span>
        <strong data-remaining="">{duration(job.readyAt - now)}</strong>
      </div>
      <progress className="nursery-progress" aria-label="Готовность яйца" value={progress} />
      {rush && (
        <button type="button" className="btn secondary nursery-action" data-nursery-rush="" onClick={rush}>
          Ускорить
        </button>
      )}
    </>
  );
}

export function Nest({
  state,
  label,
  open,
  ...actions
}: NestProps & { state: GameState; label: string; open: () => void }) {
  const { building, nest, job, now } = actions;
  const den = building.type === 'den';
  const ready = job !== null && job.readyAt <= now;
  const name = job ? game.SPECIES[job.species].name : '';
  const status = name || (den ? 'Выбрать родителей' : 'Свободное гнездо');
  return (
    <article className="nursery-house">
      <button
        type="button"
        className="nursery-house-open"
        aria-label={label + ' · ' + status}
        aria-haspopup="dialog"
        data-nursery-house={den ? 'den' : nest}
        onClick={open}
      >
        <span className="nursery-house-art">
          <span className="nursery-house-label">
            <small>{label}</small>
            <strong>{status}</strong>
          </span>
          <img src={facilityImage(building.type, !den && Boolean(job))} className="nursery-facility" alt="" />
          {den &&
            job?.parents.map((id, index) => {
              const dragon = game.owned(state, id);
              return (
                dragon && (
                  <DragonPortrait
                    key={id}
                    className={'nursery-parent-walk nursery-parent-walk-' + index}
                    species={dragon.species}
                    level={dragon.level}
                  />
                )
              );
            })}
          {den && ready && <img className="nursery-den-egg" src="assets/settlement/egg.webp" alt="" />}
        </span>
      </button>
      {job && (
        <div className="nursery-house-status">
          <NestActions {...actions} />
        </div>
      )}
    </article>
  );
}
