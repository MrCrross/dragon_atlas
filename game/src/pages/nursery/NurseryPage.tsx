import { useLayoutEffect, useState } from 'react';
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
import { useClock } from '../../shared/lib/useClock';
import { BackButton } from '../../shared/ui/BackButton';
import { ChoiceCard } from '../../shared/ui/ChoiceCard';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import { duration, facilities, facilityImage, firstPair, type Pair } from './model';
import { Nest, NestActions } from './Nest';
import { PairForm } from './PairForm';

function DragonRow({ dragon, open }: { dragon: Dragon; open: (id: string) => void }) {
  return (
    <button
      type="button"
      className="nursery-dragon"
      data-nursery-dragon={dragon.id}
      onClick={() => open(dragon.id)}
    >
      <DragonIdentity dragon={dragon} portraitClassName="nursery-thumb" captionClassName="nursery-caption">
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
    <div className="nursery-family">
      {!!parents.length && (
        <section>
          <h3>Родительская пара</h3>
          <div className="nursery-roster">
            {parents.map((dragon) => (
              <DragonRow key={dragon.id} dragon={dragon} open={open} />
            ))}
          </div>
        </section>
      )}
      <section>
        <h3>{job.parents.length ? 'Потомство' : 'Яйцо из Атласа'}</h3>
        <DragonRow dragon={{ id: job.species, species: job.species, level: 1 }} open={open} />
      </section>
    </div>
  );
}

type NurseryProps = PageProps & { onExit?: () => void };
type House = { slot: number; nest: number };

export function NurseryPage(props: NurseryProps) {
  return <Nursery key={props.target} {...props} />;
}

function Nursery({ state, target, go, onExit, act, notice, openShards, openDragon, setBack }: NurseryProps) {
  const sites = facilityRules.list(state).filter((site) => tutorial.canEnter(state, 'nursery', site.type));
  const hatcheries = sites.filter((site) => site.type === 'hatchery');
  const dens = sites.filter((site) => site.type === 'den');
  const requested = facilityRules.allowedTarget(target);
  const wallTime = Math.max(Date.now(), state.clockAt);
  const initial =
    sites.find(
      (site) =>
        site.type === requested?.type && (requested.slot === undefined || requested.slot === site.slot),
    ) ??
    hatcheries.find((site) => site.eggs.some((egg) => egg && egg.readyAt <= wallTime)) ??
    dens.find((site) => site.breeding) ??
    hatcheries[0] ??
    dens[0];
  const [section, setSection] = useState(initial?.type);
  const [hatcherySlot, setHatcherySlot] = useState(
    initial?.type === 'hatchery' ? initial.slot : hatcheries[0]?.slot,
  );
  const [house, setHouse] = useState<House | null>(() => {
    if (initial?.type !== 'hatchery') return null;
    const index = requested?.nest;
    if (index !== undefined && initial.eggs[index] !== undefined) return { slot: initial.slot, nest: index };
    if (!state.tutorial || !requested) return null;
    return { slot: initial.slot, nest: Math.max(0, initial.eggs.findIndex(Boolean)) };
  });
  const [pair, setPair] = useState<Pair | null>(null);
  const currentHatchery = hatcheries.find((site) => site.slot === hatcherySlot) ?? hatcheries[0];
  const type = (section === 'den' && dens.length) || !currentHatchery ? 'den' : 'hatchery';
  const picked = house && sites.find((site) => site.slot === house.slot);
  const job = picked && house ? jobIn(picked, house.nest) : null;
  const now = Math.max(
    state.clockAt,
    useClock(
      facilityRules.jobs(state).some((egg) => egg.readyAt > wallTime),
      500,
    ),
  );
  const canManage = !state.tutorial;
  const full = !facilityRules.freeNest(state);

  useLayoutEffect(() => {
    if (!house) return;
    setBack(() => {
      setHouse(null);
      return true;
    });
    return () => setBack(null);
  }, [house, setBack]);

  if (!initial) return null;
  function manage(building: FacilityBuilding) {
    go('home', 'building-' + building.slot);
  }
  function open(slot: number, nest: number) {
    setPair(null);
    setHouse({ slot, nest });
  }
  function transfer(slot: number, destination?: House) {
    const result = act((draft) => game.transferEgg(draft, Date.now(), slot, destination));
    notice(result.message);
    if (!result.ok) return;
    setSection('hatchery');
    setHatcherySlot(result.slot);
    setHouse({ slot: result.slot, nest: result.nest });
  }
  function actions(building: FacilityBuilding, nest: number) {
    return {
      building,
      nest,
      job: jobIn(building, nest),
      now,
      full,
      finish: () => {
        if (building.type === 'den') {
          transfer(building.slot);
          return;
        }
        const result = act((draft) => game.hatch(draft, Date.now(), nest, building.slot));
        notice(result.message);
        if (!result.ok) return;
        setHouse(null);
        if (state.tutorial === 'hatch-ember' || state.tutorial === 'hatch-tide') go('home');
      },
      rush: canManage
        ? () => {
            if (building.type === 'den') openShards('breeding', building.slot);
            else openShards('egg', building.slot, undefined, nest);
          }
        : undefined,
    };
  }

  const parents =
    picked?.type === 'den' && !job
      ? state.dragons.filter(
          (dragon) => dragon.level >= game.DEN_DRAGON_LEVEL && !game.parentBusy(state, dragon.id),
        )
      : [];
  const offer = picked?.type === 'hatchery' && !job ? tutorial.eggOrder(state) : null;
  const label =
    picked && house
      ? picked.type === 'den'
        ? facilityLabel(picked, dens)
        : 'Гнездо ' + (house.nest + 1)
      : '';
  return (
    <section className="nursery-page">
      <header className="nursery-heading">
        <BackButton onClick={onExit ?? (() => go('home'))} />
        <h1>{facilities[type]}</h1>
        {type === 'hatchery' && currentHatchery && canManage && (
          <button
            type="button"
            className="btn secondary nursery-manage"
            onClick={() => manage(currentHatchery)}
          >
            {facilityRules.upgradeCost('hatchery', currentHatchery.level)
              ? 'Добавить гнездо'
              : 'Управление постройкой'}
          </button>
        )}
      </header>
      {(Boolean(dens.length && hatcheries.length) || (type === 'hatchery' && hatcheries.length > 1)) && (
        <div className="nursery-toolbar">
          {!!(dens.length && hatcheries.length) && (
            <div className="nursery-tabs" role="group" aria-label="Разделы питомника">
              {(['hatchery', 'den'] as const).map((id) => (
                <button key={id} type="button" aria-pressed={type === id} onClick={() => setSection(id)}>
                  <img src={facilityImage(id, false)} alt="" />
                  {facilities[id]}
                </button>
              ))}
            </div>
          )}
          {type === 'hatchery' && hatcheries.length > 1 && (
            <div className="nursery-switch" role="group" aria-label="Инкубаторы">
              {hatcheries.map((site) => (
                <ChoiceCard
                  key={site.slot}
                  name={facilityLabel(site, hatcheries)}
                  image={<img src={facilityImage('hatchery', false)} alt="" />}
                  detail={'Свободно ' + site.eggs.filter((egg) => !egg).length + ' из ' + site.eggs.length}
                  selected={currentHatchery?.slot === site.slot}
                  onClick={() => setHatcherySlot(site.slot)}
                />
              ))}
            </div>
          )}
        </div>
      )}
      {state.tutorial === 'call-ship' && (
        <button type="button" className="btn secondary nursery-port" onClick={() => go('home', 'port')}>
          К причалу
        </button>
      )}
      <div className="nursery-houses">
        {type === 'hatchery' && currentHatchery
          ? currentHatchery.eggs.map((_, index) => (
              <Nest
                key={currentHatchery.slot + ':' + index}
                {...actions(currentHatchery, index)}
                state={state}
                label={'Гнездо ' + (index + 1)}
                open={() => open(currentHatchery.slot, index)}
              />
            ))
          : dens.map((site) => (
              <Nest
                key={site.slot}
                {...actions(site, 0)}
                state={state}
                label={facilityLabel(site, dens)}
                open={() => open(site.slot, 0)}
              />
            ))}
      </div>
      {picked && house && (
        <Modal label={label} className="nursery-dialog" onClose={() => setHouse(null)}>
          <div className="nursery-dialog-content">
            {job ? (
              <>
                <FamilyPanel state={state} job={job} open={openDragon} />
                <div className="nursery-dialog-actions">
                  <NestActions {...actions(picked, house.nest)} />
                </div>
                {picked.type === 'den' && full && job.readyAt <= now && (
                  <p>Освободите гнездо в инкубаторе или постройте новый.</p>
                )}
              </>
            ) : picked.type === 'den' ? (
              parents.length >= 2 ? (
                <PairForm
                  state={state}
                  act={act}
                  notice={notice}
                  slot={picked.slot}
                  parents={parents}
                  pair={pair ?? firstPair(state, parents)}
                  choose={setPair}
                />
              ) : (
                <p>Для разведения нужны два свободных дракона 6-го уровня или выше.</p>
              )
            ) : offer ? (
              <>
                <p>Инкубация займёт {duration(tutorial.firstEggMs)}.</p>
                <button
                  type="button"
                  className="btn"
                  disabled={state.gold < tutorial.starterEggCost(offer)}
                  onClick={() =>
                    notice(act((draft) => game.buyStarterEgg(draft, offer, Date.now(), house)).message)
                  }
                >
                  <Icon name="egg" /> Купить яйцо · {game.SPECIES[offer].name} ·{' '}
                  {tutorial.starterEggCost(offer)} золота
                </button>
              </>
            ) : state.tutorial ? (
              <p>Следующая задача ждёт на острове.</p>
            ) : (
              <div className="nursery-egg-options">
                <button
                  type="button"
                  className="btn"
                  onClick={() => go('atlas', facilityRules.target('hatchery', house.slot, house.nest))}
                >
                  Выбрать яйцо в Атласе
                </button>
                {dens.map(
                  (site) =>
                    site.breeding &&
                    site.breeding.readyAt <= now && (
                      <button
                        key={site.slot}
                        type="button"
                        className="btn secondary"
                        onClick={() => transfer(site.slot, house)}
                      >
                        Перенести яйцо · {game.SPECIES[site.breeding.species].name} ·{' '}
                        {facilityLabel(site, dens)}
                      </button>
                    ),
                )}
                {dens.some((site) => !site.breeding) && (
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => {
                      setHouse(null);
                      setSection('den');
                    }}
                  >
                    Подобрать родителей в логове
                  </button>
                )}
              </div>
            )}
            {canManage && picked.type === 'den' && (
              <button type="button" className="btn secondary" onClick={() => manage(picked)}>
                Управление постройкой · ур. {picked.level}
              </button>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}

function jobIn(site: FacilityBuilding, nest: number) {
  return site.type === 'den' ? site.breeding : (site.eggs[nest] ?? null);
}

function facilityLabel(site: FacilityBuilding, sites: FacilityBuilding[]) {
  return facilities[site.type] + (sites.length > 1 ? ' № ' + (sites.indexOf(site) + 1) : '');
}
