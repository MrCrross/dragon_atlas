import { game, type Dragon } from '../../game/@x/dragon';
import { ChoiceCard } from '../../../shared/ui/ChoiceCard';
import { DragonPortrait } from './DragonPortrait';

export function DragonChoice({
  dragon,
  note,
  selected,
  onClick,
}: {
  dragon: Dragon;
  note?: string;
  selected?: boolean;
  onClick: () => void;
}) {
  return (
    <ChoiceCard
      name={game.dragonLabel(dragon)}
      image={<DragonPortrait species={dragon.species} level={dragon.level} loading="lazy" />}
      detail={['Ур. ' + dragon.level, game.dragonElementLabel(dragon), note].filter(Boolean).join(' · ')}
      selected={selected}
      onClick={onClick}
    />
  );
}
