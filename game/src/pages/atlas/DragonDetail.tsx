import { Fragment, useState } from 'react';
import { bonusLabel, DragonPortrait, FeedingControls, growthMilestone } from '../../entities/dragon';
import { age, game, type Species } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { speciesIds } from './catalog';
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

function CatalogNotes({ catalog }: { catalog: NonNullable<Species['catalog']> }) {
  const { stats, timing, acquisition } = catalog;
  const rows = [
    ['Здоровье', stats.health],
    ['Атака', stats.attack],
    ['Золото в час', stats.goldPerHour],
    ['Опыт', stats.xp],
    ['Цена продажи', stats.salePrice],
    ['Очки коллекции', stats.collectionPoints],
    ['Тип тела', catalog.bodyStyles.join(', ')],
    ['Способ получения', acquisition.method],
    ['Условие', acquisition.unlock],
    ['Цена', acquisition.cost?.text],
    ['Выведение', timing.breeding],
    ['Вылупление', timing.hatching],
    ['Выведение с VIP', timing.breedingVip],
    ['Вылупление с VIP', timing.hatchingVip],
  ] as const;
  return (
    <details className="catalog-notes">
      <summary>Характеристики из каталога</summary>
      <dl>
        {rows.map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd>{typeof value === 'number' ? number.format(value) : value || '—'}</dd>
          </Fragment>
        ))}
        {catalog.specialAbility && (
          <>
            <dt>Способность</dt>
            <dd>{catalog.specialAbility}</dd>
          </>
        )}
      </dl>
    </details>
  );
}

function StageGallery({ species }: { species: string }) {
  return (
    <details className="catalog-notes">
      <summary>Этапы взросления</summary>
      <div className="growth-gallery">
        {age.stages.map((stage, index) => (
          <figure key={stage.key}>
            <DragonPortrait loading="lazy" species={species} level={stage.minLevel} />
            <figcaption>
              <b>{stage.name}</b>
              <small>
                Ур. {stage.minLevel}–{(age.stages[index + 1]?.minLevel ?? game.MAX_LEVEL + 1) - 1}
              </small>
            </figcaption>
          </figure>
        ))}
      </div>
      <p>
        На 5-м и 10-м уровнях дракон может повзрослеть за двойную порцию. На 20-м уровне здоровье и атака
        получают прибавку {bonusLabel(20)}, на 30-м — {bonusLabel(30)}.
      </p>
    </details>
  );
}

function EggDelivery({
  state,
  act,
  notice,
  go,
  species,
}: Pick<PageProps, 'state' | 'act' | 'notice' | 'go'> & { species: Species }) {
  const hatchery = () => go('nursery', 'hatchery');
  if (state.egg?.species === species.id)
    return (
      <>
        <p>Яйцо этого дракона уже в инкубаторе.</p>
        <button className="btn full" data-action="hatchery" onClick={hatchery}>
          <Icon name="egg" /> В инкубатор
        </button>
      </>
    );
  const price = game.catalogEggCost(species.id);
  function order() {
    const result = act((draft) => game.buyCatalogEgg(draft, species.id));
    notice(result.message);
    if (result.ok) hatchery();
  }
  return (
    <>
      <div className="breeding-hint">
        <span>Вылупление на острове</span>
        <b>{species.catalog?.timing.hatching || '1 минута'}</b>
      </div>
      <button
        className="btn full"
        data-action="order-egg"
        disabled={Boolean(state.egg) || state.gold < price}
        onClick={order}
      >
        <Icon name="egg" /> Доставить яйцо · {price} золота
      </button>
      {state.egg ? (
        <button className="text-btn" data-action="hatchery" onClick={hatchery}>
          Инкубатор занят · Открыть
        </button>
      ) : (
        state.gold < price && <small className="shortage">Нужно ещё {price - state.gold} золота.</small>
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
  const dragon = game.owned(state, selectedId) ?? state.dragons.find((d) => d.species === selectedId);
  const species = game.SPECIES[dragon?.species ?? selectedId];
  if (!species) return null;
  const siblings = state.dragons.filter((d) => d.species === species.id);
  const stats = dragon ? game.stats(species.id, dragon.level) : null;
  const milestone = meal && dragon ? growthMilestone(dragon.level) : '';
  return (
    <>
      <div
        key={meal}
        className={'detail-art' + (meal ? ' just-fed' : '') + (milestone ? ' growth-milestone' : '')}
      >
        <DragonPortrait className="detail-portrait" species={species.id} level={dragon?.level} />
        {milestone && (
          <span className="growth-banner" role="status">
            <Icon name="spark" size={15} />
            {milestone}
          </span>
        )}
        {meal > 0 && <img className="detail-feed-fruit" src="assets/settlement/fruit.webp" alt="" />}
      </div>
      <div className="detail-copy">
        <div className="eyebrow">
          <Icon name="book" size={14} /> Вид {ordinal(speciesIds.indexOf(species.id) + 1)} /{' '}
          {ordinal(speciesIds.length)}
        </div>
        <h2>{dragon ? game.dragonLabel(dragon) : species.name}</h2>
        {species.catalog?.nameEn && <small>{species.catalog.nameEn}</small>}
        <div className="detail-tags">
          <ElementBadge id={species.id} />
          <span>{species.rarity}</span>
        </div>
        {species.catalog ? (
          <p>Жилища на острове · {species.affinities.map((key) => game.BUILDINGS[key].element).join(', ')}</p>
        ) : (
          <p>{species.description}</p>
        )}
        <div className="food-elements">Стихии корма · {game.foodElements(species.id).join(', ')}</div>
        {dragon && stats && (
          <>
            {siblings.length > 1 && (
              <label className="detail-instance">
                Мои драконы этого вида
                <select
                  data-instance=""
                  value={dragon.id}
                  onChange={(event) => {
                    setSelectedId(event.target.value);
                    setMeal(0);
                  }}
                >
                  {siblings.map((other) => (
                    <option key={other.id} value={other.id}>
                      {game.dragonLabel(other)} · Ур. {other.level}
                    </option>
                  ))}
                </select>
              </label>
            )}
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
            <p className="detail-level">
              {age.stage(dragon.level).name} · Уровень{' '}
              <strong>
                {dragon.level} / {game.MAX_LEVEL}
              </strong>
            </p>
            {game.levelBonus(dragon.level) > 1 && (
              <div className="growth-bonus">
                <Icon name="shield" size={16} /> Здоровье и атака {bonusLabel(dragon.level)}
              </div>
            )}
            <FeedingControls
              key={dragon.id}
              {...props}
              id={dragon.id}
              onFed={() => setMeal((count) => count + 1)}
            />
          </>
        )}
        {species.catalog ? (
          <EggDelivery {...props} species={species} />
        ) : (
          <>
            {!dragon && (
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
        <button
          className="btn secondary full"
          data-action="challenge"
          data-challenge={species.id}
          onClick={() => go('expeditions', species.id)}
        >
          <Icon name="swords" /> Вызвать на бой
        </button>
        <StageGallery species={species.id} />
        {species.catalog && <CatalogNotes catalog={species.catalog} />}
      </div>
    </>
  );
}
