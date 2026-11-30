import * as THREE from 'three';
import {
  createParametricLoftGeometry,
  createSatinChampagneMaterial,
  createSculptSssMaterial,
  mergeSculptGeometries,
  smoothSubdivideSculpt,
  type LoftRingSample,
  type TacticianSculptContext,
  type TacticianSculptResult,
} from './tacticianSculptUtils.js';

function flipWindingOutward(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const index = geo.getIndex();
  if (index) {
    const arr = index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1]!;
      arr[i + 1] = arr[i + 2]!;
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
  }
  geo.computeVertexNormals();
  return geo;
}

function buildOutwardLoft(
  rings: readonly LoftRingSample[],
  radialSegs: number,
  options?: {
    readonly closedLoop?: boolean;
    readonly upHint?: THREE.Vector3;
    readonly subdivide?: number;
  },
): THREE.BufferGeometry {
  const raw = createParametricLoftGeometry(rings, radialSegs, {
    capStart: false,
    capEnd: false,
    closedLoop: options?.closedLoop ?? false,
    upHint: options?.upHint,
  });
  flipWindingOutward(raw);
  const sub = options?.subdivide ?? 0;
  if (sub > 0) {
    return smoothSubdivideSculpt(raw, sub, false);
  }
  return raw;
}

function buildCurvedTubeLoft(
  points: readonly THREE.Vector3[],
  radii: readonly number[],
  tubularSegs: number,
  radialSegs: number,
  upHint: THREE.Vector3,
  aspectY = 1.0,
  capTaper = true,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([...points]);
  const rings: LoftRingSample[] = [];
  const evalR = (t: number): number => {
    const scaled = t * (radii.length - 1);
    const i0 = Math.min(radii.length - 1, Math.floor(scaled));
    const i1 = Math.min(radii.length - 1, i0 + 1);
    const f = scaled - i0;
    return (radii[i0] ?? 0.01) * (1 - f) + (radii[i1] ?? 0.01) * f;
  };
  for (let i = 0; i <= tubularSegs; i += 1) {
    const t = i / tubularSegs;
    const pt = curve.getPointAt(t);
    let r = evalR(t);
    if (capTaper) {
      if (i === 0 || i === tubularSegs) {
        r = Math.max(0.0012, r * 0.24);
      } else if (i === 1 || i === tubularSegs - 1) {
        r *= 0.84;
      }
    }
    rings.push({
      center: [pt.x, pt.y, pt.z],
      radiusX: Math.max(0.0012, r),
      radiusY: Math.max(0.0012, r * aspectY),
    });
  }
  return buildOutwardLoft(rings, radialSegs, { upHint });
}

function buildClosedBeveledRingGeo(
  radiusX: number,
  radiusZ: number,
  bandWidth: number,
  bandHeight: number,
  segs = 44,
): THREE.BufferGeometry {
  const profile: readonly (readonly [number, number])[] = [
    [-bandWidth * 0.5, -bandHeight * 0.30],
    [-bandWidth * 0.28, -bandHeight * 0.5],
    [bandWidth * 0.28, -bandHeight * 0.5],
    [bandWidth * 0.5, -bandHeight * 0.30],
    [bandWidth * 0.5, bandHeight * 0.30],
    [bandWidth * 0.28, bandHeight * 0.5],
    [-bandWidth * 0.28, bandHeight * 0.5],
    [-bandWidth * 0.5, bandHeight * 0.30],
  ];
  const pLen = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i += 1) {
    const u = i / segs;
    const ang = u * Math.PI * 2;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const nx = ca / Math.max(0.001, radiusX);
    const nz = sa / Math.max(0.001, radiusZ);
    const nLen = Math.hypot(nx, nz) || 1;
    const outX = nx / nLen;
    const outZ = nz / nLen;

    for (let j = 0; j <= pLen; j += 1) {
      const [dr, dy] = profile[j % pLen]!;
      positions.push(ca * radiusX + outX * dr, dy, sa * radiusZ + outZ * dr);
      uvs.push(u * 4, j / pLen);
    }
  }

  const stride = pLen + 1;
  for (let i = 0; i < segs; i += 1) {
    for (let j = 0; j < pLen; j += 1) {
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

function buildDiamondGemGeo(
  rx: number,
  ry: number,
  rz: number,
  sides = 8,
): THREE.BufferGeometry {
  const rings: readonly (readonly [number, number])[] = [
    [-ry, 0],
    [-ry * 0.42, 0.72],
    [ry * 0.08, 1.0],
    [ry * 0.56, 0.64],
    [ry, 0],
  ];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings.length; r += 1) {
    const [y, scale] = rings[r]!;
    const twist = r === 2 ? Math.PI / sides : 0;
    for (let s = 0; s <= sides; s += 1) {
      const a = (s / sides) * Math.PI * 2 + twist;
      const facetMod = s % 2 === 0 ? 1.0 : 0.90;
      positions.push(
        Math.cos(a) * rx * scale * facetMod,
        y,
        Math.sin(a) * rz * scale * facetMod,
      );
      uvs.push(s / sides, r / (rings.length - 1));
    }
  }

  const stride = sides + 1;
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let s = 0; s < sides; s += 1) {
      const a = r * stride + s;
      const b = (r + 1) * stride + s;
      const c = (r + 1) * stride + s + 1;
      const d = r * stride + s + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  indexed.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  indexed.setIndex(indices);
  const faceted = indexed.toNonIndexed();
  indexed.dispose();
  faceted.computeVertexNormals();
  return faceted;
}

function buildParametricDiscGeo(
  radius: number,
  thickness: number,
  radialSegs = 36,
): THREE.BufferGeometry {
  const rings: LoftRingSample[] = [
    { center: [0, -thickness * 0.5, 0], radiusX: 0.004, radiusY: 0.004 },
    { center: [0, -thickness * 0.48, 0], radiusX: radius * 0.88, radiusY: radius * 0.88 },
    { center: [0, -thickness * 0.16, 0], radiusX: radius, radiusY: radius },
    { center: [0, thickness * 0.16, 0], radiusX: radius, radiusY: radius },
    { center: [0, thickness * 0.48, 0], radiusX: radius * 0.88, radiusY: radius * 0.88 },
    { center: [0, thickness * 0.5, 0], radiusX: 0.004, radiusY: 0.004 },
  ];
  return buildOutwardLoft(rings, radialSegs, {
    upHint: new THREE.Vector3(0, 0, -1),
  });
}

function createVelvetMicroNormalTexture(size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x += 1) {
      const u = (x / size) * Math.PI * 2;
      const n1 = Math.sin(u * 7 + Math.cos(v * 5) * 1.4) * 0.35;
      const n2 = Math.cos(v * 11 + Math.sin(u * 9) * 1.1) * 0.25;
      const n3 = Math.sin((u + v) * 17) * 0.18 + Math.cos((u - v * 2) * 23) * 0.12;
      const fine = Math.sin(u * 31 + v * 13) * Math.cos(v * 29 - u * 7) * 0.10;
      height[y * size + x] = n1 + n2 + n3 + fine;
    }
  }

  const strength = 0.26;
  for (let y = 0; y < size; y += 1) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x += 1) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (height[y * size + xp]! - height[y * size + xm]!) * strength;
      const dy = (height[yp * size + x]! - height[ym * size + x]!) * strength;
      const len = Math.hypot(dx, dy, 1.0);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  return tex;
}

function createUnifiedFelineTorsoAndNeckGeo(): THREE.BufferGeometry {
  const rings: LoftRingSample[] = [];
  const total = 24;

  for (let i = 0; i < total; i += 1) {
    const t = i / (total - 1);
    const y = 0.066 + t * 0.870;

    const zBase =
      -0.125 +
      t * 0.232 +
      Math.sin(t * Math.PI) * 0.022 -
      Math.exp(-Math.pow((t - 0.18) / 0.18, 2)) * 0.028 +
      Math.exp(-Math.pow((t - 0.72) / 0.18, 2)) * 0.012;

    let rx = 0.112;
    let ry = 0.122;
    if (t < 0.77) {
      const u = t / 0.77;
      const pelvisFlare = Math.exp(-Math.pow((u - 0.19) / 0.21, 2)) * 0.048;
      const waistPinch = Math.exp(-Math.pow((u - 0.54) / 0.19, 2)) * 0.032;
      const chestFull = Math.exp(-Math.pow((u - 0.84) / 0.18, 2)) * 0.022;
      rx = 0.104 + pelvisFlare - waistPinch + chestFull;

      const pelvisDepth = Math.exp(-Math.pow((u - 0.20) / 0.22, 2)) * 0.056;
      const waistDepth = Math.exp(-Math.pow((u - 0.54) / 0.19, 2)) * 0.028;
      const ribDepth = Math.exp(-Math.pow((u - 0.84) / 0.18, 2)) * 0.022;
      ry = 0.108 + pelvisDepth - waistDepth + ribDepth;
    } else {
      const u = (t - 0.77) / 0.23;
      rx = THREE.MathUtils.lerp(0.108, 0.066, Math.pow(u, 0.82));
      ry = THREE.MathUtils.lerp(0.112, 0.072, Math.pow(u, 0.82));
    }

    let capScale = 1.0;
    if (i === 0) {
      capScale = 0.18;
    } else if (i === 1) {
      capScale = 0.74;
    } else if (i === total - 1) {
      capScale = 0.24;
    } else if (i === total - 2) {
      capScale = 0.78;
    }

    const chestKeelWeight = Math.exp(-Math.pow((t - 0.66) / 0.15, 2));
    const waistTuckWeight = Math.exp(-Math.pow((t - 0.42) / 0.16, 2));
    const scapulaWeight = Math.exp(-Math.pow((t - 0.70) / 0.12, 2));
    const spineWeight = Math.sin(Math.min(1, t / 0.82) * Math.PI);

    rings.push({
      center: [0, y, zBase],
      radiusX: Math.max(0.006, rx * capScale),
      radiusY: Math.max(0.006, ry * capScale),
      customRadius: (theta: number): number => {
        const s = Math.sin(theta);
        const c = Math.cos(theta);
        let mod = 1.0;
        if (s < 0) {
          const front = -s;
          mod += chestKeelWeight * Math.pow(front, 1.5) * 0.10;
          mod -= waistTuckWeight * Math.pow(front, 1.4) * 0.10;
        } else {
          const back = s;
          mod += spineWeight * Math.exp(-Math.pow(c / 0.28, 2)) * back * 0.055;
          mod += scapulaWeight * Math.exp(-Math.pow((Math.abs(c) - 0.62) / 0.24, 2)) * back * 0.068;
        }
        return mod;
      },
    });
  }

  return buildOutwardLoft(rings, 16, {
    upHint: new THREE.Vector3(0, 0, -1),
    subdivide: 1,
  });
}

function createSculptedForelimbGeo(side: -1 | 1): THREE.BufferGeometry {
  const ctrl: readonly (readonly [number, number, number, number, number])[] = [
    [side * 0.068, 0.688, 0.056, 0.016, 0.016],
    [side * 0.094, 0.654, 0.068, 0.050, 0.044],
    [side * 0.100, 0.594, 0.065, 0.052, 0.046],
    [side * 0.094, 0.520, 0.052, 0.045, 0.041],
    [side * 0.085, 0.450, 0.056, 0.040, 0.036],
    [side * 0.078, 0.378, 0.076, 0.036, 0.033],
    [side * 0.072, 0.308, 0.096, 0.033, 0.030],
    [side * 0.067, 0.238, 0.118, 0.029, 0.027],
    [side * 0.064, 0.178, 0.134, 0.026, 0.025],
    [side * 0.062, 0.132, 0.145, 0.025, 0.024],
    [side * 0.060, 0.095, 0.166, 0.027, 0.031],
    [side * 0.059, 0.081, 0.192, 0.024, 0.038],
    [side * 0.058, 0.078, 0.216, 0.021, 0.041],
    [side * 0.058, 0.075, 0.236, 0.017, 0.037],
    [side * 0.058, 0.072, 0.248, 0.012, 0.023],
    [side * 0.058, 0.070, 0.254, 0.005, 0.008],
  ];

  const rings: LoftRingSample[] = ctrl.map(([x, y, z, rx, ry], idx) => {
    const isPaw = idx >= 11 && idx <= 14;
    const isWrist = idx === 9 || idx === 10;
    return {
      center: [x, y, z],
      radiusX: rx,
      radiusY: ry,
      customRadius: (theta: number): number => {
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        if (isPaw) {
          let mod = 1.0;
          if (c < -0.15) {
            mod *= 0.72;
          }
          if (c > 0.05) {
            const toeWave = Math.cos(s * Math.PI * 3.6);
            mod += Math.max(0, toeWave) * 0.088 * c;
          }
          return mod;
        }
        if (isWrist) {
          return 1.0 - Math.max(0, -c) * 0.06;
        }
        return 1.0;
      },
    };
  });

  return buildOutwardLoft(rings, 12, {
    upHint: new THREE.Vector3(1, 0, 0),
    subdivide: 1,
  });
}

function createSculptedHindHaunchGeo(side: -1 | 1): THREE.BufferGeometry {
  const ctrl: readonly (readonly [number, number, number, number, number])[] = [
    [side * 0.076, 0.330, -0.095, 0.022, 0.020],
    [side * 0.112, 0.318, -0.062, 0.070, 0.056],
    [side * 0.142, 0.286, -0.012, 0.090, 0.070],
    [side * 0.152, 0.242, 0.030, 0.088, 0.070],
    [side * 0.148, 0.194, 0.020, 0.075, 0.062],
    [side * 0.142, 0.158, -0.034, 0.056, 0.050],
    [side * 0.136, 0.128, -0.094, 0.043, 0.041],
    [side * 0.130, 0.104, -0.136, 0.034, 0.033],
    [side * 0.126, 0.087, -0.114, 0.027, 0.029],
    [side * 0.124, 0.081, -0.062, 0.025, 0.029],
    [side * 0.122, 0.078, -0.010, 0.023, 0.031],
    [side * 0.120, 0.076, 0.026, 0.021, 0.036],
    [side * 0.118, 0.074, 0.054, 0.017, 0.035],
    [side * 0.117, 0.072, 0.072, 0.012, 0.023],
    [side * 0.117, 0.070, 0.080, 0.005, 0.008],
  ];

  const rings: LoftRingSample[] = ctrl.map(([x, y, z, rx, ry], idx) => {
    const isPaw = idx >= 11 && idx <= 13;
    const isThigh = idx >= 2 && idx <= 4;
    return {
      center: [x, y, z],
      radiusX: rx,
      radiusY: ry,
      customRadius: (theta: number): number => {
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        if (isPaw) {
          let mod = 1.0;
          if (c < -0.15) mod *= 0.72;
          if (c > 0.05) {
            mod += Math.max(0, Math.cos(s * Math.PI * 3.4)) * 0.08 * c;
          }
          return mod;
        }
        if (isThigh) {
          return 1.0 + Math.max(0, side * s) * 0.10;
        }
        return 1.0;
      },
    };
  });

  return buildOutwardLoft(rings, 12, {
    upHint: new THREE.Vector3(1, 0, 0),
    subdivide: 1,
  });
}

function createAnatomicalFelineHeadGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rings: LoftRingSample[] = [];
  const zSamples: readonly number[] = [
    -0.142, -0.130, -0.110, -0.084, -0.052, -0.018, 0.016, 0.048, 0.076,
    0.100, 0.120, 0.138, 0.154, 0.168, 0.179, 0.188, 0.194,
  ];

  for (let i = 0; i < zSamples.length; i += 1) {
    const z = zSamples[i]!;
    const t = (z + 0.142) / 0.336;

    let cy = 0.098;
    let rx = 0.115;
    let ry = 0.105;

    if (t < 0.56) {
      const u = t / 0.56;
      const dome = Math.sin(Math.pow(Math.max(0.01, u), 0.72) * Math.PI * 0.88);
      rx = 0.020 + dome * 0.136;
      ry = 0.020 + dome * 0.116;
      cy = 0.088 + Math.sin(u * Math.PI * 0.78) * 0.018;
    } else {
      const u = (t - 0.56) / 0.44;
      const taper = Math.pow(Math.max(0.0, 1 - u), 0.68);
      rx = 0.011 + taper * 0.132;
      ry = 0.011 + taper * 0.104;
      cy = 0.102 - u * 0.042 + Math.sin(u * Math.PI) * 0.008;
    }

    if (i === 0) {
      rx = 0.016;
      ry = 0.016;
    } else if (i === zSamples.length - 1) {
      rx = 0.009;
      ry = 0.009;
    }

    const cheekMask = Math.exp(-Math.pow((z - 0.030) / 0.064, 2));
    const orbitMask = Math.exp(-Math.pow((z - 0.098) / 0.042, 2));
    const browMask = Math.exp(-Math.pow((z - 0.088) / 0.042, 2));
    const bridgeMask = Math.exp(-Math.pow((z - 0.134) / 0.044, 2));
    const whiskerPadMask = Math.exp(-Math.pow((z - 0.162) / 0.026, 2));
    const chinMask = Math.exp(-Math.pow((z - 0.138) / 0.034, 2));

    rings.push({
      center: [0, cy, z],
      radiusX: rx,
      radiusY: ry,
      customRadius: (theta: number): number => {
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        const ac = Math.abs(c);
        let mod = 1.0;

        if (s > 0.35) {
          mod -= (s - 0.35) * 0.05;
        }

        const zygomatic = Math.exp(-Math.pow((ac - 0.94) / 0.18, 2)) * Math.exp(-Math.pow((s + 0.20) / 0.30, 2));
        mod += cheekMask * zygomatic * 0.16;

        const orbitHollow = Math.exp(-Math.pow((ac - 0.70) / 0.28, 2)) * Math.exp(-Math.pow((s - 0.24) / 0.28, 2));
        mod -= orbitMask * orbitHollow * 0.20;

        const browRidge = Math.exp(-Math.pow((ac - 0.50) / 0.26, 2)) * Math.exp(-Math.pow((s - 0.72) / 0.20, 2));
        mod += browMask * browRidge * 0.08;

        const noseBridge = Math.exp(-Math.pow(ac / 0.26, 2)) * Math.max(0, s);
        mod += bridgeMask * noseBridge * 0.16;

        const whiskerPad = Math.exp(-Math.pow((ac - 0.62) / 0.28, 2)) * Math.exp(-Math.pow((s + 0.36) / 0.34, 2));
        const philtrumDip = Math.exp(-Math.pow(ac / 0.20, 2)) * Math.exp(-Math.pow((s + 0.52) / 0.28, 2));
        mod += whiskerPadMask * (whiskerPad * 0.24 - philtrumDip * 0.12);

        const chinProj = Math.exp(-Math.pow(ac / 0.34, 2)) * Math.max(0, -s - 0.55);
        mod += chinMask * chinProj * 0.20;

        return Math.max(0.50, mod);
      },
    });
  }

  parts.push(
    buildOutwardLoft(rings, 18, {
      upHint: new THREE.Vector3(0, 1, 0),
      subdivide: 1,
    }),
  );

  const noseRings: LoftRingSample[] = [
    { center: [0, 0.068, 0.176], radiusX: 0.011, radiusY: 0.009 },
    { center: [0, 0.070, 0.186], radiusX: 0.022, radiusY: 0.015, pinchBottom: 0.44 },
    { center: [0, 0.067, 0.195], radiusX: 0.019, radiusY: 0.012, pinchBottom: 0.54 },
    { center: [0, 0.065, 0.201], radiusX: 0.005, radiusY: 0.004 },
  ];
  parts.push(
    buildOutwardLoft(noseRings, 12, {
      upHint: new THREE.Vector3(0, 1, 0),
      subdivide: 1,
    }),
  );

  for (const side of [-1, 1] as const) {
    const upperPts = [
      new THREE.Vector3(-0.044, -0.003, -0.001),
      new THREE.Vector3(-0.016, 0.022, 0.013),
      new THREE.Vector3(0.016, 0.024, 0.014),
      new THREE.Vector3(0.050, 0.005, -0.001),
    ];
    const upperLid = buildCurvedTubeLoft(
      upperPts,
      [0.0036, 0.0064, 0.0066, 0.0042],
      10,
      6,
      new THREE.Vector3(0, 0, 1),
    );
    const lowerPts = [
      new THREE.Vector3(-0.041, -0.006, -0.001),
      new THREE.Vector3(0.0, -0.026, 0.012),
      new THREE.Vector3(0.043, -0.004, -0.001),
    ];
    const lowerLid = buildCurvedTubeLoft(
      lowerPts,
      [0.0026, 0.0038, 0.0028],
      8,
      6,
      new THREE.Vector3(0, 0, 1),
    );

    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(side * 0.066, 0.108, 0.141),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, side * 0.44, side * 0.18)),
      new THREE.Vector3(side, 1, 1),
    );
    upperLid.applyMatrix4(m);
    lowerLid.applyMatrix4(m);
    if (side < 0) {
      flipWindingOutward(upperLid);
      flipWindingOutward(lowerLid);
    }
    parts.push(upperLid, lowerLid);
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createAlmondCorneaGeo(width: number, height: number, domeDepth: number): THREE.BufferGeometry {
  const uSegs = 14;
  const vSegs = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= vSegs; iv += 1) {
    const v = iv / vSegs;
    const ny = v * 2 - 1;
    for (let iu = 0; iu <= uSegs; iu += 1) {
      const u = iu / uSegs;
      const nx = u * 2 - 1;
      const almond = Math.max(0.05, Math.cos(nx * Math.PI * 0.48));
      const x = nx * width * 0.5;
      const y = ny * height * 0.5 * almond;
      const dome = Math.max(0, 1 - nx * nx * 0.64 - ny * ny * 0.52) * domeDepth;
      positions.push(x, y, dome);
      uvs.push(u, v);
    }
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv += 1) {
    for (let iu = 0; iu < uSegs; iu += 1) {
      const a = iv * stride + iu;
      const b = iv * stride + iu + 1;
      const c = (iv + 1) * stride + iu + 1;
      const d = (iv + 1) * stride + iu;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createMergedEyesGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const eye = createAlmondCorneaGeo(0.086, 0.052, 0.017);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(side * 0.066, 0.108, 0.139),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, side * 0.44, side * 0.18)),
      new THREE.Vector3(1, 1, 1),
    );
    eye.applyMatrix4(m);
    parts.push(eye);
  }
  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createSculptedCatEarShellGeo(side: -1 | 1): THREE.BufferGeometry {
  const rings: LoftRingSample[] = [];
  const hSegs = 12;
  const baseWidth = 0.074;
  const height = 0.268;

  for (let i = 0; i <= hSegs; i += 1) {
    const t = i / hSegs;
    const taper = Math.pow(Math.max(0.015, 1 - t), 0.76);
    const rootSeat = t < 0.12 ? 0.86 + (t / 0.12) * 0.14 : 1.0;
    const tipSweepX = side * (Math.sin(t * Math.PI * 0.75) * 0.015 - Math.pow(t, 2.0) * 0.008);
    const tipSweepZ = -Math.pow(t, 1.45) * 0.026 + Math.sin(t * Math.PI) * 0.012;
    const y = -0.022 + t * height;
    const rx = i === hSegs ? 0.003 : Math.max(0.005, baseWidth * taper * rootSeat);
    const ry = i === hSegs ? 0.003 : Math.max(0.004, baseWidth * 0.58 * taper * rootSeat);
    const scoopAmt = Math.sin(t * Math.PI * 0.92) * 0.74;

    rings.push({
      center: [tipSweepX, y, tipSweepZ],
      radiusX: rx,
      radiusY: ry,
      customRadius: (theta: number): number => {
        const s = Math.sin(theta);
        const c = Math.cos(theta);
        let mod = 1.0;
        if (s < 0) {
          const front = -s;
          const centerCavity = Math.exp(-Math.pow(c / 0.66, 2));
          mod -= front * centerCavity * scoopAmt;
        } else {
          mod += s * 0.20;
        }
        const lateralCurve = side * c > 0 ? 1.14 : 0.92;
        return Math.max(0.14, mod * lateralCurve);
      },
    });
  }

  const ear = buildOutwardLoft(rings, 14, {
    upHint: new THREE.Vector3(0, 0, -1),
    subdivide: 1,
  });
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(side * 0.088, 0.014, -0.012),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, side * 0.22, -side * 0.22)),
    new THREE.Vector3(1, 1, 1),
  );
  ear.applyMatrix4(m);
  return ear;
}

function createMergedEarsObsidianGeo(): THREE.BufferGeometry {
  const left = createSculptedCatEarShellGeo(1);
  const right = createSculptedCatEarShellGeo(-1);
  const merged = mergeSculptGeometries([left, right]);
  left.dispose();
  right.dispose();
  return merged;
}

function createMergedInnerEarVelvetGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const uSegs = 10;
  const vSegs = 10;

  for (const side of [-1, 1] as const) {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let iv = 0; iv <= vSegs; iv += 1) {
      const t = iv / vSegs;
      const taper = Math.pow(Math.max(0.04, 1 - t), 0.82);
      const halfW = 0.042 * taper * Math.sin(Math.min(1, t * 2.1) * Math.PI * 0.5);
      const y = 0.026 + t * 0.200;
      const zCenter = 0.026 - Math.pow(t, 1.45) * 0.024 + Math.sin(t * Math.PI) * 0.011;
      const xCenter = side * (Math.sin(t * Math.PI * 0.75) * 0.013 - Math.pow(t, 2.0) * 0.006);

      for (let iu = 0; iu <= uSegs; iu += 1) {
        const u = iu / uSegs;
        const nx = u * 2 - 1;
        const x = xCenter + nx * halfW;
        const recess = (1 - nx * nx) * 0.009 * Math.sin(t * Math.PI);
        const z = zCenter - recess;
        positions.push(x, y, z);
        uvs.push(u, t);
      }
    }

    const stride = uSegs + 1;
    for (let iv = 0; iv < vSegs; iv += 1) {
      for (let iu = 0; iu < uSegs; iu += 1) {
        const a = iv * stride + iu;
        const b = iv * stride + iu + 1;
        const c = (iv + 1) * stride + iu + 1;
        const d = (iv + 1) * stride + iu;
        indices.push(a, b, d, b, c, d);
      }
    }

    const inner = new THREE.BufferGeometry();
    inner.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    inner.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    inner.setIndex(indices);
    inner.computeVertexNormals();

    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(side * 0.088, 0.014, -0.012),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, side * 0.22, -side * 0.22)),
      new THREE.Vector3(1, 1, 1),
    );
    inner.applyMatrix4(m);
    parts.push(inner);
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createEarGoldFiligreeGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  for (const side of [-1, 1] as const) {
    const rimPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i += 1) {
      const t = 0.14 + (i / 10) * 0.80;
      const taper = Math.pow(Math.max(0.02, 1 - t), 0.76);
      const x = side * (0.074 * taper * 1.05 + Math.sin(t * Math.PI * 0.75) * 0.015 - Math.pow(t, 2.0) * 0.008);
      const y = -0.020 + t * 0.268;
      const z = 0.006 - Math.pow(t, 1.45) * 0.026 + Math.sin(t * Math.PI) * 0.012;
      rimPts.push(new THREE.Vector3(x, y, z));
    }
    const trim = buildCurvedTubeLoft(
      rimPts,
      [0.0052, 0.0046, 0.0038, 0.0026],
      16,
      6,
      new THREE.Vector3(0, 0, 1),
    );
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(side * 0.088, 0.014, -0.012),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, side * 0.22, -side * 0.22)),
      new THREE.Vector3(1, 1, 1),
    );
    trim.applyMatrix4(m);
    parts.push(trim);

    const tuftPts = [
      new THREE.Vector3(side * 0.006, 0.242, -0.024),
      new THREE.Vector3(side * 0.011, 0.270, -0.030),
      new THREE.Vector3(side * 0.016, 0.296, -0.036),
    ];
    const tuft = buildCurvedTubeLoft(
      tuftPts,
      [0.0046, 0.0032, 0.0014],
      8,
      6,
      new THREE.Vector3(0, 0, 1),
    );
    tuft.applyMatrix4(m);
    parts.push(tuft);
  }

  for (const [yCuff, radCuff, rotZ] of [
    [0.098, 0.022, 0.28],
    [0.130, 0.018, 0.34],
  ] as const) {
    const cuff = buildClosedBeveledRingGeo(radCuff, radCuff * 0.78, 0.0060, 0.0048, 20);
    const mLocal = new THREE.Matrix4().compose(
      new THREE.Vector3(0.056, yCuff, -0.002),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, 0.45, rotZ)),
      new THREE.Vector3(1, 1, 1),
    );
    const mEar = new THREE.Matrix4().compose(
      new THREE.Vector3(0.088, 0.014, -0.012),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, 0.22, -0.22)),
      new THREE.Vector3(1, 1, 1),
    );
    cuff.applyMatrix4(mLocal);
    cuff.applyMatrix4(mEar);
    parts.push(cuff);
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createHeadGoldCrestGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const crest = buildDiamondGemGeo(0.0115, 0.022, 0.008, 6);
  const mCrest = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0.159, 0.161),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.62, 0, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  crest.applyMatrix4(mCrest);
  parts.push(crest);

  const crescentPts = [
    new THREE.Vector3(-0.026, 0.154, 0.161),
    new THREE.Vector3(-0.013, 0.144, 0.169),
    new THREE.Vector3(0.0, 0.140, 0.172),
    new THREE.Vector3(0.013, 0.144, 0.169),
    new THREE.Vector3(0.026, 0.154, 0.161),
  ];
  parts.push(
    buildCurvedTubeLoft(
      crescentPts,
      [0.0018, 0.0030, 0.0034, 0.0030, 0.0018],
      10,
      5,
      new THREE.Vector3(0, 0, 1),
    ),
  );

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createSweepingFelineTailGeo(): THREE.BufferGeometry {
  const ctrlPts = [
    new THREE.Vector3(0.0, 0.020, 0.055),
    new THREE.Vector3(0.115, -0.022, -0.048),
    new THREE.Vector3(0.258, 0.014, -0.024),
    new THREE.Vector3(0.366, 0.168, 0.025),
    new THREE.Vector3(0.405, 0.415, 0.058),
    new THREE.Vector3(0.344, 0.628, 0.128),
    new THREE.Vector3(0.378, 0.742, 0.194),
    new THREE.Vector3(0.414, 0.780, 0.222),
  ];
  const curve = new THREE.CatmullRomCurve3(ctrlPts);
  const segs = 23;
  const rings: LoftRingSample[] = [];

  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const baseR = THREE.MathUtils.lerp(0.050, 0.017, Math.pow(t, 0.78));
    const plushTip = Math.exp(-Math.pow((t - 0.88) / 0.14, 2)) * 0.0055;
    let r = baseR + plushTip;
    if (i === 0) r *= 0.65;
    if (i === segs) r = 0.004;
    rings.push({
      center: [p.x, p.y, p.z],
      radiusX: r,
      radiusY: r * 1.04,
    });
  }

  return buildOutwardLoft(rings, 14, {
    upHint: new THREE.Vector3(0, 0, -1),
    subdivide: 1,
  });
}

function createBodyGoldOrnamentsGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const upperCenter = new THREE.Vector3(0, 0.838, 0.104);
  const upperEuler = new THREE.Euler(0.22, 0, 0);
  const upperQuat = new THREE.Quaternion().setFromEuler(upperEuler);
  const upperRx = 0.098;
  const upperRz = 0.108;

  const lowerCenter = new THREE.Vector3(0, 0.774, 0.112);
  const lowerEuler = new THREE.Euler(0.28, 0, 0);
  const lowerQuat = new THREE.Quaternion().setFromEuler(lowerEuler);
  const lowerRx = 0.132;
  const lowerRz = 0.144;

  const upperCollar = buildClosedBeveledRingGeo(upperRx, upperRz, 0.014, 0.010, 42);
  upperCollar.applyMatrix4(
    new THREE.Matrix4().compose(upperCenter, upperQuat, new THREE.Vector3(1, 1, 1)),
  );
  parts.push(upperCollar);

  const lowerCollar = buildClosedBeveledRingGeo(lowerRx, lowerRz, 0.016, 0.011, 46);
  lowerCollar.applyMatrix4(
    new THREE.Matrix4().compose(lowerCenter, lowerQuat, new THREE.Vector3(1, 1, 1)),
  );
  parts.push(lowerCollar);

  const evalRingPt = (
    center: THREE.Vector3,
    quat: THREE.Quaternion,
    rx: number,
    rz: number,
    ang: number,
  ): THREE.Vector3 => {
    return new THREE.Vector3(Math.sin(ang) * rx, 0, Math.cos(ang) * rz)
      .applyQuaternion(quat)
      .add(center);
  };

  const strutCount = 10;
  for (let i = 0; i < strutCount; i += 1) {
    const ang = (i / strutCount) * Math.PI * 2;
    const pTop = evalRingPt(upperCenter, upperQuat, upperRx, upperRz, ang);
    const pBot = evalRingPt(lowerCenter, lowerQuat, lowerRx, lowerRz, ang);
    const pMid = pTop.clone().lerp(pBot, 0.5);
    const outDir = new THREE.Vector3(Math.sin(ang), 0.14, Math.cos(ang)).normalize();
    pMid.addScaledVector(outDir, 0.008);
    parts.push(
      buildCurvedTubeLoft(
        [pTop, pMid, pBot],
        [0.0046, 0.0038, 0.0050],
        6,
        5,
        new THREE.Vector3(0, 1, 0),
        1.0,
        false,
      ),
    );
  }

  for (let i = -2; i <= 2; i += 1) {
    const angA = (i / strutCount) * Math.PI * 2;
    const angB = ((i + 0.5) / strutCount) * Math.PI * 2;
    const pTop = evalRingPt(upperCenter, upperQuat, upperRx, upperRz, angA);
    const pBot = evalRingPt(lowerCenter, lowerQuat, lowerRx, lowerRz, angB);
    parts.push(
      buildCurvedTubeLoft(
        [pTop, pTop.clone().lerp(pBot, 0.5), pBot],
        [0.0032, 0.0028, 0.0032],
        5,
        5,
        new THREE.Vector3(0, 1, 0),
        1.0,
        false,
      ),
    );
  }

  const bezelPts = [
    new THREE.Vector3(0, 0.746, 0.246),
    new THREE.Vector3(0.032, 0.702, 0.252),
    new THREE.Vector3(0, 0.656, 0.242),
    new THREE.Vector3(-0.032, 0.702, 0.252),
    new THREE.Vector3(0, 0.746, 0.246),
  ];
  for (let i = 0; i < 4; i += 1) {
    const a = bezelPts[i]!;
    const b = bezelPts[i + 1]!;
    const mid = a.clone().lerp(b, 0.5);
    mid.z += 0.004;
    parts.push(
      buildCurvedTubeLoft(
        [a, mid, b],
        [0.0050, 0.0054, 0.0050],
        6,
        6,
        new THREE.Vector3(0, 0, 1),
        1.0,
        false,
      ),
    );
  }

  for (const side of [-1, 1] as const) {
    const anklet = buildClosedBeveledRingGeo(0.030, 0.032, 0.0075, 0.0068, 22);
    anklet.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(side * 0.062, 0.132, 0.145),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.14, 0, -side * 0.08)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    parts.push(anklet);
  }

  const plinthOuter = buildClosedBeveledRingGeo(0.305, 0.305, 0.020, 0.013, 52);
  plinthOuter.translate(0, 0.060, 0.015);
  parts.push(plinthOuter);

  const plinthInner = buildClosedBeveledRingGeo(0.242, 0.242, 0.009, 0.008, 44);
  plinthInner.translate(0, 0.061, 0.015);
  parts.push(plinthInner);

  for (let i = 0; i < 12; i += 1) {
    const ang = (i / 12) * Math.PI * 2;
    const isCardinal = i % 3 === 0;
    const node = buildDiamondGemGeo(
      isCardinal ? 0.016 : 0.009,
      isCardinal ? 0.0085 : 0.0065,
      isCardinal ? 0.016 : 0.009,
      6,
    );
    const rad = isCardinal ? 0.308 : 0.304;
    node.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(ang) * rad, 0.065, 0.015 + Math.sin(ang) * rad),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ang),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    parts.push(node);
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createBodyAmethystGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const pendant = buildDiamondGemGeo(0.023, 0.036, 0.015, 8);
  pendant.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(0, 0.702, 0.248),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, 0, 0)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  parts.push(pendant);

  const plinthDisc = buildParametricDiscGeo(0.238, 0.011, 36);
  plinthDisc.translate(0, 0.058, 0.015);
  parts.push(plinthDisc);

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createNeckOrbitAstrolabeGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(buildClosedBeveledRingGeo(0.242, 0.242, 0.0095, 0.0058, 48));

  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2;
    const pip = buildDiamondGemGeo(0.0115, 0.0115, 0.0115, 6);
    pip.translate(Math.cos(ang) * 0.242, 0, Math.sin(ang) * 0.242);
    parts.push(pip);
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createEventHorizonCoreGeo(radius = 0.056): THREE.BufferGeometry {
  const rings: LoftRingSample[] = [];
  const latSegs = 14;
  for (let i = 0; i <= latSegs; i += 1) {
    const phi = (i / latSegs) * Math.PI;
    const y = -Math.cos(phi) * radius;
    const r = Math.max(0.002, Math.sin(phi) * radius);
    rings.push({
      center: [0, y, 0],
      radiusX: r,
      radiusY: r,
    });
  }
  return buildOutwardLoft(rings, 22, {
    upHint: new THREE.Vector3(0, 0, -1),
  });
}

function buildRelativisticAnnulusGeo(
  innerR: number,
  outerR: number,
  radialSegs: number,
  ringSegs: number,
  layerOffset: number,
  warpAmp: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let ir = 0; ir <= ringSegs; ir += 1) {
    const rt = ir / ringSegs;
    const r = THREE.MathUtils.lerp(innerR, outerR, rt);
    const vCoord = layerOffset + rt * 0.46;
    for (let ia = 0; ia <= radialSegs; ia += 1) {
      const u = ia / radialSegs;
      const ang = u * Math.PI * 2;
      const warp = Math.sin(ang * 2.0) * warpAmp * Math.sin(rt * Math.PI);
      positions.push(Math.cos(ang) * r, warp, Math.sin(ang) * r);
      uvs.push(u, vCoord);
    }
  }

  const stride = radialSegs + 1;
  for (let ir = 0; ir < ringSegs; ir += 1) {
    for (let ia = 0; ia < radialSegs; ia += 1) {
      const a = ir * stride + ia;
      const b = (ir + 1) * stride + ia;
      const c = (ir + 1) * stride + ia + 1;
      const d = ir * stride + ia + 1;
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

function createDualAccretionDisksGeo(): THREE.BufferGeometry {
  const primary = buildRelativisticAnnulusGeo(0.062, 0.186, 44, 6, 0.02, 0.008);
  primary.applyMatrix4(
    new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.36, 0.18, -0.32)),
  );

  const secondary = buildRelativisticAnnulusGeo(0.066, 0.148, 40, 5, 0.52, 0.011);
  secondary.applyMatrix4(
    new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.94, 0.40, 0.56)),
  );

  const merged = mergeSculptGeometries([primary, secondary]);
  primary.dispose();
  secondary.dispose();
  return merged;
}

function createSingularityCaliperGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const ring = buildClosedBeveledRingGeo(0.126, 0.126, 0.0072, 0.0046, 40);
  ring.applyMatrix4(
    new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.76, 0.22, 0.42)),
  );
  parts.push(ring);

  for (const sign of [-1, 1] as const) {
    const bead = buildDiamondGemGeo(0.0095, 0.0095, 0.0095, 6);
    const p = new THREE.Vector3(sign * 0.126, 0, 0).applyEuler(new THREE.Euler(0.76, 0.22, 0.42));
    bead.translate(p.x, p.y, p.z);
    parts.push(bead);
  }

  const merged = mergeSculptGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

function createFelineAmberVioletEyeShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uDilate: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uDilate;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float almond = p.y * p.y / max(0.04, pow(max(0.0, cos(p.x * 1.48)), 1.55)) + p.x * p.x * 0.80;
        if (almond > 1.03) discard;

        float r = length(vec2(p.x * 0.86, p.y * 1.12));
        float angle = atan(p.y, p.x);
        float fibers = 0.5 + 0.5 * sin(angle * 28.0 + sin(r * 15.0) * 1.6);
        float microFibers = 0.5 + 0.5 * cos(angle * 46.0 - r * 12.0);

        float slitHalfW = 0.105 + uDilate * 0.085;
        float slitShape = abs(p.x) / max(0.015, slitHalfW * sqrt(max(0.0, 1.0 - p.y * p.y * 1.06)));
        float pupilMask = 1.0 - smoothstep(0.80, 1.04, slitShape);

        vec3 innerChampagne = vec3(1.00, 0.94, 0.74);
        vec3 warmAmber = vec3(0.92, 0.66, 0.28);
        vec3 violetRim = vec3(0.62, 0.42, 0.86);

        vec3 iris = mix(innerChampagne, warmAmber, smoothstep(0.14, 0.54, r));
        iris = mix(iris, violetRim, smoothstep(0.56, 0.92, r));
        iris *= 0.88 + 0.16 * fibers + 0.08 * microFibers;

        float limbal = smoothstep(0.76, 1.02, almond);
        iris = mix(iris, vec3(0.06, 0.04, 0.11), limbal * 0.92);

        float upperShadow = smoothstep(0.22, 0.90, p.y);
        iris *= 1.0 - upperShadow * 0.34;

        vec3 pupilCol = vec3(0.02, 0.015, 0.04);
        vec3 col = mix(iris, pupilCol, pupilMask);

        float specMain = exp(-pow(length(p - vec2(0.24, 0.28)) * 7.6, 2.0)) * 0.74;
        float specSub = exp(-pow(length(p - vec2(-0.26, -0.18)) * 10.5, 2.0)) * 0.24;
        float fresnelCoat = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 3.0) * 0.22;
        col += vec3(1.0, 0.97, 0.90) * (specMain + specSub) + vec3(0.76, 0.66, 0.96) * fresnelCoat;

        float shimmer = 1.06 + 0.06 * sin(uTime * 2.2) + uDilate * 0.20;
        gl_FragColor = vec4(col * shimmer, 1.0);
      }
    `,
  });
}

function createEventHorizonVoidShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPulse;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float rim = pow(1.0 - ndv, 4.4);
        float outerPhoton = pow(1.0 - ndv, 8.2);
        vec3 voidCore = vec3(0.006, 0.005, 0.014);
        vec3 violetLens = vec3(0.56, 0.36, 0.88) * rim * (0.72 + 0.14 * sin(uTime * 2.6));
        vec3 goldEinstein = vec3(0.96, 0.78, 0.44) * outerPhoton * (1.25 + uPulse * 0.45);
        gl_FragColor = vec4(voidCore + violetLens + goldEinstein, 1.0);
      }
    `,
  });
}

function createDualRelativisticAccretionShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBoost: { value: 1.0 },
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
      varying vec2 vUv;

      void main() {
        float isSecondary = step(0.5, vUv.y);
        float rt = clamp((vUv.y - mix(0.02, 0.52, isSecondary)) / 0.46, 0.0, 1.0);
        float ang = vUv.x * 6.2831853;

        float dir = mix(1.0, -1.35, isSecondary);
        float spin = ang - uTime * 2.2 * dir + 3.4 / max(0.28, rt + 0.25);
        float spiralA = 0.5 + 0.5 * sin(spin * 3.0);
        float spiralB = 0.5 + 0.5 * cos(spin * 5.0 - rt * 11.0 + uTime * 1.4 * dir);
        float streaks = 0.54 + 0.46 * (spiralA * 0.62 + spiralB * 0.38);
        float doppler = 0.78 + 0.32 * cos(ang - mix(0.55, -0.85, isSecondary));

        float photonRing = exp(-pow((rt - 0.12) * 10.5, 2.0));
        float radialFade = smoothstep(0.0, 0.14, rt) * smoothstep(1.0, 0.22, rt);

        vec3 hotIvory = vec3(1.00, 0.94, 0.80);
        vec3 champagneGold = vec3(0.90, 0.68, 0.34);
        vec3 cosmicAmethyst = vec3(0.58, 0.36, 0.88);

        vec3 col = mix(champagneGold, cosmicAmethyst, smoothstep(0.20, 0.86, rt));
        col = mix(col, hotIvory, photonRing * 0.86);
        col *= streaks * doppler * mix(1.0, 0.78, isSecondary) * uBoost;

        float alpha = clamp((radialFade * streaks * 0.78 + photonRing * 0.88) * mix(1.0, 0.82, isSecondary), 0.0, 0.95);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function buildSingularityMewSculpt(ctx: TacticianSculptContext): TacticianSculptResult {
  const velvetNormalTex = ctx.trackTex(createVelvetMicroNormalTexture(128));

  const obsidianVelvetMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x141622),
      emissive: new THREE.Color(0x0c0a1a),
      emissiveIntensity: 0.28,
      normalMap: velvetNormalTex,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughness: 0.48,
      metalness: 0.14,
      sheen: 0.74,
      sheenColor: new THREE.Color(0x6f5fa8),
      sheenRoughness: 0.42,
      clearcoat: 0.24,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.95,
    }),
  );

  const innerEarVelvetMat = ctx.trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x2a1f42),
      emissive: new THREE.Color(0x18102c),
      emissiveIntensity: 0.26,
      roughness: 0.76,
      metalness: 0.05,
      sheen: 0.82,
      sheenColor: new THREE.Color(0x9b82d6),
      sheenRoughness: 0.50,
      side: THREE.DoubleSide,
    }),
  );

  const champagneGoldMat = ctx.trackMat(createSatinChampagneMaterial(ctx.materials));

  const amethystCrystalMat = ctx.trackMat(
    createSculptSssMaterial({
      baseColor: 0x7b4dd8,
      deepColor: 0x26124d,
      sssColor: 0xd4b2ff,
      rimColor: 0xf4dcff,
      opacity: 0.92,
      sssStrength: 0.95,
      fresnelPower: 2.6,
      sheenStrength: 0.36,
      emissiveBoost: 0.22,
    }),
  );

  const felineEyeMat = ctx.trackMat(createFelineAmberVioletEyeShader());
  const eventHorizonMat = ctx.trackMat(createEventHorizonVoidShader());
  const accretionDiskMat = ctx.trackMat(createDualRelativisticAccretionShader());

  const bodyPivot = new THREE.Group();
  ctx.visualPivot.add(bodyPivot);

  const torsoGeo = createUnifiedFelineTorsoAndNeckGeo();
  const foreLeftGeo = createSculptedForelimbGeo(1);
  const foreRightGeo = createSculptedForelimbGeo(-1);
  const hindLeftGeo = createSculptedHindHaunchGeo(1);
  const hindRightGeo = createSculptedHindHaunchGeo(-1);
  const bodyObsidianGeo = ctx.trackGeo(
    mergeSculptGeometries([torsoGeo, foreLeftGeo, foreRightGeo, hindLeftGeo, hindRightGeo]),
  );
  torsoGeo.dispose();
  foreLeftGeo.dispose();
  foreRightGeo.dispose();
  hindLeftGeo.dispose();
  hindRightGeo.dispose();

  const bodyObsidianMesh = new THREE.Mesh(bodyObsidianGeo, obsidianVelvetMat);
  bodyObsidianMesh.castShadow = true;
  bodyObsidianMesh.receiveShadow = true;
  bodyPivot.add(bodyObsidianMesh);

  const bodyGoldGeo = ctx.trackGeo(createBodyGoldOrnamentsGeo());
  const bodyGoldMesh = new THREE.Mesh(bodyGoldGeo, champagneGoldMat);
  bodyGoldMesh.castShadow = true;
  bodyGoldMesh.receiveShadow = true;
  bodyPivot.add(bodyGoldMesh);

  const bodyAmethystGeo = ctx.trackGeo(createBodyAmethystGeo());
  const bodyAmethystMesh = new THREE.Mesh(bodyAmethystGeo, amethystCrystalMat);
  bodyAmethystMesh.castShadow = false;
  bodyAmethystMesh.receiveShadow = true;
  bodyPivot.add(bodyAmethystMesh);

  const neckOrbitPivot = new THREE.Group();
  neckOrbitPivot.position.set(0, 0.792, 0.104);
  neckOrbitPivot.rotation.set(0.28, 0, -0.14);
  bodyPivot.add(neckOrbitPivot);

  const neckOrbitGeo = ctx.trackGeo(createNeckOrbitAstrolabeGeo());
  const neckOrbitMesh = new THREE.Mesh(neckOrbitGeo, champagneGoldMat);
  neckOrbitPivot.add(neckOrbitMesh);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.908, 0.106);
  bodyPivot.add(headPivot);

  const headObsidianGeo = ctx.trackGeo(createAnatomicalFelineHeadGeo());
  const headObsidianMesh = new THREE.Mesh(headObsidianGeo, obsidianVelvetMat);
  headObsidianMesh.castShadow = true;
  headObsidianMesh.receiveShadow = true;
  headPivot.add(headObsidianMesh);

  const headEyesGeo = ctx.trackGeo(createMergedEyesGeo());
  const headEyesMesh = new THREE.Mesh(headEyesGeo, felineEyeMat);
  headEyesMesh.renderOrder = 3;
  headPivot.add(headEyesMesh);
  ctx.bloomTargets.push(headEyesMesh);

  const headGoldGeo = ctx.trackGeo(createHeadGoldCrestGeo());
  const headGoldMesh = new THREE.Mesh(headGoldGeo, champagneGoldMat);
  headPivot.add(headGoldMesh);

  const earsPivot = new THREE.Group();
  earsPivot.position.set(0, 0.152, 0.008);
  headPivot.add(earsPivot);

  const earsObsidianGeo = ctx.trackGeo(createMergedEarsObsidianGeo());
  const earsObsidianMesh = new THREE.Mesh(earsObsidianGeo, obsidianVelvetMat);
  earsObsidianMesh.castShadow = true;
  earsObsidianMesh.receiveShadow = true;
  earsPivot.add(earsObsidianMesh);

  const earsInnerGeo = ctx.trackGeo(createMergedInnerEarVelvetGeo());
  const earsInnerMesh = new THREE.Mesh(earsInnerGeo, innerEarVelvetMat);
  earsPivot.add(earsInnerMesh);

  const earsGoldGeo = ctx.trackGeo(createEarGoldFiligreeGeo());
  const earsGoldMesh = new THREE.Mesh(earsGoldGeo, champagneGoldMat);
  earsPivot.add(earsGoldMesh);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.165, -0.214);
  bodyPivot.add(tailPivot);

  const tailObsidianGeo = ctx.trackGeo(createSweepingFelineTailGeo());
  const tailObsidianMesh = new THREE.Mesh(tailObsidianGeo, obsidianVelvetMat);
  tailObsidianMesh.castShadow = true;
  tailObsidianMesh.receiveShadow = true;
  tailPivot.add(tailObsidianMesh);

  const singularityBasePos = new THREE.Vector3(0.41, 1.095, 0.032);
  const singularityGroup = new THREE.Group();
  singularityGroup.position.copy(singularityBasePos);
  ctx.visualPivot.add(singularityGroup);

  const singularityCoreGeo = ctx.trackGeo(createEventHorizonCoreGeo(0.056));
  const singularityCoreMesh = new THREE.Mesh(singularityCoreGeo, eventHorizonMat);
  singularityCoreMesh.renderOrder = 3;
  singularityGroup.add(singularityCoreMesh);

  const singularityDiskGeo = ctx.trackGeo(createDualAccretionDisksGeo());
  const singularityDiskMesh = new THREE.Mesh(singularityDiskGeo, accretionDiskMat);
  singularityDiskMesh.renderOrder = 4;
  singularityGroup.add(singularityDiskMesh);
  ctx.bloomTargets.push(singularityDiskMesh);

  const caliperPivot = new THREE.Group();
  singularityGroup.add(caliperPivot);

  const singularityCaliperGeo = ctx.trackGeo(createSingularityCaliperGeo());
  const singularityCaliperMesh = new THREE.Mesh(singularityCaliperGeo, champagneGoldMat);
  caliperPivot.add(singularityCaliperMesh);

  return {
    update(_dt: number, elapsedSec: number, emoteRatio: number): void {
      const emoteBell = emoteRatio > 0 && emoteRatio < 1 ? Math.sin(emoteRatio * Math.PI) : 0;

      felineEyeMat.uniforms['uTime']!.value = elapsedSec;
      felineEyeMat.uniforms['uDilate']!.value = emoteBell;
      eventHorizonMat.uniforms['uTime']!.value = elapsedSec;
      eventHorizonMat.uniforms['uPulse']!.value = emoteBell;
      accretionDiskMat.uniforms['uTime']!.value = elapsedSec;
      accretionDiskMat.uniforms['uBoost']!.value = 1.0 + emoteBell * 0.48;

      const breath = Math.sin(elapsedSec * 2.1);
      bodyPivot.scale.set(1 + breath * 0.010, 1 + breath * 0.008 + emoteBell * 0.032, 1 + breath * 0.011);
      bodyPivot.position.y = Math.max(0, breath * 0.004) + emoteBell * 0.024;

      headPivot.rotation.y = Math.sin(elapsedSec * 0.88) * 0.095 + Math.sin(emoteRatio * Math.PI * 2) * emoteBell * 0.14;
      headPivot.rotation.z = Math.sin(elapsedSec * 1.28) * 0.042;
      headPivot.rotation.x = Math.sin(elapsedSec * 1.05) * 0.026 - emoteBell * 0.095;

      const twitchPulse = Math.pow(Math.max(0, Math.sin(elapsedSec * 1.7 + 0.6)), 12);
      earsPivot.rotation.x = Math.sin(elapsedSec * 2.4) * 0.022 + twitchPulse * 0.055 + emoteBell * 0.068;
      earsPivot.rotation.z = twitchPulse * 0.035;

      tailPivot.rotation.y = Math.sin(elapsedSec * 1.55) * (0.115 + emoteBell * 0.16);
      tailPivot.rotation.z = Math.cos(elapsedSec * 1.18) * 0.042 + emoteBell * 0.065;
      tailPivot.rotation.x = Math.sin(elapsedSec * 0.92) * 0.028;

      neckOrbitPivot.rotation.y = elapsedSec * 0.62;
      neckOrbitPivot.rotation.z = -0.14 + Math.sin(elapsedSec * 0.9) * 0.035;

      const orbitPhase = elapsedSec * 1.15;
      singularityGroup.position.set(
        singularityBasePos.x + Math.cos(orbitPhase) * 0.024 + Math.sin(elapsedSec * 1.55) * 0.028,
        singularityBasePos.y + Math.sin(orbitPhase * 1.35) * 0.026 + emoteBell * 0.065,
        singularityBasePos.z + Math.sin(orbitPhase) * 0.022,
      );
      singularityGroup.scale.setScalar(1.0 + Math.sin(elapsedSec * 2.6) * 0.038 + emoteBell * 0.18);
      singularityDiskMesh.rotation.y = elapsedSec * 0.42;

      caliperPivot.rotation.y = -elapsedSec * 1.08;
      caliperPivot.rotation.z = Math.sin(elapsedSec * 0.84) * 0.24;
    },
  };
}
