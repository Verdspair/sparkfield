import * as THREE from 'three';
import {
  createArchRibPart,
  createBevelExtrudePart,
  createChamferedHexPart,
  createCreatureFin,
  createCurvedBladePart,
  createFacetedCrystalPart,
  createGearWheelPart,
  createLathePart,
  createLoftSurfacePart,
  createOrganicShellPart,
  createPetalPart,
  createTaperedTubePart,
  createTubePathPart,
  makeTransform,
  trackGeo,
  type BespokeUnitBuilder,
  type RgbTriple,
  type UnitBlueprintParts,
  type Vec3Tuple,
} from './unitBuilderCore.js';

interface LoftZSection {
  readonly z: number;
  readonly rx: number;
  readonly ry: number;
  readonly cy: number;
  readonly flatBottom?: number;
  readonly dorsalRidge?: number;
}

interface LoftYSection {
  readonly y: number;
  readonly rx: number;
  readonly rz: number;
  readonly cx?: number;
  readonly cz?: number;
  readonly twist?: number;
  readonly diamond?: number;
}

function createLoftAlongZ(
  out: UnitBlueprintParts,
  sections: readonly LoftZSection[],
  radialSegs = 12,
): THREE.BufferGeometry {
  const rings: Vec3Tuple[][] = [];
  for (const sec of sections) {
    const ring: Vec3Tuple[] = [];
    const fb = sec.flatBottom ?? 0;
    const ridge = sec.dorsalRidge ?? 0;
    for (let s = 0; s < radialSegs; s += 1) {
      const a = (s / radialSegs) * Math.PI * 2;
      const sx = Math.sin(a);
      const cyCos = Math.cos(a);
      let y = sec.cy + cyCos * sec.ry;
      if (fb > 0 && cyCos < 0) {
        y = sec.cy + cyCos * sec.ry * (1 - fb);
      }
      if (ridge > 0 && cyCos > 0.55) {
        y += ridge * Math.pow((cyCos - 0.55) / 0.45, 2);
      }
      ring.push([sx * sec.rx, y, sec.z]);
    }
    rings.push(ring);
  }
  return trackGeo(out, createLoftSurfacePart(rings, false));
}

function createLoftAlongY(
  out: UnitBlueprintParts,
  sections: readonly LoftYSection[],
  radialSegs = 10,
): THREE.BufferGeometry {
  const rings: Vec3Tuple[][] = [];
  for (const sec of sections) {
    const ring: Vec3Tuple[] = [];
    const cx = sec.cx ?? 0;
    const cz = sec.cz ?? 0;
    const twist = sec.twist ?? 0;
    const diamond = sec.diamond ?? 0;
    for (let s = 0; s < radialSegs; s += 1) {
      const a = (s / radialSegs) * Math.PI * 2 + twist;
      const sharpen = diamond > 0 ? 1 + diamond * Math.cos(a * 4) : 1;
      ring.push([
        cx + Math.cos(a) * sec.rx * sharpen,
        sec.y,
        cz + Math.sin(a) * sec.rz * sharpen,
      ]);
    }
    rings.push(ring);
  }
  return trackGeo(out, createLoftSurfacePart(rings, false));
}

function createLoftAlongSpline(
  out: UnitBlueprintParts,
  controlPoints: readonly Vec3Tuple[],
  radiusFn: (t: number) => readonly [number, number],
  lengthSegs = 14,
  radialSegs = 10,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    false,
    'catmullrom',
    0.45,
  );
  const rings: Vec3Tuple[][] = [];
  const upRef = new THREE.Vector3(0, 1, 0);
  const altRef = new THREE.Vector3(1, 0, 0);
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const pt = new THREE.Vector3();

  for (let i = 0; i <= lengthSegs; i += 1) {
    const t = i / lengthSegs;
    const center = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const ref = Math.abs(tangent.y) < 0.9 ? upRef : altRef;
    right.crossVectors(ref, tangent).normalize();
    up.crossVectors(tangent, right).normalize();

    const [rx, ry] = radiusFn(t);
    const ring: Vec3Tuple[] = [];
    for (let s = 0; s < radialSegs; s += 1) {
      const a = (s / radialSegs) * Math.PI * 2;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      pt.copy(center)
        .addScaledVector(right, sa * rx)
        .addScaledVector(up, ca * ry);
      ring.push([pt.x, pt.y, pt.z]);
    }
    rings.push(ring);
  }
  return trackGeo(out, createLoftSurfacePart(rings, false));
}

function createLoftCrystalPetal(
  out: UnitBlueprintParts,
  length: number,
  maxWidth: number,
  thickness: number,
  cupDepth: number,
  outwardArch: number,
  lengthSegs = 7,
): THREE.BufferGeometry {
  const rings: Vec3Tuple[][] = [];
  for (let i = 0; i <= lengthSegs; i += 1) {
    const t = i / lengthSegs;
    const y = t * length;
    const wEnv =
      i === 0 || i === lengthSegs
        ? 0.03
        : Math.sin(Math.pow(t, 0.72) * Math.PI) * (1 - t * 0.14);
    const hw = maxWidth * 0.5 * Math.max(0.03, wEnv);
    const ht = thickness * 0.5 * (1 - t * 0.65);
    const zArch = Math.sin(t * Math.PI * 0.85) * outwardArch + t * t * outwardArch * 0.45;
    const cup = Math.sin(t * Math.PI) * cupDepth;

    rings.push([
      [-hw, y, zArch + cup],
      [-hw * 0.45, y, zArch - ht],
      [0, y, zArch - ht * 1.15],
      [hw * 0.45, y, zArch - ht],
      [hw, y, zArch + cup],
      [hw * 0.45, y, zArch + ht + cup * 0.3],
      [0, y, zArch + ht * 1.15 + cup * 0.45],
      [-hw * 0.45, y, zArch + ht + cup * 0.3],
    ]);
  }
  return trackGeo(out, createLoftSurfacePart(rings, false));
}

function buildS29Leviathan(out: UnitBlueprintParts): void {
  const starIndigo: RgbTriple = [0.16, 0.28, 0.48];
  const deepIndigo: RgbTriple = [0.11, 0.20, 0.36];
  const titaniumTeal: RgbTriple = [0.28, 0.46, 0.64];
  const warmBronze: RgbTriple = [0.80, 0.60, 0.30];
  const agedBrass: RgbTriple = [0.92, 0.78, 0.46];
  const darkSlate: RgbTriple = [0.14, 0.18, 0.25];
  const plasmaCyan: RgbTriple = [0.32, 0.90, 1.0];
  const arcWhite: RgbTriple = [0.86, 0.98, 1.0];

  const whaleHullGeo = createLoftAlongZ(
    out,
    [
      { z: -0.46, rx: 0.008, ry: 0.008, cy: 0.68 },
      { z: -0.42, rx: 0.085, ry: 0.095, cy: 0.68 },
      { z: -0.26, rx: 0.16, ry: 0.15, cy: 0.72, dorsalRidge: 0.04 },
      { z: -0.06, rx: 0.25, ry: 0.22, cy: 0.78, flatBottom: 0.18, dorsalRidge: 0.05 },
      { z: 0.16, rx: 0.29, ry: 0.25, cy: 0.80, flatBottom: 0.20, dorsalRidge: 0.04 },
      { z: 0.36, rx: 0.26, ry: 0.22, cy: 0.79, flatBottom: 0.26 },
      { z: 0.50, rx: 0.19, ry: 0.15, cy: 0.77, flatBottom: 0.32 },
      { z: 0.58, rx: 0.10, ry: 0.08, cy: 0.76 },
      { z: 0.61, rx: 0.008, ry: 0.008, cy: 0.75 },
    ],
    14,
  );
  out.armor.push({
    geo: whaleHullGeo,
    matrix: makeTransform(0, 0, 0),
    colorRgb: starIndigo,
  });

  const dorsalCarapaceGeo = createLoftAlongZ(
    out,
    [
      { z: -0.34, rx: 0.008, ry: 0.008, cy: 0.86 },
      { z: -0.24, rx: 0.11, ry: 0.055, cy: 0.88, flatBottom: 0.7 },
      { z: 0.02, rx: 0.20, ry: 0.085, cy: 0.99, flatBottom: 0.7, dorsalRidge: 0.03 },
      { z: 0.26, rx: 0.21, ry: 0.080, cy: 0.98, flatBottom: 0.7 },
      { z: 0.46, rx: 0.14, ry: 0.050, cy: 0.91, flatBottom: 0.7 },
      { z: 0.52, rx: 0.008, ry: 0.008, cy: 0.87 },
    ],
    10,
  );
  out.armor.push({
    geo: dorsalCarapaceGeo,
    matrix: makeTransform(0, 0, 0),
    colorRgb: titaniumTeal,
  });

  const ventralRibGeo = trackGeo(out, createArchRibPart(0.28, 0.23, Math.PI * 0.92, 0.044, 0));
  const ribZList: readonly (readonly [number, number])[] = [
    [0.36, 0.84],
    [0.20, 1.02],
    [0.04, 1.00],
    [-0.12, 0.84],
    [-0.26, 0.64],
  ];
  for (const [rz, sc] of ribZList) {
    out.trim.push({
      geo: ventralRibGeo,
      matrix: makeTransform(0, 0.77, rz, 0, 0, -Math.PI * 0.5, sc, sc, 1),
      colorRgb: warmBronze,
    });
  }

  const prowBaleenGeo = trackGeo(out, createArchRibPart(0.22, 0.17, Math.PI * 0.82, 0.04, 0));
  out.trim.push({
    geo: prowBaleenGeo,
    matrix: makeTransform(0, 0.74, 0.44, Math.PI * 0.5, 0, 0),
    colorRgb: agedBrass,
  });

  const pectoralFinGeo = trackGeo(out, createCreatureFin(0.30, 0.46, 0.26, 0.06, 0.030, 10, 6));
  for (const side of [-1, 1] as const) {
    out.armor.push({
      geo: pectoralFinGeo,
      matrix: makeTransform(side * 0.22, 0.66, 0.18, 0.08, side * 0.14, -side * 0.28, side, 1, 1),
      colorRgb: deepIndigo,
    });
    const finSparGeo = trackGeo(
      out,
      createTubePathPart(
        [
          [side * 0.23, 0.68, 0.28],
          [side * 0.44, 0.62, 0.12],
          [side * 0.62, 0.54, -0.06],
        ],
        0.018,
        10,
        6,
        false,
      ),
    );
    out.trim.push({
      geo: finSparGeo,
      matrix: makeTransform(0, 0, 0),
      colorRgb: warmBronze,
    });
  }

  const gillSlitGeo = trackGeo(out, createFacetedCrystalPart(0.14, 0.028, 4, 0.5, 0.5));
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 3; i += 1) {
      const gz = 0.24 - i * 0.085;
      out.energy.push({
        geo: gillSlitGeo,
        matrix: makeTransform(side * 0.275, 0.77 - i * 0.01, gz, 0.24, side * 0.16, side * 0.18),
        colorRgb: plasmaCyan,
      });
    }
  }

  const rearNozzleGeo = trackGeo(
    out,
    createLathePart(
      [
        [0.05, 0.08],
        [0.08, 0.02],
        [0.09, -0.08],
        [0.06, -0.08],
      ],
      10,
    ),
  );
  rearNozzleGeo.rotateX(Math.PI * 0.5);
  for (const side of [-1, 1] as const) {
    out.matte.push({
      geo: rearNozzleGeo,
      matrix: makeTransform(side * 0.15, 0.72, -0.34),
      colorRgb: darkSlate,
    });
    out.energy.push({
      geo: gillSlitGeo,
      matrix: makeTransform(side * 0.15, 0.72, -0.44, Math.PI * 0.5, 0, 0, 1.3, 1.0, 1.3),
      colorRgb: plasmaCyan,
    });
  }

  const turretHousingGeo = createLoftAlongZ(
    out,
    [
      { z: -0.22, rx: 0.008, ry: 0.008, cy: 0.10 },
      { z: -0.18, rx: 0.15, ry: 0.10, cy: 0.10, flatBottom: 0.5 },
      { z: 0.04, rx: 0.18, ry: 0.12, cy: 0.11, flatBottom: 0.5 },
      { z: 0.18, rx: 0.13, ry: 0.09, cy: 0.10, flatBottom: 0.5 },
      { z: 0.22, rx: 0.008, ry: 0.008, cy: 0.10 },
    ],
    10,
  );
  const railBarrelGeo = trackGeo(
    out,
    createLathePart(
      [
        [0.026, 0.0],
        [0.030, 0.12],
        [0.022, 0.42],
        [0.026, 0.48],
        [0.016, 0.50],
      ],
      8,
    ),
  );
  railBarrelGeo.rotateX(Math.PI * 0.5);
  const railCoreGeo = trackGeo(
    out,
    createTaperedTubePart(
      [
        [0, 0, 0.04],
        [0, 0, 0.46],
      ],
      0.012,
      0.009,
      6,
      6,
    ),
  );
  const barrelCoilGeo = trackGeo(out, new THREE.TorusGeometry(0.034, 0.007, 5, 10));

  const turretArmor: UnitBlueprintParts['armor'] = [
    { geo: turretHousingGeo, matrix: makeTransform(0, 0, 0), colorRgb: starIndigo },
  ];
  const turretTrim: UnitBlueprintParts['trim'] = [];
  const turretEnergy: UnitBlueprintParts['energy'] = [];

  const quadMounts: readonly (readonly [number, number])[] = [
    [-0.085, 0.16],
    [0.085, 0.16],
    [-0.105, 0.08],
    [0.105, 0.08],
  ];
  for (const [mx, my] of quadMounts) {
    turretArmor.push({
      geo: railBarrelGeo,
      matrix: makeTransform(mx, my, 0.08),
      colorRgb: titaniumTeal,
    });
    turretEnergy.push({
      geo: railCoreGeo,
      matrix: makeTransform(mx, my + 0.015, 0.08),
      colorRgb: plasmaCyan,
    });
    turretTrim.push(
      { geo: barrelCoilGeo, matrix: makeTransform(mx, my, 0.28), colorRgb: agedBrass },
      { geo: barrelCoilGeo, matrix: makeTransform(mx, my, 0.46), colorRgb: agedBrass },
    );
  }

  out.articulated.push({
    name: 'dorsal_quad_railgun',
    pivot: [0, 1.08, 0.06],
    motion: 'turret_aim',
    speed: 1.7,
    amp: 0.30,
    phase: 0,
    castBoost: 2.6,
    attackBoost: 2.2,
    armor: turretArmor,
    trim: turretTrim,
    energy: turretEnergy,
  });

  const caudalHubGeo = trackGeo(
    out,
    createLathePart(
      [
        [0.055, 0.06],
        [0.075, -0.02],
        [0.060, -0.14],
        [0.018, -0.22],
      ],
      10,
    ),
  );
  caudalHubGeo.rotateX(Math.PI * 0.5);
  const flukeBladeGeo = trackGeo(out, createCreatureFin(0.22, 0.37, 0.20, 0.05, 0.024, 10, 6));
  const flukeEnergyGeo = trackGeo(out, createCurvedBladePart(0.36, 0.085, 0.016, 0.12, 0.03, 6));

  out.articulated.push({
    name: 'forked_whale_fluke',
    pivot: [0, 0.68, -0.39],
    motion: 'flap_left',
    speed: 2.4,
    amp: 0.22,
    phase: 0.6,
    castBoost: 3.0,
    attackBoost: 1.9,
    armor: [
      { geo: flukeBladeGeo, matrix: makeTransform(0.02, 0, -0.06, 0.14, 0, 0.12, 1, 1, 1), colorRgb: titaniumTeal },
      { geo: flukeBladeGeo, matrix: makeTransform(-0.02, 0, -0.06, 0.14, 0, -0.12, -1, 1, 1), colorRgb: titaniumTeal },
    ],
    trim: [
      { geo: caudalHubGeo, matrix: makeTransform(0, 0, 0), colorRgb: warmBronze },
    ],
    crystal: [
      { geo: flukeEnergyGeo, matrix: makeTransform(0.06, 0.02, -0.14, -Math.PI * 0.44, 0.12, -1.16, 1, 1, 1), colorRgb: arcWhite },
      { geo: flukeEnergyGeo, matrix: makeTransform(-0.06, 0.02, -0.14, -Math.PI * 0.44, -0.12, 1.16, -1, 1, 1), colorRgb: arcWhite },
    ],
  });

  const starWingGeo = trackGeo(out, createCurvedBladePart(0.64, 0.11, 0.022, 0.18, 0.05, 8));
  for (const side of [-1, 1] as const) {
    out.wingParts.push({
      geo: starWingGeo,
      matrix: makeTransform(side * 0.56, 1.08, -0.22, -0.16, side * 0.24, -side * 0.48, side, 1, 1),
      colorRgb: agedBrass,
    });
  }

  out.moveStyle = 'serpent_weave';
  out.headTopLocalY = 1.56;
  out.weaponGlowHex = 0x48e4ff;
  out.crystalHex = 0x8ef2ff;
  out.crystalOpacity = 0.54;
  out.crystalIntensity = 0.54;
}

function buildS30Sirius(out: UnitBlueprintParts): void {
  const titaniumSilver: RgbTriple = [0.74, 0.82, 0.92];
  const arraySteel: RgbTriple = [0.28, 0.42, 0.64];
  const darkSlate: RgbTriple = [0.16, 0.20, 0.30];
  const gildedCoil: RgbTriple = [0.94, 0.78, 0.40];
  const neutronWhite: RgbTriple = [0.92, 0.98, 1.0];
  const lensVioletBlue: RgbTriple = [0.50, 0.74, 1.0];

  const centerY = 0.96;

  const pylonGeo = createLoftAlongY(
    out,
    [
      { y: 0.18, rx: 0.010, rz: 0.010 },
      { y: 0.24, rx: 0.075, rz: 0.075, diamond: 0.16 },
      { y: 0.46, rx: 0.105, rz: 0.095, diamond: 0.14 },
      { y: 0.62, rx: 0.068, rz: 0.068, diamond: 0.12 },
      { y: 0.68, rx: 0.010, rz: 0.010 },
    ],
    8,
  );
  const coilCollarGeo = trackGeo(out, createChamferedHexPart(0.115, 0.042, 0.008));
  const prongGeo = trackGeo(out, createFacetedCrystalPart(0.18, 0.044, 4, 0.7, 0.3));

  const armRots: readonly number[] = [0, Math.PI, Math.PI * 0.5, -Math.PI * 0.5];
  for (const rz of armRots) {
    const baseMat = makeTransform(0, centerY, 0, 0, 0, rz);
    out.armor.push({
      geo: pylonGeo,
      matrix: baseMat,
      colorRgb: titaniumSilver,
    });
    out.trim.push(
      { geo: coilCollarGeo, matrix: baseMat.clone().multiply(makeTransform(0, 0.36, 0, Math.PI * 0.5, 0, 0)), colorRgb: gildedCoil },
      { geo: coilCollarGeo, matrix: baseMat.clone().multiply(makeTransform(0, 0.52, 0, Math.PI * 0.5, 0, 0)), colorRgb: arraySteel },
    );
    out.energy.push({
      geo: prongGeo,
      matrix: baseMat.clone().multiply(makeTransform(0, 0.24, 0, Math.PI, 0, 0)),
      colorRgb: lensVioletBlue,
    });
  }

  for (let i = 0; i < 4; i += 1) {
    const a0 = (i / 4) * Math.PI * 2;
    const a1 = ((i + 1) / 4) * Math.PI * 2;
    const mid = (a0 + a1) * 0.5;
    const cageRibGeo = trackGeo(
      out,
      createTubePathPart(
        [
          [Math.cos(a0) * 0.44, centerY + Math.sin(a0) * 0.44, 0],
          [Math.cos(mid) * 0.40, centerY + Math.sin(mid) * 0.40, 0.14],
          [Math.cos(a1) * 0.44, centerY + Math.sin(a1) * 0.44, 0],
        ],
        0.020,
        10,
        6,
        false,
      ),
    );
    const cageRibRearGeo = trackGeo(
      out,
      createTubePathPart(
        [
          [Math.cos(a0) * 0.44, centerY + Math.sin(a0) * 0.44, 0],
          [Math.cos(mid) * 0.40, centerY + Math.sin(mid) * 0.40, -0.14],
          [Math.cos(a1) * 0.44, centerY + Math.sin(a1) * 0.44, 0],
        ],
        0.020,
        10,
        6,
        false,
      ),
    );
    out.matte.push(
      { geo: cageRibGeo, matrix: makeTransform(0, 0, 0), colorRgb: darkSlate },
      { geo: cageRibRearGeo, matrix: makeTransform(0, 0, 0), colorRgb: darkSlate },
    );
  }

  const apertureHexGeo = trackGeo(out, createChamferedHexPart(0.28, 0.045, 0.008, 0.19));
  out.armor.push(
    { geo: apertureHexGeo, matrix: makeTransform(0, centerY, 0.20), colorRgb: arraySteel },
    { geo: apertureHexGeo, matrix: makeTransform(0, centerY, -0.20), colorRgb: arraySteel },
  );

  const neutronCoreGeo = trackGeo(out, new THREE.IcosahedronGeometry(0.155, 1));
  out.energy.push({
    geo: neutronCoreGeo,
    matrix: makeTransform(0, centerY, 0),
    colorRgb: neutronWhite,
  });

  const gravBubbleGeo = trackGeo(
    out,
    createOrganicShellPart(
      14,
      8,
      (u, v) => {
        const phi = u * Math.PI * 2;
        const theta = (v - 0.5) * Math.PI;
        const ct = Math.cos(theta);
        return [Math.cos(phi) * ct * 0.22, Math.sin(theta) * 0.22, Math.sin(phi) * ct * 0.22];
      },
      true,
    ),
  );
  out.crystal.push({
    geo: gravBubbleGeo,
    matrix: makeTransform(0, centerY, 0),
    colorRgb: lensVioletBlue,
  });

  const outerLensArcGeo = trackGeo(out, createArchRibPart(0.55, 0.49, Math.PI * 0.42, 0.036, 0));
  const lensPrismGeo = trackGeo(out, createFacetedCrystalPart(0.18, 0.058, 6, 0.55, 0.45));
  const outerLensArmor: UnitBlueprintParts['armor'] = [];
  const outerLensTrim: UnitBlueprintParts['trim'] = [];
  const outerLensCrystal: UnitBlueprintParts['crystal'] = [];
  const outerLensEnergy: UnitBlueprintParts['energy'] = [];

  const outerPlane = makeTransform(0, 0, 0, 0, Math.PI * 0.5, 0.18);
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    outerLensArmor.push({
      geo: outerLensArcGeo,
      matrix: outerPlane.clone().multiply(makeTransform(0, 0, 0, 0, 0, a)),
      colorRgb: titaniumSilver,
    });
    const px = Math.cos(a + Math.PI / 4) * 0.52;
    const py = Math.sin(a + Math.PI / 4) * 0.52;
    outerLensCrystal.push({
      geo: lensPrismGeo,
      matrix: outerPlane.clone().multiply(makeTransform(px, py, 0, 0, 0, a - Math.PI / 4)),
      colorRgb: lensVioletBlue,
    });
    outerLensTrim.push({
      geo: coilCollarGeo,
      matrix: outerPlane.clone().multiply(makeTransform(px, py, 0, Math.PI * 0.5, 0, a - Math.PI / 4, 0.55, 0.65, 0.55)),
      colorRgb: gildedCoil,
    });
  }
  const outerHaloGeo = trackGeo(out, new THREE.TorusGeometry(0.52, 0.011, 6, 24));
  outerLensEnergy.push({
    geo: outerHaloGeo,
    matrix: outerPlane,
    colorRgb: neutronWhite,
  });

  out.articulated.push({
    name: 'outer_grav_lens_ring',
    pivot: [0, centerY, 0],
    motion: 'spin_x',
    speed: 2.3,
    amp: 1.0,
    phase: 0,
    castBoost: 4.2,
    attackBoost: 2.4,
    armor: outerLensArmor,
    trim: outerLensTrim,
    energy: outerLensEnergy,
    crystal: outerLensCrystal,
  });

  const innerLensArcGeo = trackGeo(out, createArchRibPart(0.39, 0.34, Math.PI * 0.26, 0.032, 0));
  const innerPrismGeo = trackGeo(out, createFacetedCrystalPart(0.15, 0.045, 4, 0.65, 0.35));
  const innerArmor: UnitBlueprintParts['armor'] = [];
  const innerTrim: UnitBlueprintParts['trim'] = [];
  const innerCrystal: UnitBlueprintParts['crystal'] = [];

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    innerArmor.push({
      geo: innerLensArcGeo,
      matrix: makeTransform(0, 0, 0, 0, 0, a),
      colorRgb: arraySteel,
    });
    const px = Math.cos(a + Math.PI / 6) * 0.36;
    const py = Math.sin(a + Math.PI / 6) * 0.36;
    innerCrystal.push({
      geo: innerPrismGeo,
      matrix: makeTransform(px, py, 0, 0, 0, a + Math.PI / 6 + Math.PI * 0.5),
      colorRgb: neutronWhite,
    });
  }
  const innerRingGeo = trackGeo(out, new THREE.TorusGeometry(0.365, 0.012, 6, 22));
  innerTrim.push({
    geo: innerRingGeo,
    matrix: makeTransform(0, 0, 0),
    colorRgb: gildedCoil,
  });

  out.articulated.push({
    name: 'inner_prism_lens_ring',
    pivot: [0, centerY, 0],
    motion: 'spin_z',
    speed: -3.0,
    amp: 1.0,
    phase: 1.1,
    castBoost: 4.6,
    attackBoost: 2.8,
    armor: innerArmor,
    trim: innerTrim,
    crystal: innerCrystal,
  });

  const starWingGeo = trackGeo(out, createCurvedBladePart(0.64, 0.11, 0.022, 0.18, 0.05, 8));
  for (const side of [-1, 1] as const) {
    out.wingParts.push({
      geo: starWingGeo,
      matrix: makeTransform(side * 0.58, 1.10, -0.20, -0.14, side * 0.24, -side * 0.46, side, 1, 1),
      colorRgb: gildedCoil,
    });
  }

  out.moveStyle = 'gyro_orbit';
  out.headTopLocalY = 1.76;
  out.weaponGlowHex = 0xd8f0ff;
  out.crystalHex = 0x7cb8ff;
  out.crystalOpacity = 0.54;
  out.crystalIntensity = 0.60;
}

function buildS31Siren(out: UnitBlueprintParts): void {
  const glacierIce: RgbTriple = [0.56, 0.86, 0.98];
  const europaTeal: RgbTriple = [0.20, 0.50, 0.66];
  const deepSeaSlate: RgbTriple = [0.13, 0.28, 0.40];
  const pearlSilver: RgbTriple = [0.84, 0.93, 0.99];
  const bioEmerald: RgbTriple = [0.24, 0.94, 0.68];
  const aquaGlow: RgbTriple = [0.58, 0.96, 1.0];

  const calyxGeo = trackGeo(
    out,
    createLathePart(
      [
        [0.14, 0.20],
        [0.22, 0.24],
        [0.16, 0.34],
        [0.24, 0.46],
        [0.34, 0.56],
        [0.28, 0.60],
        [0.16, 0.54],
      ],
      14,
    ),
  );
  out.armor.push({
    geo: calyxGeo,
    matrix: makeTransform(0, 0, 0),
    colorRgb: europaTeal,
  });

  const calyxRingGeo = trackGeo(out, new THREE.TorusGeometry(0.32, 0.020, 7, 22));
  out.trim.push({
    geo: calyxRingGeo,
    matrix: makeTransform(0, 0.56, 0, Math.PI * 0.5, 0, 0),
    colorRgb: pearlSilver,
  });

  const baseHaloGeo = trackGeo(out, createArchRibPart(0.42, 0.36, Math.PI * 0.48, 0.032, 0));
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    out.armor.push({
      geo: baseHaloGeo,
      matrix: makeTransform(0, 0.24, 0, Math.PI * 0.5, 0, a),
      colorRgb: deepSeaSlate,
    });
  }

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const buttressGeo = trackGeo(
      out,
      createTubePathPart(
        [
          [ca * 0.38, 0.24, sa * 0.38],
          [ca * 0.30, 0.42, sa * 0.30],
          [ca * 0.32, 0.56, sa * 0.32],
        ],
        0.018,
        8,
        6,
        false,
      ),
    );
    out.trim.push({
      geo: buttressGeo,
      matrix: makeTransform(0, 0, 0),
      colorRgb: pearlSilver,
    });
  }

  const poolDiskGeo = trackGeo(out, createChamferedHexPart(0.22, 0.036, 0.008));
  out.energy.push({
    geo: poolDiskGeo,
    matrix: makeTransform(0, 0.56, 0, Math.PI * 0.5, 0, 0),
    colorRgb: bioEmerald,
  });

  const outerPetalGeo = createLoftCrystalPetal(out, 0.64, 0.26, 0.032, 0.05, 0.14, 7);
  const innerPetalGeo = createLoftCrystalPetal(out, 0.78, 0.20, 0.028, 0.04, 0.08, 7);
  const outerSpineGeo = trackGeo(out, createCurvedBladePart(0.58, 0.032, 0.018, 0.0, 0.12, 6));
  const innerVeinGeo = trackGeo(out, createCurvedBladePart(0.68, 0.024, 0.014, 0.0, 0.07, 6));

  const petalsArmor: UnitBlueprintParts['armor'] = [];
  const petalsTrim: UnitBlueprintParts['trim'] = [];
  const petalsEnergy: UnitBlueprintParts['energy'] = [];
  const petalsCrystal: UnitBlueprintParts['crystal'] = [];

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const outerMat = makeTransform(Math.sin(a) * 0.25, 0.0, Math.cos(a) * 0.25, 0, a, 0).multiply(
      makeTransform(0, 0, 0, 0.54, 0, 0),
    );
    petalsCrystal.push({
      geo: outerPetalGeo,
      matrix: outerMat,
      colorRgb: glacierIce,
    });
    petalsTrim.push({
      geo: outerSpineGeo,
      matrix: outerMat.clone().multiply(makeTransform(0, 0.02, 0.018)),
      colorRgb: pearlSilver,
    });

    const b = a + Math.PI / 6;
    const innerMat = makeTransform(Math.sin(b) * 0.19, 0.04, Math.cos(b) * 0.19, 0, b, 0).multiply(
      makeTransform(0, 0, 0, 0.24, 0, 0),
    );
    petalsCrystal.push({
      geo: innerPetalGeo,
      matrix: innerMat,
      colorRgb: aquaGlow,
    });
    petalsEnergy.push({
      geo: innerVeinGeo,
      matrix: innerMat.clone().multiply(makeTransform(0, 0.04, 0.012)),
      colorRgb: bioEmerald,
    });
  }

  out.articulated.push({
    name: 'twelve_ice_petals',
    pivot: [0, 0.56, 0],
    motion: 'petal_bloom',
    speed: 1.7,
    amp: 0.14,
    phase: 0,
    castBoost: 2.6,
    attackBoost: 1.6,
    armor: petalsArmor,
    trim: petalsTrim,
    energy: petalsEnergy,
    crystal: petalsCrystal,
  });

  const strandPtsA: Vec3Tuple[] = [];
  const strandPtsB: Vec3Tuple[] = [];
  const helixSteps = 12;
  for (let i = 0; i <= helixSteps; i += 1) {
    const t = i / helixSteps;
    const ang = t * Math.PI * 3.0;
    const r = 0.115 * (1 - t * 0.22);
    const y = -0.34 + t * 0.80;
    strandPtsA.push([Math.cos(ang) * r, y, Math.sin(ang) * r]);
    strandPtsB.push([-Math.cos(ang) * r, y, -Math.sin(ang) * r]);
  }
  const helixGeoA = trackGeo(out, createTubePathPart(strandPtsA, 0.020, 22, 6, false));
  const helixGeoB = trackGeo(out, createTubePathPart(strandPtsB, 0.020, 22, 6, false));
  const seedBudGeo = trackGeo(out, createFacetedCrystalPart(0.22, 0.075, 6, 0.62, 0.38));
  const sproutLeafGeo = trackGeo(out, createPetalPart(0.18, 0.085, 0.02, 0.025, 1.3, 8, 4));

  const dnaEnergy: UnitBlueprintParts['energy'] = [
    { geo: helixGeoA, matrix: makeTransform(0, 0, 0), colorRgb: bioEmerald },
    { geo: seedBudGeo, matrix: makeTransform(0, 0.50, 0), colorRgb: bioEmerald },
  ];
  const dnaCrystal: UnitBlueprintParts['crystal'] = [
    { geo: helixGeoB, matrix: makeTransform(0, 0, 0), colorRgb: aquaGlow },
  ];
  const dnaTrim: UnitBlueprintParts['trim'] = [];

  for (let i = 1; i <= 6; i += 1) {
    const t = i / 7;
    const ang = t * Math.PI * 3.0;
    const r = 0.112 * (1 - t * 0.22);
    const y = -0.34 + t * 0.80;
    const rungGeo = trackGeo(
      out,
      createTaperedTubePart(
        [
          [Math.cos(ang) * r, y, Math.sin(ang) * r],
          [-Math.cos(ang) * r, y, -Math.sin(ang) * r],
        ],
        0.011,
        0.011,
        4,
        5,
      ),
    );
    dnaTrim.push({
      geo: rungGeo,
      matrix: makeTransform(0, 0, 0),
      colorRgb: pearlSilver,
    });
  }
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    dnaEnergy.push({
      geo: sproutLeafGeo,
      matrix: makeTransform(0, 0.44, 0, 0.52, a, 0),
      colorRgb: bioEmerald,
    });
  }

  out.articulated.push({
    name: 'dna_world_seed',
    pivot: [0, 0.98, 0],
    motion: 'spin_y',
    speed: 1.5,
    amp: 1.0,
    phase: 0.4,
    castBoost: 3.4,
    attackBoost: 2.1,
    armor: [],
    trim: dnaTrim,
    energy: dnaEnergy,
    crystal: dnaCrystal,
  });

  const starWingGeo = trackGeo(out, createCurvedBladePart(0.62, 0.11, 0.022, 0.18, 0.05, 8));
  for (const side of [-1, 1] as const) {
    out.wingParts.push({
      geo: starWingGeo,
      matrix: makeTransform(side * 0.56, 1.06, -0.22, -0.16, side * 0.26, -side * 0.48, side, 1, 1),
      colorRgb: pearlSilver,
    });
  }

  out.moveStyle = 'jelly_pulse';
  out.headTopLocalY = 1.72;
  out.weaponGlowHex = 0x36f2a8;
  out.crystalHex = 0x80e8ff;
  out.crystalOpacity = 0.56;
  out.crystalIntensity = 0.58;
}

function buildS32Entropy(out: UnitBlueprintParts): void {
  const obsidianBlack: RgbTriple = [0.09, 0.09, 0.13];
  const bloodIron: RgbTriple = [0.28, 0.07, 0.11];
  const moltenCrimson: RgbTriple = [0.88, 0.16, 0.24];
  const burningScarlet: RgbTriple = [1.0, 0.28, 0.34];
  const whiteHotEdge: RgbTriple = [1.0, 0.74, 0.70];

  const liquidCoreGeo = createLoftAlongY(
    out,
    [
      { y: 0.34, rx: 0.008, rz: 0.008 },
      { y: 0.52, rx: 0.070, rz: 0.11, twist: 0.26, diamond: 0.24 },
      { y: 0.78, rx: 0.145, rz: 0.19, cz: 0.03, twist: 0.12, diamond: 0.20 },
      { y: 1.04, rx: 0.170, rz: 0.23, cz: 0.06, twist: 0.0, diamond: 0.22 },
      { y: 1.28, rx: 0.115, rz: 0.18, cz: 0.09, twist: -0.16, diamond: 0.24 },
      { y: 1.48, rx: 0.045, rz: 0.095, cz: 0.13, twist: -0.26, diamond: 0.22 },
      { y: 1.56, rx: 0.008, rz: 0.008, cz: 0.15 },
    ],
    10,
  );
  out.armor.push({
    geo: liquidCoreGeo,
    matrix: makeTransform(0, 0, 0),
    colorRgb: obsidianBlack,
  });

  const caliperArcGeo = trackGeo(out, createArchRibPart(0.32, 0.26, Math.PI * 0.80, 0.038, 0.006));
  const crestShardGeo = trackGeo(out, createFacetedCrystalPart(0.24, 0.048, 5, 0.72, 0.28));
  for (const side of [-1, 1] as const) {
    out.trim.push({
      geo: caliperArcGeo,
      matrix: makeTransform(side * 0.04, 0.98, 0.02, 0.24, side * 0.44, side === 1 ? 0 : Math.PI),
      colorRgb: moltenCrimson,
    });
    const tendrilA = trackGeo(
      out,
      createTubePathPart(
        [
          [side * 0.10, 0.80, 0.02],
          [side * 0.24, 0.62, -0.06],
          [side * 0.16, 0.42, -0.14],
          [side * 0.06, 0.26, -0.08],
        ],
        0.018,
        12,
        6,
        false,
      ),
    );
    const tendrilB = trackGeo(
      out,
      createTubePathPart(
        [
          [side * 0.08, 1.18, 0.06],
          [side * 0.22, 1.32, -0.04],
          [side * 0.14, 1.48, -0.14],
        ],
        0.015,
        10,
        6,
        false,
      ),
    );
    out.matte.push(
      { geo: tendrilA, matrix: makeTransform(0, 0, 0), colorRgb: bloodIron },
      { geo: tendrilB, matrix: makeTransform(0, 0, 0), colorRgb: obsidianBlack },
    );
    out.armor.push({
      geo: crestShardGeo,
      matrix: makeTransform(side * 0.11, 1.38, 0.04, -0.32, 0, -side * 0.34),
      colorRgb: obsidianBlack,
    });
  }

  const scarletHeartGeo = trackGeo(out, createFacetedCrystalPart(0.32, 0.11, 6, 0.56, 0.44));
  const outerHeartGeo = trackGeo(out, createFacetedCrystalPart(0.40, 0.14, 6, 0.58, 0.42));
  out.energy.push({
    geo: scarletHeartGeo,
    matrix: makeTransform(0, 1.00, 0.12, 0.18, 0, 0),
    colorRgb: burningScarlet,
  });
  out.crystal.push({
    geo: outerHeartGeo,
    matrix: makeTransform(0, 1.00, 0.12, 0.18, Math.PI / 6, 0),
    colorRgb: moltenCrimson,
  });

  const upperWingBodyGeo = createLoftAlongSpline(
    out,
    [
      [0.0, 0.0, 0.0],
      [0.14, 0.16, 0.04],
      [0.34, 0.34, 0.06],
      [0.48, 0.46, 0.01],
      [0.54, 0.52, -0.04],
    ],
    (t) => {
      if (t < 0.04 || t > 0.96) return [0.008, 0.006];
      const w = Math.sin(Math.pow(t, 0.65) * Math.PI) * 0.088;
      return [w, Math.max(0.014, w * 0.28)];
    },
    10,
    8,
  );
  const lowerWingBodyGeo = createLoftAlongSpline(
    out,
    [
      [0.0, 0.0, 0.0],
      [0.16, -0.08, 0.03],
      [0.34, -0.22, 0.04],
      [0.46, -0.34, -0.02],
      [0.50, -0.40, -0.06],
    ],
    (t) => {
      if (t < 0.04 || t > 0.96) return [0.008, 0.006];
      const w = Math.sin(Math.pow(t, 0.7) * Math.PI) * 0.072;
      return [w, Math.max(0.012, w * 0.28)];
    },
    10,
    8,
  );
  const upperEdgeGeo = trackGeo(out, createCurvedBladePart(0.56, 0.055, 0.014, 0.22, 0.07, 8));
  const lowerEdgeGeo = trackGeo(out, createCurvedBladePart(0.46, 0.046, 0.012, 0.18, 0.06, 8));

  const wingArmor: UnitBlueprintParts['armor'] = [];
  const wingTrim: UnitBlueprintParts['trim'] = [];
  const wingEnergy: UnitBlueprintParts['energy'] = [];
  const wingCrystal: UnitBlueprintParts['crystal'] = [];

  for (const side of [-1, 1] as const) {
    const upBase = makeTransform(side * 0.11, 0.08, -0.02, 0.12, -side * 0.22, 0, side, 1, 1);
    wingArmor.push({ geo: upperWingBodyGeo, matrix: upBase, colorRgb: obsidianBlack });
    const upBladeMat = makeTransform(side * 0.12, 0.10, 0.0, 0.14, -side * 0.22, -side * 0.80, side, 1, 1);
    wingEnergy.push({
      geo: upperEdgeGeo,
      matrix: upBladeMat,
      colorRgb: burningScarlet,
    });
    wingCrystal.push({
      geo: upperEdgeGeo,
      matrix: upBladeMat.clone().multiply(makeTransform(-0.024, 0.03, -0.016, 0, 0, 0, 1.15, 1.0, 1.0)),
      colorRgb: moltenCrimson,
    });

    const loBase = makeTransform(side * 0.12, -0.06, -0.04, 0.18, -side * 0.28, 0, side, 1, 1);
    wingArmor.push({ geo: lowerWingBodyGeo, matrix: loBase, colorRgb: bloodIron });
    const loBladeMat = makeTransform(side * 0.13, -0.06, -0.02, 0.18, -side * 0.28, -side * 1.98, side, 1, 1);
    wingTrim.push({
      geo: lowerEdgeGeo,
      matrix: loBladeMat,
      colorRgb: moltenCrimson,
    });
    wingEnergy.push({
      geo: lowerEdgeGeo,
      matrix: loBladeMat.clone().multiply(makeTransform(0.028, 0.02, 0.012, 0, 0, 0, 0.65, 1.0, 0.8)),
      colorRgb: whiteHotEdge,
    });
  }

  out.articulated.push({
    name: 'obsidian_sickle_wings',
    pivot: [0, 1.00, -0.05],
    motion: 'wings_spread',
    speed: 2.8,
    amp: 0.30,
    phase: 0,
    castBoost: 3.4,
    attackBoost: 2.6,
    armor: wingArmor,
    trim: wingTrim,
    energy: wingEnergy,
    crystal: wingCrystal,
  });

  const haloArcGeo = trackGeo(out, createArchRibPart(0.38, 0.32, Math.PI * 0.50, 0.032, 0.005));
  const spinScytheGeo = trackGeo(out, createCurvedBladePart(0.48, 0.105, 0.024, 0.20, 0.05, 8));
  const shardDaggerGeo = trackGeo(out, createFacetedCrystalPart(0.24, 0.046, 5, 0.72, 0.28));

  const spinArmor: UnitBlueprintParts['armor'] = [];
  const spinTrim: UnitBlueprintParts['trim'] = [];
  const spinEnergy: UnitBlueprintParts['energy'] = [];
  const spinCrystal: UnitBlueprintParts['crystal'] = [];

  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    spinArmor.push({
      geo: haloArcGeo,
      matrix: makeTransform(0, 0, 0, 0, 0, a),
      colorRgb: obsidianBlack,
    });
  }
  for (let i = 0; i < 2; i += 1) {
    const a = i * Math.PI + 0.55;
    const mat = makeTransform(Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0, 0, 0, a - Math.PI * 0.5);
    spinArmor.push({ geo: spinScytheGeo, matrix: mat, colorRgb: obsidianBlack });
    spinTrim.push({
      geo: spinScytheGeo,
      matrix: mat.clone().multiply(makeTransform(0.024, 0.02, 0.010, 0, 0, 0, 0.72, 0.94, 0.85)),
      colorRgb: moltenCrimson,
    });
    spinEnergy.push({
      geo: shardDaggerGeo,
      matrix: mat.clone().multiply(makeTransform(0.05, 0.28, 0.015, 0, 0, -0.18)),
      colorRgb: burningScarlet,
    });
  }
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    spinCrystal.push({
      geo: shardDaggerGeo,
      matrix: makeTransform(Math.cos(a) * 0.40, Math.sin(a) * 0.40, 0, 0, 0, a - Math.PI * 0.5),
      colorRgb: moltenCrimson,
    });
  }

  out.articulated.push({
    name: 'starburst_mag_blades',
    pivot: [0, 0.96, -0.15],
    motion: 'spin_z',
    speed: 2.8,
    amp: 1.0,
    phase: 0.7,
    castBoost: 4.8,
    attackBoost: 3.4,
    armor: spinArmor,
    trim: spinTrim,
    energy: spinEnergy,
    crystal: spinCrystal,
  });

  const starWingGeo = trackGeo(out, createCurvedBladePart(0.68, 0.11, 0.022, 0.22, 0.05, 8));
  for (const side of [-1, 1] as const) {
    out.wingParts.push({
      geo: starWingGeo,
      matrix: makeTransform(side * 0.60, 1.12, -0.22, -0.16, side * 0.26, -side * 0.50, side, 1, 1),
      colorRgb: moltenCrimson,
    });
  }

  out.moveStyle = 'phase_blink';
  out.headTopLocalY = 1.72;
  out.weaponGlowHex = 0xff2c3c;
  out.crystalHex = 0xff4254;
  out.crystalOpacity = 0.54;
  out.crystalIntensity = 0.64;
}

function buildS34AzureDragon(out: UnitBlueprintParts): void {
  const imperialJade: RgbTriple = [0.18, 0.70, 0.54];
  const deepCeladon: RgbTriple = [0.10, 0.42, 0.36];
  const ancientBronze: RgbTriple = [0.74, 0.56, 0.30];
  const ceremonialGold: RgbTriple = [0.96, 0.80, 0.42];
  const obsidianFrame: RgbTriple = [0.14, 0.18, 0.20];
  const warpEmerald: RgbTriple = [0.30, 1.0, 0.74];
  const paleJadeGlow: RgbTriple = [0.74, 1.0, 0.90];

  const gateCenterY = 0.96;
  const gateCenterZ = -0.16;

  const gatePedestalGeo = trackGeo(
    out,
    createBevelExtrudePart(
      [
        [-0.44, -0.05],
        [0.44, -0.05],
        [0.36, 0.07],
        [-0.36, 0.07],
      ],
      0.24,
      0.012,
      0.012,
      1,
      4,
    ),
  );
  out.armor.push({
    geo: gatePedestalGeo,
    matrix: makeTransform(0, 0.28, gateCenterZ),
    colorRgb: ancientBronze,
  });

  const gateButtressGeo = trackGeo(out, createArchRibPart(0.32, 0.24, Math.PI * 0.48, 0.06, 0));
  for (const side of [-1, 1] as const) {
    out.trim.push({
      geo: gateButtressGeo,
      matrix: makeTransform(side * 0.26, 0.47, gateCenterZ, 0, 0, side === 1 ? -0.35 : Math.PI + 0.35),
      colorRgb: ceremonialGold,
    });
  }

  const gateArcGeo = trackGeo(out, createArchRibPart(0.58, 0.46, Math.PI * 0.45, 0.075, 0.008));
  const glyphHexGeo = trackGeo(out, createChamferedHexPart(0.055, 0.09, 0.006));
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    out.armor.push({
      geo: gateArcGeo,
      matrix: makeTransform(0, gateCenterY, gateCenterZ, 0, 0, a),
      colorRgb: ancientBronze,
    });
  }
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    out.trim.push({
      geo: glyphHexGeo,
      matrix: makeTransform(Math.cos(a) * 0.52, gateCenterY + Math.sin(a) * 0.52, gateCenterZ, 0, 0, a),
      colorRgb: ceremonialGold,
    });
  }

  const lowerDragonPts: readonly Vec3Tuple[] = [
    [-0.40, 0.34, -0.34],
    [-0.22, 0.46, -0.32],
    [0.14, 0.52, -0.16],
    [0.44, 0.72, -0.02],
    [0.42, 1.06, -0.14],
    [0.18, 1.24, 0.02],
  ];
  const lowerDragonGeo = createLoftAlongSpline(
    out,
    lowerDragonPts,
    (t) => {
      if (t < 0.04) return [0.012, 0.012];
      const r = 0.042 + t * 0.068;
      return [r, r * 0.92];
    },
    14,
    10,
  );
  out.armor.push({
    geo: lowerDragonGeo,
    matrix: makeTransform(0, 0, 0),
    colorRgb: imperialJade,
  });

  const scaleCollarGeo = trackGeo(out, createArchRibPart(0.115, 0.082, Math.PI * 1.25, 0.036, 0));
  const lowerCurve = new THREE.CatmullRomCurve3(lowerDragonPts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  for (let i = 1; i <= 5; i += 1) {
    const t = i / 6;
    const pos = lowerCurve.getPointAt(t);
    const tan = lowerCurve.getTangentAt(t).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    const m = new THREE.Matrix4().compose(pos, q, new THREE.Vector3(0.78 + t * 0.28, 0.78 + t * 0.28, 1));
    out.trim.push({
      geo: scaleCollarGeo,
      matrix: m,
      colorRgb: ceremonialGold,
    });
  }

  const tailFinGeo = trackGeo(out, createCreatureFin(0.20, 0.22, 0.14, 0.04, 0.020, 8, 5));
  out.trim.push({
    geo: tailFinGeo,
    matrix: makeTransform(-0.40, 0.34, -0.34, 0.25, 2.3, 0.24),
    colorRgb: ceremonialGold,
  });

  const chevronDialGeo = trackGeo(out, createGearWheelPart(0.45, 0.39, 12, 0.026, 0));
  const portalSwirlGeo = trackGeo(out, createArchRibPart(0.39, 0.14, Math.PI * 0.56, 0.016, 0));
  const portalCoreGeo = trackGeo(out, createFacetedCrystalPart(0.22, 0.14, 6, 0.5, 0.5));

  const gateSpinTrim: UnitBlueprintParts['trim'] = [
    { geo: chevronDialGeo, matrix: makeTransform(0, 0, 0), colorRgb: ceremonialGold },
  ];
  const gateSpinCrystal: UnitBlueprintParts['crystal'] = [];
  const gateSpinEnergy: UnitBlueprintParts['energy'] = [
    { geo: portalCoreGeo, matrix: makeTransform(0, 0, 0, Math.PI * 0.5, 0, 0, 1, 0.28, 1), colorRgb: warpEmerald },
  ];
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    gateSpinCrystal.push({
      geo: portalSwirlGeo,
      matrix: makeTransform(0, 0, 0, 0, 0, a),
      colorRgb: paleJadeGlow,
    });
    gateSpinEnergy.push({
      geo: portalSwirlGeo,
      matrix: makeTransform(0, 0, 0.012, 0, 0, a + 0.55, 0.88, 0.88, 1),
      colorRgb: warpEmerald,
    });
  }

  out.articulated.push({
    name: 'stargate_portal_ring',
    pivot: [0, gateCenterY, gateCenterZ],
    motion: 'spin_z',
    speed: 1.9,
    amp: 1.0,
    phase: 0,
    castBoost: 4.4,
    attackBoost: 2.6,
    armor: [],
    trim: gateSpinTrim,
    energy: gateSpinEnergy,
    crystal: gateSpinCrystal,
  });

  const upperNeckPts: readonly Vec3Tuple[] = [
    [0.18, 0.04, -0.10],
    [-0.12, 0.20, -0.12],
    [-0.24, 0.36, -0.02],
    [-0.10, 0.44, 0.12],
    [0.0, 0.36, 0.24],
  ];
  const upperNeckGeo = createLoftAlongSpline(
    out,
    upperNeckPts,
    (t) => {
      if (t < 0.03) return [0.015, 0.015];
      const r = 0.115 - t * 0.015;
      return [r, r * 0.96];
    },
    12,
    10,
  );
  const dragonHeadGeo = createLoftAlongZ(
    out,
    [
      { z: 0.20, rx: 0.015, ry: 0.015, cy: 0.36 },
      { z: 0.24, rx: 0.14, ry: 0.12, cy: 0.37, dorsalRidge: 0.04 },
      { z: 0.38, rx: 0.13, ry: 0.10, cy: 0.36, flatBottom: 0.4, dorsalRidge: 0.03 },
      { z: 0.52, rx: 0.095, ry: 0.070, cy: 0.35, flatBottom: 0.5 },
      { z: 0.59, rx: 0.055, ry: 0.042, cy: 0.36 },
      { z: 0.62, rx: 0.010, ry: 0.010, cy: 0.36 },
    ],
    10,
  );
  const lowerJawGeo = createLoftAlongZ(
    out,
    [
      { z: 0.24, rx: 0.010, ry: 0.010, cy: 0.28 },
      { z: 0.32, rx: 0.095, ry: 0.045, cy: 0.27 },
      { z: 0.48, rx: 0.072, ry: 0.035, cy: 0.25 },
      { z: 0.56, rx: 0.010, ry: 0.010, cy: 0.25 },
    ],
    8,
  );
  const dorsalCrestGeo = trackGeo(out, createCurvedBladePart(0.24, 0.068, 0.022, 0.08, 0.03, 6));
  const dragonPearlGeo = trackGeo(out, createFacetedCrystalPart(0.14, 0.065, 6, 0.5, 0.5));
  const eyeCrystalGeo = trackGeo(out, createFacetedCrystalPart(0.06, 0.024, 4, 0.5, 0.5));

  const headArmor: UnitBlueprintParts['armor'] = [
    { geo: upperNeckGeo, matrix: makeTransform(0, 0, 0), colorRgb: imperialJade },
    { geo: dragonHeadGeo, matrix: makeTransform(0, 0, 0), colorRgb: imperialJade },
  ];
  const headMatte: UnitBlueprintParts['matte'] = [
    { geo: lowerJawGeo, matrix: makeTransform(0, 0, 0), colorRgb: obsidianFrame },
  ];
  const headTrim: UnitBlueprintParts['trim'] = [];
  const headEnergy: UnitBlueprintParts['energy'] = [
    { geo: dragonPearlGeo, matrix: makeTransform(0, 0.30, 0.48), colorRgb: warpEmerald },
  ];

  const upperCurve = new THREE.CatmullRomCurve3(upperNeckPts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  for (let i = 1; i <= 5; i += 1) {
    const t = i / 6;
    const pos = upperCurve.getPointAt(t);
    headTrim.push({
      geo: dorsalCrestGeo,
      matrix: makeTransform(pos.x, pos.y + 0.07, pos.z, -0.45, 0, 0),
      colorRgb: ceremonialGold,
    });
  }

  for (const side of [-1, 1] as const) {
    const antlerGeo = trackGeo(
      out,
      createTaperedTubePart(
        [
          [side * 0.07, 0.44, 0.30],
          [side * 0.15, 0.54, 0.18],
          [side * 0.22, 0.62, 0.04],
        ],
        0.024,
        0.008,
        8,
        6,
      ),
    );
    headTrim.push({ geo: antlerGeo, matrix: makeTransform(0, 0, 0), colorRgb: ceremonialGold });

    const whiskerGeo = trackGeo(
      out,
      createTubePathPart(
        [
          [side * 0.08, 0.33, 0.50],
          [side * 0.26, 0.38, 0.40],
          [side * 0.40, 0.30, 0.20],
          [side * 0.34, 0.22, 0.02],
        ],
        0.013,
        12,
        5,
        false,
      ),
    );
    headEnergy.push(
      { geo: whiskerGeo, matrix: makeTransform(0, 0, 0), colorRgb: warpEmerald },
      { geo: eyeCrystalGeo, matrix: makeTransform(side * 0.095, 0.39, 0.40, Math.PI * 0.5, side * 0.3, 0), colorRgb: paleJadeGlow },
    );
  }

  out.articulated.push({
    name: 'jade_dragon_forebody_head',
    pivot: [0, 1.14, 0.06],
    motion: 'bob_pulse',
    speed: 2.3,
    amp: 0.06,
    phase: 0.3,
    castBoost: 2.8,
    attackBoost: 2.1,
    armor: headArmor,
    matte: headMatte,
    trim: headTrim,
    energy: headEnergy,
  });

  const starWingGeo = trackGeo(out, createCurvedBladePart(0.72, 0.11, 0.022, 0.22, 0.05, 8));
  for (const side of [-1, 1] as const) {
    out.wingParts.push({
      geo: starWingGeo,
      matrix: makeTransform(side * 0.64, 1.20, -0.24, -0.16, side * 0.26, -side * 0.46, side, 1, 1),
      colorRgb: deepCeladon,
    });
  }

  out.moveStyle = 'serpent_weave';
  out.headTopLocalY = 2.02;
  out.weaponGlowHex = 0x38ffba;
  out.crystalHex = 0x7cffd4;
  out.crystalOpacity = 0.52;
  out.crystalIntensity = 0.60;
}

function buildS35Cassini(out: UnitBlueprintParts): void {
  const heavyBronze: RgbTriple = [0.76, 0.56, 0.28];
  const darkBronze: RgbTriple = [0.54, 0.38, 0.19];
  const citadelBrass: RgbTriple = [0.92, 0.77, 0.42];
  const starIndigo: RgbTriple = [0.16, 0.28, 0.48];
  const gunmetal: RgbTriple = [0.18, 0.22, 0.28];
  const chronoCyan: RgbTriple = [0.28, 0.88, 0.98];

  const shellDomeGeo = trackGeo(
    out,
    createOrganicShellPart(
      18,
      9,
      (u, v) => {
        const a = u * Math.PI * 2;
        const elev = v * Math.PI * 0.5;
        const ce = Math.cos(elev);
        const se = Math.sin(elev);
        const scuteWave = 1 + 0.032 * Math.sin(a * 6) * Math.sin(v * Math.PI);
        return [
          Math.cos(a) * ce * 0.54 * scuteWave,
          0.52 + se * 0.52,
          Math.sin(a) * ce * 0.58 * scuteWave,
        ];
      },
      true,
    ),
  );
  out.armor.push({
    geo: shellDomeGeo,
    matrix: makeTransform(0, 0, -0.02),
    colorRgb: heavyBronze,
  });

  const bellyPanGeo = createLoftAlongY(
    out,
    [
      { y: 0.34, rx: 0.010, rz: 0.010 },
      { y: 0.38, rx: 0.38, rz: 0.42 },
      { y: 0.52, rx: 0.48, rz: 0.52 },
      { y: 0.56, rx: 0.010, rz: 0.010 },
    ],
    12,
  );
  out.matte.push({
    geo: bellyPanGeo,
    matrix: makeTransform(0, 0, -0.02),
    colorRgb: starIndigo,
  });

  const skirtRingGeo = trackGeo(out, new THREE.TorusGeometry(0.53, 0.036, 7, 24));
  out.trim.push({
    geo: skirtRingGeo,
    matrix: makeTransform(0, 0.52, -0.02, Math.PI * 0.5, 0, 0, 1.0, 1.08, 1.0),
    colorRgb: citadelBrass,
  });

  const hexScuteGeo = trackGeo(out, createChamferedHexPart(0.145, 0.038, 0.010));
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const sx = Math.cos(a) * 0.32;
    const sz = -0.02 + Math.sin(a) * 0.35;
    out.trim.push({
      geo: hexScuteGeo,
      matrix: makeTransform(sx, 0.84, sz, Math.PI * 0.5 + Math.sin(a) * 0.56, 0, -Math.cos(a) * 0.56),
      colorRgb: darkBronze,
    });
  }

  const casemateBrowGeo = trackGeo(out, createArchRibPart(0.32, 0.23, Math.PI * 0.88, 0.14, 0));
  out.armor.push({
    geo: casemateBrowGeo,
    matrix: makeTransform(0, 0.66, 0.46, 0, 0, 0),
    colorRgb: starIndigo,
  });

  const hipBlockGeo = trackGeo(
    out,
    createBevelExtrudePart(
      [
        [-0.09, -0.07],
        [0.09, -0.07],
        [0.11, 0.06],
        [-0.11, 0.06],
      ],
      0.16,
      0.014,
      0.014,
      1,
      4,
    ),
  );
  const shinPillarGeo = createLoftAlongY(
    out,
    [
      { y: 0.18, rx: 0.010, rz: 0.010 },
      { y: 0.22, rx: 0.11, rz: 0.12 },
      { y: 0.42, rx: 0.095, rz: 0.105 },
      { y: 0.52, rx: 0.085, rz: 0.095 },
      { y: 0.56, rx: 0.010, rz: 0.010 },
    ],
    8,
  );
  const legGearGeo = trackGeo(out, createGearWheelPart(0.105, 0.036, 6, 0.044, 0));
  const footHexGeo = trackGeo(out, createChamferedHexPart(0.145, 0.062, 0.010));

  const legPositions: readonly (readonly [number, number, number])[] = [
    [-0.42, 0.30, 0.25],
    [0.42, 0.30, -0.25],
    [-0.42, -0.34, -0.25],
    [0.42, -0.34, 0.25],
  ];
  for (const [lx, lz, yaw] of legPositions) {
    const signX = lx < 0 ? -1 : 1;
    out.armor.push(
      { geo: hipBlockGeo, matrix: makeTransform(lx * 0.86, 0.52, lz * 0.86, 0, yaw, -signX * 0.18), colorRgb: heavyBronze },
      { geo: shinPillarGeo, matrix: makeTransform(lx, 0, lz, 0, yaw, 0), colorRgb: gunmetal },
    );
    out.trim.push(
      { geo: legGearGeo, matrix: makeTransform(lx + signX * 0.08, 0.44, lz, 0, Math.PI * 0.5, 0), colorRgb: citadelBrass },
      { geo: footHexGeo, matrix: makeTransform(lx, 0.20, lz, Math.PI * 0.5, 0, yaw), colorRgb: darkBronze },
    );
  }

  const orreryPlinthGeo = trackGeo(
    out,
    createLathePart(
      [
        [0.24, -0.30],
        [0.20, -0.22],
        [0.14, -0.16],
        [0.10, -0.10],
      ],
      12,
    ),
  );
  const eclipticGearGeo = trackGeo(out, createGearWheelPart(0.42, 0.35, 9, 0.028, 0));
  const meridianArcGeo = trackGeo(out, createArchRibPart(0.44, 0.38, Math.PI * 0.46, 0.034, 0));
  const innerArcGeo = trackGeo(out, createArchRibPart(0.32, 0.27, Math.PI * 0.62, 0.028, 0));
  const chronoCoreGeo = trackGeo(out, createFacetedCrystalPart(0.28, 0.11, 6, 0.54, 0.46));

  const orreryArmor: UnitBlueprintParts['armor'] = [];
  const orreryTrim: UnitBlueprintParts['trim'] = [
    { geo: orreryPlinthGeo, matrix: makeTransform(0, 0, 0), colorRgb: heavyBronze },
    { geo: eclipticGearGeo, matrix: makeTransform(0, 0.12, 0, Math.PI * 0.5, 0, 0), colorRgb: citadelBrass },
  ];
  const orreryEnergy: UnitBlueprintParts['energy'] = [
    { geo: chronoCoreGeo, matrix: makeTransform(0, 0.12, 0), colorRgb: chronoCyan },
  ];
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    orreryArmor.push({
      geo: meridianArcGeo,
      matrix: makeTransform(0, 0.12, 0, 0.28, 0, a),
      colorRgb: starIndigo,
    });
  }
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    orreryTrim.push({
      geo: innerArcGeo,
      matrix: makeTransform(0, 0.12, 0, -0.45, Math.PI * 0.5, a),
      colorRgb: citadelBrass,
    });
  }

  const orreryCrystalGeo = trackGeo(out, createFacetedCrystalPart(0.34, 0.14, 6, 0.54, 0.46));
  out.articulated.push({
    name: 'dorsal_armillary_citadel',
    pivot: [0, 1.30, -0.04],
    motion: 'spin_y',
    speed: 1.45,
    amp: 1.0,
    phase: 0,
    castBoost: 3.8,
    attackBoost: 2.1,
    armor: orreryArmor,
    trim: orreryTrim,
    energy: orreryEnergy,
    crystal: [{ geo: orreryCrystalGeo, matrix: makeTransform(0, 0.12, 0, 0, Math.PI / 6, 0), colorRgb: chronoCyan }],
  });

  const breechSledGeo = createLoftAlongZ(
    out,
    [
      { z: -0.14, rx: 0.010, ry: 0.010, cy: 0 },
      { z: -0.10, rx: 0.22, ry: 0.12, cy: 0 },
      { z: 0.10, rx: 0.20, ry: 0.11, cy: 0 },
      { z: 0.14, rx: 0.010, ry: 0.010, cy: 0 },
    ],
    10,
  );
  const siegeBarrelGeo = trackGeo(
    out,
    createLathePart(
      [
        [0.056, 0.0],
        [0.058, 0.12],
        [0.044, 0.29],
        [0.054, 0.34],
        [0.054, 0.38],
        [0.036, 0.38],
      ],
      10,
    ),
  );
  siegeBarrelGeo.rotateX(Math.PI * 0.5);
  const muzzleCoreGeo = trackGeo(out, createFacetedCrystalPart(0.12, 0.032, 6, 0.5, 0.5));
  const coolingRingGeo = trackGeo(out, new THREE.TorusGeometry(0.056, 0.010, 6, 12));

  const cannonArmor: UnitBlueprintParts['armor'] = [
    { geo: breechSledGeo, matrix: makeTransform(0, 0, 0), colorRgb: heavyBronze },
  ];
  const cannonTrim: UnitBlueprintParts['trim'] = [];
  const cannonEnergy: UnitBlueprintParts['energy'] = [];

  const barrelSpecs: readonly (readonly [number, number, number])[] = [
    [0, 0.045, 0.06],
    [-0.135, -0.025, 0.0],
    [0.135, -0.025, 0.0],
  ];
  for (const [bx, by, bz] of barrelSpecs) {
    cannonArmor.push({
      geo: siegeBarrelGeo,
      matrix: makeTransform(bx, by, bz),
      colorRgb: gunmetal,
    });
    cannonTrim.push(
      { geo: coolingRingGeo, matrix: makeTransform(bx, by, bz + 0.18), colorRgb: citadelBrass },
      { geo: coolingRingGeo, matrix: makeTransform(bx, by, bz + 0.29), colorRgb: citadelBrass },
    );
    cannonEnergy.push({
      geo: muzzleCoreGeo,
      matrix: makeTransform(bx, by, bz + 0.36, Math.PI * 0.5, 0, 0),
      colorRgb: chronoCyan,
    });
  }

  out.articulated.push({
    name: 'triple_siege_cannons',
    pivot: [0, 0.66, 0.20],
    motion: 'recoil_z',
    speed: 2.2,
    amp: 0.14,
    phase: 0,
    castBoost: 2.4,
    attackBoost: 2.8,
    armor: cannonArmor,
    trim: cannonTrim,
    energy: cannonEnergy,
  });

  const starWingGeo = trackGeo(out, createCurvedBladePart(0.70, 0.12, 0.024, 0.20, 0.05, 8));
  for (const side of [-1, 1] as const) {
    out.wingParts.push({
      geo: starWingGeo,
      matrix: makeTransform(side * 0.62, 1.18, -0.24, -0.16, side * 0.24, -side * 0.44, side, 1, 1),
      colorRgb: citadelBrass,
    });
  }

  out.moveStyle = 'heavy_tread';
  out.headTopLocalY = 2.00;
  out.weaponGlowHex = 0x3ce4ff;
  out.crystalHex = 0x7ef0ff;
  out.crystalOpacity = 0.50;
  out.crystalIntensity = 0.52;
}

function buildS36AbyssCrown(out: UnitBlueprintParts): void {
  const voidBlack: RgbTriple = [0.02, 0.02, 0.04];
  const abyssObsidian: RgbTriple = [0.10, 0.06, 0.09];
  const bloodBronze: RgbTriple = [0.48, 0.14, 0.18];
  const blazingCrimson: RgbTriple = [0.98, 0.18, 0.22];
  const moltenOrangeRed: RgbTriple = [1.0, 0.40, 0.20];
  const photonHot: RgbTriple = [1.0, 0.84, 0.72];

  const bhCenterY = 1.04;

  const eventHorizonGeo = trackGeo(out, new THREE.SphereGeometry(0.245, 20, 14));
  out.matte.push({
    geo: eventHorizonGeo,
    matrix: makeTransform(0, bhCenterY, 0),
    colorRgb: voidBlack,
  });

  const lensedArchGeo = trackGeo(
    out,
    createOrganicShellPart(
      18,
      6,
      (u, v) => {
        const a = (u - 0.5) * Math.PI * 1.12;
        const r = 0.268 + v * 0.088;
        const flare = Math.sin(v * Math.PI) * 0.032;
        return [
          Math.sin(a) * r,
          Math.cos(a) * r,
          -0.06 - flare + Math.cos(a) * 0.04,
        ];
      },
      false,
    ),
  );
  out.energy.push(
    { geo: lensedArchGeo, matrix: makeTransform(0, bhCenterY, 0), colorRgb: moltenOrangeRed },
    { geo: lensedArchGeo, matrix: makeTransform(0, bhCenterY, 0, Math.PI, 0, 0), colorRgb: blazingCrimson },
  );

  const photonRimGeo = trackGeo(out, new THREE.TorusGeometry(0.262, 0.012, 6, 26));
  out.energy.push({
    geo: photonRimGeo,
    matrix: makeTransform(0, bhCenterY, 0),
    colorRgb: photonHot,
  });

  const anchorClawGeo = trackGeo(out, createArchRibPart(0.36, 0.28, Math.PI * 0.52, 0.048, 0));
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    out.armor.push({
      geo: anchorClawGeo,
      matrix: makeTransform(0, 0.56, 0, 0, a, -Math.PI * 0.5),
      colorRgb: abyssObsidian,
    });
  }

  const diskTilt = makeTransform(0, 0, 0, 0.36, 0, -0.20);
  const innerAccretionGeo = trackGeo(
    out,
    createOrganicShellPart(
      24,
      5,
      (u, v) => {
        const a = u * Math.PI * 2;
        const r = 0.275 + v * 0.125;
        const warpY = Math.sin(a * 2 + v * 2.5) * 0.022 + Math.cos(a * 3) * 0.012;
        return [Math.cos(a) * r, warpY, Math.sin(a) * r];
      },
      true,
    ),
  );
  const outerAccretionGeo = trackGeo(
    out,
    createOrganicShellPart(
      24,
      6,
      (u, v) => {
        const a = u * Math.PI * 2;
        const r = 0.36 + v * 0.24;
        const warpY = Math.sin(a * 2 - v * 3.2) * 0.045 * (0.4 + v);
        return [Math.cos(a) * r, warpY, Math.sin(a) * r];
      },
      true,
    ),
  );

  const diskEnergy: UnitBlueprintParts['energy'] = [
    { geo: innerAccretionGeo, matrix: diskTilt, colorRgb: photonHot },
    { geo: outerAccretionGeo, matrix: diskTilt, colorRgb: blazingCrimson },
  ];
  const diskCrystal: UnitBlueprintParts['crystal'] = [
    { geo: outerAccretionGeo, matrix: diskTilt.clone().multiply(makeTransform(0, 0.025, 0, 0, 0.4, 0, 1.06, 1.0, 1.06)), colorRgb: moltenOrangeRed },
  ];
  const diskArmor: UnitBlueprintParts['armor'] = [];

  for (let i = 0; i < 3; i += 1) {
    const a0 = (i / 3) * Math.PI * 2;
    const streamPts: Vec3Tuple[] = [];
    for (let k = 0; k <= 6; k += 1) {
      const t = k / 6;
      const ang = a0 + t * 1.45;
      const r = 0.62 - t * 0.28;
      const y = (1 - t) * 0.06 * Math.sin(ang * 2);
      streamPts.push([Math.cos(ang) * r, y, Math.sin(ang) * r]);
    }
    const streamGeo = trackGeo(out, createTubePathPart(streamPts, 0.014, 10, 5, false));
    diskArmor.push({
      geo: streamGeo,
      matrix: diskTilt,
      colorRgb: abyssObsidian,
    });
  }

  out.articulated.push({
    name: 'warped_crimson_accretion_disk',
    pivot: [0, bhCenterY, 0],
    motion: 'spin_y',
    speed: 2.2,
    amp: 1.0,
    phase: 0,
    castBoost: 4.8,
    attackBoost: 3.0,
    armor: diskArmor,
    energy: diskEnergy,
    crystal: diskCrystal,
  });

  const tallSpireGeo = trackGeo(out, createFacetedCrystalPart(0.62, 0.066, 5, 0.68, 0.32));
  const midSpireGeo = trackGeo(out, createFacetedCrystalPart(0.44, 0.056, 5, 0.64, 0.36));
  const crownBandArcGeo = trackGeo(out, createArchRibPart(0.58, 0.53, Math.PI * 0.34, 0.030, 0));

  const crownArmor: UnitBlueprintParts['armor'] = [];
  const crownTrim: UnitBlueprintParts['trim'] = [];
  const crownEnergy: UnitBlueprintParts['energy'] = [];
  const crownCrystal: UnitBlueprintParts['crystal'] = [];

  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const isTall = i % 2 === 0;
    const radius = isTall ? 0.56 : 0.60;
    const yOff = isTall ? 0.32 + (i % 4 === 0 ? 0.06 : 0.0) : 0.14;
    const tiltOut = isTall ? 0.24 : 0.42;
    const cx = Math.cos(a) * radius;
    const cz = Math.sin(a) * radius;

    const m = makeTransform(cx, yOff, cz, 0, -a + Math.PI * 0.5, 0).multiply(
      makeTransform(0, 0, 0, -tiltOut, 0, 0),
    );
    const geo = isTall ? tallSpireGeo : midSpireGeo;
    crownArmor.push({
      geo,
      matrix: m,
      colorRgb: abyssObsidian,
    });
    crownCrystal.push({
      geo,
      matrix: m.clone().multiply(makeTransform(0, 0.02, 0, 0, Math.PI / 5, 0, 1.12, 0.96, 1.12)),
      colorRgb: blazingCrimson,
    });
    if (isTall) {
      crownEnergy.push({
        geo: midSpireGeo,
        matrix: m.clone().multiply(makeTransform(0, -0.02, 0.028, 0, 0, 0, 0.44, 0.84, 0.44)),
        colorRgb: moltenOrangeRed,
      });
    }
  }

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + 0.22;
    crownTrim.push({
      geo: crownBandArcGeo,
      matrix: makeTransform(0, 0.02, 0, Math.PI * 0.5, 0, a),
      colorRgb: bloodBronze,
    });
  }

  out.articulated.push({
    name: 'twelve_abyss_crown_spires',
    pivot: [0, 1.06, 0],
    motion: 'bob_pulse',
    speed: 1.9,
    amp: 0.075,
    phase: 0.5,
    castBoost: 2.8,
    attackBoost: 2.1,
    armor: crownArmor,
    trim: crownTrim,
    energy: crownEnergy,
    crystal: crownCrystal,
  });

  const starWingGeo = trackGeo(out, createCurvedBladePart(0.74, 0.12, 0.024, 0.22, 0.06, 8));
  for (const side of [-1, 1] as const) {
    out.wingParts.push({
      geo: starWingGeo,
      matrix: makeTransform(side * 0.62, 1.24, -0.22, -0.16, side * 0.26, -side * 0.44, side, 1, 1),
      colorRgb: bloodBronze,
    });
  }

  out.moveStyle = 'gyro_orbit';
  out.headTopLocalY = 2.04;
  out.weaponGlowHex = 0xff2c24;
  out.crystalHex = 0xff3c2e;
  out.crystalOpacity = 0.52;
  out.crystalIntensity = 0.66;
}

export const UNIT_PACK_4_BUILDERS: Readonly<Record<string, BespokeUnitBuilder>> = {
  S29: (_ctx, out) => buildS29Leviathan(out),
  S30: (_ctx, out) => buildS30Sirius(out),
  S31: (_ctx, out) => buildS31Siren(out),
  S32: (_ctx, out) => buildS32Entropy(out),
  S34: (_ctx, out) => buildS34AzureDragon(out),
  S35: (_ctx, out) => buildS35Cassini(out),
  S36: (_ctx, out) => buildS36AbyssCrown(out),
};
