import { useRef, useState } from 'react';
import { DragonIdentity } from '../../entities/dragon';
import {
  age,
  facilities as facilityRules,
  game,
  tutorial,
  type Dragon,
  type Egg,
  type FacilityBuilding,
  type GameState,
} from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { facilities, facilityImage, firstPair, type Pair } from './model';
import { Nest } from './Nest';
import { PairForm } from './PairForm';

function DragonRow({ dragon, open }: { dragon: Dragon; open: (id: string) => void }) {
  return (
    <button className="nursery-dragon" data-nursery-dragon={dragon.id} onClick={() => open(dragon.id)}>
      <DragonIdentity dragon={dragon} portraitClassName="nursery-thumb">
        {game.dragonElementLabel(dragon)} · {age.stage(dragon.level).name}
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
export function NurseryPage(props: PageProps) {
  return <Nursery key={props.target} {...props} />;
}

function Nursery(props: PageProps) {
  const { state, target, go, openDragon } = props;
  const sites = facilityRules.list(state).filter((b) => tutorial.canEnter(state, 'nursery', b.type));
  const den = sites.find((b) => b.type === 'den');
  const firstHatchery = sites.find((b) => b.type === 'hatchery');
  const active = Math.max(state.clockAt, Date.now());
  const readyHatchery = sites.find(
    (b) => b.type === 'hatchery' && b.eggs.some((egg) => egg && egg.readyAt <= active),
  );
  const requested = facilityRules.allowedTarget(target);
  const initial =
    (requested && facilityRules.building(state, requested.type, requested.slot)) ||
    readyHatchery ||
    (firstHatchery?.eggs.some(Boolean) && !den?.breeding ? firstHatchery : den) ||
    firstHatchery;
  function firstNest(site?: FacilityBuilding) {
    if (site?.type !== 'hatchery') return 0;
    const ready = site.eggs.findIndex((egg) => egg && egg.readyAt <= active);
    return ready >= 0 ? ready : Math.max(0, site.eggs.findIndex(Boolean));
  }
  const [slot, setSlot] = useState(initial?.slot);
  const [nest, setNest] = useState(() => requested?.nest ?? firstNest(initial));
  const [pair, setPair] = useState<Pair | null>(null);
  const tabButtons = useRef<Record<number, HTMLButtonElement | null>>({});
  function showFacility(site: FacilityBuilding, index = firstNest(site)) {
    setSlot(site.slot);
    setNest(index);
    setPair(null);
    tabButtons.current[site.slot]?.focus({ preventScroll: true });
  }
  const building = sites.find((b) => b.slot === slot) ?? initial;
  if (!building) return null;
  const job = building.type === 'den' ? building.breeding : building.eggs[nest];
  const parents =
    building.type === 'den' && !job
      ? state.dragons.filter((d) => d.level >= game.DEN_DRAGON_LEVEL && !game.parentBusy(state, d.id))
      : [];
  function title(site: FacilityBuilding) {
    const same = sites.filter((b) => b.type === site.type);
    return facilities[site.type] + (same.length > 1 ? ' № ' + (same.indexOf(site) + 1) : '');
  }
  return (
    <section className="nursery-page">
      <header className="page-heading nursery-heading">
        <div>
          {den && <p className="eyebrow">Питомник</p>}
          <h1>{title(building)}</h1>
        </div>
        {tutorial.canEnter(state, 'atlas') && (
          <span className="nursery-total">
            <Icon name="book" />
            Виды{' '}
            <b>
              {game.collectionCount(state)} / {totalSpecies}
            </b>
          </span>
        )}
      </header>
      {state.tutorial === 'call-ship' && (
        <div className="panel tutorial-next">
          <p>
            Питомник открыт. Здесь можно вывести яйцо от двух драконов. У причала можно вызвать корабль для
            первой экспедиции.
          </p>
          <button className="btn secondary" onClick={() => go('home', 'port')}>
            К причалу
          </button>
        </div>
      )}
      {sites.length > 1 && (
        <div className="nursery-tabs" role="group" aria-label="Постройки питомника">
          {sites.map((site) => (
            <button
              key={site.slot}
              ref={(button) => {
                tabButtons.current[site.slot] = button;
              }}
              aria-pressed={site.slot === building.slot}
              data-facility={site.type}
              onClick={() => showFacility(site)}
            >
              <img
                src={facilityImage(site.type, site.type === 'hatchery' && site.eggs.some(Boolean))}
                alt=""
              />
              {title(site)}
            </button>
          ))}
        </div>
      )}
      {!state.tutorial && (
        <div className="nursery-facility-level">
          <span>Уровень {building.level}</span>
          <button className="btn secondary" onClick={() => go('home', 'building-' + building.slot)}>
            {facilityRules.upgradeCost(building.type, building.level)
              ? building.type === 'hatchery'
                ? 'Добавить гнездо'
                : 'Улучшить постройку'
              : 'Управление постройкой'}
          </button>
        </div>
      )}
      {building.type === 'hatchery' && building.eggs.length > 1 && (
        <div className="nursery-nests" role="group" aria-label="Гнёзда инкубатора">
          {building.eggs.map((egg, index) => (
            <button
              key={index}
              className="btn secondary"
              aria-pressed={index === nest}
              onClick={() => setNest(index)}
            >
              <span>Гнездо {index + 1}</span>
              <small>{egg ? game.SPECIES[egg.species].name : 'Свободно'}</small>
            </button>
          ))}
        </div>
      )}
      <div className={'nursery-layout' + (den ? '' : ' incubator-only')}>
        <Nest
          {...props}
          building={building}
          nest={nest}
          onTransfer={(hatcherySlot, index) => {
            const hatchery = sites.find((site) => site.slot === hatcherySlot);
            if (hatchery) showFacility(hatchery, index);
          }}
          onHatch={() => {
            if (state.tutorial === 'hatch-ember' || state.tutorial === 'hatch-tide') go('home');
          }}
        />
        {den &&
          (job ? (
            <FamilyPanel state={state} job={job} open={openDragon} />
          ) : building.type === 'den' ? (
            parents.length >= 2 ? (
              <PairForm
                {...props}
                slot={building.slot}
                parents={parents}
                pair={pair ?? firstPair(state, parents)}
                choose={setPair}
              />
            ) : (
              <section className="panel nursery-sheet">
                <h2>Родительская пара</h2>
                <p>Для разведения нужны два свободных дракона 6-го уровня или выше.</p>
                <button className="btn secondary nursery-action" onClick={() => go('atlas')}>
                  Выбрать яйцо в Атласе
                </button>
              </section>
            )
          ) : (
            <section className="panel nursery-sheet">
              <h2>Логово разведения</h2>
              <p>
                {den.breeding
                  ? 'Родительская пара уже в логове.'
                  : 'Подберите пару драконов для нового яйца.'}
              </p>
              <button className="btn nursery-action" data-facility="den" onClick={() => showFacility(den)}>
                Открыть логово
              </button>
              <button className="btn secondary nursery-action" data-go="atlas" onClick={() => go('atlas')}>
                Выбрать яйцо в атласе
              </button>
            </section>
          ))}
      </div>
    </section>
  );
}
