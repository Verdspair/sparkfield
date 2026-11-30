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
  createPetalPart,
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

function addPart(
  bucket: GeometryPartSpec[],
  out: UnitBlueprintParts,
  geo: THREE.BufferGeometry,
  matrix?: THREE.Matrix4,
  colorRgb?: RgbTriple,
): void {
  trackGeo(out, geo);
  bucket.push(matrix ? { geo, matrix, colorRgb } : { geo, colorRgb });
}

interface RadialRingY {
  readonly y: number;
  readonly rx: number;
  readonly rz: number;
  readonly cx?: number;
  readonly cz?: number;
  readonly rot?: number;
  readonly pinch?: number;
}

function createLoftY(
  profiles: readonly RadialRingY[],
  sides: number,
  closedEnds = true,
): THREE.BufferGeometry {
  const buildRing = (p: RadialRingY, scale = 1): Vec3Tuple[] => {
    const ring: Vec3Tuple[] = [];
    const cx = p.cx ?? 0;
    const cz = p.cz ?? 0;
    const rot = p.rot ?? 0;
    const pinch = p.pinch ?? 0;
    for (let i = 0; i < sides; i += 1) {
      const a = (i / sides) * Math.PI * 2 + rot;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const mod = 1 + pinch * Math.cos(a * 4);
      ring.push([cx + ca * p.rx * scale * mod, p.y, cz + sa * p.rz * scale * mod]);
    }
    return ring;
  };
  const rings: Vec3Tuple[][] = [];
  if (closedEnds && profiles.length > 0) {
    rings.push(buildRing(profiles[0]!, 0.02));
  }
  for (const p of profiles) {
    rings.push(buildRing(p, 1));
  }
  if (closedEnds && profiles.length > 0) {
    rings.push(buildRing(profiles[profiles.length - 1]!, 0.02));
  }
  return normalizeBoxUvs(createLoftSurfacePart(rings, false), 2.4);
}

interface HullSectionZ {
  readonly z: number;
  readonly halfW: number;
  readonly topY: number;
  readonly botY: number;
  readonly deckFlat?: number;
  readonly keelSharp?: number;
  readonly shiftX?: number;
}

function createHullLoftZ(
  sections: readonly HullSectionZ[],
  closedEnds = true,
): THREE.BufferGeometry {
  const buildSection = (s: HullSectionZ, scale = 1): Vec3Tuple[] => {
    const hw = s.halfW * scale;
    const cy = (s.topY + s.botY) * 0.5;
    const hy = (s.topY - s.botY) * 0.5 * scale;
    const topY = cy + hy;
    const botY = cy - hy;
    const deckW = hw * (s.deckFlat ?? 0.55);
    const keelW = hw * (s.keelSharp ?? 0.22);
    const midY = cy + hy * 0.14;
    const sx = s.shiftX ?? 0;
    return [
      [sx + hw, midY, s.z],
      [sx + keelW, botY + hy * 0.14, s.z],
      [sx, botY, s.z],
      [sx - keelW, botY + hy * 0.14, s.z],
      [sx - hw, midY, s.z],
      [sx - deckW, topY, s.z],
      [sx, topY + hy * 0.08, s.z],
      [sx + deckW, topY, s.z],
    ];
  };
  const rings: Vec3Tuple[][] = [];
  if (closedEnds && sections.length > 0) {
    rings.push(buildSection(sections[0]!, 0.02));
  }
  for (const s of sections) {
    rings.push(buildSection(s, 1));
  }
  if (closedEnds && sections.length > 0) {
    rings.push(buildSection(sections[sections.length - 1]!, 0.02));
  }
  return normalizeBoxUvs(createLoftSurfacePart(rings, false), 2.2);
}

function createCurvedSolarSailLoft(
  length: number,
  rootWidth: number,
  tipWidth: number,
  bellyZ: number,
  sweepX: number,
  thickness: number,
  steps = 7,
): THREE.BufferGeometry {
  const rings: Vec3Tuple[][] = [];
  const makeSlice = (t: number, capScale: number): Vec3Tuple[] => {
    const y = t * length;
    const env = Math.sin(Math.pow(Math.max(0.01, t), 0.78) * Math.PI * 0.92 + 0.12);
    const w = (rootWidth + (tipWidth - rootWidth) * t) * Math.max(0.14, env) * capScale;
    const cx = Math.pow(t, 1.45) * sweepX;
    const cz = Math.sin(t * Math.PI) * bellyZ;
    const ht = thickness * 0.5 * (1 - t * 0.52) * capScale;
    const hw = w * 0.5;
    const camber = w * 0.16 * Math.sin(t * Math.PI);
    return [
      [cx + hw, y, cz - camber * 0.4],
      [cx + hw * 0.42, y, cz + camber + ht],
      [cx - hw * 0.42, y, cz + camber + ht],
      [cx - hw, y, cz - camber * 0.4],
      [cx - hw * 0.42, y, cz + camber - ht],
      [cx + hw * 0.42, y, cz + camber - ht],
    ];
  };
  rings.push(makeSlice(0, 0.08));
  for (let i = 0; i <= steps; i += 1) {
    rings.push(makeSlice(i / steps, 1));
  }
  rings.push(makeSlice(1, 0.08));
  return normalizeBoxUvs(createLoftSurfacePart(rings, false), 2.3);
}

function createNozzleBell(
  throatR: number,
  exitR: number,
  length: number,
  segs = 10,
): THREE.BufferGeometry {
  return createLathePart(
    [
      [exitR, 0],
      [exitR * 0.92, length * 0.2],
      [throatR * 1.15, length * 0.6],
      [throatR, length * 0.88],
      [throatR * 1.06, length],
    ],
    segs,
  );
}

function createCircularRingPoints(
  radius: number,
  segments: number,
  plane: 'xz' | 'xy' | 'yz' = 'xz',
  offset: Vec3Tuple = [0, 0, 0],
): Vec3Tuple[] {
  const pts: Vec3Tuple[] = [];
  for (let i = 0; i < segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    const c = Math.cos(a) * radius;
    const s = Math.sin(a) * radius;
    if (plane === 'xz') {
      pts.push([offset[0] + c, offset[1], offset[2] + s]);
    } else if (plane === 'xy') {
      pts.push([offset[0] + c, offset[1] + s, offset[2]]);
    } else {
      pts.push([offset[0], offset[1] + c, offset[2] + s]);
    }
  }
  return pts;
}

const buildS20Michael: BespokeUnitBuilder = (_ctx, out) => {
  const porcelain: RgbTriple = [0.95, 0.97, 1.0];
  const skyBlue: RgbTriple = [0.24, 0.56, 0.96];
  const gold: RgbTriple = [0.92, 0.78, 0.42];
  const slate: RgbTriple = [0.24, 0.32, 0.44];
  const iceCyan: RgbTriple = [0.46, 0.90, 1.0];

  out.moveStyle = 'hover_glide';
  out.headTopLocalY = 1.64;
  out.weaponGlowHex = 0x5ee4ff;
  out.crystalHex = 0x76d6ff;
  out.crystalOpacity = 0.62;
  out.crystalIntensity = 0.56;

  addPart(
    out.armor,
    out,
    createLathePart(
      [
        [0.08, 0.18],
        [0.24, 0.22],
        [0.34, 0.28],
        [0.28, 0.34],
        [0.16, 0.40],
        [0.12, 0.48],
      ],
      12,
    ),
    undefined,
    porcelain,
  );
  addPart(
    out.trim,
    out,
    createLathePart(
      [
        [0.34, 0.27],
        [0.37, 0.29],
        [0.34, 0.31],
        [0.27, 0.35],
      ],
      12,
    ),
    undefined,
    gold,
  );
  addPart(
    out.energy,
    out,
    createNozzleBell(0.08, 0.15, 0.10, 10),
    makeTransform(0, 0.18, 0),
    iceCyan,
  );

  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    const fin = createBevelExtrudePart(
      [
        [0.0, 0.0],
        [0.24, -0.04],
        [0.18, 0.18],
        [0.03, 0.24],
      ],
      0.034,
      0.008,
      0.008,
      1,
      4,
    );
    addPart(
      out.armor,
      out,
      fin,
      makeTransform(Math.sin(a) * 0.22, 0.26, Math.cos(a) * 0.22, 0, a - Math.PI * 0.5, 0),
      i === 0 ? skyBlue : porcelain,
    );
  }

  addPart(
    out.armor,
    out,
    createLoftY(
      [
        { y: 0.44, rx: 0.14, rz: 0.16, pinch: 0.08 },
        { y: 0.68, rx: 0.10, rz: 0.13, pinch: 0.05 },
        { y: 0.94, rx: 0.12, rz: 0.16, pinch: 0.08 },
        { y: 1.14, rx: 0.14, rz: 0.18, pinch: 0.06 },
        { y: 1.38, rx: 0.075, rz: 0.11, pinch: 0.04 },
        { y: 1.58, rx: 0.025, rz: 0.04, pinch: 0 },
      ],
      8,
    ),
    undefined,
    porcelain,
  );

  addPart(
    out.matte,
    out,
    createLoftY(
      [
        { y: 0.48, rx: 0.09, rz: 0.10 },
        { y: 1.20, rx: 0.08, rz: 0.09 },
      ],
      6,
    ),
    makeTransform(0, 0, -0.06),
    slate,
  );

  addPart(
    out.armor,
    out,
    createCurvedBladePart(0.58, 0.14, 0.036, 0.11, 0.05, 7),
    makeTransform(0, 0.98, 0.14, 0.22, Math.PI * 0.5, 0),
    porcelain,
  );
  addPart(
    out.energy,
    out,
    createCurvedBladePart(0.52, 0.055, 0.018, 0.10, 0.04, 6),
    makeTransform(0, 1.02, 0.20, 0.22, Math.PI * 0.5, 0),
    iceCyan,
  );

  for (const side of [-1, 1] as const) {
    addPart(
      out.trim,
      out,
      createTubePathPart(
        [
          [side * 0.22, 0.34, 0.04],
          [side * 0.24, 0.64, -0.08],
          [side * 0.15, 0.96, 0.02],
          [side * 0.11, 1.12, 0.05],
        ],
        0.022,
        12,
        6,
      ),
      undefined,
      gold,
    );
    addPart(
      out.armor,
      out,
      createPetalPart(0.34, 0.11, 0.024, 0.03, 1.2, 7, 4),
      makeTransform(side * 0.13, 1.14, -0.10, -0.32, side * 0.45, -side * 0.68),
      porcelain,
    );
    addPart(
      out.armor,
      out,
      createPetalPart(0.26, 0.09, 0.02, 0.025, 1.2, 6, 4),
      makeTransform(side * 0.10, 0.96, -0.12, -0.24, side * 0.36, -side * 0.92),
      skyBlue,
    );
  }

  addPart(
    out.trim,
    out,
    createArchRibPart(0.25, 0.19, Math.PI * 1.28, 0.034, 0.005),
    makeTransform(0, 1.32, -0.06, 0, 0, Math.PI * 0.5),
    gold,
  );
  addPart(
    out.crystal,
    out,
    createFacetedCrystalPart(0.22, 0.085, 6, 0.55, 0.45),
    makeTransform(0, 1.10, 0.12),
    iceCyan,
  );

  const beamArmor: GeometryPartSpec[] = [];
  const beamTrim: GeometryPartSpec[] = [];
  const beamEnergy: GeometryPartSpec[] = [];

  addPart(
    beamArmor,
    out,
    createArchRibPart(0.54, 0.46, Math.PI * 0.70, 0.054, 0.008),
    makeTransform(0, -0.42, 0, 0, 0, Math.PI * 0.5),
    porcelain,
  );
  addPart(
    beamTrim,
    out,
    createArchRibPart(0.57, 0.52, Math.PI * 0.66, 0.030, 0),
    makeTransform(0, -0.42, 0, 0, 0, Math.PI * 0.5),
    gold,
  );
  for (const side of [-1, 1] as const) {
    addPart(
      beamArmor,
      out,
      createPetalPart(0.22, 0.085, 0.02, 0.02, 1.2, 6, 4),
      makeTransform(side * 0.44, 0.04, -0.02, 0.14, side * 0.25, -side * 1.15),
      skyBlue,
    );
    addPart(
      beamTrim,
      out,
      createTubePathPart(
        [
          [side * 0.44, 0.02, 0],
          [side * 0.47, -0.10, 0.03],
          [side * 0.45, -0.24, 0],
        ],
        0.014,
        8,
        5,
      ),
      undefined,
      gold,
    );
    addPart(
      beamArmor,
      out,
      createLathePart(
        [
          [0.01, -0.035],
          [0.12, -0.02],
          [0.15, 0.01],
          [0.12, 0.015],
        ],
        10,
      ),
      makeTransform(side * 0.45, -0.26, 0),
      porcelain,
    );
    addPart(
      beamEnergy,
      out,
      createFacetedCrystalPart(0.14, 0.056, 6, 0.55, 0.45),
      makeTransform(side * 0.45, -0.18, 0),
      iceCyan,
    );
    addPart(
      beamEnergy,
      out,
      createTubePathPart(createCircularRingPoints(0.14, 10, 'xz', [side * 0.45, -0.24, 0]), 0.012, 12, 5, true),
      undefined,
      iceCyan,
    );
  }
  out.articulated.push({
    name: 'balance_yoke',
    pivot: [0, 1.12, 0.04],
    motion: 'pendulum_z',
    speed: 1.75,
    amp: 0.18,
    castBoost: 2.8,
    attackBoost: 2.1,
    armor: beamArmor,
    trim: beamTrim,
    energy: beamEnergy,
  });

  const panArmor: GeometryPartSpec[] = [];
  const panTrim: GeometryPartSpec[] = [];
  const panEnergy: GeometryPartSpec[] = [];
  for (let i = 0; i < 2; i += 1) {
    const side = i === 0 ? -1 : 1;
    addPart(
      panTrim,
      out,
      createArchRibPart(0.45, 0.39, Math.PI * 0.72, 0.024, 0),
      makeTransform(0, 0, 0, Math.PI * 0.5, i * Math.PI, 0),
      gold,
    );
    addPart(
      panArmor,
      out,
      createHexMirrorTilePart(0.14, 0.022, 0.008, 0.01),
      makeTransform(side * 0.45, 0, 0, Math.PI * 0.5, 0, 0),
      skyBlue,
    );
    addPart(
      panEnergy,
      out,
      createTubePathPart(createCircularRingPoints(0.16, 10, 'xz', [side * 0.45, 0.01, 0]), 0.013, 12, 5, true),
      undefined,
      iceCyan,
    );
  }
  out.articulated.push({
    name: 'data_scale_orbit',
    pivot: [0, 0.70, 0.02],
    motion: 'spin_y',
    speed: 2.4,
    amp: 0.25,
    castBoost: 3.2,
    attackBoost: 2.2,
    armor: panArmor,
    trim: panTrim,
    energy: panEnergy,
  });

  for (const side of [-1, 1] as const) {
    addPart(
      out.wingParts,
      out,
      createCurvedBladePart(0.56, 0.14, 0.028, side * 0.14, 0.05, 6),
      makeTransform(side * 0.24, 1.00, -0.18, -0.22, side * 0.28, -side * 0.62),
    );
    addPart(
      out.wingParts,
      out,
      createCurvedBladePart(0.42, 0.11, 0.024, side * 0.12, 0.04, 6),
      makeTransform(side * 0.20, 0.84, -0.20, -0.18, side * 0.24, -side * 0.96),
    );
  }
};

const buildS21Sigma: BespokeUnitBuilder = (_ctx, out) => {
  const porcelain: RgbTriple = [0.94, 0.97, 1.0];
  const azure: RgbTriple = [0.22, 0.58, 0.96];
  const goldTrim: RgbTriple = [0.88, 0.80, 0.56];
  const darkSlate: RgbTriple = [0.20, 0.28, 0.40];
  const coldCyan: RgbTriple = [0.36, 0.94, 1.0];

  out.moveStyle = 'gyro_orbit';
  out.headTopLocalY = 1.60;
  out.weaponGlowHex = 0x4ef2ff;
  out.crystalHex = 0x62f4ff;
  out.crystalOpacity = 0.66;
  out.crystalIntensity = 0.62;

  addPart(
    out.matte,
    out,
    createChamferedHexPart(0.34, 0.08, 0.012, 0.12),
    makeTransform(0, 0.24, 0, Math.PI * 0.5, 0, 0),
    darkSlate,
  );
  addPart(
    out.armor,
    out,
    createLathePart(
      [
        [0.09, 0.18],
        [0.20, 0.22],
        [0.24, 0.30],
        [0.16, 0.38],
        [0.12, 0.44],
      ],
      10,
    ),
    undefined,
    porcelain,
  );
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    const foot = createBevelExtrudePart(
      [
        [0.0, 0.0],
        [0.22, -0.05],
        [0.26, 0.02],
        [0.08, 0.14],
      ],
      0.044,
      0.008,
      0.008,
      1,
      4,
    );
    addPart(
      out.armor,
      out,
      foot,
      makeTransform(Math.sin(a) * 0.22, 0.24, Math.cos(a) * 0.22, 0, a - Math.PI * 0.5, 0),
      porcelain,
    );
  }

  addPart(
    out.energy,
    out,
    createFacetedCrystalPart(1.16, 0.085, 6, 0.56, 0.44),
    makeTransform(0, 0.88, 0),
    coldCyan,
  );
  addPart(
    out.crystal,
    out,
    createLoftY(
      [
        { y: 0.38, rx: 0.13, rz: 0.13 },
        { y: 0.62, rx: 0.09, rz: 0.09 },
        { y: 0.88, rx: 0.14, rz: 0.14 },
        { y: 1.18, rx: 0.09, rz: 0.09 },
        { y: 1.44, rx: 0.12, rz: 0.12 },
        { y: 1.58, rx: 0.03, rz: 0.03 },
      ],
      6,
    ),
    undefined,
    coldCyan,
  );
  addPart(
    out.trim,
    out,
    createGearWheelPart(0.18, 0.10, 8, 0.032, 0),
    makeTransform(0, 0.44, 0, Math.PI * 0.5, 0, 0),
    goldTrim,
  );
  addPart(
    out.trim,
    out,
    createGearWheelPart(0.15, 0.08, 8, 0.028, 0),
    makeTransform(0, 1.38, 0, Math.PI * 0.5, 0, 0),
    goldTrim,
  );

  const pylonArmor: GeometryPartSpec[] = [];
  const pylonTrim: GeometryPartSpec[] = [];
  const pylonEnergy: GeometryPartSpec[] = [];

  const pylonHeights: readonly number[] = [0.16, -0.04, -0.14];
  const pylonScales: readonly number[] = [1.06, 0.94, 0.88];
  const tipPts: Vec3Tuple[] = [];

  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    const rad = 0.42;
    const px = Math.sin(a) * rad;
    const pz = Math.cos(a) * rad;
    const py = pylonHeights[i]!;
    const sc = pylonScales[i]!;
    tipPts.push([px, py + 0.42 * sc, pz]);

    const towerGeo = createLoftY(
      [
        { y: -0.36 * sc, rx: 0.012, rz: 0.012 },
        { y: -0.18 * sc, rx: 0.11 * sc, rz: 0.15 * sc },
        { y: 0.04 * sc, rx: 0.13 * sc, rz: 0.17 * sc },
        { y: 0.24 * sc, rx: 0.09 * sc, rz: 0.12 * sc },
        { y: 0.44 * sc, rx: 0.012, rz: 0.012 },
      ],
      4,
    );
    addPart(pylonArmor, out, towerGeo, makeTransform(px, py, pz, 0, a, 0), porcelain);

    const rulerFin = createBevelExtrudePart(
      [
        [-0.015, -0.26 * sc],
        [0.055, -0.18 * sc],
        [0.042, -0.06 * sc],
        [0.072, 0.02 * sc],
        [0.042, 0.10 * sc],
        [0.065, 0.18 * sc],
        [-0.015, 0.30 * sc],
      ],
      0.024,
      0.004,
      0.004,
      1,
      3,
    );
    addPart(
      pylonTrim,
      out,
      rulerFin,
      makeTransform(px + Math.sin(a) * 0.11 * sc, py, pz + Math.cos(a) * 0.11 * sc, 0, a - Math.PI * 0.5, 0),
      goldTrim,
    );
    addPart(
      pylonArmor,
      out,
      createFacetedCrystalPart(0.32 * sc, 0.048 * sc, 4, 0.5, 0.5),
      makeTransform(px - Math.sin(a) * 0.08 * sc, py + 0.02, pz - Math.cos(a) * 0.08 * sc, 0, a, 0),
      azure,
    );
    addPart(
      pylonEnergy,
      out,
      createHexMirrorTilePart(0.068 * sc, 0.018, 0.005, 0.008),
      makeTransform(px + Math.sin(a) * 0.08 * sc, py + 0.06, pz + Math.cos(a) * 0.08 * sc, 0, a, 0),
      coldCyan,
    );
  }
  addPart(
    pylonEnergy,
    out,
    createTubePathPart(tipPts, 0.011, 14, 5, true),
    undefined,
    coldCyan,
  );
  out.articulated.push({
    name: 'tri_diamond_pylons',
    pivot: [0, 0.88, 0],
    motion: 'orbit_y',
    speed: 1.35,
    amp: 0.25,
    castBoost: 3.2,
    attackBoost: 2.3,
    armor: pylonArmor,
    trim: pylonTrim,
    energy: pylonEnergy,
  });

  const ringArmor: GeometryPartSpec[] = [];
  const ringTrim: GeometryPartSpec[] = [];
  const ringEnergy: GeometryPartSpec[] = [];
  const ringSpecs: readonly { y: number; rOut: number; rIn: number; tiltX: number; tiltZ: number; teeth: number }[] = [
    { y: -0.32, rOut: 0.34, rIn: 0.26, tiltX: 0.14, tiltZ: -0.10, teeth: 10 },
    { y: 0.04, rOut: 0.52, rIn: 0.44, tiltX: -0.18, tiltZ: 0.14, teeth: 12 },
    { y: 0.36, rOut: 0.30, rIn: 0.23, tiltX: 0.20, tiltZ: 0.12, teeth: 10 },
  ];
  for (const rs of ringSpecs) {
    addPart(
      ringTrim,
      out,
      createGearWheelPart(rs.rOut, rs.rIn, rs.teeth, 0.022, 0),
      makeTransform(0, rs.y, 0, Math.PI * 0.5 + rs.tiltX, 0, rs.tiltZ),
      goldTrim,
    );
    addPart(
      ringArmor,
      out,
      createArchRibPart(rs.rOut + 0.025, rs.rIn - 0.01, Math.PI * 0.85, 0.026, 0),
      makeTransform(0, rs.y, 0, Math.PI * 0.5 + rs.tiltX, 0.5, rs.tiltZ),
      azure,
    );
    addPart(
      ringEnergy,
      out,
      createArchRibPart(rs.rIn + 0.012, rs.rIn - 0.012, Math.PI * 0.72, 0.016, 0),
      makeTransform(0, rs.y, 0, Math.PI * 0.5 + rs.tiltX, Math.PI + 0.5, rs.tiltZ),
      coldCyan,
    );
  }
  out.articulated.push({
    name: 'vernier_scale_rings',
    pivot: [0, 0.88, 0],
    motion: 'spin_y',
    speed: -2.25,
    amp: 0.22,
    castBoost: 3.5,
    attackBoost: 2.5,
    armor: ringArmor,
    trim: ringTrim,
    energy: ringEnergy,
  });

  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
    addPart(
      out.wingParts,
      out,
      createHexMirrorTilePart(0.18, 0.026, 0.008, -0.012),
      makeTransform(Math.sin(a) * 0.52, 1.06, Math.cos(a) * 0.52, 0.12, a, 0),
    );
  }
};

const buildS22Vick: BespokeUnitBuilder = (_ctx, out) => {
  const deepCrimson: RgbTriple = [0.44, 0.09, 0.15];
  const bloodRed: RgbTriple = [0.76, 0.16, 0.24];
  const darkChitin: RgbTriple = [0.18, 0.08, 0.12];
  const copperTrim: RgbTriple = [0.68, 0.30, 0.24];
  const scarletGlow: RgbTriple = [1.0, 0.22, 0.36];

  out.moveStyle = 'swarm_surge';
  out.headTopLocalY = 1.54;
  out.weaponGlowHex = 0xff2b4e;
  out.crystalHex = 0xff4668;
  out.crystalOpacity = 0.64;
  out.crystalIntensity = 0.66;

  const hiveCore = createOrganicShellPart(
    14,
    10,
    (u, v) => {
      const theta = 0.05 + (1 - v) * (Math.PI - 0.10);
      const phi = u * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const polyRidge =
        1 +
        0.18 * Math.cos(phi * 5 + cosT * 2.2) * sinT +
        0.14 * Math.sin(theta * 4 - phi * 3) +
        0.09 * Math.cos(phi * 3 - theta * 5);
      const rx = 0.36 * polyRidge;
      const ry = 0.44 * (1 + 0.12 * Math.sin(phi * 3 + theta * 2));
      const rz = 0.38 * polyRidge;
      const crownSpike = cosT > 0.72 ? (cosT - 0.72) * 0.42 : 0;
      return [
        sinT * Math.cos(phi) * rx,
        0.88 + cosT * ry + crownSpike,
        sinT * Math.sin(phi) * rz,
      ];
    },
    true,
  );
  addPart(out.armor, out, normalizeBoxUvs(hiveCore, 2.5), undefined, deepCrimson);

  addPart(
    out.matte,
    out,
    createLoftY(
      [
        { y: 0.20, rx: 0.06, rz: 0.06 },
        { y: 0.34, rx: 0.15, rz: 0.16, pinch: 0.12 },
        { y: 0.50, rx: 0.22, rz: 0.24, pinch: 0.14 },
        { y: 0.62, rx: 0.20, rz: 0.22, pinch: 0.10 },
      ],
      7,
    ),
    undefined,
    darkChitin,
  );

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const isFront = Math.cos(a) > 0.2;
    addPart(
      out.armor,
      out,
      createCurvedBladePart(isFront ? 0.38 : 0.44, 0.11, 0.036, 0.14, 0.05, 6),
      makeTransform(
        Math.sin(a) * 0.24,
        0.92 + (i % 2) * 0.14,
        Math.cos(a) * 0.24,
        0.35 + (i % 2) * 0.18,
        a,
        (i % 2 === 0 ? 1 : -1) * 0.28,
      ),
      bloodRed,
    );
    addPart(
      out.trim,
      out,
      createTubePathPart(
        [
          [Math.sin(a) * 0.12, 0.26, Math.cos(a) * 0.12],
          [Math.sin(a) * 0.34, 0.54, Math.cos(a) * 0.34],
          [Math.sin(a) * 0.28, 0.86, Math.cos(a) * 0.28],
        ],
        0.022,
        10,
        5,
      ),
      undefined,
      copperTrim,
    );
  }

  addPart(
    out.trim,
    out,
    createArchRibPart(0.34, 0.26, Math.PI * 1.15, 0.044, 0.006),
    makeTransform(0, 0.90, 0.16, 0.35, 0, Math.PI * 0.5),
    darkChitin,
  );

  const eyeCoords: readonly { x: number; y: number; z: number; s: number }[] = [
    { x: 0.0, y: 0.98, z: 0.37, s: 1.25 },
    { x: -0.13, y: 1.04, z: 0.34, s: 0.95 },
    { x: 0.13, y: 1.04, z: 0.34, s: 0.95 },
    { x: -0.22, y: 0.90, z: 0.28, s: 0.86 },
    { x: 0.22, y: 0.90, z: 0.28, s: 0.86 },
    { x: -0.10, y: 0.80, z: 0.35, s: 0.82 },
    { x: 0.10, y: 0.80, z: 0.35, s: 0.82 },
    { x: -0.28, y: 1.02, z: 0.16, s: 0.72 },
    { x: 0.28, y: 1.02, z: 0.16, s: 0.72 },
  ];
  for (const eye of eyeCoords) {
    const yaw = Math.atan2(eye.x, eye.z);
    addPart(
      out.matte,
      out,
      createHexMirrorTilePart(0.056 * eye.s, 0.024, 0.008, -0.012),
      makeTransform(eye.x, eye.y, eye.z, 0, yaw, 0),
      darkChitin,
    );
    addPart(
      out.energy,
      out,
      createFacetedCrystalPart(0.072 * eye.s, 0.036 * eye.s, 5, 0.5, 0.5),
      makeTransform(eye.x * 1.04, eye.y, eye.z * 1.04, Math.PI * 0.5, yaw, 0),
      scarletGlow,
    );
  }
  addPart(
    out.crystal,
    out,
    createFacetedCrystalPart(0.28, 0.11, 5, 0.6, 0.4),
    makeTransform(0, 0.46, 0.18, 0.3, 0, 0),
    scarletGlow,
  );

  const swarmArmor: GeometryPartSpec[] = [];
  const swarmEnergy: GeometryPartSpec[] = [];
  const droneBody = createBevelExtrudePart(
    [
      [0, 0.14],
      [0.085, -0.06],
      [0.026, -0.03],
      [0, -0.10],
      [-0.026, -0.03],
      [-0.085, -0.06],
    ],
    0.026,
    0.005,
    0.005,
    1,
    3,
  );
  const droneFin = createCurvedBladePart(0.14, 0.042, 0.014, 0.03, 0.015, 4);
  const droneSting = createFacetedCrystalPart(0.095, 0.024, 4, 0.6, 0.4);
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    const tier = ((i % 3) - 1) * 0.24 + (i % 2 === 0 ? 0.06 : -0.06);
    const orbitR = 0.50 + (i % 2) * 0.08;
    const dx = Math.sin(a) * orbitR;
    const dz = Math.cos(a) * orbitR;
    const heading = a + Math.PI * 0.5;
    addPart(
      swarmArmor,
      out,
      droneBody.clone(),
      makeTransform(dx, tier, dz, Math.PI * 0.5 + 0.18 * (i % 2 === 0 ? 1 : -1), heading, 0.24),
      i % 2 === 0 ? bloodRed : deepCrimson,
    );
    addPart(
      swarmArmor,
      out,
      droneFin.clone(),
      makeTransform(dx, tier + 0.01, dz, -0.45, heading, 0),
      copperTrim,
    );
    addPart(
      swarmEnergy,
      out,
      droneSting.clone(),
      makeTransform(
        dx - Math.sin(heading) * 0.075,
        tier,
        dz - Math.cos(heading) * 0.075,
        Math.PI * 0.5,
        heading,
        0,
      ),
      scarletGlow,
    );
  }
  trackGeo(out, droneBody);
  trackGeo(out, droneFin);
  trackGeo(out, droneSting);

  out.articulated.push({
    name: 'nano_bee_swarm',
    pivot: [0, 0.88, 0],
    motion: 'drone_ring',
    speed: 2.75,
    amp: 0.30,
    castBoost: 3.2,
    attackBoost: 2.3,
    armor: swarmArmor,
    energy: swarmEnergy,
  });

  for (const side of [-1, 1] as const) {
    addPart(
      out.wingParts,
      out,
      createCurvedBladePart(0.56, 0.14, 0.026, side * 0.18, 0.07, 6),
      makeTransform(side * 0.30, 1.06, -0.22, -0.25, side * 0.36, -side * 0.72),
    );
  }
};

const buildS23Ark: BespokeUnitBuilder = (_ctx, out) => {
  const starIndigo: RgbTriple = [0.16, 0.26, 0.48];
  const upperIndigo: RgbTriple = [0.25, 0.42, 0.68];
  const bronze: RgbTriple = [0.84, 0.62, 0.30];
  const darkHull: RgbTriple = [0.11, 0.16, 0.28];
  const warmGold: RgbTriple = [0.98, 0.82, 0.42];
  const warpCyan: RgbTriple = [0.24, 0.88, 0.98];

  out.moveStyle = 'hover_glide';
  out.headTopLocalY = 1.50;
  out.weaponGlowHex = 0xf8cc5c;
  out.crystalHex = 0x2de0f4;
  out.crystalOpacity = 0.58;
  out.crystalIntensity = 0.52;

  addPart(
    out.armor,
    out,
    createHullLoftZ([
      { z: -0.56, halfW: 0.16, topY: 0.86, botY: 0.56, deckFlat: 0.62, keelSharp: 0.28 },
      { z: -0.32, halfW: 0.30, topY: 0.94, botY: 0.44, deckFlat: 0.58, keelSharp: 0.22 },
      { z: -0.02, halfW: 0.36, topY: 0.96, botY: 0.34, deckFlat: 0.54, keelSharp: 0.16 },
      { z: 0.26, halfW: 0.28, topY: 0.90, botY: 0.38, deckFlat: 0.48, keelSharp: 0.12 },
      { z: 0.48, halfW: 0.14, topY: 0.82, botY: 0.52, deckFlat: 0.38, keelSharp: 0.08 },
      { z: 0.64, halfW: 0.03, topY: 0.74, botY: 0.66, deckFlat: 0.20, keelSharp: 0.08 },
    ]),
    undefined,
    starIndigo,
  );

  addPart(
    out.armor,
    out,
    createHullLoftZ([
      { z: -0.44, halfW: 0.18, topY: 1.18, botY: 0.90, deckFlat: 0.60, keelSharp: 0.55 },
      { z: -0.16, halfW: 0.22, topY: 1.24, botY: 0.92, deckFlat: 0.56, keelSharp: 0.50 },
      { z: 0.12, halfW: 0.16, topY: 1.14, botY: 0.90, deckFlat: 0.50, keelSharp: 0.45 },
      { z: 0.34, halfW: 0.07, topY: 0.98, botY: 0.86, deckFlat: 0.40, keelSharp: 0.35 },
    ]),
    undefined,
    upperIndigo,
  );

  const keelBlade = createBevelExtrudePart(
    [
      [-0.50, 0.54],
      [0.14, 0.26],
      [0.52, 0.54],
      [0.60, 0.70],
      [0.34, 0.66],
      [-0.44, 0.64],
    ],
    0.062,
    0.012,
    0.012,
    1,
    4,
  );
  addPart(out.trim, out, keelBlade, makeTransform(0, 0, 0, 0, Math.PI * 0.5, 0), bronze);

  const dorsalFin = createBevelExtrudePart(
    [
      [-0.22, 0.0],
      [0.18, 0.0],
      [0.06, 0.26],
      [-0.18, 0.30],
    ],
    0.048,
    0.008,
    0.008,
    1,
    4,
  );
  addPart(out.trim, out, dorsalFin, makeTransform(0, 1.18, -0.16, 0, Math.PI * 0.5, 0), bronze);
  addPart(
    out.trim,
    out,
    createTaperedTubePart(
      [
        [0, 1.28, -0.20],
        [0, 1.48, -0.26],
      ],
      0.022,
      0.007,
      6,
      6,
    ),
    undefined,
    bronze,
  );

  const ribZPositions: readonly number[] = [-0.34, -0.12, 0.10, 0.28];
  const ribRadii: readonly number[] = [0.33, 0.38, 0.36, 0.27];
  for (let i = 0; i < ribZPositions.length; i += 1) {
    const r = ribRadii[i]!;
    addPart(
      out.trim,
      out,
      createArchRibPart(r, r - 0.045, Math.PI * 1.12, 0.042, 0.006),
      makeTransform(0, 0.74, ribZPositions[i]!, 0, 0, Math.PI * 0.5),
      bronze,
    );
  }

  addPart(
    out.trim,
    out,
    createGearWheelPart(0.18, 0.09, 10, 0.032, 0),
    makeTransform(0, 0.32, 0.14, Math.PI * 0.5, 0, 0),
    bronze,
  );
  addPart(
    out.crystal,
    out,
    createFacetedCrystalPart(0.18, 0.09, 6, 0.5, 0.5),
    makeTransform(0, 0.32, 0.14, Math.PI * 0.5, 0, 0),
    warpCyan,
  );

  for (const side of [-1, 1] as const) {
    addPart(
      out.matte,
      out,
      createNozzleBell(0.055, 0.105, 0.15, 10),
      makeTransform(side * 0.12, 0.72, -0.56, Math.PI * 0.5, 0, 0),
      darkHull,
    );
    addPart(
      out.energy,
      out,
      createFacetedCrystalPart(0.11, 0.052, 6, 0.7, 0.3),
      makeTransform(side * 0.12, 0.72, -0.60, -Math.PI * 0.5, 0, 0),
      warpCyan,
    );
    addPart(
      out.energy,
      out,
      createBevelExtrudePart(
        [
          [-0.22, -0.025],
          [0.20, -0.02],
          [0.16, 0.022],
          [-0.20, 0.026],
        ],
        0.024,
        0.004,
        0.004,
        1,
        3,
      ),
      makeTransform(side * 0.33, 0.72, 0.0, 0, Math.PI * 0.5, 0),
      warmGold,
    );
  }
  addPart(
    out.energy,
    out,
    createBevelExtrudePart(
      [
        [-0.08, -0.022],
        [0.08, -0.022],
        [0.06, 0.022],
        [-0.06, 0.022],
      ],
      0.022,
      0.004,
      0.004,
      1,
      3,
    ),
    makeTransform(0, 1.12, 0.14),
    warmGold,
  );

  const escortArmor: GeometryPartSpec[] = [];
  const escortTrim: GeometryPartSpec[] = [];
  const escortEnergy: GeometryPartSpec[] = [];
  const escortHull = createBevelExtrudePart(
    [
      [0, 0.16],
      [0.095, -0.07],
      [0.03, -0.04],
      [0, -0.09],
      [-0.03, -0.04],
      [-0.095, -0.07],
    ],
    0.028,
    0.006,
    0.006,
    1,
    3,
  );
  const escortSpine = createBevelExtrudePart(
    [
      [-0.07, 0],
      [0.12, 0],
      [0.02, 0.048],
      [-0.05, 0.04],
    ],
    0.016,
    0.004,
    0.004,
    1,
    3,
  );
  const escortNose = createFacetedCrystalPart(0.08, 0.022, 4, 0.6, 0.4);
  const escortSlots: readonly { x: number; y: number; z: number; bank: number }[] = [
    { x: -0.46, y: 0.16, z: 0.24, bank: 0.22 },
    { x: 0.46, y: 0.16, z: 0.24, bank: -0.22 },
    { x: -0.50, y: -0.14, z: -0.22, bank: 0.30 },
    { x: 0.50, y: -0.14, z: -0.22, bank: -0.30 },
  ];
  for (const slot of escortSlots) {
    addPart(
      escortArmor,
      out,
      escortHull.clone(),
      makeTransform(slot.x, slot.y, slot.z, Math.PI * 0.5, 0, slot.bank),
      upperIndigo,
    );
    addPart(
      escortTrim,
      out,
      escortSpine.clone(),
      makeTransform(slot.x, slot.y + 0.022, slot.z, 0, Math.PI * 0.5, slot.bank),
      bronze,
    );
    addPart(
      escortEnergy,
      out,
      escortNose.clone(),
      makeTransform(slot.x, slot.y, slot.z + 0.12, Math.PI * 0.5, 0, 0),
      warmGold,
    );
  }
  trackGeo(out, escortHull);
  trackGeo(out, escortSpine);
  trackGeo(out, escortNose);

  out.articulated.push({
    name: 'escort_corvettes',
    pivot: [0, 0.80, 0.02],
    motion: 'drone_ring',
    speed: 1.45,
    amp: 0.24,
    castBoost: 2.9,
    attackBoost: 2.2,
    armor: escortArmor,
    trim: escortTrim,
    energy: escortEnergy,
  });

  for (const side of [-1, 1] as const) {
    addPart(
      out.wingParts,
      out,
      createCurvedBladePart(0.56, 0.14, 0.026, side * 0.15, 0.05, 6),
      makeTransform(side * 0.30, 1.02, -0.30, -0.22, side * 0.24, -side * 0.84),
    );
  }
};

const buildS24Europa: BespokeUnitBuilder = (_ctx, out) => {
  const iceBlue: RgbTriple = [0.54, 0.82, 0.95];
  const deepOcean: RgbTriple = [0.14, 0.32, 0.48];
  const frostSilver: RgbTriple = [0.76, 0.92, 0.98];
  const cryoTeal: RgbTriple = [0.36, 0.94, 0.84];

  out.moveStyle = 'gyro_orbit';
  out.headTopLocalY = 1.62;
  out.weaponGlowHex = 0x5cf2dc;
  out.crystalHex = 0x7be6ff;
  out.crystalOpacity = 0.68;
  out.crystalIntensity = 0.58;

  addPart(
    out.armor,
    out,
    createLoftY(
      [
        { y: 1.06, rx: 0.25, rz: 0.27, rot: Math.PI / 6 },
        { y: 1.22, rx: 0.32, rz: 0.34, rot: Math.PI / 6 },
        { y: 1.44, rx: 0.17, rz: 0.19, rot: Math.PI / 6 },
        { y: 1.62, rx: 0.02, rz: 0.02, rot: Math.PI / 6 },
      ],
      6,
    ),
    undefined,
    iceBlue,
  );
  addPart(
    out.trim,
    out,
    createChamferedHexPart(0.32, 0.05, 0.008, 0.24),
    makeTransform(0, 1.20, 0, Math.PI * 0.5, 0, 0),
    frostSilver,
  );

  addPart(
    out.armor,
    out,
    createLoftY(
      [
        { y: 0.56, rx: 0.05, rz: 0.05, rot: Math.PI / 6 },
        { y: 0.72, rx: 0.19, rz: 0.21, rot: Math.PI / 6 },
        { y: 0.88, rx: 0.29, rz: 0.31, rot: Math.PI / 6 },
        { y: 0.96, rx: 0.23, rz: 0.25, rot: Math.PI / 6 },
      ],
      6,
    ),
    undefined,
    deepOcean,
  );
  addPart(
    out.trim,
    out,
    createChamferedHexPart(0.30, 0.045, 0.008, 0.22),
    makeTransform(0, 0.86, 0, Math.PI * 0.5, 0, 0),
    frostSilver,
  );

  addPart(
    out.crystal,
    out,
    createFacetedCrystalPart(0.32, 0.16, 6, 0.5, 0.5),
    makeTransform(0, 1.00, 0),
    cryoTeal,
  );
  addPart(
    out.energy,
    out,
    createTubePathPart(createCircularRingPoints(0.24, 12, 'xz', [0, 1.00, 0]), 0.015, 14, 5, true),
    undefined,
    cryoTeal,
  );

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const fin = createBevelExtrudePart(
      [
        [0.0, -0.34],
        [0.16, -0.14],
        [0.20, 0.04],
        [0.14, 0.28],
        [0.0, 0.36],
      ],
      0.032,
      0.006,
      0.006,
      1,
      4,
    );
    addPart(
      out.matte,
      out,
      fin,
      makeTransform(Math.sin(a) * 0.25, 1.04, Math.cos(a) * 0.25, 0, a - Math.PI * 0.5, 0),
      deepOcean,
    );
    addPart(
      out.crystal,
      out,
      createFacetedCrystalPart(0.30, 0.056, 5, 0.6, 0.4),
      makeTransform(Math.sin(a) * 0.34, 1.26, Math.cos(a) * 0.34, 0.28 * Math.cos(a), a, -0.28 * Math.sin(a)),
      iceBlue,
    );
  }

  for (const side of [-1, 1] as const) {
    addPart(
      out.trim,
      out,
      createTubePathPart(
        [
          [side * 0.22, 0.74, -0.06],
          [side * 0.38, 1.00, -0.14],
          [side * 0.22, 1.26, -0.06],
        ],
        0.024,
        12,
        6,
      ),
      undefined,
      frostSilver,
    );
  }

  const turretArmor: GeometryPartSpec[] = [];
  const turretTrim: GeometryPartSpec[] = [];
  const turretEnergy: GeometryPartSpec[] = [];
  addPart(
    turretArmor,
    out,
    createChamferedHexPart(0.32, 0.09, 0.012, 0.20),
    makeTransform(0, 0, 0, Math.PI * 0.5, 0, 0),
    deepOcean,
  );
  addPart(
    turretTrim,
    out,
    createArchRibPart(0.36, 0.30, Math.PI * 1.4, 0.034, 0.006),
    makeTransform(0, 0, 0, Math.PI * 0.5, -Math.PI * 0.5, 0),
    frostSilver,
  );

  const barrelOffsets: readonly [number, number][] = [
    [-0.22, 0.11],
    [0.22, 0.11],
    [-0.22, -0.11],
    [0.22, -0.11],
  ];
  const barrelGeo = createTaperedTubePart(
    [
      [0, 0, -0.06],
      [0, 0, 0.56],
    ],
    0.034,
    0.021,
    8,
    6,
  );
  const coilGeo = createLathePart(
    [
      [0.026, -0.018],
      [0.046, 0.0],
      [0.026, 0.018],
    ],
    8,
  );
  const muzzleGeo = createFacetedCrystalPart(0.08, 0.024, 4, 0.65, 0.35);

  for (const [bx, by] of barrelOffsets) {
    addPart(turretArmor, out, barrelGeo.clone(), makeTransform(bx, by, 0), iceBlue);
    addPart(turretTrim, out, coilGeo.clone(), makeTransform(bx, by, 0.16, Math.PI * 0.5, 0, 0), frostSilver);
    addPart(turretEnergy, out, coilGeo.clone(), makeTransform(bx, by, 0.36, Math.PI * 0.5, 0, 0), cryoTeal);
    addPart(turretEnergy, out, muzzleGeo.clone(), makeTransform(bx, by, 0.56, Math.PI * 0.5, 0, 0), cryoTeal);
  }
  trackGeo(out, barrelGeo);
  trackGeo(out, coilGeo);
  trackGeo(out, muzzleGeo);

  out.articulated.push({
    name: 'quad_rail_turret',
    pivot: [0, 1.00, 0.02],
    motion: 'turret_aim',
    speed: 1.9,
    amp: 0.32,
    castBoost: 2.6,
    attackBoost: 2.4,
    armor: turretArmor,
    trim: turretTrim,
    energy: turretEnergy,
  });

  const sonarArmor: GeometryPartSpec[] = [];
  const sonarTrim: GeometryPartSpec[] = [];
  const sonarEnergy: GeometryPartSpec[] = [];
  addPart(
    sonarArmor,
    out,
    createLathePart(
      [
        [0.018, -0.22],
        [0.095, -0.10],
        [0.17, 0.04],
        [0.14, 0.12],
      ],
      10,
    ),
    undefined,
    deepOcean,
  );
  for (let i = 0; i < 3; i += 1) {
    const baseA = (i / 3) * Math.PI * 2;
    const helixPts: Vec3Tuple[] = [];
    for (let s = 0; s <= 6; s += 1) {
      const t = s / 6;
      const a = baseA + t * Math.PI * 1.4;
      const r = 0.03 + t * 0.16;
      const y = -0.20 + t * 0.30;
      helixPts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    addPart(sonarTrim, out, createTubePathPart(helixPts, 0.015, 12, 5), undefined, frostSilver);
  }
  addPart(
    sonarEnergy,
    out,
    createTubePathPart(createCircularRingPoints(0.11, 10, 'xz', [0, -0.10, 0]), 0.012, 12, 5, true),
    undefined,
    cryoTeal,
  );
  addPart(
    sonarEnergy,
    out,
    createFacetedCrystalPart(0.10, 0.038, 6, 0.35, 0.65),
    makeTransform(0, -0.21, 0),
    cryoTeal,
  );
  out.articulated.push({
    name: 'abyss_sonar_cone',
    pivot: [0, 0.45, 0],
    motion: 'spin_y',
    speed: 2.6,
    amp: 0.25,
    castBoost: 3.3,
    attackBoost: 2.0,
    armor: sonarArmor,
    trim: sonarTrim,
    energy: sonarEnergy,
  });

  for (const side of [-1, 1] as const) {
    addPart(
      out.wingParts,
      out,
      createFacetedCrystalPart(0.46, 0.09, 5, 0.6, 0.4),
      makeTransform(side * 0.36, 1.18, -0.20, -0.22, side * 0.22, -side * 0.62),
    );
  }
};

const buildS25WhiteRing: BespokeUnitBuilder = (_ctx, out) => {
  const navySteel: RgbTriple = [0.18, 0.30, 0.48];
  const titanium: RgbTriple = [0.78, 0.84, 0.92];
  const darkAnchor: RgbTriple = [0.16, 0.20, 0.28];
  const goldAccent: RgbTriple = [0.86, 0.72, 0.46];
  const waveViolet: RgbTriple = [0.62, 0.56, 1.0];

  out.moveStyle = 'gyro_orbit';
  out.headTopLocalY = 1.60;
  out.weaponGlowHex = 0x9b8eff;
  out.crystalHex = 0x8ea6ff;
  out.crystalOpacity = 0.58;
  out.crystalIntensity = 0.56;

  addPart(
    out.matte,
    out,
    createLoftY(
      [
        { y: 0.16, rx: 0.42, rz: 0.38 },
        { y: 0.28, rx: 0.36, rz: 0.32 },
        { y: 0.42, rx: 0.26, rz: 0.24 },
      ],
      8,
    ),
    undefined,
    darkAnchor,
  );
  addPart(
    out.armor,
    out,
    createChamferedHexPart(0.32, 0.08, 0.012, 0.10),
    makeTransform(0, 0.34, 0, Math.PI * 0.5, 0, 0),
    navySteel,
  );

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const claw = createBevelExtrudePart(
      [
        [0.0, 0.0],
        [0.24, -0.06],
        [0.28, 0.02],
        [0.12, 0.18],
        [0.0, 0.20],
      ],
      0.064,
      0.01,
      0.01,
      1,
      4,
    );
    addPart(
      out.matte,
      out,
      claw,
      makeTransform(Math.sin(a) * 0.28, 0.24, Math.cos(a) * 0.28, 0, a - Math.PI * 0.5, 0),
      darkAnchor,
    );
  }

  for (const side of [-1, 1] as const) {
    addPart(
      out.armor,
      out,
      createArchRibPart(0.62, 0.54, Math.PI * 0.48, 0.072, 0.008),
      makeTransform(0, 0.94, 0, 0, 0, side > 0 ? -Math.PI * 0.22 : Math.PI + Math.PI * 0.22),
      navySteel,
    );
    addPart(
      out.trim,
      out,
      createLathePart(
        [
          [0.04, -0.05],
          [0.075, 0.0],
          [0.04, 0.05],
        ],
        8,
      ),
      makeTransform(side * 0.59, 0.94, 0, 0, 0, Math.PI * 0.5),
      goldAccent,
    );
  }

  const shieldDisc = createOrganicShellPart(
    14,
    8,
    (u, v) => {
      const a = u * Math.PI * 2;
      const r = 0.02 + v * 0.27;
      const wave = Math.sin(v * Math.PI * 4) * 0.022 + (1 - v * v) * 0.04;
      return [Math.cos(a) * r, 0.94 + Math.sin(a) * r, wave];
    },
    true,
  );
  addPart(out.crystal, out, normalizeBoxUvs(shieldDisc, 2.2), undefined, waveViolet);
  addPart(
    out.energy,
    out,
    createFacetedCrystalPart(0.18, 0.08, 6, 0.5, 0.5),
    makeTransform(0, 0.94, 0.03),
    waveViolet,
  );
  addPart(
    out.energy,
    out,
    createTubePathPart(createCircularRingPoints(0.18, 12, 'xy', [0, 0.94, 0.03]), 0.012, 14, 5, true),
    undefined,
    waveViolet,
  );

  const outerArmor: GeometryPartSpec[] = [];
  const outerTrim: GeometryPartSpec[] = [];
  const outerEnergy: GeometryPartSpec[] = [];
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    addPart(
      outerArmor,
      out,
      createArchRibPart(0.55, 0.44, Math.PI * 0.42, 0.072, 0.008),
      makeTransform(0, 0, 0, 0, 0, a),
      i % 2 === 0 ? navySteel : titanium,
    );
    addPart(
      outerTrim,
      out,
      createArchRibPart(0.57, 0.52, Math.PI * 0.34, 0.038, 0),
      makeTransform(0, 0, 0, 0, 0, a + Math.PI * 0.25),
      goldAccent,
    );
    addPart(
      outerEnergy,
      out,
      createFacetedCrystalPart(0.08, 0.032, 4, 0.5, 0.5),
      makeTransform(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0, 0, 0, a + Math.PI * 0.5),
      waveViolet,
    );
  }
  out.articulated.push({
    name: 'outer_standing_ring',
    pivot: [0, 0.94, 0],
    motion: 'spin_y',
    speed: 1.55,
    amp: 0.25,
    castBoost: 3.4,
    attackBoost: 2.2,
    armor: outerArmor,
    trim: outerTrim,
    energy: outerEnergy,
  });

  const innerArmor: GeometryPartSpec[] = [];
  const innerTrim: GeometryPartSpec[] = [];
  const innerEnergy: GeometryPartSpec[] = [];
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    addPart(
      innerArmor,
      out,
      createArchRibPart(0.39, 0.31, Math.PI * 0.56, 0.056, 0.006),
      makeTransform(0, 0, 0, 0, Math.PI * 0.5, a),
      titanium,
    );
  }
  addPart(
    innerTrim,
    out,
    createGearWheelPart(0.37, 0.31, 12, 0.024, 0),
    makeTransform(0, 0, 0, 0, Math.PI * 0.5, 0),
    goldAccent,
  );
  addPart(
    innerEnergy,
    out,
    createTubePathPart(createCircularRingPoints(0.31, 14, 'yz', [0, 0, 0]), 0.013, 14, 5, true),
    undefined,
    waveViolet,
  );
  out.articulated.push({
    name: 'inner_standing_ring',
    pivot: [0, 0.94, 0],
    motion: 'spin_x',
    speed: -2.4,
    amp: 0.25,
    castBoost: 3.8,
    attackBoost: 2.5,
    armor: innerArmor,
    trim: innerTrim,
    energy: innerEnergy,
  });

  for (const side of [-1, 1] as const) {
    addPart(
      out.wingParts,
      out,
      createArchRibPart(0.42, 0.34, Math.PI * 0.72, 0.036, 0.008),
      makeTransform(side * 0.42, 0.98, -0.26, 0.14, side * 0.42, -side * 0.2),
    );
  }
};

const buildS26Magellan: BespokeUnitBuilder = (_ctx, out) => {
  const jadeEmerald: RgbTriple = [0.22, 0.64, 0.52];
  const celadonSail: RgbTriple = [0.54, 0.88, 0.76];
  const antiqueBronze: RgbTriple = [0.80, 0.58, 0.32];
  const deepTeal: RgbTriple = [0.12, 0.30, 0.28];
  const starEmerald: RgbTriple = [0.46, 0.98, 0.78];

  out.moveStyle = 'aero_bank';
  out.headTopLocalY = 1.62;
  out.weaponGlowHex = 0x5ff5c2;
  out.crystalHex = 0x74f8ce;
  out.crystalOpacity = 0.56;
  out.crystalIntensity = 0.52;

  addPart(
    out.armor,
    out,
    createHullLoftZ([
      { z: -0.50, halfW: 0.09, topY: 0.70, botY: 0.54, deckFlat: 0.48, keelSharp: 0.24 },
      { z: -0.22, halfW: 0.20, topY: 0.76, botY: 0.46, deckFlat: 0.45, keelSharp: 0.18 },
      { z: 0.08, halfW: 0.22, topY: 0.74, botY: 0.42, deckFlat: 0.42, keelSharp: 0.15 },
      { z: 0.34, halfW: 0.13, topY: 0.66, botY: 0.48, deckFlat: 0.32, keelSharp: 0.12 },
      { z: 0.58, halfW: 0.025, topY: 0.60, botY: 0.56, deckFlat: 0.20, keelSharp: 0.12 },
    ]),
    undefined,
    jadeEmerald,
  );

  addPart(
    out.trim,
    out,
    createTaperedTubePart(
      [
        [0, 0.58, 0.42],
        [0, 0.62, 0.66],
      ],
      0.028,
      0.008,
      6,
      6,
    ),
    undefined,
    antiqueBronze,
  );

  for (const zRib of [-0.24, 0.04, 0.24] as const) {
    addPart(
      out.trim,
      out,
      createArchRibPart(0.24, 0.20, Math.PI * 1.05, 0.032, 0.005),
      makeTransform(0, 0.60, zRib, 0, 0, Math.PI * 0.5),
      antiqueBronze,
    );
  }

  addPart(
    out.matte,
    out,
    createCurvedBladePart(0.24, 0.12, 0.026, -0.06, 0.03, 6),
    makeTransform(0, 0.46, -0.22, Math.PI, Math.PI * 0.5, 0),
    deepTeal,
  );
  addPart(
    out.trim,
    out,
    createGearWheelPart(0.14, 0.07, 10, 0.024, 0),
    makeTransform(0, 0.62, -0.50, 0, 0, 0),
    antiqueBronze,
  );
  addPart(
    out.energy,
    out,
    createFacetedCrystalPart(0.14, 0.055, 6, 0.6, 0.4),
    makeTransform(0, 0.62, -0.52, -Math.PI * 0.5, 0, 0),
    starEmerald,
  );

  for (const side of [-1, 1] as const) {
    addPart(
      out.trim,
      out,
      createBevelExtrudePart(
        [
          [0, 0.14],
          [0.14, 0.0],
          [0.10, -0.06],
          [-0.04, 0.06],
        ],
        0.03,
        0.006,
        0.006,
        1,
        3,
      ),
      makeTransform(side * 0.16, 0.38, 0.14, 0, side > 0 ? 0 : Math.PI, 0),
      antiqueBronze,
    );
    addPart(
      out.matte,
      out,
      createLathePart(
        [
          [0.024, -0.18],
          [0.055, -0.10],
          [0.058, 0.10],
          [0.030, 0.22],
        ],
        10,
      ),
      makeTransform(side * 0.24, 0.34, 0.16, Math.PI * 0.5, 0, 0),
      deepTeal,
    );
    addPart(
      out.energy,
      out,
      createFacetedCrystalPart(0.12, 0.038, 6, 0.65, 0.35),
      makeTransform(side * 0.24, 0.34, 0.40, Math.PI * 0.5, 0, 0),
      starEmerald,
    );
  }

  const sailArmor: GeometryPartSpec[] = [];
  const sailTrim: GeometryPartSpec[] = [];
  const sailEnergy: GeometryPartSpec[] = [];
  const sailCrystal: GeometryPartSpec[] = [];

  const mainSailMat = makeTransform(0.06, 0.06, -0.02, -0.08, -0.22, -0.16);
  addPart(
    sailArmor,
    out,
    createCurvedSolarSailLoft(0.90, 0.34, 0.12, 0.16, 0.16, 0.024, 7),
    mainSailMat,
    celadonSail,
  );
  addPart(
    sailTrim,
    out,
    createTubePathPart(
      [
        [0.06, 0.04, -0.02],
        [0.17, 0.45, 0.10],
        [0.30, 0.92, 0.02],
      ],
      0.018,
      10,
      5,
    ),
    undefined,
    antiqueBronze,
  );
  addPart(
    sailEnergy,
    out,
    createTubePathPart(
      [
        [0.06, 0.10, 0.0],
        [0.13, 0.47, 0.14],
        [0.22, 0.84, 0.04],
      ],
      0.011,
      10,
      4,
    ),
    undefined,
    starEmerald,
  );

  const portSailMat = makeTransform(-0.08, 0.02, 0.02, 0.14, 0.32, 1.04);
  addPart(
    sailArmor,
    out,
    createCurvedSolarSailLoft(0.64, 0.34, 0.13, 0.14, -0.12, 0.022, 6),
    portSailMat,
    jadeEmerald,
  );
  addPart(
    sailCrystal,
    out,
    createCurvedSolarSailLoft(0.50, 0.22, 0.09, 0.13, -0.09, 0.014, 5),
    makeTransform(-0.10, 0.04, 0.05, 0.14, 0.32, 1.04),
    starEmerald,
  );
  addPart(
    sailTrim,
    out,
    createTubePathPart(
      [
        [-0.06, 0.02, 0.02],
        [-0.32, 0.22, 0.12],
        [-0.60, 0.38, 0.04],
      ],
      0.017,
      10,
      5,
    ),
    undefined,
    antiqueBronze,
  );

  const jibSailMat = makeTransform(0.10, -0.04, 0.10, 0.22, -0.34, -1.24);
  addPart(
    sailArmor,
    out,
    createCurvedSolarSailLoft(0.54, 0.26, 0.09, 0.11, 0.10, 0.02, 6),
    jibSailMat,
    celadonSail,
  );
  addPart(
    sailTrim,
    out,
    createTubePathPart(
      [
        [0.08, -0.04, 0.10],
        [0.32, 0.06, 0.20],
        [0.54, 0.14, 0.14],
      ],
      0.015,
      8,
      5,
    ),
    undefined,
    antiqueBronze,
  );
  addPart(
    sailEnergy,
    out,
    createArchRibPart(0.28, 0.24, Math.PI * 0.85, 0.018, 0),
    makeTransform(0.0, 0.04, -0.02, 0.16, 0, Math.PI * 0.36),
    starEmerald,
  );

  out.articulated.push({
    name: 'asymmetric_solar_sails',
    pivot: [0, 0.66, -0.04],
    motion: 'wings_spread',
    speed: 1.75,
    amp: 0.34,
    castBoost: 2.9,
    attackBoost: 2.1,
    armor: sailArmor,
    trim: sailTrim,
    energy: sailEnergy,
    crystal: sailCrystal,
  });

  for (const side of [-1, 1] as const) {
    addPart(
      out.wingParts,
      out,
      createArchRibPart(0.46, 0.38, Math.PI * 0.65, 0.028, 0.006),
      makeTransform(side * 0.22, 0.84, -0.32, -0.18, side * 0.36, -side * 0.45),
    );
  }
};

const buildS27Ring: BespokeUnitBuilder = (_ctx, out) => {
  const obsidian: RgbTriple = [0.14, 0.11, 0.22];
  const antimatterViolet: RgbTriple = [0.38, 0.22, 0.56];
  const darkPlatinum: RgbTriple = [0.64, 0.56, 0.76];
  const magentaPlasma: RgbTriple = [0.92, 0.32, 1.0];

  out.moveStyle = 'heavy_tread';
  out.headTopLocalY = 1.72;
  out.weaponGlowHex = 0xda4aff;
  out.crystalHex = 0xc970ff;
  out.crystalOpacity = 0.64;
  out.crystalIntensity = 0.68;

  addPart(
    out.matte,
    out,
    createLoftY(
      [
        { y: 0.16, rx: 0.56, rz: 0.56, rot: Math.PI / 8 },
        { y: 0.28, rx: 0.50, rz: 0.50, rot: Math.PI / 8 },
        { y: 0.40, rx: 0.38, rz: 0.38, rot: Math.PI / 8 },
      ],
      8,
    ),
    undefined,
    obsidian,
  );
  addPart(
    out.armor,
    out,
    createChamferedHexPart(0.42, 0.07, 0.012, 0.16),
    makeTransform(0, 0.34, 0, Math.PI * 0.5, 0, 0),
    antimatterViolet,
  );

  addPart(
    out.armor,
    out,
    createLoftY(
      [
        { y: 0.36, rx: 0.22, rz: 0.22, rot: Math.PI * 0.25 },
        { y: 0.54, rx: 0.14, rz: 0.14, rot: Math.PI * 0.25 },
        { y: 0.74, rx: 0.02, rz: 0.02, rot: Math.PI * 0.25 },
      ],
      4,
    ),
    undefined,
    obsidian,
  );
  addPart(
    out.armor,
    out,
    createLoftY(
      [
        { y: 1.16, rx: 0.02, rz: 0.02, rot: Math.PI * 0.25 },
        { y: 1.40, rx: 0.16, rz: 0.16, rot: Math.PI * 0.25 },
        { y: 1.56, rx: 0.20, rz: 0.20, rot: Math.PI * 0.25 },
        { y: 1.66, rx: 0.04, rz: 0.04, rot: Math.PI * 0.25 },
      ],
      4,
    ),
    undefined,
    obsidian,
  );
  addPart(
    out.crystal,
    out,
    createFacetedCrystalPart(0.18, 0.082, 4, 0.65, 0.35),
    makeTransform(0, 1.59, 0),
    magentaPlasma,
  );

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    addPart(
      out.armor,
      out,
      createArchRibPart(0.70, 0.56, Math.PI * 0.60, 0.095, 0.008),
      makeTransform(Math.sin(a) * 0.08, 0.94, Math.cos(a) * 0.08, 0, a - Math.PI * 0.5, 0),
      i % 2 === 0 ? obsidian : antimatterViolet,
    );
    addPart(
      out.trim,
      out,
      createArchRibPart(0.73, 0.67, Math.PI * 0.50, 0.042, 0),
      makeTransform(Math.sin(a) * 0.08, 0.94, Math.cos(a) * 0.08, 0, a - Math.PI * 0.5, 0),
      darkPlatinum,
    );
  }

  for (let i = 0; i < 3; i += 1) {
    const a0 = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const a1 = ((i + 1) / 4) * Math.PI * 2 + Math.PI * 0.25;
    const midA = (a0 + a1) * 0.5;
    const yBase = 0.72 + i * 0.22;
    addPart(
      out.energy,
      out,
      createTubePathPart(
        [
          [Math.sin(a0) * 0.56, yBase, Math.cos(a0) * 0.56],
          [Math.sin(a0 + 0.38) * 0.46, yBase + 0.09, Math.cos(a0 + 0.38) * 0.46],
          [Math.sin(midA) * 0.58, yBase - 0.07, Math.cos(midA) * 0.58],
          [Math.sin(a1 - 0.38) * 0.44, yBase + 0.08, Math.cos(a1 - 0.38) * 0.44],
          [Math.sin(a1) * 0.56, yBase, Math.cos(a1) * 0.56],
        ],
        0.015,
        12,
        4,
      ),
      undefined,
      magentaPlasma,
    );
  }

  const torusArmor: GeometryPartSpec[] = [];
  const torusTrim: GeometryPartSpec[] = [];
  const torusEnergy: GeometryPartSpec[] = [];
  const torusCrystal: GeometryPartSpec[] = [];

  addPart(
    torusEnergy,
    out,
    createTubePathPart(createCircularRingPoints(0.43, 14, 'xz'), 0.048, 16, 6, true),
    undefined,
    magentaPlasma,
  );
  addPart(
    torusCrystal,
    out,
    createTubePathPart(createCircularRingPoints(0.43, 14, 'xz'), 0.076, 16, 5, true),
    undefined,
    magentaPlasma,
  );
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    addPart(
      torusArmor,
      out,
      createArchRibPart(0.14, 0.088, Math.PI * 1.4, 0.042, 0),
      makeTransform(Math.sin(a) * 0.43, 0, Math.cos(a) * 0.43, 0, a, 0),
      obsidian,
    );
    addPart(
      torusTrim,
      out,
      createArchRibPart(0.155, 0.125, Math.PI * 1.0, 0.024, 0),
      makeTransform(Math.sin(a) * 0.43, 0, Math.cos(a) * 0.43, 0, a, 0),
      darkPlatinum,
    );
  }
  out.articulated.push({
    name: 'tokamak_plasma_ring',
    pivot: [0, 0.94, 0],
    motion: 'spin_y',
    speed: 3.3,
    amp: 0.28,
    castBoost: 3.6,
    attackBoost: 2.5,
    armor: torusArmor,
    trim: torusTrim,
    energy: torusEnergy,
    crystal: torusCrystal,
  });

  const pulseArmor: GeometryPartSpec[] = [];
  const pulseEnergy: GeometryPartSpec[] = [];
  const pulseCrystal: GeometryPartSpec[] = [];
  const coreShell = createOrganicShellPart(
    10,
    6,
    (u, v) => {
      const theta = 0.08 + (1 - v) * (Math.PI - 0.16);
      const phi = u * Math.PI * 2;
      const r = 0.14 * (1 + 0.22 * Math.cos(phi * 4) * Math.sin(theta));
      return [
        Math.sin(theta) * Math.cos(phi) * r,
        Math.cos(theta) * r * 1.25,
        Math.sin(theta) * Math.sin(phi) * r,
      ];
    },
    true,
  );
  addPart(pulseArmor, out, normalizeBoxUvs(coreShell, 2.5), undefined, antimatterViolet);
  addPart(
    pulseEnergy,
    out,
    createFacetedCrystalPart(0.28, 0.09, 6, 0.5, 0.5),
    undefined,
    magentaPlasma,
  );
  addPart(
    pulseCrystal,
    out,
    createTubePathPart(createCircularRingPoints(0.23, 12, 'xz'), 0.015, 14, 5, true),
    makeTransform(0, 0, 0, 0.48, 0, 0.32),
    magentaPlasma,
  );
  out.articulated.push({
    name: 'singularity_pulse_core',
    pivot: [0, 0.94, 0],
    motion: 'bob_pulse',
    speed: 2.6,
    amp: 0.075,
    castBoost: 2.8,
    attackBoost: 2.1,
    armor: pulseArmor,
    energy: pulseEnergy,
    crystal: pulseCrystal,
  });

  for (const side of [-1, 1] as const) {
    addPart(
      out.wingParts,
      out,
      createArchRibPart(0.56, 0.46, Math.PI * 0.78, 0.044, 0.008),
      makeTransform(side * 0.34, 1.06, -0.28, 0.12, side * 0.34, -side * 0.32),
    );
  }
};

const buildS28Vulcan: BespokeUnitBuilder = (_ctx, out) => {
  const forgedGold: RgbTriple = [0.86, 0.68, 0.34];
  const smeltedCopper: RgbTriple = [0.72, 0.44, 0.22];
  const furnaceIron: RgbTriple = [0.24, 0.25, 0.30];
  const moltenAmber: RgbTriple = [1.0, 0.68, 0.22];

  out.moveStyle = 'heavy_tread';
  out.headTopLocalY = 1.72;
  out.weaponGlowHex = 0xffaa30;
  out.crystalHex = 0xffc454;
  out.crystalOpacity = 0.56;
  out.crystalIntensity = 0.60;

  for (const side of [-1, 1] as const) {
    addPart(
      out.armor,
      out,
      createLoftY(
        [
          { y: 0.22, rx: 0.17, rz: 0.25, cx: side * 0.42 },
          { y: 0.42, rx: 0.15, rz: 0.22, cx: side * 0.42 },
          { y: 0.86, rx: 0.16, rz: 0.20, cx: side * 0.40 },
          { y: 1.20, rx: 0.18, rz: 0.22, cx: side * 0.38 },
          { y: 1.34, rx: 0.14, rz: 0.18, cx: side * 0.34 },
        ],
        6,
      ),
      undefined,
      forgedGold,
    );
    addPart(
      out.matte,
      out,
      createLoftY(
        [
          { y: 0.16, rx: 0.21, rz: 0.29, cx: side * 0.44 },
          { y: 0.26, rx: 0.18, rz: 0.25, cx: side * 0.43 },
        ],
        6,
      ),
      undefined,
      furnaceIron,
    );
    addPart(
      out.trim,
      out,
      createTubePathPart(
        [
          [side * 0.52, 0.34, -0.06],
          [side * 0.56, 0.76, -0.14],
          [side * 0.48, 1.18, -0.10],
          [side * 0.22, 1.38, -0.06],
        ],
        0.028,
        12,
        6,
      ),
      undefined,
      smeltedCopper,
    );
    addPart(
      out.energy,
      out,
      createBevelExtrudePart(
        [
          [-0.03, -0.14],
          [0.03, -0.14],
          [0.03, 0.14],
          [-0.03, 0.14],
        ],
        0.026,
        0.005,
        0.005,
        1,
        3,
      ),
      makeTransform(side * 0.40, 0.84, 0.20),
      moltenAmber,
    );
  }

  addPart(
    out.armor,
    out,
    createArchRibPart(0.52, 0.36, Math.PI * 0.96, 0.24, 0.014),
    makeTransform(0, 1.00, -0.02, 0, 0, Math.PI * 0.5),
    forgedGold,
  );
  addPart(
    out.matte,
    out,
    createArchRibPart(0.56, 0.48, Math.PI * 0.84, 0.12, 0.008),
    makeTransform(0, 1.00, -0.02, 0, 0, Math.PI * 0.5),
    furnaceIron,
  );

  addPart(
    out.matte,
    out,
    createLathePart(
      [
        [0.024, 0.20],
        [0.11, 0.36],
        [0.20, 0.56],
        [0.24, 0.72],
        [0.18, 0.86],
      ],
      10,
    ),
    undefined,
    furnaceIron,
  );
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    addPart(
      out.trim,
      out,
      createCurvedBladePart(0.50, 0.15, 0.034, 0.12, 0.05, 6),
      makeTransform(Math.sin(a) * 0.08, 0.72, Math.cos(a) * 0.08, Math.PI - 0.12, a, 0.24),
      smeltedCopper,
    );
  }
  addPart(
    out.energy,
    out,
    createFacetedCrystalPart(0.14, 0.056, 6, 0.35, 0.65),
    makeTransform(0, 0.26, 0),
    moltenAmber,
  );
  addPart(
    out.energy,
    out,
    createChamferedHexPart(0.16, 0.04, 0.008, 0.06),
    makeTransform(0, 0.92, 0.06),
    moltenAmber,
  );

  const hammerArmor: GeometryPartSpec[] = [];
  const hammerTrim: GeometryPartSpec[] = [];
  const hammerEnergy: GeometryPartSpec[] = [];

  addPart(
    hammerArmor,
    out,
    createTaperedTubePart(
      [
        [-0.50, 0, 0],
        [0.50, 0, 0],
      ],
      0.046,
      0.046,
      6,
      8,
    ),
    undefined,
    furnaceIron,
  );

  for (const side of [-1, 1] as const) {
    addPart(
      hammerArmor,
      out,
      createTaperedTubePart(
        [
          [side * 0.50, 0, 0],
          [side * 0.52, 0.12, 0.34],
        ],
        0.044,
        0.036,
        6,
        6,
      ),
      undefined,
      furnaceIron,
    );
    addPart(
      hammerTrim,
      out,
      createTubePathPart(
        [
          [side * 0.48, -0.06, 0.04],
          [side * 0.50, 0.02, 0.20],
          [side * 0.51, 0.06, 0.32],
        ],
        0.020,
        8,
        5,
      ),
      undefined,
      smeltedCopper,
    );
    addPart(
      hammerArmor,
      out,
      createLoftY(
        [
          { y: -0.14, rx: 0.13, rz: 0.15 },
          { y: -0.08, rx: 0.16, rz: 0.18 },
          { y: 0.10, rx: 0.15, rz: 0.17 },
          { y: 0.18, rx: 0.11, rz: 0.13 },
        ],
        8,
      ),
      makeTransform(side * 0.52, 0.12, 0.38, 0.22, 0, 0),
      forgedGold,
    );
    addPart(
      hammerTrim,
      out,
      createChamferedHexPart(0.14, 0.05, 0.008, 0),
      makeTransform(side * 0.52, 0.28, 0.42, Math.PI * 0.5 + 0.22, 0, 0),
      smeltedCopper,
    );
    addPart(
      hammerEnergy,
      out,
      createChamferedHexPart(0.12, 0.035, 0.006, 0),
      makeTransform(side * 0.52, -0.02, 0.35, Math.PI * 0.5 + 0.22, 0, 0),
      moltenAmber,
    );
  }
  out.articulated.push({
    name: 'twin_gravity_hammers',
    pivot: [0, 1.02, 0.08],
    motion: 'hammer_slam',
    speed: 1.9,
    amp: 0.15,
    castBoost: 2.4,
    attackBoost: 2.2,
    armor: hammerArmor,
    trim: hammerTrim,
    energy: hammerEnergy,
  });

  const gearArmor: GeometryPartSpec[] = [];
  const gearTrim: GeometryPartSpec[] = [];
  const gearEnergy: GeometryPartSpec[] = [];
  addPart(
    gearArmor,
    out,
    createGearWheelPart(0.27, 0.13, 12, 0.070, 0.006),
    undefined,
    forgedGold,
  );
  addPart(
    gearTrim,
    out,
    createChamferedHexPart(0.16, 0.082, 0.008, 0.08),
    undefined,
    smeltedCopper,
  );
  addPart(
    gearEnergy,
    out,
    createFacetedCrystalPart(0.12, 0.070, 6, 0.5, 0.5),
    makeTransform(0, 0, 0, Math.PI * 0.5, 0, 0),
    moltenAmber,
  );
  out.articulated.push({
    name: 'crown_flywheel_gear',
    pivot: [0, 1.43, -0.06],
    motion: 'spin_z',
    speed: 3.1,
    amp: 0.25,
    castBoost: 3.6,
    attackBoost: 2.4,
    armor: gearArmor,
    trim: gearTrim,
    energy: gearEnergy,
  });

  for (const side of [-1, 1] as const) {
    addPart(
      out.wingParts,
      out,
      createHexMirrorTilePart(0.28, 0.036, 0.012, -0.018),
      makeTransform(side * 0.58, 1.24, -0.30, 0.14, side * 0.30, -side * 0.24),
    );
  }
};

export const UNIT_PACK_3_BUILDERS: Readonly<Record<string, BespokeUnitBuilder>> = {
  S20: buildS20Michael,
  S21: buildS21Sigma,
  S22: buildS22Vick,
  S23: buildS23Ark,
  S24: buildS24Europa,
  S25: buildS25WhiteRing,
  S26: buildS26Magellan,
  S27: buildS27Ring,
  S28: buildS28Vulcan,
};
