import * as THREE from 'three';
import {
  createArchRibPart,
  createChamferedHexPart,
  createCurvedBladePart,
  createCurvedVisorPart,
  createFacetedCrystalPart,
  createGearWheelPart,
  createHexMirrorTilePart,
  createLathePart,
  createLoftSurfacePart,
  createOrganicShellPart,
  createTaperedTubePart,
  createTubePathPart,
  makeTransform,
  trackGeo,
  type BespokeUnitBuilder,
  type RgbTriple,
  type UnitBlueprintParts,
  type UnitBuilderContext,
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
      if (ridge > 0 && cyCos > 0.6) {
        y += ridge * Math.pow((cyCos - 0.6) / 0.4, 2);
      }
      ring.push([sx * sec.rx, y, sec.z]);
    }
    rings.push(ring);
  }
  return trackGeo(out, createLoftSurfacePart(rings, false));
}

function createParabolicDishSolid(
  out: UnitBlueprintParts,
  radius: number,
  depth: number,
  thickness: number,
  uSegs = 20,
  vSegs = 10,
): THREE.BufferGeometry {
  return trackGeo(
    out,
    createOrganicShellPart(
      uSegs,
      vSegs,
      (u, v) => {
        const a = u * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        if (v <= 0.46) {
          const t = v / 0.46;
          const r = Math.max(0.004, t * radius);
          const z = depth * t * t;
          return [ca * r, sa * r, z];
        }
        if (v <= 0.54) {
          const t = (v - 0.46) / 0.08;
          const r = radius + Math.sin(t * Math.PI) * 0.014;
          const z = depth - t * thickness;
          return [ca * r, sa * r, z];
        }
        const t = 1 - (v - 0.54) / 0.46;
        const r = Math.max(0.004, t * radius);
        const z = depth * t * t - thickness;
        return [ca * r, sa * r, z];
      },
      true,
    ),
  );
}

function buildS04(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const warmBronze: RgbTriple = [0.78, 0.56, 0.28];
  const darkBronze: RgbTriple = [0.54, 0.37, 0.19];
  const agedBrass: RgbTriple = [0.92, 0.76, 0.42];
  const starIndigo: RgbTriple = [0.16, 0.27, 0.46];
  const darkIron: RgbTriple = [0.15, 0.18, 0.24];
  const plasmaCyan: RgbTriple = [0.24, 0.90, 1.0];
  const arcWhite: RgbTriple = [0.80, 0.98, 1.0];

  const beetleHullGeo = createLoftAlongZ(
    out,
    [
      { z: -0.46, rx: 0.008, ry: 0.008, cy: 0.52 },
      { z: -0.42, rx: 0.22, ry: 0.16, cy: 0.54, flatBottom: 0.45 },
      { z: -0.26, rx: 0.34, ry: 0.26, cy: 0.56, flatBottom: 0.55, dorsalRidge: 0.04 },
      { z: 0.02, rx: 0.37, ry: 0.28, cy: 0.57, flatBottom: 0.55, dorsalRidge: 0.05 },
      { z: 0.26, rx: 0.31, ry: 0.22, cy: 0.54, flatBottom: 0.50, dorsalRidge: 0.03 },
      { z: 0.44, rx: 0.20, ry: 0.13, cy: 0.50, flatBottom: 0.45 },
      { z: 0.52, rx: 0.09, ry: 0.05, cy: 0.47, flatBottom: 0.40 },
      { z: 0.54, rx: 0.006, ry: 0.006, cy: 0.46 },
    ],
    12,
  );
  out.armor.push({
    geo: beetleHullGeo,
    matrix: makeTransform(0, 0, 0),
    colorRgb: warmBronze,
  });

  const underChassisGeo = createLoftAlongZ(
    out,
    [
      { z: -0.40, rx: 0.008, ry: 0.008, cy: 0.36 },
      { z: -0.34, rx: 0.24, ry: 0.09, cy: 0.36, flatBottom: 0.5 },
      { z: 0.0, rx: 0.28, ry: 0.11, cy: 0.36, flatBottom: 0.5 },
      { z: 0.34, rx: 0.22, ry: 0.09, cy: 0.36, flatBottom: 0.5 },
      { z: 0.42, rx: 0.008, ry: 0.008, cy: 0.36 },
    ],
    10,
  );
  out.matte.push({
    geo: underChassisGeo,
    matrix: makeTransform(0, 0, 0),
    colorRgb: darkIron,
  });

  const elytraShellGeo = trackGeo(
    out,
    createOrganicShellPart(
      10,
      7,
      (u, v) => {
        const theta = (u - 0.5) * 1.18;
        const z = -0.34 + v * 0.66;
        const archEnv = Math.sin(v * Math.PI);
        const r = 0.29 + archEnv * 0.09;
        return [
          Math.sin(theta) * r,
          0.55 + Math.cos(theta) * (0.20 + archEnv * 0.10),
          z,
        ];
      },
      false,
    ),
  );
  for (const side of [-1, 1] as const) {
    out.armor.push({
      geo: elytraShellGeo,
      matrix: makeTransform(side * 0.05, 0.02, 0.0, 0, 0, -side * 0.16),
      colorRgb: starIndigo,
    });
  }

  const prowArchGeo = trackGeo(out, createArchRibPart(0.25, 0.19, Math.PI * 0.86, 0.05, 0));
  out.trim.push({
    geo: prowArchGeo,
    matrix: makeTransform(0, 0.51, 0.40, Math.PI * 0.5, 0, 0),
    colorRgb: agedBrass,
  });

  const mandibleGeo = trackGeo(out, createCurvedBladePart(0.22, 0.075, 0.036, 0.09, 0.03, 6));
  for (const side of [-1, 1] as const) {
    out.trim.push({
      geo: mandibleGeo,
      matrix: makeTransform(side * 0.17, 0.44, 0.39, Math.PI * 0.48, -side * 0.28, side * 0.22, -side, 1, 1),
      colorRgb: agedBrass,
    });
  }

  const visorGeo = trackGeo(out, createCurvedVisorPart(0.18, 0.065, 0.14, 1.46, 0.98, 0.58, 10, 5));
  out.energy.push({
    geo: visorGeo,
    matrix: makeTransform(0, 0.54, 0.38),
    colorRgb: plasmaCyan,
  });

  const bigGearGeo = trackGeo(out, createGearWheelPart(0.19, 0.07, 8, 0.055, 0));
  const smallGearGeo = trackGeo(out, createGearWheelPart(0.14, 0.05, 6, 0.052, 0));
  const treadGuardGeo = trackGeo(out, createArchRibPart(0.24, 0.19, Math.PI * 0.95, 0.09, 0));
  const axleCapGeo = trackGeo(out, createChamferedHexPart(0.058, 0.075, 0.008));

  for (const side of [-1, 1] as const) {
    out.trim.push(
      {
        geo: bigGearGeo,
        matrix: makeTransform(side * 0.40, 0.41, -0.15, 0, Math.PI * 0.5, 0),
        colorRgb: warmBronze,
      },
      {
        geo: smallGearGeo,
        matrix: makeTransform(side * 0.40, 0.36, 0.18, 0, Math.PI * 0.5, 0.28),
        colorRgb: agedBrass,
      },
      {
        geo: axleCapGeo,
        matrix: makeTransform(side * 0.43, 0.41, -0.15, 0, Math.PI * 0.5, 0),
        colorRgb: darkIron,
      },
      {
        geo: axleCapGeo,
        matrix: makeTransform(side * 0.43, 0.36, 0.18, 0, Math.PI * 0.5, 0),
        colorRgb: darkIron,
      },
    );
    out.armor.push({
      geo: treadGuardGeo,
      matrix: makeTransform(side * 0.39, 0.41, -0.15, 0, Math.PI * 0.5, 0),
      colorRgb: darkBronze,
    });
    const conduitGeo = trackGeo(
      out,
      createTubePathPart(
        [
          [side * 0.35, 0.54, -0.18],
          [side * 0.36, 0.70, -0.14],
          [side * 0.24, 0.80, -0.06],
        ],
        0.022,
        9,
        6,
        false,
      ),
    );
    out.trim.push({
      geo: conduitGeo,
      matrix: makeTransform(0, 0, 0),
      colorRgb: agedBrass,
    });
  }

  const turretRingGearGeo = trackGeo(out, createGearWheelPart(0.24, 0.14, 10, 0.042, 0));
  out.trim.push({
    geo: turretRingGearGeo,
    matrix: makeTransform(0, 0.82, -0.02, Math.PI * 0.5, 0, 0),
    colorRgb: agedBrass,
  });

  const turretBodyGeo = createLoftAlongZ(
    out,
    [
      { z: -0.26, rx: 0.008, ry: 0.008, cy: 0.16 },
      { z: -0.22, rx: 0.17, ry: 0.14, cy: 0.16, flatBottom: 0.4 },
      { z: 0.02, rx: 0.20, ry: 0.17, cy: 0.17, flatBottom: 0.45 },
      { z: 0.18, rx: 0.16, ry: 0.13, cy: 0.16, flatBottom: 0.4 },
      { z: 0.22, rx: 0.008, ry: 0.008, cy: 0.16 },
    ],
    10,
  );

  const glassTubeGeo = trackGeo(
    out,
    createLathePart(
      [
        [0.036, 0.0],
        [0.046, 0.05],
        [0.046, 0.44],
        [0.038, 0.48],
        [0.028, 0.48],
      ],
      10,
    ),
  );
  glassTubeGeo.rotateX(Math.PI * 0.5);

  const filamentGeo = trackGeo(
    out,
    createTaperedTubePart(
      [
        [0, 0, 0.02],
        [0, 0, 0.24],
        [0, 0, 0.46],
      ],
      0.020,
      0.016,
      6,
      6,
    ),
  );

  const coilRingGeo = trackGeo(out, new THREE.TorusGeometry(0.054, 0.010, 5, 10));
  const capacitorOrbGeo = trackGeo(out, createFacetedCrystalPart(0.20, 0.12, 6, 0.5, 0.5));
  const trunnionHexGeo = trackGeo(out, createChamferedHexPart(0.095, 0.034, 0.008));

  const turretArmor: UnitBlueprintParts['armor'] = [
    { geo: turretBodyGeo, matrix: makeTransform(0, 0, 0), colorRgb: starIndigo },
  ];
  const turretTrim: UnitBlueprintParts['trim'] = [
    { geo: trunnionHexGeo, matrix: makeTransform(-0.21, 0.16, -0.02, 0, Math.PI * 0.5, 0), colorRgb: agedBrass },
    { geo: trunnionHexGeo, matrix: makeTransform(0.21, 0.16, -0.02, 0, Math.PI * 0.5, 0), colorRgb: agedBrass },
  ];
  const turretCrystal: UnitBlueprintParts['crystal'] = [];
  const turretEnergy: UnitBlueprintParts['energy'] = [
    { geo: capacitorOrbGeo, matrix: makeTransform(0, 0.20, -0.22, Math.PI * 0.5, 0, 0), colorRgb: plasmaCyan },
  ];

  const barrelOffsets: readonly (readonly [number, number])[] = [
    [-0.10, 0.27],
    [0.10, 0.27],
    [-0.11, 0.13],
    [0.11, 0.13],
  ];
  for (const [bx, by] of barrelOffsets) {
    turretCrystal.push({
      geo: glassTubeGeo,
      matrix: makeTransform(bx, by, 0.10),
      colorRgb: arcWhite,
    });
    turretEnergy.push({
      geo: filamentGeo,
      matrix: makeTransform(bx, by, 0.10),
      colorRgb: plasmaCyan,
    });
    for (const cz of [0.24, 0.44]) {
      turretTrim.push({
        geo: coilRingGeo,
        matrix: makeTransform(bx, by, cz),
        colorRgb: agedBrass,
      });
    }
  }

  out.articulated.push({
    name: 'plasma_battery_turret',
    pivot: [0, 0.85, -0.02],
    motion: 'turret_aim',
    speed: 2.0,
    amp: 0.34,
    phase: 0,
    castBoost: 2.8,
    attackBoost: 2.0,
    armor: turretArmor,
    trim: turretTrim,
    energy: turretEnergy,
    crystal: turretCrystal,
  });

  const starWingGeo = trackGeo(out, createCurvedBladePart(0.54, 0.10, 0.022, 0.16, 0.04, 8));
  for (const side of [-1, 1] as const) {
    out.wingParts.push({
      geo: starWingGeo,
      matrix: makeTransform(side * 0.44, 0.92, -0.22, -0.18, side * 0.25, -side * 0.56, side, 1, 1),
      colorRgb: agedBrass,
    });
  }

  out.moveStyle = 'heavy_tread';
  out.headTopLocalY = 1.46;
  out.weaponGlowHex = 0x38e4ff;
  out.crystalHex = 0x9cf4ff;
  out.crystalOpacity = 0.56;
  out.crystalIntensity = 0.52;
}

function buildS16(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const titaniumSilver: RgbTriple = [0.66, 0.76, 0.86];
  const arraySlate: RgbTriple = [0.24, 0.35, 0.52];
  const darkGraphite: RgbTriple = [0.16, 0.20, 0.28];
  const gildedGold: RgbTriple = [0.95, 0.78, 0.36];
  const deepGold: RgbTriple = [0.78, 0.58, 0.22];
  const arrayBlue: RgbTriple = [0.44, 0.78, 1.0];
  const focusGold: RgbTriple = [1.0, 0.90, 0.54];

  const pedestalHubGeo = trackGeo(
    out,
    createLathePart(
      [
        [0.14, 0.50],
        [0.24, 0.54],
        [0.26, 0.64],
        [0.21, 0.74],
        [0.17, 0.80],
        [0.12, 0.84],
      ],
      12,
    ),
  );
  out.armor.push({
    geo: pedestalHubGeo,
    matrix: makeTransform(0, 0, 0),
    colorRgb: arraySlate,
  });

  const hubCollarGeo = trackGeo(out, createChamferedHexPart(0.27, 0.065, 0.01));
  out.trim.push({
    geo: hubCollarGeo,
    matrix: makeTransform(0, 0.62, 0, Math.PI * 0.5, 0, 0),
    colorRgb: titaniumSilver,
  });

  const slewGearGeo = trackGeo(out, createGearWheelPart(0.20, 0.09, 10, 0.045, 0));
  out.trim.push({
    geo: slewGearGeo,
    matrix: makeTransform(0, 0.80, 0, Math.PI * 0.5, 0, 0),
    colorRgb: gildedGold,
  });

  const footPadGeo = trackGeo(out, createChamferedHexPart(0.14, 0.055, 0.01));
  const kneeGearGeo = trackGeo(out, createGearWheelPart(0.085, 0.03, 7, 0.042, 0));
  const legAngles: readonly number[] = [Math.PI, Math.PI / 3, -Math.PI / 3];

  for (const ang of legAngles) {
    const sx = Math.sin(ang);
    const sz = Math.cos(ang);
    const footX = sx * 0.44;
    const footZ = sz * 0.44;
    const kneeX = sx * 0.34;
    const kneeZ = sz * 0.34;
    const hipX = sx * 0.18;
    const hipZ = sz * 0.18;

    const upperStrutGeo = trackGeo(
      out,
      createTubePathPart(
        [
          [hipX, 0.66, hipZ],
          [kneeX, 0.50, kneeZ],
          [footX, 0.22, footZ],
        ],
        0.042,
        10,
        6,
        false,
      ),
    );
    const braceStrutGeo = trackGeo(
      out,
      createTubePathPart(
        [
          [hipX * 0.8, 0.52, hipZ * 0.8],
          [kneeX * 0.84, 0.38, kneeZ * 0.84],
          [footX * 0.90, 0.23, footZ * 0.90],
        ],
        0.022,
        8,
        6,
        false,
      ),
    );
    out.armor.push({
      geo: upperStrutGeo,
      matrix: makeTransform(0, 0, 0),
      colorRgb: titaniumSilver,
    });
    out.matte.push({
      geo: braceStrutGeo,
      matrix: makeTransform(0, 0, 0),
      colorRgb: darkGraphite,
    });
    out.trim.push(
      {
        geo: footPadGeo,
        matrix: makeTransform(footX, 0.20, footZ, Math.PI * 0.5, 0, ang),
        colorRgb: darkGraphite,
      },
      {
        geo: kneeGearGeo,
        matrix: makeTransform(kneeX, 0.50, kneeZ, 0, ang, 0),
        colorRgb: gildedGold,
      },
    );
  }

  const dishPivotMatrix = makeTransform(0, 0.10, -0.02, -0.26, 0, 0);
  const dishRadius = 0.50;
  const dishDepth = 0.19;
  const dishSolidGeo = createParabolicDishSolid(out, dishRadius, dishDepth, 0.042, 20, 10);

  const dishArmor: UnitBlueprintParts['armor'] = [
    {
      geo: dishSolidGeo,
      matrix: dishPivotMatrix,
      colorRgb: titaniumSilver,
    },
  ];
  const dishMatte: UnitBlueprintParts['matte'] = [];
  const dishTrim: UnitBlueprintParts['trim'] = [];
  const dishEnergy: UnitBlueprintParts['energy'] = [];
  const dishCrystal: UnitBlueprintParts['crystal'] = [];

  const rearSpineGeo = trackGeo(out, createArchRibPart(0.51, 0.45, Math.PI * 0.42, 0.036, 0));
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    dishMatte.push({
      geo: rearSpineGeo,
      matrix: dishPivotMatrix
        .clone()
        .multiply(makeTransform(0, 0, 0.04, 0, 0, a))
        .multiply(makeTransform(0, 0, 0, 0, Math.PI * 0.5, 0)),
      colorRgb: darkGraphite,
    });
  }

  const dishRimGeo = trackGeo(out, new THREE.TorusGeometry(dishRadius + 0.008, 0.022, 7, 24));
  dishTrim.push({
    geo: dishRimGeo,
    matrix: dishPivotMatrix.clone().multiply(makeTransform(0, 0, dishDepth - 0.012)),
    colorRgb: arraySlate,
  });

  const hexTileGeo = trackGeo(out, createHexMirrorTilePart(0.088, 0.018, 0.008, 0.006));
  const placeHexOnParaboloid = (x: number, y: number, col: RgbTriple): void => {
    const r2 = x * x + y * y;
    const z = (dishDepth / (dishRadius * dishRadius)) * r2 + 0.014;
    const dzdx = (2 * dishDepth * x) / (dishRadius * dishRadius);
    const dzdy = (2 * dishDepth * y) / (dishRadius * dishRadius);
    const normal = new THREE.Vector3(-dzdx, -dzdy, 1).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
    dishTrim.push({
      geo: hexTileGeo,
      matrix: dishPivotMatrix.clone().multiply(m),
      colorRgb: col,
    });
  };

  placeHexOnParaboloid(0, 0, focusGold);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    placeHexOnParaboloid(Math.cos(a) * 0.168, Math.sin(a) * 0.168, gildedGold);
  }
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
    placeHexOnParaboloid(Math.cos(a) * 0.335, Math.sin(a) * 0.335, i % 2 === 0 ? gildedGold : deepGold);
  }

  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const feedArmGeo = trackGeo(
      out,
      createTubePathPart(
        [
          [ca * 0.47, sa * 0.47, dishDepth - 0.01],
          [ca * 0.34, sa * 0.34, dishDepth + 0.19],
          [ca * 0.09, sa * 0.09, dishDepth + 0.31],
        ],
        0.018,
        10,
        6,
        false,
      ),
    );
    dishArmor.push({
      geo: feedArmGeo,
      matrix: dishPivotMatrix,
      colorRgb: titaniumSilver,
    });
  }

  const receiverPodGeo = trackGeo(
    out,
    createLathePart(
      [
        [0.02, -0.08],
        [0.075, -0.04],
        [0.095, 0.02],
        [0.068, 0.09],
        [0.024, 0.12],
      ],
      10,
    ),
  );
  receiverPodGeo.rotateX(Math.PI * 0.5);
  dishTrim.push({
    geo: receiverPodGeo,
    matrix: dishPivotMatrix.clone().multiply(makeTransform(0, 0, dishDepth + 0.31)),
    colorRgb: gildedGold,
  });

  const focalCrystalGeo = trackGeo(out, createFacetedCrystalPart(0.18, 0.068, 6, 0.58, 0.42));
  dishEnergy.push({
    geo: focalCrystalGeo,
    matrix: dishPivotMatrix.clone().multiply(makeTransform(0, 0, dishDepth + 0.35, Math.PI * 0.5, 0, 0)),
    colorRgb: focusGold,
  });

  const focusHaloGeo = trackGeo(out, new THREE.TorusGeometry(0.11, 0.014, 6, 16));
  dishCrystal.push({
    geo: focusHaloGeo,
    matrix: dishPivotMatrix.clone().multiply(makeTransform(0, 0, dishDepth + 0.28)),
    colorRgb: arrayBlue,
  });

  const rearCounterweightGeo = createLoftAlongZ(
    out,
    [
      { z: -0.26, rx: 0.008, ry: 0.008, cy: 0 },
      { z: -0.22, rx: 0.14, ry: 0.11, cy: 0 },
      { z: -0.05, rx: 0.18, ry: 0.14, cy: 0 },
      { z: 0.0, rx: 0.008, ry: 0.008, cy: 0 },
    ],
    10,
  );
  dishArmor.push({
    geo: rearCounterweightGeo,
    matrix: dishPivotMatrix,
    colorRgb: arraySlate,
  });

  out.articulated.push({
    name: 'parabolic_dish_array',
    pivot: [0, 0.94, 0.02],
    motion: 'turret_aim',
    speed: 1.5,
    amp: 0.40,
    phase: 0.4,
    castBoost: 2.8,
    attackBoost: 1.8,
    armor: dishArmor,
    matte: dishMatte,
    trim: dishTrim,
    energy: dishEnergy,
    crystal: dishCrystal,
  });

  const starWingGeo = trackGeo(out, createCurvedBladePart(0.56, 0.11, 0.024, 0.18, 0.04, 8));
  for (const side of [-1, 1] as const) {
    out.wingParts.push({
      geo: starWingGeo,
      matrix: makeTransform(side * 0.48, 1.04, -0.24, -0.14, side * 0.24, -side * 0.50, side, 1, 1),
      colorRgb: gildedGold,
    });
  }

  out.moveStyle = 'heavy_tread';
  out.headTopLocalY = 1.72;
  out.weaponGlowHex = 0xffd268;
  out.crystalHex = 0x6cb8ff;
  out.crystalOpacity = 0.54;
  out.crystalIntensity = 0.56;
}

function buildS33(_ctx: UnitBuilderContext, out: UnitBlueprintParts): void {
  const whitePorcelain: RgbTriple = [0.96, 0.98, 1.0];
  const pearlPorcelain: RgbTriple = [0.85, 0.91, 0.99];
  const cloudSapphire: RgbTriple = [0.18, 0.50, 0.96];
  const celestialGold: RgbTriple = [0.96, 0.82, 0.44];
  const voidBlack: RgbTriple = [0.02, 0.03, 0.06];
  const ergosphereIce: RgbTriple = [0.74, 0.96, 1.0];
  const gammaWhite: RgbTriple = [0.94, 0.99, 1.0];

  const baseCradleArchGeo = trackGeo(out, createArchRibPart(0.42, 0.35, Math.PI * 0.72, 0.045, 0));
  for (const rotY of [0, Math.PI * 0.5]) {
    out.armor.push({
      geo: baseCradleArchGeo,
      matrix: makeTransform(0, 0.60, 0, 0, rotY, -Math.PI * 0.5),
      colorRgb: whitePorcelain,
    });
  }

  const baseCompassGearGeo = trackGeo(out, createGearWheelPart(0.32, 0.22, 10, 0.032, 0));
  out.trim.push({
    geo: baseCompassGearGeo,
    matrix: makeTransform(0, 0.22, 0, Math.PI * 0.5, 0, 0),
    colorRgb: celestialGold,
  });

  const polarSpireGeo = trackGeo(
    out,
    createLathePart(
      [
        [0.012, 0.0],
        [0.048, 0.08],
        [0.092, 0.16],
        [0.072, 0.24],
        [0.034, 0.32],
        [0.006, 0.38],
      ],
      10,
    ),
  );
  const spireFinGeo = trackGeo(out, createCurvedBladePart(0.30, 0.065, 0.020, 0.07, 0.02, 6));

  out.armor.push(
    { geo: polarSpireGeo, matrix: makeTransform(0, 1.50, 0), colorRgb: whitePorcelain },
    { geo: polarSpireGeo, matrix: makeTransform(0, 0.56, 0, Math.PI, 0, 0), colorRgb: whitePorcelain },
  );
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    out.trim.push(
      { geo: spireFinGeo, matrix: makeTransform(Math.cos(a) * 0.07, 1.56, Math.sin(a) * 0.07, 0, -a, -0.22), colorRgb: celestialGold },
      { geo: spireFinGeo, matrix: makeTransform(Math.cos(a) * 0.07, 0.50, Math.sin(a) * 0.07, Math.PI, -a, -0.22), colorRgb: celestialGold },
    );
  }

  const gammaColumnGeo = trackGeo(
    out,
    createTaperedTubePart(
      [
        [0, 0.24, 0],
        [0, 1.03, 0],
        [0, 1.84, 0],
      ],
      0.024,
      0.024,
      8,
      6,
    ),
  );
  out.energy.push({
    geo: gammaColumnGeo,
    matrix: makeTransform(0, 0, 0),
    colorRgb: gammaWhite,
  });

  const polarNodeCrystalGeo = trackGeo(out, createFacetedCrystalPart(0.18, 0.065, 6, 0.5, 0.5));
  out.crystal.push(
    { geo: polarNodeCrystalGeo, matrix: makeTransform(0, 1.78, 0), colorRgb: ergosphereIce },
    { geo: polarNodeCrystalGeo, matrix: makeTransform(0, 0.28, 0), colorRgb: ergosphereIce },
  );

  const singularityGeo = trackGeo(out, new THREE.SphereGeometry(0.175, 16, 12));
  out.matte.push({
    geo: singularityGeo,
    matrix: makeTransform(0, 1.03, 0),
    colorRgb: voidBlack,
  });

  const ergosphereGeo = trackGeo(
    out,
    createOrganicShellPart(
      16,
      8,
      (u, v) => {
        const phi = u * Math.PI * 2;
        const theta = (v - 0.5) * Math.PI;
        const ct = Math.cos(theta);
        const st = Math.sin(theta);
        return [Math.cos(phi) * ct * 0.27, st * 0.21, Math.sin(phi) * ct * 0.27];
      },
      true,
    ),
  );
  out.crystal.push({
    geo: ergosphereGeo,
    matrix: makeTransform(0, 1.03, 0),
    colorRgb: ergosphereIce,
  });

  const photonRingGeo = trackGeo(out, new THREE.TorusGeometry(0.255, 0.015, 6, 22));
  out.energy.push(
    { geo: photonRingGeo, matrix: makeTransform(0, 1.03, 0, Math.PI * 0.5 + 0.16, 0, 0), colorRgb: ergosphereIce },
    { geo: photonRingGeo, matrix: makeTransform(0, 1.03, 0, 0.18, 0, 0), colorRgb: cloudSapphire },
  );

  const outerArcGeo = trackGeo(out, createArchRibPart(0.60, 0.52, Math.PI * 0.44, 0.052, 0));
  const outerGoldBandGeo = trackGeo(out, new THREE.TorusGeometry(0.56, 0.014, 6, 24));
  const midArcGeo = trackGeo(out, createArchRibPart(0.49, 0.43, Math.PI * 0.46, 0.042, 0));
  const vernierCrystalGeo = trackGeo(out, createFacetedCrystalPart(0.14, 0.045, 4, 0.6, 0.4));

  const outerTilt = makeTransform(0, 0, 0, 0.46, 0, 0.24);
  const midTilt = makeTransform(0, 0, 0, -0.32, 0.5, -0.58);

  const outerArmor: UnitBlueprintParts['armor'] = [];
  const outerTrim: UnitBlueprintParts['trim'] = [
    { geo: outerGoldBandGeo, matrix: outerTilt, colorRgb: celestialGold },
  ];
  const outerEnergy: UnitBlueprintParts['energy'] = [];
  const outerCrystal: UnitBlueprintParts['crystal'] = [];

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    outerArmor.push(
      { geo: outerArcGeo, matrix: outerTilt.clone().multiply(makeTransform(0, 0, 0, 0, 0, a)), colorRgb: whitePorcelain },
      { geo: midArcGeo, matrix: midTilt.clone().multiply(makeTransform(0, 0, 0, 0, 0, a + 0.35)), colorRgb: pearlPorcelain },
    );
    const vx = Math.cos(a + Math.PI / 4) * 0.56;
    const vy = Math.sin(a + Math.PI / 4) * 0.56;
    outerCrystal.push({
      geo: vernierCrystalGeo,
      matrix: outerTilt.clone().multiply(makeTransform(vx, vy, 0, 0, 0, a - Math.PI / 4)),
      colorRgb: ergosphereIce,
    });
  }

  const meridianDialGeo = trackGeo(out, createGearWheelPart(0.48, 0.41, 10, 0.022, 0));
  outerTrim.push({
    geo: meridianDialGeo,
    matrix: midTilt,
    colorRgb: celestialGold,
  });

  out.articulated.push({
    name: 'outer_meridian_armillary',
    pivot: [0, 1.03, 0],
    motion: 'spin_y',
    speed: 1.35,
    amp: 1.0,
    phase: 0,
    castBoost: 4.2,
    attackBoost: 2.2,
    armor: outerArmor,
    trim: outerTrim,
    energy: outerEnergy,
    crystal: outerCrystal,
  });

  const innerArcGeo = trackGeo(out, createArchRibPart(0.39, 0.34, Math.PI * 0.60, 0.036, 0));
  const innerGearGeo = trackGeo(out, createGearWheelPart(0.38, 0.33, 8, 0.018, 0));
  const innerTilt = makeTransform(0, 0, 0, 0.72, 0.4, -0.35);

  const innerArmor: UnitBlueprintParts['armor'] = [];
  const innerTrim: UnitBlueprintParts['trim'] = [
    { geo: innerGearGeo, matrix: innerTilt, colorRgb: celestialGold },
  ];
  const innerEnergy: UnitBlueprintParts['energy'] = [];

  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2;
    innerArmor.push({
      geo: innerArcGeo,
      matrix: innerTilt.clone().multiply(makeTransform(0, 0, 0, 0, 0, a)),
      colorRgb: whitePorcelain,
    });
    const px = Math.cos(a) * 0.36;
    const py = Math.sin(a) * 0.36;
    innerEnergy.push({
      geo: vernierCrystalGeo,
      matrix: innerTilt.clone().multiply(makeTransform(px, py, 0, 0, 0, a + Math.PI * 0.5)),
      colorRgb: cloudSapphire,
    });
  }

  out.articulated.push({
    name: 'inner_ergosphere_gyro',
    pivot: [0, 1.03, 0],
    motion: 'spin_x',
    speed: -2.1,
    amp: 1.0,
    phase: 0.9,
    castBoost: 4.8,
    attackBoost: 2.6,
    armor: innerArmor,
    trim: innerTrim,
    energy: innerEnergy,
  });

  const starWingGeo = trackGeo(out, createCurvedBladePart(0.72, 0.11, 0.022, 0.20, 0.05, 8));
  for (const side of [-1, 1] as const) {
    out.wingParts.push({
      geo: starWingGeo,
      matrix: makeTransform(side * 0.62, 1.16, -0.22, -0.16, side * 0.28, -side * 0.44, side, 1, 1),
      colorRgb: celestialGold,
    });
  }

  out.moveStyle = 'gyro_orbit';
  out.headTopLocalY = 2.00;
  out.weaponGlowHex = 0x58e4ff;
  out.crystalHex = 0x9cf0ff;
  out.crystalOpacity = 0.52;
  out.crystalIntensity = 0.54;
}

export const UNIT_PACK_CORE_BUILDERS: Readonly<Record<string, BespokeUnitBuilder>> = {
  S04: buildS04,
  S16: buildS16,
  S33: buildS33,
};
