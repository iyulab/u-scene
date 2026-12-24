# u-scene

Declarative engineering scenes for the web: parametric diagrams from plain data, rendered to
a static SVG string or a `<u-scene>` element, which can also draw handles that let a reader set
an input from the drawing itself.

A scene is plain data. The same scene renders to a static SVG string (no DOM, safe at build
time) and to a `<u-scene>` element, which draws through that same function.

u-scene never computes domain values and never formats numbers: the host computes, formats
its labels, and hands over a scene. u-scene only maps it to the screen.

Status: 0.x - the API changes between minor versions.

## Install

    npm install @iyulab/u-scene
    # for the element:
    npm install lit

## Static SVG (no DOM)

    import { renderToSvgString } from '@iyulab/u-scene';
    import { angleDiagram } from '@iyulab/u-scene/engineering';

    const scene = angleDiagram({ rays: [{ angleDeg: 30, label: '30°' }], title: 'Angle' });
    const svg = scene ? renderToSvgString(scene) : '';

## Element

    import '@iyulab/u-scene/element';
    // <u-scene .scene=${scene}></u-scene>   (Lit)
    element.scene = scene;                 // plain DOM

## Handles

A scene may carry `handles`: each sets one host input from the drawing. A handle moves along a
track of `{ value, x, y }` stops that the preset builds from the same transform that drew the
figure, so it always sits on what it controls. `<u-scene>` draws each as a focusable
`role="slider"` (pointer drag; arrows, PageUp/PageDown, Home/End) and dispatches `u-scene-param`
with `{ param, value }`. The host owns the value: it sets its input from the event and passes a new
scene. Values are never rounded here, and the static SVG never contains handles. `snapToStep(value, { min, max, step })`
puts the value of a drag on the steps of your input, counted from `min`; both ends stay reachable.

    const scene = bendSectionDiagram({ ...model, handles: {
      insideRadius: { min: 0, max: 30, step: 0.5, label: 'Inside radius', valueText: '6 mm' },
    } });
    element.addEventListener('u-scene-param', (e) => setInput(e.detail.param, e.detail.value));

No preset is needed: a scene written by hand carries `handles` the same way. The track is a list of places in the
scene's own coordinates, value increasing; between two stops the handle moves in a straight line.

    import { snapToStep, type Scene } from '@iyulab/u-scene';

    const scene = (load: number): Scene => ({
      width: 220, height: 40, title: 'Load',
      nodes: [{ kind: 'line', x1: 10, y1: 20, x2: 210, y2: 20, stroke: { paint: 'ink', width: 2 } }],
      handles: [{
        id: 'load', param: 'load', value: load, label: 'Load', valueText: `${load} kN`,
        track: [{ value: 0, x: 10, y: 20 }, { value: 100, x: 210, y: 20 }],
      }],
    });
    element.scene = scene(40);
    element.addEventListener('u-scene-param', (e) => {
      element.scene = scene(snapToStep(e.detail.value, { min: 0, max: 100, step: 5 }));
    });

## Using it from another app

The split that keeps a figure honest: your calculation produces the numbers, a small *mapper* of yours carries
them (and their finished labels) into a preset's model, and u-scene draws. The mapper does no arithmetic of its
own - a figure that recomputes a value draws one number next to a different one in the text.

    // 1. the calculation (yours)           const result = calculate(input);
    // 2. the mapper (yours, pure)           const model = toModel(input, result, t);   // values + labels already formatted
    // 3. the preset (u-scene)               const scene = safe(() => boxLayoutDiagram(model));

- **A preset throws on a bad model and returns `null` when there is nothing to draw.** Build the scene inside a
  guard so a figure that cannot be drawn costs the figure, not the page: `try { scene = preset(model) } catch { scene = null }`.
- **No framework needed.** `renderToSvgString(scene)` is a string (safe on a server or at build time); `<u-scene>` is
  a Lit custom element that draws the same markup and adds handles. A host in any other framework sets the `scene`
  property on the element, or injects the string.
- **Handles are one more way to set an input, not a second source of truth.** On `u-scene-param`, put the value in
  the same state a typed value goes into, recalculate, rebuild the scene. Keep the handle's `step` equal to the
  input's step so a drag lands on values the input would accept.
- **Keep a figure's scale steady while a value is dragged** by giving the preset the largest extent the value can
  reach, not the current one: `frame` on `compositeSectionDiagram` and `rectSectionDiagram`, `frameDiameterMm` on `ringSectionDiagram`, `frameStepover` on `scallopSectionDiagram`, the handle's `min` / `max` on `boxLayoutDiagram`.
- **Theme with CSS variables** (below); there is nothing to import.

## Theming

Tones resolve to CSS custom properties with defaults, so a host themes every scene by
setting them on `u-scene` (and `svg.u-scene` for static markup):

    u-scene, svg.u-scene {
      --u-scene-ink: var(--my-text);
      --u-scene-paper: var(--my-surface);
    }

Tones: `ink`, `ink-strong`, `muted`, `faint`, `line`, `paper`, `primary`, `accent`,
`ok`, `warn`, `alarm`, `info` — the status words of `@iyulab/u-widgets`' tones, so a verdict and its
diagram share one value.

## Engineering presets

`angleDiagram`, `bendSectionDiagram`, `threadProfileDiagram`, `rectSectionDiagram`,
`ringSectionDiagram`, `floorPlanDiagram`, `gearMeshDiagram`, `boxLayoutDiagram`, `leaningMemberDiagram`, `compositeSectionDiagram`, `normalCurveDiagram`, `scallopSectionDiagram`, `postureDiagram`, `curveDiagram` - each takes a model of values and
pre-formatted labels and returns a scene. `angleDiagram` returns `null` when there are no rays to draw, and
`floorPlanDiagram` returns `null` when `fixtureCount` is zero or less, or above
`FLOOR_PLAN_MAX_FIXTURES` (638 - beyond it the markers touch in every room shape, so the
plan could no longer show the count).

`boxLayoutDiagram` draws one layer of boxes on a floor in plan and the stack of layers in elevation on
one scale (a pallet or a container load), with the length, width and stack-height dimensions and an optional
dashed height limit - which can carry a handle (`handles.limitHeight`) that sets the room above the deck the stack may use. The boxes are passed in as placements - it does not count or place them - and it returns `null`
when there are no boxes or layers, or when a box or a layer would be drawn under 2 px (`BOX_LAYOUT_MAX_BOXES`,
`BOX_LAYOUT_MAX_LAYERS`).

`leaningMemberDiagram` draws a straight member leaning on a vertical wall - its length, base distance and height, the foot angle and an optional wedge for the acceptable angles. Pass the three lengths from your calculation; they must close into a right triangle. Handles on `baseDistance` (the foot) and `height` (the top) are offered by passing a range, label and value text for each.

`compositeSectionDiagram` draws a section from rectangles and circles (solids), voids cut out of them and dimension callouts, on one scale. You decompose the section and pass the primitives; give a callout a handle by key (`handles`) and pass `frame` - the largest extent the dimensions can reach - so the figure keeps its scale while a dimension is dragged.

`normalCurveDiagram` draws the bell of a distribution from its mean and standard deviation, with optional lower and upper limits as dashed lines, the part of the curve outside them shaded, the mean and a bar for one sigma. The curve is the only thing it computes; every share and value printed beside it is yours, already formatted. Handles on the mean (along the axis at the top of the curve) and on the sigma (along the curve at one sigma from the mean) are offered with `handles`; they need `frame` - the axis span and the smallest sigma the inputs can reach - so the figure keeps its scale while a value is dragged.

`scallopSectionDiagram` draws the ridges a ball-nose cutter leaves between adjacent passes. Pass the radius, the stepover and the ridge height from your calculation; the vertical axis is stretched by a whole factor that `labels.verticalScale(factor)` puts into words. A handle on the stepover is offered with `handles` and `frameStepover`.

`postureDiagram` draws a working posture from the side - legs, trunk, neck and head, and one arm down to the hand - from six joint angles in degrees. It does not score the posture: pass a severity per joint and the legend text from your assessment. Twisting and bending sideways are not visible from the side and are not drawn. Angles outside `POSTURE_ANGLE_LIMITS` throw; check with `isDrawablePosture` first. Any joint can carry a handle (`handles`) that turns it.

`curveDiagram` draws one or more curves you calculated on two axes, with tick labels you formatted, reference lines, shaded bands and marked points. A marker takes a `handle`: it runs along the first series (or `series`) with the x value as the input, or along `stops` you give when the input is not the x axis - a limit that moves with a share. Points outside the axis ranges are cut at the edge of the plot; a marker, tick or reference outside them throws. Keep the ranges fixed while a value is dragged. It is for moving one input and seeing where you are on the curve; to look through data, with tooltips, a legend or many series, use a chart library such as `@iyulab/u-widgets`.

    const curve = curveDiagram({
      x: { min: 1, max: 64, label: 'Processors', ticks: [1, 32, 64].map((v) => ({ value: v, label: String(v) })) },
      y: { min: 0, max: 12, label: 'Speedup', ticks: [0, 4, 8, 12].map((v) => ({ value: v, label: String(v) })) },
      series: [{ points }],                                    // [{ x, y }, ...] from your calculation
      references: [{ axis: 'y', value: 10, label: 'Limit 10' }],
      markers: [{ x: 16, y: 6.4, label: '6.4', handle: { param: 'n', min: 1, max: 64, step: 1, label: 'Processors', valueText: '16' } }],
    });

`gearMeshDiagram` draws one gear, or a driver and a driven gear tangent at the pitch point, as
circles on one scale (pitch, and tip and root when given) with opposite rotation arrows and the
centre-distance dimension. When only the ratio is known, pass tooth counts as pitch diameters -
at equal module they are proportional.

## Rules

- A scene that does not validate throws a `TypeError` from `renderToSvgString`; nothing is drawn from bad numbers.
  `<u-scene>` follows the same rule without throwing inside the host's update: it draws nothing and dispatches
  `u-scene-error` (`{ error }`, bubbling and composed).
- Labels are shown exactly as given and are always escaped.
- Presets reject non-finite or out-of-range model values with a `TypeError`.
- `angleDiagram` draws angles from `RAY_ANGLE_MIN_DEG` to `RAY_ANGLE_MAX_DEG` (0 to 210
  degrees), or from `RAY_ANGLE_SIGNED_MIN_DEG` (-90) with `signed: true` - a downhill grade or a
  deviation under the reference drawn below the baseline on a taller view. It throws a `RangeError` for a
  ray, band edge or delta angle outside the chosen range - it never clamps an angle into a wrong
  drawing. Check values with `isDrawableAngle(deg, { signed })` and omit the diagram when one
  falls outside.
- `bendSectionDiagram` draws the neutral axis only from a `kFactor` the host gives; a band
  (`kFactorMin` + `kFactorMax`) without it is drawn alone, with no centre line.
- A scene's `title` renders as `<title>` and its `description` as `<desc>`, both escaped.
