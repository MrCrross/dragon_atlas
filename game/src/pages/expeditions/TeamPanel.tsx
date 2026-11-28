import { useEffect, useMemo, useRef, useState } from 'react';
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
  team: string[];
  draft: string[] | null;
  edit: (ids: string[] | null) => void;
  save: (ids: string[]) => void;
  notice: (message: string) => void;
}

export function TeamPanel({ dragons, team, draft, edit, save, notice }: TeamProps) {
  const [query, setQuery] = useState('');
  const [currentPage, setPage] = useState(0);
  const editButton = useRef<HTMLButtonElement>(null);
  const firstMember = useRef<HTMLButtonElement>(null);
  const editing = draft !== null;
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing) firstMember.current?.focus({ preventScroll: true });
    else if (wasEditing.current) editButton.current?.focus({ preventScroll: true });
    wasEditing.current = editing;
  }, [editing]);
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

  function beginEdit() {
    setQuery('');
    setPage(0);
    edit([...team]);
  }
  function toggle(id: string) {
    if (!draft) return;
    if (draft.includes(id)) edit(draft.filter((member) => member !== id));
    else if (draft.length < 3) edit([...draft, id]);
    else notice('Снимите одного дракона, чтобы освободить место.');
  }

  return (
    <article className="panel ex-pane" data-team>
      <div className="ex-section-head">
        <div>
          <span className="eyebrow">Драконы острова</span>
          <h2>Мой отряд</h2>
        </div>
        <span className="ex-count">{(draft ?? team).length} / 3</span>
      </div>
      {draft && dragons.length > pageSize && (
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
      <div className="ex-roster">
        {draft ? (
          <>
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
                  <span className="ex-box">
                    {draft.includes(dragon.id) && <Icon name="check" size={13} />}
                  </span>
                </button>
              ))
            ) : (
              <p>Дракон не найден.</p>
            )}
          </>
        ) : (
          team.map((id) => {
            const dragon = dragons.find((member) => member.id === id);
            return (
              dragon && (
                <div className="ex-roster-row" key={id}>
                  <Member dragon={dragon} />
                </div>
              )
            );
          })
        )}
      </div>
      {draft ? (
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
      ) : (
        <button
          type="button"
          ref={editButton}
          className="btn secondary ex-wide"
          data-team-edit
          onClick={beginEdit}
        >
          <Icon name="users" size={16} />
          Изменить отряд
        </button>
      )}
    </article>
  );
}
