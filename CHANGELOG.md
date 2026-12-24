# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.9.0] - 2026-12-24

### Added

- **`curveDiagram`** - one or more calculated curves on two axes, with reference lines, shaded bands and marked points. Ranges, tick labels and value labels come from the caller; a curve that leaves the ranges is cut exactly at the edge of the plot. A marker takes a handle that runs along its curve with the x value as the input, or along `stops` the caller gives for an input that is not the x axis. Labels keep off each other, off the curves and off a close neighbouring line. A marker, tick, reference, band or handle range outside the axes throws. Exports `CURVE_VIEW`, `curveScreenPoint` and `clipCurve`.
- **`snapToStep(value, { min, max, step })`** - puts the value of a drag on the steps of an input, counted from `min` and without binary residue; both ends stay reachable.
- README: a hand-written scene with `handles`, and when to use a chart library instead.

## [0.8.0] - 2026-12-23

### Added

- **`scallopSectionDiagram`** - the ridges a ball-nose cutter leaves between adjacent passes, in section: the machined surface over three passes or more, the ridge height and the stepover dimensioned. The ridge height comes from the caller. The vertical axis is stretched by a whole factor so a ridge of a few micrometres can be seen; `labels.verticalScale(factor)` prints it, and nothing is printed at true scale. A handle on the stepover (`handles.stepover`, needs `frameStepover`). A stepover above twice the radius or a ridge above the radius throws a `RangeError`. Geometry exported as `scallopSectionGeometry`.
- **`rectSectionDiagram` handles** - `handles: { width, thickness }` at the ends of the two dimension lines. They need `frame: { widthMm, thicknessMm }`, the largest section the drawing area stands for, so the figure keeps its scale and size while a dimension is dragged. In a frame, a side too thin to see is still drawn at the minimum size with the break mark, but the other side keeps its scale.
- **`ringSectionDiagram` handle on the hole** - `handles: { innerDiameter }` on the edge of the hole, for a ring whose wall is an input of its own: the wall is kept and the outer circle follows. It needs `frameDiameterMm`.

## [0.7.0] - 2026-12-17

### Added

- **`postureDiagram`** - a working posture seen from the side: legs, trunk, neck and head, and one arm down to the hand, drawn from six joint angles (trunk from the vertical; neck and upper arm from the trunk; knee, elbow and wrist from a straight joint). A severity per joint colours the segment that joint turns and its legend mark; the legend text is the caller's. The figure keeps one scale for every posture, growing downward only when a hand passes below the floor. Handles on any joint, each at the far end of the segment it turns, with the track following the arc. Angles outside `POSTURE_ANGLE_LIMITS` throw a `RangeError`; `isDrawablePosture` answers the question without throwing. Geometry exported as `postureGeometry` and `postureTrack`.

## [0.6.0] - 2026-11-14

### Changed

- **`<u-scene>` no longer throws inside its live render on a scene that does not validate.** `renderToSvgString` still throws (a build-time failure is the right answer there), but a throw inside a Lit render stops the host's whole update, so the element now draws nothing and dispatches `u-scene-error` (`{ error }`, bubbling and composed) once per scene. Static and live paths keep one validation rule; only how the failure surfaces differs.

### Added

- **`normalCurveDiagram`** - the bell of a distribution from its mean and standard deviation: the curve, optional lower and upper limits as dashed lines, the part of the curve outside them shaded, the mean line and a bar from the mean to one sigma; the shares and values beside it are the caller's pre-formatted labels. Handles on the mean (along the axis at the top of the curve) and on the sigma (along the curve at one sigma from the mean, a polyline track because its height changes with sigma) via `handles`, which need `frame: { min, max, sigmaMin }` so the figure keeps one scale while a value is dragged. A mean, limit or handle range outside the frame, crossed limits, or a sigma below `sigmaMin` throw instead of drawing something else. Exports `normalCurveGeometry` and `NORMAL_CURVE_VIEW`.
- **`leaningMemberDiagram`** - a straight member (a prop, a brace, a ramp) leaning on a vertical wall, seen from the side: the ground, the wall, the member as the slanted side of a right triangle with its length, base distance and height dimensioned, the angle at its foot (arc and label), and an optional wedge for a range of acceptable foot angles with a legend entry. The three lengths come from the caller's calculation; they must close into a right triangle (to 0.1 percent) or a `RangeError` is thrown - the drawing never shows a member the numbers do not describe. The scale follows the member length, so the figure does not rescale while the foot is dragged. Handles: `baseDistance` (the foot along the ground) and `height` (the top along the wall), each with a range inside `[0, memberLength]`. Geometry exported as `leaningMemberGeometry`.
- **`compositeSectionDiagram`** - a section built from rectangles and circles with voids cut out and dimension callouts (an I-beam, a hollow tube, a T, a channel). The host decomposes the section and passes the primitives and the callouts (`key`, span, direction, optional `centered`); the drawing scales them on one scale, places the callouts and their labels, and cuts the voids as paper-coloured shapes. Vertical labels sit beside their line (there is no rotated text), so the side that holds them grows to fit the longest. Handles by dimension key: the end of that callout is dragged to set the dimension (the span's length, from the fixed start - or about the midpoint for a `centered` one); `frame` fixes the length the drawing area stands for so the figure keeps its scale while a dimension changes under the hand. Geometry exported as `compositeSectionGeometry`.
- **`boxLayoutDiagram` handle on the height limit** - `handles: { limitHeight }` (needs `limitHeight`): the dashed limit line gets a handle at its left end that sets the room above the deck the stack may use (its value, range and step are `limitHeight - deckHeight`). The elevation is sized for the top of the handle's range, so the figure keeps its scale while the limit and the layer count change under a dragging hand. Geometry takes `limitRange` and returns `limitStops`. A figure with a limit range may be up to `BOX_LAYOUT_RANGED_MAX_HEIGHT` (480 px) tall, so the room reserved above the limit does not shrink the boxes (about a quarter larger than in a 400 px view), and a dotted rail at the left edge of the elevation shows the span the handle moves in.
- **`estimateTextWidth`** - the label-width estimate (about 7 px per character, 12 for a full-width one) the presets use to leave room, now exported from `core/geometry`.
- **`HandleSpec`** - the request a preset takes to offer a handle (range, step, accessible name, value text) is now one exported type; `BendHandleSpec` is an alias of it.

## [0.5.1] - 2026-10-28

### Fixed

- **`boxLayoutDiagram`: a long width or height label was cut at the edge of the drawing** — the text beside the vertical dimension
  lines got a fixed gutter, so "Breite 800 mm" lost its first letters. The gutters now follow the labels (about 7 px per character,
  12 for a full-width one, at most a third of the view each); the drawing scales down to make room.

## [0.5.0] - 2026-10-28

### Added

- **`boxLayoutDiagram`** — one layer of identical boxes on a floor (a pallet deck, a container floor) seen from above, and
  the stack of layers beside it seen from the side, on one scale: the elevation's columns sit under the plan's, the deck
  band and an optional dashed height limit are drawn, and the floor length, floor width and stack height carry the labels
  the host passes. The boxes come from the caller (its calculation decides how many fit and where); a box outside the
  floor throws a `TypeError`. Returns `null` when there is nothing to draw (no boxes, fewer than one layer) or when a box
  edge or a layer would be drawn under 2 px (`BOX_LAYOUT_MAX_BOXES` 23,146 and `BOX_LAYOUT_MAX_LAYERS` 163 in the view).
  Geometry exported as `boxLayoutGeometry` and `boxLayoutLimits`.

## [0.4.0] - 2026-10-27

### Changed

- **Breaking: the status tones are `ok`, `warn`, `alarm` and `info`** — the status words of `@iyulab/u-widgets` tones
  (0.41.0 and later), so a host that draws a verdict with a widget and the same verdict in a diagram passes one value to
  both. `TONES`, `TONE_DEFAULTS`, the engineering `Severity` and the CSS custom properties are renamed; colours are
  unchanged. The structural tones (`ink` … `accent`) are unchanged.

  | Was | Now |
  |---|---|
  | `'success'` · `--u-scene-success` | `'ok'` · `--u-scene-ok` |
  | `'warning'` · `--u-scene-warning` | `'warn'` · `--u-scene-warn` |
  | `'danger'` · `--u-scene-danger` | `'alarm'` · `--u-scene-alarm` |
  | `'info'` · `--u-scene-info` | unchanged |

  Migration: rename the words in scene paints and angle `severity` values, and any `--u-scene-success|warning|danger`
  a page sets. An old word is not read: `resolvePaint` throws on it, as on any unknown paint.

## [0.3.0] - 2026-10-16

### Added

- **Handles.** `Scene.handles` — controls of host inputs drawn by `<u-scene>` over the static markup
  (never by `renderToSvgString`). A handle moves along a track of `{ value, x, y }` stops (strictly
  increasing values, validated by `assertScene`); the element draws it as a focusable
  `role="slider"` with `aria-valuemin/max/now/text` and the host's label, follows pointer drags
  (tracked on the host element, so a drag survives the markup a new scene replaces) and the keys
  (arrows one step, PageUp/PageDown ten, Home/End the bounds), keeps focus across a new scene, and
  dispatches `u-scene-param` (`{ param, value }`, bubbling, composed). It never applies or rounds a
  value. Pure helpers `handlePosition`, `valueAtPoint`, `steppedValue`, `trackRange` and the types
  `Handle`, `HandleStop`, `USceneParamDetail` are exported.
- **`bendSectionDiagram` handles** for `insideRadius` (the inside apex, moving along the radius
  dimension) and `bendAngle` (the right outside tangent point, moving along the outside arc), from
  `handles: { insideRadius?, bendAngle? }` (range, step, label, value text). The tracks follow the
  figure's own normalisation and include the current value as an exact stop, so the handle sits on
  the figure. Geometry: `handleRanges` in, `handleTracks` out.
- **`linearDimensionNodes`** (engineering): a drafting-style linear dimension — extension lines,
  a dimension line with an arrow at each end, the label at its middle — as primitive nodes a preset
  composes into any scene.

- **Signed angles.** `angleDiagram({ signed: true })` draws angles below the baseline too, over
  [`RAY_ANGLE_SIGNED_MIN_DEG`, `RAY_ANGLE_MAX_DEG`] = [-90, 210] degrees, on `RAY_VIEW_SIGNED`
  (340 x 390). The view height is derived from the label constants like `RAY_VIEW`'s, and the label
  sweeps cover the signed domain. Without `signed` nothing changes.
- **`isDrawableAngle(deg, { signed? })`** says whether `angleDiagram` can draw an angle, so a host
  states the bound once instead of comparing against the constants itself. `ANGLE_DOMAIN`,
  `ANGLE_DOMAIN_SIGNED`, `AngleDomain` and `assertInAngleDomain` are exported with it;
  `rayLabelPlacements` and `deltaLabelPosition` take the domain as an optional last argument.

### Changed

- **Breaking: a band edge outside the domain throws a `RangeError`**, as rays and deltas already do.
  A band below the baseline or past 210 degrees used to be drawn anyway.
- **Breaking: `bendSectionGeometry` takes `kFactor` as optional** and, without it, returns
  `neutralPath`, `neutralLabel` and `neutralRadiusPx` as `null` - it used to compute them from a
  stand-in factor of 0.5. `bendSectionDiagram` draws the same scene as before; a model with only
  `kFactorMin`/`kFactorMax` draws the band with no centre line.

## [0.2.0] - 2026-10-15

### Added

- **`gearMeshDiagram`** (engineering): one gear, or a driver and a driven gear meshing at the pitch
  point - pitch circle (dash-dot), tip and root circles when given, centre marks, the pitch point,
  opposite rotation arrows and the centre-distance dimension, all on one scale. A pitch circle smaller
  than `GEAR_MESH_MIN_RADIUS_PX` is enlarged on its own and the drawing is marked not to scale. Tooth
  counts can stand in for pitch diameters when only the ratio is known. Geometry:
  `gearMeshGeometry(input, view)`.

## [0.1.2] - 2026-10-14

### Fixed

- **Text labels reach text contrast.** A label drawn in a mark color - a status tone, or a preset's
  structural hex such as the angle rays' orange - used that color as is, which is 2.2-4.5:1 on white
  paper (WCAG 1.4.3 asks 4.5:1 for small text). Text now mixes a mark color with `ink-strong`
  (`color-mix(in oklab, <mark> 60%, <ink-strong>)`), so a label keeps the hue of the mark it names and
  gains contrast in both themes: `ink-strong` is the darkest text on a light paper and the lightest on a
  dark one, as a host already sets it, so no new custom property is needed. Measured in a host page:
  5.1-5.8:1 on a light paper (was 2.2-2.7:1), 9.6-10.7:1 on a dark one. The neutral tones (`ink`,
  `ink-strong`, `muted`, `faint`, `line`, `paper`) are text colors and are unchanged.
- **Labels stay legible across lines.** Every text node carries a paper-colored halo
  (`stroke` = `paper`, width 3, `paint-order: stroke`), so a label that crosses a ray or a dashed line
  no longer loses its glyphs to it.

### Added

- `resolveTextPaint(paint)` and `TEXT_TONE_SHARE` (the 60 % share of the mark color).

## [0.1.1] - 2026-10-13

Released outside the regular release gate: a downstream consumer was blocked - its pages
could freeze on stale results when a large fixture count made `floorPlanDiagram` throw
during rendering.

### Added

- `Scene.description`, rendered as an escaped `<desc>` after `<title>`; `title` and
  `description` must be strings.
- `FLOOR_PLAN_MAX_FIXTURES` and `floorPlanMaxFixtures(view)`: the most fixtures a floor
  plan can show as separate markers (638 in the preset's view).
- One SVG snapshot per engineering preset, pinning paint, dash and drawing order.

### Changed

- `floorPlanDiagram` returns `null` above `FLOOR_PLAN_MAX_FIXTURES` instead of throwing a
  `TypeError` above 10000: a large count is valid but not drawable. Non-finite counts still
  throw, and zero or less still returns `null`.
- The `angleDiagram` out-of-range `RangeError` message now points at the exported
  `RAY_ANGLE_MIN_DEG` / `RAY_ANGLE_MAX_DEG` constants; the README documents that domain.
- The package description and README say what 0.1 does; interactive handles and
  simulation playback are listed as planned.
- Source maps embed their sources, and declaration maps are no longer emitted, so no map
  points at files the package does not ship.

### Fixed

- CI concurrency: the push CI and the CI run by the publish workflow no longer share a
  group, so one cannot cancel the other and silently skip a release.
- The publish workflow skips publishing when the version in `package.json` is already on
  npm, instead of failing on an unrelated `package.json` edit.

## [0.1.0] - 2026-10-13

### Added

- Scene model (`path`, `line`, `circle`, `rect`, `text`, arrow markers) with themable tones.
- `renderToSvgString`: a static, self-contained SVG string with no DOM; invalid scenes throw.
- `<u-scene>` element (`@iyulab/u-scene/element`), rendering through the same function.
- Screen geometry: `polarPoint`, `arcPath`, `boxesOverlap`, `clampAnchoredX`.
- Engineering presets (`@iyulab/u-scene/engineering`): angle, bend section, thread profile,
  rectangular section, ring section and floor plan grid.
- Presets reject non-finite or out-of-range model values with a `TypeError`.
