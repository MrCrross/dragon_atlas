import { useState } from 'react';
import { DragonPortrait } from '../../entities/dragon';
import { age, game, type TrainingOpponent } from '../../entities/game';
import { ChoiceCard } from '../../shared/ui/ChoiceCard';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import { searchText } from './playback';

const rivals = Object.values(game.SPECIES).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
const pageSize = 12;
export const defaultOpponent: TrainingOpponent = { species: 'grove', level: 1 };

export function TrainingOpponents({
  opponents,
  close,
  save,
}: {
  opponents: TrainingOpponent[];
  close: () => void;
  save: (ids: TrainingOpponent[]) => void;
}) {
  const [draft, setDraft] = useState(opponents);
  const [slot, setSlot] = useState(0);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const active = draft[slot];
  const awakenedAt = game.strengthMilestone(active.level);
  const terms = searchText(query);
  const matching = rivals.filter(({ id, name, catalog }) =>
    searchText(
      [name, catalog?.nameEn, game.dragonElementLabel({ species: id, awakenedAt })].join(' '),
    ).includes(terms),
  );
  const stats = game.stats(active.species, active.level, awakenedAt)!;

  function selectSlot(next: number) {
    setSlot(next);
    setQuery('');
    setLimit(pageSize);
  }
  function changeOpponent(opponent: TrainingOpponent) {
    setDraft((old) => old.map((item, index) => (index === slot ? opponent : item)));
  }

  return (
    <Modal
      label="Отряд соперника"
      className="ex ex-rival-dialog"
      onClose={close}
      footer={
        <button className="btn" type="button" onClick={() => save(draft)}>
          Сохранить соперников
        </button>
      }
    >
      <div className="ex-rival-editor">
        <div className="ex-rival-slots" role="group" aria-label="Драконы соперника">
          {draft.map(({ species, level }, index) => (
            <button
              key={index}
              type="button"
              className="btn secondary"
              aria-pressed={index === slot}
              aria-label={`Соперник ${index + 1}. ${game.SPECIES[species].name}, уровень ${level}`}
              onClick={() => selectSlot(index)}
            >
              <DragonPortrait species={species} level={level} />
              <span>
                {game.SPECIES[species].name}
                <small>Ур. {level}</small>
              </span>
            </button>
          ))}
          {draft.length < 3 && (
            <button
              className="btn secondary ex-add-rival"
              type="button"
              onClick={() => {
                setDraft([...draft, defaultOpponent]);
                selectSlot(draft.length);
              }}
            >
              <Icon name="plus" size={16} /> Добавить
            </button>
          )}
        </div>
        <div className="ex-rival-controls">
          <label>
            Поиск
            <input
              type="search"
              value={query}
              placeholder="Название или стихия"
              onChange={(event) => {
                setQuery(event.target.value);
                setLimit(pageSize);
              }}
            />
          </label>
          <label>
            Уровень · {active.level}
            <input
              type="range"
              aria-label="Уровень"
              min={1}
              max={game.MAX_LEVEL}
              value={active.level}
              onChange={(event) => changeOpponent({ ...active, level: Number(event.target.value) })}
            />
          </label>
        </div>
        <div className="ex-rival-choices" role="group" aria-label="Доступные соперники">
          {matching.slice(0, limit).map(({ id, name }) => (
            <ChoiceCard
              key={id}
              name={name}
              image={<DragonPortrait species={id} level={active.level} loading="lazy" />}
              detail={game.dragonElementLabel({ species: id, awakenedAt })}
              selected={id === active.species}
              onClick={() => changeOpponent({ ...active, species: id })}
            />
          ))}
          {!matching.length && <p>Драконы не найдены</p>}
          {matching.length > limit && (
            <button type="button" className="btn secondary" onClick={() => setLimit(limit + pageSize)}>
              Показать ещё
            </button>
          )}
        </div>
        <div className="ex-rival-detail">
          <p>
            {age.stage(active.level).name} ·{' '}
            {game.dragonElementLabel({ species: active.species, awakenedAt })}
            <small>
              Здоровье {stats.hp} · Атака {stats.attack}
            </small>
          </p>
          {draft.length > 1 && (
            <button
              className="btn secondary"
              type="button"
              onClick={() => {
                setDraft(draft.filter((_, index) => index !== slot));
                selectSlot(Math.min(slot, draft.length - 2));
              }}
            >
              Убрать дракона
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
