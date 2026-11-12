import { describe, it, expect } from 'vitest';
import { normalCurveDiagram } from './normal-curve.js';
import { normalCurveGeometry, NORMAL_CURVE_VIEW } from './normal-curve-geometry.js';
import { renderToSvgString } from '../core/render.js';
import { handlePosition } from '../core/handles.js';
import type { PathNode, LineNode, TextNode } from '../core/types.js';

const labels = { mean: 'mean 10.02', sigma: 'sigma 0.05', lsl: 'LSL 9.85', usl: 'USL 10.15', outLow: '0.2 %', outHigh: '0.1 %' };
const base = { mean: 10.02, sigma: 0.05, lsl: 9.85, usl: 10.15, labels };
const frame = { min: 9.6, max: 10.4, sigmaMin: 0.03 };
const meanSpec = { min: 9.7, max: 10.3, step: 0.01, label: 'Mean', valueText: '10.02' };
const sigmaSpec = { min: 0.03, max: 0.2, step: 0.005, label: 'Standard deviation', valueText: '0.05' };
const withHandles = { ...base, frame, handles: { mean: meanSpec, sigma: sigmaSpec } };
const paths = (s: ReturnType<typeof normalCurveDiagram>) => s.nodes.filter((n): n is PathNode => n.kind === 'path');
const alarmLines = (s: ReturnType<typeof normalCurveDiagram>) => s.nodes.filter((n): n is LineNode => n.kind === 'line' && n.stroke?.paint === 'alarm');

describe('normalCurveGeometry', () => {
  it('draws the curve tallest at the mean, on the figure scale, with one sigma out at exp(-1/2) of the peak', () => {
    const g = normalCurveGeometry({ mean: 0, sigma: 1 });
    const peak = g.curve.reduce((a, p) => (p.y < a.y ? p : a));
    expect(peak.value).toBeCloseTo(0, 9);
    expect(g.peakY).toBeCloseTo(peak.y, 9);
    expect(NORMAL_CURVE_VIEW.baselineY - g.peakY).toBeCloseTo(NORMAL_CURVE_VIEW.curveHeight, 9);
    const h1 = NORMAL_CURVE_VIEW.baselineY - (g.sigmaBar?.y ?? 0);
    expect(h1 / NORMAL_CURVE_VIEW.curveHeight).toBeCloseTo(Math.exp(-0.5), 9);
    expect(g.x(-1) + g.x(1)).toBeCloseTo(2 * g.x(0), 6);
  });

  it('includes the limits and the mean exactly among the curve points', () => {
    const g = normalCurveGeometry({ mean: 10.02, sigma: 0.05, lsl: 9.85, usl: 10.15 });
    for (const v of [10.02, 9.85, 10.15]) expect(g.curve.some((p) => p.value === v)).toBe(true);
  });

  it('keeps one vertical scale for every sigma inside a frame: a wider curve is lower by the ratio of the sigmas', () => {
    const f = { min: 9.6, max: 10.4, sigmaMin: 0.03 };
    const a = normalCurveGeometry({ mean: 10, sigma: 0.03, frame: f });
    const b = normalCurveGeometry({ mean: 10, sigma: 0.06, frame: f });
    expect(NORMAL_CURVE_VIEW.baselineY - b.peakY).toBeCloseTo((NORMAL_CURVE_VIEW.baselineY - a.peakY) / 2, 9);
  });

  it('keeps the horizontal scale while the mean moves inside a frame', () => {
    const f = { min: 9.6, max: 10.4, sigmaMin: 0.03 };
    const a = normalCurveGeometry({ mean: 9.9, sigma: 0.05, frame: f });
    const b = normalCurveGeometry({ mean: 10.2, sigma: 0.05, frame: f });
    expect(a.x(10)).toBe(b.x(10));
  });
});

describe('normalCurveDiagram', () => {
  it('draws the in-spec area, the two tails, the curve, the axis, the mean and the two limits', () => {
    const s = normalCurveDiagram(base);
    expect(paths(s).filter((p) => p.fill?.paint === 'alarm')).toHaveLength(2);
    expect(paths(s).filter((p) => p.fill?.paint === 'primary')).toHaveLength(1);
    expect(alarmLines(s)).toHaveLength(2);
    const texts = s.nodes.filter((n): n is TextNode => n.kind === 'text').map((n) => n.text);
    expect(texts).toEqual(expect.arrayContaining(['LSL 9.85', 'USL 10.15', 'mean 10.02', 'sigma 0.05', '0.2 %', '0.1 %']));
  });

  it('a one-sided specification has one tail and one limit line', () => {
    const s = normalCurveDiagram({ ...base, lsl: undefined, labels: { ...labels, lsl: undefined, outLow: undefined } });
    expect(paths(s).filter((p) => p.fill?.paint === 'alarm')).toHaveLength(1);
    expect(alarmLines(s)).toHaveLength(1);
  });

  it('without limits the whole curve is one in-spec area', () => {
    const s = normalCurveDiagram({ mean: 0, sigma: 1, labels: { mean: 'mean' } });
    expect(paths(s).filter((p) => p.fill?.paint === 'alarm')).toHaveLength(0);
    expect(paths(s).filter((p) => p.fill?.paint === 'primary')).toHaveLength(1);
  });

  it('keeps every label inside the drawing', () => {
    const s = normalCurveDiagram({ ...base, labels: { ...labels, lsl: 'Lower specification limit 9.85 mm', usl: 'Upper specification limit 10.15 mm' } });
    for (const n of s.nodes) {
      if (n.kind !== 'text') continue;
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(s.width);
    }
  });

  it('draws no handle unless asked, and none in a static render', () => {
    expect(normalCurveDiagram(base).handles).toBeUndefined();
    expect(renderToSvgString(normalCurveDiagram(withHandles))).not.toContain('slider');
  });
});

describe('normalCurveDiagram - handles', () => {
  it('puts the mean handle at the top of the curve and the sigma handle on the curve one sigma from the mean', () => {
    const s = normalCurveDiagram(withHandles);
    const [hm, hs] = s.handles!;
    expect(hm).toMatchObject({ id: 'mean', param: 'mean', value: 10.02, step: 0.01 });
    expect(hs).toMatchObject({ id: 'sigma', param: 'sigma', value: 0.05, step: 0.005 });
    const g = normalCurveGeometry({ ...base, frame });
    const at = handlePosition(hm.track, hm.value);
    expect(at.x).toBeCloseTo(g.meanX, 6);
    expect(at.y).toBeCloseTo(g.peakY, 6);
    const sp = handlePosition(hs.track, hs.value);
    expect(Math.abs(sp.x - g.sigmaBar!.x2)).toBeLessThan(0.5);
    expect(Math.abs(sp.y - g.sigmaBar!.y)).toBeLessThan(0.5); // the track is a polyline of stops
  });

  it('a higher sigma is further right and lower on screen; a higher mean is further right', () => {
    const [hm, hs] = normalCurveDiagram(withHandles).handles!;
    expect(handlePosition(hs.track, 0.1).x).toBeGreaterThan(handlePosition(hs.track, 0.05).x);
    expect(handlePosition(hs.track, 0.1).y).toBeGreaterThan(handlePosition(hs.track, 0.05).y);
    expect(handlePosition(hm.track, 10.2).x).toBeGreaterThan(handlePosition(hm.track, 10.0).x);
    expect(new Set(hm.track.map((t) => t.y)).size).toBe(1);
  });

  it('keeps the drawing size and the limit lines where they are while the values change', () => {
    const a = normalCurveDiagram(withHandles);
    const b = normalCurveDiagram({ ...withHandles, mean: 10.2, sigma: 0.1 });
    expect([b.width, b.height]).toEqual([a.width, a.height]);
    expect(alarmLines(b).map((n) => n.x1)).toEqual(alarmLines(a).map((n) => n.x1));
  });

  it('cuts the sigma track where mean + sigma would leave the frame, and drops the handle when nothing is left', () => {
    const near = normalCurveDiagram({ ...withHandles, mean: 10.3 }).handles!.find((h) => h.id === 'sigma')!;
    expect(near.track[near.track.length - 1].value).toBeCloseTo(0.1, 9);
    const edge = normalCurveDiagram({ ...withHandles, mean: 10.4 - 0.02 });
    expect(edge.handles!.find((h) => h.id === 'sigma')).toBeUndefined();
  });

  it('rejects handles without a frame, a range outside it and a sigma below its floor', () => {
    expect(() => normalCurveDiagram({ ...base, handles: { mean: meanSpec } })).toThrow(TypeError);
    expect(() => normalCurveDiagram({ ...withHandles, handles: { mean: { ...meanSpec, min: 9.0 } } })).toThrow(RangeError);
    expect(() => normalCurveDiagram({ ...withHandles, handles: { sigma: { ...sigmaSpec, min: 0.01 } } })).toThrow(RangeError);
    expect(() => normalCurveDiagram({ ...withHandles, handles: { mean: { ...meanSpec, min: 10, max: 10 } } })).toThrow(RangeError);
  });
});

describe('normalCurveDiagram - input checks', () => {
  it('rejects bad numbers with a TypeError naming the field', () => {
    expect(() => normalCurveDiagram({ ...base, sigma: 0 })).toThrow(/sigma/);
    expect(() => normalCurveDiagram({ ...base, mean: NaN })).toThrow(/mean/);
    expect(() => normalCurveDiagram({ ...base, lsl: Infinity })).toThrow(/lsl/);
  });
  it('rejects crossed limits and values outside the frame instead of drawing something else', () => {
    expect(() => normalCurveDiagram({ ...base, lsl: 10.2, usl: 10.1 })).toThrow(RangeError);
    expect(() => normalCurveDiagram({ ...base, frame: { min: 9.9, max: 10.4, sigmaMin: 0.03 } })).toThrow(RangeError);
    expect(() => normalCurveDiagram({ ...base, frame: { ...frame, sigmaMin: 0.08 } })).toThrow(RangeError);
  });
});
