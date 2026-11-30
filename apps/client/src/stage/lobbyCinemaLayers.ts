import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArenaThemeId } from '@pkg/contracts';
import type { GraphicsQualityPreset } from './graphicsSettings.js';
import type { PbrMaterialLibrary } from './pbrMaterials.js';

export interface LobbyCinemaLayersHandle {
  applyQualityPreset(preset: GraphicsQualityPreset): void;
  setTheme(theme: ArenaThemeId): void;
  setDimFactor(dim: number): void;
  update(dt: number, elapsedSec: number): void;
  dispose(): void;
}

interface ThemeAtmospherePalette {
  readonly structureHex: number;
  readonly detailHex: number;
  readonly windowHex: number;
  readonly beaconHex: number;
  readonly planetLitHex: number;
  readonly planetDarkHex: number;
  readonly planetCloudHex: number;
  readonly planetRimHex: number;
  readonly hairlineRingHex: number;
  readonly mistHex: number;
  readonly dustHex: number;
  readonly rimLightHex: number;
  readonly warmBounceHex: number;
}

const THEME_PALETTES: Readonly<Record<ArenaThemeId, ThemeAtmospherePalette>> = {
  orbital_elevator_port: {
    structureHex: 0x344660,
    detailHex: 0x5c7496,
    windowHex: 0xf4e0c0,
    beaconHex: 0xc2ddf5,
    planetLitHex: 0x7093b4,
    planetDarkHex: 0x162236,
    planetCloudHex: 0xd4e6f5,
    planetRimHex: 0xbcdaf4,
    hairlineRingHex: 0xcbdbe8,
    mistHex: 0x8ea8c2,
    dustHex: 0xdce6f2,
    rimLightHex: 0xb8d8f4,
    warmBounceHex: 0xe6cda0,
  },
  mercury_dyson_forge: {
    structureHex: 0x473830,
    detailHex: 0x745c4c,
    windowHex: 0xfce3bc,
    beaconHex: 0xe6ba7e,
    planetLitHex: 0xb07446,
    planetDarkHex: 0x221410,
    planetCloudHex: 0xecd0a8,
    planetRimHex: 0xf2c68a,
    hairlineRingHex: 0xdec49e,
    mistHex: 0xa67452,
    dustHex: 0xf0d6b2,
    rimLightHex: 0xf2c68c,
    warmBounceHex: 0xd99052,
  },
  event_horizon_observatory: {
    structureHex: 0x2e3454,
    detailHex: 0x545e90,
    windowHex: 0xebe0fa,
    beaconHex: 0xa2c4f6,
    planetLitHex: 0x5864a2,
    planetDarkHex: 0x121528,
    planetCloudHex: 0xc4cdf6,
    planetRimHex: 0xa8baff,
    hairlineRingHex: 0xa6b8ec,
    mistHex: 0x5d689c,
    dustHex: 0xc8d4fa,
    rimLightHex: 0xa8beff,
    warmBounceHex: 0x9c82d8,
  },
};

const Z_AXIS = new THREE.Vector3(0, 0, 1);

function prepMerge(raw: THREE.BufferGeometry, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (matrix) g.applyMatrix4(matrix);
  const count = g.getAttribute('position').count;
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
  }
  raw.dispose();
  return g;
}

function mergeSafe(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge lobby cinema layer geometry');
  return merged;
}

function makeMatrix(
  px: number,
  py: number,
  pz: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  m.compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

function composeWithParent(parent: THREE.Matrix4 | undefined, local: THREE.Matrix4): THREE.Matrix4 {
  return parent ? new THREE.Matrix4().multiplyMatrices(parent, local) : local;
}

function makeRegularPoly(sides: number, radius: number, rotOffset = 0): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * Math.PI * 2 + rotOffset;
    pts.push([Math.cos(a) * radius, Math.sin(a) * radius]);
  }
  return pts;
}

function makeNotchedOctagon(radius: number, notchDepth: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const count = 8;
  for (let i = 0; i < count; i += 1) {
    const a0 = (i / count) * Math.PI * 2 + Math.PI / 8;
    const a1 = ((i + 0.5) / count) * Math.PI * 2 + Math.PI / 8;
    pts.push([Math.cos(a0) * radius, Math.sin(a0) * radius]);
    pts.push([Math.cos(a1) * (radius - notchDepth), Math.sin(a1) * (radius - notchDepth)]);
  }
  return pts;
}

function makeChamferRect(w: number, h: number, c: number): Array<[number, number]> {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const ch = Math.min(c, hw * 0.45, hh * 0.45);
  return [
    [-hw + ch, -hh],
    [hw - ch, -hh],
    [hw, -hh + ch],
    [hw, hh - ch],
    [hw - ch, hh],
    [-hw + ch, hh],
    [-hw, hh - ch],
    [-hw, -hh + ch],
  ];
}

function makeIbeamProfile(w: number, h: number, web: number, flange: number): Array<[number, number]> {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hweb = web * 0.5;
  const iy = hh - flange;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, -iy],
    [hweb, -iy],
    [hweb, iy],
    [hw, iy],
    [hw, hh],
    [-hw, hh],
    [-hw, iy],
    [-hweb, iy],
    [-hweb, -iy],
    [-hw, -iy],
  ];
}

function extrudePoly(
  pts: ReadonlyArray<readonly [number, number]>,
  depth: number,
  bevelSize: number,
  bevelThickness: number,
  matrix?: THREE.Matrix4,
  bevelSegments = 1,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i += 1) {
    shape.lineTo(pts[i]![0], pts[i]![1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, depth),
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments,
    steps: 1,
    curveSegments: 4,
  });
  geo.translate(0, 0, -Math.max(0.002, depth) * 0.5);
  return prepMerge(geo, matrix);
}

function extrudeArcPlate(
  innerR: number,
  outerR: number,
  startAng: number,
  endAng: number,
  depth: number,
  bevelSize: number,
  bevelThickness: number,
  curveSegments: number,
  matrix?: THREE.Matrix4,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, startAng, endAng, false);
  shape.absarc(0, 0, innerR, endAng, startAng, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, depth),
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments: 1,
    steps: 1,
    curveSegments,
  });
  geo.translate(0, 0, -Math.max(0.002, depth) * 0.5);
  return prepMerge(geo, matrix);
}

function createLathePart(
  pts: ReadonlyArray<readonly [number, number]>,
  segments: number,
  matrix?: THREE.Matrix4,
): THREE.BufferGeometry {
  const vecs = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  return prepMerge(geo, matrix);
}

function createStrutBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  sides: number,
  parent?: THREE.Matrix4,
): THREE.BufferGeometry | null {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return null;
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const bevel = Math.min(radius * 0.35, len * 0.08);
  const q = new THREE.Quaternion().setFromUnitVectors(Z_AXIS, dir.normalize());
  const local = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
  const poly = makeRegularPoly(sides, radius, Math.PI / sides);
  return extrudePoly(poly, Math.max(0.004, len - bevel * 2), bevel * 0.45, bevel, composeWithParent(parent, local), 1);
}

function addStrut(
  target: THREE.BufferGeometry[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  sides: number,
  parent?: THREE.Matrix4,
): void {
  const g = createStrutBetween(a, b, radius, sides, parent);
  if (g) target.push(g);
}

function addMicroWindow(
  target: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  matrix: THREE.Matrix4,
): void {
  const c = Math.min(w, h) * 0.22;
  target.push(extrudePoly(makeChamferRect(w, h, c), d, c * 0.28, d * 0.22, matrix, 1));
}

function addParabolicDish(
  structParts: THREE.BufferGeometry[],
  detailParts: THREE.BufferGeometry[],
  radius: number,
  depth: number,
  parent: THREE.Matrix4,
): void {
  const dishPts: Array<[number, number]> = [];
  const steps = 6;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const r = 0.02 + t * radius;
    const y = t * t * depth;
    dishPts.push([r, y]);
  }
  for (let i = steps; i >= 0; i -= 1) {
    const t = i / steps;
    const r = Math.max(0.02, 0.02 + t * radius - 0.015);
    const y = t * t * depth - 0.032;
    dishPts.push([r, y]);
  }
  detailParts.push(createLathePart(dishPts, 14, parent));

  const hubPts: Array<[number, number]> = [
    [0.01, -0.10],
    [radius * 0.24, -0.09],
    [radius * 0.20, 0.02],
    [radius * 0.12, 0.06],
    [0.01, 0.07],
  ];
  structParts.push(createLathePart(hubPts, 10, parent));

  const feedY = depth + radius * 0.42;
  const feedPts: Array<[number, number]> = [
    [0.01, feedY - 0.05],
    [radius * 0.11, feedY - 0.01],
    [radius * 0.08, feedY + 0.07],
    [0.01, feedY + 0.09],
  ];
  detailParts.push(createLathePart(feedPts, 8, parent));

  const feedCenter = new THREE.Vector3(0, feedY, 0);
  for (let k = 0; k < 3; k += 1) {
    const a = (k / 3) * Math.PI * 2;
    const rimPt = new THREE.Vector3(Math.cos(a) * radius * 0.82, depth * 0.68, Math.sin(a) * radius * 0.82);
    addStrut(detailParts, rimPt, feedCenter, Math.max(0.012, radius * 0.028), 5, parent);
  }
}

function addPulleySheave(
  structParts: THREE.BufferGeometry[],
  detailParts: THREE.BufferGeometry[],
  radius: number,
  parent: THREE.Matrix4,
): void {
  const rimPts: Array<[number, number]> = [
    [radius * 0.72, -0.095],
    [radius * 1.0, -0.095],
    [radius * 1.0, -0.055],
    [radius * 0.86, -0.018],
    [radius * 0.86, 0.018],
    [radius * 1.0, 0.055],
    [radius * 1.0, 0.095],
    [radius * 0.72, 0.095],
    [radius * 0.72, -0.095],
  ];
  detailParts.push(createLathePart(rimPts, 18, parent));

  const hubPts: Array<[number, number]> = [
    [0.02, -0.14],
    [radius * 0.24, -0.14],
    [radius * 0.28, -0.08],
    [radius * 0.28, 0.08],
    [radius * 0.24, 0.14],
    [0.02, 0.14],
  ];
  structParts.push(createLathePart(hubPts, 10, parent));

  for (let s = 0; s < 6; s += 1) {
    const a = (s / 6) * Math.PI * 2;
    const p0 = new THREE.Vector3(Math.cos(a) * radius * 0.22, 0, Math.sin(a) * radius * 0.22);
    const p1 = new THREE.Vector3(Math.cos(a) * radius * 0.78, 0, Math.sin(a) * radius * 0.78);
    addStrut(detailParts, p0, p1, radius * 0.055, 6, parent);
  }
}

function createSoftMistTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = (x / (size - 1)) * 2 - 1;
      const v = (y / (size - 1)) * 2 - 1;
      const r = Math.hypot(u * 0.85, v * 1.15);
      const radial = Math.max(0, 1 - r);
      const wisp =
        0.55 +
        0.25 * Math.sin(u * 3.8 + v * 1.9) +
        0.20 * Math.cos(u * 6.2 - v * 4.4);
      const alpha = Math.pow(radial, 2.2) * Math.max(0, Math.min(1, wisp));
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

function buildForegroundPadAndBollards(
  armorParts: THREE.BufferGeometry[],
  trimParts: THREE.BufferGeometry[],
  glowParts: THREE.BufferGeometry[],
): void {
  const flatRot = makeMatrix(0, -0.058, 0, -Math.PI * 0.5, 0, 0);
  const segmentCount = 12;
  const segArc = (Math.PI * 2) / segmentCount;
  const gapArc = 0.044;

  for (let i = 0; i < segmentCount; i += 1) {
    const a0 = i * segArc + gapArc * 0.5;
    const a1 = (i + 1) * segArc - gapArc * 0.5;
    armorParts.push(
      extrudeArcPlate(2.47, 2.83, a0, a1, 0.088, 0.015, 0.014, 5, flatRot),
    );
    if (i % 2 === 0) {
      armorParts.push(
        extrudeArcPlate(2.81, 2.91, a0 + 0.04, a1 - 0.04, 0.062, 0.011, 0.010, 4, makeMatrix(0, -0.072, 0, -Math.PI * 0.5, 0, 0)),
      );
    }
    const midA = (a0 + a1) * 0.5;
    glowParts.push(
      extrudeArcPlate(
        2.448,
        2.468,
        midA - segArc * 0.28,
        midA + segArc * 0.28,
        0.016,
        0.003,
        0.003,
        4,
        makeMatrix(0, -0.008, 0, -Math.PI * 0.5, 0, 0),
      ),
    );

    const seamAng = i * segArc;
    const seamMat = makeMatrix(Math.cos(seamAng) * 2.65, -0.044, Math.sin(seamAng) * 2.65, 0, -seamAng + Math.PI * 0.5, 0);
    trimParts.push(extrudePoly(makeChamferRect(0.036, 0.056, 0.008), 0.34, 0.004, 0.004, seamMat, 1));
  }

  const innerCollarPts: Array<[number, number]> = [
    [2.41, -0.085],
    [2.48, -0.085],
    [2.48, -0.032],
    [2.455, -0.016],
    [2.435, -0.016],
    [2.42, -0.032],
    [2.41, -0.085],
  ];
  trimParts.push(createLathePart(innerCollarPts, 48));

  const gradCount = 36;
  for (let i = 0; i < gradCount; i += 1) {
    const ang = (i / gradCount) * Math.PI * 2;
    const isMajor = i % 3 === 0;
    const r = isMajor ? 2.535 : 2.525;
    const m = makeMatrix(Math.cos(ang) * r, -0.002, Math.sin(ang) * r, Math.PI * 0.5, 0, -ang);
    const w = isMajor ? 0.105 : 0.052;
    const h = isMajor ? 0.022 : 0.011;
    trimParts.push(extrudePoly(makeChamferRect(w, h, h * 0.28), 0.012, 0.002, 0.002, m, 1));
  }

  const bollardCount = 6;
  const plinthPoly = makeRegularPoly(8, 0.122, Math.PI / 8);
  const finPoly0 = makeNotchedOctagon(0.106, 0.014);
  const finPoly1 = makeNotchedOctagon(0.098, 0.013);
  const finPoly2 = makeNotchedOctagon(0.090, 0.012);
  const capPoly = makeRegularPoly(8, 0.096, Math.PI / 8);
  const topTrimPoly = makeRegularPoly(8, 0.068, Math.PI / 8);

  const coreProfile: Array<[number, number]> = [
    [0.084, 0.025],
    [0.072, 0.055],
    [0.056, 0.145],
    [0.064, 0.158],
    [0.048, 0.165],
    [0.048, 0.228],
    [0.068, 0.236],
  ];
  const crystalProfile: Array<[number, number]> = [
    [0.004, 0.158],
    [0.036, 0.184],
    [0.042, 0.200],
    [0.034, 0.218],
    [0.004, 0.234],
  ];

  for (let i = 0; i < bollardCount; i += 1) {
    const ang = (i / bollardCount) * Math.PI * 2;
    const bx = Math.cos(ang) * 2.67;
    const bz = Math.sin(ang) * 2.67;
    const baseMat = makeMatrix(bx, -0.012, bz, 0, -ang + Math.PI * 0.5, 0);

    armorParts.push(
      extrudePoly(plinthPoly, 0.048, 0.012, 0.012, composeWithParent(baseMat, makeMatrix(0, 0.022, 0, -Math.PI * 0.5, 0, 0)), 1),
    );
    armorParts.push(createLathePart(coreProfile, 8, baseMat));

    const finSpecs: Array<{ poly: Array<[number, number]>; y: number }> = [
      { poly: finPoly0, y: 0.068 },
      { poly: finPoly1, y: 0.102 },
      { poly: finPoly2, y: 0.136 },
    ];
    for (const f of finSpecs) {
      armorParts.push(
        extrudePoly(f.poly, 0.012, 0.004, 0.004, composeWithParent(baseMat, makeMatrix(0, f.y, 0, -Math.PI * 0.5, 0, 0)), 1),
      );
      trimParts.push(
        extrudePoly(makeRegularPoly(8, 0.070, Math.PI / 8), 0.008, 0.002, 0.002, composeWithParent(baseMat, makeMatrix(0, f.y + 0.014, 0, -Math.PI * 0.5, 0, 0)), 1),
      );
    }

    for (let c = 0; c < 4; c += 1) {
      const ca = (c / 4) * Math.PI * 2 + Math.PI / 4;
      const pBot = new THREE.Vector3(Math.cos(ca) * 0.092, 0.040, Math.sin(ca) * 0.092);
      const pTop = new THREE.Vector3(Math.cos(ca) * 0.076, 0.242, Math.sin(ca) * 0.076);
      addStrut(trimParts, pBot, pTop, 0.0095, 5, baseMat);
    }

    armorParts.push(
      extrudePoly(capPoly, 0.026, 0.011, 0.011, composeWithParent(baseMat, makeMatrix(0, 0.256, 0, -Math.PI * 0.5, 0, 0)), 1),
    );
    trimParts.push(
      extrudePoly(topTrimPoly, 0.012, 0.004, 0.004, composeWithParent(baseMat, makeMatrix(0, 0.278, 0, -Math.PI * 0.5, 0, 0)), 1),
    );
    glowParts.push(createLathePart(crystalProfile, 8, baseMat));
  }
}

function buildOrbitalElevatorGantry(
  structParts: THREE.BufferGeometry[],
  detailParts: THREE.BufferGeometry[],
  windowParts: THREE.BufferGeometry[],
  beaconParts: THREE.BufferGeometry[],
  warnParts: THREE.BufferGeometry[],
): void {
  const towerRoot = makeMatrix(-7.45, -1.05, -12.8, 0.02, 0.28, -0.05);

  const yMin = -5.6;
  const yMax = 4.0;
  const halfSpanAt = (y: number): { wx: number; wz: number } => {
    const t = (y - yMin) / (yMax - yMin);
    return {
      wx: 1.02 - t * 0.34,
      wz: 0.56 - t * 0.16,
    };
  };

  const cornersAt = (y: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] => {
    const { wx, wz } = halfSpanAt(y);
    return [
      new THREE.Vector3(-wx, y, wz),
      new THREE.Vector3(wx, y, wz),
      new THREE.Vector3(wx * 0.85, y, -wz),
      new THREE.Vector3(-wx * 0.85, y, -wz),
    ];
  };

  const cBot = cornersAt(yMin);
  const cTop = cornersAt(yMax);
  for (let i = 0; i < 4; i += 1) {
    addStrut(structParts, cBot[i]!, cTop[i]!, i < 2 ? 0.115 : 0.082, 6, towerRoot);
  }

  const shroudPoly = makeChamferRect(0.38, 0.34, 0.08);
  const shroudSegments = 8;
  for (let s = 0; s < shroudSegments; s += 1) {
    const yMid = yMin + 0.55 + (s / shroudSegments) * (yMax - yMin - 0.85);
    const { wx, wz } = halfSpanAt(yMid);
    const segH = 0.82;
    const scale = 1.0 - (s / shroudSegments) * 0.24;
    for (const side of [-1, 1]) {
      const m = composeWithParent(
        towerRoot,
        makeMatrix(side * wx, yMid, wz, Math.PI * 0.5, 0, 0, scale, scale, 1),
      );
      structParts.push(extrudePoly(shroudPoly, segH, 0.025, 0.024, m, 1));
      const ribM = composeWithParent(
        towerRoot,
        makeMatrix(side * wx, yMid + segH * 0.48, wz, Math.PI * 0.5, 0, 0, scale * 1.12, scale * 1.12, 1),
      );
      detailParts.push(extrudePoly(shroudPoly, 0.075, 0.016, 0.015, ribM, 1));
    }
  }

  const bays = 7;
  for (let b = 0; b < bays; b += 1) {
    const y0 = yMin + 0.35 + (b / bays) * (yMax - yMin - 0.55);
    const y1 = yMin + 0.35 + ((b + 1) / bays) * (yMax - yMin - 0.55);
    const p0 = cornersAt(y0);
    const p1 = cornersAt(y1);

    for (let f = 0; f < 4; f += 1) {
      const n = (f + 1) % 4;
      addStrut(detailParts, p0[f]!, p0[n]!, 0.042, 5, towerRoot);
      if (b === bays - 1) {
        addStrut(detailParts, p1[f]!, p1[n]!, 0.044, 5, towerRoot);
      }
      const midTop = new THREE.Vector3().addVectors(p1[f]!, p1[n]!).multiplyScalar(0.5);
      const midBot = new THREE.Vector3().addVectors(p0[f]!, p0[n]!).multiplyScalar(0.5);
      if (b % 2 === 0) {
        addStrut(detailParts, p0[f]!, midTop, 0.030, 5, towerRoot);
        addStrut(detailParts, p0[n]!, midTop, 0.030, 5, towerRoot);
      } else {
        addStrut(detailParts, p1[f]!, midBot, 0.030, 5, towerRoot);
        addStrut(detailParts, p1[n]!, midBot, 0.030, 5, towerRoot);
      }
    }
  }

  for (let w = 0; w < 9; w += 1) {
    const wy = -3.4 + w * 0.78;
    const { wz } = halfSpanAt(wy);
    addMicroWindow(
      windowParts,
      0.065,
      0.22,
      0.03,
      composeWithParent(towerRoot, makeMatrix(0, wy, wz + 0.04, 0, 0, 0)),
    );
  }

  const decks: Array<{ y: number; reachRight: number; podW: number; winCount: number }> = [
    { y: -1.15, reachRight: 2.35, podW: 1.42, winCount: 5 },
    { y: 1.05, reachRight: 1.98, podW: 1.24, winCount: 4 },
    { y: 2.95, reachRight: 1.68, podW: 1.08, winCount: 4 },
  ];

  for (const d of decks) {
    const { wx, wz } = halfSpanAt(d.y);
    const deckLeft = -wx - 0.55;
    const deckRight = d.reachRight;
    const deckW = deckRight - deckLeft;
    const deckCenterX = (deckLeft + deckRight) * 0.5;
    const deckPoly: Array<[number, number]> = [
      [-deckW * 0.5, -0.58],
      [deckW * 0.5 - 0.24, -0.58],
      [deckW * 0.5, -0.26],
      [deckW * 0.5, 0.34],
      [deckW * 0.5 - 0.26, 0.62],
      [-deckW * 0.5 + 0.14, 0.62],
      [-deckW * 0.5, 0.30],
    ];
    structParts.push(
      extrudePoly(
        deckPoly,
        0.16,
        0.028,
        0.028,
        composeWithParent(towerRoot, makeMatrix(deckCenterX, d.y, 0.12, -Math.PI * 0.5, 0, 0)),
        1,
      ),
    );

    const anchorL = new THREE.Vector3(wx, d.y - 0.92, wz * 0.8);
    const anchorB = new THREE.Vector3(wx * 0.85, d.y - 0.92, -wz * 0.6);
    addStrut(detailParts, anchorL, new THREE.Vector3(deckRight - 0.25, d.y - 0.06, 0.38), 0.042, 6, towerRoot);
    addStrut(detailParts, anchorB, new THREE.Vector3(deckRight - 0.25, d.y - 0.06, -0.28), 0.040, 6, towerRoot);
    addStrut(detailParts, new THREE.Vector3(wx, d.y - 0.55, 0.15), new THREE.Vector3(deckRight * 0.65, d.y - 0.06, 0.15), 0.036, 5, towerRoot);

    const podX = deckRight - d.podW * 0.58;
    const podPoly: Array<[number, number]> = [
      [-d.podW * 0.5, -0.22],
      [d.podW * 0.5, -0.22],
      [d.podW * 0.42, 0.24],
      [-d.podW * 0.44, 0.24],
    ];
    structParts.push(
      extrudePoly(
        podPoly,
        0.64,
        0.028,
        0.026,
        composeWithParent(towerRoot, makeMatrix(podX, d.y + 0.32, 0.18, 0, 0, 0)),
        1,
      ),
    );
    detailParts.push(
      extrudePoly(
        makeChamferRect(d.podW * 0.82, 0.07, 0.02),
        0.54,
        0.015,
        0.015,
        composeWithParent(towerRoot, makeMatrix(podX, d.y + 0.58, 0.18, 0, 0, 0)),
        1,
      ),
    );

    for (let w = 0; w < d.winCount; w += 1) {
      const frac = d.winCount > 1 ? w / (d.winCount - 1) - 0.5 : 0;
      addMicroWindow(
        windowParts,
        0.13,
        0.065,
        0.03,
        composeWithParent(towerRoot, makeMatrix(podX + frac * (d.podW * 0.66), d.y + 0.34, 0.53, 0, 0, 0)),
      );
    }
    beaconParts.push(
      extrudePoly(
        makeChamferRect(0.28, 0.032, 0.008),
        0.04,
        0.005,
        0.005,
        composeWithParent(towerRoot, makeMatrix(deckRight - 0.18, d.y - 0.02, 0.52, 0, 0, 0)),
        1,
      ),
    );
  }

  const gangY = 2.18;
  const gangStart = 0.72;
  const gangEnd = 3.68;
  const segs = 5;
  for (let s = 0; s < segs; s += 1) {
    const t0 = s / segs;
    const t1 = (s + 1) / segs;
    const sx = gangStart + (t0 + t1) * 0.5 * (gangEnd - gangStart);
    const segLen = (gangEnd - gangStart) / segs - 0.045;
    const rad = 0.255 - s * 0.016;
    const oct = makeRegularPoly(8, rad, Math.PI / 8);
    structParts.push(
      extrudePoly(oct, segLen, 0.018, 0.018, composeWithParent(towerRoot, makeMatrix(sx, gangY, 0.22, 0, Math.PI * 0.5, 0)), 1),
    );
    detailParts.push(
      extrudePoly(
        makeRegularPoly(8, rad + 0.032, Math.PI / 8),
        0.055,
        0.012,
        0.012,
        composeWithParent(towerRoot, makeMatrix(sx - segLen * 0.48, gangY, 0.22, 0, Math.PI * 0.5, 0)),
        1,
      ),
    );
    addMicroWindow(
      windowParts,
      0.16,
      0.055,
      0.03,
      composeWithParent(towerRoot, makeMatrix(sx, gangY + 0.03, 0.22 + rad + 0.015, 0, 0, 0)),
    );
  }
  addStrut(detailParts, new THREE.Vector3(0.75, gangY + 0.36, 0.22), new THREE.Vector3(gangEnd - 0.1, gangY + 0.32, 0.22), 0.034, 5, towerRoot);
  addStrut(detailParts, new THREE.Vector3(0.68, 3.85, 0.22), new THREE.Vector3(gangEnd - 0.25, gangY + 0.34, 0.22), 0.024, 5, towerRoot);
  addStrut(detailParts, new THREE.Vector3(0.68, 3.85, 0.22), new THREE.Vector3((gangStart + gangEnd) * 0.5, gangY + 0.34, 0.22), 0.022, 5, towerRoot);

  const collarPts: Array<[number, number]> = [
    [0.14, 0.0],
    [0.24, 0.04],
    [0.29, 0.16],
    [0.32, 0.22],
    [0.26, 0.26],
    [0.18, 0.24],
    [0.15, 0.10],
  ];
  detailParts.push(
    createLathePart(collarPts, 10, composeWithParent(towerRoot, makeMatrix(gangEnd, gangY, 0.22, 0, 0, -Math.PI * 0.5))),
  );
  beaconParts.push(
    createLathePart(
      [
        [0.19, 0.22],
        [0.24, 0.24],
        [0.24, 0.27],
        [0.19, 0.27],
      ],
      10,
      composeWithParent(towerRoot, makeMatrix(gangEnd, gangY, 0.22, 0, 0, -Math.PI * 0.5)),
    ),
  );
  warnParts.push(
    extrudePoly(makeRegularPoly(6, 0.055, 0), 0.05, 0.015, 0.015, composeWithParent(towerRoot, makeMatrix(gangEnd + 0.26, gangY + 0.22, 0.22)), 1),
  );

  const crownY = 4.05;
  structParts.push(
    extrudePoly(
      makeChamferRect(2.15, 0.42, 0.10),
      1.18,
      0.036,
      0.032,
      composeWithParent(towerRoot, makeMatrix(0, crownY, 0, 0, 0, 0)),
      1,
    ),
  );
  for (const sx of [-0.52, 0.52]) {
    const sign = sx > 0 ? 1 : -1;
    addPulleySheave(
      structParts,
      detailParts,
      0.56,
      composeWithParent(towerRoot, makeMatrix(sx, crownY + 0.55, 0.05, Math.PI * 0.5, 0, 0)),
    );
    addStrut(
      detailParts,
      new THREE.Vector3(sx + sign * 0.48, crownY + 0.55, 0.05),
      new THREE.Vector3(sx + sign * 0.48, crownY + 6.2, 0.05),
      0.017,
      5,
      towerRoot,
    );
    addStrut(
      detailParts,
      new THREE.Vector3(sx - sign * 0.46, crownY + 0.55, 0.05),
      new THREE.Vector3(sign * 0.18, yMin + 0.35, 0.05),
      0.015,
      5,
      towerRoot,
    );
    addStrut(
      structParts,
      new THREE.Vector3(sx - 0.14, crownY + 0.12, 0.32),
      new THREE.Vector3(sx - 0.14, crownY + 0.72, 0.14),
      0.042,
      5,
      towerRoot,
    );
    addStrut(
      structParts,
      new THREE.Vector3(sx + 0.14, crownY + 0.12, -0.22),
      new THREE.Vector3(sx + 0.14, crownY + 0.72, -0.06),
      0.042,
      5,
      towerRoot,
    );
  }
  structParts.push(
    extrudePoly(
      makeChamferRect(0.68, 0.88, 0.14),
      0.56,
      0.026,
      0.026,
      composeWithParent(towerRoot, makeMatrix(0, 0.08, 0.06)),
      1,
    ),
  );
  detailParts.push(
    extrudePoly(
      makeChamferRect(0.76, 0.12, 0.03),
      0.62,
      0.014,
      0.014,
      composeWithParent(towerRoot, makeMatrix(0, 0.48, 0.06)),
      1,
    ),
  );
  detailParts.push(
    extrudePoly(
      makeChamferRect(0.76, 0.12, 0.03),
      0.62,
      0.014,
      0.014,
      composeWithParent(towerRoot, makeMatrix(0, -0.32, 0.06)),
      1,
    ),
  );
  for (let cw = 0; cw < 3; cw += 1) {
    addMicroWindow(
      windowParts,
      0.11,
      0.09,
      0.03,
      composeWithParent(towerRoot, makeMatrix(-0.18 + cw * 0.18, 0.10, 0.37)),
    );
  }
  beaconParts.push(
    extrudePoly(
      makeChamferRect(1.25, 0.045, 0.01),
      0.04,
      0.008,
      0.008,
      composeWithParent(towerRoot, makeMatrix(0, crownY + 0.06, 0.62)),
      1,
    ),
  );

  addStrut(structParts, new THREE.Vector3(-0.78, 3.38, 0.25), new THREE.Vector3(-1.55, 3.62, 0.42), 0.065, 6, towerRoot);
  addParabolicDish(
    structParts,
    detailParts,
    0.66,
    0.26,
    composeWithParent(towerRoot, makeMatrix(-1.58, 3.68, 0.46, 0.35, 0.25, -0.62)),
  );

  const mastConfigs = [
    { x: -0.92, z: -0.18, h: 1.55, r: 0.055 },
    { x: -0.62, z: -0.35, h: 1.12, r: 0.040 },
    { x: 0.94, z: -0.15, h: 1.02, r: 0.042 },
  ];
  for (const mc of mastConfigs) {
    const mastPts: Array<[number, number]> = [
      [mc.r * 1.45, 0],
      [mc.r, mc.h * 0.22],
      [mc.r * 0.72, mc.h * 0.55],
      [mc.r * 0.40, mc.h * 0.82],
      [0.010, mc.h],
    ];
    const mastM = composeWithParent(towerRoot, makeMatrix(mc.x, crownY + 0.18, mc.z));
    detailParts.push(createLathePart(mastPts, 6, mastM));
    for (let v = 0; v < 2; v += 1) {
      const vy = mc.h * (0.48 + v * 0.24);
      const span = 0.26 - v * 0.08;
      addStrut(
        detailParts,
        new THREE.Vector3(mc.x - span, crownY + 0.18 + vy, mc.z),
        new THREE.Vector3(mc.x + span, crownY + 0.18 + vy, mc.z),
        0.014,
        4,
        towerRoot,
      );
    }
  }
  warnParts.push(
    extrudePoly(makeRegularPoly(6, 0.065, 0), 0.06, 0.018, 0.018, composeWithParent(towerRoot, makeMatrix(-0.92, crownY + 1.76, -0.18)), 1),
  );
  warnParts.push(
    extrudePoly(makeRegularPoly(6, 0.052, 0), 0.05, 0.014, 0.014, composeWithParent(towerRoot, makeMatrix(0.94, crownY + 1.22, -0.15)), 1),
  );
}

function buildDrydockAndMothership(
  structParts: THREE.BufferGeometry[],
  detailParts: THREE.BufferGeometry[],
  windowParts: THREE.BufferGeometry[],
  beaconParts: THREE.BufferGeometry[],
  warnParts: THREE.BufferGeometry[],
): void {
  const dockRoot = makeMatrix(7.15, 0.62, -14.2, 0.04, -0.34, 0.03);

  const ibeam = makeIbeamProfile(0.24, 0.28, 0.075, 0.065);
  for (const gz of [-0.92, -0.42]) {
    structParts.push(
      extrudePoly(ibeam, 6.65, 0.016, 0.016, composeWithParent(dockRoot, makeMatrix(0.15, 1.56, gz, 0, Math.PI * 0.5, 0)), 1),
    );
    structParts.push(
      extrudePoly(ibeam, 5.75, 0.014, 0.014, composeWithParent(dockRoot, makeMatrix(0.32, -1.26, gz, 0, Math.PI * 0.5, 0)), 1),
    );
  }

  const trussBays = 8;
  for (let b = 0; b < trussBays; b += 1) {
    const x0 = -3.0 + (b / trussBays) * 6.2;
    const x1 = -3.0 + ((b + 1) / trussBays) * 6.2;
    const xm = (x0 + x1) * 0.5;
    addStrut(detailParts, new THREE.Vector3(x0, 1.56, -0.92), new THREE.Vector3(xm, 1.56, -0.42), 0.026, 5, dockRoot);
    addStrut(detailParts, new THREE.Vector3(x1, 1.56, -0.92), new THREE.Vector3(xm, 1.56, -0.42), 0.026, 5, dockRoot);
    if (b < trussBays - 1) {
      addStrut(detailParts, new THREE.Vector3(x0 + 0.3, -1.26, -0.92), new THREE.Vector3(xm + 0.3, -1.26, -0.42), 0.024, 5, dockRoot);
      addStrut(detailParts, new THREE.Vector3(x1 + 0.3, -1.26, -0.92), new THREE.Vector3(xm + 0.3, -1.26, -0.42), 0.024, 5, dockRoot);
    }
  }

  const pylonXs = [-2.25, 0.15, 2.55];
  const pylonProfile = makeChamferRect(0.34, 0.48, 0.07);
  for (const px of pylonXs) {
    structParts.push(
      extrudePoly(pylonProfile, 3.22, 0.025, 0.025, composeWithParent(dockRoot, makeMatrix(px, 0.15, -0.86, Math.PI * 0.5, 0, 0)), 1),
    );
    addStrut(detailParts, new THREE.Vector3(px - 0.18, -1.26, -0.42), new THREE.Vector3(px + 0.18, 0.15, -0.92), 0.030, 5, dockRoot);
    addStrut(detailParts, new THREE.Vector3(px + 0.18, 0.15, -0.92), new THREE.Vector3(px - 0.18, 1.56, -0.42), 0.030, 5, dockRoot);
    addMicroWindow(
      windowParts,
      0.16,
      0.06,
      0.03,
      composeWithParent(dockRoot, makeMatrix(px, 1.58, -0.27)),
    );
  }

  const upperClawPoly: Array<[number, number]> = [
    [-0.12, 0.24],
    [0.14, 0.24],
    [0.24, 0.04],
    [0.64, -0.18],
    [0.72, -0.44],
    [0.54, -0.54],
    [0.44, -0.34],
    [0.12, -0.18],
    [-0.12, -0.02],
  ];
  const lowerClawPoly: Array<[number, number]> = upperClawPoly.map(([x, y]) => [x, -y]);

  const clawXs = [-1.85, -0.48, 0.88, 2.08];
  for (const cx of clawXs) {
    structParts.push(
      extrudePoly(
        upperClawPoly,
        0.18,
        0.022,
        0.022,
        composeWithParent(dockRoot, makeMatrix(cx, 1.44, -0.34, 0, -Math.PI * 0.5, 0)),
        1,
      ),
    );
    structParts.push(
      extrudePoly(
        lowerClawPoly,
        0.18,
        0.022,
        0.022,
        composeWithParent(dockRoot, makeMatrix(cx, -1.24, -0.34, 0, -Math.PI * 0.5, 0)),
        1,
      ),
    );
    beaconParts.push(
      extrudePoly(
        makeChamferRect(0.11, 0.045, 0.01),
        0.04,
        0.006,
        0.006,
        composeWithParent(dockRoot, makeMatrix(cx, 0.94, 0.26)),
        1,
      ),
    );
    beaconParts.push(
      extrudePoly(
        makeChamferRect(0.11, 0.045, 0.01),
        0.04,
        0.006,
        0.006,
        composeWithParent(dockRoot, makeMatrix(cx, -0.74, 0.26)),
        1,
      ),
    );
  }

  for (const wingDir of [-1, 1]) {
    const boomY = wingDir > 0 ? 1.56 : -1.18;
    addStrut(
      structParts,
      new THREE.Vector3(2.65, boomY, -0.78),
      new THREE.Vector3(4.58, boomY + wingDir * 0.36, -1.18),
      0.048,
      6,
      dockRoot,
    );
    for (let step = 0; step < 4; step += 1) {
      const px = 3.05 + step * 0.42;
      const py = boomY + wingDir * (0.08 + step * 0.09);
      const pz = -0.86 - step * 0.09;
      const panelH = 0.72 - step * 0.11;
      const panelPoly: Array<[number, number]> = [
        [-0.16, -panelH * 0.5],
        [0.16, -panelH * 0.44],
        [0.16, panelH * 0.44],
        [-0.16, panelH * 0.5],
      ];
      detailParts.push(
        extrudePoly(
          panelPoly,
          0.026,
          0.008,
          0.008,
          composeWithParent(dockRoot, makeMatrix(px, py + wingDir * (panelH * 0.48), pz, 0.22 * wingDir, -0.18, 0)),
          1,
        ),
      );
    }
  }
  warnParts.push(
    extrudePoly(makeRegularPoly(6, 0.06, 0), 0.05, 0.016, 0.016, composeWithParent(dockRoot, makeMatrix(3.45, 1.72, -0.42)), 1),
  );
  warnParts.push(
    extrudePoly(makeRegularPoly(6, 0.055, 0), 0.05, 0.015, 0.015, composeWithParent(dockRoot, makeMatrix(-3.12, 1.72, -0.42)), 1),
  );

  const shipRoot = composeWithParent(dockRoot, makeMatrix(-0.18, 0.14, 0.38, 0, 0, 0));

  const fuselagePts: Array<[number, number]> = [
    [0.06, -1.78],
    [0.34, -1.62],
    [0.42, -1.25],
    [0.42, -0.78],
    [0.48, -0.64],
    [0.48, 0.38],
    [0.43, 0.52],
    [0.43, 1.15],
    [0.52, 1.32],
    [0.52, 2.08],
    [0.46, 2.22],
    [0.12, 2.24],
  ];
  structParts.push(
    createLathePart(fuselagePts, 10, composeWithParent(shipRoot, makeMatrix(0, 0, 0, 0, 0, -Math.PI * 0.5))),
  );

  const prowMainPoly: Array<[number, number]> = [
    [-3.38, -0.04],
    [-2.78, -0.24],
    [-1.58, -0.34],
    [-1.58, 0.36],
    [-2.58, 0.28],
    [-3.18, 0.10],
  ];
  structParts.push(
    extrudePoly(prowMainPoly, 0.44, 0.065, 0.065, shipRoot, 1),
  );

  const prowGlacisPoly: Array<[number, number]> = [
    [-3.12, 0.10],
    [-2.35, 0.34],
    [-1.42, 0.44],
    [-1.42, 0.24],
    [-2.55, 0.16],
  ];
  detailParts.push(
    extrudePoly(prowGlacisPoly, 0.28, 0.036, 0.036, shipRoot, 1),
  );

  const prowKeelPoly: Array<[number, number]> = [
    [-3.16, -0.08],
    [-2.48, -0.34],
    [-1.48, -0.40],
    [-1.48, -0.20],
    [-2.56, -0.18],
  ];
  detailParts.push(
    extrudePoly(prowKeelPoly, 0.22, 0.030, 0.030, shipRoot, 1),
  );
  addStrut(detailParts, new THREE.Vector3(-3.32, 0.04, 0.11), new THREE.Vector3(-3.84, 0.05, 0.09), 0.014, 5, shipRoot);
  addStrut(detailParts, new THREE.Vector3(-3.32, 0.04, -0.11), new THREE.Vector3(-3.84, 0.05, -0.09), 0.014, 5, shipRoot);
  for (let rib = 0; rib < 4; rib += 1) {
    const rx = -1.26 + rib * 0.26;
    detailParts.push(
      extrudePoly(
        makeChamferRect(0.11, 0.14, 0.025),
        0.42,
        0.012,
        0.012,
        composeWithParent(shipRoot, makeMatrix(rx, 0.44, 0)),
        1,
      ),
    );
  }

  const collarXs = [-1.45, -0.68, 0.42, 1.26, 2.05];
  for (const rx of collarXs) {
    detailParts.push(
      extrudePoly(
        makeRegularPoly(10, 0.52, Math.PI / 10),
        0.11,
        0.022,
        0.020,
        composeWithParent(shipRoot, makeMatrix(rx, 0, 0, 0, Math.PI * 0.5, 0)),
        1,
      ),
    );
  }

  for (const side of [-1, 1]) {
    const flankPoly: Array<[number, number]> = [
      [-1.35, -0.18],
      [1.82, -0.18],
      [1.98, 0.08],
      [1.55, 0.24],
      [-1.18, 0.24],
    ];
    structParts.push(
      extrudePoly(
        flankPoly,
        0.11,
        0.028,
        0.026,
        composeWithParent(shipRoot, makeMatrix(0, 0.04, side * 0.48, 0, 0, 0)),
        1,
      ),
    );
  }

  const bridgeTier0: Array<[number, number]> = [
    [-0.22, 0],
    [1.48, 0],
    [1.36, 0.34],
    [0.02, 0.34],
  ];
  const bridgeTier1: Array<[number, number]> = [
    [0.14, 0],
    [1.26, 0],
    [1.14, 0.28],
    [0.32, 0.28],
  ];
  const bridgeTier2: Array<[number, number]> = [
    [0.42, 0],
    [1.06, 0],
    [0.98, 0.22],
    [0.54, 0.22],
  ];
  structParts.push(extrudePoly(bridgeTier0, 0.52, 0.032, 0.030, composeWithParent(shipRoot, makeMatrix(0, 0.44, 0)), 1));
  detailParts.push(extrudePoly(bridgeTier1, 0.38, 0.026, 0.024, composeWithParent(shipRoot, makeMatrix(0, 0.78, 0)), 1));
  structParts.push(extrudePoly(bridgeTier2, 0.26, 0.020, 0.020, composeWithParent(shipRoot, makeMatrix(0, 1.06, 0)), 1));

  detailParts.push(
    extrudePoly(
      makeChamferRect(0.28, 0.10, 0.025),
      0.86,
      0.016,
      0.016,
      composeWithParent(shipRoot, makeMatrix(0.76, 1.12, 0)),
      1,
    ),
  );

  const domePts: Array<[number, number]> = [
    [0.15, 0.0],
    [0.16, 0.06],
    [0.13, 0.13],
    [0.07, 0.18],
    [0.01, 0.20],
  ];
  detailParts.push(createLathePart(domePts, 10, composeWithParent(shipRoot, makeMatrix(0.74, 1.28, 0))));
  addParabolicDish(
    structParts,
    detailParts,
    0.20,
    0.08,
    composeWithParent(shipRoot, makeMatrix(0.24, 1.06, 0.12, 0.25, -0.35, 0.52)),
  );
  addStrut(detailParts, new THREE.Vector3(0.95, 1.28, 0), new THREE.Vector3(1.06, 1.72, 0), 0.018, 5, shipRoot);

  const cargoPoly = makeRegularPoly(6, 0.22, Math.PI / 6);
  const cargoXs = [-1.05, -0.15, 0.75];
  for (const cx of cargoXs) {
    for (const cz of [-0.30, 0.30]) {
      structParts.push(
        extrudePoly(
          cargoPoly,
          0.66,
          0.028,
          0.026,
          composeWithParent(shipRoot, makeMatrix(cx, -0.48, cz, 0, Math.PI * 0.5, 0)),
          1,
        ),
      );
      detailParts.push(
        extrudePoly(
          makeRegularPoly(6, 0.245, Math.PI / 6),
          0.07,
          0.010,
          0.010,
          composeWithParent(shipRoot, makeMatrix(cx, -0.48, cz, 0, Math.PI * 0.5, 0)),
          1,
        ),
      );
    }
  }
  detailParts.push(
    extrudePoly(makeChamferRect(2.75, 0.14, 0.03), 0.24, 0.016, 0.016, composeWithParent(shipRoot, makeMatrix(-0.15, -0.46, 0)), 1),
  );

  const radFinPoly: Array<[number, number]> = [
    [-0.14, 0],
    [0.14, 0],
    [0.09, 0.62],
    [-0.08, 0.68],
  ];
  for (const side of [-1, 1]) {
    addStrut(
      structParts,
      new THREE.Vector3(0.82, 0.02, side * 0.56),
      new THREE.Vector3(2.14, 0.02, side * 0.56),
      0.045,
      6,
      shipRoot,
    );
    for (let f = 0; f < 5; f += 1) {
      const fx = 0.96 + f * 0.28;
      detailParts.push(
        extrudePoly(
          radFinPoly,
          0.024,
          0.008,
          0.008,
          composeWithParent(shipRoot, makeMatrix(fx, 0.04, side * 0.58, side * 1.12, 0, -0.18)),
          1,
        ),
      );
    }
  }

  structParts.push(
    extrudePoly(
      makeRegularPoly(8, 0.58, Math.PI / 8),
      0.16,
      0.030,
      0.028,
      composeWithParent(shipRoot, makeMatrix(2.26, 0, 0, 0, Math.PI * 0.5, 0)),
      1,
    ),
  );

  const nozzlePts: Array<[number, number]> = [
    [0.10, 0.0],
    [0.16, 0.08],
    [0.13, 0.18],
    [0.19, 0.34],
    [0.24, 0.54],
    [0.25, 0.62],
    [0.21, 0.62],
    [0.17, 0.42],
    [0.11, 0.20],
  ];
  const plasmaRingPts: Array<[number, number]> = [
    [0.11, 0.46],
    [0.17, 0.56],
    [0.17, 0.60],
    [0.11, 0.54],
  ];
  const quadOffsets: Array<[number, number]> = [
    [-0.24, 0.23],
    [0.24, 0.23],
    [-0.24, -0.23],
    [0.24, -0.23],
  ];
  for (const [oy, oz] of quadOffsets) {
    const nm = composeWithParent(shipRoot, makeMatrix(2.30, oy, oz, 0, 0, -Math.PI * 0.5));
    detailParts.push(createLathePart(nozzlePts, 12, nm));
    beaconParts.push(createLathePart(plasmaRingPts, 10, nm));
  }

  for (let w = 0; w < 10; w += 1) {
    const wx = -2.25 + w * 0.39;
    addMicroWindow(windowParts, 0.11, 0.045, 0.025, composeWithParent(shipRoot, makeMatrix(wx, 0.09, 0.56)));
    if (w % 2 === 0) {
      addMicroWindow(windowParts, 0.09, 0.038, 0.025, composeWithParent(shipRoot, makeMatrix(wx + 0.12, -0.04, 0.55)));
    }
  }
  for (let b = 0; b < 5; b += 1) {
    addMicroWindow(windowParts, 0.14, 0.052, 0.025, composeWithParent(shipRoot, makeMatrix(0.18 + b * 0.24, 0.62, 0.29)));
  }
  for (let b = 0; b < 4; b += 1) {
    addMicroWindow(windowParts, 0.11, 0.044, 0.025, composeWithParent(shipRoot, makeMatrix(0.42 + b * 0.18, 0.92, 0.21)));
  }
  addMicroWindow(windowParts, 0.34, 0.048, 0.025, composeWithParent(shipRoot, makeMatrix(0.74, 1.15, 0.15)));

  warnParts.push(
    extrudePoly(makeRegularPoly(6, 0.048, 0), 0.045, 0.012, 0.012, composeWithParent(shipRoot, makeMatrix(-3.36, 0.06, 0)), 1),
  );
  warnParts.push(
    extrudePoly(makeRegularPoly(6, 0.045, 0), 0.045, 0.012, 0.012, composeWithParent(shipRoot, makeMatrix(1.06, 1.74, 0)), 1),
  );
}

function buildSculptedEscortFrigate(): { hull: THREE.BufferGeometry; trail: THREE.BufferGeometry } {
  const hullParts: THREE.BufferGeometry[] = [];
  const noseBodyPts: Array<[number, number]> = [
    [0.005, 0.44],
    [0.042, 0.24],
    [0.068, 0.04],
    [0.074, -0.16],
    [0.058, -0.34],
    [0.032, -0.38],
  ];
  hullParts.push(createLathePart(noseBodyPts, 8, makeMatrix(0, 0, 0, Math.PI * 0.5, 0, 0)));

  const wingPoly: Array<[number, number]> = [
    [-0.04, 0.14],
    [0.34, -0.20],
    [0.30, -0.30],
    [-0.04, -0.22],
  ];
  const mirrorWingPoly: Array<[number, number]> = wingPoly.map(([x, y]) => [-x, y]);
  hullParts.push(extrudePoly(wingPoly, 0.016, 0.006, 0.006, makeMatrix(0.03, -0.01, 0, Math.PI * 0.5, 0, 0), 1));
  hullParts.push(extrudePoly(mirrorWingPoly, 0.016, 0.006, 0.006, makeMatrix(-0.03, -0.01, 0, Math.PI * 0.5, 0, 0), 1));

  const spinePoly: Array<[number, number]> = [
    [-0.26, 0.02],
    [0.14, 0.02],
    [0.04, 0.11],
    [-0.18, 0.12],
  ];
  hullParts.push(extrudePoly(spinePoly, 0.032, 0.008, 0.008, makeMatrix(0, 0.03, 0, 0, Math.PI * 0.5, 0), 1));

  const nacellePts: Array<[number, number]> = [
    [0.016, 0.06],
    [0.028, 0.0],
    [0.024, -0.12],
    [0.018, -0.16],
  ];
  for (const sx of [-0.085, 0.085]) {
    hullParts.push(createLathePart(nacellePts, 6, makeMatrix(sx, -0.01, -0.24, Math.PI * 0.5, 0, 0)));
  }

  const trailParts: THREE.BufferGeometry[] = [];
  const plumePts: Array<[number, number]> = [
    [0.020, 0.0],
    [0.014, -0.22],
    [0.003, -0.56],
  ];
  for (const sx of [-0.085, 0.085]) {
    trailParts.push(createLathePart(plumePts, 6, makeMatrix(sx, -0.01, -0.38, Math.PI * 0.5, 0, 0)));
  }

  return {
    hull: mergeSafe(hullParts),
    trail: mergeSafe(trailParts),
  };
}

export function buildLobbyCinemaLayers(
  scene: THREE.Scene,
  _materials: PbrMaterialLibrary,
  bloomTargets: THREE.Object3D[],
): LobbyCinemaLayersHandle {
  const root = new THREE.Group();
  root.name = 'lobby_cinema_layers_root';
  scene.add(root);

  const balancedGroup = new THREE.Group();
  balancedGroup.name = 'lobby_balanced_layer';
  root.add(balancedGroup);

  const cinemaGroup = new THREE.Group();
  cinemaGroup.name = 'lobby_cinema_layer';
  root.add(cinemaGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texs.push(t);
    return t;
  };

  let currentPreset: GraphicsQualityPreset = 'cinema';
  let currentTheme: ArenaThemeId = 'orbital_elevator_port';
  let dimFactor = 1;
  const pal0 = THEME_PALETTES[currentTheme];

  const fgArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x1b2332),
      roughness: 0.48,
      metalness: 0.66,
      envMapIntensity: 0.58,
    }),
  );
  const fgTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x7c7260),
      roughness: 0.38,
      metalness: 0.78,
      envMapIntensity: 0.68,
    }),
  );
  const fgMicroGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal0.beaconHex),
      transparent: true,
      opacity: 0.44,
    }),
  );

  const midStructureMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal0.structureHex),
      roughness: 0.72,
      metalness: 0.40,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 0.34,
    }),
  );
  const midDetailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal0.detailHex),
      roughness: 0.52,
      metalness: 0.58,
      transparent: true,
      opacity: 0.76,
      envMapIntensity: 0.46,
    }),
  );
  const midWarmWindowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal0.windowHex),
      transparent: true,
      opacity: 0.62,
    }),
  );
  const midBeaconMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal0.beaconHex),
      transparent: true,
      opacity: 0.58,
    }),
  );
  const navWarnRedMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xd96b70),
      transparent: true,
      opacity: 0.65,
    }),
  );

  const fgArmorParts: THREE.BufferGeometry[] = [];
  const fgTrimParts: THREE.BufferGeometry[] = [];
  const fgGlowParts: THREE.BufferGeometry[] = [];
  buildForegroundPadAndBollards(fgArmorParts, fgTrimParts, fgGlowParts);

  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(fgArmorParts)), fgArmorMat));
  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(fgTrimParts)), fgTrimMat));
  const fgGlowMesh = new THREE.Mesh(trackGeo(mergeSafe(fgGlowParts)), fgMicroGlowMat);
  balancedGroup.add(fgGlowMesh);

  const midStructParts: THREE.BufferGeometry[] = [];
  const midDetailParts: THREE.BufferGeometry[] = [];
  const midWindowParts: THREE.BufferGeometry[] = [];
  const midBeaconParts: THREE.BufferGeometry[] = [];
  const midWarnParts: THREE.BufferGeometry[] = [];

  buildOrbitalElevatorGantry(midStructParts, midDetailParts, midWindowParts, midBeaconParts, midWarnParts);
  buildDrydockAndMothership(midStructParts, midDetailParts, midWindowParts, midBeaconParts, midWarnParts);

  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(midStructParts)), midStructureMat));
  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(midDetailParts)), midDetailMat));
  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(midWindowParts)), midWarmWindowMat));
  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(midBeaconParts)), midBeaconMat));
  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(midWarnParts)), navWarnRedMat));

  const planetUniforms = {
    uLitColor: { value: new THREE.Color(pal0.planetLitHex) },
    uDarkColor: { value: new THREE.Color(pal0.planetDarkHex) },
    uCloudColor: { value: new THREE.Color(pal0.planetCloudHex) },
    uRimColor: { value: new THREE.Color(pal0.planetRimHex) },
    uOpacity: { value: 0.76 },
    uTime: { value: 0 },
  };
  const planetMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: planetUniforms,
      vertexShader: `
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uLitColor;
        uniform vec3 uDarkColor;
        uniform vec3 uCloudColor;
        uniform vec3 uRimColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;

        float hash31(vec3 p) {
          p = fract(p * 0.3183099 + 0.13);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float vnoise(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
          float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
          float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
          float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
          float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
          float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
          float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
          float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
          float nx00 = mix(n000, n100, f.x);
          float nx10 = mix(n010, n110, f.x);
          float nx01 = mix(n001, n101, f.x);
          float nx11 = mix(n011, n111, f.x);
          return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
        }

        float fbm4(vec3 p) {
          float sum = 0.0;
          float amp = 0.5;
          sum += amp * vnoise(p); p = p * 2.04 + vec3(1.7, 3.1, 2.3); amp *= 0.5;
          sum += amp * vnoise(p); p = p * 2.02 + vec3(2.9, 1.3, 4.1); amp *= 0.5;
          sum += amp * vnoise(p); p = p * 2.05 + vec3(3.7, 2.5, 1.9); amp *= 0.5;
          sum += amp * vnoise(p);
          return sum;
        }

        void main() {
          vec3 N = normalize(vNormalView);
          vec3 V = normalize(vViewDir);
          vec3 L = normalize(vec3(-0.64, 0.54, 0.54));
          vec3 sp = normalize(vLocalPos);

          float crust = fbm4(sp * 3.6 + vec3(1.2, -0.8, 2.4));
          float ridge = fbm4(sp * 7.2 + vec3(4.2, 2.1, -1.7));
          float polarIce = smoothstep(0.60, 0.90, abs(sp.y) + (crust - 0.5) * 0.24);

          vec3 drift = vec3(uTime * 0.010, 0.0, -uTime * 0.007);
          vec3 cloudCoord = vec3(sp.x * 2.4, sp.y * 4.4, sp.z * 2.4);
          vec3 warp = vec3(
            fbm4(cloudCoord + drift),
            fbm4(cloudCoord * 1.18 + vec3(4.3, 1.9, 2.7) - drift * 0.5),
            fbm4(cloudCoord * 0.94 + vec3(1.6, 5.1, 3.3))
          );
          float swirl = fbm4(cloudCoord + 1.9 * warp + vec3(sin(sp.y * 8.5) * 0.42, 0.0, 0.0));
          float jetBands = 0.5 + 0.5 * sin(sp.y * 14.5 + warp.x * 3.4 + swirl * 2.2);
          float cloudMask = smoothstep(0.36, 0.78, swirl * 0.68 + jetBands * 0.32);

          vec3 terrainAlbedo = mix(uDarkColor * 1.32, uLitColor, smoothstep(0.28, 0.74, crust * 0.72 + ridge * 0.28));
          terrainAlbedo = mix(terrainAlbedo, mix(uLitColor, uCloudColor, 0.65), polarIce * 0.58);
          vec3 surfaceAlbedo = mix(terrainAlbedo, uCloudColor * (0.86 + 0.20 * swirl), cloudMask * 0.72);

          float rawNdl = dot(N, L);
          float lit = smoothstep(-0.20, 0.68, rawNdl + (swirl - 0.5) * 0.06);
          float twilight = exp(-pow((rawNdl - 0.03) * 4.5, 2.0));
          vec3 shaded = mix(uDarkColor * 0.88, surfaceAlbedo, lit);
          shaded += uRimColor * twilight * 0.14;

          float ndv = max(dot(N, V), 0.0);
          float rayleigh = pow(1.0 - ndv, 3.1);
          vec3 col = mix(shaded, uRimColor * 1.12, rayleigh * (0.28 + 0.64 * lit));
          float edgeSoft = smoothstep(0.0, 0.15, ndv);
          gl_FragColor = vec4(col, uOpacity * edgeSoft);
        }
      `,
    }),
  );

  const planetGroup = new THREE.Group();
  planetGroup.position.set(11.6, 6.4, -34.0);
  const planetMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(7.4, 52, 36)), planetMat);
  planetGroup.add(planetMesh);

  const hairlineRingUniforms = {
    uColor: { value: new THREE.Color(pal0.hairlineRingHex) },
    uOpacity: { value: 0.15 },
    uTime: { value: 0 },
  };
  const hairlineRingMat = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: hairlineRingUniforms,
      vertexShader: `
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec3 vLocalPos;
        void main() {
          float r = length(vLocalPos.xy);
          float t = clamp((r - 9.0) / 2.5, 0.0, 1.0);
          float innerBand = smoothstep(0.05, 0.11, t) * (1.0 - smoothstep(0.26, 0.34, t));
          float outerThread = smoothstep(0.68, 0.72, t) * (1.0 - smoothstep(0.77, 0.82, t));
          float ringlets = 0.65 + 0.35 * sin(t * 110.0) * cos(t * 42.0);
          float ang = atan(vLocalPos.y, vLocalPos.x);
          float shimmer = 0.86 + 0.14 * sin(ang * 5.0 + uTime * 0.12);
          float shadow = smoothstep(-0.35, 0.45, dot(normalize(vLocalPos.xy), normalize(vec2(-0.68, 0.62))));
          float density = (innerBand * ringlets + outerThread * 0.85) * shimmer * mix(0.28, 1.0, shadow);
          gl_FragColor = vec4(uColor, clamp(density * uOpacity, 0.0, 0.15));
        }
      `,
    }),
  );
  const hairlineRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(9.0, 11.5, 96, 1)), hairlineRingMat);
  hairlineRing.rotation.set(Math.PI * 0.43, -0.18, 0.24);
  planetGroup.add(hairlineRing);
  cinemaGroup.add(planetGroup);

  const mistTex = trackTex(createSoftMistTexture());
  const mistMatNear = trackMat(
    new THREE.MeshBasicMaterial({
      map: mistTex,
      color: new THREE.Color(pal0.mistHex),
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  const mistMatFar = trackMat(
    new THREE.MeshBasicMaterial({
      map: mistTex,
      color: new THREE.Color(pal0.mistHex),
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    }),
  );
  const mistPlanes: Array<{ mesh: THREE.Mesh; baseX: number; speed: number; span: number }> = [];
  const mistConfigs = [
    { x: -6.5, y: -1.4, z: -15.5, w: 22, h: 7.5, mat: mistMatNear, speed: 0.18 },
    { x: 6.2, y: -0.6, z: -19.5, w: 26, h: 9.0, mat: mistMatFar, speed: -0.13 },
    { x: 0.5, y: 2.0, z: -24.5, w: 30, h: 10.5, mat: mistMatFar, speed: 0.09 },
  ];
  for (const mc of mistConfigs) {
    const mesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(mc.w, mc.h)), mc.mat);
    mesh.position.set(mc.x, mc.y, mc.z);
    cinemaGroup.add(mesh);
    mistPlanes.push({ mesh, baseX: mc.x, speed: mc.speed, span: 5.5 });
  }

  const escortGeos = buildSculptedEscortFrigate();
  const cruiserGeo = trackGeo(escortGeos.hull);
  const cruiserTrailGeo = trackGeo(escortGeos.trail);
  const cruiserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal0.detailHex),
      roughness: 0.56,
      metalness: 0.54,
      transparent: true,
      opacity: 0.76,
    }),
  );
  const cruiserTrailMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal0.beaconHex),
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }),
  );
  const cruiserCount = 2;
  const cruiserInst = new THREE.InstancedMesh(cruiserGeo, cruiserMat, cruiserCount);
  const trailInst = new THREE.InstancedMesh(cruiserTrailGeo, cruiserTrailMat, cruiserCount);
  cruiserInst.frustumCulled = false;
  trailInst.frustumCulled = false;
  cinemaGroup.add(cruiserInst);
  cinemaGroup.add(trailInst);
  const cruiserOrbits = [
    { y: 2.45, z: -18.5, xSpan: 15.5, speed: 0.062, phase: 0.25, dir: 1 },
    { y: 3.65, z: -23.0, xSpan: 19.0, speed: 0.046, phase: 0.72, dir: -1 },
  ];

  const dustCount = 96;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    const a = (i * 2.399963) % (Math.PI * 2);
    const rad = 2.6 + ((i * 73) % 100) * 0.13;
    dustPos[i * 3] = Math.cos(a) * rad;
    dustPos[i * 3 + 1] = -0.4 + ((i * 37) % 100) * 0.082;
    dustPos[i * 3 + 2] = -2.2 - ((i * 53) % 100) * 0.21;
  }
  const dustGeo = trackGeo(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = trackMat(
    new THREE.PointsMaterial({
      color: new THREE.Color(pal0.dustHex),
      size: 0.042,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  cinemaGroup.add(dustPoints);

  const rimKeyLight = new THREE.DirectionalLight(pal0.rimLightHex, 0.58);
  rimKeyLight.position.set(-4.8, 5.2, -5.8);
  cinemaGroup.add(rimKeyLight);

  const warmBounceLight = new THREE.PointLight(pal0.warmBounceHex, 0.45, 7.5, 2.0);
  warmBounceLight.position.set(1.8, 0.45, 2.2);
  cinemaGroup.add(warmBounceLight);

  const tmpMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();
  const tmpScale = new THREE.Vector3(1, 1, 1);

  const syncVisibility = (): void => {
    const showBalanced = currentPreset === 'balanced' || currentPreset === 'cinema';
    const showCinema = currentPreset === 'cinema';
    balancedGroup.visible = showBalanced;
    cinemaGroup.visible = showCinema;
    rimKeyLight.intensity = showCinema ? 0.58 * dimFactor : 0;
    warmBounceLight.intensity = showCinema ? 0.45 * dimFactor : 0;
  };

  const applyThemeColors = (theme: ArenaThemeId): void => {
    const p = THEME_PALETTES[theme];
    midStructureMat.color.setHex(p.structureHex);
    midDetailMat.color.setHex(p.detailHex);
    midWarmWindowMat.color.setHex(p.windowHex);
    midBeaconMat.color.setHex(p.beaconHex);
    fgMicroGlowMat.color.setHex(p.beaconHex);
    planetUniforms.uLitColor.value.setHex(p.planetLitHex);
    planetUniforms.uDarkColor.value.setHex(p.planetDarkHex);
    planetUniforms.uCloudColor.value.setHex(p.planetCloudHex);
    planetUniforms.uRimColor.value.setHex(p.planetRimHex);
    hairlineRingUniforms.uColor.value.setHex(p.hairlineRingHex);
    mistMatNear.color.setHex(p.mistHex);
    mistMatFar.color.setHex(p.mistHex);
    cruiserMat.color.setHex(p.detailHex);
    cruiserTrailMat.color.setHex(p.beaconHex);
    dustMat.color.setHex(p.dustHex);
    rimKeyLight.color.setHex(p.rimLightHex);
    warmBounceLight.color.setHex(p.warmBounceHex);
  };

  syncVisibility();
  bloomTargets.push(fgGlowMesh);

  return {
    applyQualityPreset(preset: GraphicsQualityPreset): void {
      currentPreset = preset;
      syncVisibility();
    },

    setTheme(theme: ArenaThemeId): void {
      currentTheme = theme;
      applyThemeColors(theme);
    },

    setDimFactor(dim: number): void {
      dimFactor = Math.max(0.25, Math.min(1, dim));
      planetUniforms.uOpacity.value = 0.76 * dimFactor;
      hairlineRingUniforms.uOpacity.value = 0.15 * dimFactor;
      mistMatNear.opacity = 0.16 * dimFactor;
      mistMatFar.opacity = 0.11 * dimFactor;
      dustMat.opacity = 0.34 * dimFactor;
      syncVisibility();
    },

    update(_dt: number, elapsedSec: number): void {
      if (balancedGroup.visible) {
        navWarnRedMat.opacity = 0.36 + 0.34 * (0.5 + 0.5 * Math.sin(elapsedSec * 2.2));
      }
      if (!cinemaGroup.visible) return;

      planetUniforms.uTime.value = elapsedSec;
      hairlineRingUniforms.uTime.value = elapsedSec;
      planetMesh.rotation.y = elapsedSec * 0.012;

      for (const mp of mistPlanes) {
        mp.mesh.position.x = mp.baseX + Math.sin(elapsedSec * mp.speed) * mp.span;
      }

      for (let i = 0; i < cruiserCount; i += 1) {
        const orb = cruiserOrbits[i]!;
        const progress = ((elapsedSec * orb.speed + orb.phase) % 1) * 2 - 1;
        const x = progress * orb.xSpan * orb.dir;
        const y = orb.y + Math.sin(elapsedSec * 0.55 + i * 1.8) * 0.16;
        const yaw = orb.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        const bank = Math.sin(elapsedSec * 0.55 + i * 1.8) * 0.06;
        tmpQuat.setFromEuler(new THREE.Euler(0, yaw, bank));
        tmpPos.set(x, y, orb.z);
        tmpScale.setScalar(1.35);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        cruiserInst.setMatrixAt(i, tmpMat);
        trailInst.setMatrixAt(i, tmpMat);
      }
      cruiserInst.instanceMatrix.needsUpdate = true;
      trailInst.instanceMatrix.needsUpdate = true;

      dustPoints.rotation.y = elapsedSec * 0.012;
      dustPoints.position.y = Math.sin(elapsedSec * 0.45) * 0.14;
    },

    dispose(): void {
      const idx = bloomTargets.indexOf(fgGlowMesh);
      if (idx >= 0) bloomTargets.splice(idx, 1);
      scene.remove(root);
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}
