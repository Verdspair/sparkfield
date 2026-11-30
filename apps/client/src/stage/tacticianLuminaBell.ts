import * as THREE from 'three';
import {
  createParametricLoftGeometry,
  createRibbonTendrilGeometry,
  createSatinChampagneMaterial,
  createSculptedFinGeometry,
  createSculptSssMaterial,
  mergeSculptGeometries,
  smoothSubdivideSculpt,
  type LoftRingSample,
  type TacticianSculptContext,
  type TacticianSculptResult,
} from './tacticianSculptUtils.js';

interface BellProfileStation {
  readonly y: number;
  readonly r: number;
  readonly ridgeAmp: number;
  readonly scallopAmp: number;
}

const BELL_OUTER_STATIONS: readonly BellProfileStation[] = [
  { y: 1.242, r: 0.118, ridgeAmp: 0.0, scallopAmp: 0.0 },
  { y: 1.236, r: 0.146, ridgeAmp: 0.004, scallopAmp: 0.0 },
  { y: 1.222, r: 0.184, ridgeAmp: 0.010, scallopAmp: 0.0 },
  { y: 1.202, r: 0.224, ridgeAmp: 0.017, scallopAmp: 0.0 },
  { y: 1.178, r: 0.262, ridgeAmp: 0.024, scallopAmp: 0.0 },
  { y: 1.150, r: 0.294, ridgeAmp: 0.030, scallopAmp: 0.0 },
  { y: 1.118, r: 0.320, ridgeAmp: 0.034, scallopAmp: 0.001 },
  { y: 1.084, r: 0.340, ridgeAmp: 0.037, scallopAmp: 0.002 },
  { y: 1.048, r: 0.354, ridgeAmp: 0.039, scallopAmp: 0.003 },
  { y: 1.012, r: 0.362, ridgeAmp: 0.040, scallopAmp: 0.004 },
  { y: 0.976, r: 0.366, ridgeAmp: 0.041, scallopAmp: 0.006 },
  { y: 0.942, r: 0.368, ridgeAmp: 0.042, scallopAmp: 0.008 },
  { y: 0.910, r: 0.371, ridgeAmp: 0.044, scallopAmp: 0.010 },
  { y: 0.880, r: 0.377, ridgeAmp: 0.046, scallopAmp: 0.013 },
  { y: 0.854, r: 0.386, ridgeAmp: 0.048, scallopAmp: 0.016 },
  { y: 0.832, r: 0.398, ridgeAmp: 0.050, scallopAmp: 0.019 },
  { y: 0.812, r: 0.413, ridgeAmp: 0.052, scallopAmp: 0.022 },
  { y: 0.796, r: 0.427, ridgeAmp: 0.054, scallopAmp: 0.025 },
  { y: 0.784, r: 0.438, ridgeAmp: 0.055, scallopAmp: 0.027 },
  { y: 0.776, r: 0.444, ridgeAmp: 0.055, scallopAmp: 0.028 },
  { y: 0.771, r: 0.442, ridgeAmp: 0.053, scallopAmp: 0.028 },
  { y: 0.768, r: 0.434, ridgeAmp: 0.049, scallopAmp: 0.027 },
];

const BELL_INNER_STATIONS: readonly BellProfileStation[] = [
  { y: 0.776, r: 0.418, ridgeAmp: 0.040, scallopAmp: 0.023 },
  { y: 0.824, r: 0.378, ridgeAmp: 0.026, scallopAmp: 0.012 },
  { y: 0.935, r: 0.332, ridgeAmp: 0.016, scallopAmp: 0.004 },
  { y: 1.080, r: 0.258, ridgeAmp: 0.008, scallopAmp: 0.0 },
  { y: 1.182, r: 0.128, ridgeAmp: 0.0, scallopAmp: 0.0 },
  { y: 1.202, r: 0.014, ridgeAmp: 0.0, scallopAmp: 0.0 },
];

const PETAL_COUNT = 12;

function flipTriangleWinding(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const index = geo.getIndex();
  if (index) {
    const arr = index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1]!;
      arr[i + 1] = arr[i + 2]!;
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
  } else {
    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < pos.count; i += 3) {
      const x1 = pos.getX(i + 1);
      const y1 = pos.getY(i + 1);
      const z1 = pos.getZ(i + 1);
      pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
      pos.setXYZ(i + 2, x1, y1, z1);
      if (uv) {
        const u1 = uv.getX(i + 1);
        const v1 = uv.getY(i + 1);
        uv.setXY(i + 1, uv.getX(i + 2), uv.getY(i + 2));
        uv.setXY(i + 2, u1, v1);
      }
    }
    pos.needsUpdate = true;
    if (uv) uv.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

function createOutwardLoft(
  rings: readonly LoftRingSample[],
  radialSegs: number,
  options?: {
    readonly closedLoop?: boolean;
    readonly upHint?: THREE.Vector3;
  },
): THREE.BufferGeometry {
  const geo = createParametricLoftGeometry(rings, radialSegs, {
    capStart: false,
    capEnd: false,
    closedLoop: options?.closedLoop ?? false,
    upHint: options?.upHint,
  });
  return flipTriangleWinding(geo);
}

function createOutwardFin(
  options: Parameters<typeof createSculptedFinGeometry>[0],
): THREE.BufferGeometry {
  return flipTriangleWinding(createSculptedFinGeometry(options));
}

function createJadeCanopyGeometry(): THREE.BufferGeometry {
  const allStations: BellProfileStation[] = [...BELL_OUTER_STATIONS, ...BELL_INNER_STATIONS];
  const radialSegs = 64;
  const rings: LoftRingSample[] = allStations.map((st) => ({
    center: [0, st.y, 0] as const,
    radiusX: st.r,
    radiusY: st.r,
    ridgeCount: PETAL_COUNT,
    ridgeAmp: st.ridgeAmp,
    ridgePhase: 0,
  }));

  const raw = createOutwardLoft(rings, radialSegs);
  const pos = raw.getAttribute('position');
  const ringStride = radialSegs + 1;
  for (let i = 0; i < allStations.length; i += 1) {
    const scallop = allStations[i]!.scallopAmp;
    if (scallop <= 0) continue;
    const rowStart = i * ringStride;
    for (let j = 0; j <= radialSegs; j += 1) {
      const idx = rowStart + j;
      const theta = (j / radialSegs) * Math.PI * 2;
      const lobe = Math.cos(theta * PETAL_COUNT);
      pos.setY(idx, pos.getY(idx) - scallop * lobe);
    }
  }
  pos.needsUpdate = true;
  raw.deleteAttribute('uv');
  raw.computeVertexNormals();
  return smoothSubdivideSculpt(raw, 1, false);
}

function sampleBellRidgePoint(
  station: BellProfileStation,
  theta: number,
  radialOffset: number,
  yOffset: number,
): THREE.Vector3 {
  const lobe = Math.cos(theta * PETAL_COUNT);
  const r = station.r * (1 + station.ridgeAmp * lobe) + radialOffset;
  const y = station.y - station.scallopAmp * lobe + yOffset;
  return new THREE.Vector3(-Math.cos(theta) * r, y, Math.sin(theta) * r);
}

function createGoldMeridianRibGeometry(theta: number): THREE.BufferGeometry {
  const rings: LoftRingSample[] = [];
  const sampleIndices = [0, 1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 19, 20, 21];
  const total = sampleIndices.length;
  for (let idx = 0; idx < total; idx += 1) {
    const i = sampleIndices[idx]!;
    const st = BELL_OUTER_STATIONS[i]!;
    const frac = i / (BELL_OUTER_STATIONS.length - 1);
    const bulge = Math.sin(frac * Math.PI);
    const radialOffset = 0.004 + bulge * 0.0055 + (frac > 0.82 ? (frac - 0.82) * 0.022 : 0);
    const yOffset = frac > 0.88 ? -(frac - 0.88) * 0.032 : 0;
    const p = sampleBellRidgePoint(st, theta, radialOffset, yOffset);
    const rx = 0.0055 + Math.pow(frac, 0.75) * 0.0068 * (1 - Math.max(0, frac - 0.88) * 3.8);
    const ry = 0.0072 + bulge * 0.0052;
    rings.push({
      center: [p.x, p.y, p.z],
      radiusX: Math.max(0.0022, rx),
      radiusY: Math.max(0.0028, ry),
      customRadius: (a: number) => 1 + 0.16 * Math.cos(a * 4),
    });
  }
  const tipStation = BELL_OUTER_STATIONS[BELL_OUTER_STATIONS.length - 1]!;
  const curlA = sampleBellRidgePoint(tipStation, theta, 0.015, -0.016);
  const curlB = sampleBellRidgePoint(tipStation, theta, 0.006, -0.027);
  rings.push({
    center: [curlA.x, curlA.y, curlA.z],
    radiusX: 0.0065,
    radiusY: 0.0055,
  });
  rings.push({
    center: [curlB.x, curlB.y, curlB.z],
    radiusX: 0.0018,
    radiusY: 0.0018,
  });

  const radialDir = new THREE.Vector3(-Math.cos(theta), 0, Math.sin(theta));
  return createOutwardLoft(rings, 8, { upHint: radialDir });
}

function createScallopedRimBezelGeometry(): THREE.BufferGeometry {
  const segs = 72;
  const rimStation = BELL_OUTER_STATIONS[BELL_OUTER_STATIONS.length - 2]!;
  const rings: LoftRingSample[] = [];
  for (let k = 0; k < segs; k += 1) {
    const theta = (k / segs) * Math.PI * 2;
    const p = sampleBellRidgePoint(rimStation, theta, 0.0035, -0.0035);
    const lobeAccent = 0.5 + 0.5 * Math.cos(theta * PETAL_COUNT);
    rings.push({
      center: [p.x, p.y, p.z],
      radiusX: 0.0058 + lobeAccent * 0.0032,
      radiusY: 0.0065 + lobeAccent * 0.0028,
      customRadius: (a: number) => 1 + 0.12 * Math.cos(a * 4),
    });
  }
  return createOutwardLoft(rings, 8, { closedLoop: true });
}

function createLotusCrownAndSpireGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const crownProfile: readonly [number, number, number][] = [
    [1.226, 0.136, 0.014],
    [1.236, 0.158, 0.024],
    [1.248, 0.162, 0.022],
    [1.258, 0.144, 0.010],
    [1.268, 0.128, 0.006],
    [1.278, 0.138, 0.012],
    [1.290, 0.122, 0.010],
    [1.304, 0.096, 0.006],
    [1.318, 0.072, 0.004],
    [1.330, 0.082, 0.012],
    [1.340, 0.068, 0.008],
    [1.352, 0.044, 0.004],
    [1.368, 0.026, 0.003],
    [1.388, 0.034, 0.008],
    [1.398, 0.020, 0.004],
    [1.422, 0.012, 0.0],
    [1.452, 0.0065, 0.0],
    [1.478, 0.0014, 0.0],
  ];

  const spireRings: LoftRingSample[] = crownProfile.map(([y, r, ridge]) => ({
    center: [0, y, 0] as const,
    radiusX: r,
    radiusY: r,
    ridgeCount: PETAL_COUNT,
    ridgeAmp: ridge,
  }));
  parts.push(createOutwardLoft(spireRings, 36));

  for (let k = 0; k < PETAL_COUNT; k += 1) {
    const theta = (k / PETAL_COUNT) * Math.PI * 2;
    const isFront = k === 3;
    const scaleH = isFront ? 1.24 : 1.0;
    const petalStations: readonly [number, number, number, number][] = [
      [1.242, 0.138, 0.026, 0.007],
      [1.262, 0.156, 0.030, 0.008],
      [1.288, 0.174, 0.024, 0.0065],
      [1.314, 0.164, 0.014, 0.0045],
      [1.334, 0.146, 0.003, 0.0022],
    ];
    const pRings: LoftRingSample[] = petalStations.map(([y, r, rx, ry]) => {
      const yScaled = 1.242 + (y - 1.242) * scaleH;
      return {
        center: [-Math.cos(theta) * r, yScaled, Math.sin(theta) * r] as const,
        radiusX: rx * (isFront ? 1.15 : 1.0),
        radiusY: ry,
      };
    });
    const radialDir = new THREE.Vector3(-Math.cos(theta), 0, Math.sin(theta));
    parts.push(createOutwardLoft(pRings, 8, { upHint: radialDir }));
  }

  for (const mirrorX of [1, -1] as const) {
    const vane = createOutwardFin({
      span: 0.088,
      rootChord: 0.042,
      tipChord: 0.006,
      rootThickness: 0.006,
      sweepBack: 0.026,
      archY: 0.024,
      spanSegs: 10,
      chordSegs: 6,
      mirrorX,
    });
    vane.rotateX(-0.18);
    vane.translate(0, 1.385, 0.012);
    parts.push(vane);
  }

  const frontMedallionSegs = 28;
  const frontMedallionRings: LoftRingSample[] = [];
  for (let k = 0; k < frontMedallionSegs; k += 1) {
    const a = (k / frontMedallionSegs) * Math.PI * 2;
    const mx = Math.cos(a) * 0.068;
    const my = 1.045 + Math.sin(a) * 0.082;
    const mz = 0.362 - (mx * mx) * 0.65 - (my - 1.045) * 0.12;
    const thick = 0.0075 + 0.0035 * Math.max(0, -Math.sin(a));
    frontMedallionRings.push({
      center: [mx, my, mz],
      radiusX: thick,
      radiusY: thick * 0.85,
    });
  }
  parts.push(
    createOutwardLoft(frontMedallionRings, 8, {
      closedLoop: true,
      upHint: new THREE.Vector3(0, 0, 1),
    }),
  );

  for (const mirrorX of [1, -1] as const) {
    const browWing = createOutwardFin({
      span: 0.145,
      rootChord: 0.056,
      tipChord: 0.008,
      rootThickness: 0.008,
      sweepBack: 0.082,
      archY: 0.032,
      spanSegs: 12,
      chordSegs: 6,
      mirrorX,
    });
    browWing.rotateY(mirrorX * -0.34);
    browWing.rotateZ(mirrorX * 0.16);
    browWing.translate(mirrorX * 0.042, 1.062, 0.356);
    parts.push(browWing);
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createGoldCanopyDetailGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < PETAL_COUNT; k += 1) {
    const theta = (k / PETAL_COUNT) * Math.PI * 2;
    parts.push(createGoldMeridianRibGeometry(theta));
  }
  parts.push(createScallopedRimBezelGeometry());
  parts.push(createLotusCrownAndSpireGeometry());
  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createAstrolabeRingWithTeeth(opts: {
  readonly radius: number;
  readonly ringWidth: number;
  readonly ringThick: number;
  readonly loopSegs: number;
  readonly toothCount: number;
  readonly toothLength: number;
  readonly cardinalClaspCount: number;
  readonly includePolarPins?: boolean;
}): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const mainRings: LoftRingSample[] = [];
  for (let k = 0; k < opts.loopSegs; k += 1) {
    const a = (k / opts.loopSegs) * Math.PI * 2;
    const accent = 1 + 0.18 * Math.pow(Math.abs(Math.cos(a * (opts.cardinalClaspCount * 0.5))), 4);
    mainRings.push({
      center: [Math.cos(a) * opts.radius, 0, Math.sin(a) * opts.radius],
      radiusX: opts.ringThick * accent,
      radiusY: opts.ringWidth * accent,
      customRadius: (th: number) => 1 + 0.14 * Math.cos(th * 4),
    });
  }
  parts.push(createOutwardLoft(mainRings, 8, { closedLoop: true }));

  for (let t = 0; t < opts.toothCount; t += 1) {
    const a = (t / opts.toothCount) * Math.PI * 2;
    const isMajor = t % 4 === 0;
    const len = opts.toothLength * (isMajor ? 1.42 : 0.88);
    const dirX = Math.cos(a);
    const dirZ = Math.sin(a);
    const rOuter = opts.radius - opts.ringThick * 0.5;
    const rInner = rOuter - len;
    const toothRings: LoftRingSample[] = [
      {
        center: [dirX * rOuter, 0, dirZ * rOuter],
        radiusX: isMajor ? 0.0055 : 0.0038,
        radiusY: isMajor ? 0.0046 : 0.0030,
      },
      {
        center: [dirX * (rOuter - len * 0.55), 0, dirZ * (rOuter - len * 0.55)],
        radiusX: isMajor ? 0.0042 : 0.0028,
        radiusY: isMajor ? 0.0032 : 0.0022,
      },
      {
        center: [dirX * rInner, 0, dirZ * rInner],
        radiusX: 0.0012,
        radiusY: 0.0012,
      },
    ];
    parts.push(createOutwardLoft(toothRings, 6));
  }

  for (let c = 0; c < opts.cardinalClaspCount; c += 1) {
    const a = (c / opts.cardinalClaspCount) * Math.PI * 2;
    const dirX = Math.cos(a);
    const dirZ = Math.sin(a);
    const rBase = opts.radius + opts.ringThick * 0.65;
    const claspRings: LoftRingSample[] = [
      {
        center: [dirX * (rBase - 0.006), 0, dirZ * (rBase - 0.006)],
        radiusX: opts.ringWidth * 1.15,
        radiusY: opts.ringThick * 1.35,
      },
      {
        center: [dirX * (rBase + 0.009), 0, dirZ * (rBase + 0.009)],
        radiusX: opts.ringWidth * 0.72,
        radiusY: opts.ringThick * 0.95,
      },
      {
        center: [dirX * (rBase + 0.022), 0, dirZ * (rBase + 0.022)],
        radiusX: 0.0018,
        radiusY: 0.0018,
      },
    ];
    parts.push(createOutwardLoft(claspRings, 6));
  }

  if (opts.includePolarPins) {
    for (const sign of [1, -1] as const) {
      const pinRings: LoftRingSample[] = [
        { center: [0, 0, sign * (opts.radius - 0.004)], radiusX: 0.0055, radiusY: 0.0055 },
        { center: [0, 0, sign * (opts.radius - 0.022)], radiusX: 0.0038, radiusY: 0.0038 },
        { center: [0, 0, sign * (opts.radius - 0.044)], radiusX: 0.0012, radiusY: 0.0012 },
      ];
      parts.push(createOutwardLoft(pinRings, 6));
    }
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createAstrolabeHorizonGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(
    createAstrolabeRingWithTeeth({
      radius: 0.285,
      ringWidth: 0.011,
      ringThick: 0.0085,
      loopSegs: 48,
      toothCount: 12,
      toothLength: 0.026,
      cardinalClaspCount: 6,
    }),
  );

  for (let s = 0; s < 3; s += 1) {
    const a = (s / 3) * Math.PI * 2 + Math.PI / 6;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const strutPts: readonly [number, number, number][] = [
      [0.285, 0.0, 0.0065],
      [0.295, 0.115, 0.0060],
      [0.268, 0.245, 0.0052],
      [0.195, 0.365, 0.0045],
      [0.095, 0.448, 0.0035],
    ];
    const strutRings: LoftRingSample[] = strutPts.map(([r, y, thick]) => ({
      center: [cosA * r, y, sinA * r] as const,
      radiusX: thick,
      radiusY: thick * 0.72,
    }));
    const upHint = new THREE.Vector3(cosA, 0, sinA);
    parts.push(createOutwardLoft(strutRings, 6, { upHint }));
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createFacetedStarCoreGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const sides = 8;

  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    uvs.push(0.5, 1, 1, 0, 0, 0);
  };

  const makeRing = (y: number, rMajor: number, rMinor: number, phase = 0): THREE.Vector3[] => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < sides * 2; i += 1) {
      const a = (i / (sides * 2)) * Math.PI * 2 + phase;
      const r = i % 2 === 0 ? rMajor : rMinor;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
    return pts;
  };

  const apexTop = new THREE.Vector3(0, 0.112, 0);
  const crownUpper = makeRing(0.068, 0.056, 0.040, 0);
  const girdleTop = makeRing(0.016, 0.088, 0.064, 0);
  const girdleBot = makeRing(-0.016, 0.088, 0.064, 0);
  const pavLower = makeRing(-0.072, 0.052, 0.036, 0);
  const apexBot = new THREE.Vector3(0, -0.118, 0);

  const ringCount = sides * 2;
  const connectBand = (upper: readonly THREE.Vector3[], lower: readonly THREE.Vector3[]) => {
    for (let i = 0; i < ringCount; i += 1) {
      const n = (i + 1) % ringCount;
      pushTri(upper[i]!, lower[i]!, upper[n]!);
      pushTri(upper[n]!, lower[i]!, lower[n]!);
    }
  };

  for (let i = 0; i < ringCount; i += 1) {
    const n = (i + 1) % ringCount;
    pushTri(apexTop, crownUpper[i]!, crownUpper[n]!);
    pushTri(apexBot, pavLower[n]!, pavLower[i]!);
  }
  connectBand(crownUpper, girdleTop);
  connectBand(girdleTop, girdleBot);
  connectBand(girdleBot, pavLower);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createCrystalShellGeometry(): THREE.BufferGeometry {
  const stations: readonly [number, number][] = [
    [-0.142, 0.002],
    [-0.118, 0.052],
    [-0.074, 0.098],
    [-0.022, 0.122],
    [0.024, 0.124],
    [0.072, 0.104],
    [0.114, 0.064],
    [0.140, 0.002],
  ];
  const rings: LoftRingSample[] = stations.map(([y, r]) => ({
    center: [0, y, 0] as const,
    radiusX: r,
    radiusY: r,
    ridgeCount: 12,
    ridgeAmp: r > 0.02 ? 0.035 : 0,
  }));
  return createOutwardLoft(rings, 24);
}

function createBeaconGemGeometry(scaleX: number, scaleY: number, scaleZ: number): THREE.BufferGeometry {
  const rings: LoftRingSample[] = [
    { center: [0, -scaleY, 0], radiusX: 0.0012, radiusY: 0.0012 },
    { center: [0, -scaleY * 0.25, 0], radiusX: scaleX * 0.88, radiusY: scaleZ * 0.88 },
    { center: [0, scaleY * 0.25, 0], radiusX: scaleX, radiusY: scaleZ },
    { center: [0, scaleY, 0], radiusX: 0.0012, radiusY: 0.0012 },
  ];
  return createOutwardLoft(rings, 8);
}

function createOrbitalRingGeometry(opts: {
  readonly radius: number;
  readonly loopSegs: number;
  readonly baseWidth: number;
  readonly baseThick: number;
  readonly shoulderCount: number;
  readonly podCount: number;
  readonly includeFins: boolean;
}): { readonly ringGeo: THREE.BufferGeometry; readonly beaconGeo: THREE.BufferGeometry } {
  const ringParts: THREE.BufferGeometry[] = [];
  const beaconParts: THREE.BufferGeometry[] = [];

  const mainRings: LoftRingSample[] = [];
  for (let k = 0; k < opts.loopSegs; k += 1) {
    const a = (k / opts.loopSegs) * Math.PI * 2;
    const shoulder = Math.pow(0.5 + 0.5 * Math.cos(a * opts.shoulderCount), 2.2);
    const width = opts.baseWidth * (0.76 + shoulder * 1.18);
    const thick = opts.baseThick * (0.82 + shoulder * 0.58);
    mainRings.push({
      center: [Math.cos(a) * opts.radius, 0, Math.sin(a) * opts.radius],
      radiusX: thick,
      radiusY: width,
      customRadius: (th: number) => 1 + 0.22 * Math.cos(th * 2) + 0.08 * Math.cos(th * 4),
    });
  }
  ringParts.push(createOutwardLoft(mainRings, 8, { closedLoop: true }));

  for (let p = 0; p < opts.podCount; p += 1) {
    const centerAngle = (p / opts.podCount) * Math.PI * 2;
    const podArc = 0.26;
    const podSteps = 10;
    const podRings: LoftRingSample[] = [];
    for (let s = 0; s <= podSteps; s += 1) {
      const u = s / podSteps;
      const a = centerAngle + (u - 0.5) * podArc;
      const envelope = Math.sin(u * Math.PI);
      const rShift = opts.radius + envelope * opts.baseWidth * 0.65;
      podRings.push({
        center: [Math.cos(a) * rShift, 0, Math.sin(a) * rShift],
        radiusX: Math.max(0.0025, opts.baseThick * (0.55 + envelope * 1.75)),
        radiusY: Math.max(0.0032, opts.baseWidth * (0.65 + envelope * 1.65)),
        customRadius: (th: number) => 1 + 0.16 * Math.cos(th * 4),
      });
    }
    ringParts.push(createOutwardLoft(podRings, 8));

    const bx = Math.cos(centerAngle) * (opts.radius + opts.baseWidth * 1.35);
    const bz = Math.sin(centerAngle) * (opts.radius + opts.baseWidth * 1.35);
    const gem = createBeaconGemGeometry(0.015, 0.022, 0.015);
    gem.rotateY(-centerAngle);
    gem.translate(bx, 0, bz);
    beaconParts.push(gem);

    if (opts.includeFins && p % 2 === 0) {
      const fin = createOutwardFin({
        span: 0.076,
        rootChord: 0.064,
        tipChord: 0.009,
        rootThickness: 0.0065,
        sweepBack: 0.042,
        archY: 0.014,
        spanSegs: 8,
        chordSegs: 5,
        mirrorX: 1,
      });
      fin.rotateY(-centerAngle);
      fin.translate(Math.cos(centerAngle) * opts.radius, 0, Math.sin(centerAngle) * opts.radius);
      ringParts.push(fin);
    }
  }

  const ringGeo = mergeSculptGeometries(ringParts);
  const beaconGeo = mergeSculptGeometries(beaconParts);
  for (const g of ringParts) g.dispose();
  for (const g of beaconParts) g.dispose();
  return { ringGeo, beaconGeo };
}

function createJellyfishRibbonsGeometry(
  specs: readonly {
    readonly azimuthRad: number;
    readonly anchorRadius: number;
    readonly anchorY: number;
    readonly length: number;
    readonly flareOut: number;
    readonly aftSweep: number;
    readonly sWaveAmp: number;
    readonly widthStart: number;
    readonly widthEnd: number;
    readonly twistTurns: number;
    readonly lengthSegs: number;
  }[],
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const spec of specs) {
    const dirX = Math.sin(spec.azimuthRad);
    const dirZ = Math.cos(spec.azimuthRad);
    const tanX = Math.cos(spec.azimuthRad);
    const tanZ = -Math.sin(spec.azimuthRad);
    const pts: THREE.Vector3[] = [];
    const ctrlCount = 7;
    for (let i = 0; i < ctrlCount; i += 1) {
      const t = i / (ctrlCount - 1);
      const y = spec.anchorY - t * spec.length;
      const r =
        spec.anchorRadius +
        Math.sin(t * Math.PI * 0.85) * spec.flareOut +
        Math.sin(t * Math.PI * 2.15) * spec.sWaveAmp;
      const sway = Math.sin(t * Math.PI * 1.85) * spec.sWaveAmp * 0.72;
      const aft = -Math.pow(t, 1.35) * spec.aftSweep;
      pts.push(new THREE.Vector3(dirX * r + tanX * sway, y, dirZ * r + tanZ * sway + aft));
    }
    parts.push(
      createRibbonTendrilGeometry(
        pts,
        spec.widthStart,
        spec.widthEnd,
        spec.lengthSegs,
        spec.twistTurns,
      ),
    );
  }
  const merged = mergeSculptGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

function createStarSilkRibbonMaterial(opts: {
  readonly rootGoldColor: number;
  readonly midIceColor: number;
  readonly tipStarColor: number;
  readonly baseOpacity: number;
  readonly waveSpeed: number;
  readonly waveAmp: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uEmote: { value: 0 },
      uRootColor: { value: new THREE.Color(opts.rootGoldColor) },
      uMidColor: { value: new THREE.Color(opts.midIceColor) },
      uTipColor: { value: new THREE.Color(opts.tipStarColor) },
      uOpacity: { value: opts.baseOpacity },
      uWaveSpeed: { value: opts.waveSpeed },
      uWaveAmp: { value: opts.waveAmp },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uEmote;
      uniform float uWaveSpeed;
      uniform float uWaveAmp;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float t = clamp(uv.y, 0.0, 1.0);
        float phase = atan(pos.z, pos.x) * 2.0;
        float weight = pow(t, 1.45);
        float amp = uWaveAmp * (1.0 + uEmote * 0.75) * weight;
        float radialWave = sin(uTime * uWaveSpeed - t * 5.2 + phase) * amp;
        float lateralWave = cos(uTime * (uWaveSpeed * 0.82) - t * 4.4 + phase * 1.3) * amp * 0.72;
        float r = max(length(pos.xz), 0.001);
        vec2 radDir = pos.xz / r;
        vec2 tanDir = vec2(-radDir.y, radDir.x);
        pos.xz += radDir * radialWave + tanDir * lateralWave;
        pos.y += sin(uTime * (uWaveSpeed * 0.65) - t * 3.1 + phase) * amp * 0.25;

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uEmote;
      uniform vec3 uRootColor;
      uniform vec3 uMidColor;
      uniform vec3 uTipColor;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        vec3 N = normalize(vWorldNormal);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(vViewDir);
        float ndotv = abs(dot(N, V));
        float fresnel = pow(1.0 - ndotv, 2.0);

        float t = clamp(vUv.y, 0.0, 1.0);
        vec3 c1 = mix(uRootColor, uMidColor, smoothstep(0.06, 0.56, t));
        vec3 baseCol = mix(c1, uTipColor, smoothstep(0.52, 0.96, t));

        float shimmer = 0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 2.4 + vUv.x * 6.2831);
        float edgeGlow = pow(abs(vUv.x - 0.5) * 2.0, 1.8);
        vec3 col = baseCol * (0.78 + 0.24 * shimmer) + uRootColor * edgeGlow * 0.22 + uTipColor * fresnel * (0.45 + uEmote * 0.35);

        float rootFade = smoothstep(0.0, 0.07, t);
        float tipFade = 1.0 - smoothstep(0.76, 1.0, t);
        float edgeFeather = 1.0 - smoothstep(0.72, 1.0, abs(vUv.x - 0.5) * 2.0) * 0.52;
        float alpha = uOpacity * rootFade * tipFade * edgeFeather * (0.72 + fresnel * 0.38);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}

export function buildLuminaBellSculpt(ctx: TacticianSculptContext): TacticianSculptResult {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'lumina_bell_sculpt_root';
  ctx.visualPivot.add(rootGroup);

  const canopyPivot = new THREE.Group();
  canopyPivot.name = 'lumina_bell_canopy_pivot';
  rootGroup.add(canopyPivot);

  const jadeMat = ctx.trackMat(
    createSculptSssMaterial({
      baseColor: 0xf4efe6,
      deepColor: 0xd4cec4,
      sssColor: 0xf0c47a,
      rimColor: 0x9ad4f5,
      opacity: 0.88,
      sssStrength: 0.78,
      fresnelPower: 2.35,
      sheenStrength: 0.22,
      emissiveBoost: 0.14,
    }),
  );

  const champagneGoldMat = ctx.trackMat(createSatinChampagneMaterial(ctx.materials));

  const antiqueBronzeMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xc29a5b),
      map: ctx.materials.champagneGoldMaps.albedoMap,
      normalMap: ctx.materials.champagneGoldMaps.normalMap,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: ctx.materials.champagneGoldMaps.roughnessMap,
      roughness: 0.30,
      metalness: 0.84,
      clearcoat: 0.24,
      clearcoatRoughness: 0.30,
      envMapIntensity: 0.90,
    }),
  );

  const astrolabeBrassMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xd7b36e),
      map: ctx.materials.champagneGoldMaps.albedoMap,
      normalMap: ctx.materials.champagneGoldMaps.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: ctx.materials.champagneGoldMaps.roughnessMap,
      roughness: 0.25,
      metalness: 0.88,
      clearcoat: 0.30,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.95,
    }),
  );

  const starCoreMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xf6d78b),
      emissive: new THREE.Color(0xebb24d),
      emissiveIntensity: 1.0,
      roughness: 0.14,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.0,
    }),
  );

  const crystalShellMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xdcf1ff),
      transmission: 0.86,
      ior: 1.50,
      thickness: 0.16,
      roughness: 0.06,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      envMapIntensity: 1.1,
    }),
  );

  const warmBeaconMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xfbe09b),
      emissive: new THREE.Color(0xedb95c),
      emissiveIntensity: 0.95,
      roughness: 0.16,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    }),
  );

  const coolBeaconMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xc7eeff),
      emissive: new THREE.Color(0x72c8f0),
      emissiveIntensity: 0.92,
      roughness: 0.16,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    }),
  );

  const jadeCanopyGeo = ctx.trackGeo(createJadeCanopyGeometry());
  const jadeCanopyMesh = new THREE.Mesh(jadeCanopyGeo, jadeMat);
  jadeCanopyMesh.name = 'lumina_jade_canopy';
  jadeCanopyMesh.castShadow = true;
  jadeCanopyMesh.receiveShadow = true;
  canopyPivot.add(jadeCanopyMesh);

  const goldCanopyGeo = ctx.trackGeo(createGoldCanopyDetailGeometry());
  const goldCanopyMesh = new THREE.Mesh(goldCanopyGeo, champagneGoldMat);
  goldCanopyMesh.name = 'lumina_gold_canopy_filigree';
  goldCanopyMesh.castShadow = true;
  goldCanopyMesh.receiveShadow = true;
  canopyPivot.add(goldCanopyMesh);

  const coreBaseY = 0.635;
  const astrolabeRoot = new THREE.Group();
  astrolabeRoot.name = 'lumina_astrolabe_root';
  astrolabeRoot.position.set(0, coreBaseY, 0);
  canopyPivot.add(astrolabeRoot);

  const horizonGeo = ctx.trackGeo(createAstrolabeHorizonGeometry());
  const astrolabeHorizonMesh = new THREE.Mesh(horizonGeo, antiqueBronzeMat);
  astrolabeHorizonMesh.name = 'lumina_astrolabe_horizon';
  astrolabeHorizonMesh.position.y = 0.085;
  astrolabeHorizonMesh.castShadow = true;
  astrolabeHorizonMesh.receiveShadow = true;
  astrolabeRoot.add(astrolabeHorizonMesh);

  const outerGimbalGeo = ctx.trackGeo(
    createAstrolabeRingWithTeeth({
      radius: 0.228,
      ringWidth: 0.0115,
      ringThick: 0.0082,
      loopSegs: 48,
      toothCount: 16,
      toothLength: 0.024,
      cardinalClaspCount: 4,
    }),
  );
  const astrolabeOuterMesh = new THREE.Mesh(outerGimbalGeo, astrolabeBrassMat);
  astrolabeOuterMesh.name = 'lumina_astrolabe_outer_ring';
  astrolabeOuterMesh.rotation.set(0.42, 0.2, 0.24);
  astrolabeOuterMesh.castShadow = true;
  astrolabeOuterMesh.receiveShadow = true;
  astrolabeRoot.add(astrolabeOuterMesh);

  const innerGimbalGeo = ctx.trackGeo(
    createAstrolabeRingWithTeeth({
      radius: 0.168,
      ringWidth: 0.0092,
      ringThick: 0.0068,
      loopSegs: 40,
      toothCount: 12,
      toothLength: 0.019,
      cardinalClaspCount: 4,
      includePolarPins: true,
    }),
  );
  const astrolabeInnerMesh = new THREE.Mesh(innerGimbalGeo, astrolabeBrassMat);
  astrolabeInnerMesh.name = 'lumina_astrolabe_inner_ring';
  astrolabeInnerMesh.rotation.set(-0.54, 0.9, -0.34);
  astrolabeInnerMesh.castShadow = true;
  astrolabeInnerMesh.receiveShadow = true;
  astrolabeRoot.add(astrolabeInnerMesh);

  const starCoreGeo = ctx.trackGeo(createFacetedStarCoreGeometry());
  const starCoreMesh = new THREE.Mesh(starCoreGeo, starCoreMat);
  starCoreMesh.name = 'lumina_star_core';
  astrolabeRoot.add(starCoreMesh);
  ctx.bloomTargets.push(starCoreMesh);

  const crystalShellGeo = ctx.trackGeo(createCrystalShellGeometry());
  const crystalShellMesh = new THREE.Mesh(crystalShellGeo, crystalShellMat);
  crystalShellMesh.name = 'lumina_crystal_shell';
  astrolabeRoot.add(crystalShellMesh);

  const ribbonsPivot = new THREE.Group();
  ribbonsPivot.name = 'lumina_ribbons_pivot';
  rootGroup.add(ribbonsPivot);

  const primaryRibbonsGeo = ctx.trackGeo(
    createJellyfishRibbonsGeometry([
      {
        azimuthRad: THREE.MathUtils.degToRad(40),
        anchorRadius: 0.285,
        anchorY: 0.775,
        length: 0.625,
        flareOut: 0.088,
        aftSweep: 0.068,
        sWaveAmp: 0.044,
        widthStart: 0.066,
        widthEnd: 0.008,
        twistTurns: 0.46,
        lengthSegs: 28,
      },
      {
        azimuthRad: THREE.MathUtils.degToRad(-40),
        anchorRadius: 0.285,
        anchorY: 0.775,
        length: 0.625,
        flareOut: 0.088,
        aftSweep: 0.068,
        sWaveAmp: 0.044,
        widthStart: 0.066,
        widthEnd: 0.008,
        twistTurns: -0.46,
        lengthSegs: 28,
      },
      {
        azimuthRad: THREE.MathUtils.degToRad(136),
        anchorRadius: 0.295,
        anchorY: 0.775,
        length: 0.685,
        flareOut: 0.105,
        aftSweep: 0.095,
        sWaveAmp: 0.052,
        widthStart: 0.072,
        widthEnd: 0.009,
        twistTurns: 0.52,
        lengthSegs: 28,
      },
      {
        azimuthRad: THREE.MathUtils.degToRad(-136),
        anchorRadius: 0.295,
        anchorY: 0.775,
        length: 0.685,
        flareOut: 0.105,
        aftSweep: 0.095,
        sWaveAmp: 0.052,
        widthStart: 0.072,
        widthEnd: 0.009,
        twistTurns: -0.52,
        lengthSegs: 28,
      },
    ]),
  );

  const primaryRibbonMat = ctx.trackMat(
    createStarSilkRibbonMaterial({
      rootGoldColor: 0xefc47b,
      midIceColor: 0x82c9ee,
      tipStarColor: 0xd8f1ff,
      baseOpacity: 0.76,
      waveSpeed: 2.1,
      waveAmp: 0.048,
    }),
  );

  const primaryRibbonsMesh = new THREE.Mesh(primaryRibbonsGeo, primaryRibbonMat);
  primaryRibbonsMesh.name = 'lumina_primary_silk_ribbons';
  ribbonsPivot.add(primaryRibbonsMesh);

  const secondaryRibbonsGeo = ctx.trackGeo(
    createJellyfishRibbonsGeometry([
      {
        azimuthRad: THREE.MathUtils.degToRad(76),
        anchorRadius: 0.225,
        anchorY: 0.765,
        length: 0.455,
        flareOut: 0.062,
        aftSweep: 0.046,
        sWaveAmp: 0.032,
        widthStart: 0.044,
        widthEnd: 0.006,
        twistTurns: 0.36,
        lengthSegs: 22,
      },
      {
        azimuthRad: THREE.MathUtils.degToRad(-76),
        anchorRadius: 0.225,
        anchorY: 0.765,
        length: 0.455,
        flareOut: 0.062,
        aftSweep: 0.046,
        sWaveAmp: 0.032,
        widthStart: 0.044,
        widthEnd: 0.006,
        twistTurns: -0.36,
        lengthSegs: 22,
      },
      {
        azimuthRad: THREE.MathUtils.degToRad(166),
        anchorRadius: 0.225,
        anchorY: 0.765,
        length: 0.505,
        flareOut: 0.072,
        aftSweep: 0.062,
        sWaveAmp: 0.036,
        widthStart: 0.046,
        widthEnd: 0.006,
        twistTurns: 0.38,
        lengthSegs: 22,
      },
      {
        azimuthRad: THREE.MathUtils.degToRad(-166),
        anchorRadius: 0.225,
        anchorY: 0.765,
        length: 0.505,
        flareOut: 0.072,
        aftSweep: 0.062,
        sWaveAmp: 0.036,
        widthStart: 0.046,
        widthEnd: 0.006,
        twistTurns: -0.38,
        lengthSegs: 22,
      },
    ]),
  );

  const secondaryRibbonMat = ctx.trackMat(
    createStarSilkRibbonMaterial({
      rootGoldColor: 0xf2cb82,
      midIceColor: 0xb6dcf2,
      tipStarColor: 0xe6f4ff,
      baseOpacity: 0.68,
      waveSpeed: 2.55,
      waveAmp: 0.036,
    }),
  );

  const secondaryRibbonsMesh = new THREE.Mesh(secondaryRibbonsGeo, secondaryRibbonMat);
  secondaryRibbonsMesh.name = 'lumina_secondary_silk_ribbons';
  ribbonsPivot.add(secondaryRibbonsMesh);

  const outerOrbitPivot = new THREE.Group();
  outerOrbitPivot.name = 'lumina_outer_orbit_pivot';
  outerOrbitPivot.position.set(0, 0.74, 0);
  outerOrbitPivot.rotation.set(0.30, 0.25, -0.22);
  rootGroup.add(outerOrbitPivot);

  const outerOrbitBuilt = createOrbitalRingGeometry({
    radius: 0.540,
    loopSegs: 60,
    baseWidth: 0.0145,
    baseThick: 0.0092,
    shoulderCount: 2,
    podCount: 4,
    includeFins: true,
  });
  const outerOrbitRingMesh = new THREE.Mesh(
    ctx.trackGeo(outerOrbitBuilt.ringGeo),
    champagneGoldMat,
  );
  outerOrbitRingMesh.name = 'lumina_outer_orbit_ring';
  outerOrbitRingMesh.castShadow = true;
  outerOrbitRingMesh.receiveShadow = true;
  outerOrbitPivot.add(outerOrbitRingMesh);

  const outerBeaconNodesMesh = new THREE.Mesh(
    ctx.trackGeo(outerOrbitBuilt.beaconGeo),
    warmBeaconMat,
  );
  outerBeaconNodesMesh.name = 'lumina_outer_orbit_beacons';
  outerOrbitPivot.add(outerBeaconNodesMesh);
  ctx.bloomTargets.push(outerBeaconNodesMesh);

  const innerOrbitPivot = new THREE.Group();
  innerOrbitPivot.name = 'lumina_inner_orbit_pivot';
  innerOrbitPivot.position.set(0, 0.81, 0);
  innerOrbitPivot.rotation.set(-0.34, -0.45, 0.25);
  rootGroup.add(innerOrbitPivot);

  const innerOrbitBuilt = createOrbitalRingGeometry({
    radius: 0.468,
    loopSegs: 56,
    baseWidth: 0.0105,
    baseThick: 0.0072,
    shoulderCount: 3,
    podCount: 3,
    includeFins: false,
  });
  const innerOrbitRingMesh = new THREE.Mesh(
    ctx.trackGeo(innerOrbitBuilt.ringGeo),
    antiqueBronzeMat,
  );
  innerOrbitRingMesh.name = 'lumina_inner_orbit_ring';
  innerOrbitRingMesh.castShadow = true;
  innerOrbitRingMesh.receiveShadow = true;
  innerOrbitPivot.add(innerOrbitRingMesh);

  const innerBeaconNodesMesh = new THREE.Mesh(
    ctx.trackGeo(innerOrbitBuilt.beaconGeo),
    coolBeaconMat,
  );
  innerBeaconNodesMesh.name = 'lumina_inner_orbit_beacons';
  innerOrbitPivot.add(innerBeaconNodesMesh);
  ctx.bloomTargets.push(innerBeaconNodesMesh);

  let horizonYaw = 0;
  let outerGimbalYaw = 0.2;
  let innerGimbalYaw = 0.9;
  let coreSpin = 0;
  let crystalSpin = 0;
  let outerOrbitYaw = 0.25;
  let innerOrbitYaw = -0.45;

  return {
    update(dt: number, elapsedSec: number, emoteRatio: number): void {
      const safeDt = Math.min(Math.max(dt, 0), 0.1);
      const emoteBell = emoteRatio > 0 ? Math.sin(Math.min(1, emoteRatio) * Math.PI) : 0;
      const emoteChime = emoteRatio > 0 ? Math.sin(emoteRatio * Math.PI * 3) * emoteBell : 0;

      canopyPivot.position.y = Math.sin(elapsedSec * 1.85) * 0.016 + emoteBell * 0.028;
      canopyPivot.rotation.x = Math.sin(elapsedSec * 1.12) * 0.032 + emoteChime * 0.06;
      canopyPivot.rotation.z = Math.cos(elapsedSec * 0.88) * 0.036 + emoteChime * 0.095;

      jadeMat.uniforms['uTime']!.value = elapsedSec;
      jadeMat.uniforms['uEmissiveBoost']!.value = 0.14 + emoteBell * 0.16;

      horizonYaw += safeDt * (0.26 + emoteBell * 0.95);
      astrolabeHorizonMesh.rotation.y = horizonYaw;

      outerGimbalYaw += safeDt * (0.58 + emoteBell * 2.4);
      astrolabeOuterMesh.rotation.set(
        0.42 + Math.sin(elapsedSec * 0.86) * 0.16,
        outerGimbalYaw,
        0.24 + Math.cos(elapsedSec * 0.66) * 0.10,
      );

      innerGimbalYaw -= safeDt * (0.94 + emoteBell * 3.3);
      astrolabeInnerMesh.rotation.set(
        -0.54 + Math.cos(elapsedSec * 1.12) * 0.20,
        innerGimbalYaw,
        -0.34 + Math.sin(elapsedSec * 0.92) * 0.12,
      );

      const coreBob = Math.sin(elapsedSec * 2.45) * 0.014 + emoteBell * 0.026;
      coreSpin += safeDt * (0.72 + emoteBell * 3.2);
      crystalSpin -= safeDt * (0.36 + emoteBell * 1.4);

      starCoreMesh.position.y = coreBob;
      starCoreMesh.rotation.set(
        Math.sin(elapsedSec * 1.3) * 0.08,
        coreSpin,
        Math.cos(elapsedSec * 1.1) * 0.08,
      );
      starCoreMesh.scale.setScalar(1 + Math.sin(elapsedSec * 2.8) * 0.038 + emoteBell * 0.15);
      starCoreMat.emissiveIntensity = 0.98 + Math.sin(elapsedSec * 2.6) * 0.18 + emoteBell * 0.58;

      crystalShellMesh.position.y = coreBob;
      crystalShellMesh.rotation.set(
        Math.cos(elapsedSec * 0.95) * 0.05,
        crystalSpin,
        Math.sin(elapsedSec * 0.82) * 0.05,
      );

      ribbonsPivot.position.y = Math.sin(elapsedSec * 1.85 - 0.35) * 0.014 + emoteBell * 0.022;
      ribbonsPivot.rotation.z = Math.cos(elapsedSec * 0.88 - 0.45) * 0.042 - emoteChime * 0.075;
      ribbonsPivot.rotation.x = Math.sin(elapsedSec * 1.12 - 0.45) * 0.036;

      primaryRibbonMat.uniforms['uTime']!.value = elapsedSec;
      primaryRibbonMat.uniforms['uEmote']!.value = emoteBell;
      secondaryRibbonMat.uniforms['uTime']!.value = elapsedSec;
      secondaryRibbonMat.uniforms['uEmote']!.value = emoteBell;

      outerOrbitYaw += safeDt * (0.34 + emoteBell * 1.85);
      outerOrbitPivot.position.y = 0.74 + Math.sin(elapsedSec * 1.4) * 0.012;
      outerOrbitPivot.rotation.set(
        0.30 + Math.sin(elapsedSec * 0.72) * 0.042,
        outerOrbitYaw,
        -0.22 + Math.cos(elapsedSec * 0.64) * 0.038,
      );

      innerOrbitYaw -= safeDt * (0.52 + emoteBell * 2.35);
      innerOrbitPivot.position.y = 0.81 + Math.cos(elapsedSec * 1.55) * 0.012;
      innerOrbitPivot.rotation.set(
        -0.34 + Math.cos(elapsedSec * 0.88) * 0.048,
        innerOrbitYaw,
        0.25 + Math.sin(elapsedSec * 0.76) * 0.042,
      );

      warmBeaconMat.emissiveIntensity = 0.92 + Math.sin(elapsedSec * 2.3) * 0.16 + emoteBell * 0.45;
      coolBeaconMat.emissiveIntensity = 0.90 + Math.cos(elapsedSec * 2.7) * 0.16 + emoteBell * 0.45;
    },
  };
}
