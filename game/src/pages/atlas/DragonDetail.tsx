import { useState } from 'react';
import {
  DragonChoice,
  DragonPortrait,
  growthMilestone,
  GrowthPreview,
  useFeeding,
} from '../../entities/dragon';
import { FoodPicker } from '../../entities/food';
import { age, facilities, game, tutorial, type Species } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import { Awakening } from './Awakening';
import { speciesIds } from './catalog';
import { DragonDiet, DragonHabitats, DragonResidence, DragonWork } from './DragonSettlement';
import { ElementBadge } from './ElementBadge';

const number = new Intl.NumberFormat('ru-RU');
const ordinal = (value: number) => String(value).padStart(2, '0');

function nativeParents(id: string) {
  const ids = game.NATIVE_SPECIES;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (game.recipe(ids[i], ids[j]) === id)
        return game.SPECIES[ids[i]].name + ' + ' + game.SPECIES[ids[j]].name;
    }
  }
  return '';
}

function StageGallery({
  species,
  level,
  meal,
  milestone,
}: {
  species: string;
  level?: number;
  meal: number;
  milestone: string;
}) {
  const current = level === undefined ? undefined : age.stage(level).key;
  return (
    <div className="growth-gallery" role="group" aria-label="Этапы взросления">
      {age.stages.map((stage, index) => {
        const isCurrent = stage.key === current;
        const justFed = isCurrent && meal > 0;
        const celebrate = isCurrent && milestone;
        return (
          <figure key={stage.key} aria-current={isCurrent || undefined}>
            <div
              key={justFed ? meal : 0}
              className={'detail-art' + (justFed ? ' just-fed' : '') + (celebrate ? ' growth-milestone' : '')}
            >
              <DragonPortrait className="detail-portrait" species={species} level={stage.minLevel} />
              {justFed && <img className="detail-feed-fruit" src="assets/settlement/fruit.webp" alt="" />}
            </div>
            <figcaption>
              <b>{stage.name}</b>
              <small>
                Ур. {stage.minLevel}–{(age.stages[index + 1]?.minLevel ?? game.MAX_LEVEL + 1) - 1}
              </small>
            </figcaption>
          </figure>
        );
      })}
      {milestone && (
        <span className="growth-banner" role="status">
          <Icon name="spark" size={15} />
          {milestone}
        </span>
      )}
    </div>
  );
}

function EggDelivery({
  state,
  act,
  notice,
  go,
  target,
  species,
}: Pick<PageProps, 'state' | 'act' | 'notice' | 'go' | 'target'> & { species: Species }) {
  const requested = facilities.allowedTarget(target);
  const destination =
    requested?.type === 'hatchery' && requested.slot !== undefined && requested.nest !== undefined
      ? { slot: requested.slot, nest: requested.nest }
      : undefined;
  const hatchery = () => go('nursery', 'hatchery');
  const hatcheryFull = !facilities.freeNest(state, destination);
  if (hatcheryFull) {
    for (const building of facilities.list(state)) {
      if (building.type !== 'hatchery') continue;
      const nest = building.eggs.findIndex((egg) => egg?.species === species.id);
      if (nest < 0) continue;
      return (
        <>
          <p>Яйцо этого дракона уже в инкубаторе.</p>
          <button
            className="btn full"
            data-action="hatchery"
            onClick={() => go('nursery', facilities.target('hatchery', building.slot, nest))}
          >
            <Icon name="egg" /> В инкубатор
          </button>
        </>
      );
    }
  }
  if (state.tutorial) return <p>Доставка яиц из Атласа откроется после первых шагов.</p>;
  if (!facilities.building(state, 'hatchery'))
    return (
      <button className="btn full" onClick={() => go('home', 'build')}>
        <Icon name="egg" /> Построить инкубатор
      </button>
    );
  const nativePrice = tutorial.starterEggCost(species.id);
  const price = nativePrice || game.catalogEggCost(species.id);
  const required = game.eggUnlock(species.id);
  if (game.playerLevel(state) < required)
    return <p className="detail-level">Доставка яйца откроется на {required}-м уровне игрока.</p>;
  function order() {
    const result = act((draft) =>
      nativePrice
        ? game.buyStarterEgg(draft, species.id, Date.now(), destination)
        : game.buyCatalogEgg(draft, species.id, Date.now(), destination),
    );
    notice(result.message);
    if (result.ok) go('nursery', facilities.target('hatchery', result.slot, result.nest));
  }
  return (
    <>
      <button
        className="btn full"
        data-action="order-egg"
        disabled={hatcheryFull || state.gold < price}
        onClick={order}
      >
        <Icon name="egg" /> Доставить яйцо · {number.format(price)} золота
      </button>
      {hatcheryFull ? (
        <button className="text-btn" data-action="hatchery" onClick={hatchery}>
          {destination ? 'Выбранное гнездо недоступно' : 'Все гнёзда заняты'} · Открыть инкубатор
        </button>
      ) : (
        state.gold < price && <small className="shortage">Нужно ещё {price - state.gold} золота.</small>
      )}
    </>
  );
}

type FeedingProps = Pick<PageProps, 'state' | 'act' | 'notice'> & { id: string; onFed: () => void };

function DragonFeeding({ id, onFed, ...props }: FeedingProps) {
  const feeding = useFeeding(id, props, onFed);
  if (!feeding.command)
    return (
      <div className="max-level">
        <Icon name="check" /> Достигнут высший уровень
      </div>
    );
  return (
    <>
      {feeding.action === 'strengthen' && <GrowthPreview preview={feeding.preview} />}
      <FoodPicker foods={feeding.foods} selectedId={feeding.foodId} onSelect={feeding.selectFood} />
      <button
        type="button"
        className="btn full"
        data-growth=""
        data-action={feeding.action ?? undefined}
        disabled={!feeding.ready}
        onClick={feeding.feed}
      >
        <Icon name={feeding.command.icon} size={18} /> {feeding.command.label} · {number.format(feeding.cost)}
      </button>
      {(feeding.evolution || feeding.hint) && (
        <small className="food-choice-hint">
          {feeding.evolution && feeding.evolution + '. Двойная порция корма текущего возраста.'}{' '}
          {feeding.hint}
        </small>
      )}
    </>
  );
}

type DetailProps = PageProps & { id: string };

// Entering a different dragon from another screen begins a fresh detail view.
export function DragonDetail(props: DetailProps) {
  return <DetailBody key={props.id} {...props} />;
}

function DetailBody({ id, ...props }: DetailProps) {
  const { state, go } = props;
  const [selectedId, setSelectedId] = useState(id);
  const [meal, setMeal] = useState(0);
  const [picking, setPicking] = useState(false);
  const dragon = game.owned(state, selectedId) ?? state.dragons.find((d) => d.species === selectedId);
  const species = game.SPECIES[dragon?.species ?? selectedId];
  if (!species) return null;
  const siblings = state.dragons.filter((d) => d.species === species.id);
  const level = dragon?.level ?? 1;
  const resident = dragon ?? { species: species.id, level };
  const stats = game.stats(species.id, level, dragon?.strengthenedAt, dragon?.stars);
  const star = dragon && game.starInfo(state, dragon);
  const battleBonus = Math.round(100 * (game.levelBonus(dragon?.strengthenedAt, dragon?.stars) - 1));
  const milestone = meal && dragon ? growthMilestone(dragon) : '';
  return (
    <Modal
      label={species.name}
      className="dragon-dialog"
      onClose={props.closeModal}
      header={
        <header className="dialog-title">
          <div className="eyebrow">
            <Icon name="book" size={14} /> Вид {ordinal(speciesIds.indexOf(species.id) + 1)} /{' '}
            {ordinal(speciesIds.length)}
          </div>
          <h2>{dragon ? game.dragonLabel(dragon) : species.name}</h2>
          {species.catalog?.nameEn && <small>{species.catalog.nameEn}</small>}
          <div className="detail-tags">
            <ElementBadge id={species.id} dragon={dragon} />
            <span>{species.rarity}</span>
          </div>
        </header>
      }
    >
      <div className="dragon-detail">
        <StageGallery species={species.id} level={dragon?.level} meal={meal} milestone={milestone} />
        <div className="detail-copy">
          {dragon && siblings.length > 1 && (
            <button
              className="btn secondary"
              type="button"
              aria-haspopup="dialog"
              onClick={() => setPicking(true)}
            >
              Мои драконы этого вида · {siblings.length}
            </button>
          )}
          {dragon && (
            <DragonFeeding
              key={dragon.id}
              {...props}
              id={dragon.id}
              onFed={() => setMeal((count) => count + 1)}
            />
          )}
          {species.catalog || (!state.tutorial && tutorial.starterEggCost(species.id) > 0) ? (
            <EggDelivery {...props} species={species} />
          ) : null}
          {!species.catalog && <p>{species.description}</p>}
          {dragon && (
            <>
              <DragonResidence
                key={dragon.id}
                state={state}
                go={go}
                act={props.act}
                notice={props.notice}
                dragon={dragon}
              />
              <DragonWork state={state} go={go} id={dragon.id} />
            </>
          )}
          <Awakening {...props} species={species} dragon={dragon} />
          {!dragon && <p className="detail-level">Характеристики на 1-м уровне</p>}
          {stats && (
            <div className="stats">
              {(
                [
                  ['heart', 'Здоровье', stats.hp],
                  ['swords', 'Атака', stats.attack],
                  ['speed', 'Скорость', stats.speed],
                ] as const
              ).map(([icon, title, value]) => (
                <div key={icon}>
                  <Icon name={icon} size={16} />
                  <b>{value}</b>
                  <small>{title}</small>
                </div>
              ))}
            </div>
          )}
          <p className="detail-level">
            В жилище 1-го уровня
            <strong>{number.format(game.dragonGoldPerHour(species.id, level))} золота в час</strong>
          </p>
          {dragon && (
            <>
              <p className="detail-level">
                {age.stage(dragon.level).name} · Уровень{' '}
                <strong>
                  {dragon.level} / {game.MAX_LEVEL}
                </strong>
              </p>
              {battleBonus > 0 && (
                <div className="growth-bonus">
                  <Icon name="shield" size={16} /> Здоровье и атака +{battleBonus}%
                </div>
              )}
              <section className="dragon-stars" aria-label="Звёзды дракона">
                <strong role="img" aria-label={(dragon.stars ?? 0) + ' из 4 звёзд'}>
                  {'★'.repeat(dragon.stars ?? 0)}
                  {'☆'.repeat(4 - (dragon.stars ?? 0))}
                </strong>
                <span>Звёздные материалы · {state.starMaterials}</span>
                {star && (
                  <>
                    <small>
                      Следующая звезда · {star.materials} мат. · {star.gold} золота
                    </small>
                    {star.reason && <small>{star.reason}</small>}
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={Boolean(star.reason)}
                      onClick={() => {
                        const result = props.act((draft) => game.upgradeStar(draft, dragon.id));
                        props.notice(result.message);
                      }}
                    >
                      Получить звезду
                    </button>
                  </>
                )}
              </section>
            </>
          )}
          <DragonHabitats state={state} go={go} dragon={resident} />
          <DragonDiet state={state} go={go} dragon={resident} />
          {!species.catalog && tutorial.canEnter(state, 'nursery', 'den') && (
            <>
              {!dragon && nativeParents(species.id) && (
                <div className="breeding-hint">
                  <span>Родители в логове разведения</span>
                  <b>{nativeParents(species.id)}</b>
                </div>
              )}
              <button
                className="btn secondary full"
                data-action="breeding-den"
                onClick={() => go('nursery', 'den')}
              >
                <Icon name="egg" /> В логово разведения
              </button>
            </>
          )}
          {tutorial.canEnter(state, 'expeditions') && (
            <button
              className="btn secondary full"
              data-action="challenge"
              data-challenge={species.id}
              onClick={() => go('expeditions', species.id)}
            >
              <Icon name="swords" /> Вызвать на бой
            </button>
          )}
        </div>
      </div>
      {picking && dragon && (
        <Modal label="Мои драконы этого вида" className="choice-dialog" onClose={() => setPicking(false)}>
          <div className="choice-list">
            {siblings.map((other) => (
              <DragonChoice
                key={other.id}
                dragon={other}
                selected={other.id === dragon.id}
                onClick={() => {
                  setSelectedId(other.id);
                  setMeal(0);
                  setPicking(false);
                }}
              />
            ))}
          </div>
        </Modal>
      )}
    </Modal>
  );
}
