import { estimateTextWidth } from '../core/geometry.js';
import type { Point } from '../core/geometry.js';
import type { Handle, HandleSpec } from '../core/handles.js';
import type { Paint, Scene, SceneNode } from '../core/types.js';
import type { Severity } from './angle.js';
import { finite } from './model-checks.js';
import { POSTURE_ANGLE_LIMITS, POSTURE_JOINTS, POSTURE_SEGMENTS, POSTURE_VIEW, postureGeometry, postureTrack } from './posture-geometry.js';
import type { PostureAngles, PostureJoint } from './posture-geometry.js';

/**
 * A working posture seen from the side: legs, trunk, neck and head, and one arm down to the hand,
 * each at the joint angle the caller passes. The drawing does not score the posture - a colour per
 * joint and the text beside it come from the caller's assessment. Twisting and bending sideways
 * cannot be seen from the side and are not drawn.
 */
export interface PostureDiagramModel extends PostureAngles {
  /** Verdict colour of the segment each joint turns; a joint without one is drawn neutral. */
  severity?: Partial<Record<PostureJoint, Severity>>;
  /** Pre-formatted text per joint, shown as given in the legend under the figure. */
  labels: Readonly<Record<PostureJoint, string>>;
  title?: string;
  /** Handles that turn a joint, each within `POSTURE_ANGLE_LIMITS`. `param` is the joint's key. */
  handles?: Partial<Record<PostureJoint, HandleSpec>>;
}

/** Wider than the arm with its halo, so the trunk and its colour stay visible behind a hanging arm. */
const TRUNK_WIDTH = 16;
const UPPER_ARM_WIDTH = 6;
const ARM_HALO = 1.5;
const LEGEND_ROW = 18;
const LEGEND_SWATCH = 10;
const LEGEND_TEXT_X = 16;
const LEGEND_PAD = 10;

export function postureDiagram(m: PostureDiagramModel): Scene {
  for (const j of POSTURE_JOINTS) {
    finite(m[j], `postureDiagram ${j}`);
    const limit = POSTURE_ANGLE_LIMITS[j];
    if (m[j] < limit.min || m[j] > limit.max) {
      throw new RangeError(`u-scene: postureDiagram ${j} must lie inside [${limit.min}, ${limit.max}] degrees`);
    }
    const spec = m.handles?.[j];
    if (!spec) continue;
    finite(spec.min, `postureDiagram handles.${j}.min`);
    finite(spec.max, `postureDiagram handles.${j}.max`);
    if (!(spec.min < spec.max)) throw new RangeError(`u-scene: postureDiagram handles.${j} needs min < max`);
    if (spec.min < limit.min || spec.max > limit.max) {
      throw new RangeError(`u-scene: postureDiagram handles.${j} must lie inside [${limit.min}, ${limit.max}] degrees`);
    }
  }
  const v = POSTURE_VIEW;
  const s = POSTURE_SEGMENTS;
  const g = postureGeometry(m);
  const paintOf = (j: PostureJoint): Paint => m.severity?.[j] ?? 'ink';
  const limb = (a: Point, b: Point, j: PostureJoint, width: number): SceneNode =>
    ({ kind: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: { paint: paintOf(j), width, linecap: 'round' } });

  const nodes: SceneNode[] = [
    { kind: 'line', x1: v.pad, y1: v.groundY + 3, x2: v.width - v.pad, y2: v.groundY + 3, stroke: { paint: 'line', width: 1.5 } },
    limb(g.ankle, g.toe, 'kneeDeg', 5),
    limb(g.ankle, g.knee, 'kneeDeg', 7),
    limb(g.knee, g.hip, 'kneeDeg', 7),
    limb(g.hip, g.shoulder, 'trunkDeg', TRUNK_WIDTH),
    limb(g.shoulder, g.head, 'neckDeg', 5),
    { kind: 'circle', cx: g.head.x, cy: g.head.y, r: s.headRadius, fill: { paint: 'paper' }, stroke: { paint: paintOf('neckDeg'), width: 3 } },
  ];
  // The arm hangs in front of the trunk when the person stands, so a paper halo keeps the two apart.
  const arm: [Point, Point, PostureJoint, number][] = [
    [g.shoulder, g.elbow, 'upperArmDeg', UPPER_ARM_WIDTH],
    [g.elbow, g.wrist, 'lowerArmDeg', 5],
    [g.wrist, g.fingertip, 'wristDeg', 4],
  ];
  for (const [a, b, , width] of arm) {
    nodes.push({ kind: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: { paint: 'paper', width: width + 2 * ARM_HALO, linecap: 'round' } });
  }
  for (const [a, b, j, width] of arm) nodes.push(limb(a, b, j, width));
  for (const p of [g.knee, g.hip, g.shoulder, g.elbow, g.wrist]) {
    nodes.push({ kind: 'circle', cx: p.x, cy: p.y, r: 2.5, fill: { paint: 'paper' }, stroke: { paint: 'muted', width: 1 } });
  }

  // Two columns when every label fits half the width, one otherwise.
  const half = (v.width - 2 * LEGEND_PAD) / 2;
  const columns = POSTURE_JOINTS.every((j) => LEGEND_TEXT_X + estimateTextWidth(m.labels[j]) <= half - 4) ? 2 : 1;
  const rows = Math.ceil(POSTURE_JOINTS.length / columns);
  const top = g.bottom + 16;
  POSTURE_JOINTS.forEach((j, i) => {
    const x = LEGEND_PAD + Math.floor(i / rows) * half;
    const y = top + (i % rows) * LEGEND_ROW;
    nodes.push(
      { kind: 'line', x1: x, y1: y - 4, x2: x + LEGEND_SWATCH, y2: y - 4, stroke: { paint: paintOf(j), width: 4, linecap: 'round' } },
      { kind: 'text', x: x + LEGEND_TEXT_X, y, text: m.labels[j], anchor: 'start', paint: 'ink-strong' },
    );
  });

  const handles: Handle[] = [];
  for (const j of POSTURE_JOINTS) {
    const spec = m.handles?.[j];
    if (!spec) continue;
    handles.push({
      id: j, param: j, value: m[j], track: postureTrack(m, j, [spec.min, spec.max]),
      ...(spec.step !== undefined ? { step: spec.step } : {}), label: spec.label, valueText: spec.valueText,
    });
  }

  return {
    width: v.width, height: top + (rows - 1) * LEGEND_ROW + LEGEND_PAD, maxWidth: '26rem',
    ...(m.title ? { title: m.title } : {}), nodes, ...(handles.length ? { handles } : {}),
  };
}
