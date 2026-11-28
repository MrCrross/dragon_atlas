import { memo, useEffect, useRef, type ReactNode } from 'react';
import { age, game, type Dragon } from '../../game/@x/dragon';
import { listenFrames, walker, type DragonLane } from '../lib/motion';
import { biteFrames, frameCount, pose } from '../lib/poses';

type AnimatedDragonProps = {
  dragon: Pick<Dragon, 'species' | 'level'>;
  biteAt?: number | null;
  lane?: DragonLane;
  index?: number;
  resting?: boolean;
  paused?: boolean;
  renderAnchor?: (figure: ReactNode, width: string) => ReactNode;
};

function residentScale(level: number) {
  const steps = level - 1;
  return (
    0.84 +
    Math.min(steps, 4) * 0.075 +
    Math.min(Math.max(steps - 4, 0), 6) * 0.035 +
    Math.max(steps - 10, 0) * 0.004
  );
}

// React owns the image, canvas and hit target. The frame loop only writes pixels and the track transform.
export const AnimatedDragon = memo(function AnimatedDragon({
  dragon,
  biteAt = null,
  lane,
  index = 0,
  resting,
  paused,
  renderAnchor,
}: AnimatedDragonProps) {
  const track = useRef<HTMLSpanElement>(null),
    body = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null),
    image = useRef<HTMLImageElement>(null);
  const mode = useRef({ resting, biteAt });
  useEffect(() => {
    mode.current = { resting, biteAt };
  }, [resting, biteAt]);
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
      const { resting, biteAt } = mode.current;
      const stopped = resting || biteAt !== null;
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
            { root: position?.closest('.map-view'), rootMargin: '48px' },
          )
        : undefined;
    observer?.observe(position?.parentElement ?? img);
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
        className="dw-image"
      />
      <canvas className="dw-pose" ref={canvas} aria-hidden />
      {biteAt !== null && <img className="dw-snack" src="assets/settlement/fruit.webp" alt="" />}
    </span>
  );
  if (!lane) return figure;
  const width = lane[4] * scale + '%';
  return (
    <span className="dw-track" ref={track}>
      {renderAnchor ? renderAnchor(figure, width) : <span className="dw-anchor" style={{ width }}>{figure}</span>}
    </span>
  );
});
