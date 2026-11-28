import { useRef, useState } from 'react';
import { DragonIdentity } from '../../entities/dragon';
import { age, game, type Dragon, type Egg, type GameState } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { facilities, facilityImage, firstPair, type Facility, type Pair } from './model';
import { Nest } from './Nest';
import { PairForm } from './PairForm';

function DragonRow({ dragon, open }: { dragon: Dragon; open: (id: string) => void }) {
  return (
    <button className="nursery-dragon" data-nursery-dragon={dragon.id} onClick={() => open(dragon.id)}>
      <DragonIdentity dragon={dragon} portraitClassName="nursery-thumb">
        {game.SPECIES[dragon.species].element} · {age.stage(dragon.level).name}
      </DragonIdentity>
      <span className="nursery-row-arrow" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

function FamilyPanel({ state, job, open }: { state: GameState; job: Egg; open: (id: string) => void }) {
  const parents = job.parents.map((id) => game.owned(state, id)).filter((d): d is Dragon => Boolean(d));
  return (
    <section className="panel nursery-sheet">
      <h2>{parents.length ? 'Родительская пара' : 'Яйцо из атласа'}</h2>
      {parents.length > 0 && (
        <>
          <div className="nursery-roster">
            {parents.map((d) => (
              <DragonRow key={d.id} dragon={d} open={open} />
            ))}
          </div>
          <h3>Потомство</h3>
        </>
      )}
      <div className="nursery-roster">
        <DragonRow dragon={{ id: job.species, species: job.species, level: 1 }} open={open} />
      </div>
    </section>
  );
}

const totalSpecies = Object.keys(game.SPECIES).length;
const tabs = Object.keys(facilities) as Facility[];
export function NurseryPage(props: PageProps) {
  return <Nursery key={props.target} {...props} />;
}

function Nursery(props: PageProps) {
  const { state, target, go, openDragon } = props;
  const [facility, setFacility] = useState<Facility>(() => {
    if (target === 'hatchery' || target === 'den') return target;
    return state.egg && (!state.breeding || state.egg.readyAt <= Math.max(Date.now(), state.clockAt))
      ? 'hatchery'
      : 'den';
  });
  const [pair, setPair] = useState<Pair | null>(null);
  const tabButtons = useRef<Record<Facility, HTMLButtonElement | null>>({ den: null, hatchery: null });
  function showFacility(id: Facility) {
    setFacility(id);
    tabButtons.current[id]?.focus({ preventScroll: true });
  }
  const job = facility === 'den' ? state.breeding : state.egg;
  return (
    <section className="nursery-page">
      <header className="page-heading nursery-heading">
        <div>
          <p className="eyebrow">Питомник</p>
          <h1>{facilities[facility]}</h1>
        </div>
        <span className="nursery-total">
          <Icon name="book" />
          Виды{' '}
          <b>
            {game.collectionCount(state)} / {totalSpecies}
          </b>
        </span>
      </header>
      <div className="nursery-tabs" role="group" aria-label="Постройки питомника">
        {tabs.map((id) => (
          <button
            key={id}
            ref={(button) => {
              tabButtons.current[id] = button;
            }}
            aria-pressed={id === facility}
            data-facility={id}
            onClick={() => setFacility(id)}
          >
            <img src={facilityImage(id, Boolean(state.egg))} alt="" />
            {facilities[id]}
          </button>
        ))}
      </div>
      <div className="nursery-layout">
        <Nest
          {...props}
          facility={facility}
          onTransfer={() => {
            showFacility('hatchery');
            setPair(null);
          }}
          onHatch={() => {
            showFacility('hatchery');
            setPair(null);
          }}
        />
        {job ? (
          <FamilyPanel state={state} job={job} open={openDragon} />
        ) : facility === 'den' ? (
          <PairForm {...props} pair={pair ?? firstPair(state)} choose={setPair} />
        ) : (
          <section className="panel nursery-sheet">
            <h2>Логово разведения</h2>
            <p>
              {state.breeding
                ? 'Родительская пара уже в логове.'
                : 'Подберите пару драконов для нового яйца.'}
            </p>
            <button className="btn nursery-action" data-facility="den" onClick={() => showFacility('den')}>
              Открыть логово
            </button>
            <button className="btn secondary nursery-action" data-go="atlas" onClick={() => go('atlas')}>
              Выбрать яйцо в атласе
            </button>
          </section>
        )}
      </div>
    </section>
  );
}
