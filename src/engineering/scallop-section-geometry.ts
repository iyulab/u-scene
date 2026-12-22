/**
 * Scallop section: the ridges a ball-nose cutter leaves between adjacent passes, across the feed.
 *
 * A real scallop is tiny beside its stepover (a 5 mm cutter stepping over 1 mm leaves 0.025 mm), so a
 * true-scale section is a flat line. The vertical axis is stretched by a whole factor, which the caller's
 * label prints; each axis stays linear, so the arcs are ellipse segments through the points the numbers
 * describe and the ridge stands at exactly the height it was given.
 */
import type { HandleStop } from '../core/handles.js';

export interface ScallopSectionInput {
  /** Ball-nose radius. > 0. */
  toolRadius: number;
  /** Distance between adjacent passes. > 0, at most twice the radius. */
  stepover: number;
  /** Ridge height above the bottom of the passes - taken from the caller, never derived here. */
  cuspHeight: number;
  /** The largest stepover the drawing area stands for. Fixes the horizontal scale. Default: the stepover itself. */
  frameStepover?: number;
  /** Stepover range to build a handle track for. */
  stepoverRange?: readonly [number, number];
}

export interface ScallopSectionGeometry {
  /** The machined surface, left ridge to right ridge. */
  surfacePath: string;
  /** The surface closed downward: the workpiece. */
  bodyPath: string;
  /** Screen x of each pass centre. */
  passX: number[];
  /** Left and right end of the drawn surface. */
  left: number;
  right: number;
  /** Screen x of the ridge that carries the height dimension. */
  ridgeX: number;
  ridgeY: number;
  valleyY: number;
  /** y of the stepover dimension line. */
  stepoverDimY: number;
  /** Whole-number vertical stretch; 1 means true scale. */
  verticalFactor: number;
  stepoverTrack?: HandleStop[];
}

export const SCALLOP_SECTION_VIEW = { width: 460, height: 212, padX: 30, padTop: 38, padBottom: 58 } as const;
/** Passes the frame holds at its widest stepover. Three show two whole ridges, the least that reads as a repeating distance. */
const FRAME_PASSES = 3;
/** Narrower passes fill the frame up to this many, after which the lines run together. */
const MAX_PASSES = 24;
/** Height the stretch aims to give the ridge (px). */
const RIDGE_PX = 84;

export function scallopSectionGeometry(input: ScallopSectionInput): ScallopSectionGeometry {
  const v = SCALLOP_SECTION_VIEW;
  const s = input.stepover;
  const frame = input.frameStepover ?? s;
  // Half a frame lies left of the first pass centre; the rest is filled with whole passes.
  const passes = Math.min(MAX_PASSES, Math.max(FRAME_PASSES, Math.floor(((FRAME_PASSES - 0.5) * frame) / s + 0.5 + 1e-9)));
  const valleyY = v.height - v.padBottom;
  const sx = (v.width - 2 * v.padX) / (FRAME_PASSES * frame);
  // Never compressed below true scale; a whole factor, so the printed one is exact.
  const verticalFactor = Math.max(1, Math.round(Math.max(sx, RIDGE_PX / input.cuspHeight) / sx));
  const sy = verticalFactor * sx;
  const ridgeY = valleyY - input.cuspHeight * sy;
  // The first pass centre stays put in a fixed frame; the others move away from it.
  const x0 = v.padX + (frame / 2) * sx;
  const X = (d: number): number => x0 + d * sx;
  const f = (n: number): string => n.toFixed(2);
  const arc = (x: number, y: number): string => `A ${f(input.toolRadius * sx)} ${f(input.toolRadius * sy)} 0 0 0 ${f(x)} ${f(y)}`;

  const left = X(-s / 2);
  const right = X((passes - 0.5) * s);
  const segments = [`M ${f(left)} ${f(ridgeY)}`];
  for (let i = 0; i < passes; i++) segments.push(arc(X(i * s), valleyY), arc(X((i + 0.5) * s), ridgeY));
  const surfacePath = segments.join(' ');
  const bottom = v.height - 14;
  const stepoverDimY = v.height - 26;
  return {
    surfacePath,
    bodyPath: `${surfacePath} L ${f(right)} ${f(bottom)} L ${f(left)} ${f(bottom)} Z`,
    passX: Array.from({ length: passes }, (_, i) => X(i * s)),
    left, right, ridgeX: X(s / 2), ridgeY, valleyY, stepoverDimY, verticalFactor,
    ...(input.stepoverRange ? { stepoverTrack: input.stepoverRange.map((value) => ({ value, x: X(value), y: stepoverDimY })) } : {}),
  };
}
