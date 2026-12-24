import { boxesOverlap, clampAnchoredX, estimateTextWidth } from '../core/geometry.js';
import type { LabelAnchor, LabelBox, Point } from '../core/geometry.js';
import type { Handle, HandleSpec, HandleStop } from '../core/handles.js';
import type { Paint, Scene, SceneNode } from '../core/types.js';
import { clipCurve, curveScreenPoint } from './curve-geometry.js';
import type { CurveFrame, CurvePoint } from './curve-geometry.js';
import { finite } from './model-checks.js';

export interface CurveAxis {
  /** The range the figure stands for, min < max. Keep it fixed while a handle is dragged. */
  min: number;
  max: number;
  /** Tick positions inside the range with their finished labels. */
  ticks?: readonly { value: number; label: string }[];
  /** Name of the axis, with its unit. */
  label?: string;
}

export interface CurveSeries {
  /** Calculated points, x strictly increasing. What leaves the axis ranges is cut at the edge of the plot. */
  points: readonly CurvePoint[];
  /** Default `ink-strong` for the first series, `muted` for the others. */
  paint?: Paint;
  dash?: boolean;
}

export interface CurveReference {
  /** `x`: a vertical line at this x. `y`: a horizontal line at this y. */
  axis: 'x' | 'y';
  value: number;
  label?: string;
  /** Default `alarm`. */
  paint?: Paint;
}

export interface CurveBand {
  axis: 'x' | 'y';
  from: number;
  to: number;
  /** Default `primary`, drawn faint. */
  paint?: Paint;
}

/**
 * A handle on a marker. It runs along the first series with the x value as the input, unless `stops`
 * says where the marker is for each value of an input that is not the x axis (a limit that moves with a
 * share, a rate that changes the slope).
 */
export interface CurveHandleSpec extends HandleSpec {
  /** The host input the handle sets. */
  param: string;
  /** Index of the series it runs along. Default 0. */
  series?: number;
  /** The input's current value, needed with `stops`. */
  value?: number;
  /** Places in axis units for values of the input, strictly increasing and inside the axis ranges. */
  stops?: readonly { value: number; x: number; y: number }[];
}

export interface CurveMarker extends CurvePoint {
  label?: string;
  /** Default `primary`. */
  paint?: Paint;
  handle?: CurveHandleSpec;
}

/**
 * One or more calculated curves on two axes, with reference lines, shaded bands and marked points - the
 * figure for «move one input and see where you are on the curve». For looking through data (tooltips,
 * legends, many series) use a chart library.
 */
export interface CurveDiagramModel {
  x: CurveAxis;
  y: CurveAxis;
  series: readonly CurveSeries[];
  references?: readonly CurveReference[];
  bands?: readonly CurveBand[];
  markers?: readonly CurveMarker[];
  title?: string;
  description?: string;
}

export const CURVE_VIEW = { width: 400, height: 250 } as const;

const TOP = 20;
const ROW = 14;
const EDGE = 12;
const TEXT_ABOVE = 9;
const TEXT_BELOW = 3;

function checkAxis(a: CurveAxis, at: string): void {
  finite(a.min, `${at}.min`);
  finite(a.max, `${at}.max`);
  if (!(a.min < a.max)) throw new RangeError(`u-scene: ${at} needs min < max`);
}

function inRange(value: number, a: { min: number; max: number }, at: string): void {
  finite(value, at);
  if (value < a.min || value > a.max) throw new RangeError(`u-scene: ${at} lies outside the axis range`);
}

const textBox = (x: number, y: number, text: string, anchor: LabelAnchor): LabelBox => {
  const w = Math.ceil(estimateTextWidth(text));
  const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
  return { left, right: left + w, top: y - TEXT_ABOVE, bottom: y + TEXT_BELOW };
};

interface Place { x: number; y: number; anchor: LabelAnchor }

/** Rejects a model the figure could not show honestly; never `null`, a model always has a curve. */
export function curveDiagram(m: CurveDiagramModel): Scene {
  checkAxis(m.x, 'curveDiagram x');
  checkAxis(m.y, 'curveDiagram y');
  if (!m.series.length) throw new TypeError('u-scene: curveDiagram needs at least one series');
  m.series.forEach((s, i) => {
    if (s.points.length < 2) throw new TypeError(`u-scene: curveDiagram series[${i}] needs at least two points`);
    s.points.forEach((p, k) => {
      finite(p.x, `curveDiagram series[${i}].points[${k}].x`);
      finite(p.y, `curveDiagram series[${i}].points[${k}].y`);
      if (k && !(p.x > s.points[k - 1].x)) throw new RangeError(`u-scene: curveDiagram series[${i}] needs x strictly increasing`);
    });
  });
  for (const k of ['x', 'y'] as const) for (const t of m[k].ticks ?? []) inRange(t.value, m[k], `curveDiagram ${k} tick`);
  for (const r of m.references ?? []) inRange(r.value, m[r.axis], `curveDiagram ${r.axis} reference`);
  for (const b of m.bands ?? []) {
    inRange(b.from, m[b.axis], `curveDiagram ${b.axis} band.from`);
    inRange(b.to, m[b.axis], `curveDiagram ${b.axis} band.to`);
    if (!(b.from < b.to)) throw new RangeError('u-scene: curveDiagram band needs from < to');
  }
  for (const p of m.markers ?? []) {
    inRange(p.x, m.x, 'curveDiagram marker.x');
    inRange(p.y, m.y, 'curveDiagram marker.y');
  }

  const { width, height } = CURVE_VIEW;
  const xRefs = (m.references ?? []).filter((r) => r.axis === 'x').sort((a, b) => a.value - b.value);
  const tickWidth = Math.max(0, ...(m.y.ticks ?? []).map((t) => Math.ceil(estimateTextWidth(t.label))));
  const refRows = xRefs.some((r) => r.label) ? (xRefs.filter((r) => r.label).length > 1 ? 2 : 1) : 0;
  const plot = {
    left: Math.min(tickWidth + 10, width / 3),
    right: width - EDGE,
    top: TOP + (m.y.label ? ROW : 0) + refRows * ROW,
    bottom: height - 6 - (m.x.ticks?.length ? ROW : 0) - (m.x.label ? ROW : 0),
  };
  const frame: CurveFrame = { x: m.x, y: m.y, plot };
  const at = (p: CurvePoint): Point => curveScreenPoint(frame, p);
  const xAt = (v: number) => at({ x: v, y: m.y.min }).x;
  const yAt = (v: number) => at({ x: m.x.min, y: v }).y;

  const nodes: SceneNode[] = [];
  const taken: LabelBox[] = [];
  const write = (p: Place, text: string, paint: Paint, weight?: 400 | 600): void => {
    const x = clampAnchoredX(p.x, p.anchor, Math.ceil(estimateTextWidth(text)), width);
    nodes.push({ kind: 'text', x, y: p.y, text, anchor: p.anchor, paint, ...(weight ? { weight } : {}) });
    taken.push(textBox(x, p.y, text, p.anchor));
  };

  for (const b of m.bands ?? []) {
    const [x0, x1] = b.axis === 'x' ? [xAt(b.from), xAt(b.to)] : [plot.left, plot.right];
    const [y0, y1] = b.axis === 'y' ? [yAt(b.to), yAt(b.from)] : [plot.top, plot.bottom];
    nodes.push({ kind: 'rect', x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: { paint: b.paint ?? 'primary', opacity: 0.12 } });
  }

  for (const t of m.y.ticks ?? []) {
    const y = yAt(t.value);
    if (y < plot.bottom - 0.5) nodes.push({ kind: 'line', x1: plot.left, y1: y, x2: plot.right, y2: y, stroke: { paint: 'line', width: 0.75 } });
    write({ x: plot.left - 5, y: y + 4, anchor: 'end' }, t.label, 'muted', 400);
  }
  for (const t of m.x.ticks ?? []) {
    const x = xAt(t.value);
    nodes.push({ kind: 'line', x1: x, y1: plot.bottom, x2: x, y2: plot.bottom + 4, stroke: { paint: 'ink', width: 1 } });
    // A label that would run into the one before it is left out; its tick stays.
    const w = Math.ceil(estimateTextWidth(t.label));
    const cx = clampAnchoredX(x, 'middle', w, width);
    if (!taken.some((b) => boxesOverlap(b, textBox(cx, plot.bottom + ROW + 1, t.label, 'middle')))) write({ x: cx, y: plot.bottom + ROW + 1, anchor: 'middle' }, t.label, 'muted', 400);
  }
  if (m.y.label) write({ x: 4, y: 13, anchor: 'start' }, m.y.label, 'ink');
  if (m.x.label) write({ x: plot.right, y: height - 6, anchor: 'end' }, m.x.label, 'ink');
  nodes.push({ kind: 'path', d: `M ${plot.left.toFixed(2)} ${plot.top.toFixed(2)} V ${plot.bottom.toFixed(2)} H ${plot.right.toFixed(2)}`, stroke: { paint: 'ink', width: 1.25 } });

  /** Points every few pixels along the curves, for keeping a marker's label off the lines. */
  const inked: Point[] = [];
  m.series.forEach((s, i) => {
    const runs = clipCurve(frame, s.points).map((run) => run.map(at));
    if (!runs.length) return;
    for (const run of runs) run.forEach((p, k) => {
      if (!k) return;
      const from = run[k - 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / 3));
      for (let j = 0; j <= steps; j++) inked.push({ x: from.x + ((p.x - from.x) * j) / steps, y: from.y + ((p.y - from.y) * j) / steps });
    });
    nodes.push({
      kind: 'path',
      d: runs.map((run) => `M ${run.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' L ')}`).join(' '),
      stroke: { paint: s.paint ?? (i === 0 ? 'ink-strong' : 'muted'), width: 1.75, linejoin: 'round', ...(s.dash ? { dash: [5, 4] } : {}) },
    });
  });

  const free = (p: Place, text: string): boolean => {
    const b = textBox(p.x, p.y, text, p.anchor);
    return b.left >= 0 && b.right <= width && !taken.some((o) => boxesOverlap(o, b));
  };
  for (const r of m.references ?? []) {
    const paint = r.paint ?? 'alarm';
    const [x1, y1, x2, y2] = r.axis === 'x' ? [xAt(r.value), plot.bottom, xAt(r.value), plot.top] : [plot.left, yAt(r.value), plot.right, yAt(r.value)];
    nodes.push({ kind: 'line', x1, y1, x2, y2, stroke: { paint, width: 1.5, dash: [5, 3] } });
  }
  // Labels of close vertical lines: the left one ends at its line, the right one starts at its own, then a row above.
  xRefs.forEach((r, i) => {
    if (!r.label) return;
    const x = xAt(r.value);
    const next = xRefs[i + 1];
    const crowded = next?.label !== undefined && xAt(next.value) - x < estimateTextWidth(r.label) + 8;
    const sides: LabelAnchor[] = crowded ? ['end', 'start'] : ['start', 'end'];
    const place = (anchor: LabelAnchor, row: number): Place => ({ x: x + (anchor === 'end' ? -3 : 3), y: plot.top - 4 - row * ROW, anchor });
    // A crowded label goes up a row on its own side before it crosses the line next to it.
    const places: Place[] = crowded ? sides.flatMap((a) => [place(a, 0), place(a, 1)]) : [0, 1].flatMap((row) => sides.map((a) => place(a, row)));
    write(places.find((p) => free(p, r.label!)) ?? places[places.length - 1], r.label, r.paint ?? 'alarm');
  });
  for (const r of m.references ?? []) {
    if (r.axis !== 'y' || !r.label) continue;
    const y = yAt(r.value);
    const places: Place[] = [-5, 13].flatMap((dy) => [
      { x: plot.right - 2, y: y + dy, anchor: 'end' as const },
      { x: plot.left + 6, y: y + dy, anchor: 'start' as const },
    ]);
    write(places.find((p) => free(p, r.label!)) ?? places[0], r.label, r.paint ?? 'alarm');
  }

  const handles: Handle[] = [];
  (m.markers ?? []).forEach((k, i) => {
    const p = at(k);
    const paint = k.paint ?? 'primary';
    nodes.push({ kind: 'circle', cx: p.x, cy: p.y, r: 4, fill: { paint }, stroke: { paint: 'paper', width: 1.5 } });
    if (k.label) {
      const gap = k.handle ? 14 : 8;
      const places: Place[] = [
        { x: p.x + gap, y: p.y - 7, anchor: 'start' }, { x: p.x - gap, y: p.y - 7, anchor: 'end' },
        { x: p.x + gap, y: p.y + 16, anchor: 'start' }, { x: p.x - gap, y: p.y + 16, anchor: 'end' },
      ];
      const crossed = (q: Place) => {
        const b = textBox(q.x, q.y, k.label!, q.anchor);
        return inked.filter((c) => c.x > b.left && c.x < b.right && c.y > b.top && c.y < b.bottom).length;
      };
      const open = places.filter((q) => free(q, k.label!));
      const best = (open.length ? open : places).reduce((a, q) => (crossed(q) < crossed(a) ? q : a));
      write(best, k.label, paint);
    }
    if (k.handle) handles.push(buildHandle(m, k, i, at));
  });

  return {
    width, height, maxWidth: '28rem',
    ...(m.title ? { title: m.title } : {}), ...(m.description ? { description: m.description } : {}),
    nodes, ...(handles.length ? { handles } : {}),
  };
}

function buildHandle(m: CurveDiagramModel, k: CurveMarker, index: number, at: (p: CurvePoint) => Point): Handle {
  const h = k.handle!;
  const name = `curveDiagram markers[${index}].handle`;
  finite(h.min, `${name}.min`);
  finite(h.max, `${name}.max`);
  if (!(h.min < h.max)) throw new RangeError(`u-scene: ${name} needs min < max`);
  const stop = (value: number, p: CurvePoint): HandleStop => ({ value, ...at(p) });
  let value: number;
  let track: HandleStop[];
  if (h.stops) {
    if (h.value === undefined) throw new TypeError(`u-scene: ${name} needs value with stops`);
    finite(h.value, `${name}.value`);
    if (h.stops.length < 2) throw new TypeError(`u-scene: ${name} needs at least two stops`);
    h.stops.forEach((s, i) => {
      finite(s.value, `${name}.stops[${i}].value`);
      inRange(s.x, m.x, `${name}.stops[${i}].x`);
      inRange(s.y, m.y, `${name}.stops[${i}].y`);
      if (i && !(s.value > h.stops![i - 1].value)) throw new RangeError(`u-scene: ${name}.stops needs values strictly increasing`);
    });
    if (h.stops[0].value !== h.min || h.stops[h.stops.length - 1].value !== h.max) throw new RangeError(`u-scene: ${name}.stops must run from min to max`);
    value = h.value;
    track = h.stops.map((s) => stop(s.value, s));
  } else {
    const points = m.series[h.series ?? 0]?.points;
    if (!points) throw new RangeError(`u-scene: ${name}.series does not exist`);
    if (h.min < points[0].x || h.max > points[points.length - 1].x) throw new RangeError(`u-scene: ${name} range leaves its series`);
    const yOn = (x: number): number => {
      const j = Math.max(1, points.findIndex((p) => p.x >= x));
      const [a, b] = [points[j - 1], points[j]];
      return a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
    };
    const xs = [h.min, ...points.map((p) => p.x).filter((x) => x > h.min && x < h.max), h.max];
    const stops = xs.map((x) => ({ x, y: yOn(x) }));
    stops.forEach((s) => inRange(s.y, m.y, `${name} range on its series`));
    value = k.x;
    track = stops.map((s) => stop(s.x, s));
  }
  return { id: `marker-${index}`, param: h.param, value, track, ...(h.step !== undefined ? { step: h.step } : {}), label: h.label, valueText: h.valueText };
}
