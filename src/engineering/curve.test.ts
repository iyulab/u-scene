import { describe, it, expect } from 'vitest';
import { boxesOverlap, estimateTextWidth } from '../core/geometry.js';
import { handlePosition, snapToStep } from '../core/handles.js';
import { renderToSvgString } from '../core/render.js';
import type { CircleNode, LineNode, PathNode, TextNode } from '../core/types.js';
import { clipCurve } from './curve-geometry.js';
import { CURVE_VIEW, curveDiagram } from './curve.js';
import type { CurveDiagramModel } from './curve.js';

const amdahl = (n: number, p: number) => 1 / (1 - p + p / n);
const xs = Array.from({ length: 64 }, (_, i) => i + 1);
const model = (over: Partial<CurveDiagramModel> = {}): CurveDiagramModel => ({
  x: { min: 1, max: 64, label: 'Processors', ticks: [1, 16, 32, 48, 64].map((v) => ({ value: v, label: String(v) })) },
  y: { min: 0, max: 12, label: 'Speedup', ticks: [0, 4, 8, 12].map((v) => ({ value: v, label: String(v) })) },
  series: [{ points: xs.map((x) => ({ x, y: amdahl(x, 0.9) })) }],
  references: [{ axis: 'y', value: 10, label: 'Limit 10' }],
  markers: [{ x: 16, y: amdahl(16, 0.9), label: '6.4', handle: { param: 'n', min: 1, max: 64, step: 1, label: 'Processors', valueText: '16' } }],
  title: 'Amdahl',
  ...over,
});
const of = <K extends 'path' | 'line' | 'circle' | 'text'>(m: CurveDiagramModel, kind: K) =>
  curveDiagram(m).nodes.filter((n) => n.kind === kind) as (K extends 'path' ? PathNode : K extends 'line' ? LineNode : K extends 'circle' ? CircleNode : TextNode)[];
const box = (t: TextNode) => {
  const w = Math.ceil(estimateTextWidth(t.text));
  const left = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2;
  return { left, right: left + w, top: t.y - 9, bottom: t.y + 3 };
};

describe('clipCurve', () => {
  const frame = { x: { min: 0, max: 10 }, y: { min: 0, max: 10 }, plot: { left: 0, right: 100, top: 0, bottom: 100 } };

  it('ends a line that climbs out of the plot exactly on the edge', () => {
    expect(clipCurve(frame, [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 25 }])).toEqual([[{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 6.25, y: 10 }]]);
  });

  it('starts a new run where the line comes back', () => {
    const runs = clipCurve(frame, [{ x: 0, y: 5 }, { x: 4, y: 15 }, { x: 8, y: 5 }]);
    expect(runs).toHaveLength(2);
    expect(runs[0][1]).toEqual({ x: 2, y: 10 });
    expect(runs[1][0]).toEqual({ x: 6, y: 10 });
  });

  it('returns nothing for a line that never enters', () => {
    expect(clipCurve(frame, [{ x: 0, y: 11 }, { x: 10, y: 12 }])).toEqual([]);
  });
});

describe('curveDiagram', () => {
  it('puts the marker on the curve and its handle on the marker', () => {
    const s = curveDiagram(model());
    const dot = s.nodes.find((n) => n.kind === 'circle') as CircleNode;
    const h = s.handles![0];
    const p = handlePosition(h.track, h.value);
    expect(p.x).toBeCloseTo(dot.cx, 6);
    expect(p.y).toBeCloseTo(dot.cy, 6);
    expect(h).toMatchObject({ param: 'n', value: 16, step: 1, valueText: '16' });
    expect([h.track[0].value, h.track[h.track.length - 1].value]).toEqual([1, 64]);
  });

  it('places a value where its axis says: a known point is at the proportional place between two ticks', () => {
    const m = model({ series: [{ points: [{ x: 1, y: 0 }, { x: 64, y: 12 }] }], markers: [{ x: 32.5, y: 6 }], references: [] });
    const [axis] = of(m, 'path');
    const [, left, top, bottom, right] = axis.d.match(/^M (\S+) (\S+) V (\S+) H (\S+)$/)!.map(Number);
    const [dot] = of(m, 'circle');
    expect(dot.cx).toBeCloseTo((left + right) / 2, 2);
    expect(dot.cy).toBeCloseTo((top + bottom) / 2, 2);
  });

  it('starts a handle whose range begins between two points on the curve itself', () => {
    const m = model({ series: [{ points: [{ x: 1, y: 0 }, { x: 11, y: 10 }] }], references: [], markers: [{ x: 5, y: 4, handle: { param: 'n', min: 2, max: 9, label: 'n', valueText: '5' } }] });
    const { track, value } = curveDiagram(m).handles![0];
    expect(track.map((s) => s.value)).toEqual([2, 9]);
    const dot = of(m, 'circle')[0];
    expect(handlePosition(track, value).y).toBeCloseTo(dot.cy, 6);
  });

  it('moves a handle along places the caller gives when its input is not the x axis', () => {
    const stops = [0.5, 0.7, 0.9].map((p) => ({ value: p, x: 64, y: 1 / (1 - p) }));
    const m = model({ markers: [{ x: 64, y: 10, handle: { param: 'p', min: 0.5, max: 0.9, value: 0.9, stops, label: 'Parallel share', valueText: '90 %' } }] });
    const h = curveDiagram(m).handles![0];
    expect(h.value).toBe(0.9);
    expect(handlePosition(h.track, 0.9).y).toBeCloseTo(of(m, 'circle')[0].cy, 6);
    expect(handlePosition(h.track, 0.5).y).toBeGreaterThan(handlePosition(h.track, 0.9).y);
  });

  it.each([[9, 10], [30, 31], [62, 63], [1, 2]])('keeps the labels of vertical lines at %d and %d apart and inside the view', (a, b) => {
    const m = model({ references: [{ axis: 'x', value: b, label: 'Current rate' }, { axis: 'x', value: a, label: 'Internal rate' }] });
    const labels = of(m, 'text').filter((t) => /rate$/.test(t.text)).map(box);
    expect(labels).toHaveLength(2);
    expect(boxesOverlap(labels[0], labels[1])).toBe(false);
    for (const l of labels) {
      expect(l.left).toBeGreaterThanOrEqual(0);
      expect(l.right).toBeLessThanOrEqual(CURVE_VIEW.width);
    }
  });

  it('writes no label over another while a marker runs along the whole curve', () => {
    for (const n of xs) {
      const boxes = of(model({ markers: [{ x: n, y: amdahl(n, 0.9), label: amdahl(n, 0.9).toFixed(2) }] }), 'text').map(box);
      boxes.forEach((p, i) => boxes.slice(i + 1).forEach((q) => expect(boxesOverlap(p, q), `n=${n}`).toBe(false)));
    }
  });

  it('writes a crowded label on its own side of the line next to it, a row up when the axis is in the way', () => {
    const m = model({ references: [{ axis: 'x', value: 17, label: 'Internal rate' }, { axis: 'x', value: 20, label: 'Current rate' }] });
    const right = of(m, 'line').filter((l) => l.x1 === l.x2 && l.stroke?.dash).map((l) => l.x1).sort((a, b) => a - b)[1];
    expect(box(of(m, 'text').find((t) => t.text === 'Internal rate')!).right).toBeLessThan(right);
  });

  it('keeps a marker label off a steep second curve drawn from two points', () => {
    const second = { points: [{ x: 33, y: 0 }, { x: 36, y: 12 }], dash: true };
    const m = model({ series: [{ points: [{ x: 1, y: 6 }, { x: 64, y: 6 }] }, second], references: [], markers: [{ x: 32, y: 6, label: '6.0 min' }] });
    const [dot] = of(m, 'circle');
    expect(box(of(m, 'text').find((t) => t.text === '6.0 min')!).right).toBeLessThan(dot.cx);
  });

  it('leaves out a tick label that would run into the one before it, and keeps the tick', () => {
    const ticks = [1, 2, 3, 4].map((v) => ({ value: v, label: `${v} 000 000` }));
    const m = model({ x: { min: 1, max: 64, ticks } });
    expect(of(m, 'text').filter((t) => / 000 000$/.test(t.text)).length).toBeLessThan(4);
    expect(of(m, 'line').filter((l) => l.x1 === l.x2 && l.stroke?.paint === 'ink')).toHaveLength(4);
  });

  it('rejects what it could not show honestly', () => {
    const bad = (over: Partial<CurveDiagramModel>) => () => curveDiagram(model(over));
    expect(bad({ series: [] })).toThrow(TypeError);
    expect(bad({ series: [{ points: [{ x: 1, y: 1 }] }] })).toThrow(TypeError);
    expect(bad({ series: [{ points: [{ x: 1, y: 1 }, { x: 2, y: NaN }] }] })).toThrow(TypeError);
    expect(bad({ series: [{ points: [{ x: 2, y: 1 }, { x: 1, y: 1 }] }] })).toThrow(RangeError);
    expect(bad({ x: { min: 5, max: 5 } })).toThrow(RangeError);
    expect(bad({ markers: [{ x: 16, y: 13 }] })).toThrow(RangeError);
    expect(bad({ references: [{ axis: 'x', value: 65 }] })).toThrow(RangeError);
    expect(bad({ bands: [{ axis: 'x', from: 9, to: 3 }] })).toThrow(RangeError);
    expect(bad({ markers: [{ x: 16, y: 6, handle: { param: 'n', min: 0, max: 64, label: 'n', valueText: '16' } }] })).toThrow(RangeError);
    expect(bad({ markers: [{ x: 16, y: 6, handle: { param: 'p', min: 0, max: 1, stops: [{ value: 0, x: 1, y: 1 }, { value: 1, x: 2, y: 2 }], label: 'p', valueText: '1' } }] })).toThrow(TypeError);
  });

  it('matches its snapshot', async () => {
    const svg = renderToSvgString(curveDiagram(model({ bands: [{ axis: 'x', from: 1, to: 16 }] })));
    await expect(svg).toMatchFileSnapshot('__snapshots__/curve.svg');
  });
});

describe('snapToStep', () => {
  it('lands on the steps counted from min, without binary residue', () => {
    expect(snapToStep(0.29, { min: 0, max: 1, step: 0.1 })).toBe(0.3);
    expect(snapToStep(6.4, { min: 1, max: 64, step: 1 })).toBe(6);
    expect(snapToStep(2.6, { min: 0.5, max: 9, step: 2 })).toBe(2.5);
  });

  it('keeps both ends reachable', () => {
    expect(snapToStep(9.9, { min: 0, max: 10, step: 3 })).toBe(9);
    expect(snapToStep(10, { min: 0, max: 10, step: 3 })).toBe(10);
    expect(snapToStep(-5, { min: 0, max: 10, step: 3 })).toBe(0);
  });

  it('rejects a step that is not positive', () => {
    expect(() => snapToStep(1, { min: 0, max: 10, step: 0 })).toThrow(TypeError);
  });
});
