// Warp each local sprite into walk and feeding frames, shared by residents and their care previews.
type Point = { x: number; y: number };
export const frameCount = 10;
export const biteFrames = 6;
const serpents = new Set(['dml-2461', 'dml-1302', 'dml-1102']);
const gridX = [0, 0.18, 0.26, 0.33, 0.47, 0.55, 0.62, 0.75, 0.86, 1];
const gridY = [0, 0.23, 0.42, 0.55, 0.7, 0.8, 0.89, 1];
const poses = new Map<string, HTMLCanvasElement[]>();

function smooth(low: number, high: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

// All the local portraits face left. Move each pair of feet in opposite
// phases and taper the displacement to zero at the shoulders and hips.
function joint(x: number, y: number, phase: number) {
  const step = Math.sin(phase);
  const nearLeg = smooth(0.24, 0.34, x) * (1 - smooth(0.51, 0.64, x));
  const leg = smooth(0.7, 0.96, y);
  const swing = step * (1 - 2 * nearLeg);
  const head = (1 - smooth(0.35, 0.61, y)) * (1 - smooth(0.46, 0.7, x));
  const tail = smooth(0.68, 0.98, x) * (1 - smooth(0.63, 0.84, y));
  const wing =
    smooth(0.4, 0.62, x) * (1 - smooth(0.7, 0.88, x)) * smooth(0.16, 0.4, y) * (1 - smooth(0.52, 0.7, y));
  const bob = 1 - Math.cos(phase * 2);
  return {
    x: x + swing * 0.06 * leg - step * 0.012 * head + step * 0.021 * tail,
    y:
      y -
      Math.max(0, swing) * 0.055 * leg -
      bob * 0.011 * (1 - leg) +
      step * 0.011 * head +
      step * 0.031 * tail -
      (1 - Math.cos(phase)) * 0.021 * wing,
  };
}

function biteJoint(x: number, y: number, depth: number) {
  const head = (1 - smooth(0.33, 0.64, x)) * (1 - smooth(0.4, 0.75, y));
  const neck = (1 - smooth(0.48, 0.72, x)) * (1 - smooth(0.61, 0.86, y));
  const tail = smooth(0.67, 0.98, x) * (1 - smooth(0.66, 0.87, y));
  return {
    x: x - depth * (0.037 * head + 0.009 * neck),
    y: y + depth * (0.115 * head + 0.026 * neck - 0.047 * tail),
  };
}

function slither(x: number, y: number, phase: number) {
  // A traveling ripple bends the continuous coil while the head stays nearly still.
  const body = 0.25 + 0.75 * smooth(0.25, 0.8, y);
  const wave = Math.sin(phase - x * Math.PI * 1.45) - Math.sin(-x * Math.PI * 1.45);
  return { x: x + Math.sin(phase) * 0.012 * body, y: y + wave * 0.016 * body };
}

// A continuous textured mesh keeps bent legs, wing roots and the tail
// attached to the body. Frames are drawn once per species and reused.
function triangle(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  origin: Point,
  alongX: Point,
  alongY: Point,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const a = (alongX.x - origin.x) / width;
  const b = (alongX.y - origin.y) / width;
  const c = (alongY.x - origin.x) / height;
  const d = (alongY.y - origin.y) / height;
  const cx = (origin.x + alongX.x + alongY.x) / 3;
  const cy = (origin.y + alongX.y + alongY.y) / 3;
  ctx.save();
  ctx.beginPath();
  // Slightly overlap rasterized triangle edges to prevent pale hairline seams.
  for (const [i, point] of [origin, alongX, alongY].entries()) {
    const dx = point.x - cx,
      dy = point.y - cy;
    const bleed = 0.72 / Math.max(1, Math.hypot(dx, dy));
    const px = point.x + dx * bleed,
      py = point.y + dy * bleed;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.clip();
  ctx.setTransform(a, b, c, d, origin.x - a * x - c * y, origin.y - b * x - d * y);
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

export function pose(image: HTMLImageElement, index: number) {
  if (!image.complete || !image.naturalWidth) return null;
  const key = image.currentSrc || image.src;
  let cached = poses.get(key);
  if (!cached) {
    if (poses.size >= 24) poses.delete(poses.keys().next().value!);
    cached = [];
    poses.set(key, cached);
  }
  if (cached[index]) return cached[index];
  const canvas = document.createElement('canvas');
  const w = 148,
    h = Math.round((w * image.naturalHeight) / image.naturalWidth),
    pad = 6;
  canvas.width = w + pad * 2;
  canvas.height = h + pad * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (index === 0) ctx.drawImage(image, pad, pad, w, h);
  else {
    const phase = (index * 2 * Math.PI) / frameCount;
    const gait = serpents.has(image.dataset.species ?? '') ? slither : joint;
    const points = gridY.map((y) =>
      gridX.map((x) => {
        const p =
          index >= frameCount ? biteJoint(x, y, (index - frameCount + 1) / biteFrames) : gait(x, y, phase);
        return { x: pad + p.x * w, y: pad + p.y * h };
      }),
    );
    for (let row = 1; row < gridY.length; row++) {
      const y0 = gridY[row - 1] * image.naturalHeight,
        y1 = gridY[row] * image.naturalHeight;
      for (let col = 1; col < gridX.length; col++) {
        const x0 = gridX[col - 1] * image.naturalWidth,
          x1 = gridX[col] * image.naturalWidth;
        const tl = points[row - 1][col - 1],
          tr = points[row - 1][col];
        const bl = points[row][col - 1],
          br = points[row][col];
        triangle(ctx, image, tl, tr, bl, x0, y0, x1 - x0, y1 - y0);
        triangle(ctx, image, br, bl, tr, x1, y1, x0 - x1, y0 - y1);
      }
    }
  }
  cached[index] = canvas;
  return canvas;
}
