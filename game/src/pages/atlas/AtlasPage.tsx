import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DragonPortrait } from '../../entities/dragon';
import { FoodMark } from '../../entities/food';
import { facilities, game, tutorial, type Dragon } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { BackButton } from '../../shared/ui/BackButton';
import { ChoiceFilter } from '../../shared/ui/ChoiceCard';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import {
  atlasMatcher,
  elements,
  filterOptions,
  rarities,
  sortedCollection,
  speciesIds,
  type Filter,
} from './catalog';
import { ElementBadge } from './ElementBadge';

const pageSize = 24;

const DragonCard = memo(function DragonCard({
  id,
  dragon,
  hasHome,
  open,
}: {
  id: string;
  dragon?: Dragon;
  hasHome?: boolean;
  open: (id: string) => void;
}) {
  const name = hasHome !== undefined && dragon ? game.dragonLabel(dragon) : game.SPECIES[id].name;
  return (
    <button
      className={'dragon-card' + (dragon ? '' : ' undiscovered')}
      data-dragon={id}
      onClick={() => open(dragon?.id ?? id)}
    >
      <span className="dragon-portrait">
        <DragonPortrait
          species={id}
          level={hasHome === undefined ? undefined : dragon?.level}
          loading="lazy"
          decoding="async"
        />
        <span className="level">
          {dragon ? (
            'Ур. ' + dragon.level
          ) : (
            <>
              <Icon name="lock" size={13} /> Не открыт
            </>
          )}
        </span>
      </span>
      <span className="dragon-caption">
        <span>
          <ElementBadge id={id} dragon={dragon} />
          <strong>{name}</strong>
          <small className="card-rarity">{game.SPECIES[id].rarity}</small>
          {hasHome !== undefined && !hasHome && <small className="card-rarity">Без жилища</small>}
        </span>
        <span className="card-arrow">
          <Icon name="chevronRight" size={16} />
        </span>
      </span>
    </button>
  );
});

export function AtlasPage({
  state,
  openDragon,
  go,
  target,
  setBack,
  onExit,
}: PageProps & { onExit?: () => void }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [onlyUnhoused, setOnlyUnhoused] = useState(false);
  const [element, setElement] = useState('');
  const [rarity, setRarity] = useState('');
  const [eggLevel, setEggLevel] = useState<number | null>(null);
  const [lastTarget, setLastTarget] = useState<string>();
  const [page, setPage] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const ordering = facilities.allowedTarget(target)?.type === 'hatchery';
  const playerLevel = game.playerLevel(state);
  if (target !== lastTarget) {
    setLastTarget(target);
    setFiltersOpen(false);
    if (ordering || target === 'collection' || target?.startsWith('eggs:')) {
      setQuery('');
      setElement('');
      setRarity('');
      setFilter(target === 'collection' ? 'owned' : 'all');
      setOnlyUnhoused(false);
      setEggLevel(target?.startsWith('eggs:') ? Number(target.slice('eggs:'.length)) : null);
      setPage(0);
    }
  }
  const previous = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const catalog = useRef<HTMLDivElement>(null);
  const refocus = useRef<'next' | 'previous' | null>(null);
  const collection = useMemo(() => sortedCollection(state.dragons), [state.dragons]);
  const housed = useMemo(
    () =>
      new Set(state.buildings.flatMap((building) => (building.kind === 'habitat' ? building.residents : []))),
    [state.buildings],
  );
  const discovered = useMemo(() => {
    const firstOfSpecies = new Map<string, Dragon>();
    for (const dragon of collection) {
      if (!firstOfSpecies.has(dragon.species)) firstOfSpecies.set(dragon.species, dragon);
    }
    return firstOfSpecies;
  }, [collection]);
  const results = useMemo(() => {
    const matches = atlasMatcher(query, element, rarity);
    const canOrder = (id: string) =>
      !ordering ||
      ((game.catalogEggCost(id) > 0 || tutorial.starterEggCost(id) > 0) && game.eggUnlock(id) <= playerLevel);
    if (filter === 'owned')
      return collection
        .filter(
          (dragon) =>
            canOrder(dragon.species) &&
            (!onlyUnhoused || !housed.has(dragon.id)) &&
            matches(dragon.species, dragon),
        )
        .map((dragon) => ({ id: dragon.id, species: dragon.species, dragon }));
    return speciesIds
      .filter(
        (id) =>
          (filter !== 'missing' || !discovered.has(id)) &&
          canOrder(id) &&
          (eggLevel === null || (game.catalogEggCost(id) > 0 && game.eggUnlock(id) === eggLevel)) &&
          matches(id),
      )
      .map((id) => ({ id, species: id, dragon: discovered.get(id) }));
  }, [
    query,
    element,
    rarity,
    filter,
    collection,
    discovered,
    eggLevel,
    onlyUnhoused,
    housed,
    ordering,
    playerLevel,
  ]);
  const pages = Math.ceil(results.length / pageSize);
  const current = Math.max(0, Math.min(page, pages - 1));
  const start = current * pageSize;
  const filterCount = [
    query.trim(),
    filter !== 'all',
    element,
    rarity,
    filter === 'owned' && onlyUnhoused,
    eggLevel !== null,
  ].filter(Boolean).length;

  useLayoutEffect(() => {
    if (!filtersOpen) return;
    setBack(() => {
      setFiltersOpen(false);
      return true;
    });
    return () => setBack(null);
  }, [filtersOpen, setBack]);

  useLayoutEffect(() => {
    if (catalog.current) catalog.current.scrollTop = 0;
  }, [query, filter, onlyUnhoused, element, rarity, eggLevel, current]);

  useLayoutEffect(() => {
    if (refocus.current) {
      (refocus.current === 'next' ? next : previous).current?.focus({ preventScroll: true });
      refocus.current = null;
    }
  }, [current]);
  function turnPage(direction: number) {
    const target = current + direction;
    refocus.current = target === 0 ? 'next' : target === pages - 1 ? 'previous' : null;
    setPage(target);
  }
  return (
    <section className="atlas-page">
      <header className="atlas-header">
        <BackButton onClick={onExit ?? (() => go('home'))} />
        <div className="page-heading">
          <h1>{ordering ? 'Яйца из Атласа' : 'Атлас драконов'}</h1>
          <p className="muted">
            Открыто видов{' '}
            <b>
              {discovered.size} из {speciesIds.length}
            </b>
            {' · В коллекции '}
            <b>{collection.length}</b>
          </p>
        </div>
        <button
          type="button"
          className="btn secondary atlas-filter-toggle"
          aria-haspopup="dialog"
          onClick={() => setFiltersOpen(true)}
        >
          Фильтры{filterCount ? ' · ' + filterCount : ''}
        </button>
        {state.tutorial === 'build-farm' && (
          <div className="panel tutorial-next">
            <button className="btn secondary" onClick={() => go('home')}>
              К строительству фермы
            </button>
          </div>
        )}
      </header>
      {filtersOpen && (
        <Modal
          label="Фильтры Атласа"
          className="atlas-filter-dialog"
          onClose={() => setFiltersOpen(false)}
          footer={
            <button type="button" className="btn" onClick={() => setFiltersOpen(false)}>
              Готово
            </button>
          }
        >
          <div className="atlas-tools">
            <input
              type="search"
              data-atlas-search=""
              aria-label="Поиск по атласу"
              placeholder="Название или стихия"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(0);
              }}
            />
            <div className="filters" role="group" aria-label="Раздел атласа">
              {(Object.keys(filterOptions) as Filter[]).map((key) => (
                <button
                  key={key}
                  data-filter={key}
                  aria-pressed={filter === key}
                  onClick={() => {
                    setFilter(key);
                    setEggLevel(null);
                    setPage(0);
                  }}
                >
                  {filterOptions[key]}
                </button>
              ))}
            </div>
            <div className="atlas-facets">
              <ChoiceFilter
                label="Стихия"
                value={element}
                options={[
                  { value: '', label: 'Все' },
                  ...elements.map((value) => ({
                    value,
                    label: value,
                    icon: <FoodMark element={value} />,
                  })),
                ]}
                onChange={(value) => {
                  setElement(value);
                  setPage(0);
                }}
              />
              <ChoiceFilter
                label="Редкость"
                value={rarity}
                options={[
                  { value: '', label: 'Любая' },
                  ...rarities.map((value) => ({ value, label: value })),
                ]}
                onChange={(value) => {
                  setRarity(value);
                  setPage(0);
                }}
              />
            </div>
            {filter === 'owned' && (
              <button
                className={'btn atlas-unhoused' + (onlyUnhoused ? '' : ' secondary')}
                type="button"
                aria-pressed={onlyUnhoused}
                onClick={() => {
                  setOnlyUnhoused(!onlyUnhoused);
                  setPage(0);
                }}
              >
                Без жилища
              </button>
            )}
            {eggLevel !== null && (
              <button
                className="btn secondary"
                type="button"
                onClick={() => {
                  setEggLevel(null);
                  setPage(0);
                }}
              >
                Яйца уровня {eggLevel} · Снять фильтр
              </button>
            )}
          </div>
        </Modal>
      )}
      <div className="atlas-results" data-atlas-results="">
        {results.length ? (
          <>
            <div className="atlas-pagebar">
              <span role="status">
                {start + 1}–{Math.min(results.length, start + pageSize)} из {results.length}
              </span>
              {pages > 1 && (
                <div>
                  <button
                    ref={previous}
                    className="btn secondary"
                    data-atlas-page="-1"
                    aria-label="Предыдущая страница"
                    disabled={current === 0}
                    onClick={() => turnPage(-1)}
                  >
                    <Icon name="chevronLeft" size={16} />
                  </button>
                  <span>
                    Стр. {current + 1} / {pages}
                  </span>
                  <button
                    ref={next}
                    className="btn secondary"
                    data-atlas-page="1"
                    aria-label="Следующая страница"
                    disabled={current === pages - 1}
                    onClick={() => turnPage(1)}
                  >
                    <Icon name="chevronRight" size={16} />
                  </button>
                </div>
              )}
            </div>
            <div className="atlas-catalog" ref={catalog}>
              <div className="atlas-grid">
                {results.slice(start, start + pageSize).map(({ id, species, dragon }) => (
                  <DragonCard
                    key={id}
                    id={species}
                    dragon={dragon}
                    hasHome={filter === 'owned' ? housed.has(id) : undefined}
                    open={openDragon}
                  />
                ))}
              </div>
            </div>
          </>
        ) : (
          <p className="panel empty-state" role="status">
            {query.trim() || element || rarity || eggLevel !== null
              ? 'Драконы с такими фильтрами не найдены.'
              : ordering
                ? 'Подходящих яиц пока нет.'
                : filter === 'owned'
                  ? collection.length
                    ? 'У всех драконов уже есть жилище.'
                    : 'В коллекции пока нет драконов.'
                  : 'Все виды уже открыты.'}
          </p>
        )}
      </div>
    </section>
  );
}
