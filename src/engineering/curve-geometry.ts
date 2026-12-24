/**
 * Curve figure: points the caller has already calculated, placed on two axes. Pure functions that move
 * known values to screen coordinates and cut a line where it leaves the plot - nothing here evaluates a
 * formula, picks a tick or formats a number.
 */
import type { Point } from '../core/geometry.js';

/** A point in the units of the two axes. */
export interface CurvePoint {
  x: number;
  y: number;
}

export interface CurveFrame {
  x: { min: number; max: number };
  y: { min: number; max: number };
  /** The plot rectangle on screen. */
  plot: { left: number; right: number; top: number; bottom: number };
}

export function curveScreenPoint(f: CurveFrame, p: CurvePoint): Point {
  return {
    x: f.plot.left + ((p.x - f.x.min) / (f.x.max - f.x.min)) * (f.plot.right - f.plot.left),
    y: f.plot.bottom - ((p.y - f.y.min) / (f.y.max - f.y.min)) * (f.plot.bottom - f.plot.top),
  };
}

/** The part of the segment a-b inside the axis ranges, or null (Liang-Barsky). */
function clipSegment(f: CurveFrame, a: CurvePoint, b: CurvePoint): [CurvePoint, CurvePoint] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  for (const [p, q] of [[-dx, a.x - f.x.min], [dx, f.x.max - a.x], [-dy, a.y - f.y.min], [dy, f.y.max - a.y]]) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  const at = (t: number): CurvePoint => (t === 0 ? a : t === 1 ? b : { x: a.x + t * dx, y: a.y + t * dy });
  return [at(t0), at(t1)];
}

/**
 * The runs of a polyline that lie inside the axis ranges, in axis units. A curve that climbs out of the
 * plot ends exactly on its edge; one that comes back starts a new run.
 */
export function clipCurve(f: CurveFrame, points: readonly CurvePoint[]): CurvePoint[][] {
  const runs: CurvePoint[][] = [];
  let run: CurvePoint[] = [];
  for (let i = 1; i < points.length; i++) {
    const seg = clipSegment(f, points[i - 1], points[i]);
    if (!seg || (seg[0].x === seg[1].x && seg[0].y === seg[1].y)) {
      if (run.length) runs.push(run);
      run = [];
      continue;
    }
    const last = run[run.length - 1];
    if (last && last.x === seg[0].x && last.y === seg[0].y) run.push(seg[1]);
    else {
      if (run.length) runs.push(run);
      run = [seg[0], seg[1]];
    }
  }
  if (run.length) runs.push(run);
  return runs;
}
