import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DragonIdentity } from '../../entities/dragon';
import { age, game, type Dragon } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
import { searchText } from './playback';

const pageSize = 18;

function Member({ dragon }: { dragon: Dragon }) {
  return (
    <DragonIdentity dragon={dragon} portraitClassName="ex-roster-portrait" captionClassName="ex-roster-copy">
      {age.stage(dragon.level).name} · Ур. {dragon.level} · {game.dragonElementLabel(dragon)}
      {!!dragon.stars && ' · ' + '★'.repeat(dragon.stars)}
    </DragonIdentity>
  );
}

interface TeamProps {
  dragons: Dragon[];
  draft: string[];
  edit: (ids: string[] | null) => void;
  save: (ids: string[]) => void;
  notice: (message: string) => void;
}

export function TeamPanel({ dragons, draft, edit, save, notice }: TeamProps) {
  const [query, setQuery] = useState('');
  const [currentPage, setPage] = useState(0);
  const firstMember = useRef<HTMLButtonElement>(null);
  const roster = useRef<HTMLDivElement>(null);
  useEffect(() => {
    firstMember.current?.focus({ preventScroll: true });
  }, []);
  const normalized = searchText(query);
  const matches = useMemo(
    () =>
      dragons.filter((dragon) => {
        const nameEn = game.SPECIES[dragon.species].catalog?.nameEn ?? '';
        return searchText(game.dragonLabel(dragon) + ' ' + nameEn).includes(normalized);
      }),
    [dragons, normalized],
  );
  const count = Math.ceil(matches.length / pageSize);
  const page = Math.max(0, Math.min(currentPage, count - 1));
  const visible = matches.slice(page * pageSize, (page + 1) * pageSize);
  useLayoutEffect(() => {
    if (roster.current) roster.current.scrollTop = 0;
  }, [page, normalized]);

  function toggle(id: string) {
    if (draft.includes(id)) edit(draft.filter((member) => member !== id));
    else if (draft.length < 3) edit([...draft, id]);
    else notice('Снимите одного дракона, чтобы освободить место.');
  }

  return (
    <div className="ex ex-team-dialog-body">
      <span className="ex-count">Выбрано {draft.length} из 3</span>
      {dragons.length > pageSize && (
        <input
          className="roster-search"
          type="search"
          data-team-search
          placeholder="Имя дракона"
          aria-label="Найти дракона для отряда"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
        />
      )}
      {count > 1 && (
        <div className="atlas-pagebar">
          <button
            type="button"
            className="btn secondary"
            aria-label="Предыдущие драконы"
            data-team-page="-1"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            <Icon name="chevronLeft" size={16} />
          </button>
          <span>
            Стр. {page + 1} / {count}
          </span>
          <button
            type="button"
            className="btn secondary"
            aria-label="Следующие драконы"
            data-team-page="1"
            disabled={page === count - 1}
            onClick={() => setPage(page + 1)}
          >
            <Icon name="chevronRight" size={16} />
          </button>
        </div>
      )}
      <div className="ex-roster" ref={roster}>
        {visible.length ? (
          visible.map((dragon, i) => (
            <button
              type="button"
              key={dragon.id}
              ref={i === 0 ? firstMember : undefined}
              className="ex-roster-row ex-choice"
              aria-pressed={draft.includes(dragon.id)}
              data-team-member={dragon.id}
              onClick={() => toggle(dragon.id)}
            >
              <Member dragon={dragon} />
              <span className="ex-box">{draft.includes(dragon.id) && <Icon name="check" size={13} />}</span>
            </button>
          ))
        ) : (
          <p>Дракон не найден.</p>
        )}
      </div>
      <div className="ex-controls">
        <button
          type="button"
          className="btn"
          data-team-apply
          disabled={!draft.length}
          onClick={() => save(draft)}
        >
          Сохранить отряд
        </button>
        <button type="button" className="btn secondary" data-team-cancel onClick={() => edit(null)}>
          Отмена
        </button>
      </div>
    </div>
  );
}
