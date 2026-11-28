import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DragonPortrait } from '../../entities/dragon';
import { game } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { filterOptions, matchingSpecies, speciesIds, type Filter } from './catalog';
import { ElementBadge } from './ElementBadge';

const pageSize = 24;

const DragonCard = memo(function DragonCard({
  id,
  level,
  open,
}: {
  id: string;
  level?: number;
  open: (id: string) => void;
}) {
  const species = game.SPECIES[id];
  return (
    <button
      className={'dragon-card' + (level ? '' : ' undiscovered')}
      data-dragon={id}
      onClick={() => open(id)}
    >
      <span className="dragon-portrait">
        <DragonPortrait species={id} loading="lazy" decoding="async" />
        <span className="level">
          {level ? (
            'Ур. ' + level
          ) : (
            <>
              <Icon name="lock" size={13} /> Не открыт
            </>
          )}
        </span>
      </span>
      <span className="dragon-caption">
        <span>
          <ElementBadge id={id} />
          <strong>{species.name}</strong>
          <small className="card-rarity">{species.rarity}</small>
        </span>
        <span className="card-arrow">
          <Icon name="chevronRight" size={16} />
        </span>
      </span>
    </button>
  );
});

export function AtlasPage({ state, openDragon, go }: PageProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const previous = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const refocus = useRef<'next' | 'previous' | null>(null);
  const levels = useMemo(() => {
    const firstOfSpecies = new Map<string, number>();
    for (const dragon of state.dragons) {
      if (!firstOfSpecies.has(dragon.species)) firstOfSpecies.set(dragon.species, dragon.level);
    }
    return firstOfSpecies;
  }, [state.dragons]);
  const results = useMemo(() => matchingSpecies(query, filter, levels), [query, filter, levels]);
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
            {levels.size} из {speciesIds.length}
          </b>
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
        <div className="filters" role="group" aria-label="Фильтр атласа">
          {(Object.keys(filterOptions) as Filter[]).map((key) => (
            <button
              key={key}
              data-filter={key}
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(0);
              }}
            >
              {filterOptions[key]}
            </button>
          ))}
        </div>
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
              {results.slice(start, start + pageSize).map((id) => (
                <DragonCard key={id} id={id} level={levels.get(id)} open={openDragon} />
              ))}
            </div>
          </>
        ) : (
          <p className="panel empty-state" role="status">
            {query.trim() ? 'Драконы по этому запросу не найдены.' : 'Все виды уже открыты.'}
          </p>
        )}
      </div>
    </section>
  );
}
