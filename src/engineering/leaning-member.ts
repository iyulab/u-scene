import { estimateTextWidth } from '../core/geometry.js';
import type { Handle, HandleSpec } from '../core/handles.js';
import type { Scene, SceneNode } from '../core/types.js';
import { rayPaint } from './angle.js';
import type { Severity } from './angle.js';
import { LEANING_MEMBER_CLOSURE_TOLERANCE, LEANING_MEMBER_VIEW, leaningMemberGeometry } from './leaning-member-geometry.js';
import { linearDimensionNodes } from './linear-dimension.js';
import { finite, nonNegative, positive } from './model-checks.js';

/** The member's handle requests: the foot slides along the ground (`baseDistance`) or the top along the wall (`height`). */
export interface LeaningMemberHandleSpecs {
  baseDistance?: HandleSpec;
  height?: HandleSpec;
}

/**
 * A straight member (a prop, a brace, a ramp) leaning on a vertical wall, seen from the side. The three lengths come from the caller's
 * calculation (the drawing neither solves the triangle nor picks a side); they must close into a
 * right triangle, or the drawing would show a member the numbers do not describe.
 */
export interface LeaningMemberDiagramModel {
  /** The member (the slanted side). Same unit as the other two. */
  memberLength: number;
  /** Foot to wall along the ground. */
  baseDistance: number;
  /** Ground to the top of the member along the wall. */
  height: number;
  /** A range of foot angles drawn as a wedge from the foot (degrees above the ground, 0 <= from < to <= 90). */
  band?: { fromDeg: number; toDeg: number; label: string; severity?: Severity };
  /** Verdict colour of the member. */
  severity?: Severity;
  /** Pre-formatted text shown as given. */
  labels: { length: string; height: string; base: string; angle: string; ground?: string };
  title?: string;
  /**
   * Handles on the inputs that fix the figure. With the member length given the foot (`baseDistance`)
   * and the top (`height`) each move along their own line; a range must lie inside `[0, memberLength]`.
   */
  handles?: LeaningMemberHandleSpecs;
}

const GROUND_LABEL_GAP = 16;

function checkRange(spec: HandleSpec, length: number, at: string): readonly [number, number] {
  finite(spec.min, `leaningMemberDiagram ${at}.min`);
  finite(spec.max, `leaningMemberDiagram ${at}.max`);
  if (!(spec.min < spec.max)) throw new RangeError(`u-scene: leaningMemberDiagram ${at} needs min < max`);
  if (spec.min < 0 || spec.max > length * (1 + LEANING_MEMBER_CLOSURE_TOLERANCE)) {
    throw new RangeError(`u-scene: leaningMemberDiagram ${at} must lie inside [0, memberLength]`);
  }
  return [spec.min, spec.max];
}

export function leaningMemberDiagram(m: LeaningMemberDiagramModel): Scene {
  positive(m.memberLength, 'leaningMemberDiagram memberLength');
  nonNegative(m.baseDistance, 'leaningMemberDiagram baseDistance');
  nonNegative(m.height, 'leaningMemberDiagram height');
  const hypotenuse = Math.hypot(m.baseDistance, m.height);
  if (Math.abs(hypotenuse - m.memberLength) > LEANING_MEMBER_CLOSURE_TOLERANCE * m.memberLength) {
    throw new RangeError('u-scene: leaningMemberDiagram memberLength must be the hypotenuse of baseDistance and height');
  }
  if (m.band) {
    finite(m.band.fromDeg, 'leaningMemberDiagram band.fromDeg');
    finite(m.band.toDeg, 'leaningMemberDiagram band.toDeg');
    if (!(m.band.fromDeg >= 0 && m.band.fromDeg < m.band.toDeg && m.band.toDeg <= 90)) {
      throw new RangeError('u-scene: leaningMemberDiagram band needs 0 <= fromDeg < toDeg <= 90');
    }
  }
  const handleRanges = {
    ...(m.handles?.baseDistance ? { baseDistance: checkRange(m.handles.baseDistance, m.memberLength, 'handles.baseDistance') } : {}),
    ...(m.handles?.height ? { height: checkRange(m.handles.height, m.memberLength, 'handles.height') } : {}),
  };
  const v = LEANING_MEMBER_VIEW;
  const g = leaningMemberGeometry({
    memberLength: m.memberLength, baseDistance: m.baseDistance, height: m.height,
    ...(m.band ? { band: { fromDeg: m.band.fromDeg, toDeg: m.band.toDeg } } : {}),
    labelPx: { height: estimateTextWidth(m.labels.height), angle: estimateTextWidth(m.labels.angle) },
    handleRanges,
  }, v);

  const bandPaint = m.band?.severity ?? 'ok';
  const nodes: SceneNode[] = [];
  if (g.bandPath) nodes.push({ kind: 'path', d: g.bandPath, fill: { paint: bandPaint, opacity: 0.14 }, stroke: { paint: bandPaint, width: 1, opacity: 0.35 } });
  nodes.push(
    { kind: 'line', x1: v.leftPad, y1: v.groundY, x2: g.wallX + 12, y2: v.groundY, stroke: { paint: 'line', width: 1.5 } },
    { kind: 'line', x1: g.wallX, y1: v.groundY, x2: g.wallX, y2: g.wallTopY, stroke: { paint: 'line', width: 1.5 } },
    { kind: 'line', x1: g.foot.x, y1: g.foot.y, x2: g.top.x, y2: g.top.y, stroke: { paint: rayPaint({ severity: m.severity }), width: 3, linecap: 'round' } },
  );
  if (g.arcPath) nodes.push({ kind: 'path', d: g.arcPath, stroke: { paint: 'muted', width: 1.25 } });
  nodes.push(
    { kind: 'circle', cx: g.foot.x, cy: g.foot.y, r: 3, fill: { paint: 'muted' } },
    { kind: 'text', ...g.angleLabel, text: m.labels.angle, paint: 'ink-strong', weight: 700 },
    { kind: 'text', ...g.lengthLabel, text: m.labels.length, paint: 'ink-strong' },
  );
  if (m.labels.ground) nodes.push({ kind: 'text', x: v.leftPad, y: v.groundY + GROUND_LABEL_GAP, text: m.labels.ground, anchor: 'start', paint: 'muted', weight: 500 });
  if (m.band) {
    nodes.push(
      { kind: 'rect', x: v.leftPad, y: 8, width: 10, height: 10, fill: { paint: bandPaint, opacity: 0.35 }, stroke: { paint: bandPaint, width: 1 } },
      { kind: 'text', x: v.leftPad + 16, y: 17, text: m.band.label, anchor: 'start', paint: bandPaint },
    );
  }
  // The ground span carries its label under the line, the wall span beside it (anchored away from the drawing).
  if (g.basePx >= 24) nodes.push(...linearDimensionNodes({ from: g.foot, to: g.corner, offset: -16, label: m.labels.base }));
  else nodes.push({ kind: 'text', x: g.corner.x, y: v.groundY + 22, text: m.labels.base, anchor: 'middle', paint: 'ink-strong' });
  if (g.heightPx >= 24) {
    nodes.push(...linearDimensionNodes({ from: g.corner, to: g.top, offset: -12, label: '' }).filter((n) => !(n.kind === 'text' && n.text === '')));
  }
  nodes.push({ kind: 'text', x: g.wallX + 22, y: (g.corner.y + g.top.y) / 2 + 4, text: m.labels.height, anchor: 'start', paint: 'ink-strong' });

  const handles: Handle[] = [];
  const add = (id: 'baseDistance' | 'height', value: number) => {
    const spec = m.handles?.[id];
    const track = g.handleTracks[id];
    if (!spec || !track) return;
    handles.push({ id, param: id, value, track, ...(spec.step !== undefined ? { step: spec.step } : {}), label: spec.label, valueText: spec.valueText });
  };
  add('baseDistance', m.baseDistance);
  add('height', m.height);

  return { width: v.width, height: v.height, maxWidth: '28rem', ...(m.title ? { title: m.title } : {}), nodes, ...(handles.length ? { handles } : {}) };
}
