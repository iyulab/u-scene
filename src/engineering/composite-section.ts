import { estimateTextWidth } from '../core/geometry.js';
import type { Handle, HandleSpec, HandleStop } from '../core/handles.js';
import type { Scene, SceneNode } from '../core/types.js';
import { finite, nonNegative, positive } from './model-checks.js';

/** A filled rectangle in section coordinates (any length unit; origin at the section's top-left, y down). */
export interface SectionRect { x: number; y: number; w: number; h: number; }
/** A filled circle in section coordinates. */
export interface SectionCircle { cx: number; cy: number; r: number; }

/**
 * A dimension callout: the segment it spans, the input it belongs to (`key`, also the key of its
 * label and of its handle) and its direction. The span runs from (x1, y1) to (x2, y2) in section
 * coordinates; its length is the value. A `centered` dimension is measured across the section's axis
 * (a web thickness, an inner width): its ends move apart together about the midpoint, so a handle on it
 * grows both ways; otherwise the start stays and the end moves.
 */
export interface SectionDimension {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  orientation: 'horizontal' | 'vertical';
  centered?: boolean;
}

/**
 * A section built from rectangles and circles (solids), with voids cut out of them, dimensioned by
 * callouts - an I-beam, a hollow tube, a T, a channel. The host decomposes the section (it knows
 * the shape and its inputs) and passes the primitives; the drawing only scales and places them.
 */
export interface CompositeSectionDiagramModel {
  /** Bounding box of the solids. */
  width: number;
  height: number;
  rects: readonly SectionRect[];
  circles: readonly SectionCircle[];
  holeRects?: readonly SectionRect[];
  holeCircles?: readonly SectionCircle[];
  dims: readonly SectionDimension[];
  /** Pre-formatted dimension texts by `SectionDimension.key`; a dimension without one is drawn without text. */
  labels: Readonly<Record<string, string>>;
  title?: string;
  /**
   * Handles by dimension key: the end of that callout is dragged to set the dimension (the value is
   * the span's length, in the section's unit).
   */
  handles?: Readonly<Record<string, HandleSpec>>;
  /**
   * The length the drawing area stands for. Without it the section fills the area (the scale follows
   * its own size). A host that offers handles passes the largest extent its dimensions can reach, so
   * the figure keeps one scale while a dimension changes under a dragging hand; it must be at least
   * the section's width and height.
   */
  frame?: number;
}

/** Side of the drawing area (px) and the room around it for the callouts (px). */
export const COMPOSITE_SECTION_BOX = 220;
const PAD = 46;
/** Distance of a callout from the section, its end ticks and the gap before its label (px). */
const DIM_OFFSET = 18;
const TICK = 4;
const LABEL_GAP = 8;

export interface CompositeSectionGeometry {
  scale: number;
  /** Section x and y to viewBox coordinates. */
  originX: number;
  originY: number;
  viewWidth: number;
  viewHeight: number;
  dims: {
    key: string;
    a: { x: number; y: number };
    b: { x: number; y: number };
    ticks: [[number, number, number, number], [number, number, number, number]];
    label: { x: number; y: number; anchor: 'start' | 'middle' | 'end' };
    value: number;
    track: HandleStop[] | null;
  }[];
}

const side = (d: SectionDimension, width: number, height: number): number =>
  d.orientation === 'horizontal' ? (d.y1 >= height / 2 ? 1 : -1) : (d.x1 >= width / 2 ? 1 : -1);

export function compositeSectionGeometry(m: CompositeSectionDiagramModel): CompositeSectionGeometry {
  const basis = m.frame ?? Math.max(m.width, m.height);
  const scale = COMPOSITE_SECTION_BOX / basis;
  const areaW = (m.frame ? basis : m.width) * scale;
  const areaH = (m.frame ? basis : m.height) * scale;

  // Vertical callouts carry their text beside the line (there is no rotated text), so the side that
  // holds them grows to fit the longest.
  let left = PAD;
  let right = PAD;
  for (const d of m.dims) {
    if (d.orientation !== 'vertical') continue;
    const need = DIM_OFFSET + LABEL_GAP + estimateTextWidth(m.labels[d.key] ?? '');
    if (side(d, m.width, m.height) < 0) left = Math.max(left, need); else right = Math.max(right, need);
  }
  const originX = left;
  const originY = PAD;
  const X = (v: number) => originX + v * scale;
  const Y = (v: number) => originY + v * scale;

  const dims = m.dims.map((d) => {
    const off = side(d, m.width, m.height) * DIM_OFFSET;
    const horizontal = d.orientation === 'horizontal';
    const dx = horizontal ? 0 : off;
    const dy = horizontal ? off : 0;
    const a = { x: X(d.x1) + dx, y: Y(d.y1) + dy };
    const b = { x: X(d.x2) + dx, y: Y(d.y2) + dy };
    const tick = (p: { x: number; y: number }): [number, number, number, number] =>
      horizontal ? [p.x, p.y - TICK, p.x, p.y + TICK] : [p.x - TICK, p.y, p.x + TICK, p.y];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const label = horizontal
      ? { x: mid.x, y: mid.y + (off < 0 ? -6 : 13), anchor: 'middle' as const }
      : off < 0
        ? { x: mid.x - 6, y: mid.y + 4, anchor: 'end' as const }
        : { x: mid.x + 6, y: mid.y + 4, anchor: 'start' as const };
    const value = horizontal ? Math.abs(d.x2 - d.x1) : Math.abs(d.y2 - d.y1);
    let track: HandleStop[] | null = null;
    const spec = m.handles?.[d.key];
    if (spec) {
      // The end of the callout at a value v: from the fixed start (or about the midpoint, centered) along the callout.
      const sign = horizontal ? Math.sign(d.x2 - d.x1) || 1 : Math.sign(d.y2 - d.y1) || 1;
      const at = (v: number) => {
        const run = (d.centered ? v / 2 : v) * scale * sign;
        const from = d.centered ? mid : a;
        return horizontal ? { x: from.x + run, y: from.y } : { x: from.x, y: from.y + run };
      };
      track = [spec.min, spec.max].map((v) => ({ value: v, ...at(v) }));
    }
    return { key: d.key, a, b, ticks: [tick(a), tick(b)] as CompositeSectionGeometry['dims'][number]['ticks'], label, value, track };
  });

  return { scale, originX, originY, viewWidth: left + areaW + right, viewHeight: PAD + areaH + PAD, dims };
}

export function compositeSectionDiagram(m: CompositeSectionDiagramModel): Scene {
  positive(m.width, 'compositeSectionDiagram width');
  positive(m.height, 'compositeSectionDiagram height');
  if (m.frame !== undefined) {
    positive(m.frame, 'compositeSectionDiagram frame');
    if (m.frame < Math.max(m.width, m.height)) throw new RangeError('u-scene: compositeSectionDiagram frame must be at least the section width and height');
  }
  m.rects.forEach((r, i) => { finite(r.x, `compositeSectionDiagram rects[${i}].x`); finite(r.y, `compositeSectionDiagram rects[${i}].y`); nonNegative(r.w, `compositeSectionDiagram rects[${i}].w`); nonNegative(r.h, `compositeSectionDiagram rects[${i}].h`); });
  m.circles.forEach((c, i) => { finite(c.cx, `compositeSectionDiagram circles[${i}].cx`); finite(c.cy, `compositeSectionDiagram circles[${i}].cy`); nonNegative(c.r, `compositeSectionDiagram circles[${i}].r`); });
  (m.holeRects ?? []).forEach((r, i) => { finite(r.x, `compositeSectionDiagram holeRects[${i}].x`); finite(r.y, `compositeSectionDiagram holeRects[${i}].y`); nonNegative(r.w, `compositeSectionDiagram holeRects[${i}].w`); nonNegative(r.h, `compositeSectionDiagram holeRects[${i}].h`); });
  (m.holeCircles ?? []).forEach((c, i) => { finite(c.cx, `compositeSectionDiagram holeCircles[${i}].cx`); finite(c.cy, `compositeSectionDiagram holeCircles[${i}].cy`); nonNegative(c.r, `compositeSectionDiagram holeCircles[${i}].r`); });
  m.dims.forEach((d, i) => { finite(d.x1, `compositeSectionDiagram dims[${i}].x1`); finite(d.y1, `compositeSectionDiagram dims[${i}].y1`); finite(d.x2, `compositeSectionDiagram dims[${i}].x2`); finite(d.y2, `compositeSectionDiagram dims[${i}].y2`); });
  for (const [key, spec] of Object.entries(m.handles ?? {})) {
    if (!m.dims.some((d) => d.key === key)) throw new TypeError(`u-scene: compositeSectionDiagram handles.${key} has no dimension with that key`);
    finite(spec.min, `compositeSectionDiagram handles.${key}.min`);
    finite(spec.max, `compositeSectionDiagram handles.${key}.max`);
    if (!(spec.min >= 0 && spec.min < spec.max)) throw new RangeError(`u-scene: compositeSectionDiagram handles.${key} needs 0 <= min < max`);
  }

  const g = compositeSectionGeometry(m);
  const X = (v: number) => g.originX + v * g.scale;
  const Y = (v: number) => g.originY + v * g.scale;
  const solid = { fill: { paint: 'primary' as const, opacity: 0.28 }, stroke: { paint: 'primary' as const, width: 1.5 } };
  const hole = { fill: { paint: 'paper' as const }, stroke: { paint: 'muted' as const, width: 1 } };

  const nodes: SceneNode[] = [
    ...m.rects.map((r): SceneNode => ({ kind: 'rect', x: X(r.x), y: Y(r.y), width: r.w * g.scale, height: r.h * g.scale, ...solid })),
    ...m.circles.map((c): SceneNode => ({ kind: 'circle', cx: X(c.cx), cy: Y(c.cy), r: c.r * g.scale, ...solid })),
    ...(m.holeRects ?? []).map((r): SceneNode => ({ kind: 'rect', x: X(r.x), y: Y(r.y), width: r.w * g.scale, height: r.h * g.scale, ...hole })),
    ...(m.holeCircles ?? []).map((c): SceneNode => ({ kind: 'circle', cx: X(c.cx), cy: Y(c.cy), r: c.r * g.scale, ...hole })),
  ];
  const handles: Handle[] = [];
  for (const d of g.dims) {
    const line = { paint: 'muted' as const, width: 1 };
    nodes.push({ kind: 'line', x1: d.a.x, y1: d.a.y, x2: d.b.x, y2: d.b.y, stroke: line });
    for (const [x1, y1, x2, y2] of d.ticks) nodes.push({ kind: 'line', x1, y1, x2, y2, stroke: line });
    const text = m.labels[d.key];
    if (text) nodes.push({ kind: 'text', ...d.label, text, paint: 'muted', weight: 500 });
    const spec = m.handles?.[d.key];
    if (spec && d.track) {
      for (const s of d.track) {
        if (!(s.x >= 0 && s.x <= g.viewWidth && s.y >= 0 && s.y <= g.viewHeight)) {
          throw new RangeError(`u-scene: compositeSectionDiagram handles.${d.key} range leaves the drawing - raise \`frame\``);
        }
      }
      handles.push({ id: d.key, param: d.key, value: d.value, track: d.track, ...(spec.step !== undefined ? { step: spec.step } : {}), label: spec.label, valueText: spec.valueText });
    }
  }

  return { width: g.viewWidth, height: g.viewHeight, maxWidth: '24rem', ...(m.title ? { title: m.title } : {}), nodes, ...(handles.length ? { handles } : {}) };
}
