import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DragonPortrait } from '../../entities/dragon';
import { game, type Dragon } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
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

export function AtlasPage({ state, openDragon, go, target }: PageProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [onlyUnhoused, setOnlyUnhoused] = useState(false);
  const [element, setElement] = useState('');
  const [rarity, setRarity] = useState('');
  const [eggLevel, setEggLevel] = useState<number | null>(null);
  const [lastTarget, setLastTarget] = useState<string>();
  const [page, setPage] = useState(0);
  if (target !== lastTarget) {
    setLastTarget(target);
    if (target === 'collection' || target?.startsWith('eggs:')) {
      setQuery('');
      setElement('');
      setRarity('');
      setFilter(target === 'collection' ? 'owned' : 'all');
      setOnlyUnhoused(false);
      setEggLevel(target === 'collection' ? null : Number(target.slice('eggs:'.length)));
      setPage(0);
    }
  }
  const previous = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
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
    if (filter === 'owned')
      return collection
        .filter((dragon) => (!onlyUnhoused || !housed.has(dragon.id)) && matches(dragon.species, dragon))
        .map((dragon) => ({ id: dragon.id, species: dragon.species, dragon }));
    return speciesIds
      .filter(
        (id) =>
          (filter !== 'missing' || !discovered.has(id)) &&
          (eggLevel === null || (game.catalogEggCost(id) > 0 && game.eggUnlock(id) === eggLevel)) &&
          matches(id),
      )
      .map((id) => ({ id, species: id, dragon: discovered.get(id) }));
  }, [query, element, rarity, filter, collection, discovered, eggLevel, onlyUnhoused, housed]);
  const pages = Math.ceil(results.length / pageSize);
  const current = Math.max(0, Math.min(page, pages - 1));
  const start = current * pageSize;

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
    <section>
      <header className="page-heading">
        <div className="eyebrow">
          <Icon name="book" size={16} /> Полевой справочник
        </div>
        <h1>Атлас драконов</h1>
        <p className="muted">
          Открыто видов{' '}
          <b>
            {discovered.size} из {speciesIds.length}
          </b>
          {' · В коллекции '}
          <b>{collection.length}</b>
        </p>
      </header>
      {state.tutorial === 'build-farm' && (
        <div className="panel tutorial-next">
          <p>В Атласе можно посмотреть виды драконов и подобрать корм. Теперь постройте на острове ферму.</p>
          <button className="btn secondary" onClick={() => go('home')}>
            К строительству фермы
          </button>
        </div>
      )}
      <div className="atlas-tools">
        <input
          type="search"
          data-atlas-search=""
          aria-label="Поиск по атласу"
          placeholder="Название, стихия или редкость"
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
          <label>
            Стихия
            <select
              value={element}
              onChange={(event) => {
                setElement(event.target.value);
                setPage(0);
              }}
            >
              <option value="">Все стихии</option>
              {elements.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Редкость
            <select
              value={rarity}
              onChange={(event) => {
                setRarity(event.target.value);
                setPage(0);
              }}
            >
              <option value="">Любая редкость</option>
              {rarities.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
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
      <div data-atlas-results="">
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
          </>
        ) : (
          <p className="panel empty-state" role="status">
            {query.trim() || element || rarity || eggLevel !== null
              ? 'Драконы с такими фильтрами не найдены.'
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
