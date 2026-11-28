import { useMemo } from 'react';
import { DragonPortrait } from '../../entities/dragon';
import { facilities, game, type Dragon, type GameState } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { duration, type Pair } from './model';

function ParentSelect({
  pair,
  index,
  state,
  parents,
  choose,
}: {
  pair: Pair;
  index: 0 | 1;
  state: GameState;
  parents: Dragon[];
  choose: (pair: Pair) => void;
}) {
  const parent = game.owned(state, pair[index]);
  const label = index === 0 ? 'Первый родитель' : 'Второй родитель';
  return (
    <label className="nursery-parent">
      {parent && <DragonPortrait className="nursery-thumb" species={parent.species} level={parent.level} />}
      <span>
        <small>{label}</small>
        <select
          data-parent={index}
          aria-label={label}
          value={pair[index]}
          onChange={(event) =>
            choose(index === 0 ? [event.target.value, pair[1]] : [pair[0], event.target.value])
          }
        >
          {parents.map((dragon) => (
            <option key={dragon.id} value={dragon.id} disabled={dragon.id === pair[1 - index]}>
              {game.dragonLabel(dragon)} · ур. {dragon.level}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}

function Offspring({ choices, state }: { choices: string[]; state: GameState }) {
  if (choices.length === 1) {
    const child = game.SPECIES[choices[0]];
    const owned = state.dragons.some((dragon) => dragon.species === child.id);
    return (
      <div className="nursery-result">
        <DragonPortrait className="nursery-thumb" species={child.id} level={1} />
        <div>
          <small>Потомство</small>
          <h3>{child.name}</h3>
          <p>
            {owned
              ? 'На острове появится ещё один дракон этого вида.'
              : child.rarity + ' · ' + game.dragonElementLabel({ species: child.id })}
          </p>
        </div>
      </div>
    );
  }
  const names = choices.map((id) => game.SPECIES[id].name).sort((a, b) => a.localeCompare(b, 'ru'));
  return (
    <details className="nursery-hint">
      <summary>Возможные виды потомства ({names.length})</summary>
      <p>Из яйца вылупится один из этих драконов. Каждый вид выпадает с одинаковым шансом.</p>
      <p>{names.join(', ')}.</p>
    </details>
  );
}

interface PairProps extends Pick<PageProps, 'state' | 'act' | 'notice'> {
  slot: number;
  parents: Dragon[];
  pair: Pair;
  choose: (pair: Pair) => void;
}
export function PairForm({ state, act, notice, slot, parents, pair, choose }: PairProps) {
  const first = game.owned(state, pair[0])?.species ?? '';
  const second = game.owned(state, pair[1])?.species ?? '';
  const choices = useMemo(() => game.breedingOptions(first, second, state), [first, second, state]);
  const cost = game.breedCost(first, second);
  const denLevel = facilities.building(state, 'den', slot)?.level;
  const times = choices.map((id) => game.breedDuration(id, denLevel));
  const min = Math.min(...times);
  const max = Math.max(...times);
  function breed() {
    const result = act((draft) => game.breed(draft, ...pair, Date.now(), Math.random, slot));
    notice(result.message);
  }
  return (
    <section className="panel nursery-sheet">
      <h2>Родительская пара</h2>
      <div className="nursery-parents">
        <ParentSelect state={state} parents={parents} pair={pair} index={0} choose={choose} />
        <ParentSelect state={state} parents={parents} pair={pair} index={1} choose={choose} />
      </div>
      {choices.length ? (
        <Offspring state={state} choices={choices} />
      ) : (
        <p>Стихийные постройки для потомства пока закрыты.</p>
      )}
      <div className="nursery-terms">
        <span>
          <Icon name="coin" />
          Золото <b>{cost}</b>
        </span>
        <span>
          <Icon name="clock" />
          До появления яйца{' '}
          <b>
            {choices.length ? duration(min) : '—'}
            {choices.length > 0 && min !== max && ' – ' + duration(max)}
          </b>
        </span>
      </div>
      {state.gold < cost && <p className="nursery-shortage">Нужно ещё {cost - state.gold} золота.</p>}
      <button
        className="btn nursery-action"
        data-breed=""
        disabled={state.gold < cost || !choices.length}
        onClick={breed}
      >
        <Icon name="egg" />
        Начать разведение
      </button>
    </section>
  );
}
