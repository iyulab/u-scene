import type { Handle, HandleSpec } from '../core/handles.js';
import type { Scene, SceneNode } from '../core/types.js';
import { handleRange, positive } from './model-checks.js';
import { SCALLOP_SECTION_VIEW, scallopSectionGeometry } from './scallop-section-geometry.js';

/** The ridges a ball-nose cutter leaves between adjacent passes, in section across the feed. */
export interface ScallopSectionDiagramModel {
  /** Ball-nose radius. Same unit as the other lengths. */
  toolRadius: number;
  /** Distance between adjacent passes, at most twice the radius. */
  stepover: number;
  /** Ridge height, from the caller's calculation. */
  cuspHeight: number;
  /** Pre-formatted text shown as given. `verticalScale` gets the whole stretch factor the drawing chose. */
  labels: { cuspHeight: string; stepover: string; toolRadius: string; verticalScale: (factor: number) => string };
  title?: string;
  /**
   * The largest stepover the drawing area stands for. Required with `handles`: the figure keeps one horizontal scale
   * while the stepover is dragged (the vertical stretch still follows the ridge).
   */
  frameStepover?: number;
  /** A handle at the right end of the stepover dimension. The range must lie inside the frame and twice the radius. */
  handles?: { stepover?: HandleSpec };
}

const TICK = 5;

export function scallopSectionDiagram(m: ScallopSectionDiagramModel): Scene {
  positive(m.toolRadius, 'scallopSectionDiagram toolRadius');
  positive(m.stepover, 'scallopSectionDiagram stepover');
  positive(m.cuspHeight, 'scallopSectionDiagram cuspHeight');
  const widest = 2 * m.toolRadius;
  if (m.stepover > widest * (1 + 1e-9)) throw new RangeError('u-scene: scallopSectionDiagram stepover must not exceed twice toolRadius');
  if (m.cuspHeight > m.toolRadius * (1 + 1e-9)) throw new RangeError('u-scene: scallopSectionDiagram cuspHeight must not exceed toolRadius');
  if (m.frameStepover != null) {
    positive(m.frameStepover, 'scallopSectionDiagram frameStepover');
    if (m.stepover > m.frameStepover) throw new RangeError('u-scene: scallopSectionDiagram stepover must fit inside frameStepover');
  }
  const spec = m.handles?.stepover;
  if (spec && m.frameStepover == null) throw new RangeError('u-scene: scallopSectionDiagram handles need frameStepover');
  const stepoverRange = spec && m.frameStepover != null
    ? handleRange(spec, Math.min(m.frameStepover, widest), 'scallopSectionDiagram handles.stepover')
    : undefined;

  const v = SCALLOP_SECTION_VIEW;
  const g = scallopSectionGeometry({
    toolRadius: m.toolRadius, stepover: m.stepover, cuspHeight: m.cuspHeight,
    ...(m.frameStepover != null ? { frameStepover: m.frameStepover } : {}),
    ...(stepoverRange ? { stepoverRange } : {}),
  });
  const dim = { paint: 'muted' as const, width: 1.1 };
  const [a, b] = g.passX;
  const nodes: SceneNode[] = [
    { kind: 'path', d: g.bodyPath, fill: { paint: 'primary', opacity: 0.12 } },
    { kind: 'path', d: g.surfacePath, stroke: { paint: 'ink-strong', width: 1.75, linejoin: 'round' } },
    ...g.passX.map((x): SceneNode => ({ kind: 'line', x1: x, y1: v.padTop - 16, x2: x, y2: g.valleyY, stroke: { paint: 'line', width: 1, dash: [3, 3] } })),
    { kind: 'line', x1: g.left, y1: g.valleyY, x2: g.right, y2: g.valleyY, stroke: { paint: 'line', width: 1, dash: [4, 3] } },
    { kind: 'line', x1: g.ridgeX, y1: g.ridgeY, x2: g.ridgeX, y2: g.valleyY, stroke: dim },
    { kind: 'line', x1: g.ridgeX - TICK, y1: g.ridgeY, x2: g.ridgeX + TICK, y2: g.ridgeY, stroke: dim },
    { kind: 'line', x1: g.ridgeX - TICK, y1: g.valleyY, x2: g.ridgeX + TICK, y2: g.valleyY, stroke: dim },
    { kind: 'text', x: g.ridgeX + 13, y: (g.ridgeY + g.valleyY) / 2 + 4, text: m.labels.cuspHeight, anchor: 'start', paint: 'ink-strong' },
    { kind: 'line', x1: a, y1: g.stepoverDimY, x2: b, y2: g.stepoverDimY, stroke: dim },
    { kind: 'line', x1: a, y1: g.stepoverDimY - TICK, x2: a, y2: g.stepoverDimY + TICK, stroke: dim },
    { kind: 'line', x1: b, y1: g.stepoverDimY - TICK, x2: b, y2: g.stepoverDimY + TICK, stroke: dim },
    { kind: 'text', x: (a + b) / 2, y: g.stepoverDimY - 9, text: m.labels.stepover, anchor: 'middle', paint: 'ink-strong' },
    { kind: 'text', x: v.padX, y: v.padTop - 22, text: m.labels.toolRadius, anchor: 'start', paint: 'muted' },
  ];
  if (g.verticalFactor > 1) nodes.push({ kind: 'text', x: v.width - v.padX, y: v.padTop - 22, text: m.labels.verticalScale(g.verticalFactor), anchor: 'end', paint: 'muted' });

  const handles: Handle[] = spec && g.stepoverTrack
    ? [{ id: 'stepover', param: 'stepover', value: m.stepover, track: g.stepoverTrack, ...(spec.step !== undefined ? { step: spec.step } : {}), label: spec.label, valueText: spec.valueText }]
    : [];
  return { width: v.width, height: v.height, maxWidth: '30rem', ...(m.title ? { title: m.title } : {}), nodes, ...(handles.length ? { handles } : {}) };
}
