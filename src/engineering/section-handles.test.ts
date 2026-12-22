import { describe, expect, it } from 'vitest';
import { handlePosition } from '../core/handles.js';
import { renderToSvgString } from '../core/render.js';
import type { RectNode, TextNode } from '../core/types.js';
import { rectSectionDiagram } from './rect-section.js';
import type { RectSectionDiagramModel } from './rect-section.js';
import { rectSectionGeometry, RECT_SECTION_MIN_PX } from './rect-section-geometry.js';
import { ringSectionDiagram } from './ring-section.js';
import type { RingSectionDiagramModel } from './ring-section.js';
import { ringSectionGeometry } from './ring-section-geometry.js';
import { scallopSectionDiagram } from './scallop-section.js';
import type { ScallopSectionDiagramModel } from './scallop-section.js';
import { scallopSectionGeometry, SCALLOP_SECTION_VIEW } from './scallop-section-geometry.js';

const spec = (min: number, max: number, step?: number) => ({ min, max, ...(step ? { step } : {}), label: 'L', valueText: 'V' });

describe('rectSectionDiagram handles', () => {
  const model = (widthMm: number, thicknessMm = 0.12): RectSectionDiagramModel => ({
    kind: 'opening', widthMm, thicknessMm, substrate: 'below', labels: { width: 'w', thickness: 't' },
    frame: { widthMm: 0.4, thicknessMm: 0.2 }, handles: { width: spec(0.01, 0.4, 0.01), thickness: spec(0.01, 0.2) },
  });
  const wallRight = (m: RectSectionDiagramModel) => (rectSectionDiagram(m).nodes.filter((n): n is RectNode => n.kind === 'rect' && n.fill?.paint === 'primary'))[1];

  it('puts the width handle on the edge of the opening, at every width of the range', () => {
    for (const w of [0.01, 0.05, 0.25, 0.4]) {
      const h = rectSectionDiagram(model(w)).handles!.find((x) => x.id === 'width')!;
      expect(handlePosition(h.track, w).x).toBeCloseTo(wallRight(model(w)).x, 6);
    }
  });

  it('puts the thickness handle at the lower edge of the plate', () => {
    for (const t of [0.01, 0.12, 0.2]) {
      const h = rectSectionDiagram(model(0.25, t)).handles!.find((x) => x.id === 'thickness')!;
      const wall = wallRight(model(0.25, t));
      expect(handlePosition(h.track, t).y).toBeCloseTo(wall.y + wall.height, 6);
    }
  });

  it('keeps one scale and one size while a dimension changes', () => {
    const view = { width: 360, height: 230, padding: 24 };
    const g = (w: number, t: number) => rectSectionGeometry({ kind: 'opening', widthMm: w, thicknessMm: t, substrate: 'below', frame: { widthMm: 0.4, thicknessMm: 0.2 } }, view);
    expect(g(0.1, 0.05).scale).toBe(g(0.4, 0.2).scale);
    expect(g(0.1, 0.05).viewHeight).toBeCloseTo(g(0.4, 0.2).viewHeight, 6);
    expect(g(0.25, 0.001).widthPx).toBeCloseTo(0.25 * g(0.25, 0.1).scale, 6);
    expect(g(0.25, 0.001).thicknessPx).toBe(RECT_SECTION_MIN_PX);
    expect(g(0.25, 0.001).clamped).toBe('width');
  });

  it('refuses a handle without a frame, a section outside it and a range beyond it', () => {
    const m = model(0.25);
    expect(() => rectSectionDiagram({ ...m, frame: undefined })).toThrow(RangeError);
    expect(() => rectSectionDiagram({ ...m, widthMm: 0.5 })).toThrow(RangeError);
    expect(() => rectSectionDiagram({ ...m, handles: { width: spec(0.01, 0.5) } })).toThrow(RangeError);
    expect(() => rectSectionDiagram({ ...m, handles: { width: spec(0.3, 0.2) } })).toThrow(RangeError);
    expect(() => rectSectionDiagram({ ...m, handles: { width: spec(0, 0.2) } })).toThrow(TypeError);
  });

  it('has no handles unless asked', () => {
    expect(rectSectionDiagram({ kind: 'strip', widthMm: 1, thicknessMm: 1, labels: { width: 'w', thickness: 't' } }).handles).toBeUndefined();
  });
});

describe('ringSectionDiagram hole handle', () => {
  const wall = 0.025;
  const model = (hole: number, w = wall): RingSectionDiagramModel => ({
    outerDiameterMm: hole + 2 * w, innerDiameterMm: hole, frameDiameterMm: 0.5,
    labels: { outer: 'o', inner: 'i', wall: 'w', notToScale: 'n' }, handles: { innerDiameter: spec(0.05, 0.4, 0.01) },
  });
  const view = { width: 360, height: 280, padding: 24 };

  it('sits on the drawn edge of the hole, also when the wall is drawn thicker than scale', () => {
    for (const w of [wall, 0.001]) for (const d of [0.05, 0.3, 0.4]) {
      const track = ringSectionDiagram(model(d, w)).handles![0].track;
      const g = ringSectionGeometry({ outerDiameterMm: d + 2 * w, innerDiameterMm: d, frameDiameterMm: 0.5 }, view);
      const p = handlePosition(track, d);
      expect(Math.hypot(p.x - g.cx, p.y - g.cy)).toBeCloseTo(g.innerRadiusPx, 6);
    }
  });

  it('gives the same track from any hole diameter: the scale and the centre do not move', () => {
    expect(ringSectionDiagram(model(0.1)).handles![0].track).toEqual(ringSectionDiagram(model(0.4)).handles![0].track);
    expect(ringSectionDiagram(model(0.1)).height).toBe(ringSectionDiagram(model(0.4)).height);
  });

  it('refuses a handle without a frame, without a hole, or past the room for the wall', () => {
    const m = model(0.3);
    expect(() => ringSectionDiagram({ ...m, frameDiameterMm: undefined })).toThrow(RangeError);
    expect(() => ringSectionDiagram({ ...m, frameDiameterMm: 0.34 })).toThrow(RangeError);
    expect(() => ringSectionDiagram({ ...m, innerDiameterMm: 0 })).toThrow(RangeError);
    expect(() => ringSectionDiagram({ ...m, handles: { innerDiameter: spec(0.05, 0.46) } })).toThrow(RangeError);
  });
});

describe('scallopSectionDiagram', () => {
  const model = (over: Partial<ScallopSectionDiagramModel> = {}): ScallopSectionDiagramModel => ({
    toolRadius: 5, stepover: 1, cuspHeight: 0.0251, title: 'Section',
    labels: { cuspHeight: 'h', stepover: 's', toolRadius: 'r', verticalScale: (f) => `stretched x${f}` }, ...over,
  });
  const texts = (m: ScallopSectionDiagramModel) => scallopSectionDiagram(m).nodes.filter((n): n is TextNode => n.kind === 'text').map((n) => n.text);

  it('prints the whole stretch factor it drew with, and none at true scale', () => {
    const g = scallopSectionGeometry({ toolRadius: 5, stepover: 1, cuspHeight: 0.0251 });
    expect(Number.isInteger(g.verticalFactor)).toBe(true);
    expect(g.verticalFactor).toBeGreaterThan(1);
    expect(texts(model())).toContain(`stretched x${g.verticalFactor}`);
    expect(texts(model({ stepover: 10, cuspHeight: 5 }))).toEqual(['h', 's', 'r']);
  });

  it('stands the ridge at the given height on the stretched axis', () => {
    const v = SCALLOP_SECTION_VIEW;
    const g = scallopSectionGeometry({ toolRadius: 5, stepover: 1, cuspHeight: 0.0251 });
    expect(g.valleyY - g.ridgeY).toBeCloseTo(0.0251 * g.verticalFactor * ((v.width - 2 * v.padX) / 3), 6);
    expect(g.passX).toHaveLength(3);
    expect(() => renderToSvgString(scallopSectionDiagram(model()))).not.toThrow();
  });

  it('puts the stepover handle at the second pass, on one track for the whole frame', () => {
    const at = (s: number, h: number) => scallopSectionDiagram(model({ stepover: s, cuspHeight: h, frameStepover: 1.5, handles: { stepover: spec(0.1, 1.2, 0.01) } }));
    for (const [s, h] of [[0.1, 0.0003], [1, 0.0251], [1.2, 0.0361]] as const) {
      const g = scallopSectionGeometry({ toolRadius: 5, stepover: s, cuspHeight: h, frameStepover: 1.5 });
      expect(handlePosition(at(s, h).handles![0].track, s).x).toBeCloseTo(g.passX[1], 6);
    }
    expect(at(0.1, 0.0003).handles![0].track).toEqual(at(1.2, 0.0361).handles![0].track);
  });

  it('fills the frame with whole passes and never runs out of it', () => {
    const v = SCALLOP_SECTION_VIEW;
    for (const s of [0.02, 0.1, 0.4, 0.75, 1, 1.5]) {
      const g = scallopSectionGeometry({ toolRadius: 5, stepover: s, cuspHeight: 0.001, frameStepover: 1.5 });
      expect(g.passX.length).toBeGreaterThanOrEqual(3);
      expect(g.left).toBeGreaterThanOrEqual(v.padX - 1e-6);
      expect(g.right).toBeLessThanOrEqual(v.width - v.padX + 1e-6);
    }
    expect(scallopSectionGeometry({ toolRadius: 5, stepover: 0.75, cuspHeight: 0.001, frameStepover: 1.5 }).passX).toHaveLength(5);
  });

  it('refuses a section no such cutter leaves, and a handle past the frame or twice the radius', () => {
    expect(() => scallopSectionDiagram(model({ stepover: 11 }))).toThrow(RangeError);
    expect(() => scallopSectionDiagram(model({ cuspHeight: 6 }))).toThrow(RangeError);
    expect(() => scallopSectionDiagram(model({ cuspHeight: 0 }))).toThrow(TypeError);
    expect(() => scallopSectionDiagram(model({ handles: { stepover: spec(0.1, 1) } }))).toThrow(RangeError);
    expect(() => scallopSectionDiagram(model({ frameStepover: 0.5 }))).toThrow(RangeError);
    expect(() => scallopSectionDiagram(model({ frameStepover: 20, handles: { stepover: spec(0.1, 12) } }))).toThrow(RangeError);
  });
});
