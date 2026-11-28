import { frameCount } from './poses';

export type Lane = readonly [number, number, number, number, number];
export const floors: readonly (readonly Lane[])[] = [
  [[29, 70, 64, 79, 36]],
  [
    [24, 38, 69, 82, 30],
    [62, 77, 63, 74, 28],
  ],
  [
    [25, 34, 78, 83, 25],
    [66, 75, 78, 83, 25],
    [48, 52, 55, 58, 21],
  ],
];
const random = (min: number, max: number) => min + Math.random() * (max - min);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function walker(lane: Lane, index: number) {
  const [left, right, back, front, width] = lane;
  let x = random(mix(left, right, 0.3), mix(left, right, 0.7));
  let y = random(mix(back, front, 0.3), mix(back, front, 0.7));
  let facing = Math.random() < 0.5 ? 1 : -1,
    wait = random(80, 700) + index * 170,
    elapsed = 0;
  let trip: { start: Point; end: Point; cycles: number; duration: number; bow: number } | null = null;
  const cadence = random(575, 750);
  return function step(dt: number) {
    let frame = 0;
    if (!trip) {
      wait -= dt;
      if (wait <= 0) {
        const rightward = x < (left + right) / 2;
        const end = {
          x: mix(left, right, rightward ? random(0.78, 1) : random(0, 0.22)),
          y: mix(back, front, y < (back + front) / 2 ? random(0.6, 1) : random(0, 0.4)),
        };
        const cycles = Math.max(2, Math.round(Math.hypot(end.x - x, end.y - y) / (width * 0.24)));
        trip = { start: { x, y }, end, cycles, duration: cadence * cycles, bow: random(-1.2, 1.2) };
        facing = rightward ? -1 : 1;
        elapsed = 0;
      }
    } else {
      elapsed += dt;
      const t = Math.min(1, elapsed / trip.duration),
        p = t - (0.68 * Math.sin(2 * Math.PI * t)) / (2 * Math.PI);
      x = mix(trip.start.x, trip.end.x, p);
      y = mix(trip.start.y, trip.end.y, p) + Math.sin(Math.PI * p) * trip.bow;
      frame = Math.round(p * trip.cycles * frameCount) % frameCount;
      if (t >= 1) {
        trip = null;
        wait = random(900, 3400);
      }
    }
    return { x, y, facing, frame };
  };
}
type Point = { x: number; y: number };
type Frame = (dt: number, now: number) => void;
const listeners = new Set<Frame>();
let handle = 0,
  prev = 0,
  overlayObserver: MutationObserver | null = null;
function loop(now: number) {
  handle = requestAnimationFrame(loop);
  if (!prev) prev = now;
  const dt = now - prev;
  if (dt < 1000 / 30) return;
  prev = now;
  for (const fn of listeners) fn(Math.min(dt, 90), now);
}
function sync() {
  const active = listeners.size > 0 && !document.hidden && !document.body.classList.contains('modal-open');
  if (active && !handle) {
    prev = 0;
    handle = requestAnimationFrame(loop);
  }
  if (!active && handle) {
    cancelAnimationFrame(handle);
    handle = 0;
  }
}
export function listenFrames(fn: Frame) {
  if (!listeners.size) {
    document.addEventListener('visibilitychange', sync);
    overlayObserver = new MutationObserver(sync);
    overlayObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  listeners.add(fn);
  sync();
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      overlayObserver?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    }
    sync();
  };
}
