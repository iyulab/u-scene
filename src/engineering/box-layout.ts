import { estimateTextWidth } from '../core/geometry.js';
import type { Handle, HandleSpec } from '../core/handles.js';
import type { Scene, SceneNode } from '../core/types.js';
import { finite, nonNegative, positive } from './model-checks.js';
import { linearDimensionNodes } from './linear-dimension.js';
import { BOX_LAYOUT_MIN_PX, boxLayoutGeometry, boxLayoutLimits } from './box-layout-geometry.js';
import type { BoxLayoutBox, BoxLayoutView } from './box-layout-geometry.js';

/**
 * One layer of identical boxes on a floor, seen from above, and the stack of layers beside it seen
 * from the side, on one scale - a pallet or a container load. The boxes come from the caller (the
 * calculation decides how many fit and where); the drawing never counts or places anything.
 */
export interface BoxLayoutDiagramModel {
  /** Floor length (the x of the plan) and width (the y), in the same unit as the boxes and heights. */
  floorLength: number;
  floorWidth: number;
  /** The boxes of one layer, from the floor's corner. Empty draws nothing. */
  boxes: readonly BoxLayoutBox[];
  /** Layers in the stack (a whole number, already computed). Less than 1 draws nothing. */
  layers: number;
  boxHeight: number;
  /** Deck under the load (a pallet's height). Default 0. */
  deckHeight?: number;
  /** A height the stack must stay under, drawn as a dashed line. */
  limitHeight?: number;
  /** Pre-formatted text; `limit` is shown when `limitHeight` is given. */
  labels: { length: string; width: string; height: string; limit?: string };
  title?: string;
  /**
   * A handle on the height limit (needs `limitHeight`): the dashed line is dragged to set the room
   * above the deck the stack may use. The handle's value, range and step are in that unit - the limit
   * measured from the top of the deck, `limitHeight - deckHeight` - and the line a drag draws is that
   * value plus the deck. The elevation is sized for the top of the range, so the figure keeps its
   * scale while the limit and the number of layers change; the host passes new boxes and layers with
   * every new value, as with any input.
   */
  handles?: { limitHeight?: HandleSpec };
}

const VIEW: BoxLayoutView & { width: number } = { width: 440, maxHeight: 400 };

/** What a label needs beside its dimension line (px): about 7 per character at the label size, 12 for a full-width one,
 *  plus the distance of the text from the drawing. Never more than a third of the view, so a very long label cannot
 *  squeeze the drawing out. */
function gutterFor(label: string): number {
  return Math.min(Math.ceil(estimateTextWidth(label)) + 26, Math.floor(VIEW.width / 3));
}

/** The most boxes in a layer, and layers in a stack, that can be drawn apart in this view (23,146 boxes, 163 layers) - above them `boxLayoutDiagram` returns `null`. */
export const BOX_LAYOUT_MAX_BOXES = boxLayoutLimits(VIEW).maxBoxes;
export const BOX_LAYOUT_MAX_LAYERS = boxLayoutLimits(VIEW).maxLayers;
export { BOX_LAYOUT_MIN_PX };

/** `null` when there is nothing to draw (no boxes, no layers) or the boxes would be a smear:
 *  the smallest box edge, or one layer's height, would be drawn under `BOX_LAYOUT_MIN_PX`. */
export function boxLayoutDiagram(m: BoxLayoutDiagramModel): Scene | null {
  positive(m.floorLength, 'boxLayoutDiagram floorLength');
  positive(m.floorWidth, 'boxLayoutDiagram floorWidth');
  positive(m.boxHeight, 'boxLayoutDiagram boxHeight');
  finite(m.layers, 'boxLayoutDiagram layers');
  const deckHeight = m.deckHeight ?? 0;
  nonNegative(deckHeight, 'boxLayoutDiagram deckHeight');
  if (m.limitHeight !== undefined) positive(m.limitHeight, 'boxLayoutDiagram limitHeight');
  const limitSpec = m.handles?.limitHeight;
  if (limitSpec) {
    if (m.limitHeight === undefined) throw new TypeError('u-scene: boxLayoutDiagram handles.limitHeight needs limitHeight');
    finite(limitSpec.min, 'boxLayoutDiagram handles.limitHeight.min');
    finite(limitSpec.max, 'boxLayoutDiagram handles.limitHeight.max');
    if (!(limitSpec.min >= 0 && limitSpec.min < limitSpec.max)) throw new RangeError('u-scene: boxLayoutDiagram handles.limitHeight needs 0 <= min < max');
  }
  m.boxes.forEach((b, i) => {
    nonNegative(b.x, `boxLayoutDiagram boxes[${i}].x`);
    nonNegative(b.y, `boxLayoutDiagram boxes[${i}].y`);
    positive(b.length, `boxLayoutDiagram boxes[${i}].length`);
    positive(b.width, `boxLayoutDiagram boxes[${i}].width`);
    // a box outside the floor would be drawn where the calculation did not put it
    const eps = 1e-6 * Math.max(m.floorLength, m.floorWidth);
    if (b.x + b.length > m.floorLength + eps || b.y + b.width > m.floorWidth + eps) {
      throw new TypeError(`u-scene: boxLayoutDiagram boxes[${i}] lies outside the floor`);
    }
  });
  if (m.boxes.length === 0 || m.layers < 1) return null;
  if (m.boxes.length > BOX_LAYOUT_MAX_BOXES || Math.floor(m.layers) > BOX_LAYOUT_MAX_LAYERS) return null;
  const layers = Math.floor(m.layers);

  const limitRange = limitSpec ? ([deckHeight + limitSpec.min, deckHeight + limitSpec.max] as const) : undefined;
  const g = boxLayoutGeometry({ ...m, layers, deckHeight, ...(limitRange ? { limitRange } : {}) }, { ...VIEW, leftGutter: gutterFor(m.labels.width), rightGutter: gutterFor(m.labels.height) });
  if (g.minEdgePx < BOX_LAYOUT_MIN_PX || g.layerPx < BOX_LAYOUT_MIN_PX) return null;

  const box = { fill: { paint: 'primary' as const, opacity: 0.22 }, stroke: { paint: 'ink' as const, width: 1 } };
  const nodes: SceneNode[] = [
    { kind: 'rect', ...g.floorRect, fill: { paint: 'primary', opacity: 0.06 }, stroke: { paint: 'ink', width: 1.5 } },
    ...g.planBoxes.map((r): SceneNode => ({ kind: 'rect', ...r, ...box })),
  ];
  // The room the limit handle moves in, as a dotted rail at the left edge of the elevation: it says what the
  // empty space above the stack is for. Drawn under the boxes so their outline stays whole.
  if (g.limitStops) nodes.push({ kind: 'line', x1: g.floorRect.x, y1: g.limitStops[0].y, x2: g.floorRect.x, y2: g.limitStops[1].y, stroke: { paint: 'muted', width: 1, dash: [1, 3] } });
  if (g.deckRect) nodes.push({ kind: 'rect', ...g.deckRect, fill: { paint: 'muted', opacity: 0.35 }, stroke: { paint: 'muted', width: 1 } });
  nodes.push(...g.stackBoxes.map((r): SceneNode => ({ kind: 'rect', ...r, ...box })));
  const left = g.floorRect.x;
  const right = g.floorRect.x + g.floorRect.width;
  nodes.push({ kind: 'line', x1: left - 6, y1: g.groundY, x2: right + 6, y2: g.groundY, stroke: { paint: 'ink', width: 1.5 } });
  if (g.limitY !== undefined) {
    nodes.push({ kind: 'line', x1: left, y1: g.limitY, x2: right, y2: g.limitY, stroke: { paint: 'warn', width: 1.25, dash: [5, 3] } });
    if (m.labels.limit) nodes.push({ kind: 'text', x: left + (limitSpec ? 12 : 2), y: g.limitY - 4, text: m.labels.limit, anchor: 'start', paint: 'warn' });
  }

  // The two vertical spans carry their text beside the line (anchored away from the drawing), the
  // horizontal one above it, so a long label never runs off the side of the view.
  nodes.push(...linearDimensionNodes({ ...g.lengthSpan, offset: 16, label: m.labels.length }));
  const verticals: [typeof g.widthSpan, string, 'end' | 'start'][] = [
    [g.widthSpan, m.labels.width, 'end'],
    [g.heightSpan, m.labels.height, 'start'],
  ];
  for (const [span, label, anchor] of verticals) {
    nodes.push(...linearDimensionNodes({ ...span, offset: 12, label: '' }).filter((n) => !(n.kind === 'text' && n.text === '')));
    const x = span.from.x + (anchor === 'end' ? -22 : 22);
    nodes.push({ kind: 'text', x, y: (span.from.y + span.to.y) / 2 + 4, text: label, anchor, paint: 'ink-strong' });
  }

  const handles: Handle[] = [];
  if (limitSpec && g.limitStops && m.limitHeight !== undefined) {
    handles.push({
      id: 'limitHeight', param: 'limitHeight', value: m.limitHeight - deckHeight,
      track: g.limitStops.map((s) => ({ value: s.height - deckHeight, x: s.x, y: s.y })),
      ...(limitSpec.step !== undefined ? { step: limitSpec.step } : {}), label: limitSpec.label, valueText: limitSpec.valueText,
    });
  }

  return { width: VIEW.width, height: g.viewHeight, maxWidth: '32rem', ...(m.title ? { title: m.title } : {}), nodes, ...(handles.length ? { handles } : {}) };
}
