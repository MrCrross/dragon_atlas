import { useState } from 'react';
import { age, game, type Dragon, type GameState } from '../../game/@x/dragon';
import { Icon } from '../../../shared/ui/Icon';

interface FeedingProps {
  state: GameState;
  act<R>(command: (draft: GameState) => R): R;
  notice(message: string): void;
}
const amount = new Intl.NumberFormat('ru-RU');

export function bonusLabel(milestone: Dragon['strengthenedAt']) {
  return '+' + Math.round(100 * (game.levelBonus(milestone) - 1)) + '%';
}

export function growthMilestone({ level, strengthenedAt }: Dragon) {
  if (age.stage(level).key !== age.stage(level - 1).key) return age.stage(level).name + ' · Ур. ' + level;
  return strengthenedAt === level ? 'Усиление ' + bonusLabel(strengthenedAt) : '';
}

const commands = {
  feed: { label: 'Покормить', icon: 'food', run: game.feed },
  evolve: { label: 'Повзрослеть', icon: 'spark', run: game.evolve },
  strengthen: { label: 'Усилить', icon: 'shield', run: game.strengthen },
};

export function useFeeding(id: string, { state, act, notice }: FeedingProps, onFed?: () => void) {
  const [preferred, selectFood] = useState('');
  const dragon = game.owned(state, id);
  const { cost, action, milestone } = game.growthInfo(state, id);
  const command = action ? commands[action] : null;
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
    if (action === 'evolve' && dragon) {
      const level = dragon.level + 1;
      hint = age.stage(level).name + ' · Ур. ' + level + '. Двойная порция корма текущего возраста. ' + hint;
    }
  }
  const before =
    dragon && milestone && game.stats(dragon.species, dragon.level, dragon.strengthenedAt, dragon.stars);
  const after = dragon && milestone && game.stats(dragon.species, dragon.level, milestone, dragon.stars);
  const preview = before && after ? { before, after } : null;
  function feed() {
    if (!ready || !selected || !command) return;
    const result = act((draft) => command.run(draft, id, Date.now(), selected.id));
    notice(result.message);
    if (result.ok) onFed?.();
  }
  return { cost, action, command, preview, ready, hint, foods, foodId: selected?.id ?? '', selectFood, feed };
}

export function StrengthPreview({ preview }: { preview: ReturnType<typeof useFeeding>['preview'] }) {
  if (!preview) return null;
  const { before, after } = preview;
  return (
    <dl className="strength-preview" aria-label="Характеристики после усиления">
      {(
        [
          ['Здоровье', 'hp'],
          ['Атака', 'attack'],
        ] as const
      ).map(([label, stat]) => (
        <div key={stat}>
          <dt>{label}</dt>
          <dd>
            {amount.format(before[stat])} → {amount.format(after[stat])}{' '}
            <strong>(+{amount.format(after[stat] - before[stat])})</strong>
          </dd>
        </div>
      ))}
    </dl>
  );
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
  if (!feeding.command)
    return (
      <div className="max-level">
        <Icon name="check" /> Достигнут высший уровень
      </div>
    );
  return (
    <>
      <StrengthPreview preview={feeding.preview} />
      <FoodPicker feeding={feeding} />
      <button
        className="btn full"
        data-growth=""
        data-action={feeding.action ?? undefined}
        disabled={!feeding.ready}
        onClick={feeding.feed}
      >
        <Icon name={feeding.command.icon} size={18} /> {feeding.command.label} · {amount.format(feeding.cost)}
      </button>
      <small className="food-choice-hint">{feeding.hint}</small>
    </>
  );
}
