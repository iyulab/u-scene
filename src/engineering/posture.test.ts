import { describe, it, expect } from 'vitest';
import { postureDiagram } from './posture.js';
import type { PostureDiagramModel } from './posture.js';
import { POSTURE_ANGLE_LIMITS, POSTURE_HANDLE_POINT, POSTURE_JOINTS, POSTURE_SEGMENTS, POSTURE_VIEW, isDrawablePosture, postureGeometry } from './posture-geometry.js';
import type { PostureAngles } from './posture-geometry.js';
import { handlePosition } from '../core/handles.js';
import { assertScene } from '../core/validate.js';
import { renderToSvgString } from '../core/render.js';
import type { LineNode, Scene, TextNode } from '../core/types.js';

const upright: PostureAngles = { trunkDeg: 0, neckDeg: 0, kneeDeg: 0, upperArmDeg: 0, lowerArmDeg: 0, wristDeg: 0 };
const labels = { trunkDeg: 'Trunk 40°', neckDeg: 'Neck 10°', kneeDeg: 'Knee 20°', upperArmDeg: 'Upper arm 60°', lowerArmDeg: 'Lower arm 30°', wristDeg: 'Wrist 5°' };
const model: PostureDiagramModel = { trunkDeg: 40, neckDeg: 10, kneeDeg: 20, upperArmDeg: 60, lowerArmDeg: 30, wristDeg: 5, labels, title: 'Posture' };
const texts = (s: Scene) => s.nodes.filter((n): n is TextNode => n.kind === 'text');
const lines = (s: Scene, paint: string) => s.nodes.filter((n): n is LineNode => n.kind === 'line' && n.stroke?.paint === paint);

/** Every combination of the ends, the middle and zero of each joint's range. */
function* postures(): Generator<PostureAngles> {
  const stops = POSTURE_JOINTS.map((j) => [...new Set([POSTURE_ANGLE_LIMITS[j].min, 0, 45, POSTURE_ANGLE_LIMITS[j].max])]);
  const walk = function* (i: number, a: PostureAngles): Generator<PostureAngles> {
    if (i === POSTURE_JOINTS.length) { yield a; return; }
    for (const v of stops[i]) yield* walk(i + 1, { ...a, [POSTURE_JOINTS[i]]: v });
  };
  yield* walk(0, upright);
}

describe('postureGeometry', () => {
  it('stands upright with the arms hanging at zero', () => {
    const g = postureGeometry(upright);
    for (const p of [g.knee, g.hip, g.shoulder, g.head, g.elbow, g.wrist, g.fingertip]) expect(p.x).toBeCloseTo(POSTURE_VIEW.hipX, 9);
    expect(g.head.y).toBeLessThan(g.shoulder.y);
    expect(g.fingertip.y).toBeGreaterThan(g.hip.y);
    expect(g.fingertip.y).toBeLessThan(POSTURE_VIEW.groundY);
  });

  it('bends each joint forward for a positive angle', () => {
    expect(postureGeometry({ ...upright, trunkDeg: 30 }).shoulder.x).toBeGreaterThan(POSTURE_VIEW.hipX);
    expect(postureGeometry({ ...upright, trunkDeg: -30 }).shoulder.x).toBeLessThan(POSTURE_VIEW.hipX);
    expect(postureGeometry({ ...upright, neckDeg: 30 }).head.x).toBeGreaterThan(POSTURE_VIEW.hipX);
    expect(postureGeometry({ ...upright, kneeDeg: 60 }).knee.x).toBeGreaterThan(POSTURE_VIEW.hipX);
    expect(postureGeometry({ ...upright, upperArmDeg: 45 }).elbow.x).toBeGreaterThan(POSTURE_VIEW.hipX);
    expect(postureGeometry({ ...upright, lowerArmDeg: 90 }).wrist.x).toBeGreaterThan(POSTURE_VIEW.hipX);
  });

  it('measures the arm and the neck from the trunk, and the elbow from a straight arm', () => {
    const g = postureGeometry({ ...upright, trunkDeg: 90, upperArmDeg: 90 });
    // Trunk level, arm at 90 degrees to it: the arm hangs straight down.
    expect(g.elbow.x).toBeCloseTo(g.shoulder.x, 9);
    expect(g.elbow.y).toBeCloseTo(g.shoulder.y + POSTURE_SEGMENTS.upperArm, 9);
    const level = postureGeometry({ ...upright, lowerArmDeg: 90 });
    expect(level.wrist.y).toBeCloseTo(level.elbow.y, 9);
    expect(postureGeometry({ ...upright, lowerArmDeg: 90, wristDeg: 45 }).fingertip.y).toBeGreaterThan(level.fingertip.y);
  });

  it('keeps the hip above the ankle and lowers it as the knee bends', () => {
    const g = postureGeometry({ ...upright, kneeDeg: 90 });
    expect(g.hip.x).toBeCloseTo(g.ankle.x, 9);
    expect(g.hip.y).toBeGreaterThan(postureGeometry(upright).hip.y);
  });

  it('stays inside the view for every posture it accepts', () => {
    for (const a of postures()) {
      const g = postureGeometry(a);
      const xs = [g.knee.x, g.shoulder.x, g.head.x - POSTURE_SEGMENTS.headRadius, g.head.x + POSTURE_SEGMENTS.headRadius, g.elbow.x, g.wrist.x, g.fingertip.x];
      const ys = [g.head.y - POSTURE_SEGMENTS.headRadius, g.elbow.y, g.wrist.y, g.fingertip.y];
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...xs)).toBeLessThanOrEqual(POSTURE_VIEW.width);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...ys)).toBeLessThanOrEqual(g.bottom);
    }
  });
});

describe('postureDiagram', () => {
  it('carries every label exactly once and builds a valid scene', () => {
    const scene = postureDiagram(model);
    expect(texts(scene).map((t) => t.text).sort()).toEqual(Object.values(labels).sort());
    expect(() => assertScene(scene)).not.toThrow();
  });

  it('colours the segment a joint turns and its legend mark, and nothing else', () => {
    expect(lines(postureDiagram(model), 'warn')).toHaveLength(0);
    const scene = postureDiagram({ ...model, severity: { trunkDeg: 'warn' } });
    const g = postureGeometry(model);
    const marked = lines(scene, 'warn');
    expect(marked).toHaveLength(2);
    expect(marked[0]).toMatchObject({ x1: g.hip.x, y1: g.hip.y, x2: g.shoulder.x, y2: g.shoulder.y });
  });

  it('keeps the trunk visible behind an arm hanging in front of it', () => {
    const scene = postureDiagram({ ...upright, labels, severity: { trunkDeg: 'warn' } });
    const trunk = lines(scene, 'warn')[0].stroke!.width;
    const halo = Math.max(...lines(scene, 'paper').map((n) => n.stroke!.width));
    expect(trunk - halo).toBeGreaterThanOrEqual(6);
  });

  it('puts the legend in one column when a label needs more than half the width', () => {
    const columns = (s: Scene) => new Set(texts(s).map((t) => t.x)).size;
    expect(columns(postureDiagram(model))).toBe(2);
    expect(columns(postureDiagram({ ...model, labels: { ...labels, wristDeg: 'A rather long name for the wrist 5°' } }))).toBe(1);
  });

  it('grows downward, at the same scale, when a hand passes below the floor', () => {
    const low: PostureDiagramModel = { ...model, trunkDeg: 100, upperArmDeg: 100, lowerArmDeg: 0, wristDeg: 0, kneeDeg: 90 };
    const scene = postureDiagram(low);
    expect(scene.width).toBe(postureDiagram(model).width);
    expect(scene.height).toBeGreaterThan(postureDiagram(model).height);
  });

  it('rejects angles it cannot draw, and agrees with isDrawablePosture', () => {
    for (const j of POSTURE_JOINTS) {
      const { min, max } = POSTURE_ANGLE_LIMITS[j];
      for (const [value, ok] of [[min, true], [max, true], [min - 0.1, false], [max + 0.1, false]] as const) {
        const m = { ...model, [j]: value };
        expect(isDrawablePosture(m)).toBe(ok);
        if (ok) expect(() => postureDiagram(m)).not.toThrow();
        else expect(() => postureDiagram(m)).toThrow(RangeError);
      }
      expect(isDrawablePosture({ ...model, [j]: Number.NaN })).toBe(false);
      expect(() => postureDiagram({ ...model, [j]: Number.NaN })).toThrow(TypeError);
    }
  });

  it('puts each handle on the end of the segment it turns, at any angle of its range', () => {
    const handles = Object.fromEntries(POSTURE_JOINTS.map((j) => [j, { ...POSTURE_ANGLE_LIMITS[j], step: 1, label: j, valueText: 'x' }]));
    const scene = postureDiagram({ ...model, handles });
    expect(scene.handles?.map((h) => h.param)).toEqual([...POSTURE_JOINTS]);
    expect(renderToSvgString(scene)).not.toContain('slider');
    for (const h of scene.handles ?? []) {
      const j = h.param as keyof PostureAngles;
      for (const value of [POSTURE_ANGLE_LIMITS[j].min, model[j], 37, POSTURE_ANGLE_LIMITS[j].max]) {
        const at = handlePosition(h.track, value);
        const p = postureGeometry({ ...model, [j]: value })[POSTURE_HANDLE_POINT[j]];
        expect(Math.hypot(at.x - p.x, at.y - p.y)).toBeLessThan(0.2);
      }
    }
  });

  it('rejects a handle range that is empty or leaves the drawable angles', () => {
    const handle = (min: number, max: number) => ({ ...model, handles: { trunkDeg: { min, max, label: 'Trunk', valueText: 'x' } } });
    expect(() => postureDiagram(handle(10, 10))).toThrow(RangeError);
    expect(() => postureDiagram(handle(-90, 90))).toThrow(RangeError);
    expect(() => postureDiagram(handle(Number.NaN, 90))).toThrow(TypeError);
  });
});
