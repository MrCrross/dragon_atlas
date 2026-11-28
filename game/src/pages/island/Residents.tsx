import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import { game, age, type Dragon } from '../../entities/game';
import { FoodPicker, growthMilestone, bonusLabel, StrengthPreview, useFeeding } from '../../entities/dragon';
import type { PageProps } from '../../features/game-session';
import { Icon } from '../../shared/ui/Icon';
import { frameCount, biteFrames, pose } from './poses';
import { listenFrames, walker, type Lane } from './motion';
import { picture, residentScale, number } from './model';

type ActorProps = {
  dragon: Dragon;
  biteAt: number | null;
  lane?: Lane;
  index?: number;
  selected?: boolean;
  paused?: boolean;
  onSelect?: (id: string) => void;
};

// React owns the image, canvas and hit target. The frame loop only writes pixels and the track transform.
export const Resident = memo(function Resident({
  dragon,
  biteAt,
  lane,
  index = 0,
  selected,
  paused,
  onSelect,
}: ActorProps) {
  const track = useRef<HTMLSpanElement>(null),
    body = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null),
    image = useRef<HTMLImageElement>(null);
  const mode = useRef({ selected, biteAt });
  useEffect(() => {
    mode.current = { selected, biteAt };
  }, [selected, biteAt]);
  const url = age.sprite(game.SPECIES[dragon.species], dragon.level);
  useEffect(() => {
    const img = image.current,
      dest = canvas.current,
      wrapper = body.current,
      position = track.current;
    if (!img || !dest || !wrapper) return;
    const step = lane ? walker(lane, index) : null;
    let prev = -1,
      stop: (() => void) | undefined;
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    function frame(dt: number, now: number) {
      if (!img || !dest || !wrapper) return;
      const { selected, biteAt } = mode.current;
      const stopped = selected || biteAt !== null;
      const point = step?.(stopped ? 0 : dt);
      if (point && position) {
        position.style.transform = 'translate(' + point.x.toFixed(2) + '%,' + point.y.toFixed(2) + '%)';
        position.style.zIndex = String(Math.round(point.y));
        wrapper.style.setProperty('--dw-facing', String(point.facing));
      }
      let i = stopped ? 0 : (point?.frame ?? 0);
      if (biteAt !== null && !media?.matches) {
        const t = (now - biteAt) / 1000;
        const depth = Math.round(
          biteFrames * Math.max(0, 1 - Math.abs(t - 0.44) / 0.24, 0.55 - Math.abs(t - 0.81) / 0.25),
        );
        if (depth) i = frameCount + depth - 1;
      }
      if (i === prev) return;
      const source = pose(img, i);
      if (!source) return;
      if (source.width !== dest.width || source.height !== dest.height) {
        dest.width = source.width;
        dest.height = source.height;
      }
      const ctx = dest.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, dest.width, dest.height);
      ctx.drawImage(source, 0, 0);
      wrapper.classList.add('dw-painted');
      prev = i;
    }
    let visible = true;
    function playback() {
      stop?.();
      stop = undefined;
      if (visible && !media?.matches && !paused && typeof requestAnimationFrame === 'function')
        stop = listenFrames(frame);
    }
    wrapper.classList.remove('dw-painted');
    const idle = () => frame(0, performance.now());
    img.addEventListener('load', idle);
    idle();
    playback();
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(
            ([entry]) => {
              visible = entry.isIntersecting;
              playback();
            },
            { root: img.closest('.map-view'), rootMargin: '48px' },
          )
        : undefined;
    observer?.observe(img.closest('.built') ?? img);
    media?.addEventListener('change', playback);
    return () => {
      stop?.();
      observer?.disconnect();
      img.removeEventListener('load', idle);
      media?.removeEventListener('change', playback);
    };
  }, [lane, index, url, paused]);
  const scale = residentScale(dragon.level);
  const figure = (
    <span className="dw-body" ref={body} style={lane ? undefined : { width: 67 * scale + '%' }}>
      <img
        ref={image}
        src={url}
        alt=""
        data-species={dragon.species}
        draggable={false}
        className={lane ? 'island-dragon' : 'dw-preview-image'}
      />
      <canvas className="dw-pose" ref={canvas} aria-hidden />
      {biteAt !== null && <img className="dw-snack" src={picture('fruit')} alt="" />}
    </span>
  );
  if (!lane) return figure;
  return (
    <span className="dw-track" ref={track}>
      <button
        className={'dw-anchor' + (biteAt !== null ? ' dw-feeding' : '')}
        style={{ width: lane[4] * scale + '%' }}
        data-care-dragon={dragon.id}
        data-level={dragon.level}
        aria-expanded={!!selected}
        aria-controls={selected ? 'island-dragon-care' : undefined}
        aria-label={
          game.dragonLabel(dragon) +
          ', ' +
          age.stage(dragon.level).name +
          ', уровень ' +
          dragon.level +
          '. Кормление'
        }
        onClick={() => onSelect?.(dragon.id)}
      >
        {figure}
        <span className="dw-hit" />
        {biteAt !== null && (
          <span className="dw-growth" aria-hidden>
            {growthMilestone(dragon) || '↑ ' + dragon.level}
          </span>
        )}
      </button>
    </span>
  );
});

type CareProps = {
  page: PageProps;
  dragon: Dragon;
  biteAt: number | null;
  onFed: () => void;
  onClose: () => void;
};
export function Care({ page, dragon, biteAt, onFed, onClose }: CareProps) {
  const [feedback, setFeedback] = useState('');
  const feeding = useFeeding(dragon.id, { ...page, notice: setFeedback }, onFed);
  const name = game.dragonLabel(dragon);
  const style = { '--dw-element': game.SPECIES[dragon.species].color } as CSSProperties;
  return (
    <section
      className={
        'dw-care' +
        (biteAt === null ? '' : ' dw-feeding') +
        (biteAt !== null && growthMilestone(dragon) ? ' growth-milestone' : '')
      }
      id="island-dragon-care"
      aria-label={'Кормление · ' + name}
      style={style}
    >
      <span className="dw-portrait" aria-hidden>
        <Resident dragon={dragon} biteAt={biteAt} />
      </span>
      <div className="dw-care-copy">
        <strong>{name}</strong>
        <span className="dw-rank">
          {age.stage(dragon.level).name} · Ур. {dragon.level} / {game.MAX_LEVEL}
        </span>
        {dragon.strengthenedAt && (
          <small className="dw-bonus">Здоровье и атака {bonusLabel(dragon.strengthenedAt)}</small>
        )}
        <StrengthPreview preview={feeding.preview} />
        <FoodPicker feeding={feeding} />
        <small className="dw-care-hint">{feeding.hint}</small>
        <span className="collection-status ip-sr" role="status" aria-live="polite">
          {feedback}
        </span>
      </div>
      {feeding.command && (
        <button
          type="button"
          className="dw-feed"
          data-care-action={feeding.action}
          disabled={!feeding.ready || biteAt !== null}
          onClick={feeding.feed}
        >
          <span>{feeding.command.label}</span>
          <span className="dw-price">
            <img alt="корм" src={picture('fruit')} />
            <b className="dw-cost">{number(feeding.cost)}</b>
          </span>
        </button>
      )}
      <button className="dw-close" data-care-close="" aria-label="Закрыть кормление" onClick={onClose}>
        <Icon name="close" size={16} />
      </button>
    </section>
  );
}
