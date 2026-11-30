import * as THREE from 'three';
import { LoopSubdivision } from 'three-subdivide';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createSoftSssMaterial, type PbrMaterialLibrary } from './pbrMaterials.js';

export interface TacticianSculptContext {
  readonly materials: PbrMaterialLibrary;
  readonly visualPivot: THREE.Group;
  readonly bloomTargets: THREE.Object3D[];
  trackGeo<T extends THREE.BufferGeometry>(g: T): T;
  trackMat<T extends THREE.Material>(m: T): T;
  trackTex<T extends THREE.Texture>(t: T): T;
}

export interface TacticianSculptResult {
  readonly update: (dt: number, elapsedSec: number, emoteRatio: number) => void;
}

export interface LoftRingSample {
  readonly center: readonly [number, number, number];
  readonly tangent?: readonly [number, number, number];
  readonly radiusX: number;
  readonly radiusY: number;
  readonly pinchTop?: number;
  readonly pinchBottom?: number;
  readonly ridgeCount?: number;
  readonly ridgeAmp?: number;
  readonly ridgePhase?: number;
  readonly twistRad?: number;
  readonly customRadius?: (theta: number) => number;
}

export function normalizeGeometryForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const posCount = g.getAttribute('position').count;
  if (!g.getAttribute('uv')) {
    const uvs = new Float32Array(posCount * 2);
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      g.deleteAttribute(attrName);
    }
  }
  return g;
}

export function mergeSculptGeometries(geometries: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = geometries.map((g) => normalizeGeometryForMerge(g));
  const merged = mergeGeometries(normalized, false);
  for (const n of normalized) n.dispose();
  if (!merged) {
    throw new Error('Failed to merge tactician sculpt geometries');
  }
  merged.computeVertexNormals();
  return merged;
}

export function smoothSubdivideSculpt(
  rawGeo: THREE.BufferGeometry,
  iterations = 1,
  preserveEdges = false,
): THREE.BufferGeometry {
  const scaled = rawGeo.clone();
  scaled.scale(10, 10, 10);
  const sub = LoopSubdivision.modify(scaled, iterations, {
    split: false,
    uvSmooth: true,
    preserveEdges,
  });
  scaled.dispose();
  rawGeo.dispose();
  sub.scale(0.1, 0.1, 0.1);
  const clean = new THREE.BufferGeometry();
  clean.setAttribute('position', sub.getAttribute('position').clone());
  const uv = sub.getAttribute('uv');
  if (uv) {
    clean.setAttribute('uv', uv.clone());
  }
  sub.dispose();
  const welded = mergeVertices(clean, 1e-4);
  clean.dispose();
  welded.computeVertexNormals();
  return welded;
}

export function createParametricLoftGeometry(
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
  const upHint = options?.upHint ?? new THREE.Vector3(0, 1, 0);
  const count = rings.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const centers = rings.map((r) => new THREE.Vector3(r.center[0], r.center[1], r.center[2]));
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < count; i += 1) {
    const customT = rings[i]!.tangent;
    if (customT) {
      tangents.push(new THREE.Vector3(customT[0], customT[1], customT[2]).normalize());
    } else if (closedLoop) {
      const prev = centers[(i - 1 + count) % count]!;
      const next = centers[(i + 1) % count]!;
      tangents.push(next.clone().sub(prev).normalize());
    } else if (i === 0) {
      tangents.push(centers[1]!.clone().sub(centers[0]!).normalize());
    } else if (i === count - 1) {
      tangents.push(centers[count - 1]!.clone().sub(centers[count - 2]!).normalize());
    } else {
      tangents.push(centers[i + 1]!.clone().sub(centers[i - 1]!).normalize());
    }
  }

  let prevSide = new THREE.Vector3(1, 0, 0);
  const ringStride = radialSegs + 1;
  for (let i = 0; i < count; i += 1) {
    const ring = rings[i]!;
    const t = tangents[i]!;
    let side = new THREE.Vector3().crossVectors(upHint, t);
    if (side.lengthSq() < 1e-6) {
      side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), t);
    }
    if (side.lengthSq() < 1e-6) {
      side = prevSide.clone();
    } else {
      side.normalize();
      if (i > 0 && side.dot(prevSide) < 0) side.negate();
    }
    prevSide = side.clone();
    const up = new THREE.Vector3().crossVectors(t, side).normalize();
    const twist = ring.twistRad ?? 0;
    const vCoord = count > 1 ? i / (count - 1) : 0;

    for (let j = 0; j <= radialSegs; j += 1) {
      const uCoord = j / radialSegs;
      const theta = uCoord * Math.PI * 2 + twist;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let rx = ring.radiusX;
      let ry = ring.radiusY;
      if (ring.pinchTop && sinT > 0) {
        rx *= 1 - ring.pinchTop * sinT * 0.65;
        ry *= 1 + ring.pinchTop * sinT * 0.25;
      }
      if (ring.pinchBottom && sinT < 0) {
        rx *= 1 - ring.pinchBottom * -sinT * 0.55;
      }
      let mod = 1;
      if (ring.ridgeCount && ring.ridgeAmp) {
        mod += ring.ridgeAmp * Math.cos(theta * ring.ridgeCount + (ring.ridgePhase ?? 0));
      }
      if (ring.customRadius) {
        mod *= ring.customRadius(theta);
      }

      const px = centers[i]!.x + (side.x * cosT * rx + up.x * sinT * ry) * mod;
      const py = centers[i]!.y + (side.y * cosT * rx + up.y * sinT * ry) * mod;
      const pz = centers[i]!.z + (side.z * cosT * rx + up.z * sinT * ry) * mod;
      positions.push(px, py, pz);
      uvs.push(uCoord, vCoord);
    }
  }

  const segTotal = closedLoop ? count : count - 1;
  for (let i = 0; i < segTotal; i += 1) {
    const iNext = (i + 1) % count;
    const rowA = i * ringStride;
    const rowB = iNext * ringStride;
    for (let j = 0; j < radialSegs; j += 1) {
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + j + 1;
      const d = rowA + j + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (!closedLoop && capStart && rings[0]!.radiusX > 1e-4) {
    const cIdx = positions.length / 3;
    positions.push(centers[0]!.x, centers[0]!.y, centers[0]!.z);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegs; j += 1) {
      indices.push(cIdx, j + 1, j);
    }
  }

  if (!closedLoop && capEnd && rings[count - 1]!.radiusX > 1e-4) {
    const cIdx = positions.length / 3;
    const lastRow = (count - 1) * ringStride;
    const endC = centers[count - 1]!;
    positions.push(endC.x, endC.y, endC.z);
    uvs.push(0.5, 1);
    for (let j = 0; j < radialSegs; j += 1) {
      indices.push(cIdx, lastRow + j, lastRow + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createSculptedFinGeometry(options: {
  readonly span: number;
  readonly rootChord: number;
  readonly tipChord: number;
  readonly rootThickness: number;
  readonly sweepBack: number;
  readonly archY: number;
  readonly spanSegs?: number;
  readonly chordSegs?: number;
  readonly leadingEdgeTubercles?: number;
  readonly mirrorX?: 1 | -1;
}): THREE.BufferGeometry {
  const spanSegs = options.spanSegs ?? 20;
  const chordSegs = options.chordSegs ?? 14;
  const mirror = options.mirrorX ?? 1;
  const tubercles = options.leadingEdgeTubercles ?? 0;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const ringStride = chordSegs * 2 + 1;

  for (let i = 0; i <= spanSegs; i += 1) {
    const s = i / spanSegs;
    const x = mirror * s * options.span;
    const taper = Math.pow(Math.max(0.02, 1 - s), 0.72);
    const chord = THREE.MathUtils.lerp(options.tipChord, options.rootChord, taper);
    const thick = options.rootThickness * Math.pow(Math.max(0.06, 1 - s * 0.92), 1.1);
    const zLeadBase = -options.sweepBack * Math.pow(s, 1.35);
    const tubOffset =
      tubercles > 0 && s > 0.12 && s < 0.94
        ? Math.sin(s * Math.PI * tubercles) * 0.022 * Math.sin(s * Math.PI)
        : 0;
    const zLead = zLeadBase + tubOffset;
    const yCamber = Math.sin(s * Math.PI * 0.85) * options.archY - s * s * options.archY * 0.38;

    for (let j = 0; j <= chordSegs * 2; j += 1) {
      const frac = j / (chordSegs * 2);
      const isTop = frac <= 0.5;
      const cParam = isTop ? frac * 2 : (1 - frac) * 2;
      const airfoil = Math.sin(Math.pow(cParam, 0.72) * Math.PI);
      const yLocal = (isTop ? 1 : -0.68) * thick * airfoil + Math.sin(cParam * Math.PI) * thick * 0.35;
      const zLocal = zLead - cParam * chord;
      positions.push(x, yCamber + yLocal, zLocal);
      uvs.push(s, frac);
    }
  }

  for (let i = 0; i < spanSegs; i += 1) {
    const rowA = i * ringStride;
    const rowB = (i + 1) * ringStride;
    for (let j = 0; j < ringStride - 1; j += 1) {
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + j + 1;
      const d = rowA + j + 1;
      if (mirror > 0) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createRibbonTendrilGeometry(
  curvePoints: readonly THREE.Vector3[],
  widthStart: number,
  widthEnd: number,
  lengthSegs = 26,
  twistTurns = 0.35,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([...curvePoints]);
  const frames = curve.computeFrenetFrames(lengthSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lengthSegs; i += 1) {
    const t = i / lengthSegs;
    const p = curve.getPointAt(t);
    const n = frames.normals[i]!;
    const b = frames.binormals[i]!;
    const angle = t * Math.PI * 2 * twistTurns;
    const axis = n.clone().multiplyScalar(Math.cos(angle)).addScaledVector(b, Math.sin(angle)).normalize();
    const halfW = THREE.MathUtils.lerp(widthStart, widthEnd, Math.pow(t, 0.85)) * 0.5;
    const left = p.clone().addScaledVector(axis, -halfW);
    const right = p.clone().addScaledVector(axis, halfW);
    positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
    uvs.push(0, t, 1, t);
  }

  for (let i = 0; i < lengthSegs; i += 1) {
    const r0 = i * 2;
    const r1 = (i + 1) * 2;
    indices.push(r0, r1, r0 + 1);
    indices.push(r0 + 1, r1, r1 + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createSculptSssMaterial(opts: {
  readonly baseColor: number;
  readonly deepColor: number;
  readonly sssColor: number;
  readonly rimColor: number;
  readonly opacity?: number;
  readonly sssStrength?: number;
  readonly fresnelPower?: number;
  readonly sheenStrength?: number;
  readonly emissiveBoost?: number;
}): THREE.ShaderMaterial {
  return createSoftSssMaterial(opts);
}

export function createSatinChampagneMaterial(materials: PbrMaterialLibrary): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0xdcc28c),
    map: materials.champagneGoldMaps.albedoMap,
    normalMap: materials.champagneGoldMaps.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: materials.champagneGoldMaps.roughnessMap,
    roughness: 0.34,
    metalness: 0.78,
    clearcoat: 0.25,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.85,
  });
}
