import { useState } from 'react';
import {
  DragonChoice,
  DragonPortrait,
  DragonSale,
  growthMilestone,
  GrowthPreview,
  useFeeding,
} from '../../entities/dragon';
import { FoodPicker, FoodStockItem } from '../../entities/food';
import { age, facilities, game, tutorial, type Dragon, type Species } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import { Awakening } from './Awakening';
import { DragonDiet, DragonHabitats, DragonResidence, DragonWork } from './DragonSettlement';
import { ElementBadge } from './ElementBadge';

const number = new Intl.NumberFormat('ru-RU');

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
          <p>
            {building.eggs[nest]?.hatchedDragonId
              ? 'Детёныш этого вида ждёт в инкубаторе.'
              : 'Яйцо этого дракона уже в инкубаторе.'}
          </p>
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
  const required = game.eggUnlock(species.id);
  if (game.playerLevel(state) < required)
    return (
      <p className="detail-egg-lock">
        <Icon name="lock" size={16} /> Доставка яйца откроется на {required}-м уровне игрока.
      </p>
    );
  if (!facilities.building(state, 'hatchery'))
    return (
      <button className="btn full" onClick={() => go('home', 'build')}>
        <Icon name="egg" /> Построить инкубатор
      </button>
    );
  const nativePrice = tutorial.starterEggCost(species.id);
  const price = nativePrice || game.catalogEggCost(species.id);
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
  const [picking, setPicking] = useState(false);
  if (!feeding.command)
    return (
      <div className="max-level">
        <Icon name="check" /> Достигнут высший уровень
      </div>
    );
  const selected = feeding.foods.find((food) => food.id === feeding.foodId);
  return (
    <>
      {feeding.action === 'strengthen' && <GrowthPreview preview={feeding.preview} />}
      <div className="detail-feeding-actions">
        {selected && (
          <button
            type="button"
            className="btn secondary detail-food-choice"
            aria-haspopup="dialog"
            onClick={() => setPicking(true)}
          >
            <span className="sr-only">Выбрать корм · </span>
            <FoodStockItem food={selected} />
            <Icon name="chevronRight" size={14} />
          </button>
        )}
        <button
          type="button"
          className="btn"
          data-growth=""
          data-action={feeding.action ?? undefined}
          disabled={!feeding.ready}
          onClick={feeding.feed}
        >
          <Icon name={feeding.command.icon} size={18} /> {feeding.command.label} ·{' '}
          {number.format(feeding.cost)}
        </button>
      </div>
      {(feeding.evolution || feeding.hint) && (
        <small className="food-choice-hint">
          {feeding.evolution && feeding.evolution + '. Двойная порция корма текущего возраста.'}{' '}
          {feeding.hint}
        </small>
      )}
      {picking && (
        <Modal
          label="Выбрать корм"
          className="choice-dialog"
          onClose={() => setPicking(false)}
          footer={
            <button type="button" className="btn" onClick={() => setPicking(false)}>
              Готово
            </button>
          }
        >
          <div className="detail-food-options">
            <FoodPicker foods={feeding.foods} selectedId={feeding.foodId} onSelect={feeding.selectFood} />
          </div>
        </Modal>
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
  const awakening = game.hasAwakening(species.id);
  const canSeeEgg = Boolean(species.catalog) || !state.tutorial;
  const canBreed = !species.catalog && tutorial.canEnter(state, 'nursery', 'den');
  const canBattle = tutorial.canEnter(state, 'expeditions');
  const parents = canBreed && !dragon ? nativeParents(species.id) : '';
  return (
    <Modal
      label={species.name}
      className="dragon-dialog"
      onClose={props.closeModal}
      header={
        <header className="dialog-title">
          <h2>{dragon ? game.dragonLabel(dragon) : species.name}</h2>
          <div className="detail-tags">
            <ElementBadge id={species.id} dragon={dragon} />
            <span>{species.rarity}</span>
            {species.catalog?.nameEn && <span>{species.catalog.nameEn}</span>}
          </div>
        </header>
      }
    >
      <div className="dragon-detail">
        <div className="detail-overview">
          <StageGallery species={species.id} level={dragon?.level} meal={meal} milestone={milestone} />
          <div className="detail-numbers">
            <p className="detail-level">
              <span>{dragon ? 'Уровень ' + dragon.level + ' / ' + game.MAX_LEVEL : 'На 1-м уровне'}</span>
              <strong title="Доход в жилище 1-го уровня">
                <Icon name="coin" size={15} /> {number.format(game.dragonGoldPerHour(species.id, level))}{' '}
                золота в час
              </strong>
            </p>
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
          </div>
        </div>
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
            <>
              <DragonResidence
                key={dragon.id}
                state={state}
                go={go}
                act={props.act}
                notice={props.notice}
                dragon={dragon}
              />
              <div className="detail-feeding">
                <DragonFeeding
                  key={dragon.id}
                  {...props}
                  id={dragon.id}
                  onFed={() => setMeal((count) => count + 1)}
                />
              </div>
              <DragonWork state={state} go={go} id={dragon.id} />
            </>
          )}
          {!dragon && canSeeEgg && (
            <div className="detail-egg">
              <EggDelivery {...props} species={species} />
            </div>
          )}
          <details className="detail-section">
            <summary>Подходящие жилища</summary>
            <DragonHabitats state={state} go={go} dragon={resident} />
          </details>
          <details className="detail-section">
            <summary>Подходящий корм</summary>
            <DragonDiet state={state} go={go} dragon={resident} />
          </details>
          {dragon && canSeeEgg && (
            <details className="detail-section">
              <summary>Яйцо из Атласа</summary>
              <div className="detail-egg">
                <EggDelivery {...props} species={species} />
              </div>
            </details>
          )}
          {(dragon || awakening) && (
            <details className="detail-section">
              <summary>
                {dragon ? (awakening ? 'Звёзды и пробуждение' : 'Звёзды дракона') : 'Пробуждение стихий'}
              </summary>
              {dragon && (
                <section className="dragon-stars" aria-label="Звёзды дракона">
                  <strong role="img" aria-label={(dragon.stars ?? 0) + ' из 4 звёзд'}>
                    {'★'.repeat(dragon.stars ?? 0)}
                    {'☆'.repeat(4 - (dragon.stars ?? 0))}
                  </strong>
                  <span>Звёздные материалы · {state.starMaterials}</span>
                  {battleBonus > 0 && (
                    <div className="growth-bonus">
                      <Icon name="shield" size={16} /> Здоровье и атака +{battleBonus}%
                    </div>
                  )}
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
              )}
              <Awakening {...props} species={species} dragon={dragon} />
            </details>
          )}
          {parents && (
            <div className="breeding-hint">
              <span>Родители в логове разведения</span>
              <b>{parents}</b>
            </div>
          )}
          <div className="detail-actions">
            {canBreed && (
              <button
                className="btn secondary"
                data-action="breeding-den"
                onClick={() => go('nursery', 'den')}
              >
                <Icon name="egg" /> В логово разведения
              </button>
            )}
            {canBattle && (
              <button
                className="btn secondary"
                data-action="challenge"
                data-challenge={species.id}
                onClick={() => go('expeditions', species.id)}
              >
                <Icon name="swords" /> Вызвать на бой
              </button>
            )}
            {dragon && (
              <DragonSale
                key={'sale:' + dragon.id}
                state={state}
                dragon={dragon}
                onSell={() => {
                  const result = props.act((draft) => game.sellDragon(draft, dragon.id));
                  props.notice(result.message);
                  if (result.ok) props.closeModal();
                }}
              />
            )}
          </div>
          {!species.catalog && <p className="detail-description">{species.description}</p>}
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
