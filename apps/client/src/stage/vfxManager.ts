import * as THREE from 'three';
import { Easing, Group as TweenGroup, Tween } from '@tweenjs/tween.js';
import type { PbrMaterialLibrary } from './pbrMaterials.js';
import { hexToStageXZ } from './spring.js';
import type { DamageFloatKind, StageLootOrbState } from './types.js';
import type { MoveVfxStyle, UnitChoreographySpec } from './unitChoreography.js';

interface RippleSlot {
  readonly outerRing: THREE.Mesh;
  readonly innerRing: THREE.Mesh;
  readonly outerMat: THREE.MeshBasicMaterial;
  readonly innerMat: THREE.MeshBasicMaterial;
  active: boolean;
  ageSec: number;
}

interface ProjectileSlot {
  readonly group: THREE.Group;
  readonly headMesh: THREE.Mesh;
  readonly trailMesh: THREE.Mesh;
  readonly mat: THREE.MeshStandardMaterial;
  readonly trailMat: THREE.MeshBasicMaterial;
  active: boolean;
  elapsedSec: number;
  durationSec: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  arcHeight: number;
}

interface PillarSlot {
  readonly cylinder: THREE.Mesh;
  readonly collapseRing: THREE.Mesh;
  readonly shockRing: THREE.Mesh;
  readonly cylMat: THREE.MeshStandardMaterial;
  readonly ringMat: THREE.MeshStandardMaterial;
  active: boolean;
  ageSec: number;
  durationSec: number;
  star: 2 | 3;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  ageSec: number;
  durationSec: number;
  baseScale: number;
  spinSpeed: number;
  rotY: number;
  rotZ: number;
  color: THREE.Color;
}

export interface LootOrbBurstCallback {
  (
    orbId: string,
    goldAmount: number,
    burstPos: { readonly x: number; readonly y: number; readonly z: number },
    removedBloomMesh?: THREE.Object3D,
  ): void;
}

export interface LootOrbActor {
  readonly orbId: string;
  goldAmount: number;
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotY: number;
  showGroundAndBeam: boolean;
  groundPulse: number;
  targetX: number;
  targetZ: number;
  readonly baseScale: number;
  readonly phaseOffset: number;
  dropping: boolean;
  dropElapsed: number;
  dropDelay: number;
  bouncedOnce: boolean;
  readyToCollect: boolean;
  collecting: boolean;
  collectDelaySec: number;
  collectElapsedSec: number;
  collectDurationSec: number;
  collectStarted: boolean;
  collectStartX: number;
  collectStartY: number;
  collectStartZ: number;
  collectTargetResolver: (() => { x: number; y: number; z: number }) | null;
  onCollectBurst: LootOrbBurstCallback | null;
}

function createLootOrbVolumetricMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uHeartColor: { value: new THREE.Color(0xfffef2) },
      uGoldMidColor: { value: new THREE.Color(0xffc93c) },
      uAmberDeepColor: { value: new THREE.Color(0xc26508) },
      uRimColor: { value: new THREE.Color(0xffeaa0) },
      uSpecColor: { value: new THREE.Color(0xfffff6) },
    },
    vertexShader: `
      attribute float aPhase;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      varying float vPhase;
      void main() {
        vLocalPos = position;
        vPhase = aPhase;
        vec4 localPos = vec4(position, 1.0);
        vec3 transformedNormal = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          transformedNormal = mat3(instanceMatrix) * transformedNormal;
        #endif
        vec4 mvPos = modelViewMatrix * localPos;
        vNormalView = normalize(normalMatrix * transformedNormal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uHeartColor;
      uniform vec3 uGoldMidColor;
      uniform vec3 uAmberDeepColor;
      uniform vec3 uRimColor;
      uniform vec3 uSpecColor;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      varying float vPhase;
      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewDir);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float radial = sqrt(max(0.0, 1.0 - ndv * ndv));

        float heart = exp(-radial * radial * 5.6);
        float innerHalo = exp(-radial * radial * 2.05);
        float fresnel = pow(1.0 - ndv, 2.35);

        vec3 p = vLocalPos * 6.5;
        float t = uTime + vPhase;
        float swirlA = sin(p.x * 1.7 + p.y * 2.1 - t * 2.2 + cos(p.z * 1.5 + t * 1.3));
        float swirlB = sin(p.z * 2.0 - p.y * 1.8 + t * 1.65 + sin(p.x * 1.6 - t * 1.1));
        float energyBand = smoothstep(0.14, 0.92, 0.5 + 0.28 * swirlA + 0.24 * swirlB);

        float starSpark = pow(max(0.0, sin(p.x * 3.1 - t * 2.6) * cos(p.y * 2.9 + t * 2.1) * sin(p.z * 3.1 + t * 1.9)), 4.0);

        vec3 keyDir = normalize(vec3(-0.42, 0.78, 0.46));
        vec3 halfKey = normalize(keyDir + V);
        float spec = pow(max(dot(N, halfKey), 0.0), 54.0);

        vec3 bounceDir = normalize(vec3(0.48, -0.62, 0.34));
        float internalBounce = pow(max(dot(N, bounceDir), 0.0), 2.4) * 0.42;

        float pulse = 0.94 + 0.06 * sin(t * 2.9);

        vec3 col = mix(uAmberDeepColor, uGoldMidColor, clamp(innerHalo * 0.78 + energyBand * 0.36 + internalBounce, 0.0, 1.0));
        col = mix(col, uHeartColor, clamp(heart * 0.92 + starSpark * 0.35, 0.0, 1.0));
        col = mix(col, uRimColor, clamp(fresnel * 0.84, 0.0, 1.0));
        col += uSpecColor * spec * 1.15;
        col *= pulse;

        float alpha = clamp(0.76 + innerHalo * 0.16 + fresnel * 0.22 + spec * 0.2, 0.0, 0.98);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createLootOrbGroundGlowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uShadowColor: { value: new THREE.Color(0x6e3a04) },
      uGoldGlowColor: { value: new THREE.Color(0xf7b933) },
      uRingBrightColor: { value: new THREE.Color(0xffe796) },
    },
    vertexShader: `
      attribute float aPhase;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        vec4 localPos = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * localPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShadowColor;
      uniform vec3 uGoldGlowColor;
      uniform vec3 uRingBrightColor;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        float r = length(vUv - vec2(0.5)) * 2.0;
        float shadow = exp(-r * r * 6.4) * 0.42;
        float warmPool = exp(-r * r * 3.1) * 0.34;
        float ringPos = 0.68 + 0.028 * sin(uTime * 2.8 + vPhase);
        float ring = exp(-pow((r - ringPos) * 10.5, 2.0)) * 0.56;
        float edgeMask = 1.0 - smoothstep(0.84, 1.0, r);
        vec3 col = mix(uShadowColor, uGoldGlowColor, clamp(warmPool * 1.8, 0.0, 1.0));
        col = mix(col, uRingBrightColor, clamp(ring * 1.35, 0.0, 1.0));
        float alpha = clamp((shadow + warmPool * 0.65 + ring) * edgeMask, 0.0, 0.85);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function createLootOrbBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xf6be44) },
    },
    vertexShader: `
      attribute float aPhase;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        vec4 localPos = vec4(position, 1.0);
        vec3 transformedNormal = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          transformedNormal = mat3(instanceMatrix) * transformedNormal;
        #endif
        vec4 mvPos = modelViewMatrix * localPos;
        vNormalView = normalize(normalMatrix * transformedNormal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying float vPhase;
      void main() {
        float verticalFade = smoothstep(0.0, 0.16, vUv.y) * pow(1.0 - vUv.y, 2.2);
        float edgeFade = pow(clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0), 1.6);
        float shimmer = 0.84 + 0.16 * sin(vUv.y * 12.0 - uTime * 3.5 + vPhase);
        gl_FragColor = vec4(uColor, verticalFade * edgeFade * shimmer * 0.28);
      }
    `,
  });
}

export interface ResolvedWorldTarget {
  readonly id?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ResolvedSkillTargets {
  readonly primaryTargetId?: string;
  readonly enemies: readonly ResolvedWorldTarget[];
  readonly farthestEnemy?: ResolvedWorldTarget;
  readonly lowestHpAllies: readonly ResolvedWorldTarget[];
  readonly nearestAllies: readonly ResolvedWorldTarget[];
  readonly frontlineAllies: readonly ResolvedWorldTarget[];
  readonly isFrontRow: boolean;
}

export type UnitPositionResolver = (
  instanceId: string,
) => { readonly x: number; readonly y: number; readonly z: number } | null;

type BoltTrailKind = 'none' | 'spark' | 'ring_wake';
type BoltImpactKind = 'spark' | 'shock' | 'flare' | 'sonar' | 'gravity' | 'none';
type PetalMode = 'bloom' | 'shard' | 'orbit';
type ScheduledBeatKind =
  | 'quad_rail_followup'
  | 'dual_blade_followup'
  | 'solar_flare_hop'
  | 'photon_ricochet_hop'
  | 'quad_rail_wave'
  | 'relativistic_cone_wave'
  | 'binary_orbital_drop'
  | 'hammer_slam_impact'
  | 'zigzag_slash_step'
  | 'penrose_gamma_rain'
  | 'cassini_artillery_drop'
  | 'dragon_sniper_fire';

interface BeamSlot {
  active: boolean;
  fx: number;
  fy: number;
  fz: number;
  tx: number;
  ty: number;
  tz: number;
  radiusStart: number;
  radiusEnd: number;
  ageSec: number;
  durationSec: number;
  colorHex: number;
  intensity: number;
  flicker: number;
  growSec: number;
  followFromId: string | null;
  followToId: string | null;
  fromOffsetY: number;
  toOffsetY: number;
}

interface RingSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  quat: THREE.Quaternion;
  startRadius: number;
  endRadius: number;
  thicknessScale: number;
  ageSec: number;
  durationSec: number;
  colorHex: number;
  intensity: number;
  spinSpeed: number;
  liftY: number;
  followId: string | null;
  followOffsetY: number;
  pulseFreq: number;
}

interface SlashSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  sweepStart: number;
  sweepEnd: number;
  startScale: number;
  endScale: number;
  ageSec: number;
  durationSec: number;
  colorHex: number;
  intensity: number;
}

interface BoltSlot {
  active: boolean;
  fx: number;
  fy: number;
  fz: number;
  tx: number;
  ty: number;
  tz: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  arcHeight: number;
  lateralSway: number;
  perpX: number;
  perpZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  spinSpeed: number;
  ageSec: number;
  durationSec: number;
  colorHex: number;
  coreHex: number;
  intensity: number;
  trailKind: BoltTrailKind;
  trailAccum: number;
  impactKind: BoltImpactKind;
  impactScale: number;
}

interface BeamPillarSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  startRadius: number;
  endRadius: number;
  height: number;
  dropFromSky: boolean;
  ageSec: number;
  durationSec: number;
  colorHex: number;
  intensity: number;
  spinSpeed: number;
  followId: string | null;
}

interface DomeSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  radius: number;
  heightScale: number;
  ageSec: number;
  durationSec: number;
  colorHex: number;
  intensity: number;
  spinSpeed: number;
  pulseFreq: number;
  followId: string | null;
}

interface GhostSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  ageSec: number;
  durationSec: number;
  colorHex: number;
  intensity: number;
}

interface PetalSlot {
  active: boolean;
  mode: PetalMode;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  cx: number;
  cy: number;
  cz: number;
  orbitRadius: number;
  orbitEndRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  yaw: number;
  pitch: number;
  roll: number;
  spinSpeed: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  ageSec: number;
  durationSec: number;
  colorHex: number;
  intensity: number;
  followId: string | null;
}

interface SingularitySlot {
  readonly group: THREE.Group;
  readonly coreMesh: THREE.Mesh;
  readonly photonRing: THREE.Mesh;
  readonly diskMesh: THREE.Mesh;
  readonly diskMat: THREE.ShaderMaterial;
  readonly photonMat: THREE.MeshBasicMaterial;
  active: boolean;
  ageSec: number;
  durationSec: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  pullAccum: number;
}

interface ScheduledBeatSlot {
  active: boolean;
  delaySec: number;
  kind: ScheduledBeatKind;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  cx: number;
  cy: number;
  cz: number;
  primaryHex: number;
  secondaryHex: number;
  coreHex: number;
  scale: number;
  count: number;
  yaw: number;
}

function buildCrescentSlashGeometry(): THREE.BufferGeometry {
  const segs = 20;
  const arcHalf = Math.PI * 0.44;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i += 1) {
    const u = i / segs;
    const ang = -arcHalf + u * arcHalf * 2;
    const taper = Math.sin(u * Math.PI);
    const outerR = 1.0 + taper * 0.14;
    const innerR = 1.0 - taper * 0.36;
    const midR = (outerR + innerR) * 0.5;
    const bevelY = taper * 0.065;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);

    positions.push(
      sa * innerR, 0, ca * innerR,
      sa * midR, bevelY, ca * midR,
      sa * outerR, 0, ca * outerR,
      sa * midR, -bevelY, ca * midR,
    );
  }

  for (let i = 0; i < segs; i += 1) {
    const a = i * 4;
    const b = (i + 1) * 4;
    indices.push(
      a + 0, b + 0, a + 1, a + 1, b + 0, b + 1,
      a + 1, b + 1, a + 2, a + 2, b + 1, b + 2,
      a + 2, b + 2, a + 3, a + 3, b + 2, b + 3,
      a + 3, b + 3, a + 0, a + 0, b + 3, b + 0,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildBoltSpindleGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array([
    0, 0, 0.38,
    0, 0.09, 0.06,
    0.09, 0, 0.06,
    0, -0.09, 0.06,
    -0.09, 0, 0.06,
    0, 0, -0.44,
  ]);
  const indices = [
    0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1,
    5, 2, 1, 5, 3, 2, 5, 4, 3, 5, 1, 4,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildAfterimageGhostGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array([
    0, 1.08, 0.16,
    -0.28, 0.72, -0.06,
    0.28, 0.72, -0.06,
    0, 0.62, 0.24,
    -0.36, 0.16, -0.18,
    0.36, 0.16, -0.18,
    0, 0.06, 0.08,
  ]);
  const indices = [
    0, 1, 3, 0, 3, 2,
    1, 4, 3, 3, 4, 6,
    3, 6, 5, 3, 5, 2,
    0, 2, 1, 1, 2, 5, 1, 5, 4,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildPetalShardGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array([
    0, 0, 0,
    -0.18, 0.05, 0.36,
    0.18, 0.05, 0.36,
    0, 0.09, 0.88,
    0, -0.04, 0.42,
  ]);
  const indices = [
    0, 1, 3, 0, 3, 2,
    0, 4, 1, 0, 2, 4,
    1, 4, 3, 2, 3, 4,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createAccretionDiskMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uInnerColor: { value: new THREE.Color(0xffe2cc) },
      uMidColor: { value: new THREE.Color(0xff4218) },
      uOuterColor: { value: new THREE.Color(0x7c0a1e) },
    },
    vertexShader: `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uInnerColor;
      uniform vec3 uMidColor;
      uniform vec3 uOuterColor;
      varying vec2 vPos;
      void main() {
        float r = length(vPos);
        float normR = clamp((r - 0.52) / 1.48, 0.0, 1.0);
        float ang = atan(vPos.y, vPos.x);
        float spiralA = sin(ang * 4.0 + normR * 12.0 - uTime * 7.2) * 0.5 + 0.5;
        float spiralB = sin(ang * 7.0 - normR * 9.0 - uTime * 4.8) * 0.5 + 0.5;
        float bands = mix(0.45, 1.15, spiralA * 0.65 + spiralB * 0.35);
        float innerEdge = smoothstep(0.0, 0.14, normR);
        float outerEdge = pow(1.0 - normR, 1.65);
        float photonRing = exp(-pow((normR - 0.07) * 14.0, 2.0)) * 1.45;
        vec3 col = mix(uInnerColor, uMidColor, smoothstep(0.04, 0.45, normR));
        col = mix(col, uOuterColor, smoothstep(0.45, 0.95, normR));
        col *= bands;
        col += uInnerColor * photonRing;
        float alpha = (innerEdge * outerEdge * 0.92 + photonRing * 0.65) * uOpacity;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });
}

const RIPPLE_POOL_SIZE = 10;
const PROJECTILE_POOL_SIZE = 24;
const PILLAR_POOL_SIZE = 4;
const RIPPLE_DURATION_SEC = 0.46;
const MAX_LOOT_ORBS = 16;
const ORBIT_MOTES_PER_ORB = 3;
const MAX_ORBIT_MOTES = MAX_LOOT_ORBS * ORBIT_MOTES_PER_ORB;
const SPARK_POOL_SIZE = 280;
const MAX_BEAMS = 220;
const MAX_RINGS = 140;
const MAX_SLASHES = 64;
const MAX_BOLTS = 160;
const MAX_BEAM_PILLARS = 48;
const MAX_DOMES = 32;
const MAX_GHOSTS = 48;
const MAX_PETALS = 64;
const MAX_SINGULARITIES = 3;
const MAX_SCHEDULED = 96;

const BURST_PALETTE = [
  new THREE.Color(0xfff5c0),
  new THREE.Color(0xffcc29),
  new THREE.Color(0xf59e0b),
  new THREE.Color(0xffe07d),
] as const;

const TRAIL_PALETTE = [
  new THREE.Color(0xffd75e),
  new THREE.Color(0x38bdf8),
  new THREE.Color(0xfef08a),
] as const;

const DEFAULT_WHITE = new THREE.Color(0xffffff);


export class StageVfxManager {
  public readonly root = new THREE.Group();
  public readonly bloomTargets: THREE.Object3D[] = [];

  private readonly materials: PbrMaterialLibrary;
  private readonly tweenGroup: TweenGroup;

  private readonly ripplePool: RippleSlot[] = [];
  private readonly projectilePool: ProjectileSlot[] = [];
  private readonly pillarPool: PillarSlot[] = [];
  private readonly sparkPool: SparkParticle[] = [];
  private readonly beamPool: BeamSlot[] = [];
  private readonly ringPool: RingSlot[] = [];
  private readonly slashPool: SlashSlot[] = [];
  private readonly boltPool: BoltSlot[] = [];
  private readonly beamPillarPool: BeamPillarSlot[] = [];
  private readonly domePool: DomeSlot[] = [];
  private readonly ghostPool: GhostSlot[] = [];
  private readonly petalPool: PetalSlot[] = [];
  private readonly singularityPool: SingularitySlot[] = [];
  private readonly scheduledPool: ScheduledBeatSlot[] = [];
  private readonly lootOrbs = new Map<string, LootOrbActor>();

  private readonly orbBodyGeo = new THREE.SphereGeometry(0.36, 36, 28);
  private readonly orbBeamGeo = new THREE.CylinderGeometry(0.09, 0.27, 1.55, 24, 1, true);
  private readonly orbBaseGeo = new THREE.PlaneGeometry(1.36, 1.36);
  private readonly orbMoteGeo = new THREE.OctahedronGeometry(0.045, 0);
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.064, 0);
  private readonly moteGeo = new THREE.OctahedronGeometry(0.18, 0);
  private readonly beamGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 8, 1, true);
  private readonly ringGeo = new THREE.TorusGeometry(0.5, 0.048, 6, 28);
  private readonly slashGeo = buildCrescentSlashGeometry();
  private readonly boltGeo = buildBoltSpindleGeometry();
  private readonly beamPillarGeo = new THREE.CylinderGeometry(0.32, 0.54, 1.0, 14, 1, true);
  private readonly domeGeo = new THREE.SphereGeometry(1.0, 6, 5, 0, Math.PI * 2, 0, Math.PI * 0.64);
  private readonly ghostGeo = buildAfterimageGhostGeometry();
  private readonly petalGeo = buildPetalShardGeometry();

  private readonly orbBodyPhaseArr = new Float32Array(MAX_LOOT_ORBS);
  private readonly orbBasePhaseArr = new Float32Array(MAX_LOOT_ORBS);
  private readonly orbBeamPhaseArr = new Float32Array(MAX_LOOT_ORBS);
  private readonly orbBodyPhaseAttr: THREE.InstancedBufferAttribute;
  private readonly orbBasePhaseAttr: THREE.InstancedBufferAttribute;
  private readonly orbBeamPhaseAttr: THREE.InstancedBufferAttribute;

  private readonly orbBodyMat: THREE.ShaderMaterial;
  private readonly orbBeamMat: THREE.ShaderMaterial;
  private readonly orbBaseMat: THREE.ShaderMaterial;
  private readonly orbMoteMat: THREE.MeshBasicMaterial;
  private readonly sparkMat: THREE.MeshBasicMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly slashMat: THREE.MeshBasicMaterial;
  private readonly boltMat: THREE.MeshBasicMaterial;
  private readonly beamPillarMat: THREE.MeshBasicMaterial;
  private readonly domeMat: THREE.MeshBasicMaterial;
  private readonly ghostMat: THREE.MeshBasicMaterial;
  private readonly petalMat: THREE.MeshBasicMaterial;

  private readonly orbBodyInstanced: THREE.InstancedMesh;
  private readonly orbBaseInstanced: THREE.InstancedMesh;
  private readonly orbBeamInstanced: THREE.InstancedMesh;
  private readonly orbMoteInstanced: THREE.InstancedMesh;
  private readonly sparkInstanced: THREE.InstancedMesh;
  private readonly beamInstanced: THREE.InstancedMesh;
  private readonly ringInstanced: THREE.InstancedMesh;
  private readonly slashInstanced: THREE.InstancedMesh;
  private readonly boltInstanced: THREE.InstancedMesh;
  private readonly beamPillarInstanced: THREE.InstancedMesh;
  private readonly domeInstanced: THREE.InstancedMesh;
  private readonly ghostInstanced: THREE.InstancedMesh;
  private readonly petalInstanced: THREE.InstancedMesh;

  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchPosB = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchQuatB = new THREE.Quaternion();
  private readonly scratchEuler = new THREE.Euler();
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchMatrix = new THREE.Matrix4();
  private readonly scratchVec = new THREE.Vector3();
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchColor = new THREE.Color();
  private readonly scratchAxisY = new THREE.Vector3(0, 1, 0);
  private readonly scratchAxisZ = new THREE.Vector3(0, 0, 1);

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private positionResolver: UnitPositionResolver | null = null;
  private elapsedSec = 0;
  private sparkSeed = 1;
  private orbPhaseCounter = 0;
  private sparkCursor = 0;
  private beamCursor = 0;
  private ringCursor = 0;
  private slashCursor = 0;
  private boltCursor = 0;
  private beamPillarCursor = 0;
  private domeCursor = 0;
  private ghostCursor = 0;
  private petalCursor = 0;
  private scheduledCursor = 0;

  constructor(materials: PbrMaterialLibrary, tweenGroup: TweenGroup) {
    this.materials = materials;
    this.tweenGroup = tweenGroup;

    this.orbBeamGeo.translate(0, 0.775, 0);
    this.orbBaseGeo.rotateX(-Math.PI * 0.5);
    this.orbMoteGeo.scale(0.72, 1.55, 0.72);
    this.sparkGeo.scale(0.74, 1.45, 0.74);
    this.ringGeo.rotateX(Math.PI * 0.5);
    this.beamPillarGeo.translate(0, 0.5, 0);

    this.orbBodyPhaseAttr = new THREE.InstancedBufferAttribute(this.orbBodyPhaseArr, 1);
    this.orbBasePhaseAttr = new THREE.InstancedBufferAttribute(this.orbBasePhaseArr, 1);
    this.orbBeamPhaseAttr = new THREE.InstancedBufferAttribute(this.orbBeamPhaseArr, 1);
    this.orbBodyGeo.setAttribute('aPhase', this.orbBodyPhaseAttr);
    this.orbBaseGeo.setAttribute('aPhase', this.orbBasePhaseAttr);
    this.orbBeamGeo.setAttribute('aPhase', this.orbBeamPhaseAttr);

    this.ownedGeometries.push(
      this.orbBodyGeo,
      this.orbBeamGeo,
      this.orbBaseGeo,
      this.orbMoteGeo,
      this.sparkGeo,
      this.moteGeo,
      this.beamGeo,
      this.ringGeo,
      this.slashGeo,
      this.boltGeo,
      this.beamPillarGeo,
      this.domeGeo,
      this.ghostGeo,
      this.petalGeo,
    );

    this.orbBodyMat = createLootOrbVolumetricMaterial();
    this.orbBeamMat = createLootOrbBeamMaterial();
    this.orbBaseMat = createLootOrbGroundGlowMaterial();
    this.orbMoteMat = new THREE.MeshBasicMaterial({
      color: 0xffd24c,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.slashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.boltMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.beamPillarMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.domeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.petalMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.ownedMaterials.push(
      this.orbBodyMat,
      this.orbBeamMat,
      this.orbBaseMat,
      this.orbMoteMat,
      this.sparkMat,
      this.beamMat,
      this.ringMat,
      this.slashMat,
      this.boltMat,
      this.beamPillarMat,
      this.domeMat,
      this.ghostMat,
      this.petalMat,
    );

    this.orbBaseInstanced = new THREE.InstancedMesh(this.orbBaseGeo, this.orbBaseMat, MAX_LOOT_ORBS);
    this.orbBaseInstanced.count = 0;
    this.orbBaseInstanced.visible = false;
    this.orbBaseInstanced.frustumCulled = false;
    this.orbBaseInstanced.renderOrder = 1;
    this.root.add(this.orbBaseInstanced);

    this.orbBeamInstanced = new THREE.InstancedMesh(this.orbBeamGeo, this.orbBeamMat, MAX_LOOT_ORBS);
    this.orbBeamInstanced.count = 0;
    this.orbBeamInstanced.visible = false;
    this.orbBeamInstanced.frustumCulled = false;
    this.orbBeamInstanced.renderOrder = 2;
    this.root.add(this.orbBeamInstanced);

    this.orbBodyInstanced = new THREE.InstancedMesh(this.orbBodyGeo, this.orbBodyMat, MAX_LOOT_ORBS);
    this.orbBodyInstanced.count = 0;
    this.orbBodyInstanced.visible = false;
    this.orbBodyInstanced.frustumCulled = false;
    this.orbBodyInstanced.renderOrder = 3;
    this.root.add(this.orbBodyInstanced);
    this.bloomTargets.push(this.orbBodyInstanced);

    this.orbMoteInstanced = new THREE.InstancedMesh(this.orbMoteGeo, this.orbMoteMat, MAX_ORBIT_MOTES);
    this.orbMoteInstanced.count = 0;
    this.orbMoteInstanced.visible = false;
    this.orbMoteInstanced.frustumCulled = false;
    this.orbMoteInstanced.renderOrder = 4;
    this.root.add(this.orbMoteInstanced);
    this.bloomTargets.push(this.orbMoteInstanced);

    this.sparkInstanced = this.createColoredInstanced(this.sparkGeo, this.sparkMat, SPARK_POOL_SIZE, 5, true);
    for (let i = 0; i < SPARK_POOL_SIZE; i += 1) {
      this.sparkPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: -7.2,
        drag: 1.8,
        ageSec: 0,
        durationSec: 0.5,
        baseScale: 1,
        spinSpeed: 4,
        rotY: 0,
        rotZ: 0,
        color: new THREE.Color(0xffcc29),
      });
    }

    this.beamInstanced = this.createColoredInstanced(this.beamGeo, this.beamMat, MAX_BEAMS, 6, true);
    for (let i = 0; i < MAX_BEAMS; i += 1) {
      this.beamPool.push({
        active: false,
        fx: 0,
        fy: 0,
        fz: 0,
        tx: 0,
        ty: 0,
        tz: 0,
        radiusStart: 0.06,
        radiusEnd: 0.01,
        ageSec: 0,
        durationSec: 0.25,
        colorHex: 0x38bdf8,
        intensity: 1,
        flicker: 0,
        growSec: 0,
        followFromId: null,
        followToId: null,
        fromOffsetY: 0.72,
        toOffsetY: 0.72,
      });
    }

    this.ringInstanced = this.createColoredInstanced(this.ringGeo, this.ringMat, MAX_RINGS, 4, true);
    for (let i = 0; i < MAX_RINGS; i += 1) {
      this.ringPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        quat: new THREE.Quaternion(),
        startRadius: 0.2,
        endRadius: 1.4,
        thicknessScale: 1,
        ageSec: 0,
        durationSec: 0.4,
        colorHex: 0x38bdf8,
        intensity: 1,
        spinSpeed: 0,
        liftY: 0,
        followId: null,
        followOffsetY: 0.08,
        pulseFreq: 0,
      });
    }

    this.slashInstanced = this.createColoredInstanced(this.slashGeo, this.slashMat, MAX_SLASHES, 6, true);
    for (let i = 0; i < MAX_SLASHES; i += 1) {
      this.slashPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        pitch: 0,
        roll: 0,
        sweepStart: -0.9,
        sweepEnd: 0.9,
        startScale: 0.8,
        endScale: 1.25,
        ageSec: 0,
        durationSec: 0.24,
        colorHex: 0x38bdf8,
        intensity: 1.15,
      });
    }

    this.boltInstanced = this.createColoredInstanced(this.boltGeo, this.boltMat, MAX_BOLTS, 6, true);
    for (let i = 0; i < MAX_BOLTS; i += 1) {
      this.boltPool.push({
        active: false,
        fx: 0,
        fy: 0,
        fz: 0,
        tx: 0,
        ty: 0,
        tz: 0,
        prevX: 0,
        prevY: 0,
        prevZ: 0,
        arcHeight: 0.2,
        lateralSway: 0,
        perpX: 1,
        perpZ: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        spinSpeed: 0,
        ageSec: 0,
        durationSec: 0.25,
        colorHex: 0x38bdf8,
        coreHex: 0xffffff,
        intensity: 1.1,
        trailKind: 'none',
        trailAccum: 0,
        impactKind: 'spark',
        impactScale: 1,
      });
    }

    this.beamPillarInstanced = this.createColoredInstanced(
      this.beamPillarGeo,
      this.beamPillarMat,
      MAX_BEAM_PILLARS,
      5,
      true,
    );
    for (let i = 0; i < MAX_BEAM_PILLARS; i += 1) {
      this.beamPillarPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        startRadius: 0.6,
        endRadius: 0.15,
        height: 6.0,
        dropFromSky: false,
        ageSec: 0,
        durationSec: 0.65,
        colorHex: 0x60d8ff,
        intensity: 1.1,
        spinSpeed: 2,
        followId: null,
      });
    }

    this.domeInstanced = this.createColoredInstanced(this.domeGeo, this.domeMat, MAX_DOMES, 5, true);
    for (let i = 0; i < MAX_DOMES; i += 1) {
      this.domePool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        radius: 0.85,
        heightScale: 1.0,
        ageSec: 0,
        durationSec: 3.0,
        colorHex: 0x38bdf8,
        intensity: 0.82,
        spinSpeed: 0.6,
        pulseFreq: 4,
        followId: null,
      });
    }

    this.ghostInstanced = this.createColoredInstanced(this.ghostGeo, this.ghostMat, MAX_GHOSTS, 5, true);
    for (let i = 0; i < MAX_GHOSTS; i += 1) {
      this.ghostPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        scale: 1,
        ageSec: 0,
        durationSec: 0.28,
        colorHex: 0x38e2ff,
        intensity: 0.9,
      });
    }

    this.petalInstanced = this.createColoredInstanced(this.petalGeo, this.petalMat, MAX_PETALS, 5, true);
    for (let i = 0; i < MAX_PETALS; i += 1) {
      this.petalPool.push({
        active: false,
        mode: 'bloom',
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        cx: 0,
        cy: 0,
        cz: 0,
        orbitRadius: 0.5,
        orbitEndRadius: 1.8,
        orbitAngle: 0,
        orbitSpeed: 1,
        yaw: 0,
        pitch: 0,
        roll: 0,
        spinSpeed: 0,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        ageSec: 0,
        durationSec: 1.0,
        colorHex: 0x38f2b8,
        intensity: 1,
        followId: null,
      });
    }

    const singCoreGeo = new THREE.SphereGeometry(0.42, 20, 16);
    const singPhotonGeo = new THREE.TorusGeometry(0.52, 0.044, 8, 32);
    const singDiskGeo = new THREE.RingGeometry(0.52, 1.98, 40);
    singDiskGeo.rotateX(-Math.PI * 0.5);
    singPhotonGeo.rotateX(Math.PI * 0.5);
    this.ownedGeometries.push(singCoreGeo, singPhotonGeo, singDiskGeo);

    const singCoreMat = new THREE.MeshBasicMaterial({
      color: 0x030108,
      depthWrite: true,
    });
    this.ownedMaterials.push(singCoreMat);

    for (let i = 0; i < MAX_SINGULARITIES; i += 1) {
      const diskMat = createAccretionDiskMaterial();
      const photonMat = new THREE.MeshBasicMaterial({
        color: 0xff5a2c,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      this.ownedMaterials.push(diskMat, photonMat);

      const group = new THREE.Group();
      const coreMesh = new THREE.Mesh(singCoreGeo, singCoreMat);
      coreMesh.renderOrder = 6;
      const photonRing = new THREE.Mesh(singPhotonGeo, photonMat);
      photonRing.renderOrder = 7;
      const diskMesh = new THREE.Mesh(singDiskGeo, diskMat);
      diskMesh.renderOrder = 5;
      group.add(coreMesh, photonRing, diskMesh);
      group.visible = false;
      this.root.add(group);
      this.bloomTargets.push(photonRing, diskMesh);

      this.singularityPool.push({
        group,
        coreMesh,
        photonRing,
        diskMesh,
        diskMat,
        photonMat,
        active: false,
        ageSec: 0,
        durationSec: 4.0,
        x: 0,
        y: 0.72,
        z: 0,
        radius: 1.15,
        pullAccum: 0,
      });
    }

    for (let i = 0; i < MAX_SCHEDULED; i += 1) {
      this.scheduledPool.push({
        active: false,
        delaySec: 0,
        kind: 'quad_rail_followup',
        ax: 0,
        ay: 0,
        az: 0,
        bx: 0,
        by: 0,
        bz: 0,
        cx: 0,
        cy: 0,
        cz: 0,
        primaryHex: 0x38bdf8,
        secondaryHex: 0xffffff,
        coreHex: 0xffffff,
        scale: 1,
        count: 1,
        yaw: 0,
      });
    }

    const outerGeo = new THREE.RingGeometry(0.84, 0.92, 28);
    outerGeo.rotateX(-Math.PI * 0.5);
    const innerGeo = new THREE.RingGeometry(0.45, 0.72, 24);
    innerGeo.rotateX(-Math.PI * 0.5);
    this.ownedGeometries.push(outerGeo, innerGeo);

    for (let i = 0; i < RIPPLE_POOL_SIZE; i += 1) {
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xf2c97d,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0x4fd1ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.ownedMaterials.push(outerMat, innerMat);

      const outerRing = new THREE.Mesh(outerGeo, outerMat);
      const innerRing = new THREE.Mesh(innerGeo, innerMat);
      outerRing.visible = false;
      innerRing.visible = false;
      this.root.add(outerRing, innerRing);
      this.ripplePool.push({
        outerRing,
        innerRing,
        outerMat,
        innerMat,
        active: false,
        ageSec: 0,
      });
    }

    const projGeo = new THREE.ConeGeometry(0.088, 0.44, 6);
    projGeo.rotateX(Math.PI * 0.5);
    const trailGeo = new THREE.ConeGeometry(0.068, 0.72, 6);
    trailGeo.rotateX(-Math.PI * 0.5);
    trailGeo.translate(0, 0, -0.44);
    this.ownedGeometries.push(projGeo, trailGeo);

    for (let i = 0; i < PROJECTILE_POOL_SIZE; i += 1) {
      const mat = materials.createBloomEmissiveMaterial(0x38bdf8, 1.25);
      const trailMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.ownedMaterials.push(trailMat);

      const group = new THREE.Group();
      const headMesh = new THREE.Mesh(projGeo, mat);
      const trailMesh = new THREE.Mesh(trailGeo, trailMat);
      group.add(headMesh, trailMesh);
      group.visible = false;
      this.root.add(group);
      this.bloomTargets.push(headMesh);
      this.projectilePool.push({
        group,
        headMesh,
        trailMesh,
        mat,
        trailMat,
        active: false,
        elapsedSec: 0,
        durationSec: 0.35,
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        arcHeight: 0.4,
      });
    }

    const cylGeo = new THREE.CylinderGeometry(0.42, 0.58, 5.4, 18, 1, true);
    cylGeo.translate(0, 2.7, 0);
    const collapseGeo = new THREE.TorusGeometry(1.12, 0.052, 8, 28);
    collapseGeo.rotateX(Math.PI * 0.5);
    const shockGeo = new THREE.RingGeometry(0.55, 0.92, 28);
    shockGeo.rotateX(-Math.PI * 0.5);
    this.ownedGeometries.push(cylGeo, collapseGeo, shockGeo);

    for (let i = 0; i < PILLAR_POOL_SIZE; i += 1) {
      const cylMat = materials.createBloomEmissiveMaterial(0xf2c97d, 1.28);
      cylMat.transparent = true;
      cylMat.opacity = 0;
      cylMat.side = THREE.DoubleSide;
      cylMat.depthWrite = false;

      const ringMat = materials.createBloomEmissiveMaterial(0xf2c97d, 1.32);
      ringMat.transparent = true;
      ringMat.opacity = 0;
      ringMat.depthWrite = false;

      const cylinder = new THREE.Mesh(cylGeo, cylMat);
      const collapseRing = new THREE.Mesh(collapseGeo, ringMat);
      const shockRing = new THREE.Mesh(shockGeo, ringMat);
      cylinder.visible = false;
      collapseRing.visible = false;
      shockRing.visible = false;
      this.root.add(cylinder, collapseRing, shockRing);
      this.bloomTargets.push(cylinder, collapseRing, shockRing);

      this.pillarPool.push({
        cylinder,
        collapseRing,
        shockRing,
        cylMat,
        ringMat,
        active: false,
        ageSec: 0,
        durationSec: 0.78,
        star: 2,
      });
    }
  }

  private createColoredInstanced(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    capacity: number,
    renderOrder: number,
    addToBloom: boolean,
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, mat, capacity);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    for (let i = 0; i < capacity; i += 1) {
      mesh.setColorAt(i, DEFAULT_WHITE);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    this.root.add(mesh);
    if (addToBloom) {
      this.bloomTargets.push(mesh);
    }
    return mesh;
  }

  private nextRand(): number {
    this.sparkSeed = (Math.imul(this.sparkSeed, 1664525) + 1013904223) >>> 0;
    return this.sparkSeed / 4294967296;
  }

  public setPositionResolver(resolver: UnitPositionResolver | null): void {
    this.positionResolver = resolver;
  }

  public clearCombatVfx(): void {
    for (const p of this.projectilePool) {
      p.active = false;
      p.group.visible = false;
    }
    for (const b of this.beamPool) b.active = false;
    for (const r of this.ringPool) r.active = false;
    for (const s of this.slashPool) s.active = false;
    for (const bt of this.boltPool) bt.active = false;
    for (const bp of this.beamPillarPool) bp.active = false;
    for (const d of this.domePool) d.active = false;
    for (const g of this.ghostPool) g.active = false;
    for (const pt of this.petalPool) pt.active = false;
    for (const sb of this.scheduledPool) sb.active = false;
    for (const sg of this.singularityPool) {
      sg.active = false;
      sg.group.visible = false;
    }
    this.beamInstanced.count = 0;
    this.beamInstanced.visible = false;
    this.ringInstanced.count = 0;
    this.ringInstanced.visible = false;
    this.slashInstanced.count = 0;
    this.slashInstanced.visible = false;
    this.boltInstanced.count = 0;
    this.boltInstanced.visible = false;
    this.beamPillarInstanced.count = 0;
    this.beamPillarInstanced.visible = false;
    this.domeInstanced.count = 0;
    this.domeInstanced.visible = false;
    this.ghostInstanced.count = 0;
    this.ghostInstanced.visible = false;
    this.petalInstanced.count = 0;
    this.petalInstanced.visible = false;
  }

  public getActiveBloomTargets(): THREE.Object3D[] {
    return [...this.bloomTargets];
  }

  public spawnGroundClickRipple(worldX: number, worldZ: number, goldAccent = false): void {
    const slot = this.ripplePool.find((r) => !r.active) ?? this.ripplePool[0]!;
    slot.active = true;
    slot.ageSec = 0;
    slot.outerMat.color.setHex(goldAccent ? 0xf5b935 : 0xf2c97d);
    slot.innerMat.color.setHex(goldAccent ? 0xd97706 : 0x4fd1ff);
    slot.outerRing.position.set(worldX, 0.024, worldZ);
    slot.innerRing.position.set(worldX, 0.022, worldZ);
    slot.outerRing.scale.setScalar(0.18);
    slot.innerRing.scale.setScalar(0.12);
    slot.outerRing.visible = true;
    slot.innerRing.visible = true;
  }

  public spawnOrbPickupBurst(worldX: number, worldY: number, worldZ: number): void {
    this.spawnGroundClickRipple(worldX, worldZ, true);
    const sparkCount = 13;
    for (let i = 0; i < sparkCount; i += 1) {
      const slot = this.allocSpark();
      const angle = (i / sparkCount) * Math.PI * 2 + (this.nextRand() - 0.5) * 0.36;
      const horizSpeed = 1.65 + this.nextRand() * 1.95;
      const upSpeed = 1.85 + this.nextRand() * 2.15;
      slot.active = true;
      slot.x = worldX + (this.nextRand() - 0.5) * 0.14;
      slot.y = worldY + (this.nextRand() - 0.5) * 0.12;
      slot.z = worldZ + (this.nextRand() - 0.5) * 0.14;
      slot.vx = Math.cos(angle) * horizSpeed;
      slot.vy = upSpeed;
      slot.vz = Math.sin(angle) * horizSpeed;
      slot.gravity = -7.8;
      slot.drag = 2.1;
      slot.ageSec = 0;
      slot.durationSec = 0.42 + this.nextRand() * 0.24;
      slot.baseScale = 0.85 + this.nextRand() * 0.65;
      slot.spinSpeed = 5.5 + this.nextRand() * 6.5;
      slot.rotY = this.nextRand() * Math.PI * 2;
      slot.rotZ = this.nextRand() * Math.PI * 2;
      slot.color.copy(BURST_PALETTE[i % BURST_PALETTE.length]!);
    }
  }

  public spawnTacticianTrailSpark(worldX: number, worldY: number, worldZ: number): void {
    const slot = this.sparkPool.find((p) => !p.active);
    if (!slot) return;
    const angle = this.nextRand() * Math.PI * 2;
    slot.active = true;
    slot.x = worldX + (this.nextRand() - 0.5) * 0.22;
    slot.y = worldY + this.nextRand() * 0.14;
    slot.z = worldZ + (this.nextRand() - 0.5) * 0.22;
    slot.vx = Math.cos(angle) * 0.28;
    slot.vy = 0.42 + this.nextRand() * 0.35;
    slot.vz = Math.sin(angle) * 0.28;
    slot.gravity = -0.6;
    slot.drag = 2.4;
    slot.ageSec = 0;
    slot.durationSec = 0.28 + this.nextRand() * 0.14;
    slot.baseScale = 0.48 + this.nextRand() * 0.24;
    slot.spinSpeed = 4.2 + this.nextRand() * 3.0;
    slot.rotY = this.nextRand() * Math.PI * 2;
    slot.rotZ = this.nextRand() * Math.PI * 2;
    slot.color.copy(TRAIL_PALETTE[Math.floor(this.nextRand() * TRAIL_PALETTE.length)]!);
  }

  public syncLootOrbs(
    orbs: readonly StageLootOrbState[],
  ): { readonly addedBloom: THREE.Object3D[]; readonly removedBloom: THREE.Object3D[] } {
    const incomingIds = new Set(orbs.map((o) => o.orbId));

    for (const [id, actor] of this.lootOrbs.entries()) {
      if (!incomingIds.has(id) && !actor.collecting) {
        this.lootOrbs.delete(id);
      }
    }

    let spawnOrder = 0;
    for (const orb of orbs) {
      const amount = Math.max(1, Math.floor(orb.goldAmount));
      const existing = this.lootOrbs.get(orb.orbId);
      const { x, z } = hexToStageXZ(orb.row, orb.col);
      if (existing) {
        existing.goldAmount = amount;
        existing.targetX = x;
        existing.targetZ = z;
        if (!existing.collecting && !existing.dropping) {
          existing.x = x;
          existing.z = z;
        }
        continue;
      }

      const scaleBoost = 1.16 + Math.min(3, Math.max(0, amount - 1)) * 0.09;
      const dropDelay = spawnOrder * 0.13;
      spawnOrder += 1;
      const phaseOffset = this.orbPhaseCounter * 1.37;
      this.orbPhaseCounter += 1;

      this.lootOrbs.set(orb.orbId, {
        orbId: orb.orbId,
        goldAmount: amount,
        x: 0,
        y: 3.4,
        z: 0.15,
        scaleX: 0.01,
        scaleY: 0.01,
        scaleZ: 0.01,
        rotY: phaseOffset,
        showGroundAndBeam: false,
        groundPulse: 1,
        targetX: x,
        targetZ: z,
        baseScale: scaleBoost,
        phaseOffset,
        dropping: true,
        dropElapsed: 0,
        dropDelay,
        bouncedOnce: false,
        readyToCollect: false,
        collecting: false,
        collectDelaySec: 0,
        collectElapsedSec: 0,
        collectDurationSec: 0.14,
        collectStarted: false,
        collectStartX: x,
        collectStartY: 0.44,
        collectStartZ: z,
        collectTargetResolver: null,
        onCollectBurst: null,
      });
    }

    return { addedBloom: [], removedBloom: [] };
  }

  public getLootOrbWorldPos(orbId: string): { x: number; z: number } | null {
    const actor = this.lootOrbs.get(orbId);
    if (!actor) return null;
    return { x: actor.x, z: actor.z };
  }

  public getLootOrbTargetPos(orbId: string): { x: number; z: number } | null {
    const actor = this.lootOrbs.get(orbId);
    if (!actor || actor.collecting) return null;
    return { x: actor.targetX, z: actor.targetZ };
  }

  public hasUncollectedLootOrbs(): boolean {
    for (const actor of this.lootOrbs.values()) {
      if (!actor.collecting) return true;
    }
    return false;
  }

  public getUncollectedLootOrbIds(): string[] {
    const ids: string[] = [];
    for (const actor of this.lootOrbs.values()) {
      if (!actor.collecting) ids.push(actor.orbId);
    }
    return ids;
  }

  public findLootOrbNear(worldX: number, worldZ: number, radius = 0.78): LootOrbActor | null {
    let best: LootOrbActor | null = null;
    let bestDistSq = radius * radius;
    for (const actor of this.lootOrbs.values()) {
      if (actor.collecting) continue;
      const ax = actor.dropping ? actor.targetX : actor.x;
      const az = actor.dropping ? actor.targetZ : actor.z;
      const dx = ax - worldX;
      const dz = az - worldZ;
      const distSq = dx * dx + dz * dz;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        best = actor;
      }
    }
    return best;
  }

  public findLootOrbByRay(ray: THREE.Ray, hitRadius = 0.62): LootOrbActor | null {
    let best: LootOrbActor | null = null;
    let bestDistSq = hitRadius * hitRadius;
    for (const actor of this.lootOrbs.values()) {
      if (actor.collecting) continue;
      const cx = actor.dropping && actor.dropElapsed < actor.dropDelay ? actor.targetX : actor.x;
      const cy = actor.dropping && actor.dropElapsed < actor.dropDelay ? 0.44 : actor.y;
      const cz = actor.dropping && actor.dropElapsed < actor.dropDelay ? actor.targetZ : actor.z;
      this.scratchVec.set(cx, cy, cz);
      const radiusScale = Math.max(1, actor.baseScale);
      const distSq = ray.distanceSqToPoint(this.scratchVec) / (radiusScale * radiusScale);
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        best = actor;
      }
    }
    return best;
  }

  public findCollectibleLootOrbsNear(
    worldX: number,
    worldZ: number,
    radius = 0.95,
  ): LootOrbActor[] {
    const out: LootOrbActor[] = [];
    const rSq = radius * radius;
    for (const actor of this.lootOrbs.values()) {
      if (actor.collecting || !actor.readyToCollect) continue;
      const dx = actor.targetX - worldX;
      const dz = actor.targetZ - worldZ;
      if (dx * dx + dz * dz <= rSq) {
        out.push(actor);
      }
    }
    return out;
  }

  public magnetCollectLootOrb(
    orbId: string,
    targetResolver: () => { x: number; y: number; z: number },
    durationSec = 0.14,
    onBurst?: LootOrbBurstCallback,
    delaySec = 0,
  ): boolean {
    const actor = this.lootOrbs.get(orbId);
    if (!actor || actor.collecting) return false;
    actor.collecting = true;
    actor.dropping = false;
    actor.readyToCollect = true;
    actor.collectDelaySec = Math.max(0, delaySec);
    actor.collectElapsedSec = 0;
    actor.collectDurationSec = Math.max(0.06, durationSec);
    actor.collectStarted = false;
    actor.collectStartX = actor.x;
    actor.collectStartY = actor.y;
    actor.collectStartZ = actor.z;
    actor.collectTargetResolver = targetResolver;
    actor.onCollectBurst = onBurst ?? null;
    if (actor.collectDelaySec === 0) {
      actor.showGroundAndBeam = false;
      actor.collectStarted = true;
    }
    return true;
  }

  public collectLootOrb(
    orbId: string,
    onArrived?: LootOrbBurstCallback,
    targetWorld?: { x: number; y: number; z: number },
  ): boolean {
    const fixedTarget = {
      x: targetWorld?.x ?? -5.6,
      y: targetWorld?.y ?? 0.65,
      z: targetWorld?.z ?? 5.4,
    };
    return this.magnetCollectLootOrb(orbId, () => fixedTarget, 0.16, onArrived, 0);
  }

  public collectAllLootOrbs(
    targetResolver: () => { x: number; y: number; z: number },
    onBurst?: LootOrbBurstCallback,
  ): number {
    let count = 0;
    for (const actor of this.lootOrbs.values()) {
      if (actor.collecting) continue;
      if (actor.scaleX < 0.1) {
        actor.x = actor.targetX;
        actor.y = 0.44;
        actor.z = actor.targetZ;
        actor.scaleX = actor.baseScale;
        actor.scaleY = actor.baseScale;
        actor.scaleZ = actor.baseScale;
      }
      this.magnetCollectLootOrb(actor.orbId, targetResolver, 0.22, onBurst, count * 0.055);
      count += 1;
    }
    return count;
  }

  public playStarUpConvergence(
    targetWorld: { x: number; z: number },
    newStar: 2 | 3,
    onConvergenceHit?: () => void,
  ): void {
    const colorHex = newStar === 3 ? 0xf5c451 : 0xe2e8f0;
    const moteMat = this.materials.createBloomEmissiveMaterial(colorHex, 1.32);

    const offsets: readonly [number, number][] = [
      [-1.55, 0.95],
      [1.55, 0.95],
      [0, -1.35],
    ];

    let completedMotes = 0;
    for (const [ox, oz] of offsets) {
      const mote = new THREE.Mesh(this.moteGeo, moteMat);
      mote.position.set(targetWorld.x + ox, 0.55, targetWorld.z + oz);
      this.root.add(mote);

      const anim = { t: 0 };
      const tw = new Tween(anim)
        .to({ t: 1 }, 260)
        .easing(Easing.Cubic.In)
        .onUpdate(({ t }) => {
          const swirl = (1 - t) * 0.55;
          mote.position.set(
            targetWorld.x + ox * (1 - t) + Math.sin(t * Math.PI) * swirl,
            0.55 + Math.sin(t * Math.PI) * 0.95,
            targetWorld.z + oz * (1 - t),
          );
          mote.rotation.y += 0.25;
        })
        .onComplete(() => {
          this.root.remove(mote);
          completedMotes += 1;
          if (completedMotes === offsets.length) {
            this.eruptStarPillar(targetWorld.x, targetWorld.z, newStar);
            onConvergenceHit?.();
          }
        });
      this.tweenGroup.add(tw);
      tw.start();
    }
  }

  private eruptStarPillar(worldX: number, worldZ: number, star: 2 | 3): void {
    const slot = this.pillarPool.find((p) => !p.active) ?? this.pillarPool[0]!;
    slot.active = true;
    slot.ageSec = 0;
    slot.durationSec = star === 3 ? 0.92 : 0.72;
    slot.star = star;

    const color = new THREE.Color(star === 3 ? 0xf5c451 : 0xe2e8f0);
    slot.cylMat.color.copy(color);
    slot.cylMat.emissive.copy(color);
    slot.ringMat.color.copy(color);
    slot.ringMat.emissive.copy(color);

    slot.cylinder.position.set(worldX, 0.02, worldZ);
    slot.cylinder.scale.set(star === 3 ? 1.28 : 0.92, 1, star === 3 ? 1.28 : 0.92);
    slot.cylinder.visible = true;

    slot.collapseRing.position.set(worldX, star === 3 ? 2.2 : 0.45, worldZ);
    slot.collapseRing.scale.setScalar(star === 3 ? 1.65 : 0.85);
    slot.collapseRing.visible = true;

    slot.shockRing.position.set(worldX, 0.03, worldZ);
    slot.shockRing.scale.setScalar(0.35);
    slot.shockRing.visible = true;
  }

  private allocSpark(): SparkParticle {
    for (let i = 0; i < SPARK_POOL_SIZE; i += 1) {
      const idx = (this.sparkCursor + i) % SPARK_POOL_SIZE;
      const slot = this.sparkPool[idx]!;
      if (!slot.active) {
        this.sparkCursor = (idx + 1) % SPARK_POOL_SIZE;
        return slot;
      }
    }
    const slot = this.sparkPool[this.sparkCursor]!;
    this.sparkCursor = (this.sparkCursor + 1) % SPARK_POOL_SIZE;
    return slot;
  }

  private allocBeam(): BeamSlot {
    for (let i = 0; i < MAX_BEAMS; i += 1) {
      const idx = (this.beamCursor + i) % MAX_BEAMS;
      const slot = this.beamPool[idx]!;
      if (!slot.active) {
        this.beamCursor = (idx + 1) % MAX_BEAMS;
        return slot;
      }
    }
    const slot = this.beamPool[this.beamCursor]!;
    this.beamCursor = (this.beamCursor + 1) % MAX_BEAMS;
    return slot;
  }

  private allocRing(): RingSlot {
    for (let i = 0; i < MAX_RINGS; i += 1) {
      const idx = (this.ringCursor + i) % MAX_RINGS;
      const slot = this.ringPool[idx]!;
      if (!slot.active) {
        this.ringCursor = (idx + 1) % MAX_RINGS;
        return slot;
      }
    }
    const slot = this.ringPool[this.ringCursor]!;
    this.ringCursor = (this.ringCursor + 1) % MAX_RINGS;
    return slot;
  }

  private allocSlash(): SlashSlot {
    for (let i = 0; i < MAX_SLASHES; i += 1) {
      const idx = (this.slashCursor + i) % MAX_SLASHES;
      const slot = this.slashPool[idx]!;
      if (!slot.active) {
        this.slashCursor = (idx + 1) % MAX_SLASHES;
        return slot;
      }
    }
    const slot = this.slashPool[this.slashCursor]!;
    this.slashCursor = (this.slashCursor + 1) % MAX_SLASHES;
    return slot;
  }

  private allocBolt(): BoltSlot {
    for (let i = 0; i < MAX_BOLTS; i += 1) {
      const idx = (this.boltCursor + i) % MAX_BOLTS;
      const slot = this.boltPool[idx]!;
      if (!slot.active) {
        this.boltCursor = (idx + 1) % MAX_BOLTS;
        return slot;
      }
    }
    const slot = this.boltPool[this.boltCursor]!;
    this.boltCursor = (this.boltCursor + 1) % MAX_BOLTS;
    return slot;
  }

  private allocBeamPillar(): BeamPillarSlot {
    for (let i = 0; i < MAX_BEAM_PILLARS; i += 1) {
      const idx = (this.beamPillarCursor + i) % MAX_BEAM_PILLARS;
      const slot = this.beamPillarPool[idx]!;
      if (!slot.active) {
        this.beamPillarCursor = (idx + 1) % MAX_BEAM_PILLARS;
        return slot;
      }
    }
    const slot = this.beamPillarPool[this.beamPillarCursor]!;
    this.beamPillarCursor = (this.beamPillarCursor + 1) % MAX_BEAM_PILLARS;
    return slot;
  }

  private allocDome(): DomeSlot {
    for (let i = 0; i < MAX_DOMES; i += 1) {
      const idx = (this.domeCursor + i) % MAX_DOMES;
      const slot = this.domePool[idx]!;
      if (!slot.active) {
        this.domeCursor = (idx + 1) % MAX_DOMES;
        return slot;
      }
    }
    const slot = this.domePool[this.domeCursor]!;
    this.domeCursor = (this.domeCursor + 1) % MAX_DOMES;
    return slot;
  }

  private allocGhost(): GhostSlot {
    for (let i = 0; i < MAX_GHOSTS; i += 1) {
      const idx = (this.ghostCursor + i) % MAX_GHOSTS;
      const slot = this.ghostPool[idx]!;
      if (!slot.active) {
        this.ghostCursor = (idx + 1) % MAX_GHOSTS;
        return slot;
      }
    }
    const slot = this.ghostPool[this.ghostCursor]!;
    this.ghostCursor = (this.ghostCursor + 1) % MAX_GHOSTS;
    return slot;
  }

  private allocPetal(): PetalSlot {
    for (let i = 0; i < MAX_PETALS; i += 1) {
      const idx = (this.petalCursor + i) % MAX_PETALS;
      const slot = this.petalPool[idx]!;
      if (!slot.active) {
        this.petalCursor = (idx + 1) % MAX_PETALS;
        return slot;
      }
    }
    const slot = this.petalPool[this.petalCursor]!;
    this.petalCursor = (this.petalCursor + 1) % MAX_PETALS;
    return slot;
  }

  private allocScheduled(): ScheduledBeatSlot {
    for (let i = 0; i < MAX_SCHEDULED; i += 1) {
      const idx = (this.scheduledCursor + i) % MAX_SCHEDULED;
      const slot = this.scheduledPool[idx]!;
      if (!slot.active) {
        this.scheduledCursor = (idx + 1) % MAX_SCHEDULED;
        return slot;
      }
    }
    const slot = this.scheduledPool[this.scheduledCursor]!;
    this.scheduledCursor = (this.scheduledCursor + 1) % MAX_SCHEDULED;
    return slot;
  }

  public spawnBurstSparks(
    x: number,
    y: number,
    z: number,
    primaryHex: number,
    coreHex: number,
    count: number,
    speedScale = 1,
    upBias = 1.4,
    sizeScale = 1,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const slot = this.allocSpark();
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + (this.nextRand() - 0.5) * 0.65;
      const spd = (1.35 + this.nextRand() * 2.1) * speedScale;
      slot.active = true;
      slot.x = x + (this.nextRand() - 0.5) * 0.14;
      slot.y = y + (this.nextRand() - 0.5) * 0.12;
      slot.z = z + (this.nextRand() - 0.5) * 0.14;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = (upBias + this.nextRand() * 1.9) * speedScale;
      slot.vz = Math.sin(ang) * spd;
      slot.gravity = -6.8;
      slot.drag = 2.4;
      slot.ageSec = 0;
      slot.durationSec = 0.24 + this.nextRand() * 0.22;
      slot.baseScale = (0.52 + this.nextRand() * 0.55) * sizeScale;
      slot.spinSpeed = 5 + this.nextRand() * 7;
      slot.rotY = this.nextRand() * Math.PI * 2;
      slot.rotZ = this.nextRand() * Math.PI * 2;
      slot.color.setHex(i % 3 === 0 ? coreHex : primaryHex);
    }
  }

  public spawnImplodeSparks(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    primaryHex: number,
    secondaryHex: number,
    count: number,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const slot = this.allocSpark();
      const ang = this.nextRand() * Math.PI * 2;
      const dist = radius * (0.65 + this.nextRand() * 0.45);
      const sx = cx + Math.cos(ang) * dist;
      const sy = Math.max(0.08, cy + (this.nextRand() - 0.4) * radius * 0.55);
      const sz = cz + Math.sin(ang) * dist;
      const dur = 0.28 + this.nextRand() * 0.2;
      const inv = 1 / dur;
      const tangent = 0.55;
      slot.active = true;
      slot.x = sx;
      slot.y = sy;
      slot.z = sz;
      slot.vx = (cx - sx) * inv - Math.sin(ang) * tangent;
      slot.vy = (cy - sy) * inv;
      slot.vz = (cz - sz) * inv + Math.cos(ang) * tangent;
      slot.gravity = 0;
      slot.drag = 0.6;
      slot.ageSec = 0;
      slot.durationSec = dur;
      slot.baseScale = 0.56 + this.nextRand() * 0.48;
      slot.spinSpeed = 6 + this.nextRand() * 6;
      slot.rotY = ang;
      slot.rotZ = this.nextRand() * Math.PI;
      slot.color.setHex(i % 2 === 0 ? primaryHex : secondaryHex);
    }
  }

  private spawnDirectionalSparks(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    primaryHex: number,
    coreHex: number,
    count: number,
    spread: number,
    speed: number,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const slot = this.allocSpark();
      const spd = speed * (0.65 + this.nextRand() * 0.7);
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = (dirX + (this.nextRand() - 0.5) * spread) * spd;
      slot.vy = (dirY + (this.nextRand() - 0.3) * spread) * spd;
      slot.vz = (dirZ + (this.nextRand() - 0.5) * spread) * spd;
      slot.gravity = -4.2;
      slot.drag = 3.1;
      slot.ageSec = 0;
      slot.durationSec = 0.16 + this.nextRand() * 0.16;
      slot.baseScale = 0.46 + this.nextRand() * 0.42;
      slot.spinSpeed = 6 + this.nextRand() * 6;
      slot.rotY = this.nextRand() * Math.PI * 2;
      slot.rotZ = this.nextRand() * Math.PI * 2;
      slot.color.setHex(i % 2 === 0 ? coreHex : primaryHex);
    }
  }

  private spawnBeam(
    fx: number,
    fy: number,
    fz: number,
    tx: number,
    ty: number,
    tz: number,
    radiusStart: number,
    radiusEnd: number,
    durationSec: number,
    colorHex: number,
    intensity = 1.1,
    growSec = 0,
    flicker = 0,
    followFromId: string | null = null,
    followToId: string | null = null,
    fromOffsetY = 0.72,
    toOffsetY = 0.72,
  ): void {
    const slot = this.allocBeam();
    slot.active = true;
    slot.fx = fx;
    slot.fy = fy;
    slot.fz = fz;
    slot.tx = tx;
    slot.ty = ty;
    slot.tz = tz;
    slot.radiusStart = radiusStart;
    slot.radiusEnd = radiusEnd;
    slot.ageSec = 0;
    slot.durationSec = durationSec;
    slot.colorHex = colorHex;
    slot.intensity = intensity;
    slot.growSec = growSec;
    slot.flicker = flicker;
    slot.followFromId = followFromId;
    slot.followToId = followToId;
    slot.fromOffsetY = fromOffsetY;
    slot.toOffsetY = toOffsetY;
  }

  private spawnDualBeam(
    fx: number,
    fy: number,
    fz: number,
    tx: number,
    ty: number,
    tz: number,
    coreRadius: number,
    outerRadius: number,
    durationSec: number,
    primaryHex: number,
    coreHex: number,
    intensity = 1.15,
    growSec = 0.03,
    followFromId: string | null = null,
    followToId: string | null = null,
  ): void {
    this.spawnBeam(
      fx, fy, fz, tx, ty, tz,
      outerRadius, outerRadius * 0.25, durationSec, primaryHex, intensity * 0.85, growSec, 0.14,
      followFromId, followToId,
    );
    this.spawnBeam(
      fx, fy, fz, tx, ty, tz,
      coreRadius, coreRadius * 0.2, durationSec * 0.82, coreHex, intensity * 1.25, growSec, 0.06,
      followFromId, followToId,
    );
  }

  private spawnChainArc(
    fx: number,
    fy: number,
    fz: number,
    tx: number,
    ty: number,
    tz: number,
    segments: number,
    jitter: number,
    radius: number,
    durationSec: number,
    primaryHex: number,
    coreHex: number,
    intensity = 1.2,
  ): void {
    const segCount = Math.max(2, Math.min(8, segments));
    const dx = tx - fx;
    const dy = ty - fy;
    const dz = tz - fz;
    const horizLen = Math.hypot(dx, dz) || 1;
    const perpX = -dz / horizLen;
    const perpZ = dx / horizLen;

    let px = fx;
    let py = fy;
    let pz = fz;
    for (let s = 1; s <= segCount; s += 1) {
      const frac = s / segCount;
      const edgeAmp = s === segCount ? 0 : Math.sin(frac * Math.PI) * jitter;
      const side = (this.nextRand() - 0.5) * 2 * edgeAmp;
      const lift = (this.nextRand() - 0.35) * edgeAmp * 0.72;
      const nx = fx + dx * frac + perpX * side;
      const ny = Math.max(0.12, fy + dy * frac + lift);
      const nz = fz + dz * frac + perpZ * side;

      this.spawnBeam(px, py, pz, nx, ny, nz, radius * 1.75, radius * 0.5, durationSec, primaryHex, intensity * 0.85, 0, 0.35);
      this.spawnBeam(px, py, pz, nx, ny, nz, radius * 0.78, radius * 0.2, durationSec * 0.82, coreHex, intensity * 1.35, 0, 0.25);

      px = nx;
      py = ny;
      pz = nz;
    }
  }

  private spawnGroundRing(
    x: number,
    y: number,
    z: number,
    startRadius: number,
    endRadius: number,
    durationSec: number,
    colorHex: number,
    intensity = 1.05,
    thicknessScale = 1,
    spinSpeed = 0,
    liftY = 0,
    followId: string | null = null,
    pulseFreq = 0,
  ): void {
    const slot = this.allocRing();
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.quat.identity();
    slot.startRadius = startRadius;
    slot.endRadius = endRadius;
    slot.thicknessScale = thicknessScale;
    slot.ageSec = 0;
    slot.durationSec = durationSec;
    slot.colorHex = colorHex;
    slot.intensity = intensity;
    slot.spinSpeed = spinSpeed;
    slot.liftY = liftY;
    slot.followId = followId;
    slot.followOffsetY = y;
    slot.pulseFreq = pulseFreq;
  }

  private spawnAxisRing(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    startRadius: number,
    endRadius: number,
    durationSec: number,
    colorHex: number,
    intensity = 1.15,
    thicknessScale = 1.1,
    spinSpeed = 4,
  ): void {
    const slot = this.allocRing();
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    this.scratchDir.set(dirX, dirY, dirZ);
    if (this.scratchDir.lengthSq() > 1e-6) {
      this.scratchDir.normalize();
      slot.quat.setFromUnitVectors(this.scratchAxisY, this.scratchDir);
    } else {
      slot.quat.identity();
    }
    slot.startRadius = startRadius;
    slot.endRadius = endRadius;
    slot.thicknessScale = thicknessScale;
    slot.ageSec = 0;
    slot.durationSec = durationSec;
    slot.colorHex = colorHex;
    slot.intensity = intensity;
    slot.spinSpeed = spinSpeed;
    slot.liftY = 0;
    slot.followId = null;
    slot.followOffsetY = y;
    slot.pulseFreq = 0;
  }

  private spawnSlash(
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    roll: number,
    sweepStart: number,
    sweepEnd: number,
    startScale: number,
    endScale: number,
    durationSec: number,
    colorHex: number,
    intensity = 1.25,
  ): void {
    const slot = this.allocSlash();
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.yaw = yaw;
    slot.pitch = pitch;
    slot.roll = roll;
    slot.sweepStart = sweepStart;
    slot.sweepEnd = sweepEnd;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.ageSec = 0;
    slot.durationSec = durationSec;
    slot.colorHex = colorHex;
    slot.intensity = intensity;
  }

  private spawnBolt(
    fx: number,
    fy: number,
    fz: number,
    tx: number,
    ty: number,
    tz: number,
    speed: number,
    arcHeight: number,
    lateralSway: number,
    scaleX: number,
    scaleY: number,
    scaleZ: number,
    colorHex: number,
    coreHex: number,
    trailKind: BoltTrailKind,
    impactKind: BoltImpactKind,
    impactScale = 1,
    spinSpeed = 0,
    intensity = 1.2,
  ): void {
    const slot = this.allocBolt();
    const dx = tx - fx;
    const dy = ty - fy;
    const dz = tz - fz;
    const dist = Math.hypot(dx, dy, dz);
    const hLen = Math.hypot(dx, dz) || 1;
    slot.active = true;
    slot.fx = fx;
    slot.fy = fy;
    slot.fz = fz;
    slot.tx = tx;
    slot.ty = ty;
    slot.tz = tz;
    slot.prevX = fx;
    slot.prevY = fy;
    slot.prevZ = fz;
    slot.arcHeight = arcHeight;
    slot.lateralSway = lateralSway;
    slot.perpX = -dz / hLen;
    slot.perpZ = dx / hLen;
    slot.scaleX = scaleX;
    slot.scaleY = scaleY;
    slot.scaleZ = scaleZ;
    slot.spinSpeed = spinSpeed;
    slot.ageSec = 0;
    slot.durationSec = Math.max(0.08, dist / Math.max(3, speed));
    slot.colorHex = colorHex;
    slot.coreHex = coreHex;
    slot.intensity = intensity;
    slot.trailKind = trailKind;
    slot.trailAccum = 0;
    slot.impactKind = impactKind;
    slot.impactScale = impactScale;
  }

  private spawnBeamPillar(
    x: number,
    y: number,
    z: number,
    startRadius: number,
    endRadius: number,
    height: number,
    durationSec: number,
    colorHex: number,
    intensity = 1.15,
    dropFromSky = false,
    spinSpeed = 2.4,
    followId: string | null = null,
  ): void {
    const slot = this.allocBeamPillar();
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.startRadius = startRadius;
    slot.endRadius = endRadius;
    slot.height = height;
    slot.dropFromSky = dropFromSky;
    slot.ageSec = 0;
    slot.durationSec = durationSec;
    slot.colorHex = colorHex;
    slot.intensity = intensity;
    slot.spinSpeed = spinSpeed;
    slot.followId = followId;
  }

  private spawnShieldDome(
    x: number,
    y: number,
    z: number,
    radius: number,
    durationSec: number,
    colorHex: number,
    intensity = 0.85,
    followId: string | null = null,
    heightScale = 1.05,
    spinSpeed = 0.85,
    pulseFreq = 4.2,
  ): void {
    const slot = this.allocDome();
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.radius = radius;
    slot.heightScale = heightScale;
    slot.ageSec = 0;
    slot.durationSec = durationSec;
    slot.colorHex = colorHex;
    slot.intensity = intensity;
    slot.spinSpeed = spinSpeed;
    slot.pulseFreq = pulseFreq;
    slot.followId = followId;
  }

  public spawnAfterimageGhost(
    x: number,
    y: number,
    z: number,
    yaw: number,
    colorHex: number,
    scale = 1,
    durationSec = 0.28,
    intensity = 0.92,
  ): void {
    const slot = this.allocGhost();
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.yaw = yaw;
    slot.scale = scale;
    slot.ageSec = 0;
    slot.durationSec = durationSec;
    slot.colorHex = colorHex;
    slot.intensity = intensity;
  }

  private spawnPetal(
    mode: PetalMode,
    x: number,
    y: number,
    z: number,
    colorHex: number,
    durationSec: number,
    opts: {
      vx?: number;
      vy?: number;
      vz?: number;
      cx?: number;
      cy?: number;
      cz?: number;
      orbitRadius?: number;
      orbitEndRadius?: number;
      orbitAngle?: number;
      orbitSpeed?: number;
      yaw?: number;
      pitch?: number;
      roll?: number;
      spinSpeed?: number;
      scaleX?: number;
      scaleY?: number;
      scaleZ?: number;
      intensity?: number;
      followId?: string | null;
    },
  ): void {
    const slot = this.allocPetal();
    slot.active = true;
    slot.mode = mode;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = opts.vx ?? 0;
    slot.vy = opts.vy ?? 0;
    slot.vz = opts.vz ?? 0;
    slot.cx = opts.cx ?? x;
    slot.cy = opts.cy ?? y;
    slot.cz = opts.cz ?? z;
    slot.orbitRadius = opts.orbitRadius ?? 0.5;
    slot.orbitEndRadius = opts.orbitEndRadius ?? 1.6;
    slot.orbitAngle = opts.orbitAngle ?? 0;
    slot.orbitSpeed = opts.orbitSpeed ?? 1;
    slot.yaw = opts.yaw ?? 0;
    slot.pitch = opts.pitch ?? 0;
    slot.roll = opts.roll ?? 0;
    slot.spinSpeed = opts.spinSpeed ?? 0;
    slot.scaleX = opts.scaleX ?? 1;
    slot.scaleY = opts.scaleY ?? 1;
    slot.scaleZ = opts.scaleZ ?? 1;
    slot.ageSec = 0;
    slot.durationSec = durationSec;
    slot.colorHex = colorHex;
    slot.intensity = opts.intensity ?? 1.05;
    slot.followId = opts.followId ?? null;
  }

  private spawnSingularity(
    x: number,
    y: number,
    z: number,
    durationSec: number,
    radius = 1.2,
  ): void {
    const slot = this.singularityPool.find((s) => !s.active) ?? this.singularityPool[0]!;
    slot.active = true;
    slot.ageSec = 0;
    slot.durationSec = durationSec;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.radius = radius;
    slot.pullAccum = 0;
    slot.group.position.set(x, y, z);
    slot.group.scale.setScalar(0.05);
    slot.group.visible = true;
    slot.photonMat.opacity = 0.92;
  }

  private scheduleBeat(
    delaySec: number,
    kind: ScheduledBeatKind,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    primaryHex: number,
    secondaryHex: number,
    coreHex: number,
    scale = 1,
    count = 1,
    yaw = 0,
    cx = 0,
    cy = 0,
    cz = 0,
  ): void {
    const slot = this.allocScheduled();
    slot.active = true;
    slot.delaySec = delaySec;
    slot.kind = kind;
    slot.ax = ax;
    slot.ay = ay;
    slot.az = az;
    slot.bx = bx;
    slot.by = by;
    slot.bz = bz;
    slot.cx = cx;
    slot.cy = cy;
    slot.cz = cz;
    slot.primaryHex = primaryHex;
    slot.secondaryHex = secondaryHex;
    slot.coreHex = coreHex;
    slot.scale = scale;
    slot.count = count;
    slot.yaw = yaw;
  }

  public spawnMoveVfx(
    style: MoveVfxStyle,
    x: number,
    y: number,
    z: number,
    yawRad: number,
    primaryHex: number,
    secondaryHex: number,
  ): void {
    const backX = -Math.sin(yawRad);
    const backZ = -Math.cos(yawRad);
    switch (style) {
      case 'maglev_stardust': {
        this.spawnGroundRing(x, y + 0.04, z, 0.14, 0.42, 0.28, primaryHex, 0.55, 0.65, 1.5, 0.04);
        for (let i = 0; i < 2; i += 1) {
          const sp = this.allocSpark();
          sp.active = true;
          sp.x = x + (this.nextRand() - 0.5) * 0.28;
          sp.y = y + 0.08 + this.nextRand() * 0.12;
          sp.z = z + (this.nextRand() - 0.5) * 0.28;
          sp.vx = backX * 0.35 + (this.nextRand() - 0.5) * 0.22;
          sp.vy = 0.55 + this.nextRand() * 0.35;
          sp.vz = backZ * 0.35 + (this.nextRand() - 0.5) * 0.22;
          sp.gravity = -0.35;
          sp.drag = 2.0;
          sp.ageSec = 0;
          sp.durationSec = 0.28 + this.nextRand() * 0.14;
          sp.baseScale = 0.36 + this.nextRand() * 0.2;
          sp.spinSpeed = 4;
          sp.rotY = this.nextRand() * Math.PI * 2;
          sp.rotZ = 0;
          sp.color.setHex(i === 0 ? primaryHex : secondaryHex);
        }
        break;
      }
      case 'heavy_stomp_ring': {
        this.spawnGroundRing(x, y + 0.03, z, 0.18, 0.68, 0.32, primaryHex, 0.68, 1.15, 0, 0);
        this.spawnBurstSparks(x, y + 0.08, z, primaryHex, secondaryHex, 3, 0.52, 0.9, 0.62);
        break;
      }
      case 'warp_afterimage': {
        this.spawnAfterimageGhost(x, y, z, yawRad, primaryHex, 0.88, 0.22, 0.68);
        this.spawnDirectionalSparks(x, y + 0.45, z, backX, 0.15, backZ, primaryHex, secondaryHex, 2, 0.35, 1.2);
        break;
      }
      case 'sonar_ripple': {
        this.spawnGroundRing(x, y + 0.04, z, 0.16, 0.82, 0.42, primaryHex, 0.62, 0.78, 0, 0.02);
        this.spawnGroundRing(x, y + 0.06, z, 0.1, 0.52, 0.32, secondaryHex, 0.45, 0.62, 0, 0.03);
        break;
      }
      case 'swarm_embers': {
        for (let i = 0; i < 3; i += 1) {
          const sp = this.allocSpark();
          sp.active = true;
          sp.x = x + backX * 0.22 + (this.nextRand() - 0.5) * 0.34;
          sp.y = y + 0.16 + this.nextRand() * 0.34;
          sp.z = z + backZ * 0.22 + (this.nextRand() - 0.5) * 0.34;
          sp.vx = backX * 0.55 + (this.nextRand() - 0.5) * 0.5;
          sp.vy = 0.6 + this.nextRand() * 0.5;
          sp.vz = backZ * 0.55 + (this.nextRand() - 0.5) * 0.5;
          sp.gravity = 0.2;
          sp.drag = 2.2;
          sp.ageSec = 0;
          sp.durationSec = 0.26 + this.nextRand() * 0.16;
          sp.baseScale = 0.34 + this.nextRand() * 0.22;
          sp.spinSpeed = 7;
          sp.rotY = this.nextRand() * Math.PI * 2;
          sp.rotZ = this.nextRand() * Math.PI;
          sp.color.setHex(i === 0 ? secondaryHex : primaryHex);
        }
        break;
      }
      case 'photon_wake': {
        const perpX = -backZ;
        const perpZ = backX;
        for (const side of [-0.18, 0.18]) {
          this.spawnBeam(
            x + perpX * side,
            y + 0.24,
            z + perpZ * side,
            x + perpX * side + backX * 0.55,
            y + 0.22,
            z + perpZ * side + backZ * 0.55,
            0.034,
            0.008,
            0.18,
            primaryHex,
            0.78,
          );
        }
        break;
      }
    }
  }

  public spawnBasicAttackVfx(
    spec: UnitChoreographySpec,
    from: { readonly x: number; readonly y: number; readonly z: number },
    to: { readonly x: number; readonly y: number; readonly z: number },
    yawRad: number,
  ): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const dirX = dx / dist;
    const dirY = dy / dist;
    const dirZ = dz / dist;
    const perpX = -dirZ;
    const perpZ = dirX;
    const sc = spec.attackScale;

    switch (spec.attackStyle) {
      case 'railgun_slug': {
        const shots = Math.max(1, spec.attackCount);
        for (let i = 0; i < shots; i += 1) {
          const sideOff = shots > 1 ? (i === 0 ? -0.16 : 0.16) : 0;
          const sx = from.x + perpX * sideOff;
          const sy = from.y;
          const sz = from.z + perpZ * sideOff;
          this.spawnAxisRing(
            sx + dirX * 0.28, sy, sz + dirZ * 0.28,
            dirX, dirY, dirZ,
            0.12 * sc, 0.52 * sc, 0.19, spec.secondaryHex, 1.2, 1.15, 6,
          );
          this.spawnDualBeam(
            sx, sy, sz, to.x, to.y, to.z,
            0.028 * sc, 0.068 * sc, 0.14 + i * 0.04, spec.primaryHex, spec.coreHex, 1.18, 0.02,
          );
          this.spawnBolt(
            sx, sy, sz, to.x, to.y, to.z,
            spec.attackSpeed, spec.attackArc, 0,
            0.65 * sc, 0.65 * sc, 3.2 * sc,
            spec.primaryHex, spec.coreHex, 'none', 'shock', 0.72 * sc, 0, 1.35,
          );
        }
        this.spawnDirectionalSparks(
          from.x + dirX * 0.24, from.y, from.z + dirZ * 0.24,
          dirX, dirY, dirZ, spec.primaryHex, spec.coreHex, 5, 0.45, 3.2,
        );
        break;
      }
      case 'quad_railgun_burst': {
        for (const side of [-0.24, 0.24]) {
          const sx = from.x + perpX * side;
          const sz = from.z + perpZ * side;
          this.spawnAxisRing(
            sx + dirX * 0.24, from.y, sz + dirZ * 0.24,
            dirX, dirY, dirZ, 0.1 * sc, 0.44 * sc, 0.16, spec.secondaryHex, 1.15, 1, 5,
          );
          this.spawnDualBeam(
            sx, from.y, sz, to.x + perpX * side * 0.25, to.y, to.z + perpZ * side * 0.25,
            0.024 * sc, 0.056 * sc, 0.13, spec.primaryHex, spec.coreHex, 1.15, 0.02,
          );
          this.spawnBolt(
            sx, from.y, sz, to.x, to.y, to.z,
            spec.attackSpeed, 0.06, side * 0.15,
            0.55 * sc, 0.55 * sc, 2.8 * sc,
            spec.primaryHex, spec.coreHex, 'none', 'spark', 0.68 * sc, 0, 1.3,
          );
        }
        this.scheduleBeat(
          0.08, 'quad_rail_followup',
          from.x, from.y + 0.12, from.z, to.x, to.y, to.z,
          spec.primaryHex, spec.secondaryHex, spec.coreHex, sc, 2, yawRad,
        );
        break;
      }
      case 'laser_beam': {
        this.spawnAxisRing(
          from.x + dirX * 0.2, from.y, from.z + dirZ * 0.2,
          dirX, dirY, dirZ, 0.08 * sc, 0.36 * sc, 0.16, spec.coreHex, 1.15, 0.9, 8,
        );
        this.spawnDualBeam(
          from.x, from.y, from.z, to.x, to.y, to.z,
          0.032 * sc, 0.084 * sc, 0.19, spec.primaryHex, spec.coreHex, 1.28, 0.02,
        );
        this.spawnGroundRing(to.x, to.y, to.z, 0.08 * sc, 0.56 * sc, 0.22, spec.primaryHex, 1.1, 0.95);
        this.spawnBurstSparks(to.x, to.y, to.z, spec.primaryHex, spec.coreHex, 7, 1.05, 1.2, 0.78 * sc);
        break;
      }
      case 'arc_lightning': {
        const bolts = Math.max(1, spec.attackCount);
        for (let b = 0; b < bolts; b += 1) {
          this.spawnChainArc(
            from.x, from.y, from.z, to.x, to.y, to.z,
            5, 0.34 * sc, 0.036 * sc, 0.2 + b * 0.05, spec.primaryHex, spec.coreHex, 1.28,
          );
        }
        this.spawnBurstSparks(to.x, to.y, to.z, spec.primaryHex, spec.coreHex, 8, 1.15, 1.1, 0.8 * sc);
        this.spawnGroundRing(to.x, 0.05, to.z, 0.12 * sc, 0.62 * sc, 0.24, spec.secondaryHex, 0.95, 0.85);
        break;
      }
      case 'antimatter_arc': {
        this.spawnChainArc(
          from.x, from.y, from.z, to.x, to.y, to.z,
          5, 0.38 * sc, 0.04 * sc, 0.22, spec.primaryHex, spec.coreHex, 1.3,
        );
        this.spawnChainArc(
          from.x, from.y, from.z, to.x, to.y, to.z,
          4, 0.44 * sc, 0.032 * sc, 0.24, spec.secondaryHex, spec.coreHex, 1.15,
        );
        this.spawnImplodeSparks(to.x, to.y, to.z, 0.72 * sc, spec.primaryHex, spec.secondaryHex, 7);
        this.spawnGroundRing(to.x, to.y, to.z, 0.52 * sc, 0.1 * sc, 0.22, spec.secondaryHex, 1.15, 1.05);
        break;
      }
      case 'melee_slash_arc': {
        const hitX = from.x + dirX * Math.min(dist, 0.95);
        const hitZ = from.z + dirZ * Math.min(dist, 0.95);
        this.spawnSlash(
          hitX, from.y, hitZ,
          yawRad, 0.08, spec.slashTiltRad,
          -1.15, 1.05, 0.72 * sc, 1.18 * sc, 0.22, spec.primaryHex, 1.28,
        );
        this.spawnSlash(
          hitX, from.y, hitZ,
          yawRad, 0.08, spec.slashTiltRad,
          -1.08, 1.0, 0.66 * sc, 1.08 * sc, 0.16, spec.coreHex, 1.35,
        );
        this.spawnBurstSparks(to.x, to.y, to.z, spec.primaryHex, spec.coreHex, 7, 1.1, 1.1, 0.76 * sc);
        break;
      }
      case 'dual_blade_cross': {
        const hitX = from.x + dirX * Math.min(dist, 0.92);
        const hitZ = from.z + dirZ * Math.min(dist, 0.92);
        this.spawnSlash(
          hitX, from.y, hitZ,
          yawRad, 0.12, spec.slashTiltRad,
          -1.15, 1.05, 0.7 * sc, 1.12 * sc, 0.2, spec.primaryHex, 1.25,
        );
        this.spawnSlash(
          hitX, from.y, hitZ,
          yawRad, 0.12, spec.slashTiltRad,
          -1.05, 1.0, 0.64 * sc, 1.04 * sc, 0.14, spec.coreHex, 1.35,
        );
        this.scheduleBeat(
          0.06, 'dual_blade_followup',
          hitX, from.y + 0.05, hitZ, to.x, to.y, to.z,
          spec.secondaryHex, spec.primaryHex, spec.coreHex, sc, 1, yawRad,
          spec.slashTiltRad, 0, 0,
        );
        break;
      }
      case 'heavy_slam_shock': {
        const sx = to.x;
        const sz = to.z;
        this.spawnGroundRing(sx, 0.04, sz, 0.18 * sc, 1.28 * sc, 0.32, spec.primaryHex, 1.22, 1.45, 0, 0);
        this.spawnGroundRing(sx, 0.06, sz, 0.12 * sc, 0.82 * sc, 0.24, spec.coreHex, 1.28, 1.1, 0, 0.04);
        this.spawnBeamPillar(sx, 0.02, sz, 0.44 * sc, 0.08 * sc, 1.35 * sc, 0.2, spec.secondaryHex, 0.92);
        this.spawnBurstSparks(sx, 0.24, sz, spec.primaryHex, spec.coreHex, 9, 1.15, 1.85, 0.92 * sc);
        break;
      }
      case 'torpedo_salvo': {
        const count = Math.max(2, spec.attackCount);
        for (let i = 0; i < count; i += 1) {
          const sign = i % 2 === 0 ? -1 : 1;
          const sx = from.x + perpX * sign * 0.28;
          const sz = from.z + perpZ * sign * 0.28;
          this.spawnBolt(
            sx, from.y + 0.08, sz, to.x, to.y, to.z,
            spec.attackSpeed, spec.attackArc + 0.15, sign * 0.56,
            1.05 * sc, 1.05 * sc, 1.75 * sc,
            i % 2 === 0 ? spec.primaryHex : spec.secondaryHex, spec.coreHex,
            'spark', 'shock', 0.84 * sc, 6, 1.25,
          );
        }
        this.spawnDirectionalSparks(from.x, from.y, from.z, dirX, 0.2, dirZ, spec.primaryHex, spec.coreHex, 4, 0.6, 2.2);
        break;
      }
      case 'swarm_darts': {
        const count = Math.max(3, spec.attackCount);
        for (let i = 0; i < count; i += 1) {
          const ratio = (i / (count - 1)) - 0.5;
          const sx = from.x + perpX * ratio * 0.55;
          const sy = from.y + Math.abs(ratio) * 0.22;
          const sz = from.z + perpZ * ratio * 0.55;
          this.spawnBolt(
            sx, sy, sz, to.x, to.y, to.z,
            spec.attackSpeed * (0.9 + (i % 2) * 0.18),
            spec.attackArc + Math.abs(ratio) * 0.24,
            ratio * 0.85,
            0.46 * sc, 0.46 * sc, 1.35 * sc,
            i % 2 === 0 ? spec.primaryHex : spec.secondaryHex, spec.coreHex,
            'spark', 'spark', 0.58 * sc, 10, 1.2,
          );
        }
        break;
      }
      case 'sonar_wave': {
        const waves = Math.max(2, spec.attackCount);
        for (let i = 0; i < waves; i += 1) {
          this.spawnBolt(
            from.x, from.y, from.z, to.x, to.y, to.z,
            spec.attackSpeed * (1 - i * 0.15), 0.08, 0,
            1.4 * sc, 0.4 * sc, 0.55 * sc,
            i === 0 ? spec.primaryHex : spec.secondaryHex, spec.coreHex,
            'ring_wake', 'sonar', 0.9 * sc, 0, 1.15,
          );
        }
        this.spawnAxisRing(
          from.x + dirX * 0.3, from.y, from.z + dirZ * 0.3,
          dirX, dirY, dirZ, 0.22 * sc, 0.92 * sc, 0.34, spec.primaryHex, 1.05, 1.05, 2,
        );
        break;
      }
      case 'chrono_orb': {
        const count = Math.max(1, spec.attackCount);
        for (let i = 0; i < count; i += 1) {
          const sway = count > 1 ? (i === 0 ? -0.34 : 0.34) : 0;
          this.spawnBolt(
            from.x, from.y, from.z, to.x, to.y, to.z,
            spec.attackSpeed, spec.attackArc, sway,
            1.28 * sc, 1.28 * sc, 1.28 * sc,
            i === 0 ? spec.primaryHex : spec.secondaryHex, spec.coreHex,
            'spark', 'flare', 0.82 * sc, 12, 1.25,
          );
        }
        this.spawnGroundRing(from.x, from.y, from.z, 0.14 * sc, 0.52 * sc, 0.28, spec.primaryHex, 0.95, 0.85, 5);
        break;
      }
      case 'gravity_lance': {
        this.spawnAxisRing(
          from.x + dirX * 0.3, from.y, from.z + dirZ * 0.3,
          dirX, dirY, dirZ, 0.48 * sc, 0.14 * sc, 0.24, spec.primaryHex, 1.25, 1.2, 6,
        );
        this.spawnDualBeam(
          from.x, from.y, from.z, to.x, to.y, to.z,
          0.036 * sc, 0.105 * sc, 0.22, spec.primaryHex, spec.coreHex, 1.32, 0.03,
        );
        this.spawnBolt(
          from.x, from.y, from.z, to.x, to.y, to.z,
          spec.attackSpeed, spec.attackArc, 0,
          0.88 * sc, 0.88 * sc, 3.6 * sc,
          spec.primaryHex, spec.coreHex, 'spark', 'gravity', 1.05 * sc, 8, 1.35,
        );
        break;
      }
    }
  }


  public spawnSkillChoreoVfx(
    spec: UnitChoreographySpec,
    casterId: string,
    from: { readonly x: number; readonly y: number; readonly z: number },
    targetPos: { readonly x: number; readonly y: number; readonly z: number },
    yawRad: number,
    resolved: ResolvedSkillTargets,
  ): void {
    const dx = targetPos.x - from.x;
    const dz = targetPos.z - from.z;
    const dist = Math.hypot(dx, dz) || 1;
    const dirX = dx / dist;
    const dirZ = dz / dist;
    const perpX = -dirZ;
    const perpZ = dirX;
    const pHex = spec.primaryHex;
    const sHex = spec.secondaryHex;
    const cHex = spec.coreHex;
    const dur = spec.skillDurationSec;

    switch (spec.skillKind) {
      case 'hex_plasma_shield': {
        this.spawnShieldDome(from.x, 0.02, from.z, 0.92, dur, pHex, 0.88, casterId, 1.08, 0.75, 4.5);
        this.spawnGroundRing(from.x, 0.06, from.z, 0.35, 1.38, 0.52, sHex, 1.15, 1.25, 2.5, 0.08, casterId);
        this.spawnGroundRing(from.x, 0.45, from.z, 0.82, 0.96, dur, pHex, 0.72, 0.9, 1.8, 0, casterId, 3.8);
        this.spawnBurstSparks(from.x, 0.55, from.z, pHex, cHex, 12, 0.95, 1.3, 0.9);
        break;
      }
      case 'nano_repair_tether': {
        const ally = resolved.lowestHpAllies[0] ?? { id: casterId, x: from.x, y: from.y, z: from.z };
        this.spawnDualBeam(
          from.x, from.y, from.z, ally.x, ally.y, ally.z,
          0.036, 0.095, Math.min(2.2, dur), pHex, sHex, 1.15, 0.05, casterId, ally.id ?? null,
        );
        this.spawnShieldDome(ally.x, 0.02, ally.z, 0.84, dur, pHex, 0.65, ally.id ?? null, 1.02, 1.2, 4.2);
        this.spawnGroundRing(ally.x, 0.06, ally.z, 0.25, 1.24, 0.55, sHex, 1.1, 1.1, 3.2, 0.14, ally.id ?? null);
        this.spawnBurstSparks(ally.x, 0.5, ally.z, sHex, cHex, 12, 0.85, 1.8, 0.85);
        break;
      }
      case 'flank_prism_dash': {
        const flankX = targetPos.x + perpX * 0.95;
        const flankZ = targetPos.z + perpZ * 0.95;
        this.spawnDualBeam(from.x, from.y, from.z, flankX, 0.72, flankZ, 0.032, 0.09, 0.3, pHex, cHex, 1.25, 0.02);
        this.spawnDualBeam(flankX, 0.72, flankZ, targetPos.x, targetPos.y, targetPos.z, 0.044, 0.11, 0.34, pHex, cHex, 1.35, 0.03);
        const strikeYaw = Math.atan2(targetPos.x - flankX, targetPos.z - flankZ);
        this.spawnSlash(targetPos.x, 0.72, targetPos.z, strikeYaw, 0.12, 0.34, -1.25, 1.25, 0.85, 1.52, 0.28, pHex, 1.35);
        this.spawnSlash(targetPos.x, 0.72, targetPos.z, strikeYaw, 0.12, 0.34, -1.15, 1.15, 0.78, 1.38, 0.2, cHex, 1.4);
        this.spawnGroundRing(targetPos.x, 0.08, targetPos.z, 1.05, 0.22, 0.42, sHex, 1.1, 1.2, 4);
        this.spawnBurstSparks(targetPos.x, 0.72, targetPos.z, pHex, cHex, 14, 1.25, 1.4, 0.92);
        break;
      }
      case 'chain_lightning_arc': {
        const e0 = resolved.enemies[0] ?? targetPos;
        const e1 = resolved.enemies[1];
        this.spawnChainArc(from.x, from.y, from.z, e0.x, e0.y, e0.z, 6, 0.44, 0.052, 0.38, pHex, cHex, 1.4);
        this.spawnGroundRing(e0.x, 0.06, e0.z, 0.2, 1.12, 0.34, pHex, 1.2, 1.15);
        this.spawnBurstSparks(e0.x, e0.y, e0.z, pHex, cHex, 12, 1.2, 1.5, 0.9);
        if (e1) {
          this.spawnChainArc(e0.x, e0.y, e0.z, e1.x, e1.y, e1.z, 5, 0.42, 0.048, 0.42, sHex, cHex, 1.35);
          this.spawnGroundRing(e1.x, 0.06, e1.z, 0.2, 1.05, 0.36, sHex, 1.15, 1.1);
          this.spawnBurstSparks(e1.x, e1.y, e1.z, sHex, cHex, 10, 1.1, 1.4, 0.85);
        }
        break;
      }
      case 'hourglass_beacon_wave': {
        this.spawnBeamPillar(from.x, 0.02, from.z, 0.48, 0.14, 3.6, 0.85, pHex, 1.15, false, 3.2);
        this.spawnGroundRing(from.x, 0.06, from.z, 0.22, 2.35, 0.72, pHex, 1.15, 1.25, 2.2);
        this.spawnGroundRing(from.x, 0.16, from.z, 0.28, 1.85, 0.82, sHex, 0.95, 0.95, -2.5, 0.35);
        for (let i = 0; i < 6; i += 1) {
          const ang = (i / 6) * Math.PI * 2;
          this.spawnPetal('orbit', from.x, 0.42, from.z, i % 2 === 0 ? pHex : sHex, 1.4, {
            cx: from.x, cy: 0.45, cz: from.z,
            orbitRadius: 0.42, orbitEndRadius: 1.55, orbitAngle: ang, orbitSpeed: 3.2,
            scaleX: 0.65, scaleY: 0.65, scaleZ: 0.95, intensity: 1.15,
          });
        }
        const allies = resolved.nearestAllies.length > 0 ? resolved.nearestAllies.slice(0, 2) : [{ id: casterId, x: from.x, y: from.y, z: from.z }];
        for (const ally of allies) {
          this.spawnDualBeam(from.x, from.y, from.z, ally.x, ally.y, ally.z, 0.026, 0.072, 0.7, pHex, cHex, 1.1, 0.04, casterId, ally.id ?? null);
          this.spawnGroundRing(ally.x, 0.06, ally.z, 0.2, 1.05, 0.65, pHex, 1.05, 1.0, 2.5, 0.18, ally.id ?? null);
          this.spawnBurstSparks(ally.x, 0.45, ally.z, pHex, cHex, 8, 0.75, 1.6, 0.78);
        }
        break;
      }
      case 'gravity_damping_ring': {
        this.spawnGroundRing(targetPos.x, 0.06, targetPos.z, 0.35, 2.15, 0.85, pHex, 1.22, 1.45, 1.8);
        this.spawnGroundRing(targetPos.x, 0.14, targetPos.z, 1.85, 1.65, dur, sHex, 0.78, 1.15, -1.2, 0, null, 4.5);
        this.spawnGroundRing(targetPos.x, 0.48, targetPos.z, 1.55, 0.35, 0.68, pHex, 1.05, 1.0, 2.4, -0.32);
        this.spawnDomeLikeWave(targetPos.x, targetPos.z, 1.65, 1.2, sHex);
        this.spawnImplodeSparks(targetPos.x, 0.42, targetPos.z, 1.8, pHex, sHex, 14);
        break;
      }
      case 'starchart_calibration_pillar': {
        const ally = resolved.lowestHpAllies[0] ?? { id: casterId, x: from.x, y: from.y, z: from.z };
        this.spawnBeamPillar(ally.x, 0.02, ally.z, 0.68, 0.22, 5.8, 1.15, pHex, 1.2, true, 2.8, ally.id ?? null);
        this.spawnBeamPillar(ally.x, 0.02, ally.z, 0.34, 0.1, 5.8, 0.95, cHex, 1.35, true, -3.5, ally.id ?? null);
        this.spawnGroundRing(ally.x, 0.08, ally.z, 0.25, 1.45, 0.95, sHex, 1.15, 1.1, 3.2, 0.12, ally.id ?? null);
        this.spawnGroundRing(ally.x, 1.15, ally.z, 1.12, 0.48, 0.9, pHex, 1.05, 0.95, -4.5, -0.75, ally.id ?? null);
        for (let i = 0; i < 6; i += 1) {
          this.spawnPetal('orbit', ally.x, 0.65, ally.z, i % 2 === 0 ? pHex : sHex, 1.15, {
            cx: ally.x, cy: 0.72, cz: ally.z,
            orbitRadius: 0.95, orbitEndRadius: 0.32, orbitAngle: (i / 6) * Math.PI * 2, orbitSpeed: 4.0,
            scaleX: 0.62, scaleY: 0.62, scaleZ: 0.85, followId: ally.id ?? null,
          });
        }
        this.spawnBurstSparks(ally.x, 0.55, ally.z, pHex, cHex, 12, 0.8, 1.9, 0.82);
        break;
      }
      case 'wingblade_flank_cleave': {
        const midX = from.x + dirX * Math.min(dist, 1.35);
        const midZ = from.z + dirZ * Math.min(dist, 1.35);
        this.spawnSlash(midX, 0.72, midZ, yawRad, 0.06, 0.16, -1.45, 1.45, 1.18, 2.05, 0.3, pHex, 1.35);
        this.spawnSlash(midX, 0.78, midZ, yawRad, -0.06, -0.18, 1.45, -1.45, 1.12, 1.92, 0.34, sHex, 1.28);
        this.spawnSlash(midX, 0.74, midZ, yawRad, 0.04, 0.08, -1.35, 1.35, 1.02, 1.78, 0.22, cHex, 1.4);
        for (const e of resolved.enemies.slice(0, 2)) {
          this.spawnBurstSparks(e.x, e.y, e.z, sHex, cHex, 10, 1.2, 1.4, 0.9);
          this.spawnGroundRing(e.x, 0.06, e.z, 0.2, 0.95, 0.32, sHex, 1.1, 1.05);
        }
        break;
      }
      case 'pierce_railgun_line': {
        const lineLen = Math.max(dist + 2.4, 6.2);
        const endX = from.x + dirX * lineLen;
        const endZ = from.z + dirZ * lineLen;
        this.spawnDualBeam(from.x, from.y, from.z, endX, from.y, endZ, 0.062, 0.175, 0.44, pHex, cHex, 1.42, 0.03);
        this.spawnBolt(
          from.x, from.y, from.z, endX, from.y, endZ,
          44, 0.02, 0, 0.95, 0.95, 4.4, pHex, cHex, 'none', 'shock', 1.15, 0, 1.45,
        );
        for (let k = 0; k < 5; k += 1) {
          const frac = 0.45 + k * 1.15;
          this.spawnAxisRing(
            from.x + dirX * frac, from.y, from.z + dirZ * frac,
            dirX, 0, dirZ, 0.14, 0.72 + k * 0.08, 0.32 + k * 0.04, k % 2 === 0 ? sHex : pHex, 1.22, 1.25, 7,
          );
        }
        this.spawnDirectionalSparks(from.x + dirX * 0.3, from.y, from.z + dirZ * 0.3, dirX, 0.08, dirZ, pHex, cHex, 12, 0.38, 4.8);
        break;
      }
      case 'rail_snipe_self_shield': {
        this.spawnDualBeam(from.x, from.y, from.z, targetPos.x, targetPos.y, targetPos.z, 0.056, 0.15, 0.34, pHex, cHex, 1.38, 0.02);
        this.spawnBolt(
          from.x, from.y, from.z, targetPos.x, targetPos.y, targetPos.z,
          38, 0.04, 0, 0.85, 0.85, 3.8, pHex, cHex, 'none', 'shock', 1.1, 0, 1.4,
        );
        for (const frac of [0.35, 1.1, 1.95]) {
          if (frac < dist) {
            this.spawnAxisRing(
              from.x + dirX * frac, from.y, from.z + dirZ * frac,
              dirX, 0, dirZ, 0.14, 0.64, 0.24, sHex, 1.2, 1.15, 6,
            );
          }
        }
        this.spawnShieldDome(from.x, 0.02, from.z, 0.86, dur, sHex, 0.78, casterId, 1.04, 1.1, 4.5);
        this.spawnGroundRing(from.x, 0.06, from.z, 0.24, 1.18, 0.45, pHex, 1.05, 1.1, 2.5, 0.06, casterId);
        break;
      }
      case 'dual_porcelain_shield': {
        this.spawnShieldDome(from.x, 0.02, from.z, 0.96, dur, pHex, 0.82, casterId, 1.1, 0.65, 3.6);
        this.spawnGroundRing(from.x, 0.08, from.z, 0.3, 1.42, 0.56, sHex, 1.15, 1.25, 2.0, 0.1, casterId);
        const ally = resolved.lowestHpAllies.find((a) => a.id !== casterId) ?? resolved.nearestAllies[0];
        if (ally) {
          this.spawnDualBeam(from.x, from.y, from.z, ally.x, ally.y, ally.z, 0.032, 0.082, 0.62, sHex, pHex, 1.18, 0.04, casterId, ally.id ?? null);
          this.spawnShieldDome(ally.x, 0.02, ally.z, 0.9, dur, sHex, 0.78, ally.id ?? null, 1.08, -0.8, 3.8);
          this.spawnGroundRing(ally.x, 0.08, ally.z, 0.25, 1.32, 0.52, pHex, 1.1, 1.15, -2.0, 0.1, ally.id ?? null);
          this.spawnBurstSparks(ally.x, 0.55, ally.z, pHex, sHex, 10, 0.9, 1.4, 0.85);
        }
        this.spawnBurstSparks(from.x, 0.55, from.z, pHex, sHex, 10, 0.9, 1.4, 0.85);
        break;
      }
      case 'lyre_harmonic_shield': {
        const ally = resolved.frontlineAllies[0] ?? resolved.lowestHpAllies[0] ?? { id: casterId, x: from.x, y: from.y, z: from.z };
        this.spawnDualBeam(from.x, from.y + 0.12, from.z, ally.x, ally.y, ally.z, 0.03, 0.084, 0.72, pHex, cHex, 1.15, 0.05, casterId, ally.id ?? null);
        this.spawnShieldDome(ally.x, 0.02, ally.z, 0.9, dur, pHex, 0.76, ally.id ?? null, 1.06, 1.4, 5.2);
        for (let k = 0; k < 3; k += 1) {
          this.spawnGroundRing(ally.x, 0.12 + k * 0.24, ally.z, 0.35 + k * 0.12, 1.38 - k * 0.1, 0.65 + k * 0.12, k % 2 === 0 ? pHex : sHex, 1.05, 0.9, 3.2 - k, 0.18, ally.id ?? null);
        }
        for (let i = 0; i < 7; i += 1) {
          this.spawnPetal('orbit', ally.x, 0.55, ally.z, i % 2 === 0 ? pHex : sHex, 2.0, {
            cx: ally.x, cy: 0.55 + (i % 3) * 0.18, cz: ally.z,
            orbitRadius: 0.78, orbitEndRadius: 0.88, orbitAngle: (i / 7) * Math.PI * 2, orbitSpeed: 3.6,
            scaleX: 0.55, scaleY: 0.55, scaleZ: 0.75, followId: ally.id ?? null,
          });
        }
        break;
      }
      case 'corona_flank_burst': {
        this.spawnSlash(targetPos.x, 0.74, targetPos.z, yawRad, 0.1, 0.3, -1.35, 1.35, 0.95, 1.65, 0.3, pHex, 1.38);
        this.spawnSlash(targetPos.x, 0.76, targetPos.z, yawRad, 0.1, 0.3, -1.25, 1.25, 0.86, 1.48, 0.22, cHex, 1.42);
        this.spawnGroundRing(targetPos.x, 0.08, targetPos.z, 0.22, 1.95, 0.48, pHex, 1.3, 1.4, 3);
        this.spawnGroundRing(targetPos.x, 0.24, targetPos.z, 0.18, 1.45, 0.38, sHex, 1.22, 1.1, -3, 0.22);
        for (let i = 0; i < 8; i += 1) {
          const ang = (i / 8) * Math.PI * 2;
          this.spawnPetal('shard', targetPos.x, 0.65, targetPos.z, i % 2 === 0 ? pHex : sHex, 0.52, {
            vx: Math.cos(ang) * 3.4, vy: 2.2 + this.nextRand() * 1.4, vz: Math.sin(ang) * 3.4,
            yaw: ang, spinSpeed: 9, scaleX: 0.65, scaleY: 0.65, scaleZ: 0.9,
          });
        }
        this.spawnBurstSparks(targetPos.x, 0.72, targetPos.z, pHex, cHex, 16, 1.35, 1.6, 0.95);
        break;
      }
      case 'chrono_flank_vamp': {
        this.spawnSlash(targetPos.x, 0.74, targetPos.z, yawRad, 0.12, 0.42, -1.3, 1.25, 0.92, 1.56, 0.28, pHex, 1.38);
        this.spawnSlash(targetPos.x, 0.78, targetPos.z, yawRad, -0.1, -0.42, 1.3, -1.25, 0.92, 1.56, 0.32, sHex, 1.32);
        this.spawnGroundRing(targetPos.x, 0.06, targetPos.z, 0.18, 1.32, 0.4, pHex, 1.2, 1.15);
        for (let i = 0; i < 3; i += 1) {
          this.spawnBolt(
            targetPos.x, targetPos.y, targetPos.z, from.x, from.y, from.z,
            11 + i * 2, 0.48 + i * 0.14, (i - 1) * 0.55,
            0.78, 0.78, 1.25, pHex, cHex, 'spark', 'none', 0.6, 8, 1.25,
          );
        }
        this.spawnGroundRing(from.x, 0.08, from.z, 0.2, 1.15, 0.52, pHex, 1.05, 1.0, 2.8, 0.18, casterId);
        this.spawnBurstSparks(targetPos.x, 0.72, targetPos.z, pHex, cHex, 14, 1.2, 1.5, 0.88);
        break;
      }
      case 'sonar_phalanx_field': {
        this.spawnShieldDome(from.x, 0.02, from.z, 1.35, dur, pHex, 0.58, casterId, 0.88, 0.55, 3.2);
        for (let k = 0; k < 3; k += 1) {
          this.spawnGroundRing(from.x, 0.06 + k * 0.08, from.z, 0.3 + k * 0.2, 2.45 + k * 0.25, 0.75 + k * 0.18, k % 2 === 0 ? pHex : sHex, 1.1, 1.15, 1.4, 0.06);
        }
        for (const ally of resolved.nearestAllies.slice(0, 2)) {
          this.spawnShieldDome(ally.x, 0.02, ally.z, 0.84, dur, sHex, 0.62, ally.id ?? null, 0.96, -0.7, 3.6);
          this.spawnGroundRing(ally.x, 0.08, ally.z, 0.2, 1.1, 0.55, pHex, 0.98, 1.0, 2.0, 0.1, ally.id ?? null);
        }
        this.spawnBurstSparks(from.x, 0.45, from.z, pHex, cHex, 14, 0.85, 1.8, 0.85);
        break;
      }
      case 'stellar_focus_beam': {
        this.spawnAxisRing(from.x + dirX * 0.35, from.y, from.z + dirZ * 0.35, dirX, 0, dirZ, 0.18, 0.92, 0.58, sHex, 1.3, 1.3, 6);
        this.spawnDualBeam(from.x, from.y, from.z, targetPos.x, targetPos.y, targetPos.z, 0.085, 0.24, 0.85, pHex, cHex, 1.42, 0.05);
        this.spawnBeamPillar(targetPos.x, 0.02, targetPos.z, 0.88, 0.28, 3.6, 0.88, pHex, 1.15, false, 3.6);
        this.spawnGroundRing(targetPos.x, 0.06, targetPos.z, 0.32, 2.15, 0.82, pHex, 1.25, 1.35, 2.5);
        this.spawnGroundRing(targetPos.x, 0.14, targetPos.z, 0.22, 1.65, 0.72, sHex, 1.15, 1.1, -3.0);
        this.spawnBurstSparks(targetPos.x, 0.6, targetPos.z, pHex, cHex, 18, 1.35, 1.8, 0.98);
        break;
      }
      case 'antihydrogen_annihilate': {
        this.spawnDualBeam(from.x, from.y, from.z, targetPos.x, targetPos.y, targetPos.z, 0.064, 0.18, 0.48, pHex, cHex, 1.38, 0.03);
        this.spawnBeamPillar(targetPos.x, 0.02, targetPos.z, 0.82, 0.14, 4.8, 0.65, pHex, 1.25, false, 5.2);
        this.spawnBeamPillar(targetPos.x, 0.02, targetPos.z, 0.44, 0.08, 4.8, 0.52, sHex, 1.35, false, -5.8);
        this.spawnGroundRing(targetPos.x, 0.08, targetPos.z, 1.85, 0.18, 0.36, sHex, 1.28, 1.3, 5);
        this.spawnGroundRing(targetPos.x, 0.08, targetPos.z, 0.24, 2.1, 0.64, pHex, 1.22, 1.35, -4);
        this.spawnImplodeSparks(targetPos.x, 0.68, targetPos.z, 1.6, pHex, sHex, 14);
        for (const e of resolved.enemies.slice(1, 3)) {
          this.spawnChainArc(targetPos.x, targetPos.y, targetPos.z, e.x, e.y, e.z, 4, 0.35, 0.042, 0.42, sHex, cHex, 1.32);
        }
        break;
      }
      case 'stargate_mark_empower': {
        this.spawnDualBeam(from.x, from.y, from.z, targetPos.x, targetPos.y, targetPos.z, 0.038, 0.095, 0.45, pHex, cHex, 1.3, 0.03);
        this.spawnBeamPillar(targetPos.x, 0.02, targetPos.z, 0.42, 0.18, 4.4, Math.min(2.6, dur), sHex, 0.92, true, 2.5, resolved.primaryTargetId ?? null);
        this.spawnGroundRing(targetPos.x, 0.1, targetPos.z, 0.92, 0.78, dur, pHex, 0.95, 1.15, 2.8, 0, resolved.primaryTargetId ?? null, 4.5);
        this.spawnGroundRing(targetPos.x, 1.45, targetPos.z, 0.68, 0.56, dur, sHex, 0.85, 0.95, -3.4, 0, resolved.primaryTargetId ?? null, 4.5);
        const ally = resolved.nearestAllies[0] ?? { id: casterId, x: from.x, y: from.y, z: from.z };
        this.spawnDualBeam(from.x, from.y, from.z, ally.x, ally.y, ally.z, 0.032, 0.085, 0.85, 0xf6c958, cHex, 1.22, 0.04, casterId, ally.id ?? null);
        this.spawnShieldDome(ally.x, 0.02, ally.z, 0.85, dur, pHex, 0.72, ally.id ?? null, 1.04, 1.1, 4.0);
        this.spawnBurstSparks(ally.x, 0.55, ally.z, 0xf6c958, pHex, 10, 0.85, 1.6, 0.82);
        break;
      }
      case 'solar_flare_chain': {
        const e0 = resolved.enemies[0] ?? targetPos;
        const e1 = resolved.enemies[1];
        const e2 = resolved.enemies[2];
        this.spawnGroundRing(from.x, 0.12, from.z, 0.25, 1.25, 0.42, pHex, 1.2, 1.2, 4);
        this.spawnDualBeam(from.x, from.y, from.z, e0.x, e0.y, e0.z, 0.072, 0.2, 0.48, pHex, cHex, 1.42, 0.03);
        this.spawnGroundRing(e0.x, 0.06, e0.z, 0.24, 1.45, 0.46, pHex, 1.25, 1.3);
        this.spawnBurstSparks(e0.x, e0.y, e0.z, pHex, cHex, 14, 1.25, 1.6, 0.92);
        if (e1) {
          this.scheduleBeat(0.14, 'solar_flare_hop', e0.x, e0.y, e0.z, e1.x, e1.y, e1.z, pHex, sHex, cHex, 0.88, 1, yawRad);
        }
        if (e1 && e2) {
          this.scheduleBeat(0.28, 'solar_flare_hop', e1.x, e1.y, e1.z, e2.x, e2.y, e2.z, sHex, pHex, cHex, 0.76, 1, yawRad);
        }
        break;
      }
      case 'data_pierce_splash': {
        this.spawnDualBeam(from.x, from.y, from.z, targetPos.x, targetPos.y, targetPos.z, 0.065, 0.175, 0.44, pHex, cHex, 1.42, 0.02);
        this.spawnAxisRing(from.x + dirX * 0.4, from.y, from.z + dirZ * 0.4, dirX, 0, dirZ, 0.15, 0.78, 0.3, sHex, 1.25, 1.2, 7);
        this.spawnGroundRing(targetPos.x, 0.08, targetPos.z, 0.24, 2.05, 0.56, pHex, 1.25, 1.35, 3);
        this.spawnGroundRing(targetPos.x, 0.16, targetPos.z, 0.2, 1.5, 0.48, sHex, 1.2, 1.1, -3, 0.12);
        for (const e of resolved.enemies.slice(1, 4)) {
          this.spawnDualBeam(targetPos.x, targetPos.y, targetPos.z, e.x, e.y, e.z, 0.032, 0.075, 0.32, sHex, cHex, 1.2, 0.02);
        }
        this.spawnBurstSparks(targetPos.x, targetPos.y, targetPos.z, pHex, cHex, 16, 1.35, 1.5, 0.95);
        break;
      }
      case 'photon_pulse_ricochet': {
        const e0 = resolved.enemies[0] ?? targetPos;
        const e1 = resolved.enemies[1];
        const e2 = resolved.enemies[2];
        this.spawnChainArc(from.x, from.y, from.z, e0.x, e0.y, e0.z, 5, 0.36, 0.052, 0.36, pHex, cHex, 1.38);
        this.spawnGroundRing(e0.x, 0.08, e0.z, 0.18, 1.28, 0.36, pHex, 1.22, 1.2, 4);
        this.spawnBurstSparks(e0.x, e0.y, e0.z, pHex, cHex, 12, 1.2, 1.4, 0.88);
        if (e1) {
          this.scheduleBeat(0.13, 'photon_ricochet_hop', e0.x, e0.y, e0.z, e1.x, e1.y, e1.z, sHex, pHex, cHex, 0.9, 1, yawRad);
        }
        if (e1 && e2) {
          this.scheduleBeat(0.26, 'photon_ricochet_hop', e1.x, e1.y, e1.z, e2.x, e2.y, e2.z, pHex, sHex, cHex, 0.82, 1, yawRad);
        }
        break;
      }
      case 'nanoswarm_vortex': {
        this.spawnGroundRing(targetPos.x, 0.06, targetPos.z, 0.35, 2.2, 0.72, pHex, 1.25, 1.3, 4.5);
        this.spawnGroundRing(targetPos.x, 0.12, targetPos.z, 1.65, 1.45, dur, pHex, 0.82, 1.05, 5.5, 0, null, 5.5);
        for (let i = 0; i < 16; i += 1) {
          const ang = (i / 16) * Math.PI * 2;
          this.spawnPetal('orbit', targetPos.x, 0.28 + (i % 4) * 0.26, targetPos.z, i % 3 === 0 ? sHex : pHex, Math.min(2.4, dur), {
            cx: targetPos.x, cy: 0.34 + (i % 4) * 0.28, cz: targetPos.z,
            orbitRadius: 1.75 - (i % 3) * 0.25, orbitEndRadius: 0.42 + (i % 3) * 0.22,
            orbitAngle: ang, orbitSpeed: 6.2 + (i % 3) * 1.4,
            scaleX: 0.62, scaleY: 0.55, scaleZ: 1.15, intensity: 1.22,
          });
        }
        this.spawnBurstSparks(targetPos.x, 0.65, targetPos.z, pHex, cHex, 18, 1.3, 1.6, 0.9);
        break;
      }
      case 'escort_drone_salvo': {
        const offsets: readonly [number, number, number][] = [
          [-0.95, 1.15, -0.25],
          [0.95, 1.15, -0.25],
          [-0.62, 1.42, 0.22],
          [0.62, 1.42, 0.22],
        ];
        for (let i = 0; i < offsets.length; i += 1) {
          const [ox, oy, oz] = offsets[i]!;
          const wx = from.x + perpX * ox + dirX * oz;
          const wy = oy;
          const wz = from.z + perpZ * ox + dirZ * oz;
          this.spawnAxisRing(wx, wy, wz, dirX, -0.15, dirZ, 0.1, 0.45, 0.28, sHex, 1.18, 1.0, 6);
          this.spawnDualBeam(wx, wy, wz, targetPos.x, targetPos.y, targetPos.z, 0.032, 0.082, 0.34, i % 2 === 0 ? pHex : sHex, cHex, 1.25, 0.04);
          this.spawnBolt(
            wx, wy, wz, targetPos.x, targetPos.y, targetPos.z,
            22, 0.24, ox * 0.35, 0.82, 0.82, 1.85,
            i % 2 === 0 ? pHex : sHex, cHex, 'spark', 'shock', 0.92, 6, 1.3,
          );
        }
        break;
      }
      case 'quad_rail_three_waves': {
        this.spawnGroundRing(from.x, 0.08, from.z, 0.24, 1.25, 0.72, sHex, 1.1, 1.1, 4.5, 0.08, casterId);
        for (let w = 0; w < 3; w += 1) {
          this.scheduleBeat(
            w * 0.17, 'quad_rail_wave',
            from.x, from.y, from.z, targetPos.x, targetPos.y, targetPos.z,
            pHex, sHex, cHex, 1.12, 4, yawRad,
          );
        }
        break;
      }
      case 'standing_wave_bastion': {
        this.spawnShieldDome(from.x, 0.02, from.z, 1.05, dur, pHex, 0.85, casterId, 1.12, 0.85, 4.0);
        this.spawnGroundRing(from.x, 0.18, from.z, 0.95, 1.12, dur, sHex, 0.82, 1.15, 2.2, 0, casterId, 4.2);
        this.spawnGroundRing(from.x, 0.72, from.z, 0.82, 0.98, dur, pHex, 0.78, 1.0, -2.6, 0, casterId, 4.2);
        for (const step of [1.2, 2.35]) {
          const sx = from.x + dirX * step;
          const sz = from.z + dirZ * step;
          this.spawnGroundRing(sx, 0.06, sz, 0.22, 1.65, 0.56, sHex, 1.25, 1.4, 2);
          this.spawnBeamPillar(sx, 0.02, sz, 0.62, 0.16, 2.2, 0.42, pHex, 1.05);
          this.spawnBurstSparks(sx, 0.35, sz, sHex, cHex, 10, 1.15, 1.7, 0.9);
        }
        break;
      }
      case 'solar_sidestep_torpedoes': {
        const sideX = from.x + perpX * 1.1;
        const sideZ = from.z + perpZ * 1.1;
        this.spawnGroundRing(from.x, 0.06, from.z, 0.2, 1.1, 0.38, pHex, 1.15, 1.05, 3);
        for (const sign of [-1, 1]) {
          this.spawnBolt(
            sideX + perpX * sign * 0.25, from.y + 0.14, sideZ + perpZ * sign * 0.25,
            targetPos.x, targetPos.y, targetPos.z,
            15.5, 0.68, sign * 1.18,
            1.25, 1.25, 2.15,
            sign < 0 ? pHex : sHex, cHex,
            'spark', 'shock', 1.38, 8, 1.35,
          );
        }
        this.spawnBurstSparks(sideX, 0.55, sideZ, pHex, cHex, 10, 1.0, 1.2, 0.85);
        break;
      }
      case 'tokamak_overdrive_taunt': {
        this.spawnShieldDome(from.x, 0.02, from.z, 1.18, dur, pHex, 0.92, casterId, 1.15, 1.6, 6.2);
        this.spawnGroundRing(from.x, 0.28, from.z, 1.15, 1.35, dur, pHex, 0.92, 1.35, 5.5, 0, casterId, 6.0);
        this.spawnGroundRing(from.x, 0.78, from.z, 0.98, 1.18, dur, sHex, 0.85, 1.2, -6.2, 0, casterId, 6.0);
        this.spawnGroundRing(from.x, 0.06, from.z, 0.35, 2.55, 0.65, pHex, 1.32, 1.5, 4);
        for (const e of resolved.enemies.slice(0, 4)) {
          this.spawnChainArc(from.x, 0.85, from.z, e.x, e.y, e.z, 5, 0.38, 0.048, 0.52, pHex, cHex, 1.38);
          this.spawnBurstSparks(e.x, e.y, e.z, pHex, cHex, 8, 1.1, 1.4, 0.85);
        }
        break;
      }
      case 'gravity_hammer_leap_slam': {
        this.spawnGroundRing(from.x, 0.06, from.z, 0.24, 1.35, 0.38, pHex, 1.15, 1.2, 3);
        this.spawnGroundRing(targetPos.x, 0.06, targetPos.z, 1.95, 0.45, 0.36, sHex, 1.05, 1.1, 4);
        this.scheduleBeat(
          0.34, 'hammer_slam_impact',
          targetPos.x, 0.06, targetPos.z, from.x, from.y, from.z,
          pHex, sHex, cHex, 1.35, 6, yawRad,
        );
        break;
      }
      case 'relativistic_cone_barrage': {
        this.spawnGroundRing(from.x, 0.08, from.z, 0.3, 1.55, 0.72, pHex, 1.18, 1.25, 3.2);
        for (let w = 0; w < 3; w += 1) {
          this.scheduleBeat(
            w * 0.2, 'relativistic_cone_wave',
            from.x, from.y, from.z, targetPos.x, targetPos.y, targetPos.z,
            pHex, sHex, cHex, 1.18, 5, yawRad,
          );
        }
        break;
      }
      case 'binary_orbital_lens': {
        const nearE = resolved.enemies[0] ?? targetPos;
        const farE = resolved.farthestEnemy ?? resolved.enemies[resolved.enemies.length - 1] ?? targetPos;
        const targets = farE.x === nearE.x && farE.z === nearE.z ? [nearE] : [nearE, farE];
        for (const t of targets) {
          this.spawnGroundRing(t.x, 3.85, t.z, 0.28, 1.55, 0.95, pHex, 1.25, 1.3, 4.2, -0.35);
          this.spawnGroundRing(t.x, 3.45, t.z, 1.35, 0.55, 0.85, sHex, 1.15, 1.1, -5.2, -0.25);
          this.spawnGroundRing(t.x, 0.06, t.z, 1.9, 0.65, 0.34, pHex, 1.05, 1.15, 3);
          this.scheduleBeat(
            0.22, 'binary_orbital_drop',
            t.x, 0.04, t.z, from.x, from.y, from.z,
            pHex, sHex, cHex, 1.35, 1, yawRad,
          );
        }
        break;
      }
      case 'biosphere_sanctuary': {
        const cx = from.x;
        const cz = from.z;
        this.spawnShieldDome(cx, 0.02, cz, 2.55, dur, pHex, 0.44, null, 0.74, 0.38, 2.6);
        this.spawnGroundRing(cx, 0.06, cz, 0.4, 2.75, 0.95, pHex, 1.25, 1.35, 1.4);
        this.spawnGroundRing(cx, 0.1, cz, 2.45, 2.55, dur, sHex, 0.72, 1.1, -0.9, 0, null, 2.8);
        for (let i = 0; i < 12; i += 1) {
          const ang = (i / 12) * Math.PI * 2;
          this.spawnPetal('bloom', cx, 0.14, cz, i % 2 === 0 ? pHex : sHex, dur, {
            cx, cy: 0.14, cz,
            orbitRadius: 0.52, orbitEndRadius: 2.25,
            orbitAngle: ang, orbitSpeed: 0.36,
            yaw: ang, pitch: -0.24,
            scaleX: 1.55, scaleY: 1.15, scaleZ: 1.85, intensity: 1.05,
          });
        }
        const healed = resolved.lowestHpAllies.length > 0 ? resolved.lowestHpAllies.slice(0, 3) : [{ id: casterId, x: cx, y: from.y, z: cz }];
        for (const ally of healed) {
          this.spawnDualBeam(cx, from.y + 0.18, cz, ally.x, ally.y, ally.z, 0.032, 0.088, 1.25, pHex, cHex, 1.12, 0.06, casterId, ally.id ?? null);
          this.spawnShieldDome(ally.x, 0.02, ally.z, 0.84, dur, sHex, 0.58, ally.id ?? null, 1.02, 1.0, 3.6);
          this.spawnBurstSparks(ally.x, 0.48, ally.z, pHex, cHex, 10, 0.72, 1.85, 0.82);
        }
        break;
      }
      case 'liquid_zigzag_triple_slash': {
        const victims = resolved.enemies.length > 0 ? resolved.enemies.slice(0, 3) : [targetPos];
        this.spawnShieldDome(from.x, 0.02, from.z, 0.88, 2.4, pHex, 0.65, casterId, 1.04, 2.2, 5.5);
        let prevX = from.x;
        let prevY = from.y;
        let prevZ = from.z;
        for (let i = 0; i < victims.length; i += 1) {
          const v = victims[i]!;
          const stepYaw = Math.atan2(v.x - prevX, v.z - prevZ);
          this.scheduleBeat(
            i * 0.17, 'zigzag_slash_step',
            prevX, prevY, prevZ, v.x, v.y, v.z,
            pHex, sHex, cHex, 1.28, i, stepYaw,
          );
          prevX = v.x;
          prevY = v.y;
          prevZ = v.z;
        }
        break;
      }
      case 'penrose_ergosphere_gamma': {
        this.spawnGroundRing(from.x, 0.08, from.z, 0.42, 2.65, 1.05, pHex, 1.28, 1.45, 3.5);
        this.spawnGroundRing(from.x, 0.24, from.z, 2.5, 0.45, 0.92, sHex, 1.22, 1.2, -4.8, 0.45);
        this.spawnBeamPillar(from.x, 0.02, from.z, 0.62, 0.14, 4.5, 0.92, pHex, 1.1, false, 4.2);
        this.spawnImplodeSparks(from.x, 0.85, from.z, 2.4, pHex, sHex, 24);
        const strikeTargets = resolved.enemies.length > 0 ? resolved.enemies.slice(0, 6) : [targetPos];
        for (let i = 0; i < strikeTargets.length; i += 1) {
          const e = strikeTargets[i]!;
          this.spawnGroundRing(e.x, 0.06, e.z, 1.35, 0.38, 0.88, pHex, 0.92, 1.0, 3.5);
          this.scheduleBeat(
            0.84 + i * 0.045, 'penrose_gamma_rain',
            e.x, 0.04, e.z, from.x, from.y, from.z,
            pHex, sHex, cHex, 1.38, 1, yawRad,
          );
        }
        break;
      }
      case 'azure_dragon_dual_stance': {
        if (resolved.isFrontRow) {
          this.spawnShieldDome(from.x, 0.02, from.z, 1.28, 2.4, sHex, 0.86, casterId, 1.08, 1.5, 5.0);
          this.spawnGroundRing(from.x, 0.08, from.z, 0.35, 2.15, 0.68, sHex, 1.28, 1.4, 3.2);
          this.spawnSlash(targetPos.x, 0.78, targetPos.z, yawRad, 0.12, 0.34, -1.45, 1.45, 1.22, 2.25, 0.36, pHex, 1.42);
          this.spawnSlash(targetPos.x, 0.82, targetPos.z, yawRad, -0.1, -0.32, 1.45, -1.45, 1.15, 2.1, 0.4, sHex, 1.38);
          this.spawnBeamPillar(targetPos.x, 0.02, targetPos.z, 0.85, 0.18, 3.4, 0.56, pHex, 1.2);
          this.spawnBurstSparks(targetPos.x, 0.78, targetPos.z, pHex, sHex, 20, 1.4, 1.8, 1.05);
          for (let i = 0; i < 4; i += 1) {
            this.spawnBolt(
              targetPos.x, targetPos.y, targetPos.z, from.x, from.y, from.z,
              12 + i * 2, 0.55, (i - 1.5) * 0.45, 0.82, 0.82, 1.35,
              pHex, cHex, 'spark', 'none', 0.6, 8, 1.25,
            );
          }
        } else {
          const snipeTarget = resolved.farthestEnemy ?? targetPos;
          const sdx = snipeTarget.x - from.x;
          const sdz = snipeTarget.z - from.z;
          const sDist = Math.hypot(sdx, sdz) || 1;
          const sDirX = sdx / sDist;
          const sDirZ = sdz / sDist;
          this.spawnAxisRing(from.x + sDirX * 0.65, 0.95, from.z + sDirZ * 0.65, sDirX, 0, sDirZ, 0.25, 1.55, 0.95, sHex, 1.35, 1.5, 4.5);
          this.spawnAxisRing(from.x + sDirX * 0.95, 0.95, from.z + sDirZ * 0.95, sDirX, 0, sDirZ, 1.25, 0.65, 0.85, pHex, 1.25, 1.25, -5.5);
          this.spawnImplodeSparks(from.x + sDirX * 0.65, 0.95, from.z + sDirZ * 0.65, 1.35, sHex, pHex, 14);
          this.scheduleBeat(
            0.18, 'dragon_sniper_fire',
            from.x + sDirX * 0.55, 0.95, from.z + sDirZ * 0.55,
            snipeTarget.x, snipeTarget.y, snipeTarget.z,
            pHex, sHex, cHex, 1.42, 6, Math.atan2(sdx, sdz),
          );
        }
        break;
      }
      case 'cassini_shield_barrage': {
        const front = resolved.frontlineAllies.length > 0 ? resolved.frontlineAllies.slice(0, 5) : [{ id: casterId, x: from.x, y: from.y, z: from.z }];
        for (const ally of front) {
          this.spawnDualBeam(from.x, from.y, from.z, ally.x, ally.y, ally.z, 0.03, 0.075, 0.65, sHex, cHex, 1.15, 0.04, casterId, ally.id ?? null);
          this.spawnShieldDome(ally.x, 0.02, ally.z, 0.92, dur, sHex, 0.78, ally.id ?? null, 1.06, 0.95, 4.0);
          this.spawnGroundRing(ally.x, 0.08, ally.z, 0.25, 1.25, 0.55, pHex, 1.05, 1.05, 2.2, 0.08, ally.id ?? null);
        }
        const dropOffsets: readonly [number, number][] = [[0, 0], [-0.72, 0.58], [0.76, -0.52]];
        for (let i = 0; i < dropOffsets.length; i += 1) {
          const [ox, oz] = dropOffsets[i]!;
          this.scheduleBeat(
            0.16 + i * 0.16, 'cassini_artillery_drop',
            targetPos.x + ox, 0.04, targetPos.z + oz, from.x, from.y, from.z,
            pHex, sHex, cHex, 1.22, 1, yawRad,
          );
        }
        break;
      }
      case 'event_horizon_singularity': {
        this.spawnSingularity(targetPos.x, 0.76, targetPos.z, dur, 1.32);
        this.spawnGroundRing(targetPos.x, 0.06, targetPos.z, 0.35, 2.65, 0.82, pHex, 1.35, 1.45, 3.8);
        this.spawnGroundRing(targetPos.x, 0.14, targetPos.z, 2.45, 0.55, 0.72, sHex, 1.25, 1.2, -4.5);
        this.spawnBeamPillar(targetPos.x, 0.02, targetPos.z, 0.95, 0.12, 5.2, 0.72, pHex, 1.22, true, 5.2);
        this.spawnImplodeSparks(targetPos.x, 0.76, targetPos.z, 2.5, pHex, sHex, 24);
        break;
      }
    }
  }

  private spawnDomeLikeWave(x: number, z: number, radius: number, durationSec: number, colorHex: number): void {
    this.spawnShieldDome(x, 0.02, z, radius, durationSec, colorHex, 0.42, null, 0.55, 1.2, 5.5);
  }

  private executeScheduledBeat(b: ScheduledBeatSlot): void {
    const dx = b.bx - b.ax;
    const dy = b.by - b.ay;
    const dz = b.bz - b.az;
    const dist = Math.hypot(dx, dz) || 1;
    const dirX = dx / dist;
    const dirZ = dz / dist;
    const perpX = -dirZ;
    const perpZ = dirX;

    switch (b.kind) {
      case 'quad_rail_followup': {
        for (const side of [-0.18, 0.18]) {
          const sx = b.ax + perpX * side;
          const sz = b.az + perpZ * side;
          this.spawnDualBeam(sx, b.ay, sz, b.bx, b.by, b.bz, 0.022 * b.scale, 0.052 * b.scale, 0.12, b.primaryHex, b.coreHex, 1.15, 0.02);
          this.spawnBolt(sx, b.ay, sz, b.bx, b.by, b.bz, 34, 0.06, -side * 0.15, 0.52 * b.scale, 0.52 * b.scale, 2.6 * b.scale, b.primaryHex, b.coreHex, 'none', 'spark', 0.65 * b.scale, 0, 1.3);
        }
        break;
      }
      case 'dual_blade_followup': {
        const tilt = -b.cx;
        this.spawnSlash(b.ax, b.ay, b.az, b.yaw, -0.1, tilt, 1.15, -1.05, 0.7 * b.scale, 1.14 * b.scale, 0.2, b.primaryHex, 1.28);
        this.spawnSlash(b.ax, b.ay, b.az, b.yaw, -0.1, tilt, 1.05, -1.0, 0.64 * b.scale, 1.04 * b.scale, 0.14, b.coreHex, 1.35);
        this.spawnBurstSparks(b.bx, b.by, b.bz, b.primaryHex, b.coreHex, 8, 1.15, 1.2, 0.8 * b.scale);
        break;
      }
      case 'solar_flare_hop': {
        this.spawnDualBeam(b.ax, b.ay, b.az, b.bx, b.by, b.bz, 0.062 * b.scale, 0.175 * b.scale, 0.44, b.primaryHex, b.coreHex, 1.38, 0.03);
        this.spawnGroundRing(b.bx, 0.06, b.bz, 0.2, 1.35 * b.scale, 0.42, b.primaryHex, 1.22, 1.25);
        this.spawnBurstSparks(b.bx, b.by, b.bz, b.primaryHex, b.coreHex, 12, 1.2, 1.5, 0.88 * b.scale);
        break;
      }
      case 'photon_ricochet_hop': {
        this.spawnChainArc(b.ax, b.ay, b.az, b.bx, b.by, b.bz, 5, 0.36, 0.048 * b.scale, 0.36, b.primaryHex, b.coreHex, 1.35);
        this.spawnGroundRing(b.bx, 0.08, b.bz, 0.18, 1.18 * b.scale, 0.36, b.secondaryHex, 1.2, 1.15, 4);
        this.spawnBurstSparks(b.bx, b.by, b.bz, b.primaryHex, b.coreHex, 10, 1.15, 1.3, 0.85 * b.scale);
        break;
      }
      case 'quad_rail_wave': {
        const barrels: readonly [number, number][] = [[-0.28, 0.08], [-0.1, -0.06], [0.1, -0.06], [0.28, 0.08]];
        for (let i = 0; i < barrels.length; i += 1) {
          const [ox, oy] = barrels[i]!;
          const sx = b.ax + perpX * ox;
          const sy = b.ay + oy;
          const sz = b.az + perpZ * ox;
          this.spawnAxisRing(sx + dirX * 0.26, sy, sz + dirZ * 0.26, dirX, 0, dirZ, 0.1, 0.46, 0.18, b.secondaryHex, 1.15, 1.05, 6);
          this.spawnDualBeam(sx, sy, sz, b.bx + perpX * ox * 0.4, b.by, b.bz + perpZ * ox * 0.4, 0.026, 0.064, 0.15, b.primaryHex, b.coreHex, 1.22, 0.02);
          this.spawnBolt(sx, sy, sz, b.bx, b.by, b.bz, 36, 0.04, ox * 0.2, 0.56, 0.56, 3.0, b.primaryHex, b.coreHex, 'none', 'spark', 0.72, 0, 1.32);
        }
        break;
      }
      case 'relativistic_cone_wave': {
        const shots = Math.max(3, b.count);
        const coneDist = Math.max(dist + 1.2, 4.6);
        const baseYaw = Math.atan2(dx, dz);
        for (let i = 0; i < shots; i += 1) {
          const frac = (i / (shots - 1)) - 0.5;
          const ang = baseYaw + frac * 0.78;
          const tx = b.ax + Math.sin(ang) * coneDist;
          const tz = b.az + Math.cos(ang) * coneDist;
          this.spawnAxisRing(b.ax + Math.sin(ang) * 0.4, b.ay, b.az + Math.cos(ang) * 0.4, Math.sin(ang), 0, Math.cos(ang), 0.12, 0.52, 0.2, b.secondaryHex, 1.18, 1.1, 6);
          this.spawnDualBeam(b.ax, b.ay, b.az, tx, 0.48, tz, 0.032, 0.08, 0.22, b.primaryHex, b.coreHex, 1.25, 0.02);
          this.spawnBolt(b.ax, b.ay, b.az, tx, 0.48, tz, 30, 0.14, 0, 0.78, 0.78, 3.1, i % 2 === 0 ? b.primaryHex : b.secondaryHex, b.coreHex, 'spark', 'shock', 0.95, 0, 1.35);
        }
        break;
      }
      case 'binary_orbital_drop': {
        this.spawnBeamPillar(b.ax, 0.02, b.az, 0.92, 0.24, 7.6, 0.78, b.primaryHex, 1.35, true, 4.2);
        this.spawnBeamPillar(b.ax, 0.02, b.az, 0.44, 0.12, 7.6, 0.62, b.coreHex, 1.48, true, -5.2);
        this.spawnGroundRing(b.ax, 0.06, b.az, 0.3, 2.55, 0.68, b.primaryHex, 1.35, 1.5, 2.5);
        this.spawnGroundRing(b.ax, 0.16, b.az, 0.22, 1.95, 0.56, b.secondaryHex, 1.25, 1.2, -3.0, 0.18);
        this.spawnBurstSparks(b.ax, 0.55, b.az, b.primaryHex, b.coreHex, 20, 1.45, 2.1, 1.05);
        break;
      }
      case 'hammer_slam_impact': {
        this.spawnGroundRing(b.ax, 0.05, b.az, 0.35, 2.85, 0.65, b.primaryHex, 1.38, 1.65, 1.8);
        this.spawnGroundRing(b.ax, 0.09, b.az, 0.25, 2.1, 0.52, b.secondaryHex, 1.32, 1.35, -2.5, 0.12);
        this.spawnBeamPillar(b.ax, 0.02, b.az, 1.05, 0.16, 2.8, 0.42, b.coreHex, 1.25);
        for (let i = 0; i < 6; i += 1) {
          const ang = (i / 6) * Math.PI * 2 + 0.25;
          const rLen = 2.35;
          this.spawnDualBeam(
            b.ax, 0.07, b.az,
            b.ax + Math.cos(ang) * rLen, 0.07, b.az + Math.sin(ang) * rLen,
            0.042, 0.105, 0.72, b.primaryHex, b.coreHex, 1.32, 0.05,
          );
        }
        for (let i = 0; i < 10; i += 1) {
          const ang = (i / 10) * Math.PI * 2 + this.nextRand() * 0.4;
          this.spawnPetal('shard', b.ax, 0.25, b.az, i % 2 === 0 ? b.primaryHex : b.secondaryHex, 0.62, {
            vx: Math.cos(ang) * (2.6 + this.nextRand() * 1.8),
            vy: 3.1 + this.nextRand() * 2.1,
            vz: Math.sin(ang) * (2.6 + this.nextRand() * 1.8),
            yaw: ang, spinSpeed: 11, scaleX: 0.72, scaleY: 0.72, scaleZ: 1.05,
          });
        }
        this.spawnBurstSparks(b.ax, 0.35, b.az, b.primaryHex, b.coreHex, 24, 1.5, 2.3, 1.1);
        break;
      }
      case 'zigzag_slash_step': {
        this.spawnDualBeam(b.ax, b.ay, b.az, b.bx, b.by, b.bz, 0.045, 0.135, 0.32, b.primaryHex, b.coreHex, 1.38, 0.02);
        this.spawnAfterimageGhost((b.ax + b.bx) * 0.5, 0.04, (b.az + b.bz) * 0.5, b.yaw, b.primaryHex, 1.08, 0.34, 0.95);
        this.spawnSlash(b.bx, 0.76, b.bz, b.yaw, 0.14, 0.44, -1.35, 1.35, 1.05, 1.85, 0.32, b.primaryHex, 1.42);
        this.spawnSlash(b.bx, 0.78, b.bz, b.yaw, -0.14, -0.44, 1.35, -1.35, 1.02, 1.78, 0.34, b.coreHex, 1.45);
        this.spawnGroundRing(b.bx, 0.07, b.bz, 0.22, 1.45, 0.38, b.primaryHex, 1.25, 1.25);
        this.spawnBurstSparks(b.bx, b.by, b.bz, b.primaryHex, b.coreHex, 14, 1.35, 1.6, 0.95);
        break;
      }
      case 'penrose_gamma_rain': {
        this.spawnBeamPillar(b.ax, 0.02, b.az, 0.85, 0.22, 8.2, 0.82, b.primaryHex, 1.35, true, 4.8);
        this.spawnBeamPillar(b.ax, 0.02, b.az, 0.42, 0.1, 8.2, 0.65, b.coreHex, 1.5, true, -5.8);
        this.spawnGroundRing(b.ax, 0.06, b.az, 0.25, 2.25, 0.62, b.primaryHex, 1.3, 1.4, 3);
        this.spawnBurstSparks(b.ax, 0.48, b.az, b.primaryHex, b.coreHex, 14, 1.35, 2.0, 0.96);
        break;
      }
      case 'cassini_artillery_drop': {
        this.spawnBolt(
          b.ax + 0.35, 6.2, b.az - 0.35, b.ax, 0.12, b.az,
          32, 0.05, 0, 0.95, 0.95, 3.6, b.secondaryHex, b.coreHex, 'spark', 'shock', 1.45, 0, 1.4,
        );
        this.spawnBeamPillar(b.ax, 0.02, b.az, 0.65, 0.16, 6.4, 0.46, b.primaryHex, 1.18, true, 3.5);
        this.spawnGroundRing(b.ax, 0.06, b.az, 0.24, 1.95, 0.56, b.secondaryHex, 1.25, 1.35);
        this.spawnBurstSparks(b.ax, 0.38, b.az, b.secondaryHex, b.coreHex, 14, 1.3, 1.9, 0.95);
        break;
      }
      case 'dragon_sniper_fire': {
        const endX = b.ax + dirX * Math.max(dist + 2.6, 8.8);
        const endZ = b.az + dirZ * Math.max(dist + 2.6, 8.8);
        this.spawnDualBeam(b.ax, b.ay, b.az, endX, b.by, endZ, 0.11, 0.28, 0.72, b.primaryHex, b.coreHex, 1.48, 0.03);
        this.spawnBeam(b.ax, b.ay, b.az, endX, b.by, endZ, 0.38, 0.06, 0.54, b.secondaryHex, 1.05, 0.04, 0.22);
        for (let k = 0; k < 6; k += 1) {
          const d = 0.8 + k * 1.35;
          this.spawnAxisRing(
            b.ax + dirX * d, b.ay + (dy / dist) * Math.min(d, dist), b.az + dirZ * d,
            dirX, 0, dirZ, 0.22, 1.05 + k * 0.08, 0.42 + k * 0.04, k % 2 === 0 ? b.secondaryHex : b.primaryHex, 1.3, 1.35, 8,
          );
        }
        this.spawnBeamPillar(b.bx, 0.02, b.bz, 1.05, 0.2, 4.6, 0.62, b.primaryHex, 1.3);
        this.spawnGroundRing(b.bx, 0.08, b.bz, 0.3, 2.45, 0.65, b.secondaryHex, 1.35, 1.45, 3);
        this.spawnBurstSparks(b.bx, b.by, b.bz, b.primaryHex, b.coreHex, 24, 1.55, 2.0, 1.12);
        break;
      }
    }
  }

  private triggerBoltImpact(bt: BoltSlot): void {
    const sc = bt.impactScale;
    switch (bt.impactKind) {
      case 'spark':
        this.spawnBurstSparks(bt.tx, bt.ty, bt.tz, bt.colorHex, bt.coreHex, 6, 0.95, 1.1, 0.72 * sc);
        break;
      case 'shock':
        this.spawnGroundRing(bt.tx, Math.max(0.06, bt.ty * 0.15), bt.tz, 0.16 * sc, 1.08 * sc, 0.3, bt.colorHex, 1.15, 1.15);
        this.spawnBurstSparks(bt.tx, bt.ty, bt.tz, bt.colorHex, bt.coreHex, 9, 1.12, 1.45, 0.82 * sc);
        break;
      case 'flare':
        this.spawnGroundRing(bt.tx, bt.ty, bt.tz, 0.12 * sc, 0.76 * sc, 0.28, bt.colorHex, 1.15, 0.95, 4);
        this.spawnBurstSparks(bt.tx, bt.ty, bt.tz, bt.colorHex, bt.coreHex, 7, 0.92, 1.25, 0.76 * sc);
        break;
      case 'sonar':
        this.spawnGroundRing(bt.tx, 0.06, bt.tz, 0.18 * sc, 1.25 * sc, 0.42, bt.colorHex, 1.1, 1.05);
        this.spawnBurstSparks(bt.tx, bt.ty, bt.tz, bt.colorHex, bt.coreHex, 5, 0.75, 0.9, 0.68 * sc);
        break;
      case 'gravity':
        this.spawnGroundRing(bt.tx, bt.ty, bt.tz, 0.95 * sc, 0.14 * sc, 0.32, bt.colorHex, 1.25, 1.25, 5);
        this.spawnImplodeSparks(bt.tx, bt.ty, bt.tz, 0.95 * sc, bt.colorHex, bt.coreHex, 10);
        break;
      case 'none':
        break;
    }
  }

  public spawnProjectile(
    from: { x: number; y: number; z: number },
    to: { x: number; y: number; z: number },
    damageKind: DamageFloatKind = 'magic',
    speedUnitsPerSec = 14,
    arcHeight = 0.42,
  ): void {
    const slot = this.projectilePool.find((p) => !p.active) ?? this.projectilePool[0]!;
    slot.active = true;
    slot.elapsedSec = 0;
    slot.from.set(from.x, from.y, from.z);
    slot.to.set(to.x, to.y, to.z);
    const dist = slot.from.distanceTo(slot.to);
    slot.durationSec = Math.max(0.12, dist / Math.max(2, speedUnitsPerSec));
    slot.arcHeight = arcHeight;

    const hex =
      damageKind === 'physical'
        ? 0xf59e0b
        : damageKind === 'true'
          ? 0xffffff
          : 0x38bdf8;
    slot.mat.color.setHex(hex);
    slot.mat.emissive.setHex(hex);
    slot.trailMat.color.setHex(hex);

    slot.group.position.copy(slot.from);
    slot.group.visible = true;
  }


  public update(dt: number): void {
    this.elapsedSec += dt;
    this.orbBodyMat.uniforms['uTime']!.value = this.elapsedSec;
    this.orbBeamMat.uniforms['uTime']!.value = this.elapsedSec;
    this.orbBaseMat.uniforms['uTime']!.value = this.elapsedSec;

    for (const sb of this.scheduledPool) {
      if (!sb.active) continue;
      sb.delaySec -= dt;
      if (sb.delaySec <= 0) {
        sb.active = false;
        this.executeScheduledBeat(sb);
      }
    }

    for (const r of this.ripplePool) {
      if (!r.active) continue;
      r.ageSec += dt;
      const t = r.ageSec / RIPPLE_DURATION_SEC;
      if (t >= 1) {
        r.active = false;
        r.outerRing.visible = false;
        r.innerRing.visible = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      r.outerRing.scale.setScalar(0.18 + easeOut * 0.96);
      r.innerRing.scale.setScalar(0.12 + easeOut * 0.72);
      r.outerMat.opacity = (1 - t) * 0.88;
      r.innerMat.opacity = (1 - t) * 0.62;
    }

    const completedOrbs: LootOrbActor[] = [];
    let bodyCount = 0;
    let groundBeamCount = 0;
    let orbitMoteCount = 0;

    for (const actor of this.lootOrbs.values()) {
      actor.rotY = this.elapsedSec * 0.65 + actor.phaseOffset;
      let isVisible = true;

      if (actor.collecting) {
        if (actor.collectDelaySec > 0) {
          actor.collectDelaySec = Math.max(0, actor.collectDelaySec - dt);
          const hover = Math.sin(this.elapsedSec * 2.8 + actor.phaseOffset) * 0.055;
          actor.x = actor.targetX;
          actor.y = 0.44 + hover;
          actor.z = actor.targetZ;
        } else {
          if (!actor.collectStarted) {
            actor.collectStarted = true;
            actor.collectStartX = actor.x;
            actor.collectStartY = actor.y;
            actor.collectStartZ = actor.z;
            actor.showGroundAndBeam = false;
          }
          actor.collectElapsedSec += dt;
          const t = Math.min(1, actor.collectElapsedSec / actor.collectDurationSec);
          const ease = t * t * (1.25 - 0.25 * t);
          const target = actor.collectTargetResolver?.() ?? {
            x: actor.targetX,
            y: 0.62,
            z: actor.targetZ,
          };
          const lift = Math.sin(t * Math.PI) * 0.36;
          actor.x = actor.collectStartX + (target.x - actor.collectStartX) * ease;
          actor.y = actor.collectStartY + (target.y - actor.collectStartY) * ease + lift;
          actor.z = actor.collectStartZ + (target.z - actor.collectStartZ) * ease;
          const pullScale = Math.max(
            0.28,
            actor.baseScale * (1 + Math.sin(t * Math.PI) * 0.14 - t * 0.42),
          );
          actor.scaleX = pullScale;
          actor.scaleY = pullScale;
          actor.scaleZ = pullScale;
          if (t >= 1) {
            completedOrbs.push(actor);
            isVisible = false;
          }
        }
      } else if (actor.dropping) {
        actor.dropElapsed += dt;
        const localT = actor.dropElapsed - actor.dropDelay;
        if (localT < 0) {
          isVisible = false;
        } else {
          const flightDur = 0.62;
          const bounce1Dur = 0.3;
          const bounce2Dur = 0.2;
          const totalDur = flightDur + bounce1Dur + bounce2Dur;

          if (localT < flightDur) {
            const p = localT / flightDur;
            const easeP = 1 - Math.pow(1 - p, 2);
            actor.x = actor.targetX * easeP;
            actor.z = 0.15 + (actor.targetZ - 0.15) * easeP;
            actor.y = 4.6 * (1 - p) + Math.sin(p * Math.PI) * 1.8 + 0.36 * p;
            if (Math.floor(localT * 28) !== Math.floor(Math.max(0, localT - dt) * 28)) {
              this.spawnTacticianTrailSpark(actor.x, actor.y, actor.z);
            }
            const grow = 0.48 + 0.52 * Math.min(1, p * 1.55);
            const stretch = p > 0.6 ? 1 + (p - 0.6) * 0.32 : 1;
            actor.scaleX = (actor.baseScale * grow) / Math.sqrt(stretch);
            actor.scaleY = actor.baseScale * grow * stretch;
            actor.scaleZ = (actor.baseScale * grow) / Math.sqrt(stretch);
          } else if (localT < flightDur + bounce1Dur) {
            if (!actor.bouncedOnce) {
              actor.bouncedOnce = true;
              actor.readyToCollect = true;
              actor.showGroundAndBeam = true;
              this.spawnOrbPickupBurst(actor.targetX, 0.34, actor.targetZ);
            }
            const b = (localT - flightDur) / bounce1Dur;
            const bounceY = 0.38 + Math.sin(b * Math.PI) * 0.78;
            const squash = b < 0.22 ? 1 + 0.26 * (1 - b / 0.22) : 1;
            actor.x = actor.targetX;
            actor.y = bounceY;
            actor.z = actor.targetZ;
            actor.scaleX = actor.baseScale * squash;
            actor.scaleY = actor.baseScale / (squash * squash);
            actor.scaleZ = actor.baseScale * squash;
            actor.groundPulse = 0.92 + (1 - Math.sin(b * Math.PI)) * 0.16;
          } else if (localT < totalDur) {
            const b2 = (localT - flightDur - bounce1Dur) / bounce2Dur;
            const bounceY = 0.42 + Math.sin(b2 * Math.PI) * 0.2;
            const squash2 = b2 < 0.2 ? 1 + 0.1 * (1 - b2 / 0.2) : 1;
            actor.x = actor.targetX;
            actor.y = bounceY;
            actor.z = actor.targetZ;
            actor.scaleX = actor.baseScale * squash2;
            actor.scaleY = actor.baseScale / (squash2 * squash2);
            actor.scaleZ = actor.baseScale * squash2;
            actor.groundPulse = 0.96 + (1 - Math.sin(b2 * Math.PI)) * 0.08;
          } else {
            actor.dropping = false;
            actor.readyToCollect = true;
            actor.showGroundAndBeam = true;
            actor.x = actor.targetX;
            actor.y = 0.44;
            actor.z = actor.targetZ;
            actor.scaleX = actor.baseScale;
            actor.scaleY = actor.baseScale;
            actor.scaleZ = actor.baseScale;
            actor.groundPulse = 1;
          }
        }
      } else {
        const hover = Math.sin(this.elapsedSec * 2.8 + actor.phaseOffset) * 0.055;
        const breath = 1 + Math.sin(this.elapsedSec * 2.8 + actor.phaseOffset) * 0.026;
        actor.x = actor.targetX;
        actor.y = 0.44 + hover;
        actor.z = actor.targetZ;
        actor.scaleX = actor.baseScale * breath;
        actor.scaleY = actor.baseScale * breath;
        actor.scaleZ = actor.baseScale * breath;
        actor.groundPulse = 0.95 + Math.sin(this.elapsedSec * 2.8 + actor.phaseOffset) * 0.08;
      }

      if (isVisible && bodyCount < MAX_LOOT_ORBS) {
        this.scratchPos.set(actor.x, actor.y, actor.z);
        this.scratchEuler.set(0, actor.rotY, 0);
        this.scratchQuat.setFromEuler(this.scratchEuler);
        this.scratchScale.set(actor.scaleX, actor.scaleY, actor.scaleZ);
        this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
        this.orbBodyInstanced.setMatrixAt(bodyCount, this.scratchMatrix);
        this.orbBodyPhaseArr[bodyCount] = actor.phaseOffset;
        bodyCount += 1;

        if (actor.showGroundAndBeam && groundBeamCount < MAX_LOOT_ORBS) {
          this.scratchPos.set(actor.targetX, 0.026, actor.targetZ);
          this.scratchQuat.identity();
          this.scratchScale.setScalar(actor.baseScale * actor.groundPulse);
          this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
          this.orbBaseInstanced.setMatrixAt(groundBeamCount, this.scratchMatrix);
          this.orbBasePhaseArr[groundBeamCount] = actor.phaseOffset;

          this.scratchPos.set(actor.targetX, 0.02, actor.targetZ);
          this.scratchScale.set(actor.baseScale, actor.baseScale, actor.baseScale);
          this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
          this.orbBeamInstanced.setMatrixAt(groundBeamCount, this.scratchMatrix);
          this.orbBeamPhaseArr[groundBeamCount] = actor.phaseOffset;
          groundBeamCount += 1;
        }

        const showMotes = !actor.dropping || actor.bouncedOnce;
        if (showMotes && orbitMoteCount + ORBIT_MOTES_PER_ORB <= MAX_ORBIT_MOTES) {
          const orbScale = Math.max(0.45, actor.scaleX);
          for (let m = 0; m < ORBIT_MOTES_PER_ORB; m += 1) {
            const speed = 1.45 + m * 0.42;
            const ang =
              this.elapsedSec * speed + actor.phaseOffset + (m * Math.PI * 2) / ORBIT_MOTES_PER_ORB;
            const rx = (0.46 + m * 0.045) * orbScale;
            const rz = (0.39 + m * 0.04) * orbScale;
            const tiltY = Math.sin(ang + m * 1.1) * (0.16 + m * 0.05) * orbScale;
            this.scratchPos.set(actor.x + Math.cos(ang) * rx, actor.y + tiltY, actor.z + Math.sin(ang) * rz);
            this.scratchEuler.set(ang * 0.6, ang * 1.4, m * 0.8);
            this.scratchQuat.setFromEuler(this.scratchEuler);
            const twinkle =
              (0.75 + 0.34 * Math.sin(this.elapsedSec * 4.2 + m * 2.1 + actor.phaseOffset)) * orbScale;
            this.scratchScale.setScalar(twinkle);
            this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
            this.orbMoteInstanced.setMatrixAt(orbitMoteCount, this.scratchMatrix);
            orbitMoteCount += 1;
          }
        }
      }
    }

    for (const done of completedOrbs) {
      const burstPos = { x: done.x, y: done.y, z: done.z };
      this.lootOrbs.delete(done.orbId);
      this.spawnOrbPickupBurst(burstPos.x, burstPos.y, burstPos.z);
      done.onCollectBurst?.(done.orbId, done.goldAmount, burstPos);
    }

    this.orbBodyInstanced.count = bodyCount;
    this.orbBodyInstanced.visible = bodyCount > 0;
    if (bodyCount > 0) {
      this.orbBodyInstanced.instanceMatrix.needsUpdate = true;
      this.orbBodyPhaseAttr.needsUpdate = true;
    }

    this.orbBaseInstanced.count = groundBeamCount;
    this.orbBaseInstanced.visible = groundBeamCount > 0;
    this.orbBeamInstanced.count = groundBeamCount;
    this.orbBeamInstanced.visible = groundBeamCount > 0;
    if (groundBeamCount > 0) {
      this.orbBaseInstanced.instanceMatrix.needsUpdate = true;
      this.orbBasePhaseAttr.needsUpdate = true;
      this.orbBeamInstanced.instanceMatrix.needsUpdate = true;
      this.orbBeamPhaseAttr.needsUpdate = true;
    }

    this.orbMoteInstanced.count = orbitMoteCount;
    this.orbMoteInstanced.visible = orbitMoteCount > 0;
    if (orbitMoteCount > 0) {
      this.orbMoteInstanced.instanceMatrix.needsUpdate = true;
    }

    let activeSparkCount = 0;
    for (const sp of this.sparkPool) {
      if (!sp.active) continue;
      sp.ageSec += dt;
      const t = sp.ageSec / sp.durationSec;
      if (t >= 1) {
        sp.active = false;
        continue;
      }
      const damp = Math.exp(-sp.drag * dt);
      sp.vx *= damp;
      sp.vz *= damp;
      sp.vy += sp.gravity * dt;
      sp.x += sp.vx * dt;
      sp.y = Math.max(0.03, sp.y + sp.vy * dt);
      sp.z += sp.vz * dt;
      sp.rotY += sp.spinSpeed * dt;
      sp.rotZ += sp.spinSpeed * 0.7 * dt;

      const fade = t < 0.16 ? t / 0.16 : 1 - (t - 0.16) / 0.84;
      const sc = Math.max(0.02, sp.baseScale * fade);
      this.scratchPos.set(sp.x, sp.y, sp.z);
      this.scratchEuler.set(0, sp.rotY, sp.rotZ);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.scratchScale.setScalar(sc);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.sparkInstanced.setMatrixAt(activeSparkCount, this.scratchMatrix);
      this.scratchColor.copy(sp.color).multiplyScalar(0.65 + fade * 0.55);
      this.sparkInstanced.setColorAt(activeSparkCount, this.scratchColor);
      activeSparkCount += 1;
    }
    this.sparkInstanced.count = activeSparkCount;
    this.sparkInstanced.visible = activeSparkCount > 0;
    if (activeSparkCount > 0) {
      this.sparkInstanced.instanceMatrix.needsUpdate = true;
      if (this.sparkInstanced.instanceColor) this.sparkInstanced.instanceColor.needsUpdate = true;
    }

    let activeBeams = 0;
    for (const bm of this.beamPool) {
      if (!bm.active) continue;
      bm.ageSec += dt;
      const t = bm.ageSec / bm.durationSec;
      if (t >= 1) {
        bm.active = false;
        continue;
      }
      if (bm.followFromId && this.positionResolver) {
        const pos = this.positionResolver(bm.followFromId);
        if (pos) {
          bm.fx = pos.x;
          bm.fy = pos.y + bm.fromOffsetY;
          bm.fz = pos.z;
        }
      }
      if (bm.followToId && this.positionResolver) {
        const pos = this.positionResolver(bm.followToId);
        if (pos) {
          bm.tx = pos.x;
          bm.ty = pos.y + bm.toOffsetY;
          bm.tz = pos.z;
        }
      }
      const grow = bm.growSec > 0 ? Math.min(1, bm.ageSec / bm.growSec) : 1;
      const ex = bm.fx + (bm.tx - bm.fx) * grow;
      const ey = bm.fy + (bm.ty - bm.fy) * grow;
      const ez = bm.fz + (bm.tz - bm.fz) * grow;
      this.scratchDir.set(ex - bm.fx, ey - bm.fy, ez - bm.fz);
      const len = this.scratchDir.length();
      if (len < 1e-4) continue;
      this.scratchDir.divideScalar(len);
      this.scratchPos.set((bm.fx + ex) * 0.5, (bm.fy + ey) * 0.5, (bm.fz + ez) * 0.5);
      this.scratchQuat.setFromUnitVectors(this.scratchAxisY, this.scratchDir);
      const rad = bm.radiusStart + (bm.radiusEnd - bm.radiusStart) * t;
      this.scratchScale.set(rad * 2, len, rad * 2);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      const fade = t < 0.1 ? t / 0.1 : Math.pow(1 - (t - 0.1) / 0.9, 1.35);
      const flk = bm.flicker > 0 ? 1 + Math.sin(this.elapsedSec * 52 + activeBeams * 3.1) * bm.flicker : 1;
      this.scratchColor.setHex(bm.colorHex).multiplyScalar(Math.max(0.01, fade * bm.intensity * flk));
      this.beamInstanced.setMatrixAt(activeBeams, this.scratchMatrix);
      this.beamInstanced.setColorAt(activeBeams, this.scratchColor);
      activeBeams += 1;
    }
    this.beamInstanced.count = activeBeams;
    this.beamInstanced.visible = activeBeams > 0;
    if (activeBeams > 0) {
      this.beamInstanced.instanceMatrix.needsUpdate = true;
      if (this.beamInstanced.instanceColor) this.beamInstanced.instanceColor.needsUpdate = true;
    }

    let activeRings = 0;
    for (const rg of this.ringPool) {
      if (!rg.active) continue;
      rg.ageSec += dt;
      const t = rg.ageSec / rg.durationSec;
      if (t >= 1) {
        rg.active = false;
        continue;
      }
      if (rg.followId && this.positionResolver) {
        const pos = this.positionResolver(rg.followId);
        if (pos) {
          rg.x = pos.x;
          rg.z = pos.z;
          rg.y = pos.y + rg.followOffsetY;
        }
      }
      const easeOut = 1 - Math.pow(1 - t, 3);
      const pulse = rg.pulseFreq > 0 ? 1 + Math.sin(this.elapsedSec * rg.pulseFreq) * 0.06 : 1;
      const radius = (rg.startRadius + (rg.endRadius - rg.startRadius) * easeOut) * pulse;
      this.scratchPos.set(rg.x, rg.y + rg.liftY * easeOut, rg.z);
      if (rg.spinSpeed !== 0) {
        this.scratchQuatB.setFromAxisAngle(this.scratchAxisY, rg.ageSec * rg.spinSpeed);
        this.scratchQuat.copy(rg.quat).multiply(this.scratchQuatB);
      } else {
        this.scratchQuat.copy(rg.quat);
      }
      this.scratchScale.set(radius * 2, rg.thicknessScale, radius * 2);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      const fade = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.4);
      this.scratchColor.setHex(rg.colorHex).multiplyScalar(Math.max(0.01, fade * rg.intensity));
      this.ringInstanced.setMatrixAt(activeRings, this.scratchMatrix);
      this.ringInstanced.setColorAt(activeRings, this.scratchColor);
      activeRings += 1;
    }
    this.ringInstanced.count = activeRings;
    this.ringInstanced.visible = activeRings > 0;
    if (activeRings > 0) {
      this.ringInstanced.instanceMatrix.needsUpdate = true;
      if (this.ringInstanced.instanceColor) this.ringInstanced.instanceColor.needsUpdate = true;
    }

    let activeSlashes = 0;
    for (const sl of this.slashPool) {
      if (!sl.active) continue;
      sl.ageSec += dt;
      const t = sl.ageSec / sl.durationSec;
      if (t >= 1) {
        sl.active = false;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - t, 2.6);
      const sweep = sl.sweepStart + (sl.sweepEnd - sl.sweepStart) * easeOut;
      const sc = sl.startScale + (sl.endScale - sl.startScale) * easeOut;
      this.scratchPos.set(sl.x, sl.y, sl.z);
      this.scratchEuler.set(sl.pitch, sl.yaw + sweep * 0.45, sl.roll, 'YXZ');
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.scratchScale.set(sc, sc * (1 - t * 0.25), sc);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      const fade = t < 0.18 ? t / 0.18 : Math.pow(1 - (t - 0.18) / 0.82, 1.5);
      this.scratchColor.setHex(sl.colorHex).multiplyScalar(Math.max(0.01, fade * sl.intensity));
      this.slashInstanced.setMatrixAt(activeSlashes, this.scratchMatrix);
      this.slashInstanced.setColorAt(activeSlashes, this.scratchColor);
      activeSlashes += 1;
    }
    this.slashInstanced.count = activeSlashes;
    this.slashInstanced.visible = activeSlashes > 0;
    if (activeSlashes > 0) {
      this.slashInstanced.instanceMatrix.needsUpdate = true;
      if (this.slashInstanced.instanceColor) this.slashInstanced.instanceColor.needsUpdate = true;
    }

    let activeBolts = 0;
    for (const bt of this.boltPool) {
      if (!bt.active) continue;
      bt.ageSec += dt;
      const t = bt.ageSec / bt.durationSec;
      if (t >= 1) {
        bt.active = false;
        this.triggerBoltImpact(bt);
        continue;
      }
      const arc = Math.sin(t * Math.PI);
      const cx = bt.fx + (bt.tx - bt.fx) * t + bt.perpX * bt.lateralSway * arc;
      const cy = bt.fy + (bt.ty - bt.fy) * t + bt.arcHeight * arc;
      const cz = bt.fz + (bt.tz - bt.fz) * t + bt.perpZ * bt.lateralSway * arc;

      this.scratchDir.set(cx - bt.prevX, cy - bt.prevY, cz - bt.prevZ);
      if (this.scratchDir.lengthSq() > 1e-7) {
        this.scratchDir.normalize();
        this.scratchQuat.setFromUnitVectors(this.scratchAxisZ, this.scratchDir);
      } else {
        this.scratchQuat.identity();
      }
      if (bt.spinSpeed !== 0) {
        this.scratchQuatB.setFromAxisAngle(this.scratchAxisZ, bt.ageSec * bt.spinSpeed);
        this.scratchQuat.multiply(this.scratchQuatB);
      }
      bt.prevX = cx;
      bt.prevY = cy;
      bt.prevZ = cz;

      if (bt.trailKind === 'spark') {
        bt.trailAccum += dt;
        if (bt.trailAccum >= 0.032) {
          bt.trailAccum = 0;
          const sp = this.allocSpark();
          sp.active = true;
          sp.x = cx;
          sp.y = cy;
          sp.z = cz;
          sp.vx = (this.nextRand() - 0.5) * 0.4;
          sp.vy = 0.25 + this.nextRand() * 0.3;
          sp.vz = (this.nextRand() - 0.5) * 0.4;
          sp.gravity = -0.8;
          sp.drag = 2.8;
          sp.ageSec = 0;
          sp.durationSec = 0.16;
          sp.baseScale = 0.42;
          sp.spinSpeed = 6;
          sp.rotY = this.nextRand() * Math.PI;
          sp.rotZ = 0;
          sp.color.setHex(bt.colorHex);
        }
      } else if (bt.trailKind === 'ring_wake') {
        bt.trailAccum += dt;
        if (bt.trailAccum >= 0.055) {
          bt.trailAccum = 0;
          this.spawnAxisRing(
            cx, cy, cz, this.scratchDir.x, this.scratchDir.y, this.scratchDir.z,
            0.16, 0.72, 0.22, bt.colorHex, 0.92, 0.85, 2,
          );
        }
      }

      this.scratchPos.set(cx, cy, cz);
      this.scratchScale.set(bt.scaleX, bt.scaleY, bt.scaleZ);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.scratchColor.setHex(bt.colorHex).multiplyScalar(bt.intensity);
      this.boltInstanced.setMatrixAt(activeBolts, this.scratchMatrix);
      this.boltInstanced.setColorAt(activeBolts, this.scratchColor);
      activeBolts += 1;
    }
    this.boltInstanced.count = activeBolts;
    this.boltInstanced.visible = activeBolts > 0;
    if (activeBolts > 0) {
      this.boltInstanced.instanceMatrix.needsUpdate = true;
      if (this.boltInstanced.instanceColor) this.boltInstanced.instanceColor.needsUpdate = true;
    }

    let activePillars = 0;
    for (const bp of this.beamPillarPool) {
      if (!bp.active) continue;
      bp.ageSec += dt;
      const t = bp.ageSec / bp.durationSec;
      if (t >= 1) {
        bp.active = false;
        continue;
      }
      if (bp.followId && this.positionResolver) {
        const pos = this.positionResolver(bp.followId);
        if (pos) {
          bp.x = pos.x;
          bp.z = pos.z;
        }
      }
      const rad = bp.startRadius + (bp.endRadius - bp.startRadius) * t;
      const dropFrac = bp.dropFromSky ? Math.min(1, t / 0.14) : 1;
      const baseY = bp.dropFromSky ? bp.y + (1 - dropFrac) * bp.height : bp.y;
      const curH = bp.dropFromSky ? bp.height * dropFrac : bp.height * Math.min(1, t / 0.12);
      this.scratchPos.set(bp.x, baseY, bp.z);
      this.scratchEuler.set(0, bp.ageSec * bp.spinSpeed, 0);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.scratchScale.set(rad * 2, Math.max(0.1, curH), rad * 2);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      const fade = t < 0.12 ? t / 0.12 : Math.pow(1 - (t - 0.12) / 0.88, 1.45);
      this.scratchColor.setHex(bp.colorHex).multiplyScalar(Math.max(0.01, fade * bp.intensity));
      this.beamPillarInstanced.setMatrixAt(activePillars, this.scratchMatrix);
      this.beamPillarInstanced.setColorAt(activePillars, this.scratchColor);
      activePillars += 1;
    }
    this.beamPillarInstanced.count = activePillars;
    this.beamPillarInstanced.visible = activePillars > 0;
    if (activePillars > 0) {
      this.beamPillarInstanced.instanceMatrix.needsUpdate = true;
      if (this.beamPillarInstanced.instanceColor) this.beamPillarInstanced.instanceColor.needsUpdate = true;
    }

    let activeDomes = 0;
    for (const dm of this.domePool) {
      if (!dm.active) continue;
      dm.ageSec += dt;
      const t = dm.ageSec / dm.durationSec;
      if (t >= 1) {
        dm.active = false;
        continue;
      }
      if (dm.followId && this.positionResolver) {
        const pos = this.positionResolver(dm.followId);
        if (pos) {
          dm.x = pos.x;
          dm.y = pos.y + 0.02;
          dm.z = pos.z;
        } else {
          dm.active = false;
          continue;
        }
      }
      const popIn = Math.min(1, dm.ageSec / 0.16);
      const fadeOut = t > 0.82 ? (1 - t) / 0.18 : 1;
      const pulse = 1 + Math.sin(this.elapsedSec * dm.pulseFreq) * 0.035;
      const r = dm.radius * (0.45 + 0.55 * popIn) * pulse;
      this.scratchPos.set(dm.x, dm.y, dm.z);
      this.scratchEuler.set(0, dm.ageSec * dm.spinSpeed, 0);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.scratchScale.set(r, r * dm.heightScale, r);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      const brightness = popIn * fadeOut * dm.intensity * (0.88 + 0.12 * Math.sin(this.elapsedSec * dm.pulseFreq * 1.4));
      this.scratchColor.setHex(dm.colorHex).multiplyScalar(Math.max(0.01, brightness));
      this.domeInstanced.setMatrixAt(activeDomes, this.scratchMatrix);
      this.domeInstanced.setColorAt(activeDomes, this.scratchColor);
      activeDomes += 1;
    }
    this.domeInstanced.count = activeDomes;
    this.domeInstanced.visible = activeDomes > 0;
    if (activeDomes > 0) {
      this.domeInstanced.instanceMatrix.needsUpdate = true;
      if (this.domeInstanced.instanceColor) this.domeInstanced.instanceColor.needsUpdate = true;
    }

    let activeGhosts = 0;
    for (const gh of this.ghostPool) {
      if (!gh.active) continue;
      gh.ageSec += dt;
      const t = gh.ageSec / gh.durationSec;
      if (t >= 1) {
        gh.active = false;
        continue;
      }
      const fade = Math.pow(1 - t, 1.5);
      this.scratchPos.set(gh.x, gh.y, gh.z);
      this.scratchEuler.set(0.14 * t, gh.yaw, 0);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.scratchScale.set(gh.scale * (1 - t * 0.16), gh.scale * (1 + t * 0.1), gh.scale);
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.scratchColor.setHex(gh.colorHex).multiplyScalar(Math.max(0.01, fade * gh.intensity));
      this.ghostInstanced.setMatrixAt(activeGhosts, this.scratchMatrix);
      this.ghostInstanced.setColorAt(activeGhosts, this.scratchColor);
      activeGhosts += 1;
    }
    this.ghostInstanced.count = activeGhosts;
    this.ghostInstanced.visible = activeGhosts > 0;
    if (activeGhosts > 0) {
      this.ghostInstanced.instanceMatrix.needsUpdate = true;
      if (this.ghostInstanced.instanceColor) this.ghostInstanced.instanceColor.needsUpdate = true;
    }

    let activePetals = 0;
    for (const pt of this.petalPool) {
      if (!pt.active) continue;
      pt.ageSec += dt;
      const t = pt.ageSec / pt.durationSec;
      if (t >= 1) {
        pt.active = false;
        continue;
      }
      if (pt.followId && this.positionResolver) {
        const pos = this.positionResolver(pt.followId);
        if (pos) {
          pt.cx = pos.x;
          pt.cz = pos.z;
        }
      }
      let fade = 1;
      if (pt.mode === 'bloom') {
        const openT = Math.min(1, pt.ageSec / 0.55);
        const easeOpen = 1 - Math.pow(1 - openT, 3);
        const curR = pt.orbitRadius + (pt.orbitEndRadius - pt.orbitRadius) * easeOpen;
        const ang = pt.orbitAngle + pt.ageSec * pt.orbitSpeed;
        this.scratchPos.set(pt.cx + Math.sin(ang) * curR * 0.35, pt.cy + Math.sin(this.elapsedSec * 2.4 + pt.orbitAngle) * 0.05, pt.cz + Math.cos(ang) * curR * 0.35);
        this.scratchEuler.set(pt.pitch * (1 - easeOpen * 0.45), ang, 0, 'YXZ');
        this.scratchQuat.setFromEuler(this.scratchEuler);
        const sc = 0.25 + 0.75 * easeOpen;
        this.scratchScale.set(pt.scaleX * sc, pt.scaleY * sc, pt.scaleZ * sc);
        fade = t > 0.82 ? (1 - t) / 0.18 : 0.4 + 0.6 * easeOpen;
      } else if (pt.mode === 'orbit') {
        const ease = 1 - Math.pow(1 - t, 2);
        const curR = pt.orbitRadius + (pt.orbitEndRadius - pt.orbitRadius) * ease;
        const ang = pt.orbitAngle + pt.ageSec * pt.orbitSpeed;
        this.scratchPos.set(pt.cx + Math.cos(ang) * curR, pt.cy + Math.sin(ang * 2) * 0.14, pt.cz + Math.sin(ang) * curR);
        this.scratchEuler.set(0.25, -ang, 0.35, 'YXZ');
        this.scratchQuat.setFromEuler(this.scratchEuler);
        this.scratchScale.set(pt.scaleX, pt.scaleY, pt.scaleZ);
        fade = t < 0.12 ? t / 0.12 : t > 0.78 ? (1 - t) / 0.22 : 1;
      } else {
        pt.vy -= 8.5 * dt;
        pt.x += pt.vx * dt;
        pt.y = Math.max(0.05, pt.y + pt.vy * dt);
        pt.z += pt.vz * dt;
        pt.yaw += pt.spinSpeed * dt;
        pt.pitch += pt.spinSpeed * 0.8 * dt;
        this.scratchPos.set(pt.x, pt.y, pt.z);
        this.scratchEuler.set(pt.pitch, pt.yaw, pt.roll);
        this.scratchQuat.setFromEuler(this.scratchEuler);
        const sc = 1 - t * 0.55;
        this.scratchScale.set(pt.scaleX * sc, pt.scaleY * sc, pt.scaleZ * sc);
        fade = 1 - t;
      }
      this.scratchMatrix.compose(this.scratchPos, this.scratchQuat, this.scratchScale);
      this.scratchColor.setHex(pt.colorHex).multiplyScalar(Math.max(0.01, fade * pt.intensity));
      this.petalInstanced.setMatrixAt(activePetals, this.scratchMatrix);
      this.petalInstanced.setColorAt(activePetals, this.scratchColor);
      activePetals += 1;
    }
    this.petalInstanced.count = activePetals;
    this.petalInstanced.visible = activePetals > 0;
    if (activePetals > 0) {
      this.petalInstanced.instanceMatrix.needsUpdate = true;
      if (this.petalInstanced.instanceColor) this.petalInstanced.instanceColor.needsUpdate = true;
    }

    for (const sg of this.singularityPool) {
      if (!sg.active) continue;
      sg.ageSec += dt;
      const t = sg.ageSec / sg.durationSec;
      if (t >= 1) {
        sg.active = false;
        sg.group.visible = false;
        this.spawnGroundRing(sg.x, 0.08, sg.z, 0.4, 2.5, 0.42, 0xff3b24, 1.3, 1.35);
        this.spawnBurstSparks(sg.x, sg.y, sg.z, 0xff3b24, 0xffb347, 16, 1.35, 1.6, 1.0);
        continue;
      }
      const open = Math.min(1, sg.ageSec / 0.28);
      const close = t > 0.88 ? (1 - t) / 0.12 : 1;
      const env = open * close;
      const pulse = 1 + Math.sin(this.elapsedSec * 6.5) * 0.05;
      sg.group.scale.setScalar(Math.max(0.02, sg.radius * env * pulse));
      sg.diskMesh.rotation.y = this.elapsedSec * 3.8;
      sg.photonRing.rotation.x = Math.sin(this.elapsedSec * 2.4) * 0.42;
      sg.photonRing.rotation.z = Math.cos(this.elapsedSec * 2.1) * 0.36;
      sg.diskMat.uniforms['uTime']!.value = this.elapsedSec;
      sg.diskMat.uniforms['uOpacity']!.value = env * 0.96;
      sg.photonMat.opacity = env * 0.94;
      sg.pullAccum += dt;
      if (sg.pullAccum >= 0.065) {
        sg.pullAccum = 0;
        this.spawnImplodeSparks(sg.x, sg.y, sg.z, 2.15 * sg.radius, 0xff2c24, 0xff8a20, 3);
      }
    }

    for (const p of this.projectilePool) {
      if (!p.active) continue;
      p.elapsedSec += dt;
      const t = p.elapsedSec / p.durationSec;
      if (t >= 1) {
        p.active = false;
        p.group.visible = false;
        continue;
      }
      this.scratchVec.lerpVectors(p.from, p.to, t);
      this.scratchVec.y += Math.sin(t * Math.PI) * p.arcHeight;

      this.scratchDir.copy(this.scratchVec).sub(p.group.position);
      if (this.scratchDir.lengthSq() > 1e-6) {
        this.scratchDir.normalize();
        p.group.quaternion.setFromUnitVectors(this.scratchAxisZ, this.scratchDir);
      }
      p.group.position.copy(this.scratchVec);
    }

    for (const pil of this.pillarPool) {
      if (!pil.active) continue;
      pil.ageSec += dt;
      const t = pil.ageSec / pil.durationSec;
      if (t >= 1) {
        pil.active = false;
        pil.cylinder.visible = false;
        pil.collapseRing.visible = false;
        pil.shockRing.visible = false;
        continue;
      }
      const fade = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
      pil.cylMat.opacity = fade * 0.82;
      pil.ringMat.opacity = fade * 0.92;

      const widthFactor = pil.star === 3 ? 1.35 * (1 - t * 0.55) : 0.95 * (1 - t * 0.45);
      pil.cylinder.scale.set(widthFactor, 1 + t * 0.35, widthFactor);
      pil.shockRing.scale.setScalar(
        0.35 + (1 - Math.pow(1 - t, 3)) * (pil.star === 3 ? 2.4 : 1.7),
      );

      if (pil.star === 3) {
        pil.collapseRing.position.y = 2.2 * (1 - t) + 0.08;
        pil.collapseRing.scale.setScalar(1.65 * (1 - t * 0.55));
      } else {
        pil.collapseRing.position.y = 0.12 + t * 1.4;
        pil.collapseRing.scale.setScalar(0.75 + t * 0.75);
      }
    }
  }

  public dispose(): void {
    this.orbBodyInstanced.dispose();
    this.orbBaseInstanced.dispose();
    this.orbBeamInstanced.dispose();
    this.orbMoteInstanced.dispose();
    this.sparkInstanced.dispose();
    this.beamInstanced.dispose();
    this.ringInstanced.dispose();
    this.slashInstanced.dispose();
    this.boltInstanced.dispose();
    this.beamPillarInstanced.dispose();
    this.domeInstanced.dispose();
    this.ghostInstanced.dispose();
    this.petalInstanced.dispose();
    for (const g of this.ownedGeometries) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    this.lootOrbs.clear();
  }
}
