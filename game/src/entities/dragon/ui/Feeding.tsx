import { useState } from 'react';
import { age, game, type Dragon, type GameState } from '../../game/@x/dragon';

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
        : '';
  }
  const evolving = action === 'evolve';
  const nextLevel = dragon ? dragon.level + Number(evolving) : 0;
  const evolution = evolving ? age.stage(nextLevel).name + ' · Ур. ' + nextLevel : '';
  let preview = null;
  if (dragon && (milestone || evolving)) {
    const before = game.stats(dragon.species, dragon.level, dragon.strengthenedAt, dragon.stars);
    const after = game.stats(dragon.species, nextLevel, milestone ?? dragon.strengthenedAt, dragon.stars);
    const label = evolving ? 'Характеристики после взросления' : 'Характеристики после усиления';
    if (before && after) preview = { before, after, label };
  }
  function feed() {
    if (!ready || !selected || !command) return;
    const result = act((draft) => command.run(draft, id, Date.now(), selected.id));
    notice(result.message);
    if (result.ok) onFed?.();
  }
  return {
    cost,
    action,
    command,
    preview,
    evolution,
    ready,
    hint,
    foods,
    foodId: selected?.id ?? '',
    selectFood,
    feed,
  };
}

export function GrowthPreview({ preview }: { preview: ReturnType<typeof useFeeding>['preview'] }) {
  if (!preview) return null;
  const { before, after, label: heading } = preview;
  return (
    <dl className="strength-preview" aria-label={heading}>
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
