import type { ReactNode } from 'react';
import type { Fighter } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
import { Actor, Battlefield } from './BattleScene';

export function BattlePreparation({
  title,
  allies,
  enemies,
  enemyLabel,
  training,
  startLabel,
  canStart,
  leave,
  edit,
  recommend,
  start,
  opponentControl,
}: {
  title: string;
  allies: Fighter[];
  enemies: Fighter[];
  enemyLabel: string;
  training: boolean;
  startLabel: string;
  canStart: boolean;
  leave: () => void;
  edit?: () => void;
  recommend: () => void;
  start: () => void;
  opponentControl?: ReactNode;
}) {
  return (
    <Battlefield
      label="Подготовка к бою"
      location="Подготовка к бою"
      name={title}
      backLabel="Назад"
      leave={leave}
      enemyLabel={enemyLabel}
      training={training}
      footer={
        <div className="ex-battle-foot ex-prepare-controls">
          {edit ? (
            <>
              <button className="ex-arena-btn" type="button" onClick={edit}>
                <Icon name="users" size={16} /> Изменить отряд
              </button>
              <button className="ex-arena-btn" type="button" onClick={recommend}>
                <Icon name="spark" size={16} /> Подобрать отряд
              </button>
            </>
          ) : (
            <p className="ex-prepare-note">Вырастите дракона, чтобы собрать отряд.</p>
          )}
          {opponentControl}
          <button className="ex-arena-btn ex-primary" type="button" disabled={!canStart} onClick={start}>
            <Icon name="swords" size={16} /> {startLabel}
          </button>
        </div>
      }
    >
      {formation(allies, 'ally')}
      {formation(enemies, 'npc')}
    </Battlefield>
  );
}

function formation(fighters: Fighter[], side: 'ally' | 'npc') {
  return fighters.map((fighter, slot) => (
    <Actor
      key={fighter.id}
      fighter={fighter}
      side={side}
      slot={slot}
      count={fighters.length}
      hp={fighter.hp}
      showElements
    />
  ));
}
