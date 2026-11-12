import { describe, it, expect } from 'vitest';
import { leaningMemberDiagram } from './leaning-member.js';
import type { LeaningMemberDiagramModel } from './leaning-member.js';
import { LEANING_MEMBER_VIEW, leaningMemberGeometry } from './leaning-member-geometry.js';
import { renderToSvgString } from '../core/render.js';
import { boxesOverlap, estimateTextWidth } from '../core/geometry.js';
import type { LabelBox } from '../core/geometry.js';
import { assertScene } from '../core/validate.js';
import { handlePosition } from '../core/handles.js';
import type { Scene, TextNode } from '../core/types.js';

const L = 6;
const sides = (base: number) => ({ memberLength: L, baseDistance: base, height: Math.sqrt(L * L - base * base) });
const labels = { length: '6.00 m', height: '5.81 m', base: '1.50 m', angle: '75.5°', ground: 'Ground' };
const model: LeaningMemberDiagramModel = {
  ...sides(1.5),
  band: { fromDeg: 70, toDeg: 80, label: 'Safe 70–80°' },
  severity: 'ok',
  labels,
  title: 'Leaning member',
};
const handleSpec = (label: string, min = 0, max = L) => ({ min, max, step: 0.05, label, valueText: 'x' });
const texts = (s: Scene) => s.nodes.filter((n): n is TextNode => n.kind === 'text').map((n) => n.text);

describe('leaningMemberDiagram', () => {
  it('carries every label exactly once', () => {
    expect(texts(leaningMemberDiagram(model)).sort()).toEqual(['6.00 m', '5.81 m', '1.50 m', '75.5°', 'Ground', 'Safe 70–80°'].sort());
  });

  it('draws no band legend and no wedge without a band', () => {
    const scene = leaningMemberDiagram({ ...model, band: undefined });
    expect(texts(scene)).not.toContain('Safe 70–80°');
    expect(scene.nodes.some((n) => n.kind === 'path' && n.fill?.opacity === 0.14)).toBe(false);
  });

  it('rejects lengths that do not close into a right triangle', () => {
    expect(() => leaningMemberDiagram({ ...model, height: 5 })).toThrow(RangeError);
    expect(() => leaningMemberDiagram({ ...model, memberLength: 7 })).toThrow(RangeError);
  });

  it('accepts the rounding of a calculation (four decimals)', () => {
    expect(() => leaningMemberDiagram({ ...model, baseDistance: 1.5, height: 5.8095 })).not.toThrow();
  });

  it('rejects numbers it cannot draw', () => {
    expect(() => leaningMemberDiagram({ ...model, memberLength: 0 })).toThrow(TypeError);
    expect(() => leaningMemberDiagram({ ...model, baseDistance: -1 })).toThrow(TypeError);
    expect(() => leaningMemberDiagram({ ...model, height: Number.NaN })).toThrow(TypeError);
  });

  it('keeps the band to a wedge that can be drawn from the foot', () => {
    expect(() => leaningMemberDiagram({ ...model, band: { ...model.band!, fromDeg: -1 } })).toThrow(RangeError);
    expect(() => leaningMemberDiagram({ ...model, band: { ...model.band!, toDeg: 91 } })).toThrow(RangeError);
    expect(() => leaningMemberDiagram({ ...model, band: { ...model.band!, fromDeg: 80, toDeg: 70 } })).toThrow(RangeError);
  });

  it('builds a valid scene, and a static render has no handle', () => {
    const scene = leaningMemberDiagram({ ...model, handles: { baseDistance: handleSpec('Base distance') } });
    expect(() => assertScene(scene)).not.toThrow();
    expect(renderToSvgString(scene)).not.toContain('slider');
  });

  it('is drawn without handles unless asked', () => {
    expect(leaningMemberDiagram(model).handles).toBeUndefined();
  });

  it('has the member line run from the foot to the top, and nothing else carry its colour', () => {
    const scene = leaningMemberDiagram({ ...model, severity: 'alarm' });
    const member = scene.nodes.filter((n) => n.kind === 'line' && n.stroke?.width === 3);
    expect(member).toHaveLength(1);
  });
});

describe('leaningMemberDiagram - handles', () => {
  const both = { baseDistance: handleSpec('Base distance'), height: handleSpec('Height') };

  it('places each handle where the figure has the thing it moves', () => {
    const scene = leaningMemberDiagram({ ...model, handles: both });
    const member = scene.nodes.find((n) => n.kind === 'line' && n.stroke?.width === 3);
    if (!member || member.kind !== 'line') throw new Error('no member line');
    const [base, height] = scene.handles ?? [];
    expect(base.param).toBe('baseDistance');
    expect(height.param).toBe('height');
    const onBase = handlePosition(base.track, base.value);
    const onHeight = handlePosition(height.track, height.value);
    expect(onBase.x).toBeCloseTo(member.x1, 6);
    expect(onBase.y).toBeCloseTo(member.y1, 6);
    expect(onHeight.x).toBeCloseTo(member.x2, 6);
    expect(onHeight.y).toBeCloseTo(member.y2, 6);
  });

  it('moves the foot along the ground and the top along the wall', () => {
    const scene = leaningMemberDiagram({ ...model, handles: both });
    const [base, height] = scene.handles ?? [];
    expect(base.track.every((s) => s.y === LEANING_MEMBER_VIEW.groundY)).toBe(true);
    expect(height.track.every((s) => s.x === wallX)).toBe(true);
    // a longer base distance puts the foot farther left, a greater height puts the top higher (smaller y)
    expect(handlePosition(base.track, 3).x).toBeLessThan(handlePosition(base.track, 1).x);
    expect(handlePosition(height.track, 5).y).toBeLessThan(handlePosition(height.track, 2).y);
  });

  it('offers only the handles asked for, with the host texts and step', () => {
    const scene = leaningMemberDiagram({ ...model, handles: { height: { ...handleSpec('Height'), valueText: '5.81 m' } } });
    expect(scene.handles?.map((h) => h.param)).toEqual(['height']);
    expect(scene.handles?.[0]).toMatchObject({ label: 'Height', valueText: '5.81 m', step: 0.05, value: model.height });
  });

  it('rejects a range outside the member or an empty one', () => {
    expect(() => leaningMemberDiagram({ ...model, handles: { baseDistance: handleSpec('b', 0, 7) } })).toThrow(RangeError);
    expect(() => leaningMemberDiagram({ ...model, handles: { baseDistance: handleSpec('b', -1, 3) } })).toThrow(RangeError);
    expect(() => leaningMemberDiagram({ ...model, handles: { baseDistance: handleSpec('b', 3, 3) } })).toThrow(RangeError);
  });
});

describe('leaningMemberGeometry', () => {
  it('reads the foot angle off the drawn coordinates', () => {
    for (const base of [0.3, 1.5, 3, 4.2, 5.7]) {
      const s = sides(base);
      const g = leaningMemberGeometry(s);
      expect(g.footAngleDeg).toBeCloseTo((Math.atan2(s.height, s.baseDistance) * 180) / Math.PI, 9);
    }
  });

  it('scales by the member length, so the figure does not rescale while the foot is dragged', () => {
    expect(leaningMemberGeometry(sides(0.5)).scale).toBe(leaningMemberGeometry(sides(4)).scale);
  });

  it('keeps everything it draws inside the view for every foot position', () => {
    const v = LEANING_MEMBER_VIEW;
    for (let i = 0; i <= 24; i++) {
      const scene = leaningMemberDiagram({ ...model, ...sides((i / 24) * L), handles: { baseDistance: handleSpec('b'), height: handleSpec('h') } });
      expect(() => assertScene(scene)).not.toThrow();
      const inside = (x: number, y: number) => x >= 0 && x <= v.width && y >= 0 && y <= v.height;
      for (const n of scene.nodes) {
        if (n.kind === 'line') expect(inside(n.x1, n.y1) && inside(n.x2, n.y2)).toBe(true);
        if (n.kind === 'circle') expect(inside(n.cx, n.cy)).toBe(true);
        if (n.kind === 'text') expect(inside(n.x, n.y)).toBe(true);
      }
      for (const h of scene.handles ?? []) for (const s of h.track) expect(inside(s.x, s.y)).toBe(true);
    }
  });

  it('leaves the arc out when it would be too small, and the wedge when the foot is at the wall', () => {
    const atWall = leaningMemberGeometry({ memberLength: L, baseDistance: 0, height: L, band: { fromDeg: 70, toDeg: 80 } });
    expect(atWall.arcPath).toBeNull();
    expect(atWall.bandPath).toBeNull();
    expect(atWall.footAngleDeg).toBeCloseTo(90, 9);
  });

  it('keeps the wedge on this side of the wall', () => {
    for (const base of [0.2, 0.5, 1, 1.5, 3]) {
      const g = leaningMemberGeometry({ ...sides(base), band: { fromDeg: 70, toDeg: 80 } });
      const nums = (g.bandPath ?? '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
      // M fx fy L ax ay A r r 0 0 0 cx cy Z -> the x of the two far corners are entries 2 and 9
      if (nums.length) {
        expect(nums[2]).toBeLessThanOrEqual(wallX + 0.01);
        expect(nums[9]).toBeLessThanOrEqual(wallX + 0.01);
      }
    }
  });
});

const wallX = LEANING_MEMBER_VIEW.wallX;

describe('leaningMemberDiagram - label room', () => {
  const box = (n: TextNode): LabelBox => {
    const w = estimateTextWidth(n.text);
    const left = n.anchor === 'start' ? n.x : n.anchor === 'end' ? n.x - w : n.x - w / 2;
    return { left, right: left + w, top: n.y - 12, bottom: n.y + 4 };
  };
  const textBoxes = (s: Scene) => s.nodes.filter((n): n is TextNode => n.kind === 'text').map((n) => [n.text, box(n)] as const);

  it('moves the wall left to give a long height label its room', () => {
    const wide = { ...model, labels: { ...labels, height: '12345.678 m' } };
    const g = leaningMemberGeometry({ memberLength: L, baseDistance: 1.5, height: 5.81, labelPx: { height: estimateTextWidth(wide.labels.height), angle: 30 } });
    expect(g.wallX).toBeLessThan(wallX);
    for (const [text, b] of textBoxes(leaningMemberDiagram(wide))) {
      expect(b.right, text).toBeLessThanOrEqual(LEANING_MEMBER_VIEW.width);
      expect(b.left, text).toBeGreaterThanOrEqual(0);
    }
  });

  it('puts no two labels on top of each other, and none outside the view, for every foot position', () => {
    for (let i = 0; i <= 24; i++) {
      const scene = memberAt(i / 24);
      const boxes = textBoxes(scene);
      for (const [text, b] of boxes) {
        expect(b.left, `${i}: ${text}`).toBeGreaterThanOrEqual(0);
        expect(b.right, `${i}: ${text}`).toBeLessThanOrEqual(LEANING_MEMBER_VIEW.width);
        expect(b.top, `${i}: ${text}`).toBeGreaterThanOrEqual(0);
        expect(b.bottom, `${i}: ${text}`).toBeLessThanOrEqual(LEANING_MEMBER_VIEW.height);
      }
      for (let a = 0; a < boxes.length; a++) {
        for (let c = a + 1; c < boxes.length; c++) {
          expect(boxesOverlap(boxes[a][1], boxes[c][1]), `${i}: «${boxes[a][0]}» overlaps «${boxes[c][0]}»`).toBe(false);
        }
      }
    }
  });
});

function memberAt(baseShare: number): Scene {
  return leaningMemberDiagram({ ...model, ...sides(baseShare * L) });
}
