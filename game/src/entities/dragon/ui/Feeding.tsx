import { useState } from 'react';
import { age, game, type GameState } from '../../game/@x/dragon';
import { Icon } from '../../../shared/ui/Icon';

interface FeedingProps {
  state: GameState;
  act<R>(command: (draft: GameState) => R): R;
  notice(message: string): void;
}
const amount = new Intl.NumberFormat('ru-RU');

export function bonusLabel(level: number) {
  return '+' + Math.round(100 * (game.levelBonus(level) - 1)) + '%';
}

export function growthMilestone(level: number) {
  if (age.stage(level).key !== age.stage(level - 1).key) return age.stage(level).name + ' · Ур. ' + level;
  return game.levelBonus(level) > game.levelBonus(level - 1) ? 'Усиление ' + bonusLabel(level) : '';
}

export function useFeeding(id: string, { state, act, notice }: FeedingProps, onFed?: () => void) {
  const [preferred, selectFood] = useState('');
  const { cost, action } = game.growthInfo(state, id);
  const foods = game.feedingOptions(state, id);
  const selected =
    foods.find((food) => food.id === preferred) ?? foods.find((food) => food.amount >= cost) ?? foods[0];
  const ready = Boolean(cost && selected && selected.amount >= cost);
  let hint = cost ? 'Нет подходящего вида корма' : 'Дракон достиг высшего уровня';
  if (cost && selected) {
    const missing = cost - selected.amount;
    const crop = game.CROPS[selected.id];
    hint =
      missing > 0
        ? 'Нужно ещё ' +
          amount.format(missing) +
          ' · ' +
          game.BUILDINGS[crop.farmType].name +
          ' (ур. ' +
          crop.minLevel +
          ')'
        : 'В запасе ' + amount.format(selected.amount);
    const dragon = game.owned(state, id);
    if (action === 'evolve' && dragon) {
      const level = dragon.level + 1;
      hint = age.stage(level).name + ' · Ур. ' + level + '. Двойная порция корма текущего возраста. ' + hint;
    }
  }
  function feed() {
    if (!ready || !selected) return;
    const apply = action === 'evolve' ? game.evolve : game.feed;
    const result = act((draft) => apply(draft, id, Date.now(), selected.id));
    notice(result.message);
    if (result.ok) {
      selectFood(selected.id);
      onFed?.();
    }
  }
  return { cost, action, ready, hint, foods, foodId: selected?.id ?? '', selectFood, feed };
}

export function FoodPicker({ feeding }: { feeding: ReturnType<typeof useFeeding> }) {
  return (
    <label className="food-choice" hidden={!feeding.cost}>
      <span>Корм для дракона</span>
      <select
        data-food-choice=""
        value={feeding.foodId}
        onChange={(event) => feeding.selectFood(event.target.value)}
      >
        {feeding.foods.map((food) => (
          <option key={food.id} value={food.id}>
            {food.name} · {food.element || 'Общий'} · {amount.format(food.amount)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FeedingControls({ id, onFed, ...props }: FeedingProps & { id: string; onFed?: () => void }) {
  const feeding = useFeeding(id, props, onFed);
  if (!feeding.cost)
    return (
      <div className="max-level">
        <Icon name="check" /> Достигнут высший уровень
      </div>
    );
  const evolve = feeding.action === 'evolve';
  return (
    <>
      <FoodPicker feeding={feeding} />
      <button
        className="btn full"
        data-growth=""
        data-action={feeding.action ?? undefined}
        disabled={!feeding.ready}
        onClick={feeding.feed}
      >
        <Icon name={evolve ? 'spark' : 'food'} size={18} /> {evolve ? 'Повзрослеть' : 'Покормить'} ·{' '}
        {amount.format(feeding.cost)}
      </button>
      <small className="food-choice-hint">{feeding.hint}</small>
    </>
  );
}
