import { useState } from 'react';
import { DragonPortrait } from '../../entities/dragon';
import { age, game, type TrainingOpponent } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
import { Modal } from '../../shared/ui/Modal';
import { searchText } from './playback';

const rivals = Object.values(game.SPECIES).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
const levels = Array.from({ length: game.MAX_LEVEL }, (_, index) => index + 1);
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
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label>
            Соперник
            <select
              value={matching.some(({ id }) => id === active.species) ? active.species : ''}
              onChange={(event) => changeOpponent({ ...active, species: event.target.value })}
            >
              <option value="" disabled>
                {matching.length ? 'Выберите дракона' : 'Драконы не найдены'}
              </option>
              {matching.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Уровень
            <select
              value={active.level}
              onChange={(event) => changeOpponent({ ...active, level: Number(event.target.value) })}
            >
              {levels.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </select>
          </label>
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
