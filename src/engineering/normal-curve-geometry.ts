/**
 * Normal curve: the bell of a distribution given by its mean and standard deviation, with optional
 * specification limits and the share of the curve outside them. Pure functions that move already
 * known values to screen coordinates. The curve is the drawing (like an arc is for a gauge) - the
 * shares printed beside it come from the caller's calculation, never from here.
 */
import type { HandleStop } from '../core/handles.js';

export interface NormalCurveInput {
  mean: number;
  /** Standard deviation, > 0. */
  sigma: number;
  lsl?: number;
  usl?: number;
  /**
   * The axis span the drawing stands for and the smallest sigma the curve may take (it fixes the
   * height of the tallest curve). Without it the drawing fits the curve and the limits it is given.
   * A host that offers handles passes the widest span and the smallest sigma its inputs can reach, so
   * the figure keeps its scale while the mean or the sigma is dragged.
   */
  frame?: { min: number; max: number; sigmaMin: number };
  /** Axis ranges of the two handles, when offered (the input's own range, in the input's unit). */
  handleRanges?: { mean?: readonly [number, number]; sigma?: readonly [number, number] };
}

export const NORMAL_CURVE_VIEW = { width: 400, height: 218, padX: 18, baselineY: 172, curveHeight: 120 } as const;

/** Curve samples across the span (the limits and the mean are added exactly). */
const SAMPLES = 120;
/** Stops on the sigma handle's track: the locus is a curve, not a line. */
const SIGMA_STOPS = 40;
/** Span, in sigmas, drawn around the mean when no frame is given, and the margin kept past the limits. */
const FIT_SIGMAS = 4;
const MARGIN = 0.03;

export interface NormalCurveGeometry {
  x(value: number): number;
  baselineY: number;
  /** Curve points left to right (screen). */
  curve: { x: number; y: number; value: number }[];
  meanX: number;
  peakY: number;
  lslX?: number;
  uslX?: number;
  /** Where the sigma bar (mean to mean + sigma, at that height of the curve) is, when it lies inside the span. */
  sigmaBar?: { x1: number; x2: number; y: number };
  /** Tracks of the handles, by input. */
  tracks: { mean?: HandleStop[]; sigma?: HandleStop[] };
  /** The values the curve is drawn between. */
  span: { min: number; max: number };
}

export function normalCurveGeometry(m: NormalCurveInput): NormalCurveGeometry {
  const { width, padX, baselineY, curveHeight } = NORMAL_CURVE_VIEW;
  const sigmaRef = m.frame?.sigmaMin ?? m.sigma;
  const fit = (lo: number, hi: number) => {
    const pad = (hi - lo) * MARGIN;
    return { min: lo - pad, max: hi + pad };
  };
  const span = m.frame
    ? { min: m.frame.min, max: m.frame.max }
    : fit(
        Math.min(m.mean - FIT_SIGMAS * m.sigma, m.lsl ?? Infinity),
        Math.max(m.mean + FIT_SIGMAS * m.sigma, m.usl ?? -Infinity),
      );
  const scaleX = (width - 2 * padX) / (span.max - span.min);
  const x = (v: number) => padX + (v - span.min) * scaleX;
  /** Height of a normal curve of sigma `s` centred on `c`, in px, on the one vertical scale of the figure. */
  const y = (v: number, c: number, s: number) => baselineY - curveHeight * (sigmaRef / s) * Math.exp(-0.5 * ((v - c) / s) ** 2);

  const values = new Set<number>([m.mean]);
  for (let i = 0; i <= SAMPLES; i++) values.add(span.min + ((span.max - span.min) * i) / SAMPLES);
  for (const v of [m.lsl, m.usl]) if (v !== undefined && v >= span.min && v <= span.max) values.add(v);
  const curve = [...values].sort((a, b) => a - b).map((v) => ({ x: x(v), y: y(v, m.mean, m.sigma), value: v }));

  const edge = m.mean + m.sigma;
  const sigmaBar = edge <= span.max ? { x1: x(m.mean), x2: x(edge), y: y(edge, m.mean, m.sigma) } : undefined;

  const tracks: NormalCurveGeometry['tracks'] = {};
  const meanRange = m.handleRanges?.mean;
  if (meanRange) {
    const peak = y(m.mean, m.mean, m.sigma);
    tracks.mean = [{ value: meanRange[0], x: x(meanRange[0]), y: peak }, { value: meanRange[1], x: x(meanRange[1]), y: peak }];
  }
  const sigmaRange = m.handleRanges?.sigma;
  if (sigmaRange) {
    // The handle rides the curve at mean + sigma, so it is placed where that point is for each sigma - a locus.
    const hi = Math.min(sigmaRange[1], span.max - m.mean);
    if (hi > sigmaRange[0]) {
      const stops: HandleStop[] = [];
      for (let i = 0; i <= SIGMA_STOPS; i++) {
        const s = sigmaRange[0] + ((hi - sigmaRange[0]) * i) / SIGMA_STOPS;
        stops.push({ value: s, x: x(m.mean + s), y: y(m.mean + s, m.mean, s) });
      }
      tracks.sigma = stops;
    }
  }

  return {
    x, baselineY, curve, meanX: x(m.mean), peakY: y(m.mean, m.mean, m.sigma),
    ...(m.lsl !== undefined ? { lslX: x(m.lsl) } : {}),
    ...(m.usl !== undefined ? { uslX: x(m.usl) } : {}),
    ...(sigmaBar ? { sigmaBar } : {}),
    tracks,
    span,
  };
}
