/**
 * Geometry of the posture figure: a standing person seen from the side as a chain of straight
 * segments. Pure functions. They place joints on screen from the joint angles the caller passes;
 * they never score or judge a posture.
 */
import type { Point } from '../core/geometry.js';
import type { HandleStop } from '../core/handles.js';

/** Joint angles in degrees. 0 everywhere is standing upright with the arms hanging. */
export interface PostureAngles {
  /** Trunk from the vertical; positive bends forward. */
  trunkDeg: number;
  /** Neck from the line of the trunk; positive bends forward. */
  neckDeg: number;
  /** Knee flexion; 0 is a straight leg. */
  kneeDeg: number;
  /** Upper arm from the line of the trunk; positive raises it forward. */
  upperArmDeg: number;
  /** Elbow flexion; 0 is a straight arm. */
  lowerArmDeg: number;
  /** Wrist from the line of the forearm; positive bends the hand down (palm facing down). */
  wristDeg: number;
}

export type PostureJoint = keyof PostureAngles;

export const POSTURE_JOINTS: readonly PostureJoint[] = ['trunkDeg', 'neckDeg', 'kneeDeg', 'upperArmDeg', 'lowerArmDeg', 'wristDeg'];

/**
 * The angles the figure can show. Beyond them the chain folds through itself, so a figure is not
 * drawn (`postureDiagram` throws); a host that can produce such angles omits the diagram - see
 * `isDrawablePosture`.
 */
export const POSTURE_ANGLE_LIMITS: Readonly<Record<PostureJoint, { min: number; max: number }>> = {
  trunkDeg: { min: -45, max: 120 },
  neckDeg: { min: -60, max: 90 },
  kneeDeg: { min: 0, max: 130 },
  upperArmDeg: { min: -90, max: 180 },
  lowerArmDeg: { min: 0, max: 150 },
  wristDeg: { min: -90, max: 90 },
};

/** Whether every angle is finite and inside `POSTURE_ANGLE_LIMITS`. */
export function isDrawablePosture(a: PostureAngles): boolean {
  return POSTURE_JOINTS.every((j) => {
    const { min, max } = POSTURE_ANGLE_LIMITS[j];
    return Number.isFinite(a[j]) && a[j] >= min && a[j] <= max;
  });
}

/** Segment lengths in viewBox units, roughly in human proportion. The two leg segments are equal, so bending the knee lowers the hip straight down. */
export const POSTURE_SEGMENTS = { shin: 50, thigh: 50, trunk: 62, neck: 26, headRadius: 12, upperArm: 38, forearm: 34, hand: 24, foot: 20 } as const;

/** The hip stays at `hipX`; the farthest a fingertip gets from it is trunk + arm = 158, which fits the view on both sides. */
export const POSTURE_VIEW = { width: 340, hipX: 170, groundY: 278, figureBottom: 290, pad: 10 } as const;

export interface PostureGeometry {
  ankle: Point;
  toe: Point;
  knee: Point;
  hip: Point;
  shoulder: Point;
  /** Centre of the head, at the end of the neck segment. */
  head: Point;
  elbow: Point;
  wrist: Point;
  fingertip: Point;
  /** The lowest the drawing reaches (a hand below the floor extends it downward). */
  bottom: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
/** `length` from `p` at `deg` from straight up, leaning forward (to the right) when positive. */
const up = (p: Point, length: number, deg: number): Point => ({ x: p.x + length * Math.sin(rad(deg)), y: p.y - length * Math.cos(rad(deg)) });
/** `length` from `p` at `deg` from straight down, swinging forward (to the right) when positive. */
const down = (p: Point, length: number, deg: number): Point => ({ x: p.x + length * Math.sin(rad(deg)), y: p.y + length * Math.cos(rad(deg)) });

/**
 * The joints on screen. The foot is flat on the ground below the hip and a bent knee is shared
 * equally by the shin and the thigh: side-view angles alone do not fix how a person balances.
 */
export function postureGeometry(a: PostureAngles): PostureGeometry {
  const s = POSTURE_SEGMENTS;
  const v = POSTURE_VIEW;
  const ankle = { x: v.hipX, y: v.groundY };
  const knee = up(ankle, s.shin, a.kneeDeg / 2);
  const hip = up(knee, s.thigh, -a.kneeDeg / 2);
  const shoulder = up(hip, s.trunk, a.trunkDeg);
  const head = up(shoulder, s.neck, a.trunkDeg + a.neckDeg);
  const upperArm = a.upperArmDeg - a.trunkDeg;
  const elbow = down(shoulder, s.upperArm, upperArm);
  const wrist = down(elbow, s.forearm, upperArm + a.lowerArmDeg);
  const fingertip = down(wrist, s.hand, upperArm + a.lowerArmDeg - a.wristDeg);
  const bottom = Math.max(v.figureBottom, head.y + s.headRadius + v.pad, elbow.y + v.pad, wrist.y + v.pad, fingertip.y + v.pad);
  return { ankle, toe: { x: ankle.x + s.foot, y: ankle.y }, knee, hip, shoulder, head, elbow, wrist, fingertip, bottom };
}

/** The point a joint's handle sits on: the far end of the segment the angle turns. */
export const POSTURE_HANDLE_POINT: Readonly<Record<PostureJoint, 'shoulder' | 'head' | 'knee' | 'elbow' | 'wrist' | 'fingertip'>> = {
  trunkDeg: 'shoulder',
  neckDeg: 'head',
  kneeDeg: 'knee',
  upperArmDeg: 'elbow',
  lowerArmDeg: 'wrist',
  wristDeg: 'fingertip',
};

const TRACK_STEP_DEG = 5;

/** The path a joint's handle point takes over a range of that joint's angle, the other angles held. */
export function postureTrack(a: PostureAngles, joint: PostureJoint, range: readonly [number, number]): HandleStop[] {
  const [min, max] = range;
  const n = Math.max(1, Math.ceil((max - min) / TRACK_STEP_DEG));
  return Array.from({ length: n + 1 }, (_, i) => {
    const value = i === n ? max : min + ((max - min) * i) / n;
    const p = postureGeometry({ ...a, [joint]: value })[POSTURE_HANDLE_POINT[joint]];
    return { value, x: p.x, y: p.y };
  });
}
