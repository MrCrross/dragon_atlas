import { useId, useMemo, useState } from 'react';
import { DragonChoice, DragonPortrait } from '../../entities/dragon';
import { FoodIcon } from '../../entities/food';
import { facilities, game, type Dragon, type GameState } from '../../entities/game';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { ChoiceCard } from '../../shared/ui/ChoiceCard';
import { Modal } from '../../shared/ui/Modal';
import { duration, type Pair } from './model';

function ParentChoice({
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
  const [picking, setPicking] = useState(false);
  return (
    <>
      <ChoiceCard
        name={label}
        image={parent && <DragonPortrait species={parent.species} level={parent.level} />}
        detail={parent && game.dragonLabel(parent) + ' · Ур. ' + parent.level}
        end={<Icon name="chevronRight" size={16} />}
        onClick={() => setPicking(true)}
      />
      {picking && (
        <Modal label={label} className="choice-dialog" onClose={() => setPicking(false)}>
          <div className="choice-list">
            {parents
              .filter((dragon) => dragon.id !== pair[1 - index])
              .map((dragon) => (
                <DragonChoice
                  key={dragon.id}
                  dragon={dragon}
                  selected={dragon.id === pair[index]}
                  onClick={() => {
                    choose(index === 0 ? [dragon.id, pair[1]] : [pair[0], dragon.id]);
                    setPicking(false);
                  }}
                />
              ))}
          </div>
        </Modal>
      )}
    </>
  );
}

function Offspring({ choices, state }: { choices: string[]; state: GameState }) {
  const titleId = useId();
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
  const species = choices.map((id) => game.SPECIES[id]).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return (
    <div className="nursery-offspring">
      <div className="nursery-offspring-heading">
        <h3 id={titleId}>Возможные виды потомства ({species.length})</h3>
        <small>У всех видов одинаковый шанс</small>
      </div>
      <ul className="nursery-offspring-list" role="list" aria-labelledby={titleId} tabIndex={0}>
        {species.map((child) => (
          <li key={child.id} className="nursery-offspring-card">
            <DragonPortrait species={child.id} level={1} loading="lazy" decoding="async" />
            <strong>{child.name}</strong>
            <small>{game.dragonElementLabel({ species: child.id })}</small>
            <small>{child.rarity}</small>
          </li>
        ))}
      </ul>
    </div>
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
  const lockedChild = !choices.length && (game.recipe(first, second) ?? (first === second ? first : ''));
  const cost = game.breedCost(first, second);
  const food = game.FOODS[game.BREED_FOOD];
  const available = game.foodAmount(state, food.id);
  const denLevel = facilities.building(state, 'den', slot)?.level;
  const times = choices.map((id) => game.breedDuration(id, denLevel));
  const min = Math.min(...times);
  const max = Math.max(...times);
  function breed() {
    const result = act((draft) => game.breed(draft, ...pair, Date.now(), Math.random, slot));
    notice(result.message);
  }
  return (
    <section className="nursery-pair">
      <h3>Родительская пара</h3>
      <div className="nursery-parents">
        <ParentChoice state={state} parents={parents} pair={pair} index={0} choose={choose} />
        <ParentChoice state={state} parents={parents} pair={pair} index={1} choose={choose} />
      </div>
      <div className="nursery-terms">
        <span>
          <FoodIcon id={food.id} />
          {food.name} <b>{cost}</b>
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
      {available < cost && <p className="nursery-shortage">Нужно ещё {cost - available} мягкой смеси.</p>}
      <button
        className="btn nursery-action"
        data-breed=""
        disabled={available < cost || !choices.length}
        onClick={breed}
      >
        <Icon name="egg" />
        Начать разведение
      </button>
      {choices.length ? (
        <Offspring key={first + ':' + second} state={state} choices={choices} />
      ) : lockedChild ? (
        <p>
          {game.SPECIES[lockedChild].name} доступен с {game.eggUnlock(lockedChild)}-го уровня игрока.
        </p>
      ) : (
        <p>Стихийные постройки для потомства пока закрыты.</p>
      )}
    </section>
  );
}
