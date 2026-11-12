import { describe, it, expect } from 'vitest';
import { compositeSectionDiagram, compositeSectionGeometry, COMPOSITE_SECTION_BOX } from './composite-section.js';
import type { CompositeSectionDiagramModel } from './composite-section.js';
import { renderToSvgString } from '../core/render.js';
import { assertScene } from '../core/validate.js';
import { handlePosition } from '../core/handles.js';
import type { Scene, TextNode } from '../core/types.js';

// An I-section: top flange, web, bottom flange (mm), the dimensions the way the host names them.
const bf = 100, H = 200, tw = 10, tf = 15;
const iBeam: CompositeSectionDiagramModel = {
  width: bf,
  height: H,
  rects: [
    { x: 0, y: 0, w: bf, h: tf },
    { x: (bf - tw) / 2, y: tf, w: tw, h: H - 2 * tf },
    { x: 0, y: H - tf, w: bf, h: tf },
  ],
  circles: [],
  dims: [
    { key: 'flangeWidth', x1: 0, y1: H, x2: bf, y2: H, orientation: 'horizontal' },
    { key: 'totalHeight', x1: 0, y1: 0, x2: 0, y2: H, orientation: 'vertical' },
    { key: 'flangeThickness', x1: bf, y1: 0, x2: bf, y2: tf, orientation: 'vertical' },
    { key: 'webThickness', x1: (bf - tw) / 2, y1: H / 2, x2: (bf + tw) / 2, y2: H / 2, orientation: 'horizontal', centered: true },
  ],
  labels: { flangeWidth: 'Flange Width 100', totalHeight: 'Total Height 200', flangeThickness: 'Flange Thickness 15', webThickness: 'Web 10' },
  title: 'I-section',
};
const spec = (label: string, min = 1, max = 400) => ({ min, max, step: 1, label, valueText: 'x' });
const texts = (s: Scene) => s.nodes.filter((n): n is TextNode => n.kind === 'text');

describe('compositeSectionDiagram', () => {
  it('draws every primitive and every label once', () => {
    const s = compositeSectionDiagram(iBeam);
    expect(s.nodes.filter((n) => n.kind === 'rect')).toHaveLength(3);
    expect(texts(s).map((t) => t.text).sort()).toEqual(['Flange Thickness 15', 'Flange Width 100', 'Total Height 200', 'Web 10']);
    expect(() => assertScene(s)).not.toThrow();
  });

  it('keeps the proportions: one scale on both axes, the longest side filling the drawing area', () => {
    const g = compositeSectionGeometry(iBeam);
    expect(g.scale).toBeCloseTo(COMPOSITE_SECTION_BOX / H, 9);
    const s = compositeSectionDiagram(iBeam);
    const rects = s.nodes.filter((n) => n.kind === 'rect');
    const flange = rects[0];
    if (flange.kind !== 'rect') throw new Error('rect');
    expect(flange.width / flange.height).toBeCloseTo(bf / tf, 9);
  });

  it('cuts voids out as paper-coloured shapes on top of the solid', () => {
    const tube = compositeSectionDiagram({
      width: 100, height: 100, rects: [], circles: [{ cx: 50, cy: 50, r: 50 }], holeCircles: [{ cx: 50, cy: 50, r: 40 }],
      dims: [{ key: 'outer', x1: 0, y1: 50, x2: 100, y2: 50, orientation: 'horizontal' }], labels: { outer: 'OD 100' },
    });
    const circles = tube.nodes.filter((n) => n.kind === 'circle');
    expect(circles).toHaveLength(2);
    expect(circles[1].kind === 'circle' && circles[1].fill?.paint).toBe('paper');
  });

  it('gives the side that holds vertical callouts the room its longest label needs', () => {
    const narrow = compositeSectionGeometry({ ...iBeam, labels: { ...iBeam.labels, totalHeight: 'H', flangeThickness: 'T' } });
    const wide = compositeSectionGeometry(iBeam);
    expect(wide.viewWidth).toBeGreaterThan(narrow.viewWidth);
    const s = compositeSectionDiagram(iBeam);
    for (const t of texts(s)) {
      const w = t.text.length * 7;
      const left = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2;
      expect(left, t.text).toBeGreaterThanOrEqual(0);
      expect(left + w, t.text).toBeLessThanOrEqual(s.width);
    }
  });

  it('rejects numbers it cannot draw, and a frame smaller than the section', () => {
    expect(() => compositeSectionDiagram({ ...iBeam, width: 0 })).toThrow(TypeError);
    expect(() => compositeSectionDiagram({ ...iBeam, rects: [{ x: 0, y: 0, w: -1, h: 1 }] })).toThrow(TypeError);
    expect(() => compositeSectionDiagram({ ...iBeam, frame: 150 })).toThrow(RangeError);
  });
});

describe('compositeSectionDiagram - handles', () => {
  const handles = { totalHeight: spec('Total Height', 40, 400), flangeThickness: spec('Flange Thickness', 1, 90), webThickness: spec('Web', 1, 90) };
  const model: CompositeSectionDiagramModel = { ...iBeam, frame: 400, handles };
  const scene = compositeSectionDiagram(model);
  const by = (p: string) => scene.handles!.find((h) => h.param === p)!;

  it('offers a handle only for the dimensions it is given a spec for', () => {
    expect(scene.handles?.map((h) => h.param)).toEqual(['totalHeight', 'flangeThickness', 'webThickness']);
    expect(compositeSectionDiagram(iBeam).handles).toBeUndefined();
  });

  it('sits each handle at the end of its callout, on the current value', () => {
    const g = compositeSectionGeometry(model);
    for (const d of g.dims) {
      if (!model.handles?.[d.key]) continue;
      const h = by(d.key);
      expect(h.value).toBeCloseTo(d.value, 9);
      const at = handlePosition(h.track, h.value);
      expect(at.x).toBeCloseTo(d.b.x, 6);
      expect(at.y).toBeCloseTo(d.b.y, 6);
    }
  });

  it('moves the end of a callout from its fixed start, and a centered one about its midpoint', () => {
    const g = compositeSectionGeometry(model);
    const height = g.dims.find((d) => d.key === 'totalHeight')!;
    expect(handlePosition(by('totalHeight').track, 40).y).toBeCloseTo(height.a.y + 40 * g.scale, 6);
    const web = g.dims.find((d) => d.key === 'webThickness')!;
    const mid = { x: (web.a.x + web.b.x) / 2, y: (web.a.y + web.b.y) / 2 };
    expect(handlePosition(by('webThickness').track, 20).x).toBeCloseTo(mid.x + 10 * g.scale, 6);
  });

  it('keeps the scale while a dimension changes, so the figure does not rescale under the hand', () => {
    const scales = [120, 200, 390].map((height) => compositeSectionGeometry({ ...model, height, dims: model.dims.map((d) => (d.key === 'totalHeight' ? { ...d, y2: height } : d)) }).scale);
    expect(new Set(scales).size).toBe(1);
  });

  it('rejects a handle with no dimension, an empty range, and a range that leaves the drawing', () => {
    expect(() => compositeSectionDiagram({ ...model, handles: { nothing: spec('x') } })).toThrow(TypeError);
    expect(() => compositeSectionDiagram({ ...model, handles: { totalHeight: spec('x', 10, 10) } })).toThrow(RangeError);
    expect(() => compositeSectionDiagram({ ...model, frame: 250, handles: { totalHeight: spec('x', 10, 900) } })).toThrow(RangeError);
  });

  it('is absent from a static render', () => {
    expect(renderToSvgString(scene)).not.toContain('slider');
  });
});
