/**
 * A straight member (a prop, a brace, a ramp) leaning on a vertical wall, seen from the side: the
 * ground, the wall, the member as the slanted side of a right triangle, the angle at its foot and an
 * optional wedge of acceptable angles.
 *
 * Pure. The drawing never derives a domain value - the host passes the member length, the base
 * distance and the height its calculation produced (the preset only checks that they close into a
 * right triangle) - but it does turn them into screen coordinates, and the foot angle it draws the
 * arc and the wedge from is read off those same coordinates, so the figure cannot disagree with
 * itself.
 */
import { arcPath, polarPoint } from '../core/geometry.js';
import type { LabelPlacement, Point } from '../core/geometry.js';
import type { HandleStop } from '../core/handles.js';

export interface LeaningMemberView {
  width: number;
  height: number;
  /** Default x of the wall (it moves left when the height label needs the room beside it). */
  wallX: number;
  /** y of the ground. */
  groundY: number;
  /** Left margin of the ground line. */
  leftPad: number;
  /** Room above the longest possible member (its length drawn vertically). */
  topPad: number;
}

export const LEANING_MEMBER_VIEW: LeaningMemberView = { width: 340, height: 300, wallX: 250, groundY: 250, leftPad: 18, topPad: 34 };

/** The wall never moves left of this, however long the height label is (px). */
const LEANING_MEMBER_WALL_MIN_X = 120;
/** The height label starts this far right of the wall and keeps this margin to the view's edge (px). */
const LEANING_MEMBER_LABEL_OFFSET = 22;
const LEANING_MEMBER_RIGHT_MARGIN = 6;
/** The band is a wedge from the foot; it is left out when it would be narrower than this (px). */
const LEANING_MEMBER_BAND_MIN_PX = 8;
/** The arc at the foot is left out below this radius (px). */
const LEANING_MEMBER_ARC_MIN_PX = 12;
const LEANING_MEMBER_ARC_MAX_PX = 40;
/** Largest relative gap between the member length and the hypotenuse of base and height. */
export const LEANING_MEMBER_CLOSURE_TOLERANCE = 1e-3;

export interface LeaningMemberGeometryInput {
  memberLength: number;
  baseDistance: number;
  height: number;
  band?: { fromDeg: number; toDeg: number };
  /** Estimated pixel widths of the height label (beside the wall) and of the angle label, so each is given room. */
  labelPx?: { height: number; angle: number };
  /** Ranges for handle tracks (`[min, max]`, min < max), each inside `[0, memberLength]`. */
  handleRanges?: { baseDistance?: readonly [number, number]; height?: readonly [number, number] };
}

export interface LeaningMemberGeometry {
  /** x of the wall. */
  wallX: number;
  /**
   * Pixels per unit of length: the longest possible member (vertical, or flat along the ground) fills
   * the room. It follows the member length alone, so the figure does not rescale while a handle moves
   * the foot or the top.
   */
  scale: number;
  foot: Point;
  top: Point;
  /** Where the wall meets the ground. */
  corner: Point;
  /** The wall is drawn this high - a little above a vertical member. */
  wallTopY: number;
  /** The foot angle (degrees above the ground), read off the drawn coordinates. */
  footAngleDeg: number;
  /** Radius of the angle arc, or `null` when it would be too small to read. */
  arcRadius: number | null;
  arcPath: string | null;
  angleLabel: LabelPlacement;
  lengthLabel: LabelPlacement;
  bandPath: string | null;
  /** Pixel length of the ground span and of the wall span. */
  basePx: number;
  heightPx: number;
  handleTracks: { baseDistance?: HandleStop[]; height?: HandleStop[] };
}

export function leaningMemberGeometry(input: LeaningMemberGeometryInput, v: LeaningMemberView = LEANING_MEMBER_VIEW): LeaningMemberGeometry {
  const { memberLength: L, baseDistance: b, height: h } = input;
  const heightLabelPx = input.labelPx?.height ?? 0;
  const wallX = Math.max(LEANING_MEMBER_WALL_MIN_X, Math.min(v.wallX, v.width - LEANING_MEMBER_LABEL_OFFSET - LEANING_MEMBER_RIGHT_MARGIN - heightLabelPx));
  const scale = Math.min(v.groundY - v.topPad, wallX - v.leftPad) / L;
  const corner: Point = { x: wallX, y: v.groundY };
  const foot: Point = { x: wallX - b * scale, y: v.groundY };
  const top: Point = { x: wallX, y: v.groundY - h * scale };
  const basePx = b * scale;
  const heightPx = h * scale;
  const footAngleDeg = (Math.atan2(corner.y - top.y, corner.x - foot.x) * 180) / Math.PI;

  const arcRadius = Math.min(LEANING_MEMBER_ARC_MAX_PX, 0.7 * basePx);
  const hasArc = arcRadius >= LEANING_MEMBER_ARC_MIN_PX && footAngleDeg > 0;
  const labelR = hasArc ? arcRadius + 10 : 22;
  const at = polarPoint(foot.x, foot.y, labelR, hasArc ? footAngleDeg / 2 : 60);
  // Beside the arc, unless the text would run into the wall - then above the ground, left of the foot.
  const angleLabel: LabelPlacement = at.x + (input.labelPx?.angle ?? 0) > wallX - 6
    ? { x: foot.x - 8, y: foot.y - 8, anchor: 'end' }
    : { x: at.x, y: at.y + 4, anchor: 'start' };
  const mid = { x: (foot.x + top.x) / 2, y: (foot.y + top.y) / 2 };
  const lengthLabel: LabelPlacement = { x: mid.x - 8, y: mid.y - 6, anchor: 'end' };

  let bandPath: string | null = null;
  if (input.band) {
    const { fromDeg, toDeg } = input.band;
    // The wedge stays on this side of the wall: its far corner (at the shallower edge) is at most at the wall.
    const cosFrom = Math.cos((fromDeg * Math.PI) / 180);
    let r = 0.5 * L * scale;
    if (cosFrom > 0) r = Math.min(r, basePx / cosFrom);
    if (r >= LEANING_MEMBER_BAND_MIN_PX) {
      const a = polarPoint(foot.x, foot.y, r, fromDeg);
      const c = polarPoint(foot.x, foot.y, r, toDeg);
      bandPath = `M ${foot.x.toFixed(2)} ${foot.y.toFixed(2)} L ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 0 ${c.x.toFixed(2)} ${c.y.toFixed(2)} Z`;
    }
  }

  const handleTracks: LeaningMemberGeometry['handleTracks'] = {};
  const ranges = input.handleRanges;
  if (ranges?.baseDistance) {
    const [lo, hi] = ranges.baseDistance;
    handleTracks.baseDistance = [
      { value: lo, x: wallX - lo * scale, y: v.groundY },
      { value: hi, x: wallX - hi * scale, y: v.groundY },
    ];
  }
  if (ranges?.height) {
    const [lo, hi] = ranges.height;
    handleTracks.height = [
      { value: lo, x: wallX, y: v.groundY - lo * scale },
      { value: hi, x: wallX, y: v.groundY - hi * scale },
    ];
  }

  return {
    wallX, scale, foot, top, corner,
    wallTopY: v.groundY - L * scale - 10,
    footAngleDeg,
    arcRadius: hasArc ? arcRadius : null,
    arcPath: hasArc ? arcPath(foot.x, foot.y, arcRadius, 0, footAngleDeg) : null,
    angleLabel, lengthLabel, bandPath, basePx, heightPx, handleTracks,
  };
}
