import { useLayoutEffect, useRef, type CSSProperties, type Ref } from 'react';
import { game, type GameState } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
import type { DisplayReward } from './playback';

const coordinates = [
  [8, 68],
  [18, 29],
  [28, 64],
  [38, 27],
  [47, 62],
  [56, 25],
  [65, 59],
  [74, 22],
  [83, 56],
  [92, 20],
];
const portraitCoordinates = coordinates.map((_, index) => [index % 2 ? 72 : 28, 8 + 9.3 * index]);
const chapterSize = coordinates.length;
const chapters = game.STAGES.filter(({ id }) => id % chapterSize === 0);

export function stageNumber(id: number) {
  return String(id + 1).padStart(2, '0');
}

export function RewardList({ reward }: { reward: DisplayReward }) {
  if (
    !reward.gold &&
    !reward.food &&
    !reward.boostHours &&
    !reward.building &&
    !reward.materials &&
    !reward.xp &&
    !reward.timeCrystals
  )
    return <small>Запасы заполнены</small>;
  return (
    <>
      {reward.gold > 0 && (
        <span className="ex-res">
          <Icon name="coin" size={16} />
          {reward.gold} золота
        </span>
      )}
      {reward.food > 0 && (
        <span className="ex-res">
          <Icon name="food" size={16} />
          {reward.foodId ? game.CROPS[reward.foodId].name : 'Стихийный корм'} × {reward.food}
        </span>
      )}
      {reward.boostHours > 0 && (
        <span className="ex-res">
          <Icon name="crystal" size={16} />
          Ускорение на {reward.boostHours} ч
          {reward.boostChance !== undefined && reward.boostChance < 1
            ? ' · шанс ' + Math.round(reward.boostChance * 100) + '%'
            : ''}
        </span>
      )}
      {reward.building && (
        <span className="ex-res">
          <Icon name="egg" size={16} />
          {game.BUILDINGS[reward.building].name} · бесплатно в меню «Строить»
        </span>
      )}
      {!!reward.xp && <span className="ex-res">{reward.xp} XP</span>}
      {!!reward.materials && <span className="ex-res">★ {reward.materials} мат.</span>}
      {!!reward.timeCrystals && (
        <span className="ex-res">
          <Icon name="crystal" size={16} /> {reward.timeCrystals} крист. времени
        </span>
      )}
    </>
  );
}

function stageStatus(id: number, state: GameState) {
  return id > state.cleared ? 'Закрыто' : game.expeditionWon(state, id) ? 'Пройдено' : 'Доступно';
}

export function ExpeditionMap({
  selected,
  state,
  select,
  open,
  activePin,
}: {
  selected: number;
  state: GameState;
  select: (stage: number) => void;
  open: (stage: number) => void;
  activePin: Ref<HTMLButtonElement>;
}) {
  const chapter = game.STAGES[selected].chapter;
  const chapterStrip = useRef<HTMLDivElement>(null);
  const activeChapter = useRef<HTMLLabelElement>(null);
  useLayoutEffect(() => {
    if (!chapterStrip.current || !activeChapter.current) return;
    const strip = chapterStrip.current;
    const item = activeChapter.current.getBoundingClientRect();
    const bounds = strip.getBoundingClientRect();
    if (item.left < bounds.left) strip.scrollLeft -= bounds.left - item.left + 4;
    else if (item.right > bounds.right) strip.scrollLeft += item.right - bounds.right + 4;
  }, [chapter]);
  return (
    <div className="ex-map" role="group" aria-label="Острова экспедиции">
      <div className="ex-chapters" role="radiogroup" aria-label="Главы экспедиции" ref={chapterStrip}>
        {chapters
          .filter(({ id }) => id <= state.cleared)
          .map(({ id, chapter: index, region }) => (
            <label key={id} ref={index === chapter ? activeChapter : undefined}>
              <input
                type="radio"
                name="expedition-chapter"
                checked={index === chapter}
                onChange={() => {
                  const last = Math.min(state.cleared, id + chapterSize - 1);
                  select(
                    game.STAGES.slice(id, last + 1).find((stage) => !game.expeditionWon(state, stage.id))
                      ?.id ?? last,
                  );
                }}
              />
              <span>
                {index + 1}. {region}
              </span>
            </label>
          ))}
      </div>
      <div className="ex-map-track">
        <RouteLine points={coordinates} />
        <RouteLine points={portraitCoordinates} portrait />
        {game.STAGES.slice(chapter * chapterSize, (chapter + 1) * chapterSize).map((stage, index) => {
          const [x, y] = coordinates[index];
          const [portraitX, portraitY] = portraitCoordinates[index];
          const locked = stage.id > state.cleared;
          const won = game.expeditionWon(state, stage.id);
          const css = locked ? 'ex-locked' : won ? 'ex-cleared' : 'ex-open';
          const style = {
            '--map-x': x + '%',
            '--map-y': y + '%',
            '--portrait-x': portraitX + '%',
            '--portrait-y': portraitY + '%',
          } as CSSProperties;
          return (
            <button
              key={stage.id}
              type="button"
              className={'ex-pin ' + css}
              data-stage={stage.id}
              style={style}
              ref={selected === stage.id ? activePin : undefined}
              aria-current={selected === stage.id ? 'step' : undefined}
              aria-haspopup="dialog"
              aria-label={[stageNumber(stage.id), stage.name, stageStatus(stage.id, state)].join('. ')}
              onClick={() => open(stage.id)}
            >
              <span className="ex-pin-icon" aria-hidden="true">
                {locked ? (
                  <Icon name="lock" size={16} />
                ) : won ? (
                  <Icon name="check" size={18} />
                ) : (
                  stageNumber(stage.id)
                )}
              </span>
              <span className="ex-pin-name">{stage.name.split(' · ').at(-1)}</span>
            </button>
          );
        })}
      </div>
      <span className="ex-progress">
        Пройдено {state.expeditionWins.length} из {game.STAGES.length}
      </span>
    </div>
  );
}

function RouteLine({ points, portrait }: { points: number[][]; portrait?: boolean }) {
  const route = points.map((pair) => pair.join(',')).join(' ');
  return (
    <svg
      className={portrait ? 'ex-route ex-route-portrait' : 'ex-route ex-route-wide'}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline
        points={route}
        fill="none"
        stroke="#f6e8b9"
        strokeWidth="4"
        vectorEffect="non-scaling-stroke"
      />
      <polyline
        points={route}
        fill="none"
        stroke="#795b36"
        strokeWidth="2"
        strokeDasharray="4 5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
