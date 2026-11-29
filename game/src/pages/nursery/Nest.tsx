import { useState, type ReactNode } from 'react';
import { AnimatedDragon, DragonPortrait, DragonSale, type DragonLane } from '../../entities/dragon';
import {
  game,
  habitatPicture,
  type Dragon,
  type Egg,
  type FacilityBuilding,
  type GameState,
} from '../../entities/game';
import { ChoiceCard } from '../../shared/ui/ChoiceCard';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import { duration, facilityImage } from './model';

const denLanes: readonly DragonLane[] = [
  [15, 37, 90, 96, 25],
  [63, 85, 89, 95, 25],
];

interface NestProps {
  building: FacilityBuilding;
  nest: number;
  job: Egg | null;
  now: number;
  finish: () => void;
  rush?: () => void;
  full?: boolean;
}

export function NestDialog({
  label,
  onClose,
  children,
  footer,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Modal label={label} className="nursery-dialog" onClose={onClose} footer={footer}>
      <div className="nursery-dialog-content">{children}</div>
    </Modal>
  );
}

export function Hatchling({
  state,
  dragon,
  onClose,
  onFindHome,
  onSettle,
  onSell,
}: {
  state: GameState;
  dragon: Dragon;
  onClose: () => void;
  onFindHome: () => void;
  onSettle: (slot: number) => void;
  onSell: () => void;
}) {
  const [selected, setSelected] = useState<number>();
  const homes = game.freeHabitats(state, dragon);
  const selectedHome = homes.find((home) => home.slot === selected) ?? homes[0];
  return (
    <NestDialog
      label="Дракон вылупился"
      onClose={onClose}
      footer={
        <div className="nursery-hatch-actions">
          {selectedHome ? (
            <button className="btn" type="button" onClick={() => onSettle(selectedHome.slot)}>
              <Icon name="home" /> Поселить
            </button>
          ) : (
            <button className="btn" type="button" aria-haspopup="dialog" onClick={onFindHome}>
              <Icon name="home" /> Подобрать жилище
            </button>
          )}
          <DragonSale state={state} dragon={dragon} onSell={onSell} />
        </div>
      }
    >
      <div className="nursery-hatchling">
        <DragonPortrait species={dragon.species} level={dragon.level} />
        <div>
          <h3>{game.dragonLabel(dragon)}</h3>
          <small>{game.dragonElementLabel(dragon)}</small>
        </div>
      </div>
      {selectedHome ? (
        <section className="nursery-settlement" aria-label="Жилище для детёныша">
          <h3>Жилище для детёныша</h3>
          <div className="choice-list">
            {homes.map((site) => {
              const plan = game.BUILDINGS[site.type];
              const available = game.habitatCapacity(site.level) - site.residents.length;
              return (
                <ChoiceCard
                  key={site.slot}
                  name={plan.name + ' · № ' + (site.slot + 1)}
                  image={<img src={habitatPicture(site.type, site.level)} alt="" />}
                  detail={plan.element + ' · Свободно ' + available}
                  selected={site.slot === selectedHome.slot}
                  onClick={() => setSelected(site.slot)}
                />
              );
            })}
          </div>
        </section>
      ) : (
        <p>Нет свободных подходящих жилищ. Детёныш подождёт в инкубаторе.</p>
      )}
    </NestDialog>
  );
}

export function NestActions({ building, job, now, finish, rush, full }: NestProps) {
  if (!job) return null;
  const den = building.type === 'den';
  if (job.hatchedDragonId) {
    return (
      <button type="button" className="btn nursery-action" aria-haspopup="dialog" onClick={finish}>
        <Icon name="home" /> Поселить или продать
      </button>
    );
  }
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
  manage,
  ...actions
}: NestProps & { state: GameState; label: string; open: () => void; manage?: () => void }) {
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
          <img
            src={facilityImage(building.type, !den && Boolean(job && !job.hatchedDragonId))}
            className="nursery-facility"
            alt=""
          />
          {job?.hatchedDragonId && (
            <DragonPortrait className="nursery-nest-dragon" species={job.species} level={1} />
          )}
          {den && job && (
            <span className="dw-floor" aria-hidden="true">
              {job.parents.map((id, index) => {
                const dragon = game.owned(state, id);
                return (
                  dragon && <AnimatedDragon key={id} dragon={dragon} lane={denLanes[index]} index={index} />
                );
              })}
            </span>
          )}
          {den && ready && <img className="nursery-den-egg" src="assets/settlement/egg.webp" alt="" />}
        </span>
      </button>
      {manage && (
        <button
          type="button"
          className="icon-btn nursery-house-settings"
          aria-label={'Управление постройкой · ' + label + ' · ур. ' + building.level}
          title={'Управление постройкой · ур. ' + building.level}
          onClick={manage}
        >
          <Icon name="settings" size={19} />
        </button>
      )}
      {job && (
        <div className="nursery-house-status">
          <NestActions {...actions} />
        </div>
      )}
    </article>
  );
}
