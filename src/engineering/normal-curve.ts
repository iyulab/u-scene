import { clampAnchoredX, estimateTextWidth } from '../core/geometry.js';
import type { Handle, HandleSpec } from '../core/handles.js';
import type { Scene, SceneNode } from '../core/types.js';
import { finite, positive } from './model-checks.js';
import { NORMAL_CURVE_VIEW, normalCurveGeometry } from './normal-curve-geometry.js';

/**
 * The bell of a distribution from its mean and standard deviation, with optional specification
 * limits: the curve, the limits as dashed lines, the part of the curve outside them shaded, the mean,
 * and the standard deviation as a bar from the mean to one sigma. The curve is drawn from the two
 * numbers it is given; every share and value printed beside it is the caller's, already formatted.
 */
export interface NormalCurveDiagramModel {
  mean: number;
  /** Standard deviation, > 0. */
  sigma: number;
  /** Lower and upper limit; either may be absent (a one-sided specification). With both, lsl < usl. */
  lsl?: number;
  usl?: number;
  /**
   * The axis span the drawing stands for and the smallest sigma its curve may have. Required when
   * handles are offered, so the figure keeps one scale while a value is dragged; it must contain the
   * mean and the limits, and `sigma` must not be below `sigmaMin`. Without it the drawing fits the
   * curve and the limits it is given.
   */
  frame?: { min: number; max: number; sigmaMin: number };
  /** Pre-formatted texts. `outLow` / `outHigh` are the shares outside the lower / upper limit. */
  labels: { mean: string; sigma?: string; lsl?: string; usl?: string; outLow?: string; outHigh?: string };
  title?: string;
  /**
   * Handles on the mean (dragged along the axis at the top of the curve) and on the sigma (dragged along
   * the curve at one sigma from the mean). Each takes the input's range, step and texts; both need `frame`.
   * The sigma handle exists only while mean + sigma lies inside the frame and its range, whose
   * upper end is cut to that.
   */
  handles?: { mean?: HandleSpec; sigma?: HandleSpec };
}

const ROW_MEAN = 16;
const ROW_OUT = 32;

function checkHandleSpec(spec: HandleSpec, at: string): void {
  finite(spec.min, `${at}.min`);
  finite(spec.max, `${at}.max`);
  if (!(spec.min < spec.max)) throw new RangeError(`u-scene: ${at} needs min < max`);
}

/** Never `null`: a curve can always be drawn from a mean and a sigma. Rejects a model the figure could not show honestly. */
export function normalCurveDiagram(m: NormalCurveDiagramModel): Scene {
  finite(m.mean, 'normalCurveDiagram mean');
  positive(m.sigma, 'normalCurveDiagram sigma');
  if (m.lsl !== undefined) finite(m.lsl, 'normalCurveDiagram lsl');
  if (m.usl !== undefined) finite(m.usl, 'normalCurveDiagram usl');
  if (m.lsl !== undefined && m.usl !== undefined && !(m.lsl < m.usl)) throw new RangeError('u-scene: normalCurveDiagram needs lsl < usl');
  if (m.frame) {
    finite(m.frame.min, 'normalCurveDiagram frame.min');
    finite(m.frame.max, 'normalCurveDiagram frame.max');
    positive(m.frame.sigmaMin, 'normalCurveDiagram frame.sigmaMin');
    if (!(m.frame.min < m.frame.max)) throw new RangeError('u-scene: normalCurveDiagram frame needs min < max');
    if (m.sigma < m.frame.sigmaMin * (1 - 1e-9)) throw new RangeError('u-scene: normalCurveDiagram sigma is below frame.sigmaMin');
    for (const [name, v] of [['mean', m.mean], ['lsl', m.lsl], ['usl', m.usl]] as const) {
      if (v !== undefined && (v < m.frame.min || v > m.frame.max)) throw new RangeError(`u-scene: normalCurveDiagram ${name} lies outside the frame`);
    }
  }
  const { mean: meanSpec, sigma: sigmaSpec } = m.handles ?? {};
  if ((meanSpec || sigmaSpec) && !m.frame) throw new TypeError('u-scene: normalCurveDiagram handles need frame');
  if (meanSpec) {
    checkHandleSpec(meanSpec, 'normalCurveDiagram handles.mean');
    if (meanSpec.min < m.frame!.min || meanSpec.max > m.frame!.max) throw new RangeError('u-scene: normalCurveDiagram handles.mean range lies outside the frame');
  }
  if (sigmaSpec) {
    checkHandleSpec(sigmaSpec, 'normalCurveDiagram handles.sigma');
    if (sigmaSpec.min < m.frame!.sigmaMin * (1 - 1e-9)) throw new RangeError('u-scene: normalCurveDiagram handles.sigma range goes below frame.sigmaMin');
  }

  const g = normalCurveGeometry({
    mean: m.mean, sigma: m.sigma, lsl: m.lsl, usl: m.usl, frame: m.frame,
    handleRanges: {
      ...(meanSpec ? { mean: [meanSpec.min, meanSpec.max] as const } : {}),
      ...(sigmaSpec ? { sigma: [sigmaSpec.min, sigmaSpec.max] as const } : {}),
    },
  });
  const { width, height, baselineY } = NORMAL_CURVE_VIEW;
  const xy = (p: { x: number; y: number }) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
  /** A closed area under the curve between two values (screen x), down to the axis. */
  const area = (fromX: number, toX: number): string | undefined => {
    const pts = g.curve.filter((p) => p.x >= fromX - 1e-6 && p.x <= toX + 1e-6);
    if (pts.length < 2) return undefined;
    return `M ${pts[0].x.toFixed(2)} ${baselineY} L ${pts.map(xy).join(' L ')} L ${pts[pts.length - 1].x.toFixed(2)} ${baselineY} Z`;
  };
  const left = g.x(g.span.min);
  const right = g.x(g.span.max);
  const lo = g.lslX ?? left;
  const hi = g.uslX ?? right;

  const nodes: SceneNode[] = [];
  const inSpec = area(lo, hi);
  if (inSpec) nodes.push({ kind: 'path', d: inSpec, fill: { paint: 'primary', opacity: 0.16 } });
  if (g.lslX !== undefined) {
    const d = area(left, g.lslX);
    if (d) nodes.push({ kind: 'path', d, fill: { paint: 'alarm', opacity: 0.3 } });
  }
  if (g.uslX !== undefined) {
    const d = area(g.uslX, right);
    if (d) nodes.push({ kind: 'path', d, fill: { paint: 'alarm', opacity: 0.3 } });
  }
  nodes.push({ kind: 'path', d: `M ${g.curve.map(xy).join(' L ')}`, stroke: { paint: 'ink-strong', width: 1.75, linejoin: 'round' } });
  nodes.push({ kind: 'line', x1: left, y1: baselineY, x2: right, y2: baselineY, stroke: { paint: 'ink', width: 1.25 } });
  nodes.push({ kind: 'line', x1: g.meanX, y1: baselineY, x2: g.meanX, y2: g.peakY, stroke: { paint: 'primary', width: 1.25, dash: [4, 3] } });

  const text = (x: number, y: number, t: string, anchor: 'start' | 'middle' | 'end', paint: 'ink-strong' | 'alarm' | 'primary'): SceneNode => ({
    kind: 'text', x: clampAnchoredX(x, anchor, Math.ceil(estimateTextWidth(t)), width), y, text: t, anchor, paint,
  });
  const limits: [number | undefined, string | undefined, 'start' | 'end'][] = [[g.lslX, m.labels.lsl, 'end'], [g.uslX, m.labels.usl, 'start']];
  for (const [lx, label, anchor] of limits) {
    if (lx === undefined) continue;
    nodes.push({ kind: 'line', x1: lx, y1: baselineY, x2: lx, y2: 34, stroke: { paint: 'alarm', width: 1.5, dash: [5, 3] } });
    if (label) nodes.push(text(lx + (anchor === 'end' ? -4 : 4), 30, label, anchor, 'alarm'));
  }
  nodes.push(text(g.meanX, baselineY + ROW_MEAN, m.labels.mean, 'middle', 'primary'));
  if (m.labels.outLow && g.lslX !== undefined) nodes.push(text(g.lslX - 3, baselineY + ROW_OUT, m.labels.outLow, 'end', 'alarm'));
  if (m.labels.outHigh && g.uslX !== undefined) nodes.push(text(g.uslX + 3, baselineY + ROW_OUT, m.labels.outHigh, 'start', 'alarm'));

  if (g.sigmaBar) {
    const b = g.sigmaBar;
    nodes.push({ kind: 'line', x1: b.x1, y1: b.y, x2: b.x2, y2: b.y, stroke: { paint: 'primary', width: 1.5 } });
    nodes.push({ kind: 'line', x1: b.x1, y1: b.y - 3, x2: b.x1, y2: b.y + 3, stroke: { paint: 'primary', width: 1.5 } });
    // Right of the bar's end and above the curve, which falls away from that point: clear of the line and of the handle.
    if (m.labels.sigma) nodes.push(text(b.x2 + 12, b.y - 5, m.labels.sigma, 'start', 'primary'));
  }

  const handles: Handle[] = [];
  if (meanSpec && g.tracks.mean) {
    handles.push({ id: 'mean', param: 'mean', value: m.mean, track: g.tracks.mean, ...(meanSpec.step !== undefined ? { step: meanSpec.step } : {}), label: meanSpec.label, valueText: meanSpec.valueText });
  }
  if (sigmaSpec && g.tracks.sigma) {
    handles.push({ id: 'sigma', param: 'sigma', value: m.sigma, track: g.tracks.sigma, ...(sigmaSpec.step !== undefined ? { step: sigmaSpec.step } : {}), label: sigmaSpec.label, valueText: sigmaSpec.valueText });
  }

  return { width, height, maxWidth: '28rem', ...(m.title ? { title: m.title } : {}), nodes, ...(handles.length ? { handles } : {}) };
}
