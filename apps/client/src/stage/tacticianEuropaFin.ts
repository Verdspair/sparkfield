import * as THREE from 'three';
import {
  createParametricLoftGeometry,
  createRibbonTendrilGeometry,
  createSatinChampagneMaterial,
  createSculptSssMaterial,
  createSculptedFinGeometry,
  mergeSculptGeometries,
  smoothSubdivideSculpt,
  type LoftRingSample,
  type TacticianSculptContext,
  type TacticianSculptResult,
} from './tacticianSculptUtils.js';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function flipGeometryWinding(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const idx = geo.getIndex();
  if (idx) {
    const arr = idx.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1]!;
      arr[i + 1] = arr[i + 2]!;
      arr[i + 2] = tmp;
    }
    idx.needsUpdate = true;
  } else {
    const attrNames = Object.keys(geo.attributes);
    for (const name of attrNames) {
      const attr = geo.getAttribute(name);
      const itemSize = attr.itemSize;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < attr.count; i += 3) {
        for (let k = 0; k < itemSize; k += 1) {
          const idx1 = (i + 1) * itemSize + k;
          const idx2 = (i + 2) * itemSize + k;
          const tmp = arr[idx1]!;
          arr[idx1] = arr[idx2]!;
          arr[idx2] = tmp;
        }
      }
      attr.needsUpdate = true;
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createOutwardLoft(
  rings: readonly LoftRingSample[],
  radialSegs: number,
  options?: {
    readonly capStart?: boolean;
    readonly capEnd?: boolean;
    readonly closedLoop?: boolean;
    readonly upHint?: THREE.Vector3;
  },
): THREE.BufferGeometry {
  const capStart = options?.capStart ?? true;
  const capEnd = options?.capEnd ?? true;
  const closedLoop = options?.closedLoop ?? false;
  const raw = createParametricLoftGeometry(rings, radialSegs, {
    capStart: false,
    capEnd: false,
    closedLoop,
    upHint: options?.upHint,
  });
  flipGeometryWinding(raw);

  if (closedLoop || (!capStart && !capEnd)) {
    raw.computeVertexNormals();
    return raw;
  }

  const posAttr = raw.getAttribute('position');
  const uvAttr = raw.getAttribute('uv');
  const idxAttr = raw.getIndex();
  const positions = Array.from(posAttr.array as Float32Array);
  const uvs = Array.from(uvAttr.array as Float32Array);
  const indices = idxAttr ? Array.from(idxAttr.array as Uint16Array | Uint32Array) : [];
  const ringStride = radialSegs + 1;
  const count = rings.length;

  if (capStart && rings[0]!.radiusX > 1e-4) {
    const cIdx = positions.length / 3;
    const startC = rings[0]!.center;
    positions.push(startC[0], startC[1], startC[2]);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j += 1) {
      indices.push(cIdx, j + 1, j);
    }
  }

  if (capEnd && rings[count - 1]!.radiusX > 1e-4) {
    const cIdx = positions.length / 3;
    const lastRow = (count - 1) * ringStride;
    const endC = rings[count - 1]!.center;
    positions.push(endC[0], endC[1], endC[2]);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegs; j += 1) {
      indices.push(cIdx, lastRow + j, lastRow + j + 1);
    }
  }

  raw.dispose();
  const capped = new THREE.BufferGeometry();
  capped.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  capped.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  capped.setIndex(indices);
  capped.computeVertexNormals();
  return capped;
}

function createOutwardFin(
  options: Parameters<typeof createSculptedFinGeometry>[0] & {
    readonly tipLiftY?: number;
    readonly trailScallop?: number;
    readonly extraCrescentSweep?: number;
  },
): THREE.BufferGeometry {
  const geo = flipGeometryWinding(createSculptedFinGeometry(options));
  const tipLift = options.tipLiftY ?? 0;
  const scallop = options.trailScallop ?? 0;
  const crescent = options.extraCrescentSweep ?? 0;
  if (tipLift !== 0 || scallop !== 0 || crescent !== 0) {
    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < pos.count; i += 1) {
      const s = uv.getX(i);
      const frac = uv.getY(i);
      const cParam = frac <= 0.5 ? frac * 2 : (1 - frac) * 2;
      let y = pos.getY(i);
      let z = pos.getZ(i);
      if (tipLift !== 0) {
        y += Math.pow(s, 2.2) * tipLift;
      }
      if (crescent !== 0) {
        z -= Math.pow(s, 2.4) * crescent;
      }
      if (scallop !== 0) {
        const edgeWeight = Math.pow(cParam, 1.8) * Math.sin(s * Math.PI);
        z += Math.sin(s * Math.PI * 3.0) * scallop * edgeWeight;
      }
      pos.setY(i, y);
      pos.setZ(i, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

interface WhaleSectionEval {
  readonly center: readonly [number, number, number];
  readonly radiusX: number;
  readonly radiusY: number;
  readonly pinchTop: number;
  readonly pinchBottom: number;
  readonly customRadius: (theta: number) => number;
}

function evalWhaleSpineY(s: number): number {
  const pitchSlope = 0.165 * s;
  const swimArch = 0.034 * Math.sin(s * Math.PI * 1.15 - 0.22);
  const snoutLift = 0.012 * Math.pow(Math.max(0, s - 0.72) / 0.28, 1.8);
  return 0.742 + pitchSlope + swimArch + snoutLift;
}

function evalWhaleSpineZ(s: number): number {
  const eased = s + 0.036 * Math.sin(s * Math.PI * 2);
  return THREE.MathUtils.lerp(-0.58, 0.58, eased);
}

function evalWhaleSection(s: number): WhaleSectionEval {
  const y = evalWhaleSpineY(s);
  const z = evalWhaleSpineZ(s);

  const snoutDomeT = THREE.MathUtils.clamp((s - 0.82) / 0.18, 0, 1);
  const snoutEllipticX = Math.sqrt(Math.max(0.025, 1 - Math.pow(snoutDomeT, 2.55) * 0.975));
  const snoutEllipticY = Math.sqrt(Math.max(0.018, 1 - Math.pow(snoutDomeT, 2.35) * 0.982));

  const sBody = Math.min(s, 0.82) / 0.82;
  const torsoCurve = Math.sin(Math.pow(sBody, 0.78) * Math.PI * 0.72);
  const chestBroad = Math.exp(-Math.pow((s - 0.65) / 0.27, 2));
  const broadRostrum = Math.exp(-Math.pow((s - 0.85) / 0.16, 2));
  const peduncleTaper = smoothstep(0.0, 0.30, s);

  const radiusX = Math.max(
    0.018,
    (0.030 + 0.125 * torsoCurve + 0.098 * chestBroad + 0.088 * broadRostrum) *
      (0.26 + 0.74 * peduncleTaper) *
      snoutEllipticX,
  );

  const chestDepth = Math.exp(-Math.pow((s - 0.60) / 0.25, 2));
  const rostrumDepth = Math.exp(-Math.pow((s - 0.84) / 0.16, 2));
  const peduncleHeight = Math.exp(-Math.pow((s - 0.14) / 0.16, 2)) * 0.030;

  const radiusY = Math.max(
    0.015,
    (0.030 + 0.120 * torsoCurve + 0.090 * chestDepth + 0.056 * rostrumDepth + peduncleHeight) *
      (0.40 + 0.60 * peduncleTaper) *
      snoutEllipticY,
  );

  const pinchTop = 0.06 + 0.22 * (1 - smoothstep(0.05, 0.42, s));
  const pinchBottom = 0.18 * (1 - smoothstep(0.04, 0.36, s)) + 0.04 * smoothstep(0.84, 0.98, s);

  const eyeEnv = Math.exp(-Math.pow((s - 0.785) / 0.064, 2));
  const mouthEnv = smoothstep(0.66, 0.73, s) * smoothstep(0.992, 0.92, s);
  const mouthWave = Math.sin(((THREE.MathUtils.clamp(s, 0.67, 0.98) - 0.67) / 0.31) * Math.PI);
  const mouthCornerLift = Math.max(0, (0.75 - s) / 0.08) * 0.105;
  const mouthSinTarget = -0.06 - 0.165 * mouthWave + mouthCornerLift;

  const pleatLong = smoothstep(0.28, 0.46, s) * smoothstep(0.955, 0.83, s);
  const dorsalHumpEnv = Math.exp(-Math.pow((s - 0.31) / 0.065, 2));
  const caudalKeelEnv = smoothstep(0.01, 0.08, s) * smoothstep(0.32, 0.17, s);
  const rostrumFlatEnv = smoothstep(0.75, 0.90, s) * smoothstep(0.995, 0.94, s);

  const customRadius = (theta: number): number => {
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const absCos = Math.abs(cosT);
    let mod = 1.0;

    const socketDip =
      -0.088 *
      eyeEnv *
      Math.exp(-Math.pow((sinT - 0.03) / 0.18, 2)) *
      Math.pow(absCos, 3.6);
    const browRidge =
      0.072 *
      eyeEnv *
      Math.exp(-Math.pow((sinT - 0.36) / 0.20, 2)) *
      Math.pow(absCos, 2.2);
    const cheekFull =
      0.045 *
      eyeEnv *
      Math.exp(-Math.pow((sinT + 0.25) / 0.22, 2)) *
      Math.pow(absCos, 2.0);
    mod += socketDip + browRidge + cheekFull;

    const mouthCrease =
      -0.068 *
      mouthEnv *
      Math.exp(-Math.pow((sinT - mouthSinTarget) / 0.09, 2)) *
      Math.pow(absCos, 1.3);
    const lowerLipFull =
      0.035 *
      mouthEnv *
      Math.exp(-Math.pow((sinT - (mouthSinTarget - 0.14)) / 0.12, 2)) *
      Math.pow(absCos, 1.05);
    mod += mouthCrease + lowerLipFull;

    if (rostrumFlatEnv > 1e-4 && sinT > 0.12) {
      const medianRidge = 0.036 * Math.pow(sinT, 7);
      const flatShoulder = -0.038 * Math.pow(Math.sin(2 * theta), 2) * sinT;
      mod += rostrumFlatEnv * (medianRidge + flatShoulder);
    }

    if (pleatLong > 1e-4 && sinT < -0.02) {
      const ventralAngle = Math.atan2(cosT, -sinT);
      const pleatCirc = smoothstep(1.38, 0.92, Math.abs(ventralAngle));
      const pleatWave = Math.cos(28 * ventralAngle);
      mod += 0.052 * pleatLong * pleatCirc * pleatWave;
      mod += 0.028 * pleatLong * pleatCirc * Math.cos(ventralAngle);
    }

    if (sinT > 0.62) {
      mod += 0.23 * dorsalHumpEnv * Math.pow(sinT, 7);
    }

    if (caudalKeelEnv > 1e-4) {
      mod += 0.145 * caudalKeelEnv * Math.pow(Math.abs(sinT), 6);
    }

    return Math.max(0.55, mod);
  };

  return {
    center: [0, y, z],
    radiusX,
    radiusY,
    pinchTop,
    pinchBottom,
    customRadius,
  };
}

function buildWhaleBodyGeometry(): THREE.BufferGeometry {
  const ringCount = 28;
  const rings: LoftRingSample[] = [];
  for (let i = 0; i < ringCount; i += 1) {
    const s = i / (ringCount - 1);
    const sec = evalWhaleSection(s);
    rings.push({
      center: sec.center,
      radiusX: sec.radiusX,
      radiusY: sec.radiusY,
      pinchTop: sec.pinchTop,
      pinchBottom: sec.pinchBottom,
      customRadius: sec.customRadius,
    });
  }
  const raw = createOutwardLoft(rings, 56, {
    capStart: true,
    capEnd: true,
    upHint: new THREE.Vector3(0, 1, 0),
  });
  return smoothSubdivideSculpt(raw, 1, false);
}

function evalWhaleSurfacePoint(s: number, theta: number, radialBias = 0): THREE.Vector3 {
  const sec = evalWhaleSection(s);
  const sPrev = Math.max(0, s - 0.015);
  const sNext = Math.min(1, s + 0.015);
  const pPrev = new THREE.Vector3(0, evalWhaleSpineY(sPrev), evalWhaleSpineZ(sPrev));
  const pNext = new THREE.Vector3(0, evalWhaleSpineY(sNext), evalWhaleSpineZ(sNext));
  const t = pNext.sub(pPrev).normalize();
  const upHint = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(upHint, t).normalize();
  const up = new THREE.Vector3().crossVectors(t, side).normalize();

  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  let rx = sec.radiusX;
  let ry = sec.radiusY;
  if (sec.pinchTop && sinT > 0) {
    rx *= 1 - sec.pinchTop * sinT * 0.65;
    ry *= 1 + sec.pinchTop * sinT * 0.25;
  }
  if (sec.pinchBottom && sinT < 0) {
    rx *= 1 - sec.pinchBottom * -sinT * 0.55;
  }
  const mod = sec.customRadius(theta);
  const dx = side.x * cosT * rx * mod + up.x * sinT * ry * mod;
  const dy = side.y * cosT * rx * mod + up.y * sinT * ry * mod;
  const dz = side.z * cosT * rx * mod + up.z * sinT * ry * mod;
  const len = Math.max(1e-5, Math.hypot(dx, dy, dz));
  const scale = (len + radialBias) / len;
  return new THREE.Vector3(
    sec.center[0] + dx * scale,
    sec.center[1] + dy * scale,
    sec.center[2] + dz * scale,
  );
}

function buildVentralPearlGeometry(): THREE.BufferGeometry {
  const sSegs = 28;
  const aSegs = 56;
  const sMin = 0.28;
  const sMax = 0.96;
  const aMax = 1.24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= sSegs; i += 1) {
    const v = i / sSegs;
    const s = THREE.MathUtils.lerp(sMin, sMax, v);
    const longFeather = smoothstep(0.0, 0.22, v) * smoothstep(1.0, 0.84, v);
    for (let j = 0; j <= aSegs; j += 1) {
      const u = j / aSegs;
      const ventralAngle = THREE.MathUtils.lerp(-aMax, aMax, u);
      const circFeather = smoothstep(aMax, aMax * 0.68, Math.abs(ventralAngle));
      const feather = longFeather * circFeather;
      const theta = ventralAngle - Math.PI * 0.5;
      const bias = THREE.MathUtils.lerp(-0.009, 0.0046, feather);
      const pt = evalWhaleSurfacePoint(s, theta, bias);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u, v);
    }
  }

  const stride = aSegs + 1;
  for (let i = 0; i < sSegs; i += 1) {
    for (let j = 0; j < aSegs; j += 1) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildDorsalPrismBlade(
  baseS: number,
  height: number,
  chordLength: number,
  halfWidth: number,
  sweepBack: number,
): THREE.BufferGeometry {
  const basePt = evalWhaleSurfacePoint(baseS, Math.PI * 0.5, -0.018);
  const rings: LoftRingSample[] = [];
  const steps = 8;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const archY = basePt.y + t * height;
    const archZ = basePt.z - Math.pow(t, 1.24) * sweepBack;
    const widthProfile = Math.sin(Math.pow(1 - t * 0.96, 0.85) * Math.PI * 0.5);
    const rx = Math.max(0.0028, halfWidth * widthProfile * (1 - t * 0.68));
    const ry = Math.max(0.005, chordLength * 0.5 * Math.pow(Math.max(0.04, 1 - t), 0.74));
    rings.push({
      center: [0, archY, archZ],
      radiusX: rx,
      radiusY: ry,
      customRadius: (theta: number) => {
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        const facet = 1 + 0.085 * Math.cos(6 * theta);
        const edgeSharp = 1 + 0.18 * Math.pow(Math.abs(s), 3) - 0.14 * Math.pow(Math.abs(c), 2);
        return facet * edgeSharp;
      },
    });
  }
  return createOutwardLoft(rings, 12, {
    capStart: true,
    capEnd: true,
    upHint: new THREE.Vector3(0, 0, 1),
  });
}

function buildDorsalCrystalSocket(
  baseS: number,
  chordLength: number,
  halfWidth: number,
): THREE.BufferGeometry {
  const basePt = evalWhaleSurfacePoint(baseS, Math.PI * 0.5, -0.008);
  const rings: LoftRingSample[] = [
    { center: [0, basePt.y - 0.012, basePt.z], radiusX: halfWidth * 1.38, radiusY: chordLength * 0.54 },
    { center: [0, basePt.y + 0.003, basePt.z - 0.005], radiusX: halfWidth * 1.18, radiusY: chordLength * 0.48 },
    { center: [0, basePt.y + 0.012, basePt.z - 0.014], radiusX: halfWidth * 0.92, radiusY: chordLength * 0.40 },
  ];
  return createOutwardLoft(rings, 14, {
    capStart: true,
    capEnd: true,
    upHint: new THREE.Vector3(0, 0, 1),
  });
}

function buildEyeCorneaGeometry(sideSign: 1 | -1): THREE.BufferGeometry {
  const socketPt = evalWhaleSurfacePoint(0.785, sideSign > 0 ? 0.03 : Math.PI - 0.03, -0.007);
  const rings: LoftRingSample[] = [];
  const profileSteps = 8;
  const rxMax = 0.037;
  const ryMax = 0.030;
  const depth = 0.025;

  for (let i = 0; i <= profileSteps; i += 1) {
    const t = i / profileSteps;
    const ang = t * Math.PI;
    const radial = Math.max(0.0025, Math.sin(ang));
    const offset = -Math.cos(ang) * depth;
    rings.push({
      center: [0, 0, offset],
      radiusX: rxMax * radial,
      radiusY: ryMax * radial,
    });
  }
  const geo = createOutwardLoft(rings, 18, {
    capStart: true,
    capEnd: true,
    upHint: new THREE.Vector3(0, 1, 0),
  });
  geo.rotateY(sideSign * (Math.PI * 0.40));
  geo.rotateZ(sideSign * -0.07);
  geo.translate(socketPt.x + sideSign * 0.004, socketPt.y + 0.003, socketPt.z + 0.005);
  return geo;
}

function buildEyeCatchlightPair(sideSign: 1 | -1): THREE.BufferGeometry[] {
  const socketPt = evalWhaleSurfacePoint(0.785, sideSign > 0 ? 0.03 : Math.PI - 0.03, 0.014);
  const makeDroplet = (
    dx: number,
    dy: number,
    dz: number,
    rx: number,
    ry: number,
    rz: number,
  ): THREE.BufferGeometry => {
    const rings: LoftRingSample[] = [];
    for (let i = 0; i <= 5; i += 1) {
      const t = i / 5;
      const r = Math.max(0.001, Math.sin(t * Math.PI));
      rings.push({
        center: [0, 0, (t - 0.5) * 2 * rz],
        radiusX: rx * r,
        radiusY: ry * r,
      });
    }
    const g = createOutwardLoft(rings, 10, { capStart: true, capEnd: true });
    g.rotateY(sideSign * (Math.PI * 0.40));
    g.translate(socketPt.x + sideSign * dx, socketPt.y + dy, socketPt.z + dz);
    return g;
  };
  return [
    makeDroplet(0.005, 0.011, 0.014, 0.0105, 0.009, 0.0045),
    makeDroplet(0.004, -0.009, -0.008, 0.0055, 0.005, 0.003),
  ];
}

function buildOrbitalBrowTrim(sideSign: 1 | -1): THREE.BufferGeometry {
  const samples = 16;
  const rings: LoftRingSample[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const s = THREE.MathUtils.lerp(0.855, 0.685, t);
    const elevation = 0.24 + 0.16 * Math.sin(t * Math.PI) - 0.08 * t;
    const theta = sideSign > 0 ? elevation : Math.PI - elevation;
    const bias = THREE.MathUtils.lerp(-0.002, 0.0032, Math.sin(t * Math.PI));
    const pt = evalWhaleSurfacePoint(s, theta, bias);
    const taper = Math.sin(Math.pow(t, 0.82) * Math.PI);
    const r = Math.max(0.0022, 0.0078 * taper);
    rings.push({
      center: [pt.x, pt.y, pt.z],
      radiusX: r * 1.05,
      radiusY: r * 0.62,
    });
  }
  return createOutwardLoft(rings, 10, { capStart: true, capEnd: true });
}

function buildLateralEnergyVein(
  sideSign: 1 | -1,
  sStart: number,
  sEnd: number,
  thetaOffset: number,
  arcSwing: number,
  maxRadius: number,
): THREE.BufferGeometry {
  const steps = 18;
  const rings: LoftRingSample[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const s = THREE.MathUtils.lerp(sStart, sEnd, t);
    const localElev = thetaOffset + Math.sin(t * Math.PI) * arcSwing;
    const theta = sideSign > 0 ? localElev : Math.PI - localElev;
    const bias = THREE.MathUtils.lerp(-0.001, 0.0032, Math.sin(t * Math.PI));
    const pt = evalWhaleSurfacePoint(s, theta, bias);
    const taper = Math.sin(t * Math.PI);
    const r = Math.max(0.0016, maxRadius * Math.pow(taper, 0.68));
    rings.push({
      center: [pt.x, pt.y, pt.z],
      radiusX: r * 0.9,
      radiusY: r * 0.72,
    });
  }
  return createOutwardLoft(rings, 8, { capStart: true, capEnd: true });
}

function buildDorsalCoreFilament(): THREE.BufferGeometry {
  const steps = 18;
  const rings: LoftRingSample[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const s = THREE.MathUtils.lerp(0.74, 0.19, t);
    const pt = evalWhaleSurfacePoint(s, Math.PI * 0.5, 0.0035);
    const taper = Math.sin(t * Math.PI);
    const r = Math.max(0.002, 0.0095 * taper);
    rings.push({
      center: [pt.x, pt.y, pt.z],
      radiusX: r * 1.25,
      radiusY: r * 0.62,
    });
  }
  return createOutwardLoft(rings, 8, { capStart: true, capEnd: true });
}

function buildFinCrystalAccent(mirrorX: 1 | -1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const trailVeil = createOutwardFin({
    span: 0.505,
    rootChord: 0.125,
    tipChord: 0.025,
    rootThickness: 0.0085,
    sweepBack: 0.28,
    archY: 0.064,
    spanSegs: 20,
    chordSegs: 10,
    leadingEdgeTubercles: 0,
    mirrorX,
    tipLiftY: 0.045,
    extraCrescentSweep: 0.055,
    trailScallop: 0.010,
  });
  trailVeil.translate(0, -0.002, -0.072);
  parts.push(trailVeil);

  for (let v = 0; v < 2; v += 1) {
    const veinSteps = 12;
    const veinRings: LoftRingSample[] = [];
    const spanFrac = v === 0 ? 0.85 : 0.65;
    const zShift = v === 0 ? -0.058 : -0.105;
    for (let i = 0; i <= veinSteps; i += 1) {
      const t = i / veinSteps;
      const s = 0.06 + t * spanFrac;
      const x = mirrorX * s * 0.485;
      const yCamber = Math.sin(s * Math.PI * 0.85) * 0.064 - s * s * 0.064 * 0.38 + Math.pow(s, 2.2) * 0.042;
      const z = -0.255 * Math.pow(s, 1.35) - Math.pow(s, 2.4) * 0.045 + zShift * (1 - s * 0.55);
      const r = Math.max(0.0016, 0.0064 * Math.sin(t * Math.PI));
      veinRings.push({
        center: [x, yCamber + 0.010 * (1 - s * 0.5), z],
        radiusX: r,
        radiusY: r * 0.62,
      });
    }
    parts.push(createOutwardLoft(veinRings, 7, { capStart: true, capEnd: true }));
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function buildTailFlukeAssembly(): {
  readonly flukeGeo: THREE.BufferGeometry;
  readonly crystalTrimGeo: THREE.BufferGeometry;
} {
  const flukeParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];

  for (const mirrorX of [1, -1] as const) {
    const lobe = createOutwardFin({
      span: 0.38,
      rootChord: 0.215,
      tipChord: 0.030,
      rootThickness: 0.028,
      sweepBack: 0.21,
      archY: 0.024,
      spanSegs: 18,
      chordSegs: 10,
      leadingEdgeTubercles: 0,
      mirrorX,
      tipLiftY: 0.040,
      extraCrescentSweep: 0.048,
      trailScallop: 0.011,
    });
    const pos = lobe.getAttribute('position');
    const uv = lobe.getAttribute('uv');
    for (let i = 0; i < pos.count; i += 1) {
      const s = uv.getX(i);
      const frac = uv.getY(i);
      const cParam = frac <= 0.5 ? frac * 2 : (1 - frac) * 2;
      const notchPull = Math.exp(-Math.pow(s / 0.17, 2)) * Math.pow(cParam, 1.5) * 0.082;
      pos.setZ(i, pos.getZ(i) + notchPull);
    }
    pos.needsUpdate = true;
    lobe.computeVertexNormals();
    flukeParts.push(lobe);

    const trim = createOutwardFin({
      span: 0.40,
      rootChord: 0.112,
      tipChord: 0.020,
      rootThickness: 0.008,
      sweepBack: 0.228,
      archY: 0.026,
      spanSegs: 16,
      chordSegs: 8,
      leadingEdgeTubercles: 0,
      mirrorX,
      tipLiftY: 0.045,
      extraCrescentSweep: 0.055,
      trailScallop: 0.014,
    });
    trim.translate(0, -0.002, -0.095);
    trimParts.push(trim);
  }

  const rootCollarRings: LoftRingSample[] = [
    { center: [0, 0.002, 0.042], radiusX: 0.036, radiusY: 0.035 },
    { center: [0, 0.001, -0.025], radiusX: 0.055, radiusY: 0.030 },
    { center: [0, 0.0, -0.098], radiusX: 0.030, radiusY: 0.015 },
    { center: [0, 0.0, -0.135], radiusX: 0.010, radiusY: 0.006 },
  ];
  flukeParts.push(createOutwardLoft(rootCollarRings, 14, { capStart: true, capEnd: true }));

  const flukeGeo = mergeSculptGeometries(flukeParts);
  const crystalTrimGeo = mergeSculptGeometries(trimParts);
  for (const p of flukeParts) p.dispose();
  for (const p of trimParts) p.dispose();
  return { flukeGeo, crystalTrimGeo };
}

function buildTaperedRibbon(
  pts: readonly THREE.Vector3[],
  maxWidth: number,
  segs: number,
  twistTurns: number,
): THREE.BufferGeometry {
  const geo = createRibbonTendrilGeometry(pts, maxWidth, maxWidth, segs, twistTurns);
  const pos = geo.getAttribute('position');
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const taper = Math.max(0.06, Math.sin(t * Math.PI));
    const idxL = i * 2;
    const idxR = i * 2 + 1;
    const mx = (pos.getX(idxL) + pos.getX(idxR)) * 0.5;
    const my = (pos.getY(idxL) + pos.getY(idxR)) * 0.5;
    const mz = (pos.getZ(idxL) + pos.getZ(idxR)) * 0.5;
    pos.setXYZ(
      idxL,
      mx + (pos.getX(idxL) - mx) * taper,
      my + (pos.getY(idxL) - my) * taper,
      mz + (pos.getZ(idxL) - mz) * taper,
    );
    pos.setXYZ(
      idxR,
      mx + (pos.getX(idxR) - mx) * taper,
      my + (pos.getY(idxR) - my) * taper,
      mz + (pos.getZ(idxR) - mz) * taper,
    );
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function buildStardustWakeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const primaryPts: THREE.Vector3[] = [];
  const segCount = 16;
  for (let i = 0; i <= segCount; i += 1) {
    const t = i / segCount;
    const angle = -0.52 + t * Math.PI * 1.72;
    const radius = 0.44 + 0.14 * Math.sin(t * Math.PI);
    const x = Math.cos(angle) * radius;
    const y = 0.25 + 0.84 * Math.pow(t, 0.92) + Math.sin(t * Math.PI * 2.2) * 0.06;
    const z = Math.sin(angle) * radius * 0.90 - 0.06;
    primaryPts.push(new THREE.Vector3(x, y, z));
  }
  parts.push(buildTaperedRibbon(primaryPts, 0.042, 38, 0.55));

  const secondaryPts: THREE.Vector3[] = [];
  for (let i = 0; i <= segCount; i += 1) {
    const t = i / segCount;
    const angle = 2.48 + t * Math.PI * 1.38;
    const radius = 0.48 + 0.10 * Math.cos(t * Math.PI);
    const x = Math.cos(angle) * radius;
    const y = 0.35 + 0.64 * t - Math.sin(t * Math.PI) * 0.085;
    const z = Math.sin(angle) * radius * 0.86 - 0.10;
    secondaryPts.push(new THREE.Vector3(x, y, z));
  }
  parts.push(buildTaperedRibbon(secondaryPts, 0.024, 30, -0.4));

  const moteCurve = new THREE.CatmullRomCurve3(primaryPts);
  for (let m = 0; m < 8; m += 1) {
    const t = 0.10 + (m / 7) * 0.82;
    const pt = moteCurve.getPointAt(t);
    const offsetAngle = m * 1.75;
    const rx = 0.008 + (m % 3) * 0.0028;
    const h = rx * 2.1;
    const moteRings: LoftRingSample[] = [
      { center: [0, -h * 0.5, 0], radiusX: 0.001, radiusY: 0.001 },
      { center: [0, 0, 0], radiusX: rx, radiusY: rx },
      { center: [0, h * 0.5, 0], radiusX: 0.001, radiusY: 0.001 },
    ];
    const mote = createOutwardLoft(moteRings, 6, {
      capStart: false,
      capEnd: false,
      upHint: new THREE.Vector3(0, 0, 1),
    });
    mote.rotateZ(offsetAngle * 0.4);
    mote.rotateX(offsetAngle * 0.3);
    mote.translate(
      pt.x + Math.cos(offsetAngle) * 0.044,
      pt.y + Math.sin(offsetAngle) * 0.036,
      pt.z + Math.cos(offsetAngle * 1.3) * 0.040,
    );
    parts.push(mote);
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createWakeAuroraMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBoost: { value: 1.0 },
      uCoreColor: { value: new THREE.Color(0x9be9ff) },
      uEdgeColor: { value: new THREE.Color(0x3a9bd5) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uBoost;
      uniform vec3 uCoreColor;
      uniform vec3 uEdgeColor;
      varying vec2 vUv;
      void main() {
        float across = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
        float along = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
        float shimmer = 0.68 + 0.32 * sin(vUv.y * 18.0 - uTime * 2.8 + vUv.x * 4.0);
        float alpha = pow(max(0.0, across), 1.35) * pow(max(0.0, along), 0.72) * 0.42 * shimmer * uBoost;
        vec3 col = mix(uEdgeColor, uCoreColor, across * 0.75 + 0.25) * (0.95 + 0.35 * shimmer);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.75));
      }
    `,
  });
}

export function buildEuropaFinSculpt(ctx: TacticianSculptContext): TacticianSculptResult {
  const whaleSssMat = ctx.trackMat(
    createSculptSssMaterial({
      baseColor: 0x2c78a6,
      deepColor: 0x1b4e78,
      sssColor: 0x6bc4e8,
      rimColor: 0xd4f2ff,
      opacity: 0.96,
      sssStrength: 0.84,
      fresnelPower: 2.25,
      sheenStrength: 0.28,
      emissiveBoost: 0.14,
    }),
  );

  const ventralPearlMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xe6f4fb),
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.62,
      clearcoatRoughness: 0.22,
      sheen: 0.72,
      sheenRoughness: 0.38,
      sheenColor: new THREE.Color(0xfff1dc),
      emissive: new THREE.Color(0x98d4ef),
      emissiveIntensity: 0.11,
      envMapIntensity: 0.82,
    }),
  );

  const finCrystalMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x8ce2ff),
      normalMap: ctx.materials.sapphireMaps.normalMap,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.10,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xdcf8ff),
      transparent: true,
      opacity: 0.66,
      emissive: new THREE.Color(0x46c2f2),
      emissiveIntensity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.05,
    }),
  );

  const glacierPrismMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x9ce8ff),
      normalMap: ctx.materials.sapphireMaps.normalMap,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughness: 0.11,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      ior: 1.48,
      sheen: 0.42,
      sheenColor: new THREE.Color(0xe6fbff),
      transparent: true,
      opacity: 0.85,
      emissive: new THREE.Color(0x3cb5ea),
      emissiveIntensity: 0.26,
      envMapIntensity: 1.15,
    }),
  );

  const titaniumTrimMat = ctx.trackMat(createSatinChampagneMaterial(ctx.materials));
  titaniumTrimMat.color.setHex(0xcfdce8);
  titaniumTrimMat.roughness = 0.26;
  titaniumTrimMat.metalness = 0.84;
  titaniumTrimMat.clearcoat = 0.42;
  titaniumTrimMat.envMapIntensity = 0.95;

  const eyeOpticsMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0b2345),
      roughness: 0.05,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      ior: 1.56,
      emissive: new THREE.Color(0x16538b),
      emissiveIntensity: 0.36,
      envMapIntensity: 1.35,
    }),
  );

  const iceCoreBloomMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xdcf8ff),
      emissive: new THREE.Color(0x6bdcff),
      emissiveIntensity: 1.25,
      roughness: 0.18,
      metalness: 0.08,
      envMapIntensity: 0.7,
    }),
  );

  const wakeAuroraMat = ctx.trackMat(createWakeAuroraMaterial());

  const bodyPivot = new THREE.Group();
  bodyPivot.rotation.y = 0.48;
  ctx.visualPivot.add(bodyPivot);

  const bodyGeo = ctx.trackGeo(buildWhaleBodyGeometry());
  const whaleBodyMesh = new THREE.Mesh(bodyGeo, whaleSssMat);
  whaleBodyMesh.castShadow = true;
  whaleBodyMesh.receiveShadow = true;
  bodyPivot.add(whaleBodyMesh);

  const ventralGeo = ctx.trackGeo(buildVentralPearlGeometry());
  const ventralPearlMesh = new THREE.Mesh(ventralGeo, ventralPearlMat);
  ventralPearlMesh.receiveShadow = true;
  bodyPivot.add(ventralPearlMesh);

  const prismSpecs: readonly {
    readonly s: number;
    readonly h: number;
    readonly chord: number;
    readonly w: number;
    readonly sweep: number;
  }[] = [
    { s: 0.70, h: 0.068, chord: 0.105, w: 0.020, sweep: 0.082 },
    { s: 0.58, h: 0.132, chord: 0.148, w: 0.028, sweep: 0.142 },
    { s: 0.46, h: 0.114, chord: 0.132, w: 0.024, sweep: 0.125 },
    { s: 0.35, h: 0.086, chord: 0.106, w: 0.020, sweep: 0.096 },
    { s: 0.24, h: 0.058, chord: 0.078, w: 0.015, sweep: 0.068 },
  ];
  const prismParts: THREE.BufferGeometry[] = [];
  const trimParts: THREE.BufferGeometry[] = [];
  for (const spec of prismSpecs) {
    prismParts.push(buildDorsalPrismBlade(spec.s, spec.h, spec.chord, spec.w, spec.sweep));
    trimParts.push(buildDorsalCrystalSocket(spec.s, spec.chord, spec.w));
  }
  const dorsalCrystalsGeo = ctx.trackGeo(mergeSculptGeometries(prismParts));
  for (const p of prismParts) p.dispose();
  const dorsalCrystalsMesh = new THREE.Mesh(dorsalCrystalsGeo, glacierPrismMat);
  dorsalCrystalsMesh.castShadow = true;
  bodyPivot.add(dorsalCrystalsMesh);

  trimParts.push(buildOrbitalBrowTrim(1));
  trimParts.push(buildOrbitalBrowTrim(-1));
  const armorTrimGeo = ctx.trackGeo(mergeSculptGeometries(trimParts));
  for (const p of trimParts) p.dispose();
  const armorTrimMesh = new THREE.Mesh(armorTrimGeo, titaniumTrimMat);
  armorTrimMesh.castShadow = true;
  bodyPivot.add(armorTrimMesh);

  const eyeParts = [buildEyeCorneaGeometry(1), buildEyeCorneaGeometry(-1)];
  const eyeOpticsGeo = ctx.trackGeo(mergeSculptGeometries(eyeParts));
  for (const p of eyeParts) p.dispose();
  const eyeOpticsMesh = new THREE.Mesh(eyeOpticsGeo, eyeOpticsMat);
  bodyPivot.add(eyeOpticsMesh);

  const veinParts: THREE.BufferGeometry[] = [
    ...buildEyeCatchlightPair(1),
    ...buildEyeCatchlightPair(-1),
    buildLateralEnergyVein(1, 0.72, 0.14, 0.24, 0.14, 0.0076),
    buildLateralEnergyVein(-1, 0.72, 0.14, 0.24, 0.14, 0.0076),
    buildLateralEnergyVein(1, 0.64, 0.18, -0.06, 0.11, 0.0060),
    buildLateralEnergyVein(-1, 0.64, 0.18, -0.06, 0.11, 0.0060),
    buildDorsalCoreFilament(),
  ];
  const energyVeinsGeo = ctx.trackGeo(mergeSculptGeometries(veinParts));
  for (const p of veinParts) p.dispose();
  const energyVeinsMesh = new THREE.Mesh(energyVeinsGeo, iceCoreBloomMat);
  bodyPivot.add(energyVeinsMesh);
  ctx.bloomTargets.push(energyVeinsMesh);

  const leftFinPivot = new THREE.Group();
  leftFinPivot.position.set(0.205, 0.766, 0.115);
  bodyPivot.add(leftFinPivot);

  const leftFinGeo = ctx.trackGeo(
    createOutwardFin({
      span: 0.485,
      rootChord: 0.205,
      tipChord: 0.040,
      rootThickness: 0.034,
      sweepBack: 0.255,
      archY: 0.064,
      spanSegs: 22,
      chordSegs: 12,
      leadingEdgeTubercles: 6,
      mirrorX: 1,
      tipLiftY: 0.042,
      extraCrescentSweep: 0.045,
      trailScallop: 0.008,
    }),
  );
  const leftPectoralMesh = new THREE.Mesh(leftFinGeo, whaleSssMat);
  leftPectoralMesh.castShadow = true;
  leftFinPivot.add(leftPectoralMesh);

  const leftFinCrystalGeo = ctx.trackGeo(buildFinCrystalAccent(1));
  const leftFinCrystalMesh = new THREE.Mesh(leftFinCrystalGeo, finCrystalMat);
  leftFinPivot.add(leftFinCrystalMesh);

  const rightFinPivot = new THREE.Group();
  rightFinPivot.position.set(-0.205, 0.766, 0.115);
  bodyPivot.add(rightFinPivot);

  const rightFinGeo = ctx.trackGeo(
    createOutwardFin({
      span: 0.485,
      rootChord: 0.205,
      tipChord: 0.040,
      rootThickness: 0.034,
      sweepBack: 0.255,
      archY: 0.064,
      spanSegs: 22,
      chordSegs: 12,
      leadingEdgeTubercles: 6,
      mirrorX: -1,
      tipLiftY: 0.042,
      extraCrescentSweep: 0.045,
      trailScallop: 0.008,
    }),
  );
  const rightPectoralMesh = new THREE.Mesh(rightFinGeo, whaleSssMat);
  rightPectoralMesh.castShadow = true;
  rightFinPivot.add(rightPectoralMesh);

  const rightFinCrystalGeo = ctx.trackGeo(buildFinCrystalAccent(-1));
  const rightFinCrystalMesh = new THREE.Mesh(rightFinCrystalGeo, finCrystalMat);
  rightFinPivot.add(rightFinCrystalMesh);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, evalWhaleSpineY(0), evalWhaleSpineZ(0) + 0.015);
  bodyPivot.add(tailPivot);

  const tailAssembly = buildTailFlukeAssembly();
  const tailFlukeGeo = ctx.trackGeo(tailAssembly.flukeGeo);
  const tailFlukeMesh = new THREE.Mesh(tailFlukeGeo, whaleSssMat);
  tailFlukeMesh.castShadow = true;
  tailPivot.add(tailFlukeMesh);

  const tailCrystalTrimGeo = ctx.trackGeo(tailAssembly.crystalTrimGeo);
  const tailCrystalTrimMesh = new THREE.Mesh(tailCrystalTrimGeo, finCrystalMat);
  tailPivot.add(tailCrystalTrimMesh);

  const wakePivot = new THREE.Group();
  ctx.visualPivot.add(wakePivot);
  const wakeGeo = ctx.trackGeo(buildStardustWakeGeometry());
  const stardustWakeMesh = new THREE.Mesh(wakeGeo, wakeAuroraMat);
  stardustWakeMesh.renderOrder = 2;
  wakePivot.add(stardustWakeMesh);
  ctx.bloomTargets.push(stardustWakeMesh);

  const baseDihedral = -0.24;
  const baseSweepYaw = 0.20;

  return {
    update(_dt: number, elapsedSec: number, emoteRatio: number): void {
      const emoteBell = Math.sin(emoteRatio * Math.PI);
      const breath = Math.sin(elapsedSec * 1.95);
      const swimPhase = elapsedSec * 1.52;

      bodyPivot.position.set(
        Math.sin(elapsedSec * 0.85) * 0.016,
        Math.sin(swimPhase) * 0.026 + emoteBell * 0.045,
        0,
      );
      bodyPivot.rotation.set(
        Math.sin(swimPhase + 0.25) * 0.044 - emoteBell * 0.15,
        0.52 + Math.sin(elapsedSec * 0.82) * 0.042,
        Math.sin(elapsedSec * 1.12) * 0.036,
      );
      bodyPivot.scale.set(
        1 + breath * 0.014,
        1 + breath * 0.018 + emoteBell * 0.025,
        1 - breath * 0.008,
      );

      const flapWave = Math.sin(swimPhase - 0.38) * (0.16 + emoteBell * 0.24);
      const featherPitch = Math.cos(swimPhase - 0.38) * (0.09 + emoteBell * 0.12);
      const sweepWave = Math.sin(swimPhase + 0.42) * 0.05;

      leftFinPivot.rotation.set(
        featherPitch,
        baseSweepYaw + sweepWave,
        baseDihedral + flapWave,
      );
      rightFinPivot.rotation.set(
        featherPitch,
        -(baseSweepYaw + sweepWave),
        -(baseDihedral + flapWave),
      );

      const tailPhase = swimPhase - 1.38;
      tailPivot.rotation.set(
        Math.sin(tailPhase) * (0.20 + emoteBell * 0.24),
        Math.cos(elapsedSec * 0.82 - 0.95) * 0.075,
        Math.sin(elapsedSec * 1.12 - 0.8) * 0.035,
      );

      wakePivot.rotation.set(
        Math.sin(elapsedSec * 0.72) * 0.055,
        elapsedSec * 0.26,
        Math.cos(elapsedSec * 0.64) * 0.038,
      );

      whaleSssMat.uniforms['uTime']!.value = elapsedSec;
      wakeAuroraMat.uniforms['uTime']!.value = elapsedSec;
      wakeAuroraMat.uniforms['uBoost']!.value = 1.0 + emoteBell * 0.58;

      const corePulse = Math.sin(elapsedSec * 2.15);
      iceCoreBloomMat.emissiveIntensity = 1.18 + corePulse * 0.22 + emoteBell * 0.78;
      glacierPrismMat.emissiveIntensity = 0.25 + Math.sin(elapsedSec * 2.15 - 0.5) * 0.08 + emoteBell * 0.28;
      finCrystalMat.emissiveIntensity = 0.32 + Math.sin(elapsedSec * 2.15 - 0.8) * 0.09 + emoteBell * 0.30;
    },
  };
}
