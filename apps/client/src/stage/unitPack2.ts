import * as THREE from 'three';
import {
  createArchRibPart,
  createBevelExtrudePart,
  createChamferedHexPart,
  createCurvedBladePart,
  createFacetedCrystalPart,
  createGearWheelPart,
  createHexMirrorTilePart,
  createLathePart,
  createLoftSurfacePart,
  createOrganicShellPart,
  createTaperedTubePart,
  createTubePathPart,
  makeTransform,
  normalizeBoxUvs,
  trackGeo,
  type BespokeUnitBuilder,
  type GeometryPartSpec,
  type RgbTriple,
  type UnitBlueprintParts,
  type Vec3Tuple,
} from './unitBuilderCore.js';

function loft(
  out: UnitBlueprintParts,
  rings: readonly (readonly Vec3Tuple[])[],
  capEnds = true,
): THREE.BufferGeometry {
  return trackGeo(out, normalizeBoxUvs(createLoftSurfacePart(rings, capEnds)));
}

function shell(
  out: UnitBlueprintParts,
  uSegs: number,
  vSegs: number,
  sample: (u: number, v: number) => Vec3Tuple,
  wrapU = true,
): THREE.BufferGeometry {
  return trackGeo(out, normalizeBoxUvs(createOrganicShellPart(uSegs, vSegs, sample, wrapU)));
}

function tubePath(
  out: UnitBlueprintParts,
  points: readonly Vec3Tuple[],
  radius: number,
  tubSegs = 16,
  radSegs = 7,
  closed = false,
): THREE.BufferGeometry {
  return trackGeo(out, createTubePathPart(points, radius, tubSegs, radSegs, closed));
}

function taperedTube(
  out: UnitBlueprintParts,
  points: readonly Vec3Tuple[],
  rStart: number,
  rEnd: number,
  tubSegs = 12,
  radSegs = 7,
): THREE.BufferGeometry {
  return trackGeo(out, createTaperedTubePart(points, rStart, rEnd, tubSegs, radSegs));
}

function gear(
  out: UnitBlueprintParts,
  outerR: number,
  innerR: number,
  teeth: number,
  thickness: number,
  bevel = 0.007,
): THREE.BufferGeometry {
  return trackGeo(out, normalizeBoxUvs(createGearWheelPart(outerR, innerR, teeth, thickness, bevel)));
}

function archRib(
  out: UnitBlueprintParts,
  outerR: number,
  innerR: number,
  arcRad: number,
  thickness: number,
  bevel = 0,
): THREE.BufferGeometry {
  return trackGeo(out, normalizeBoxUvs(createArchRibPart(outerR, innerR, arcRad, thickness, bevel)));
}

function closedRingTube(
  out: UnitBlueprintParts,
  radius: number,
  tubeRadius: number,
  segs = 18,
  radSegs = 6,
): THREE.BufferGeometry {
  const pts: Vec3Tuple[] = [];
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    pts.push([Math.cos(a) * radius, 0, Math.sin(a) * radius]);
  }
  return tubePath(out, pts, tubeRadius, segs, radSegs, true);
}

function ringY(
  y: number,
  rx: number,
  rz: number,
  segs: number,
  cz = 0,
  mod?: (a: number) => readonly [number, number],
): Vec3Tuple[] {
  const pts: Vec3Tuple[] = [];
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const m = mod ? mod(a) : ([1, 1] as const);
    pts.push([Math.cos(a) * rx * m[0], y, cz + Math.sin(a) * rz * m[1]]);
  }
  return pts;
}

function ringZ(
  z: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  segs: number,
  mod?: (a: number) => readonly [number, number],
): Vec3Tuple[] {
  const pts: Vec3Tuple[] = [];
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const m = mod ? mod(a) : ([1, 1] as const);
    pts.push([cx + Math.cos(a) * rx * m[0], cy - Math.sin(a) * ry * m[1], z]);
  }
  return pts;
}

function triDiamondRingY(
  y: number,
  halfW: number,
  bowZ: number,
  sternZ: number,
  chamfer = 0.14,
): Vec3Tuple[] {
  const w1 = halfW * (1 - chamfer * 0.45);
  const bTip = bowZ;
  const bShoulder = bowZ * 0.42;
  const sShoulder = -sternZ * 0.56;
  const sTip = -sternZ;
  return [
    [halfW * chamfer * 0.55, y, bTip],
    [w1, y, bShoulder],
    [halfW, y, -sternZ * 0.08],
    [halfW * 0.72, y, sShoulder],
    [halfW * 0.24, y, sTip],
    [-halfW * 0.24, y, sTip],
    [-halfW * 0.72, y, sShoulder],
    [-halfW, y, -sternZ * 0.08],
    [-w1, y, bShoulder],
    [-halfW * chamfer * 0.55, y, bTip],
  ];
}

function makeSolidDish(
  out: UnitBlueprintParts,
  radius: number,
  depth: number,
  thick: number,
  uSegs = 14,
  vSegs = 6,
): THREE.BufferGeometry {
  return shell(
    out,
    uSegs,
    vSegs * 2,
    (u, v) => {
      const a = u * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const hexMod = 1 + 0.06 * Math.cos(a * 6);
      if (v <= 0.5) {
        const t = Math.max(0.04, v * 2);
        const r = radius * t * hexMod;
        const z = depth * t * t;
        return [ca * r, sa * r, z];
      }
      const t = Math.max(0.04, (1 - v) * 2);
      const r = radius * t * hexMod;
      const z = depth * t * t - thick * (0.65 + 0.35 * (1 - t));
      return [ca * r, sa * r, z];
    },
    true,
  );
}

function pushWingPair(
  out: UnitBlueprintParts,
  geo: THREE.BufferGeometry,
  px: number,
  py: number,
  pz: number,
  rx: number,
  ry: number,
  rz: number,
  sx = 1,
  sy = 1,
  sz = 1,
): void {
  out.wingParts.push(
    { geo, matrix: makeTransform(-px, py, pz, rx, ry, rz, sx, sy, sz) },
    { geo, matrix: makeTransform(px, py, pz, rx, -ry, -rz, -sx, sy, sz) },
  );
}

export const UNIT_PACK_2_BUILDERS: Readonly<Record<string, BespokeUnitBuilder>> = {
  S11(ctx, out) {
    out.moveStyle = 'gyro_orbit';
    const porcelain: RgbTriple = [0.95, 0.97, 1.0];
    const mistSilver: RgbTriple = [0.78, 0.85, 0.94];
    const deepSlate: RgbTriple = [0.18, 0.24, 0.34];
    const champGold: RgbTriple = [0.91, 0.77, 0.44];
    const iceCyan: RgbTriple = [0.36, 0.92, 1.0];
    const shieldCrystal: RgbTriple = [0.58, 0.94, 1.0];

    const lowerArkGeo = loft(out, [
      triDiamondRingY(0.38, 0.16, 0.22, 0.18, 0.16),
      triDiamondRingY(0.50, 0.34, 0.44, 0.34, 0.14),
      triDiamondRingY(0.64, 0.44, 0.56, 0.40, 0.12),
      triDiamondRingY(0.76, 0.40, 0.50, 0.36, 0.14),
    ]);
    out.armor.push({ geo: lowerArkGeo, colorRgb: porcelain });

    const waistDeckGeo = loft(out, [
      triDiamondRingY(0.75, 0.35, 0.44, 0.32, 0.15),
      triDiamondRingY(0.84, 0.32, 0.40, 0.30, 0.16),
      triDiamondRingY(0.92, 0.36, 0.45, 0.33, 0.14),
    ]);
    out.matte.push({ geo: waistDeckGeo, colorRgb: deepSlate });

    const upperArkGeo = loft(out, [
      triDiamondRingY(0.91, 0.42, 0.54, 0.38, 0.12),
      triDiamondRingY(1.04, 0.36, 0.48, 0.33, 0.12),
      triDiamondRingY(1.16, 0.24, 0.34, 0.24, 0.16),
      triDiamondRingY(1.24, 0.12, 0.18, 0.14, 0.20),
    ]);
    out.armor.push({ geo: upperArkGeo, colorRgb: porcelain });

    const prowCrestGeo = trackGeo(
      out,
      normalizeBoxUvs(
        createBevelExtrudePart(
          [
            [0, 0.48],
            [0.09, 0.18],
            [0.06, -0.24],
            [0, -0.34],
            [-0.06, -0.24],
            [-0.09, 0.18],
          ],
          0.08,
          0.012,
          0.012,
        ),
      ),
    );
    out.armor.push({
      geo: prowCrestGeo,
      matrix: makeTransform(0, 1.08, 0.16, Math.PI * 0.5 - 0.18, 0, 0),
      colorRgb: mistSilver,
    });

    const keelTrimGeo = archRib(out, 0.42, 0.36, Math.PI * 1.45, 0.032, 0);
    out.trim.push(
      { geo: keelTrimGeo, matrix: makeTransform(0, 0.65, 0.02, Math.PI * 0.5, 0, -Math.PI * 0.5), colorRgb: champGold },
      { geo: keelTrimGeo, matrix: makeTransform(0, 0.92, 0.02, Math.PI * 0.5, 0, -Math.PI * 0.5, 0.94, 0.94, 1), colorRgb: champGold },
    );

    const antigravRingGeo = trackGeo(
      out,
      createLathePart(
        [
          [0.14, 0.22],
          [0.26, 0.24],
          [0.34, 0.29],
          [0.28, 0.35],
          [0.16, 0.37],
          [0.10, 0.29],
        ],
        18,
      ),
    );
    out.matte.push({ geo: antigravRingGeo, colorRgb: deepSlate });

    const glowRingGeo = closedRingTube(out, 0.33, 0.022, 18, 6);
    out.energy.push(
      { geo: glowRingGeo, matrix: makeTransform(0, 0.28, 0), colorRgb: iceCyan },
      { geo: glowRingGeo, matrix: makeTransform(0, 0.84, 0.02, 0, 0, 0, 1.08, 0.8, 1.08), colorRgb: iceCyan },
    );

    const dorsalCrystalGeo = trackGeo(out, createFacetedCrystalPart(0.46, 0.12, 6, 0.68, 0.32, iceCyan, porcelain));
    out.crystal.push({
      geo: dorsalCrystalGeo,
      matrix: makeTransform(0, 1.38, -0.02),
      colorRgb: shieldCrystal,
    });

    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
      const sx = Math.cos(a);
      const sz = Math.sin(a);
      const ribGeo = tubePath(
        out,
        [
          [sx * 0.32, 0.96, sz * 0.32],
          [sx * 0.24, 1.24, sz * 0.24],
          [sx * 0.08, 1.48, sz * 0.08],
        ],
        0.02,
        10,
        6,
      );
      out.trim.push({ geo: ribGeo, colorRgb: champGold });
    }

    const shieldHexGeo = trackGeo(out, createHexMirrorTilePart(0.24, 0.026, 0.012, 0.018, shieldCrystal, iceCyan));
    const shieldFrameGeo = trackGeo(out, createChamferedHexPart(0.27, 0.03, 0, 0.205));
    const shieldHaloGeo = archRib(out, 0.255, 0.228, Math.PI * 1.35, 0.018, 0);
    const orbitArmor: GeometryPartSpec[] = [];
    const orbitTrim: GeometryPartSpec[] = [];
    const orbitEnergy: GeometryPartSpec[] = [];
    const orbitCrystal: GeometryPartSpec[] = [];

    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      const r = 0.56;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      const yaw = Math.atan2(px, pz);
      const m = makeTransform(px, 0, pz, -0.14, yaw, 0);
      orbitCrystal.push({ geo: shieldHexGeo, matrix: m, colorRgb: shieldCrystal });
      orbitArmor.push({ geo: shieldFrameGeo, matrix: m, colorRgb: porcelain });
      orbitTrim.push({
        geo: shieldHaloGeo,
        matrix: m.clone().multiply(makeTransform(0, 0, 0.02, 0, 0, Math.PI * 0.5)),
        colorRgb: champGold,
      });
      orbitEnergy.push({
        geo: shieldHaloGeo,
        matrix: m.clone().multiply(makeTransform(0, 0, 0.024, 0, 0, -Math.PI * 0.5, 0.84, 0.84, 1)),
        colorRgb: iceCyan,
      });
    }

    out.articulated.push({
      name: 'atlas_hex_shields',
      pivot: [0, 0.86, 0],
      motion: 'orbit_y',
      speed: 1.05,
      amp: 0.25,
      phase: 0,
      castBoost: 3.4,
      attackBoost: 1.8,
      armor: orbitArmor,
      trim: orbitTrim,
      energy: orbitEnergy,
      crystal: orbitCrystal,
    });

    const crownFinGeo = trackGeo(out, createCurvedBladePart(0.46, 0.12, 0.024, 0.12, 0.04, 8));
    pushWingPair(out, crownFinGeo, 0.28, 1.02, -0.22, -0.22, 0.34, 0.62);

    out.headTopLocalY = 1.66;
    out.weaponGlowHex = 0x38bdf8;
    out.crystalHex = 0x7dd3fc;
    out.crystalOpacity = 0.62;
    out.crystalIntensity = 0.68;
    void ctx;
  },

  S12(ctx, out) {
    out.moveStyle = 'hover_glide';
    const porcelain: RgbTriple = [0.96, 0.98, 1.0];
    const pearlBlue: RgbTriple = [0.80, 0.90, 0.99];
    const deepSlate: RgbTriple = [0.16, 0.23, 0.33];
    const roseGold: RgbTriple = [0.92, 0.78, 0.52];
    const dataCyan: RgbTriple = [0.32, 0.96, 0.98];
    const chordCrystal: RgbTriple = [0.64, 0.98, 1.0];

    const soundboxGeo = loft(out, [
      ringZ(-0.28, 0, 0.36, 0.12, 0.07, 10),
      ringZ(-0.10, 0, 0.42, 0.28, 0.12, 10),
      ringZ(0.10, 0, 0.44, 0.32, 0.13, 10),
      ringZ(0.28, 0, 0.42, 0.20, 0.09, 10),
      ringZ(0.42, 0, 0.38, 0.07, 0.04, 10),
    ]);
    out.armor.push({ geo: soundboxGeo, colorRgb: porcelain });

    const baseCavityGeo = trackGeo(
      out,
      createLathePart(
        [
          [0.06, 0.22],
          [0.20, 0.25],
          [0.26, 0.31],
          [0.18, 0.36],
        ],
        16,
      ),
    );
    out.matte.push({ geo: baseCavityGeo, colorRgb: deepSlate });

    const hoverArcGeo = closedRingTube(out, 0.27, 0.022, 16, 6);
    out.energy.push({
      geo: hoverArcGeo,
      matrix: makeTransform(0, 0.25, 0.02),
      colorRgb: dataCyan,
    });

    const upperLyreArchGeo = archRib(out, 0.52, 0.42, Math.PI * 1.08, 0.056, 0);
    const lowerLyreArchGeo = archRib(out, 0.48, 0.39, Math.PI * 0.96, 0.052, 0);
    out.armor.push(
      { geo: upperLyreArchGeo, matrix: makeTransform(0, 1.04, 0.02, 0, 0, Math.PI * 0.5), colorRgb: porcelain },
      { geo: lowerLyreArchGeo, matrix: makeTransform(0, 0.88, 0.02, 0, 0, -Math.PI * 0.5), colorRgb: pearlBlue },
    );

    const lyreTrimGeo = archRib(out, 0.55, 0.515, Math.PI * 1.02, 0.028, 0);
    out.trim.push(
      { geo: lyreTrimGeo, matrix: makeTransform(0, 1.04, 0.02, 0, 0, Math.PI * 0.5), colorRgb: roseGold },
      { geo: lyreTrimGeo, matrix: makeTransform(0, 0.88, 0.02, 0, 0, -Math.PI * 0.5, 0.92, 0.92, 1), colorRgb: roseGold },
    );

    for (const side of [-1, 1] as const) {
      const wingRings: Vec3Tuple[][] = [];
      for (let i = 0; i <= 7; i += 1) {
        const t = i / 7;
        const x = side * (0.24 + Math.sin(t * Math.PI * 0.88) * 0.34 + t * 0.04);
        const y = 0.42 + t * 1.08;
        const z = 0.04 - Math.sin(t * Math.PI) * 0.12 + t * 0.06;
        const rx = 0.046 * (1 - t * 0.45) + 0.012;
        const rz = 0.072 * Math.sin(t * Math.PI * 0.85 + 0.22);
        wingRings.push(ringY(y, rx, Math.max(0.018, rz), 8, z).map((p) => [p[0] + x, p[1], p[2]]));
      }
      out.armor.push({ geo: loft(out, wingRings, true), colorRgb: porcelain });

      const scrollTube = tubePath(
        out,
        [
          [side * 0.32, 0.48, 0.04],
          [side * 0.56, 0.90, -0.06],
          [side * 0.48, 1.34, -0.02],
          [side * 0.18, 1.56, 0.06],
        ],
        0.018,
        14,
        6,
      );
      out.trim.push({ geo: scrollTube, colorRgb: roseGold });
    }

    const pegGeo = trackGeo(
      out,
      createLathePart(
        [
          [0.008, 0],
          [0.018, 0.02],
          [0.012, 0.06],
          [0.022, 0.08],
          [0.004, 0.095],
        ],
        8,
      ),
    );
    for (let i = -3; i <= 3; i += 1) {
      const px = i * 0.082;
      const py = 1.48 - Math.abs(i) * 0.028;
      out.trim.push({
        geo: pegGeo,
        matrix: makeTransform(px, py, 0.02, 0, 0, -i * 0.08),
        colorRgb: roseGold,
      });
    }

    const stringsEnergy: GeometryPartSpec[] = [];
    const stringsCrystal: GeometryPartSpec[] = [];
    const stringNodeGeo = trackGeo(out, createFacetedCrystalPart(0.08, 0.022, 5, 0.5, 0.5, dataCyan, chordCrystal));
    for (let i = -3; i <= 3; i += 1) {
      const sx = i * 0.082;
      const halfLen = 0.44 - Math.abs(i) * 0.042;
      const strGeo = tubePath(
        out,
        [
          [sx, -halfLen, 0],
          [sx, 0, 0.018 * Math.cos(i * 0.6)],
          [sx, halfLen, 0],
        ],
        0.0085,
        8,
        5,
      );
      stringsEnergy.push({ geo: strGeo, colorRgb: dataCyan });
      if (i % 2 === 0) {
        stringsCrystal.push({
          geo: stringNodeGeo,
          matrix: makeTransform(sx, (i === 0 ? 0.14 : -0.10), 0.016),
          colorRgb: chordCrystal,
        });
      }
    }

    out.articulated.push({
      name: 'lyre_data_strings',
      pivot: [0, 0.96, 0.02],
      motion: 'bob_pulse',
      speed: 3.1,
      amp: 0.038,
      phase: 0.4,
      castBoost: 2.6,
      attackBoost: 1.9,
      armor: [],
      energy: stringsEnergy,
      crystal: stringsCrystal,
    });

    const forkU = tubePath(
      out,
      [
        [-0.085, 0.18, 0],
        [-0.082, 0.0, 0],
        [-0.042, -0.09, 0],
        [0, -0.11, 0],
        [0.042, -0.09, 0],
        [0.082, 0.0, 0],
        [0.085, 0.18, 0],
      ],
      0.018,
      16,
      6,
    );
    const forkStem = taperedTube(out, [[0, -0.11, 0], [0, -0.22, 0]], 0.02, 0.01, 6, 6);
    const forkCrystal = trackGeo(out, createFacetedCrystalPart(0.20, 0.056, 6, 0.56, 0.44, dataCyan, porcelain));
    const forkHalo = archRib(out, 0.16, 0.138, Math.PI * 1.92, 0.014, 0);

    out.articulated.push({
      name: 'lyre_tuning_fork',
      pivot: [0, 0.96, 0.03],
      motion: 'spin_y',
      speed: 1.85,
      amp: 0.25,
      phase: 0,
      castBoost: 3.2,
      attackBoost: 2.0,
      armor: [],
      trim: [
        { geo: forkU, colorRgb: roseGold },
        { geo: forkStem, colorRgb: roseGold },
      ],
      energy: [{ geo: forkHalo, matrix: makeTransform(0, 0.05, 0), colorRgb: dataCyan }],
      crystal: [{ geo: forkCrystal, matrix: makeTransform(0, 0.05, 0), colorRgb: chordCrystal }],
    });

    const harmonicWingGeo = trackGeo(out, createCurvedBladePart(0.50, 0.12, 0.022, 0.16, 0.05, 8));
    pushWingPair(out, harmonicWingGeo, 0.44, 1.06, -0.14, -0.16, 0.28, 0.52);

    out.headTopLocalY = 1.64;
    out.weaponGlowHex = 0x22d3ee;
    out.crystalHex = 0x67e8f9;
    out.crystalOpacity = 0.64;
    out.crystalIntensity = 0.72;
    void ctx;
  },

  S13(ctx, out) {
    out.moveStyle = 'aero_bank';
    const solarGold: RgbTriple = [0.96, 0.72, 0.22];
    const burnishedBrass: RgbTriple = [0.76, 0.50, 0.16];
    const carbonForge: RgbTriple = [0.16, 0.14, 0.13];
    const ivoryAccent: RgbTriple = [0.96, 0.92, 0.82];
    const coronaOrange: RgbTriple = [1.0, 0.56, 0.14];
    const flareCrystal: RgbTriple = [1.0, 0.84, 0.34];

    const starboardHull = loft(out, [
      ringZ(-0.48, 0.22, 0.76, 0.05, 0.05, 8),
      ringZ(-0.22, 0.25, 0.72, 0.11, 0.09, 8),
      ringZ(0.10, 0.23, 0.68, 0.12, 0.09, 8),
      ringZ(0.42, 0.18, 0.65, 0.08, 0.06, 8),
      ringZ(0.68, 0.13, 0.64, 0.024, 0.02, 8),
    ]);
    out.armor.push({ geo: starboardHull, colorRgb: solarGold });

    const portHull = loft(out, [
      ringZ(-0.56, -0.24, 0.78, 0.055, 0.055, 8),
      ringZ(-0.26, -0.26, 0.74, 0.12, 0.095, 8),
      ringZ(0.06, -0.24, 0.70, 0.11, 0.085, 8),
      ringZ(0.34, -0.20, 0.68, 0.065, 0.052, 8),
      ringZ(0.52, -0.17, 0.67, 0.02, 0.018, 8),
    ]);
    out.armor.push({ geo: portHull, colorRgb: burnishedBrass });

    const crossBridgeGeo = loft(out, [
      [
        [-0.24, 0.72, -0.18],
        [-0.24, 0.80, -0.12],
        [-0.24, 0.80, 0.16],
        [-0.24, 0.70, 0.20],
        [-0.24, 0.65, 0.02],
      ],
      [
        [0.0, 0.76, -0.12],
        [0.0, 0.88, -0.04],
        [0.0, 0.86, 0.24],
        [0.0, 0.72, 0.28],
        [0.0, 0.68, 0.08],
      ],
      [
        [0.24, 0.70, -0.08],
        [0.24, 0.79, -0.02],
        [0.24, 0.79, 0.24],
        [0.24, 0.69, 0.28],
        [0.24, 0.64, 0.10],
      ],
    ]);
    out.matte.push({ geo: crossBridgeGeo, colorRgb: carbonForge });

    const visorCrystalGeo = trackGeo(out, createFacetedCrystalPart(0.32, 0.09, 5, 0.64, 0.36, coronaOrange, flareCrystal));
    out.crystal.push({
      geo: visorCrystalGeo,
      matrix: makeTransform(0, 0.82, 0.28, Math.PI * 0.42, 0, 0),
      colorRgb: flareCrystal,
    });

    const nozzleGeo = trackGeo(
      out,
      createLathePart(
        [
          [0.032, 0],
          [0.056, 0.04],
          [0.046, 0.11],
          [0.068, 0.16],
          [0.052, 0.16],
          [0.030, 0.08],
        ],
        12,
      ),
    );
    const jetOffsets: readonly Vec3Tuple[] = [
      [-0.24, 0.78, -0.54],
      [-0.10, 0.86, -0.42],
      [0.10, 0.85, -0.38],
      [0.22, 0.76, -0.46],
    ];
    for (let i = 0; i < jetOffsets.length; i += 1) {
      const [jx, jy, jz] = jetOffsets[i]!;
      const manifoldGeo = tubePath(
        out,
        [
          [jx * 0.65, jy + 0.08, jz + 0.46],
          [jx * 0.88, jy + 0.06, jz + 0.22],
          [jx, jy, jz + 0.04],
        ],
        0.026,
        10,
        6,
      );
      out.trim.push({ geo: manifoldGeo, colorRgb: ivoryAccent });
      out.matte.push({
        geo: nozzleGeo,
        matrix: makeTransform(jx, jy, jz, -Math.PI * 0.5, 0, 0),
        colorRgb: carbonForge,
      });
      out.energy.push({
        geo: taperedTube(out, [[jx, jy, jz - 0.01], [jx, jy, jz - 0.16]], 0.036, 0.008, 6, 6),
        colorRgb: coronaOrange,
      });
    }

    const hullRibbonL = tubePath(out, [[-0.26, 0.74, 0.34], [-0.28, 0.76, -0.08], [-0.24, 0.78, -0.46]], 0.014, 10, 5);
    const hullRibbonR = tubePath(out, [[0.18, 0.68, 0.52], [0.26, 0.72, 0.08], [0.22, 0.76, -0.40]], 0.014, 10, 5);
    out.energy.push({ geo: hullRibbonL, colorRgb: coronaOrange }, { geo: hullRibbonR, colorRgb: coronaOrange });

    const buildScimitarSail = (side: -1 | 1, scaleLen: number, sweepBack: number): THREE.BufferGeometry => {
      const rings: Vec3Tuple[][] = [];
      for (let i = 0; i <= 8; i += 1) {
        const t = i / 8;
        const span = side * (0.08 + t * 0.64 * scaleLen);
        const rise = 0.02 + Math.pow(t, 0.82) * 0.54 * scaleLen;
        const zMid = -t * sweepBack + Math.sin(t * Math.PI) * 0.14;
        const chord = (0.28 * Math.sin(t * Math.PI * 0.85 + 0.18) + 0.03) * (1 - t * 0.35);
        const thick = 0.024 * (1 - t * 0.65);
        rings.push([
          [span, rise, zMid + chord * 0.58],
          [span, rise + thick, zMid + chord * 0.12],
          [span, rise + thick * 0.5, zMid - chord * 0.52],
          [span, rise - thick * 0.4, zMid - chord * 0.36],
          [span, rise - thick, zMid + chord * 0.10],
        ]);
      }
      return loft(out, rings, true);
    };

    const sailRGeo = buildScimitarSail(1, 1.04, 0.34);
    const sailLGeo = buildScimitarSail(-1, 0.92, 0.44);
    const sparArchGeo = archRib(out, 0.56, 0.50, Math.PI * 0.62, 0.026, 0.006);
    const veinR = tubePath(out, [[0.10, 0.04, 0.10], [0.40, 0.28, 0.02], [0.68, 0.54, -0.26]], 0.015, 12, 5);
    const veinL = tubePath(out, [[-0.10, 0.04, 0.06], [-0.36, 0.26, -0.04], [-0.62, 0.48, -0.34]], 0.015, 12, 5);

    out.articulated.push({
      name: 'icarus_scimitar_sails',
      pivot: [0, 0.86, -0.04],
      motion: 'wings_spread',
      speed: 2.2,
      amp: 0.42,
      phase: 0.2,
      castBoost: 2.6,
      attackBoost: 1.9,
      armor: [
        { geo: sailRGeo, colorRgb: solarGold },
        { geo: sailLGeo, colorRgb: solarGold },
      ],
      trim: [
        { geo: sparArchGeo, matrix: makeTransform(0.18, 0.12, -0.02, 0.22, -0.45, 0.68), colorRgb: ivoryAccent },
        { geo: sparArchGeo, matrix: makeTransform(-0.18, 0.10, -0.06, 0.26, 0.48, -0.68, -0.92, 0.92, 1), colorRgb: ivoryAccent },
      ],
      energy: [
        { geo: veinR, colorRgb: coronaOrange },
        { geo: veinL, colorRgb: coronaOrange },
      ],
      crystal: [
        { geo: sailRGeo, matrix: makeTransform(0.02, 0.015, -0.02, 0, 0, 0, 0.88, 0.88, 0.88), colorRgb: flareCrystal },
        { geo: sailLGeo, matrix: makeTransform(-0.02, 0.015, -0.02, 0, 0, 0, 0.88, 0.88, 0.88), colorRgb: flareCrystal },
      ],
    });

    const solarPinionGeo = trackGeo(out, createCurvedBladePart(0.56, 0.13, 0.024, 0.18, 0.05, 8));
    pushWingPair(out, solarPinionGeo, 0.28, 0.96, -0.26, -0.30, 0.28, 0.72);

    out.headTopLocalY = 1.56;
    out.weaponGlowHex = 0xf97316;
    out.crystalHex = 0xfde047;
    out.crystalOpacity = 0.58;
    out.crystalIntensity = 0.74;
    void ctx;
  },

  S14(ctx, out) {
    out.moveStyle = 'phase_blink';
    const starIndigo: RgbTriple = [0.22, 0.28, 0.56];
    const antiqueBronze: RgbTriple = [0.76, 0.56, 0.30];
    const brightBrass: RgbTriple = [0.92, 0.76, 0.42];
    const oilIron: RgbTriple = [0.14, 0.16, 0.24];
    const chronoCyan: RgbTriple = [0.32, 0.86, 1.0];
    const lensGlass: RgbTriple = [0.56, 0.82, 1.0];

    const abdomenGeo = loft(out, [
      ringZ(-0.56, 0, 0.62, 0.035, 0.03, 8),
      ringZ(-0.42, 0, 0.66, 0.11, 0.085, 8),
      ringZ(-0.24, 0, 0.74, 0.15, 0.115, 8),
      ringZ(-0.06, 0, 0.86, 0.14, 0.11, 8),
      ringZ(0.08, 0, 1.00, 0.16, 0.13, 8),
      ringZ(0.20, 0, 1.12, 0.13, 0.11, 8),
    ]);
    out.armor.push({ geo: abdomenGeo, colorRgb: starIndigo });

    const ribPlateGeo = archRib(out, 0.175, 0.135, Math.PI * 1.18, 0.034, 0);
    const segmentPos: readonly [number, number, number, number][] = [
      [-0.34, 0.70, -0.35, 0.84],
      [-0.20, 0.78, -0.45, 0.98],
      [-0.04, 0.90, -0.58, 1.04],
      [0.10, 1.04, -0.62, 1.08],
    ];
    for (const [sz, sy, rx, sc] of segmentPos) {
      out.trim.push({
        geo: ribPlateGeo,
        matrix: makeTransform(0, sy, sz, rx, 0, Math.PI * 0.5, sc, sc, 1),
        colorRgb: antiqueBronze,
      });
    }

    const chestCageGeo = archRib(out, 0.21, 0.17, Math.PI * 1.65, 0.042, 0);
    out.trim.push(
      { geo: chestCageGeo, matrix: makeTransform(-0.11, 0.94, 0.12, 0, Math.PI * 0.5, 0), colorRgb: antiqueBronze },
      { geo: chestCageGeo, matrix: makeTransform(0.11, 0.94, 0.12, 0, Math.PI * 0.5, 0), colorRgb: antiqueBronze },
    );

    const chestWindowGeo = shell(
      out,
      10,
      6,
      (u, v) => {
        const a = (u - 0.5) * Math.PI * 1.15;
        const y = (v - 0.5) * 0.26;
        const r = 0.175 * (1 - Math.abs(v - 0.5) * 0.35);
        return [Math.sin(a) * r, y, Math.cos(a) * r];
      },
      false,
    );
    out.crystal.push({
      geo: chestWindowGeo,
      matrix: makeTransform(0, 0.94, 0.12),
      colorRgb: lensGlass,
    });

    const mantisHeadGeo = loft(out, [
      ringY(1.24, 0.06, 0.08, 6, 0.25),
      ringY(1.34, 0.13, 0.14, 6, 0.28),
      ringY(1.42, 0.09, 0.11, 6, 0.25),
    ]);
    out.armor.push({ geo: mantisHeadGeo, colorRgb: antiqueBronze });

    const eyeGeo = trackGeo(out, createFacetedCrystalPart(0.08, 0.042, 6, 0.5, 0.5, chronoCyan, lensGlass));
    out.energy.push(
      { geo: eyeGeo, matrix: makeTransform(-0.095, 1.35, 0.34, 0.2, 0.3, 0.3), colorRgb: chronoCyan },
      { geo: eyeGeo, matrix: makeTransform(0.095, 1.35, 0.34, 0.2, -0.3, -0.3), colorRgb: chronoCyan },
    );

    for (const side of [-1, 1] as const) {
      const antGeo = taperedTube(
        out,
        [
          [side * 0.05, 1.40, 0.32],
          [side * 0.14, 1.54, 0.40],
          [side * 0.24, 1.60, 0.26],
        ],
        0.012,
        0.004,
        10,
        5,
      );
      out.trim.push({ geo: antGeo, colorRgb: brightBrass });

      const frontLegGeo = tubePath(
        out,
        [
          [side * 0.14, 0.78, 0.04],
          [side * 0.34, 0.66, 0.18],
          [side * 0.42, 0.38, 0.26],
          [side * 0.36, 0.19, 0.30],
        ],
        0.022,
        12,
        6,
      );
      const rearLegGeo = tubePath(
        out,
        [
          [side * 0.14, 0.72, -0.18],
          [side * 0.38, 0.62, -0.28],
          [side * 0.44, 0.36, -0.36],
          [side * 0.38, 0.19, -0.40],
        ],
        0.024,
        12,
        6,
      );
      out.matte.push({ geo: frontLegGeo, colorRgb: oilIron }, { geo: rearLegGeo, colorRgb: oilIron });
    }

    const mainGearGeo = gear(out, 0.145, 0.052, 10, 0.024, 0);
    const subGearGeo = gear(out, 0.088, 0.028, 7, 0.028, 0);
    const gearCoreGeo = archRib(out, 0.068, 0.048, Math.PI * 1.94, 0.022, 0);

    out.articulated.push({
      name: 'chronos_chest_gears',
      pivot: [0, 0.94, 0.15],
      motion: 'spin_z',
      speed: 2.8,
      amp: 0.3,
      phase: 0,
      castBoost: 3.8,
      attackBoost: 2.4,
      armor: [],
      trim: [
        { geo: mainGearGeo, colorRgb: brightBrass },
        { geo: subGearGeo, matrix: makeTransform(0, 0, 0.03, 0, 0, 0.28), colorRgb: antiqueBronze },
      ],
      energy: [{ geo: gearCoreGeo, matrix: makeTransform(0, 0, 0.035), colorRgb: chronoCyan }],
    });

    const armUpperL = tubePath(out, [[-0.14, 0.02, -0.04], [-0.26, -0.02, 0.10], [-0.24, -0.12, 0.20]], 0.026, 10, 6);
    const armUpperR = tubePath(out, [[0.14, 0.05, -0.04], [0.26, 0.03, 0.12], [0.24, -0.04, 0.22]], 0.026, 10, 6);
    const moonBladeGeo = trackGeo(out, createCurvedBladePart(0.44, 0.12, 0.026, 0.20, 0.055, 8));
    const moonEdgeGeo = archRib(out, 0.22, 0.19, Math.PI * 0.78, 0.014, 0);

    out.articulated.push({
      name: 'chronos_moon_blades',
      pivot: [0, 1.06, 0.14],
      motion: 'hammer_slam',
      speed: 2.0,
      amp: 0.28,
      phase: 0.3,
      castBoost: 2.5,
      attackBoost: 2.8,
      armor: [
        { geo: moonBladeGeo, matrix: makeTransform(-0.24, -0.12, 0.18, Math.PI * 0.42, 0.26, 0.28), colorRgb: starIndigo },
        { geo: moonBladeGeo, matrix: makeTransform(0.24, -0.04, 0.20, Math.PI * 0.34, -0.26, -0.28, -1, 1, 1), colorRgb: starIndigo },
      ],
      trim: [
        { geo: armUpperL, colorRgb: antiqueBronze },
        { geo: armUpperR, colorRgb: antiqueBronze },
      ],
      energy: [
        { geo: moonEdgeGeo, matrix: makeTransform(-0.24, -0.14, 0.30, 0.22, Math.PI * 0.5, 0.28), colorRgb: chronoCyan },
        { geo: moonEdgeGeo, matrix: makeTransform(0.24, -0.06, 0.32, 0.16, -Math.PI * 0.5, -0.28), colorRgb: chronoCyan },
      ],
    });

    const mantisWingGeo = trackGeo(out, createCurvedBladePart(0.48, 0.12, 0.022, 0.16, 0.05, 8));
    pushWingPair(out, mantisWingGeo, 0.20, 1.02, -0.18, -0.35, 0.28, 0.42);

    out.headTopLocalY = 1.60;
    out.weaponGlowHex = 0x38bdf8;
    out.crystalHex = 0x818cf8;
    out.crystalOpacity = 0.56;
    out.crystalIntensity = 0.68;
    void ctx;
  },

  S15(ctx, out) {
    out.moveStyle = 'jelly_pulse';
    const glacierBlue: RgbTriple = [0.44, 0.78, 0.96];
    const frostWhite: RgbTriple = [0.88, 0.96, 1.0];
    const abyssalNavy: RgbTriple = [0.10, 0.20, 0.34];
    const iceTrim: RgbTriple = [0.68, 0.88, 0.98];
    const sonarCyan: RgbTriple = [0.18, 0.96, 0.92];
    const iceCrystal: RgbTriple = [0.60, 0.96, 1.0];

    const mantaBodyGeo = shell(
      out,
      16,
      12,
      (u, v) => {
        const a = u * Math.PI * 2;
        const z = -0.52 + v * 1.12;
        const profile = Math.sin(Math.pow(v, 0.78) * Math.PI);
        const rx = 0.03 + profile * 0.29;
        const ryTop = 0.025 + profile * 0.165;
        const ryBot = 0.025 + profile * 0.095;
        const sa = Math.sin(a);
        const yOff = sa >= 0 ? sa * ryTop : sa * ryBot;
        const spineCamber = Math.sin(v * Math.PI) * 0.06;
        return [Math.cos(a) * rx, 0.74 + spineCamber + yOff, z];
      },
      true,
    );
    out.armor.push({ geo: mantaBodyGeo, colorRgb: glacierBlue });

    const prowRamGeo = loft(out, [
      [
        [-0.24, 0.74, 0.36],
        [-0.14, 0.84, 0.40],
        [0, 0.86, 0.44],
        [0.14, 0.84, 0.40],
        [0.24, 0.74, 0.36],
        [0.12, 0.66, 0.40],
        [-0.12, 0.66, 0.40],
      ],
      [
        [-0.18, 0.73, 0.56],
        [-0.08, 0.80, 0.60],
        [0, 0.82, 0.64],
        [0.08, 0.80, 0.60],
        [0.18, 0.73, 0.56],
        [0.08, 0.68, 0.58],
        [-0.08, 0.68, 0.58],
      ],
      [
        [-0.08, 0.74, 0.68],
        [-0.03, 0.77, 0.70],
        [0, 0.78, 0.72],
        [0.03, 0.77, 0.70],
        [0.08, 0.74, 0.68],
        [0.03, 0.72, 0.68],
        [-0.03, 0.72, 0.68],
      ],
    ]);
    out.trim.push({ geo: prowRamGeo, colorRgb: frostWhite });

    const dorsalLouverGeo = archRib(out, 0.16, 0.11, Math.PI * 0.86, 0.026, 0.006);
    for (let i = 0; i < 4; i += 1) {
      const lz = 0.16 - i * 0.14;
      const ly = 0.88 - i * 0.02;
      const sc = 1 - i * 0.12;
      out.matte.push({
        geo: dorsalLouverGeo,
        matrix: makeTransform(0, ly, lz, 0.38, 0, Math.PI * 0.5, sc, sc, 1),
        colorRgb: abyssalNavy,
      });
    }

    const sonarDomeGeo = trackGeo(out, createFacetedCrystalPart(0.16, 0.11, 8, 0.62, 0.38, sonarCyan, iceCrystal));
    out.crystal.push({
      geo: sonarDomeGeo,
      matrix: makeTransform(0, 0.88, 0.30, 0.22, 0, 0),
      colorRgb: iceCrystal,
    });

    for (const side of [-1, 1] as const) {
      const hornGeo = taperedTube(
        out,
        [
          [side * 0.16, 0.74, 0.44],
          [side * 0.24, 0.72, 0.60],
          [side * 0.20, 0.74, 0.74],
        ],
        0.034,
        0.012,
        8,
        6,
      );
      out.armor.push({ geo: hornGeo, colorRgb: frostWhite });

      const tailGeo = taperedTube(
        out,
        [
          [side * 0.08, 0.74, -0.38],
          [side * 0.16, 0.66, -0.52],
          [side * 0.07, 0.56, -0.64],
          [side * 0.14, 0.46, -0.72],
        ],
        0.024,
        0.007,
        12,
        6,
      );
      out.matte.push({ geo: tailGeo, colorRgb: abyssalNavy });

      const tailGlowGeo = tubePath(
        out,
        [
          [side * 0.08, 0.76, -0.40],
          [side * 0.16, 0.68, -0.52],
          [side * 0.08, 0.58, -0.66],
        ],
        0.01,
        10,
        5,
      );
      out.energy.push({ geo: tailGlowGeo, colorRgb: sonarCyan });
    }

    const buildMantaWing = (side: -1 | 1): THREE.BufferGeometry => {
      const rings: Vec3Tuple[][] = [];
      for (let i = 0; i <= 7; i += 1) {
        const t = i / 7;
        const x = side * (0.02 + t * 0.48);
        const zLead = 0.28 - t * 0.44 - t * t * 0.12;
        const zTrail = -0.34 - t * 0.10 + t * t * 0.20;
        const zMid = (zLead + zTrail) * 0.5;
        const yArch = Math.sin(t * Math.PI * 0.85) * 0.055 - t * 0.04;
        const thick = 0.068 * Math.pow(1 - t, 0.72) + 0.009;
        rings.push([
          [x, yArch, zLead],
          [x, yArch + thick, zMid + (zLead - zMid) * 0.35],
          [x, yArch + thick * 0.55, zTrail],
          [x, yArch - thick * 0.45, zMid],
        ]);
      }
      return loft(out, rings, true);
    };

    const wingLGeo = buildMantaWing(-1);
    const wingRGeo = buildMantaWing(1);
    const edgeL = taperedTube(out, [[-0.02, 0.01, 0.28], [-0.26, 0.04, 0.04], [-0.50, -0.02, -0.26]], 0.026, 0.01, 10, 6);
    const edgeR = taperedTube(out, [[0.02, 0.01, 0.28], [0.26, 0.04, 0.04], [0.50, -0.02, -0.26]], 0.026, 0.01, 10, 6);
    const veinL = tubePath(out, [[-0.06, 0.05, 0.06], [-0.26, 0.07, -0.08], [-0.45, 0.01, -0.24]], 0.012, 8, 5);
    const veinR = tubePath(out, [[0.06, 0.05, 0.06], [0.26, 0.07, -0.08], [0.45, 0.01, -0.24]], 0.012, 8, 5);

    out.articulated.push(
      {
        name: 'manta_wing_left',
        pivot: [-0.22, 0.76, 0.02],
        motion: 'flap_left',
        speed: 2.35,
        amp: 0.26,
        phase: 0,
        castBoost: 2.4,
        attackBoost: 1.8,
        armor: [{ geo: wingLGeo, colorRgb: glacierBlue }],
        trim: [{ geo: edgeL, colorRgb: iceTrim }],
        energy: [{ geo: veinL, colorRgb: sonarCyan }],
        crystal: [{ geo: wingLGeo, matrix: makeTransform(-0.04, 0.012, -0.02, 0, 0, 0, 0.72, 0.72, 0.72), colorRgb: iceCrystal }],
      },
      {
        name: 'manta_wing_right',
        pivot: [0.22, 0.76, 0.02],
        motion: 'flap_right',
        speed: 2.35,
        amp: 0.26,
        phase: 0,
        castBoost: 2.4,
        attackBoost: 1.8,
        armor: [{ geo: wingRGeo, colorRgb: glacierBlue }],
        trim: [{ geo: edgeR, colorRgb: iceTrim }],
        energy: [{ geo: veinR, colorRgb: sonarCyan }],
        crystal: [{ geo: wingRGeo, matrix: makeTransform(0.04, 0.012, -0.02, 0, 0, 0, 0.72, 0.72, 0.72), colorRgb: iceCrystal }],
      },
    );

    const hydroFinGeo = trackGeo(out, createCurvedBladePart(0.46, 0.14, 0.024, 0.14, 0.04, 8));
    pushWingPair(out, hydroFinGeo, 0.34, 0.86, -0.18, -0.22, 0.38, 0.84);

    out.headTopLocalY = 1.32;
    out.weaponGlowHex = 0x2dd4bf;
    out.crystalHex = 0x67e8f9;
    out.crystalOpacity = 0.60;
    out.crystalIntensity = 0.66;
    void ctx;
  },

  S17(ctx, out) {
    out.moveStyle = 'gyro_orbit';
    const obsidian: RgbTriple = [0.11, 0.10, 0.16];
    const voidSlate: RgbTriple = [0.20, 0.18, 0.28];
    const paleGold: RgbTriple = [0.84, 0.72, 0.48];
    const antiMagenta: RgbTriple = [0.96, 0.24, 0.82];
    const violetArc: RgbTriple = [0.68, 0.30, 1.0];
    const antiCrystal: RgbTriple = [0.92, 0.44, 0.96];

    const basePedestalGeo = trackGeo(
      out,
      createLathePart(
        [
          [0.18, 0.20],
          [0.44, 0.22],
          [0.48, 0.28],
          [0.38, 0.36],
          [0.24, 0.38],
          [0.14, 0.30],
        ],
        12,
      ),
    );
    out.armor.push({ geo: basePedestalGeo, colorRgb: obsidian });

    const crownApertureGeo = trackGeo(out, createChamferedHexPart(0.38, 0.064, 0, 0.24));
    out.armor.push({
      geo: crownApertureGeo,
      matrix: makeTransform(0, 1.48, 0, Math.PI * 0.5, 0, 0),
      colorRgb: obsidian,
    });

    const ringGlowGeo = closedRingTube(out, 0.37, 0.02, 16, 6);
    out.energy.push(
      { geo: ringGlowGeo, matrix: makeTransform(0, 0.32, 0), colorRgb: violetArc },
      { geo: ringGlowGeo, matrix: makeTransform(0, 1.48, 0, 0, 0, 0, 0.92, 1, 0.92), colorRgb: antiMagenta },
    );

    const pillarArchGeo = archRib(out, 0.68, 0.59, Math.PI * 0.64, 0.068, 0);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const sx = Math.cos(a);
      const sz = Math.sin(a);
      const yaw = Math.atan2(sx, sz);

      out.armor.push({
        geo: pillarArchGeo,
        matrix: makeTransform(sx * 0.08, 0.89, sz * 0.08, 0, yaw + Math.PI * 0.5, 0),
        colorRgb: obsidian,
      });

      const coilGeo = tubePath(
        out,
        [
          [sx * 0.42, 0.34, sz * 0.42],
          [sx * 0.54, 0.62, sz * 0.54],
          [sx * 0.56, 0.90, sz * 0.56],
          [sx * 0.50, 1.18, sz * 0.50],
          [sx * 0.36, 1.46, sz * 0.36],
        ],
        0.02,
        14,
        6,
      );
      out.trim.push({ geo: coilGeo, colorRgb: paleGold });

      const innerConduit = tubePath(
        out,
        [
          [sx * 0.34, 0.38, sz * 0.34],
          [sx * 0.44, 0.90, sz * 0.44],
          [sx * 0.30, 1.42, sz * 0.30],
        ],
        0.012,
        10,
        5,
      );
      out.energy.push({ geo: innerConduit, colorRgb: violetArc });
    }

    const emitterCapGeo = trackGeo(out, createFacetedCrystalPart(0.18, 0.055, 4, 0.65, 0.35, antiMagenta, violetArc));
    out.matte.push(
      { geo: taperedTube(out, [[-0.24, 0.88, 0.36], [-0.24, 0.88, 0.56]], 0.042, 0.022, 6, 6), colorRgb: voidSlate },
      { geo: taperedTube(out, [[0.24, 0.88, 0.36], [0.24, 0.88, 0.56]], 0.042, 0.022, 6, 6), colorRgb: voidSlate },
    );
    out.energy.push(
      { geo: emitterCapGeo, matrix: makeTransform(-0.24, 0.88, 0.58, Math.PI * 0.5, 0, 0), colorRgb: antiMagenta },
      { geo: emitterCapGeo, matrix: makeTransform(0.24, 0.88, 0.58, Math.PI * 0.5, 0, 0), colorRgb: antiMagenta },
    );

    const upperPyramid = trackGeo(out, createFacetedCrystalPart(0.42, 0.16, 4, 0.32, 0.68, antiMagenta, obsidian));
    const lowerPyramid = trackGeo(out, createFacetedCrystalPart(0.42, 0.16, 4, 0.68, 0.32, obsidian, antiMagenta));
    const gimbalRibGeo = closedRingTube(out, 0.225, 0.014, 16, 5);

    out.articulated.push({
      name: 'dirac_antihydrogen_pyramids',
      pivot: [0, 0.90, 0],
      motion: 'spin_y',
      speed: 2.6,
      amp: 0.35,
      phase: 0,
      castBoost: 4.0,
      attackBoost: 2.5,
      armor: [
        { geo: upperPyramid, matrix: makeTransform(0, 0.24, 0), colorRgb: obsidian },
        { geo: lowerPyramid, matrix: makeTransform(0, -0.24, 0), colorRgb: obsidian },
      ],
      trim: [
        { geo: gimbalRibGeo, matrix: makeTransform(0, 0.22, 0), colorRgb: paleGold },
        { geo: gimbalRibGeo, matrix: makeTransform(0, -0.22, 0), colorRgb: paleGold },
      ],
      crystal: [
        { geo: upperPyramid, matrix: makeTransform(0, 0.24, 0, 0, Math.PI * 0.25, 0, 0.82, 0.82, 0.82), colorRgb: antiCrystal },
        { geo: lowerPyramid, matrix: makeTransform(0, -0.24, 0, 0, Math.PI * 0.25, 0, 0.82, 0.82, 0.82), colorRgb: antiCrystal },
      ],
    });

    const arcPoints: Vec3Tuple[] = [];
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      const r = 0.28 + 0.032 * Math.sin(a * 4);
      const y = 0.045 * Math.cos(a * 4);
      arcPoints.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    const plasmaLoopGeo = tubePath(out, arcPoints, 0.018, 28, 6, true);
    const sparkCoreGeo = trackGeo(out, createFacetedCrystalPart(0.14, 0.068, 6, 0.5, 0.5, antiMagenta, violetArc));

    out.articulated.push({
      name: 'dirac_antimatter_arc_ring',
      pivot: [0, 0.90, 0],
      motion: 'bob_pulse',
      speed: 3.4,
      amp: 0.055,
      phase: 0.8,
      castBoost: 3.0,
      attackBoost: 2.2,
      armor: [],
      energy: [
        { geo: plasmaLoopGeo, colorRgb: antiMagenta },
        { geo: sparkCoreGeo, colorRgb: violetArc },
      ],
      crystal: [
        { geo: plasmaLoopGeo, matrix: makeTransform(0, 0, 0, 0.24, 0.4, 0, 0.86, 0.86, 0.86), colorRgb: antiCrystal },
      ],
    });

    const voidBladeGeo = trackGeo(out, createCurvedBladePart(0.50, 0.12, 0.024, 0.16, 0.05, 8));
    pushWingPair(out, voidBladeGeo, 0.40, 1.04, -0.22, -0.20, 0.34, 0.58);

    out.headTopLocalY = 1.62;
    out.weaponGlowHex = 0xe879f9;
    out.crystalHex = 0xd946ef;
    out.crystalOpacity = 0.64;
    out.crystalIntensity = 0.78;
    void ctx;
  },

  S18(ctx, out) {
    out.moveStyle = 'aero_bank';
    const jadeLacquer: RgbTriple = [0.14, 0.64, 0.48];
    const celadonLight: RgbTriple = [0.46, 0.84, 0.68];
    const antiqueBronze: RgbTriple = [0.76, 0.58, 0.32];
    const darkBronze: RgbTriple = [0.22, 0.20, 0.18];
    const gateEmerald: RgbTriple = [0.24, 0.98, 0.72];
    const jadeCrystal: RgbTriple = [0.48, 0.98, 0.80];

    const skiffHullGeo = loft(out, [
      ringZ(-0.18, 0, 0.68, 0.22, 0.10, 10),
      ringZ(0.06, 0, 0.66, 0.24, 0.11, 10),
      ringZ(0.30, 0, 0.66, 0.15, 0.08, 10),
      ringZ(0.50, 0, 0.68, 0.06, 0.04, 10),
      ringZ(0.64, 0, 0.70, 0.018, 0.014, 10),
    ]);
    out.armor.push({ geo: skiffHullGeo, colorRgb: jadeLacquer });

    const deckInlayGeo = loft(out, [
      ringZ(-0.14, 0, 0.76, 0.13, 0.032, 8),
      ringZ(0.12, 0, 0.75, 0.14, 0.036, 8),
      ringZ(0.40, 0, 0.73, 0.055, 0.022, 8),
    ]);
    out.trim.push({ geo: deckInlayGeo, colorRgb: celadonLight });

    const prowKeelGeo = tubePath(
      out,
      [
        [0, 0.56, 0.04],
        [0, 0.58, 0.36],
        [0, 0.69, 0.66],
      ],
      0.022,
      10,
      6,
    );
    out.trim.push({ geo: prowKeelGeo, colorRgb: antiqueBronze });

    const calibratorNozzle = trackGeo(
      out,
      createLathePart(
        [
          [0.018, 0],
          [0.038, 0.03],
          [0.032, 0.09],
          [0.046, 0.13],
          [0.014, 0.14],
        ],
        10,
      ),
    );
    const tailGemGeo = trackGeo(out, createFacetedCrystalPart(0.14, 0.038, 5, 0.6, 0.4, gateEmerald, jadeCrystal));
    const canardGeo = trackGeo(out, createCurvedBladePart(0.36, 0.10, 0.02, 0.14, 0.035, 8));

    for (const side of [-1, 1] as const) {
      const tailRings: Vec3Tuple[][] = [];
      for (let i = 0; i <= 6; i += 1) {
        const t = i / 6;
        const x = side * (0.12 + t * 0.28 + t * t * 0.08);
        const y = 0.68 + t * 0.10;
        const z = -0.10 - t * 0.48;
        const rx = 0.062 * (1 - t * 0.62) + 0.012;
        const ry = 0.042 * (1 - t * 0.65) + 0.008;
        tailRings.push(ringZ(z, x, y, rx, ry, 8));
      }
      out.armor.push({ geo: loft(out, tailRings, true), colorRgb: jadeLacquer });

      const tailTrimTube = tubePath(
        out,
        [
          [side * 0.14, 0.72, -0.10],
          [side * 0.28, 0.75, -0.38],
          [side * 0.44, 0.80, -0.56],
        ],
        0.014,
        10,
        5,
      );
      out.trim.push({ geo: tailTrimTube, colorRgb: antiqueBronze });

      out.matte.push({
        geo: calibratorNozzle,
        matrix: makeTransform(side * 0.46, 0.78, -0.56, -Math.PI * 0.5, side * 0.16, 0),
        colorRgb: darkBronze,
      });
      out.energy.push({
        geo: tailGemGeo,
        matrix: makeTransform(side * 0.48, 0.78, -0.64, -Math.PI * 0.5, side * 0.16, 0),
        colorRgb: gateEmerald,
      });

      out.armor.push({
        geo: canardGeo,
        matrix: makeTransform(side * 0.16, 0.66, 0.22, Math.PI * 0.5, side * 0.26, -side * 1.18, side, 1, 1),
        colorRgb: celadonLight,
      });
    }

    const cradleArchGeo = archRib(out, 0.36, 0.31, Math.PI * 0.88, 0.036, 0.008);
    out.matte.push({
      geo: cradleArchGeo,
      matrix: makeTransform(0, 1.12, -0.06, 0, 0, -Math.PI * 0.5),
      colorRgb: darkBronze,
    });
    const mastStrutGeo = taperedTube(out, [[0, 0.74, -0.06], [0, 0.84, -0.06]], 0.052, 0.036, 6, 8);
    const ventralFinGeo = trackGeo(
      out,
      normalizeBoxUvs(
        createBevelExtrudePart(
          [
            [0, 0.32],
            [0.06, 0.08],
            [0.04, -0.22],
            [0, -0.32],
            [-0.04, -0.22],
            [-0.06, 0.08],
          ],
          0.026,
          0.006,
          0.006,
        ),
      ),
    );
    const hoverGlideRing = closedRingTube(out, 0.22, 0.015, 16, 6);
    out.trim.push(
      { geo: mastStrutGeo, colorRgb: antiqueBronze },
      { geo: ventralFinGeo, matrix: makeTransform(0, 0.50, 0.06, Math.PI * 0.5, 0, Math.PI * 0.5), colorRgb: antiqueBronze },
    );
    out.energy.push({
      geo: hoverGlideRing,
      matrix: makeTransform(0, 0.42, 0.04),
      colorRgb: gateEmerald,
    });

    const gateOuterGeo = archRib(out, 0.34, 0.27, Math.PI * 1.98, 0.04, 0);
    const gateGearGeo = gear(out, 0.28, 0.235, 14, 0.022, 0);
    const gateIrisGeo = archRib(out, 0.235, 0.20, Math.PI * 1.98, 0.016, 0);
    const chevronGeo = trackGeo(out, createFacetedCrystalPart(0.11, 0.042, 4, 0.55, 0.45, gateEmerald, jadeCrystal));

    const gateTrim: GeometryPartSpec[] = [
      { geo: gateOuterGeo, colorRgb: antiqueBronze },
      { geo: gateGearGeo, colorRgb: celadonLight },
    ];
    const gateCrystal: GeometryPartSpec[] = [];
    const gateEnergy: GeometryPartSpec[] = [{ geo: gateIrisGeo, colorRgb: gateEmerald }];

    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      const cx = Math.cos(a) * 0.31;
      const cy = Math.sin(a) * 0.31;
      gateCrystal.push({
        geo: chevronGeo,
        matrix: makeTransform(cx, cy, 0.018, 0, 0, a - Math.PI * 0.5),
        colorRgb: jadeCrystal,
      });
    }

    out.articulated.push({
      name: 'qingyuan_stargate_ring',
      pivot: [0, 1.16, -0.06],
      motion: 'spin_z',
      speed: 1.55,
      amp: 0.3,
      phase: 0,
      castBoost: 3.4,
      attackBoost: 2.0,
      armor: [],
      trim: gateTrim,
      energy: gateEnergy,
      crystal: gateCrystal,
    });

    const swallowWingGeo = trackGeo(out, createCurvedBladePart(0.54, 0.12, 0.022, 0.18, 0.05, 8));
    pushWingPair(out, swallowWingGeo, 0.32, 0.92, -0.16, -0.18, 0.32, 0.64);

    out.headTopLocalY = 1.56;
    out.weaponGlowHex = 0x34d399;
    out.crystalHex = 0x6ee7b7;
    out.crystalOpacity = 0.62;
    out.crystalIntensity = 0.72;
    void ctx;
  },

  S19(ctx, out) {
    out.moveStyle = 'gyro_orbit';
    const forgedGold: RgbTriple = [0.92, 0.68, 0.22];
    const brightGold: RgbTriple = [1.0, 0.84, 0.42];
    const furnaceIron: RgbTriple = [0.18, 0.15, 0.14];
    const copperBronze: RgbTriple = [0.76, 0.44, 0.18];
    const solarFlare: RgbTriple = [1.0, 0.68, 0.14];
    const prismCrystal: RgbTriple = [1.0, 0.90, 0.46];

    const legAngles: readonly number[] = [Math.PI * 0.18, Math.PI * 0.82, -Math.PI * 0.5];
    for (const a of legAngles) {
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const legRings: Vec3Tuple[][] = [];
      for (let i = 0; i <= 4; i += 1) {
        const t = i / 4;
        const r = 0.56 * (1 - t) + 0.18 * t;
        const y = 0.18 + t * 0.56;
        const halfW = 0.085 * (1 - t * 0.35);
        const halfD = 0.072 * (1 - t * 0.28);
        const px = ca * r;
        const pz = sa * r;
        const tx = -sa;
        const tz = ca;
        legRings.push([
          [px + tx * halfW + ca * halfD * 0.5, y, pz + tz * halfW + sa * halfD * 0.5],
          [px - tx * halfW + ca * halfD * 0.5, y, pz - tz * halfW + sa * halfD * 0.5],
          [px - tx * halfW * 0.8 - ca * halfD, y, pz - tz * halfW * 0.8 - sa * halfD],
          [px + tx * halfW * 0.8 - ca * halfD, y, pz + tz * halfW * 0.8 - sa * halfD],
        ]);
      }
      out.armor.push({ geo: loft(out, legRings, true), colorRgb: forgedGold });

      const pipeGeo = tubePath(
        out,
        [
          [ca * 0.46, 0.26, sa * 0.46],
          [ca * 0.34, 0.54, sa * 0.34],
          [ca * 0.22, 0.78, sa * 0.22],
        ],
        0.022,
        10,
        6,
      );
      out.matte.push({ geo: pipeGeo, colorRgb: furnaceIron });
    }

    const baseBraceGeo = closedRingTube(out, 0.365, 0.032, 18, 6);
    out.matte.push({
      geo: baseBraceGeo,
      matrix: makeTransform(0, 0.44, 0),
      colorRgb: furnaceIron,
    });

    const triPrismRing = (y: number, r: number): Vec3Tuple[] => {
      const pts: Vec3Tuple[] = [];
      for (let i = 0; i < 6; i += 1) {
        const idx = Math.floor(i / 2);
        const cornerA = (idx / 3) * Math.PI * 2 + Math.PI * 0.5;
        const offset = i % 2 === 0 ? -0.22 : 0.22;
        const a = cornerA + offset;
        pts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
      }
      return pts;
    };

    const towerCoreGeo = loft(out, [
      triPrismRing(0.46, 0.26),
      triPrismRing(0.76, 0.22),
      triPrismRing(1.06, 0.20),
      triPrismRing(1.28, 0.24),
    ]);
    out.armor.push({ geo: towerCoreGeo, colorRgb: forgedGold });

    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + Math.PI * 0.5;
      const ventGeo = taperedTube(
        out,
        [
          [Math.cos(a) * 0.22, 0.56, Math.sin(a) * 0.22],
          [Math.cos(a) * 0.20, 0.94, Math.sin(a) * 0.20],
          [Math.cos(a) * 0.23, 1.24, Math.sin(a) * 0.23],
        ],
        0.032,
        0.026,
        8,
        6,
      );
      out.energy.push({ geo: ventGeo, colorRgb: solarFlare });
    }

    const furnaceCrystalGeo = trackGeo(out, createFacetedCrystalPart(0.44, 0.145, 6, 0.60, 0.40, solarFlare, prismCrystal));
    out.crystal.push({
      geo: furnaceCrystalGeo,
      matrix: makeTransform(0, 1.44, 0),
      colorRgb: prismCrystal,
    });

    const prowCrestGeo = trackGeo(
      out,
      normalizeBoxUvs(
        createBevelExtrudePart(
          [
            [0, 0.28],
            [0.08, 0.08],
            [0.05, -0.18],
            [-0.05, -0.18],
            [-0.08, 0.08],
          ],
          0.055,
          0.01,
          0.01,
        ),
      ),
    );
    out.trim.push({
      geo: prowCrestGeo,
      matrix: makeTransform(0, 0.92, 0.25, 0.14, 0, 0),
      colorRgb: brightGold,
    });

    const crownGearGeo = gear(out, 0.28, 0.18, 10, 0.032, 0);
    const coronaHaloGeo = closedRingTube(out, 0.32, 0.02, 18, 6);
    const spinTrim: GeometryPartSpec[] = [
      { geo: crownGearGeo, matrix: makeTransform(0, 0, 0, Math.PI * 0.5, 0, 0), colorRgb: copperBronze },
    ];
    const spinEnergy: GeometryPartSpec[] = [
      { geo: coronaHaloGeo, matrix: makeTransform(0, 0.08, 0), colorRgb: solarFlare },
    ];
    const finGeo = trackGeo(out, createCurvedBladePart(0.28, 0.075, 0.018, 0.08, 0.03, 6));
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      spinTrim.push({
        geo: finGeo,
        matrix: makeTransform(Math.cos(a) * 0.24, 0.04, Math.sin(a) * 0.24, 0.35, -a + Math.PI * 0.5, 0),
        colorRgb: brightGold,
      });
    }

    out.articulated.push({
      name: 'helios_corona_collar',
      pivot: [0, 1.32, 0],
      motion: 'spin_y',
      speed: 1.75,
      amp: 0.3,
      phase: 0,
      castBoost: 3.6,
      attackBoost: 2.2,
      armor: [],
      trim: spinTrim,
      energy: spinEnergy,
    });

    const dishGeo = makeSolidDish(out, 0.24, 0.068, 0.028, 12, 4);
    const hexFacetGeo = trackGeo(out, createHexMirrorTilePart(0.18, 0.018, 0.009, 0.016, prismCrystal, solarFlare));
    const dishRimGeo = closedRingTube(out, 0.232, 0.014, 16, 5);
    const bloomArmor: GeometryPartSpec[] = [];
    const bloomTrim: GeometryPartSpec[] = [];
    const bloomEnergy: GeometryPartSpec[] = [];
    const bloomCrystal: GeometryPartSpec[] = [];

    const mirrorAzimuths: readonly number[] = [0, (Math.PI * 2) / 3, -(Math.PI * 2) / 3];
    for (const az of mirrorAzimuths) {
      const r = 0.34;
      const mx = Math.sin(az) * r;
      const mz = Math.cos(az) * r;
      const m = makeTransform(mx, 0.14, mz, -0.46, az, 0);
      bloomArmor.push({ geo: dishGeo, matrix: m, colorRgb: forgedGold });
      bloomCrystal.push({
        geo: hexFacetGeo,
        matrix: m.clone().multiply(makeTransform(0, 0, 0.02)),
        colorRgb: prismCrystal,
      });
      bloomEnergy.push({
        geo: dishRimGeo,
        matrix: m.clone().multiply(makeTransform(0, 0, 0.056, Math.PI * 0.5, 0, 0)),
        colorRgb: solarFlare,
      });
      bloomTrim.push({
        geo: taperedTube(out, [[0, -0.06, 0], [mx * 0.88, 0.06, mz * 0.88]], 0.024, 0.016, 6, 6),
        colorRgb: copperBronze,
      });
    }

    out.articulated.push({
      name: 'helios_tri_mirrors',
      pivot: [0, 1.38, 0.02],
      motion: 'petal_bloom',
      speed: 1.9,
      amp: 0.34,
      phase: 0.2,
      castBoost: 2.8,
      attackBoost: 2.0,
      armor: bloomArmor,
      trim: bloomTrim,
      energy: bloomEnergy,
      crystal: bloomCrystal,
    });

    const coronaWingGeo = trackGeo(out, createCurvedBladePart(0.56, 0.14, 0.026, 0.18, 0.05, 8));
    pushWingPair(out, coronaWingGeo, 0.34, 1.18, -0.22, -0.20, 0.34, 0.62);

    out.headTopLocalY = 1.76;
    out.weaponGlowHex = 0xfbbf24;
    out.crystalHex = 0xfde047;
    out.crystalOpacity = 0.66;
    out.crystalIntensity = 0.76;
    void ctx;
  },
};
