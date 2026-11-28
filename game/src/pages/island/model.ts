import { game, type GameState } from '../../entities/game';

export type BuildingInfo = NonNullable<ReturnType<typeof game.buildingInfo>>;
export type Plan = (typeof game.BUILDINGS)[string];
export type Territory = (typeof game.TERRITORIES)[number];
export type Point = { x: number; y: number };
type Bounds = Point & { width: number; height: number };
export function boundsFor(territories: number): Bounds {
  const islands = game.TERRITORIES.slice(0, territories);
  const left = Math.floor(Math.min(0, ...islands.map((t) => t.x - t.width / 2)));
  const top = Math.floor(Math.min(0, ...islands.map((t) => t.y - t.height / 2)));
  const right = Math.ceil(Math.max(100, ...islands.map((t) => t.x + t.width / 2)));
  const bottom = Math.ceil(Math.max(100, ...islands.map((t) => t.y + t.height / 2)));
  return { x: left, y: top, width: right - left, height: bottom - top };
}
export function mapLayer(bounds: Bounds) {
  return {
    style: {
      left: bounds.x + '%',
      top: bounds.y + '%',
      width: bounds.width + '%',
      height: bounds.height + '%',
    },
    viewBox: [bounds.x, bounds.y, bounds.width, bounds.height].join(' '),
  };
}
export type Draft = Point & {
  type: string;
  slot: number | null;
  settleDragonId?: string;
  original: Point | null;
  grid: string;
  bounds: Bounds;
};
export const picture = (id: string) => 'assets/settlement/' + id + '.webp';
export const number = (n: number) => n.toLocaleString('ru-RU');
export const ageText: Record<string, string> = {
  baby: 'Для детёнышей',
  young: 'Для подростков',
  adult: 'Для взрослых',
};
export const emblems: Record<string, string> = {
  fire: 'flame',
  water: 'water',
  wood: 'leaf',
  farm: 'food',
  hatchery: 'egg',
  den: 'egg',
};

export function sprite(info: {
  type: string;
  level: number;
  cropId?: string | null;
  cropStage?: string;
  canHarvest?: boolean;
}) {
  if (info.type === 'hatchery') return picture('hatchery-empty');
  if (info.type === 'den') return picture('breeding-den');
  if (info.type.startsWith('home-')) return picture('habitats/' + info.type);
  if (game.BUILDINGS[info.type].kind !== 'farm') return picture(info.type + '-' + info.level);
  if (info.type !== 'farm') return picture('farms/' + info.type);
  if (info.level >= game.FARM_PLOT_LEVELS[1]) return picture('farms/farm-meadow');
  const id = info.cropId && game.CROPS[info.cropId]?.sprite;
  if (!id) return picture('farm-idle');
  return picture('farm-' + id + '-' + (info.canHarvest ? 'ready' : info.cropStage || 'sprout'));
}

export function duration(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s >= 86400) return Math.floor(s / 86400) + ' д ' + Math.floor((s % 86400) / 3600) + ' ч';
  if (s >= 3600) return Math.floor(s / 3600) + ' ч ' + Math.floor((s % 3600) / 60) + ' мин';
  if (s < 60) return s + ' с';
  return Math.floor(s / 60) + ' мин' + (s % 60 ? ' ' + (s % 60) + ' с' : '');
}

export function placementGround(
  state: GameState,
  type: string,
  slot: number | null,
  center: Point,
  aspect: number,
) {
  const bounds = boundsFor(state.territories);
  const depth = game.buildingFootprint(type, 0, 0).height / 2;
  const step = game.PLACEMENT_STEP;
  let grid = '',
    best = Infinity,
    suggestion: Point | null = null;
  let row: { start: number; end: number; y: number } | null = null;
  function finishRow() {
    if (!row) return;
    const left = row.start - step / 2;
    const width = row.end - row.start + step;
    grid += `M${left} ${row.y - depth - step / 2}h${width}v${step}H${left}Z`;
  }
  for (const { x, y } of game.constructionCells(state, type, slot)) {
    if (!row || row.y !== y || row.end + step !== x) {
      finishRow();
      row = { start: x, end: x, y };
    } else row.end = x;
    const d = ((x - center.x) * aspect) ** 2 + (y - depth - center.y) ** 2;
    if (d < best) {
      best = d;
      suggestion = { x, y };
    }
  }
  finishRow();
  return { grid, bounds, suggestion };
}

export function residentScale(level: number) {
  const steps = level - 1;
  return (
    0.84 +
    Math.min(steps, 4) * 0.075 +
    Math.min(Math.max(steps - 4, 0), 6) * 0.035 +
    Math.max(steps - 10, 0) * 0.004
  );
}
