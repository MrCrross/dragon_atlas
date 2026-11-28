import { useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react';
import { game, type GameState } from '../../entities/game';
import { Icon } from '../../shared/ui/Icon';
import type { DisplayReward } from './playback';

// Percent positions along the printed route on assets/map.jpg.
const coordinates = [
  [19, 69.3],
  [25.6, 70.4],
  [32.5, 63],
  [39.8, 62.8],
  [45.6, 57.2],
  [51, 51.2],
  [58.3, 47.2],
  [64, 42.4],
  [72.3, 35.8],
  [78, 15.8],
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

function ChapterPicker({
  chapter,
  cleared,
  select,
}: {
  chapter: number;
  cleared: number;
  select: (start: number) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const chapterStrip = useRef<HTMLDivElement>(null);
  const activeChapter = useRef<HTMLLabelElement>(null);
  const lastChapter = Math.floor(cleared / chapterSize);
  const [scroll, setScroll] = useState({ back: false, forward: false });

  function updateControls() {
    const strip = chapterStrip.current;
    const width = bar.current?.clientWidth ?? 0;
    if (!strip) return;
    // Measure against the full bar so the arrows don't create their own overflow.
    const overflowing = strip.scrollWidth > width + 1;
    const back = overflowing && strip.scrollLeft > 1;
    const forward = overflowing && strip.scrollWidth - strip.clientWidth - strip.scrollLeft > 1;
    setScroll((previous) =>
      previous.back === back && previous.forward === forward ? previous : { back, forward },
    );
  }

  useLayoutEffect(() => {
    const strip = chapterStrip.current;
    const label = activeChapter.current;
    if (!strip || !label) return;
    const reveal = () => {
      const item = label.getBoundingClientRect();
      const bounds = strip.getBoundingClientRect();
      if (item.left < bounds.left) strip.scrollLeft -= bounds.left - item.left + 4;
      else if (item.right > bounds.right) strip.scrollLeft += item.right - bounds.right + 4;
      updateControls();
    };
    reveal();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(reveal);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [chapter, lastChapter]);

  function scrollChapters(direction: -1 | 1) {
    const strip = chapterStrip.current;
    if (!strip) return;
    strip.scrollLeft += direction * Math.max(1, strip.clientWidth - 48);
    updateControls();
  }

  const showControls = scroll.back || scroll.forward;
  return (
    <div className="ex-chapter-bar" ref={bar}>
      {showControls && (
        <button
          type="button"
          className="ex-chapter-arrow"
          aria-label="Прокрутить к предыдущим главам"
          disabled={!scroll.back}
          onClick={() => scrollChapters(-1)}
        >
          <Icon name="chevronLeft" size={18} />
        </button>
      )}
      <div className="ex-chapters" role="radiogroup" aria-label="Главы экспедиции" ref={chapterStrip} onScroll={updateControls}>
        {chapters.slice(0, lastChapter + 1).map(({ id, chapter: index, region }) => (
          <label key={id} ref={index === chapter ? activeChapter : undefined}>
            <input
              type="radio"
              name="expedition-chapter"
              checked={index === chapter}
              onChange={() => select(id)}
            />
            <span>
              {index + 1}. {region}
            </span>
          </label>
        ))}
      </div>
      {showControls && (
        <button
          type="button"
          className="ex-chapter-arrow"
          aria-label="Прокрутить к следующим главам"
          disabled={!scroll.forward}
          onClick={() => scrollChapters(1)}
        >
          <Icon name="chevronRight" size={18} />
        </button>
      )}
    </div>
  );
}

export function ExpeditionMap({
  selected,
  state,
  changeChapter,
  selectStage,
  depart,
  activePin,
}: {
  selected: number;
  state: GameState;
  changeChapter: (stage: number) => void;
  selectStage: (stage: number) => void;
  depart?: () => void;
  activePin: Ref<HTMLButtonElement>;
}) {
  const chapter = game.STAGES[selected].chapter;

  function pickChapter(first: number) {
    const last = Math.min(state.cleared, first + chapterSize - 1);
    const next = game.STAGES.slice(first, last + 1).find(({ id }) => !game.expeditionWon(state, id));
    changeChapter(next?.id ?? last);
  }

  return (
    <div className="ex-map" role="group" aria-label="Острова экспедиции">
      <ChapterPicker chapter={chapter} cleared={state.cleared} select={pickChapter} />
      <div className="ex-map-track">
        <PortraitRoute />
        {game.STAGES.slice(chapter * chapterSize, (chapter + 1) * chapterSize).map((stage, index) => {
          const [x, y] = coordinates[index];
          const [portraitX, portraitY] = portraitCoordinates[index];
          const locked = stage.id > state.cleared;
          const won = game.expeditionWon(state, stage.id);
          const css = locked ? 'ex-locked' : won ? 'ex-cleared' : 'ex-open';
          const active = selected === stage.id;
          const showDeparture = active && !locked && !!depart;
          const style = {
            '--map-x': x + '%',
            '--map-y': y + '%',
            '--portrait-x': portraitX + '%',
            '--portrait-y': portraitY + '%',
          } as CSSProperties;
          return (
            <div className="ex-stop" key={stage.id} style={style}>
              <button
                type="button"
                className={'ex-pin ' + css}
                data-stage={stage.id}
                ref={active ? activePin : undefined}
                aria-current={active ? 'step' : undefined}
                aria-expanded={locked ? undefined : showDeparture}
                aria-label={[stageNumber(stage.id), stage.name, stageStatus(stage.id, state)].join('. ')}
                onClick={() => selectStage(stage.id)}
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
              {showDeparture && (
                <button className="btn ex-depart" type="button" onClick={depart}>
                  <Icon name="compass" size={16} /> В путь
                </button>
              )}
            </div>
          );
        })}
      </div>
      <span className="ex-progress">
        Пройдено {state.expeditionWins.length} из {game.STAGES.length}
      </span>
    </div>
  );
}

function PortraitRoute() {
  const route = portraitCoordinates.map((pair) => pair.join(',')).join(' ');
  return (
    <svg
      className="ex-portrait-route"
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
