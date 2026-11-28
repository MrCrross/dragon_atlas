import { game, type Dragon } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';

const glyphs: Record<string, string> = {
  ember: 'flame',
  tide: 'water',
  grove: 'leaf',
  mist: 'water',
  bloom: 'leaf',
  amber: 'flame',
  aurora: 'spark',
};

export function ElementBadge({ id, dragon }: { id: string; dragon?: Dragon }) {
  return (
    <span className={'element el-' + id}>
      <Icon name={glyphs[id] ?? 'spark'} size={13} />
      {game.dragonElementLabel(dragon ?? { species: id })}
    </span>
  );
}
