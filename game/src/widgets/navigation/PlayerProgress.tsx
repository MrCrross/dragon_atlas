import { useEffect, useRef, useState } from 'react';
import { game, type GameState } from '../../entities/game';

export function PlayerProgress({ state }: { state: GameState }) {
  const [open, setOpen] = useState(false);
  const summary = useRef<HTMLElement>(null);
  const progress = game.playerProgress(state);
  const next = progress.to === null ? null : game.levelReward(progress.level + 1);

  useEffect(() => {
    if (!open) return;
    function outside(event: MouseEvent) {
      if (event.target instanceof Node && !summary.current?.contains(event.target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
    }
    document.addEventListener('click', outside, true);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('click', outside, true);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  return (
    <details className="player-progress" open={open}>
      <summary
        ref={summary}
        aria-label={'Уровень игрока ' + progress.level}
        onClick={(event) => {
          event.preventDefault();
          setOpen(!open);
        }}
      >
        <span>Ур. {progress.level}</span>
        <progress
          aria-label="Опыт до следующего уровня"
          value={progress.to === null ? 1 : progress.xp - progress.from}
          max={progress.to === null ? 1 : progress.to - progress.from}
        />
      </summary>
      <div className="player-progress-info">
        <strong>Уровень игрока {progress.level}</strong>
        <span>{progress.to === null ? 'Достигнут предел' : progress.xp + ' / ' + progress.to + ' XP'}</span>
        {progress.level + 1 === game.COLLECT_ALL_PLAYER_LEVEL && <span>Откроется «Собрать всё»</span>}
        {!!next?.elements.length && <span>Откроются фермы и жилища · {next.elements.join(', ')}</span>}
        {next && (
          <span>
            Награда · {next.gold} золота · {next.food} корма (
            {next.foodIds.map((id) => game.FOODS[id].name).join(', ')})
            {next.boostHours > 0 && ' · ускорение на ' + next.boostHours + ' ч'}
            {next.materials > 0 && ' · звёздный материал'}
          </span>
        )}
      </div>
    </details>
  );
}
