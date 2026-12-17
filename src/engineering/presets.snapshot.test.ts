import { describe, it, expect } from 'vitest';
import { renderToSvgString } from '../core/render.js';
import type { Scene } from '../core/types.js';
import { angleDiagram } from './angle.js';
import { bendSectionDiagram } from './bend-section.js';
import { threadProfileDiagram } from './thread-profile.js';
import { rectSectionDiagram } from './rect-section.js';
import { ringSectionDiagram } from './ring-section.js';
import { floorPlanDiagram } from './floor-plan.js';
import { gearMeshDiagram } from './gear-mesh.js';
import { boxLayoutDiagram } from './box-layout.js';
import { leaningMemberDiagram } from './leaning-member.js';
import { compositeSectionDiagram } from './composite-section.js';
import { normalCurveDiagram } from './normal-curve.js';
import { postureDiagram } from './posture.js';

/** One element per line, so a snapshot diff points at the node whose paint, dash or order changed. */
function svgOf(scene: Scene | null): string {
  if (!scene) throw new Error('expected a scene');
  return renderToSvgString(scene).replace(/></g, '>\n<') + '\n';
}

// Each preset is pinned with every optional layer switched on, so the snapshot covers the
// full paint, dash and drawing order the preset can emit.
describe('preset SVG snapshots', () => {
  it('angleDiagram', async () => {
    const svg = svgOf(angleDiagram({
      rays: [
        { angleDeg: 90, label: 'target 90°', style: 'dashed', tone: 'muted' },
        { angleDeg: 102.5, label: 'actual 102.5°', severity: 'warn' },
        { angleDeg: 30, label: 'reference 30°', tone: 'accent' },
      ],
      band: { fromDeg: 85, toDeg: 95, label: 'tolerance', severity: 'ok' },
      delta: { fromDeg: 90, toDeg: 102.5, label: '+12.5°' },
      baselineLabel: '0°',
      title: 'Angle',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/angle.svg');
  });

  it('bendSectionDiagram', async () => {
    const svg = svgOf(bendSectionDiagram({
      thicknessMm: 2,
      insideRadiusMm: 3,
      bendAngleDeg: 90,
      kFactor: 0.42,
      kFactorMin: 0.38,
      kFactorMax: 0.46,
      labels: { thickness: 't = 2 mm', insideRadius: 'Ri = 3 mm', bendAngle: '90°', neutralAxis: 'k = 0.42' },
      title: 'Bend section',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/bend-section.svg');
  });

  it('threadProfileDiagram', async () => {
    const svg = svgOf(threadProfileDiagram({
      pitchMm: 1.5,
      threadAngleDeg: 60,
      majorDiameterMm: 10,
      minorDiameterMm: 8.376,
      pitchDiameterMm: 9.026,
      wireDiameterMm: 0.866,
      labels: { pitch: 'P = 1.5', angle: '60°', major: 'd = 10', minor: 'd1 = 8.376', pitchDia: 'd2 = 9.026', overWires: 'M = 10.3' },
      title: 'Thread profile',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/thread-profile.svg');
  });

  it('rectSectionDiagram', async () => {
    const svg = svgOf(rectSectionDiagram({
      kind: 'strip',
      widthMm: 0.3,
      thicknessMm: 0.035,
      substrate: 'below',
      labels: { width: 'W = 0.3 mm', thickness: 'T = 0.035 mm', ratio: 'W/T = 8.6' },
      title: 'Rectangular section',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/rect-section.svg');
  });

  it('ringSectionDiagram', async () => {
    const svg = svgOf(ringSectionDiagram({
      outerDiameterMm: 200,
      innerDiameterMm: 110,
      referenceDiameterMm: 150,
      boltCircleDiameterMm: 170,
      boltCount: 8,
      extraLabels: ['PCD 170', '8 x M16'],
      labels: { outer: 'OD 200', inner: 'ID 110', wall: 'wall 45', note: 'face view', notToScale: 'not to scale' },
      title: 'Ring section',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/ring-section.svg');
  });

  it('floorPlanDiagram', async () => {
    const svg = svgOf(floorPlanDiagram({
      roomLengthM: 12,
      roomWidthM: 8,
      fixtureCount: 11,
      labels: { length: 'L = 12 m', width: 'W = 8 m' },
      title: 'Floor plan',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/floor-plan.svg');
  });

  it('gearMeshDiagram', async () => {
    const svg = svgOf(gearMeshDiagram({
      driver: { pitchDiameter: 40, tipDiameter: 44, rootDiameter: 35 },
      driven: { pitchDiameter: 80, tipDiameter: 84, rootDiameter: 75 },
      labels: { driver: 'z1 20 · d1 40', driven: 'z2 40 · d2 80', centerDistance: 'a 60', notToScale: 'not to scale' },
      title: 'Gear mesh',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/gear-mesh.svg');
  });

  it('boxLayoutDiagram', async () => {
    const boxes = [];
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) boxes.push({ x: col * 300, y: row * 200, length: 300, width: 200 });
    const svg = svgOf(boxLayoutDiagram({
      floorLength: 1200,
      floorWidth: 800,
      boxes,
      layers: 5,
      boxHeight: 300,
      deckHeight: 150,
      limitHeight: 1800,
      labels: { length: '1200 mm', width: '800 mm', height: '1650 mm', limit: 'limit 1800 mm' },
      title: 'Box layout',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/box-layout.svg');
  });

  it('leaningMemberDiagram', async () => {
    const svg = svgOf(leaningMemberDiagram({
      memberLength: 6,
      baseDistance: 1.5,
      height: Math.sqrt(6 * 6 - 1.5 * 1.5),
      band: { fromDeg: 70, toDeg: 80, label: 'Safe 70–80°', severity: 'ok' },
      severity: 'ok',
      labels: { length: '6.00 m', height: '5.81 m', base: '1.50 m', angle: '75.5°', ground: 'Ground' },
      title: 'Leaning member',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/leaning-member.svg');
  });

  it('compositeSectionDiagram', async () => {
    const svg = svgOf(compositeSectionDiagram({
      width: 100,
      height: 200,
      rects: [{ x: 0, y: 0, w: 100, h: 15 }, { x: 45, y: 15, w: 10, h: 170 }, { x: 0, y: 185, w: 100, h: 15 }],
      circles: [],
      holeRects: [{ x: 47, y: 90, w: 6, h: 20 }],
      dims: [
        { key: 'flangeWidth', x1: 0, y1: 200, x2: 100, y2: 200, orientation: 'horizontal' },
        { key: 'totalHeight', x1: 0, y1: 0, x2: 0, y2: 200, orientation: 'vertical' },
        { key: 'webThickness', x1: 45, y1: 100, x2: 55, y2: 100, orientation: 'horizontal', centered: true },
      ],
      labels: { flangeWidth: 'Flange width 100', totalHeight: 'Total height 200', webThickness: 'Web 10' },
      title: 'I-section',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/composite-section.svg');
  });

  it('normalCurveDiagram', async () => {
    const svg = svgOf(normalCurveDiagram({
      mean: 10.02,
      sigma: 0.05,
      lsl: 9.85,
      usl: 10.15,
      frame: { min: 9.6, max: 10.4, sigmaMin: 0.03 },
      labels: { mean: 'Mean 10.020', sigma: 'σ 0.050', lsl: 'LSL 9.850', usl: 'USL 10.150', outLow: '0.03 %', outHigh: '0.5 %' },
      title: 'Normal curve',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/normal-curve.svg');
  });

  it('postureDiagram', async () => {
    const svg = svgOf(postureDiagram({
      trunkDeg: 40, neckDeg: -10, kneeDeg: 20, upperArmDeg: 60, lowerArmDeg: 30, wristDeg: 10,
      severity: { trunkDeg: 'warn', neckDeg: 'ok', kneeDeg: 'ok', upperArmDeg: 'warn', lowerArmDeg: 'alarm', wristDeg: 'info' },
      labels: { trunkDeg: 'Trunk 40°', neckDeg: 'Neck -10°', kneeDeg: 'Knee 20°', upperArmDeg: 'Upper arm 60°', lowerArmDeg: 'Lower arm 30°', wristDeg: 'Wrist 10°' },
      title: 'Posture',
    }));
    await expect(svg).toMatchFileSnapshot('./__snapshots__/posture.svg');
  });
});
