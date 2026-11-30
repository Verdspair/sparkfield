import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ArenaThemeId } from '@pkg/contracts';
import type { GraphicsQualityPreset } from './graphicsSettings.js';
import {
  bakeSimplexCloudTexture,
  bakeSoftRadialGlowTexture,
  type PbrMaterialLibrary,
} from './pbrMaterials.js';

export interface LobbyCinemaLayersHandle {
  applyQualityPreset(preset: GraphicsQualityPreset): void;
  setTheme(theme: ArenaThemeId): void;
  setDimFactor(dim: number): void;
  update(dt: number, elapsedSec: number): void;
  dispose(): void;
}

interface CinemaLayerThemePalette {
  readonly porcelainTintHex: number;
  readonly goldAccentHex: number;
  readonly darkAlloyHex: number;
  readonly towerBaseHex: number;
  readonly towerRimHex: number;
  readonly beaconPrimaryHex: number;
  readonly beaconAccentHex: number;
  readonly nodePrimaryHex: number;
  readonly nodeAccentHex: number;
  readonly godRayPrimaryHex: number;
  readonly godRaySecondaryHex: number;
  readonly cloudLitHex: number;
  readonly cloudMidHex: number;
  readonly cloudShadowHex: number;
  readonly frigateHullHex: number;
  readonly frigateWakePrimaryHex: number;
  readonly frigateWakeCoreHex: number;
  readonly dustWarmHex: number;
  readonly dustCoolHex: number;
  readonly cinemaRimHex: number;
  readonly cinemaPointHex: number;
}

const CINEMA_THEME_PALETTES: Readonly<Record<ArenaThemeId, CinemaLayerThemePalette>> = {
  orbital_elevator_port: {
    porcelainTintHex: 0x244270,
    goldAccentHex: 0xf2c970,
    darkAlloyHex: 0x1c345c,
    towerBaseHex: 0x13274a,
    towerRimHex: 0x8ad0ff,
    beaconPrimaryHex: 0x62e0ff,
    beaconAccentHex: 0xffd578,
    nodePrimaryHex: 0x58dcff,
    nodeAccentHex: 0xf8cf6b,
    godRayPrimaryHex: 0xffe5ae,
    godRaySecondaryHex: 0x6ecbff,
    cloudLitHex: 0xfff3d6,
    cloudMidHex: 0x5088cc,
    cloudShadowHex: 0x112a54,
    frigateHullHex: 0xd0e2f8,
    frigateWakePrimaryHex: 0x6ce0ff,
    frigateWakeCoreHex: 0xfff3cc,
    dustWarmHex: 0xffeaad,
    dustCoolHex: 0x68dcff,
    cinemaRimHex: 0x64dcff,
    cinemaPointHex: 0xffd288,
  },
  mercury_dyson_forge: {
    porcelainTintHex: 0x3b2224,
    goldAccentHex: 0xf5b856,
    darkAlloyHex: 0x2e1a1c,
    towerBaseHex: 0x261214,
    towerRimHex: 0xffa64d,
    beaconPrimaryHex: 0xffbc54,
    beaconAccentHex: 0xff7b66,
    nodePrimaryHex: 0xfbbf24,
    nodeAccentHex: 0xfda4af,
    godRayPrimaryHex: 0xffcc7e,
    godRaySecondaryHex: 0xe66d44,
    cloudLitHex: 0xffe0b2,
    cloudMidHex: 0x9c5646,
    cloudShadowHex: 0x2a1418,
    frigateHullHex: 0xe8cab6,
    frigateWakePrimaryHex: 0xffae54,
    frigateWakeCoreHex: 0xfff0c2,
    dustWarmHex: 0xffe094,
    dustCoolHex: 0xff8b66,
    cinemaRimHex: 0xffae52,
    cinemaPointHex: 0x6ec8eb,
  },
  event_horizon_observatory: {
    porcelainTintHex: 0x221a4a,
    goldAccentHex: 0xd9c2ff,
    darkAlloyHex: 0x19123a,
    towerBaseHex: 0x130d30,
    towerRimHex: 0xb98aff,
    beaconPrimaryHex: 0x78e8ff,
    beaconAccentHex: 0xc98cff,
    nodePrimaryHex: 0xc084fc,
    nodeAccentHex: 0x7ce6ff,
    godRayPrimaryHex: 0xdec8ff,
    godRaySecondaryHex: 0x68d8f8,
    cloudLitHex: 0xedd8ff,
    cloudMidHex: 0x4c3a86,
    cloudShadowHex: 0x120d2e,
    frigateHullHex: 0xd6cdf6,
    frigateWakePrimaryHex: 0x80e6ff,
    frigateWakeCoreHex: 0xf2e4ff,
    dustWarmHex: 0xead5ff,
    dustCoolHex: 0x74e8ff,
    cinemaRimHex: 0x70e4ff,
    cinemaPointHex: 0xc88eff,
  },
};

interface FrigateLaneSpec {
  readonly curve: THREE.CatmullRomCurve3;
  readonly speed: number;
  readonly phase: number;
  readonly baseScale: number;
  readonly rollBias: number;
  readonly wakeLengthScale: number;
}

function normalizeGeoForMerge(
  source: THREE.BufferGeometry,
  matrix?: THREE.Matrix4,
): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  const keep = new Set(['position', 'normal', 'uv']);
  for (const key of Object.keys(g.attributes)) {
    if (!keep.has(key)) g.deleteAttribute(key);
  }
  return g;
}

function mergeAndDisposeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false)!;
  for (const part of parts) part.dispose();
  return merged;
}

function addStrutBetween(
  parts: THREE.BufferGeometry[],
  start: THREE.Vector3,
  end: THREE.Vector3,
  radiusTop: number,
  radiusBottom: number,
  radialSegments = 6,
): void {
  const delta = new THREE.Vector3().subVectors(end, start);
  const length = delta.length();
  if (length < 1e-4) return;
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    delta.normalize(),
  );
  const raw = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, radialSegments, 1);
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  parts.push(normalizeGeoForMerge(raw, mat));
  raw.dispose();
}

function createOrbitalNodeShader(palette: CinemaLayerThemePalette): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPrimary: { value: new THREE.Color(palette.nodePrimaryHex) },
      uAccent: { value: new THREE.Color(palette.nodeAccentHex) },
      uDimFactor: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vLocalPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPrimary;
      uniform vec3 uAccent;
      uniform float uDimFactor;
      varying vec3 vLocalPos;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ang = atan(vLocalPos.z, vLocalPos.x);
        float chase = 0.5 + 0.5 * sin(ang * 3.0 - uTime * 1.45);
        float shimmer = 0.72 + 0.28 * sin(uTime * 2.2 + ang * 6.0);
        float fresnel = 0.45 + 0.55 * pow(max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 0.7);
        vec3 col = mix(uPrimary, uAccent, chase * 0.72) * (1.15 + chase * 0.65) * fresnel;
        float alpha = clamp((0.52 + 0.42 * chase * shimmer) * uDimFactor, 0.0, 0.96);
        gl_FragColor = vec4(col * uDimFactor, alpha);
      }
    `,
  });
}

function createTowerSilhouetteShader(palette: CinemaLayerThemePalette): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(palette.towerBaseHex) },
      uRimColor: { value: new THREE.Color(palette.towerRimHex) },
      uDimFactor: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uRimColor;
      uniform float uDimFactor;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.1);
        float heightMist = smoothstep(-9.5, -0.8, vWorldPos.y);
        float upperLift = smoothstep(-2.0, 5.5, vWorldPos.y);
        float cablePulse = 0.90 + 0.10 * sin(vWorldPos.y * 0.85 - uTime * 1.15);
        vec3 col = mix(uBaseColor, uRimColor, clamp(fresnel * 0.82 + upperLift * 0.22, 0.0, 1.0) * cablePulse);
        float alpha = clamp(0.76 * heightMist, 0.0, 0.84);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * uDimFactor, alpha);
      }
    `,
  });
}

function createNavigationBeaconShader(
  glowTex: THREE.DataTexture,
  palette: CinemaLayerThemePalette,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uGlowMap: { value: glowTex },
      uPrimary: { value: new THREE.Color(palette.beaconPrimaryHex) },
      uAccent: { value: new THREE.Color(palette.beaconAccentHex) },
      uDimFactor: { value: 1.0 },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute float aTint;
      uniform float uTime;
      varying float vAlpha;
      varying float vTint;
      void main() {
        float pulse = 0.42 + 0.58 * pow(0.5 + 0.5 * sin(uTime * 1.85 + aPhase * 16.0), 1.6);
        vAlpha = pulse * 0.88;
        vTint = aTint;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (310.0 / max(-mv.z, 1.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uGlowMap;
      uniform vec3 uPrimary;
      uniform vec3 uAccent;
      uniform float uDimFactor;
      varying float vAlpha;
      varying float vTint;
      void main() {
        vec4 tex = texture2D(uGlowMap, gl_PointCoord);
        vec3 col = mix(uPrimary, uAccent, vTint) * 1.25;
        float alpha = tex.a * vAlpha * uDimFactor;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * uDimFactor, alpha);
      }
    `,
  });
}

function createFrigateWakeShader(palette: CinemaLayerThemePalette): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uWakePrimary: { value: new THREE.Color(palette.frigateWakePrimaryHex) },
      uWakeCore: { value: new THREE.Color(palette.frigateWakeCoreHex) },
      uDimFactor: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          mvPos = instanceMatrix * mvPos;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uWakePrimary;
      uniform vec3 uWakeCore;
      uniform float uDimFactor;
      varying vec2 vUv;
      void main() {
        float along = clamp(vUv.x, 0.0, 1.0);
        float across = abs(vUv.y - 0.5) * 2.0;
        float coreBand = exp(-across * across * 7.5);
        float haloBand = exp(-across * across * 2.4);
        float lengthFade = pow(along, 2.2) * smoothstep(1.0, 0.90, along);
        float pulse = 0.86 + 0.14 * sin(uTime * 5.2 - along * 14.0);
        vec3 col = mix(uWakePrimary, uWakeCore, smoothstep(0.62, 0.96, along) * coreBand);
        float alpha = (coreBand * 0.56 + haloBand * 0.24) * lengthFade * pulse * 0.62 * uDimFactor;
        if (alpha < 0.006) discard;
        gl_FragColor = vec4(col * uDimFactor, alpha);
      }
    `,
  });
}

function createParallaxCloudLayerShader(
  cloudTex: THREE.DataTexture,
  palette: CinemaLayerThemePalette,
  uvScale: number,
  speedX: number,
  speedY: number,
  layerOpacity: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCloudMap: { value: cloudTex },
      uCloudLit: { value: new THREE.Color(palette.cloudLitHex) },
      uCloudMid: { value: new THREE.Color(palette.cloudMidHex) },
      uCloudShadow: { value: new THREE.Color(palette.cloudShadowHex) },
      uScale: { value: uvScale },
      uSpeed: { value: new THREE.Vector2(speedX, speedY) },
      uOpacity: { value: layerOpacity },
      uDimFactor: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vRadial;
      void main() {
        vUv = uv;
        vRadial = length((uv - 0.5) * 2.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uCloudMap;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudMid;
      uniform vec3 uCloudShadow;
      uniform float uScale;
      uniform vec2 uSpeed;
      uniform float uOpacity;
      uniform float uDimFactor;
      varying vec2 vUv;
      varying float vRadial;
      void main() {
        vec2 uv1 = vUv * uScale + uSpeed * uTime;
        vec2 uv2 = vUv * (uScale * 1.68) - vec2(uSpeed.y * 0.85, -uSpeed.x * 0.65) * uTime + vec2(0.41, 0.27);
        vec3 n1 = texture2D(uCloudMap, uv1).rgb;
        vec3 n2 = texture2D(uCloudMap, uv2).rgb;
        float billow = n1.r * 0.60 + n2.r * 0.40;
        float ridge = n1.g * 0.52 + n2.b * 0.48;
        float body = smoothstep(0.36, 0.79, billow);
        float edgeMask = smoothstep(1.0, 0.30, vRadial);
        float daisClear = smoothstep(0.08, 0.28, vRadial);
        vec3 col = mix(uCloudShadow, uCloudMid, smoothstep(0.24, 0.66, billow));
        col = mix(col, uCloudLit, smoothstep(0.44, 0.86, billow * 0.65 + ridge * 0.42) * 0.88);
        float alpha = body * edgeMask * (0.42 + 0.58 * daisClear) * uOpacity;
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col * uDimFactor, clamp(alpha, 0.0, 0.72));
      }
    `,
  });
}

function createCinemaGodRayShader(palette: CinemaLayerThemePalette): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uRayPrimary: { value: new THREE.Color(palette.godRayPrimaryHex) },
      uRaySecondary: { value: new THREE.Color(palette.godRaySecondaryHex) },
      uDimFactor: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vGrazing;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 N = normalize(mat3(modelMatrix) * normal);
        vec3 V = normalize(cameraPosition - wp.xyz);
        vGrazing = pow(abs(dot(N, V)), 0.78);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uRayPrimary;
      uniform vec3 uRaySecondary;
      uniform float uDimFactor;
      varying vec2 vUv;
      varying float vGrazing;
      void main() {
        float x = (vUv.x - 0.5) * 2.0;
        float core = exp(-x * x * 5.2);
        float soft = exp(-x * x * 1.9) * 0.35;
        float filamentA = 0.66 + 0.34 * sin(vUv.x * 22.0 + uTime * 0.18 + vUv.y * 2.1);
        float filamentB = 0.74 + 0.26 * cos(vUv.x * 37.0 - uTime * 0.13 - vUv.y * 1.6);
        float vertFade = smoothstep(0.0, 0.38, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
        float sway = 0.86 + 0.14 * sin(uTime * 0.42 + vUv.x * 3.14);
        vec3 col = mix(uRaySecondary, uRayPrimary, smoothstep(0.12, 0.86, vUv.y));
        float alpha = (core + soft) * filamentA * filamentB * vertFade * vGrazing * sway * 0.098;
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(col * uDimFactor, alpha);
      }
    `,
  });
}

function createDepthStardustShader(
  glowTex: THREE.DataTexture,
  palette: CinemaLayerThemePalette,
  driftSpeed: number,
  orbitSpeed: number,
  baseOpacity: number,
  sizeFactor: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uGlowMap: { value: glowTex },
      uColorWarm: { value: new THREE.Color(palette.dustWarmHex) },
      uColorCool: { value: new THREE.Color(palette.dustCoolHex) },
      uDriftSpeed: { value: driftSpeed },
      uOrbitSpeed: { value: orbitSpeed },
      uBaseOpacity: { value: baseOpacity },
      uSizeFactor: { value: sizeFactor },
      uDimFactor: { value: 1.0 },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute float aTint;
      uniform float uTime;
      uniform float uDriftSpeed;
      uniform float uOrbitSpeed;
      uniform float uBaseOpacity;
      uniform float uSizeFactor;
      varying float vAlpha;
      varying float vTint;
      void main() {
        vec3 pos = position;
        float span = 6.8;
        float cycle = mod(pos.y + uTime * (uDriftSpeed + aPhase * 0.06) + 1.8, span) - 1.8;
        pos.y = cycle;
        float ang = uTime * (uOrbitSpeed + aPhase * 0.018);
        float c = cos(ang);
        float s = sin(ang);
        pos.xz = mat2(c, -s, s, c) * pos.xz;
        float vertFade = smoothstep(-1.8, -0.2, cycle) * smoothstep(5.0, 3.2, cycle);
        float twinkle = 0.56 + 0.44 * sin(uTime * (1.55 + aPhase * 0.9) + aPhase * 22.0);
        vAlpha = vertFade * twinkle * uBaseOpacity;
        vTint = aTint;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = aSize * (uSizeFactor / max(-mv.z, 1.0));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uGlowMap;
      uniform vec3 uColorWarm;
      uniform vec3 uColorCool;
      uniform float uDimFactor;
      varying float vAlpha;
      varying float vTint;
      void main() {
        vec4 tex = texture2D(uGlowMap, gl_PointCoord);
        vec3 col = mix(uColorWarm, uColorCool, vTint) * uDimFactor;
        float alpha = tex.a * vAlpha;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function buildLanternPylonGeometries(): {
  bodiesGeo: THREE.BufferGeometry;
  coresGeo: THREE.BufferGeometry;
} {
  const bodyParts: THREE.BufferGeometry[] = [];
  const coreParts: THREE.BufferGeometry[] = [];

  const baseProfile = [
    new THREE.Vector2(0.0, -0.05),
    new THREE.Vector2(0.108, -0.05),
    new THREE.Vector2(0.102, 0.012),
    new THREE.Vector2(0.072, 0.055),
    new THREE.Vector2(0.056, 0.125),
    new THREE.Vector2(0.088, 0.155),
    new THREE.Vector2(0.074, 0.172),
    new THREE.Vector2(0.044, 0.174),
    new THREE.Vector2(0.0, 0.174),
  ];
  const capProfile = [
    new THREE.Vector2(0.042, 0.328),
    new THREE.Vector2(0.098, 0.342),
    new THREE.Vector2(0.086, 0.372),
    new THREE.Vector2(0.046, 0.398),
    new THREE.Vector2(0.018, 0.422),
    new THREE.Vector2(0.0, 0.448),
  ];

  const baseRaw = new THREE.LatheGeometry(baseProfile, 8);
  const capRaw = new THREE.LatheGeometry(capProfile, 8);
  const ribRaw = new THREE.CylinderGeometry(0.0085, 0.0115, 0.178, 6);
  const collarRaw = new THREE.TorusGeometry(0.078, 0.010, 6, 16);
  collarRaw.rotateX(Math.PI * 0.5);
  const coreRaw = new THREE.OctahedronGeometry(0.044, 0);
  coreRaw.scale(0.88, 1.48, 0.88);

  const count = 8;
  const radius = 2.46;
  const yAxis = new THREE.Vector3(0, 1, 0);
  const scaleOne = new THREE.Vector3(1, 1, 1);

  for (let i = 0; i < count; i += 1) {
    const ang = ((i + 0.5) / count) * Math.PI * 2;
    const cx = Math.cos(ang) * radius;
    const cz = Math.sin(ang) * radius;
    const quat = new THREE.Quaternion().setFromAxisAngle(yAxis, -ang);
    const baseMat = new THREE.Matrix4().compose(new THREE.Vector3(cx, 0.03, cz), quat, scaleOne);

    bodyParts.push(normalizeGeoForMerge(baseRaw, baseMat));
    bodyParts.push(normalizeGeoForMerge(capRaw, baseMat));

    const collarMat = new THREE.Matrix4().compose(new THREE.Vector3(cx, 0.196, cz), quat, scaleOne);
    bodyParts.push(normalizeGeoForMerge(collarRaw, collarMat));

    for (let r = 0; r < 3; r += 1) {
      const ribAng = ang + (r / 3) * Math.PI * 2;
      const rx = cx + Math.cos(ribAng) * 0.062;
      const rz = cz + Math.sin(ribAng) * 0.062;
      const ribMat = new THREE.Matrix4().makeTranslation(rx, 0.278, rz);
      bodyParts.push(normalizeGeoForMerge(ribRaw, ribMat));
    }

    const coreMat = new THREE.Matrix4().compose(new THREE.Vector3(cx, 0.278, cz), quat, scaleOne);
    coreParts.push(normalizeGeoForMerge(coreRaw, coreMat));
  }

  baseRaw.dispose();
  capRaw.dispose();
  ribRaw.dispose();
  collarRaw.dispose();
  coreRaw.dispose();

  return {
    bodiesGeo: mergeAndDisposeParts(bodyParts),
    coresGeo: mergeAndDisposeParts(coreParts),
  };
}

function buildAstronomicalConduitGeometries(): {
  ringGeo: THREE.BufferGeometry;
  nodesGeo: THREE.BufferGeometry;
} {
  const ringParts: THREE.BufferGeometry[] = [];
  const nodeParts: THREE.BufferGeometry[] = [];

  const outerRim = new THREE.TorusGeometry(2.69, 0.023, 12, 96);
  outerRim.rotateX(Math.PI * 0.5);
  ringParts.push(normalizeGeoForMerge(outerRim, new THREE.Matrix4().makeTranslation(0, 0.062, 0)));
  outerRim.dispose();

  const innerVernier = new THREE.TorusGeometry(2.54, 0.011, 10, 88);
  innerVernier.rotateX(Math.PI * 0.5);
  ringParts.push(normalizeGeoForMerge(innerVernier, new THREE.Matrix4().makeTranslation(0, 0.078, 0)));
  innerVernier.dispose();

  const minorTick = new THREE.CylinderGeometry(0.0055, 0.0095, 0.125, 6);
  minorTick.rotateX(Math.PI * 0.5);
  minorTick.scale(1.0, 0.55, 1.0);

  const majorTick = new THREE.CylinderGeometry(0.011, 0.017, 0.205, 6);
  majorTick.rotateX(Math.PI * 0.5);
  majorTick.scale(1.05, 0.48, 1.0);

  const claspArc = new THREE.TorusGeometry(0.115, 0.013, 8, 22, Math.PI);
  claspArc.rotateX(Math.PI * 0.5);

  const strutRaw = new THREE.CylinderGeometry(0.012, 0.018, 0.22, 6);
  strutRaw.rotateX(Math.PI * 0.5);

  const yAxis = new THREE.Vector3(0, 1, 0);
  const scaleOne = new THREE.Vector3(1, 1, 1);

  for (let i = 0; i < 48; i += 1) {
    const ang = (i / 48) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const r = isMajor ? 2.61 : 2.62;
    const quat = new THREE.Quaternion().setFromAxisAngle(yAxis, -ang + Math.PI * 0.5);
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(ang) * r, isMajor ? 0.080 : 0.075, Math.sin(ang) * r),
      quat,
      scaleOne,
    );
    ringParts.push(normalizeGeoForMerge(isMajor ? majorTick : minorTick, mat));
  }

  for (let i = 0; i < 4; i += 1) {
    const ang = (i / 4) * Math.PI * 2;
    const quat = new THREE.Quaternion().setFromAxisAngle(yAxis, -ang + Math.PI * 0.5);
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(ang) * 2.71, 0.072, Math.sin(ang) * 2.71),
      quat,
      scaleOne,
    );
    ringParts.push(normalizeGeoForMerge(claspArc, mat));
  }

  for (let i = 0; i < 8; i += 1) {
    const ang = ((i + 0.5) / 8) * Math.PI * 2;
    const quat = new THREE.Quaternion().setFromAxisAngle(yAxis, -ang + Math.PI * 0.5);
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(ang) * 2.57, 0.056, Math.sin(ang) * 2.57),
      quat,
      scaleOne,
    );
    ringParts.push(normalizeGeoForMerge(strutRaw, mat));
  }

  minorTick.dispose();
  majorTick.dispose();
  claspArc.dispose();
  strutRaw.dispose();

  const nodeRaw = new THREE.IcosahedronGeometry(0.029, 0);
  nodeRaw.scale(1.0, 0.68, 1.0);
  for (let i = 0; i < 24; i += 1) {
    const ang = (i / 24) * Math.PI * 2;
    const mat = new THREE.Matrix4().makeTranslation(
      Math.cos(ang) * 2.69,
      0.092,
      Math.sin(ang) * 2.69,
    );
    nodeParts.push(normalizeGeoForMerge(nodeRaw, mat));
  }
  nodeRaw.dispose();

  return {
    ringGeo: mergeAndDisposeParts(ringParts),
    nodesGeo: mergeAndDisposeParts(nodeParts),
  };
}

function buildOrbitalAnchorTowers(): {
  towerGeo: THREE.BufferGeometry;
  beaconGeo: THREE.BufferGeometry;
} {
  const parts: THREE.BufferGeometry[] = [];
  const beaconCoords: number[] = [];
  const beaconSizes: number[] = [];
  const beaconPhases: number[] = [];
  const beaconTints: number[] = [];

  const pushBeacon = (x: number, y: number, z: number, size: number, phase: number, tint: number) => {
    beaconCoords.push(x, y, z);
    beaconSizes.push(size);
    beaconPhases.push(phase);
    beaconTints.push(tint);
  };

  const deckProfile = [
    new THREE.Vector2(0.32, -0.18),
    new THREE.Vector2(1.08, -0.10),
    new THREE.Vector2(1.24, 0.04),
    new THREE.Vector2(0.96, 0.16),
    new THREE.Vector2(0.36, 0.22),
  ];
  const deckRaw = new THREE.LatheGeometry(deckProfile, 12);
  const mainMastRaw = new THREE.CylinderGeometry(0.24, 0.56, 20.5, 8);
  const buttressMastRaw = new THREE.CylinderGeometry(0.14, 0.34, 16.5, 6);
  const tetherCableRaw = new THREE.CylinderGeometry(0.018, 0.018, 21.5, 5);

  const bayYs = [-4.2, -1.6, 1.0, 3.6];

  for (const side of [-1, 1] as const) {
    const mainX = side * 7.8;
    const mainZ = -18.5;
    const outerX = side * 10.6;
    const outerZ = -20.6;

    parts.push(
      normalizeGeoForMerge(
        mainMastRaw,
        new THREE.Matrix4().makeTranslation(mainX, -1.2, mainZ),
      ),
    );
    parts.push(
      normalizeGeoForMerge(
        buttressMastRaw,
        new THREE.Matrix4().compose(
          new THREE.Vector3(outerX, -2.5, outerZ),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, side * 0.055)),
          new THREE.Vector3(1, 1, 1),
        ),
      ),
    );
    parts.push(
      normalizeGeoForMerge(
        tetherCableRaw,
        new THREE.Matrix4().makeTranslation(mainX - side * 0.68, -0.8, mainZ + 0.22),
      ),
    );
    parts.push(
      normalizeGeoForMerge(
        tetherCableRaw,
        new THREE.Matrix4().makeTranslation(mainX + side * 0.68, -0.8, mainZ - 0.22),
      ),
    );

    for (const dy of [-1.75, 1.35]) {
      parts.push(
        normalizeGeoForMerge(
          deckRaw,
          new THREE.Matrix4().makeTranslation(mainX, dy, mainZ),
        ),
      );
      pushBeacon(mainX - side * 1.15, dy + 0.14, mainZ + 0.35, 0.56, dy * 0.31 + side * 0.2, 0.88);
      pushBeacon(mainX + side * 1.15, dy + 0.14, mainZ - 0.15, 0.44, dy * 0.47 - side * 0.1, 0.16);
    }

    for (let b = 0; b < bayYs.length - 1; b += 1) {
      const y0 = bayYs[b]!;
      const y1 = bayYs[b + 1]!;
      const a0 = new THREE.Vector3(mainX, y0, mainZ);
      const a1 = new THREE.Vector3(mainX, y1, mainZ);
      const b0 = new THREE.Vector3(outerX, y0 - 0.2, outerZ);
      const b1 = new THREE.Vector3(outerX, y1 - 0.2, outerZ);
      addStrutBetween(parts, a0, b1, 0.036, 0.042, 6);
      addStrutBetween(parts, a1, b0, 0.036, 0.042, 6);
      addStrutBetween(parts, a1, b1, 0.048, 0.048, 6);
    }

    const innerBridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(outerX, 1.45, outerZ),
      new THREE.Vector3(mainX, 1.42, mainZ),
      new THREE.Vector3(side * 5.2, 0.92, -18.0),
      new THREE.Vector3(side * 3.8, 0.22, -17.6),
    ]);
    const innerBridgeGeo = new THREE.TubeGeometry(innerBridgeCurve, 28, 0.075, 6, false);
    parts.push(normalizeGeoForMerge(innerBridgeGeo));
    innerBridgeGeo.dispose();

    const lowerBridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(outerX, -2.05, outerZ),
      new THREE.Vector3(mainX, -1.78, mainZ),
      new THREE.Vector3(side * 5.6, -2.35, -18.2),
    ]);
    const lowerBridgeGeo = new THREE.TubeGeometry(lowerBridgeCurve, 22, 0.062, 6, false);
    parts.push(normalizeGeoForMerge(lowerBridgeGeo));
    lowerBridgeGeo.dispose();

    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(mainX, 4.6, mainZ),
      new THREE.Vector3(side * 6.0, 2.2, -18.1),
      new THREE.Vector3(side * 3.8, 0.22, -17.6),
    ]);
    const cableGeo = new THREE.TubeGeometry(cableCurve, 18, 0.022, 5, false);
    parts.push(normalizeGeoForMerge(cableGeo));
    cableGeo.dispose();

    for (let k = 0; k < 6; k += 1) {
      const y = -3.8 + k * 1.72;
      pushBeacon(mainX, y, mainZ + 0.52, k % 2 === 0 ? 0.42 : 0.30, k * 0.23 + (side > 0 ? 0.5 : 0), k % 3 === 0 ? 0.85 : 0.12);
    }
    pushBeacon(side * 3.8, 0.28, -17.5, 0.52, side > 0 ? 0.42 : 0.92, 0.82);
    pushBeacon(outerX, 4.95, outerZ + 0.25, 0.46, side > 0 ? 0.74 : 0.18, 0.20);
  }

  deckRaw.dispose();
  mainMastRaw.dispose();
  buttressMastRaw.dispose();
  tetherCableRaw.dispose();

  const beaconGeo = new THREE.BufferGeometry();
  beaconGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(beaconCoords), 3));
  beaconGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(beaconSizes), 1));
  beaconGeo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(beaconPhases), 1));
  beaconGeo.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(beaconTints), 1));

  return {
    towerGeo: mergeAndDisposeParts(parts),
    beaconGeo,
  };
}

function buildStarRingArchGeometry(
  radius: number,
  tubeRadius: number,
  railOffset: number,
  strutCount: number,
  medallionCount: number,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const mainTorus = new THREE.TorusGeometry(radius, tubeRadius, 12, 108);
  parts.push(normalizeGeoForMerge(mainTorus));
  mainTorus.dispose();

  const innerRail = new THREE.TorusGeometry(radius - railOffset, tubeRadius * 0.32, 8, 96);
  parts.push(normalizeGeoForMerge(innerRail));
  innerRail.dispose();

  const outerRail = new THREE.TorusGeometry(radius + railOffset * 0.82, tubeRadius * 0.26, 8, 96);
  parts.push(normalizeGeoForMerge(outerRail));
  outerRail.dispose();

  const zAxis = new THREE.Vector3(0, 0, 1);
  const scaleOne = new THREE.Vector3(1, 1, 1);
  const strutRaw = new THREE.CylinderGeometry(
    tubeRadius * 0.22,
    tubeRadius * 0.28,
    railOffset * 1.82,
    6,
  );
  for (let i = 0; i < strutCount; i += 1) {
    const ang = (i / strutCount) * Math.PI * 2;
    const rMid = radius - railOffset * 0.09;
    const quat = new THREE.Quaternion().setFromAxisAngle(zAxis, ang - Math.PI * 0.5);
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(ang) * rMid, Math.sin(ang) * rMid, 0),
      quat,
      scaleOne,
    );
    parts.push(normalizeGeoForMerge(strutRaw, mat));
  }
  strutRaw.dispose();

  const medallionRaw = new THREE.TorusGeometry(railOffset * 0.58, tubeRadius * 0.34, 8, 18);
  for (let i = 0; i < medallionCount; i += 1) {
    const ang = (i / medallionCount) * Math.PI * 2;
    const mat = new THREE.Matrix4().makeTranslation(
      Math.cos(ang) * radius,
      Math.sin(ang) * radius,
      0,
    );
    parts.push(normalizeGeoForMerge(medallionRaw, mat));
  }
  medallionRaw.dispose();

  return mergeAndDisposeParts(parts);
}

function buildColossalOuterMegaRing(): {
  ringGeo: THREE.BufferGeometry;
  nodesGeo: THREE.BufferGeometry;
} {
  const ringParts: THREE.BufferGeometry[] = [];
  const nodeParts: THREE.BufferGeometry[] = [];

  const outerR = 9.65;
  const innerR = 8.92;
  const midR = 9.28;

  const outerRim = new THREE.TorusGeometry(outerR, 0.128, 12, 120);
  const innerRim = new THREE.TorusGeometry(innerR, 0.064, 10, 112);
  const midRail = new THREE.TorusGeometry(midR, 0.022, 8, 112);
  ringParts.push(
    normalizeGeoForMerge(outerRim),
    normalizeGeoForMerge(innerRim),
    normalizeGeoForMerge(midRail),
  );
  outerRim.dispose();
  innerRim.dispose();
  midRail.dispose();

  const zAxis = new THREE.Vector3(0, 0, 1);
  const scaleOne = new THREE.Vector3(1, 1, 1);

  const ribRaw = new THREE.CylinderGeometry(0.022, 0.034, outerR - innerR, 6);
  for (let i = 0; i < 36; i += 1) {
    const ang = (i / 36) * Math.PI * 2;
    const quat = new THREE.Quaternion().setFromAxisAngle(zAxis, ang - Math.PI * 0.5);
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(ang) * midR, Math.sin(ang) * midR, 0),
      quat,
      scaleOne,
    );
    ringParts.push(normalizeGeoForMerge(ribRaw, mat));
  }
  ribRaw.dispose();

  const portRingRaw = new THREE.TorusGeometry(0.24, 0.026, 8, 20);
  for (let i = 0; i < 12; i += 1) {
    const ang = (i / 12) * Math.PI * 2;
    const mat = new THREE.Matrix4().makeTranslation(
      Math.cos(ang) * midR,
      Math.sin(ang) * midR,
      0,
    );
    ringParts.push(normalizeGeoForMerge(portRingRaw, mat));
  }
  portRingRaw.dispose();

  const nodeRaw = new THREE.OctahedronGeometry(0.088, 0);
  for (let i = 0; i < 24; i += 1) {
    const ang = (i / 24) * Math.PI * 2;
    const mat = new THREE.Matrix4().makeTranslation(
      Math.cos(ang) * midR,
      Math.sin(ang) * midR,
      0.06,
    );
    nodeParts.push(normalizeGeoForMerge(nodeRaw, mat));
  }
  nodeRaw.dispose();

  return {
    ringGeo: mergeAndDisposeParts(ringParts),
    nodesGeo: mergeAndDisposeParts(nodeParts),
  };
}

function buildHardSciFiFrigateGeometries(): {
  hullGeo: THREE.BufferGeometry;
  wakeGeo: THREE.BufferGeometry;
} {
  const hullParts: THREE.BufferGeometry[] = [];

  const fuselageProfile = [
    new THREE.Vector2(0.0, -0.58),
    new THREE.Vector2(0.095, -0.54),
    new THREE.Vector2(0.115, -0.32),
    new THREE.Vector2(0.102, 0.06),
    new THREE.Vector2(0.066, 0.44),
    new THREE.Vector2(0.024, 0.76),
    new THREE.Vector2(0.0, 0.88),
  ];
  const fuselageRaw = new THREE.LatheGeometry(fuselageProfile, 6);
  fuselageRaw.rotateZ(-Math.PI * 0.5);
  fuselageRaw.scale(1.0, 0.62, 1.18);
  hullParts.push(normalizeGeoForMerge(fuselageRaw));
  fuselageRaw.dispose();

  const bridgeShape = new THREE.Shape();
  bridgeShape.moveTo(-0.34, 0.0);
  bridgeShape.lineTo(0.24, 0.0);
  bridgeShape.lineTo(0.04, 0.115);
  bridgeShape.lineTo(-0.26, 0.105);
  bridgeShape.closePath();
  const bridgeRaw = new THREE.ExtrudeGeometry(bridgeShape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  bridgeRaw.translate(0, 0.042, -0.034);
  hullParts.push(normalizeGeoForMerge(bridgeRaw));
  bridgeRaw.dispose();

  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.46, 0.0);
  wingShape.lineTo(0.16, 0.0);
  wingShape.lineTo(-0.28, 0.34);
  wingShape.lineTo(-0.48, 0.28);
  wingShape.closePath();
  const wingRaw = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  wingRaw.rotateX(Math.PI * 0.5);
  hullParts.push(normalizeGeoForMerge(wingRaw, new THREE.Matrix4().makeTranslation(0, 0.01, 0.04)));
  const wingPort = wingRaw.clone();
  wingPort.scale(1, 1, -1);
  hullParts.push(normalizeGeoForMerge(wingPort, new THREE.Matrix4().makeTranslation(0, 0.01, -0.04)));
  wingRaw.dispose();
  wingPort.dispose();

  const nacelleRaw = new THREE.CylinderGeometry(0.026, 0.042, 0.52, 6);
  nacelleRaw.rotateZ(-Math.PI * 0.5);
  for (const side of [-1, 1] as const) {
    hullParts.push(
      normalizeGeoForMerge(
        nacelleRaw,
        new THREE.Matrix4().makeTranslation(-0.24, -0.01, side * 0.24),
      ),
    );
  }
  nacelleRaw.dispose();

  const wakeParts: THREE.BufferGeometry[] = [];
  const ribbonH = new THREE.PlaneGeometry(3.2, 0.24, 1, 1);
  ribbonH.translate(-2.12, 0, 0);
  const ribbonV = new THREE.PlaneGeometry(3.2, 0.24, 1, 1);
  ribbonV.rotateX(Math.PI * 0.5);
  ribbonV.translate(-2.12, 0, 0);
  wakeParts.push(normalizeGeoForMerge(ribbonH), normalizeGeoForMerge(ribbonV));

  for (const side of [-1, 1] as const) {
    const sideRibbon = new THREE.PlaneGeometry(2.1, 0.13, 1, 1);
    sideRibbon.translate(-1.55, -0.01, side * 0.24);
    wakeParts.push(normalizeGeoForMerge(sideRibbon));
    sideRibbon.dispose();
  }
  ribbonH.dispose();
  ribbonV.dispose();

  return {
    hullGeo: mergeAndDisposeParts(hullParts),
    wakeGeo: mergeAndDisposeParts(wakeParts),
  };
}

function buildArchedCloudPlane(w: number, d: number, arch: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, d, 20, 14);
  geo.rotateX(-Math.PI * 0.5);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i += 1) {
    const nx = pos.getX(i) / (w * 0.5);
    const nz = pos.getZ(i) / (d * 0.5);
    const dome = (1 - (nx * nx * 0.44 + nz * nz * 0.44)) * arch;
    pos.setY(i, dome);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildCinemaGodRayShafts(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: readonly {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    rz: number;
    ry: number;
  }[] = [
    { x: -3.9, y: 3.4, z: -8.6, w: 3.4, h: 12.8, rz: 0.38, ry: 0.14 },
    { x: -0.9, y: 3.9, z: -11.4, w: 4.2, h: 14.0, rz: 0.34, ry: 0.05 },
    { x: 2.3, y: 3.6, z: -9.8, w: 3.8, h: 13.4, rz: 0.41, ry: -0.10 },
    { x: 5.2, y: 3.8, z: -13.6, w: 4.8, h: 14.8, rz: 0.36, ry: -0.18 },
  ];
  for (const s of specs) {
    const raw = new THREE.PlaneGeometry(s.w, s.h, 1, 1);
    const mat = new THREE.Matrix4().compose(
      new THREE.Vector3(s.x, s.y, s.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.ry, s.rz)),
      new THREE.Vector3(1, 1, 1),
    );
    parts.push(normalizeGeoForMerge(raw, mat));
    raw.dispose();
  }
  return mergeAndDisposeParts(parts);
}

function buildStardustFieldGeometry(
  count: number,
  mode: 'foreground' | 'background',
): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const tints = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const h1 = ((i * 37 + 13) % 100) / 100;
    const h2 = ((i * 61 + 29) % 100) / 100;
    const h3 = ((i * 83 + 7) % 100) / 100;

    if (mode === 'foreground') {
      const ang = (i / count) * Math.PI * 2 * 3.0 + h1 * 0.9;
      const r = 2.05 + h2 * 3.45;
      positions[i * 3] = Math.cos(ang) * r;
      positions[i * 3 + 1] = -1.2 + h3 * 5.6;
      positions[i * 3 + 2] = Math.sin(ang) * r - 1.1;
      sizes[i] = 0.22 + h1 * 0.38;
    } else {
      positions[i * 3] = (h1 - 0.5) * 32.0;
      positions[i * 3 + 1] = -2.0 + h2 * 7.2;
      positions[i * 3 + 2] = -10.5 - h3 * 16.5;
      sizes[i] = 0.32 + h1 * 0.46;
    }
    phases[i] = h2;
    tints[i] = i % 2 === 0 ? 0.82 : 0.16;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tints, 1));
  return geo;
}

export function buildLobbyCinemaLayers(
  scene: THREE.Scene,
  materials: PbrMaterialLibrary,
  bloomTargets: THREE.Object3D[],
): LobbyCinemaLayersHandle {
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];

  let currentTheme: ArenaThemeId = 'orbital_elevator_port';
  const initPalette = CINEMA_THEME_PALETTES[currentTheme];

  const cloudTex = bakeSimplexCloudTexture(256);
  const glowTex = bakeSoftRadialGlowTexture(128);
  ownedTextures.push(cloudTex, glowTex);

  const balancedGroup = new THREE.Group();
  const cinemaGroup = new THREE.Group();
  scene.add(balancedGroup, cinemaGroup);

  const pylonBodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initPalette.porcelainTintHex),
    map: materials.porcelainMaps.albedoMap,
    normalMap: materials.porcelainMaps.normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: 0.44,
    metalness: 0.34,
    envMapIntensity: 0.65,
    sheen: 0.16,
    sheenRoughness: 0.62,
  });
  const lanternCoreMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initPalette.goldAccentHex),
    emissive: new THREE.Color(initPalette.beaconAccentHex),
    emissiveIntensity: 1.48,
    roughness: 0.22,
    metalness: 0.15,
  });
  const conduitGoldMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initPalette.goldAccentHex),
    map: materials.champagneGoldMaps.albedoMap,
    normalMap: materials.champagneGoldMaps.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.28,
    metalness: 0.78,
    envMapIntensity: 0.82,
  });
  const conduitNodesMat = createOrbitalNodeShader(initPalette);
  const towerSilMat = createTowerSilhouetteShader(initPalette);
  const beaconPointsMat = createNavigationBeaconShader(glowTex, initPalette);

  const ringArchAMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initPalette.goldAccentHex),
    map: materials.champagneGoldMaps.albedoMap,
    normalMap: materials.champagneGoldMaps.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.32,
    metalness: 0.74,
    envMapIntensity: 0.78,
  });
  const ringArchBMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initPalette.darkAlloyHex),
    normalMap: materials.basaltMaps.normalMap,
    normalScale: new THREE.Vector2(0.30, 0.30),
    roughness: 0.42,
    metalness: 0.64,
    envMapIntensity: 0.72,
  });

  ownedMats.push(
    pylonBodyMat,
    lanternCoreMat,
    conduitGoldMat,
    conduitNodesMat,
    towerSilMat,
    beaconPointsMat,
    ringArchAMat,
    ringArchBMat,
  );

  const { bodiesGeo: pylonBodiesGeo, coresGeo: pylonCoresGeo } = buildLanternPylonGeometries();
  ownedGeos.push(pylonBodiesGeo, pylonCoresGeo);
  const pylonBodiesMesh = new THREE.Mesh(pylonBodiesGeo, pylonBodyMat);
  const pylonCoresMesh = new THREE.Mesh(pylonCoresGeo, lanternCoreMat);
  bloomTargets.push(pylonCoresMesh);
  balancedGroup.add(pylonBodiesMesh, pylonCoresMesh);

  const { ringGeo: conduitRingGeo, nodesGeo: conduitNodesGeo } = buildAstronomicalConduitGeometries();
  ownedGeos.push(conduitRingGeo, conduitNodesGeo);
  const conduitRingMesh = new THREE.Mesh(conduitRingGeo, conduitGoldMat);
  const conduitNodesMesh = new THREE.Mesh(conduitNodesGeo, conduitNodesMat);
  bloomTargets.push(conduitNodesMesh);
  balancedGroup.add(conduitRingMesh, conduitNodesMesh);

  const { towerGeo, beaconGeo } = buildOrbitalAnchorTowers();
  ownedGeos.push(towerGeo, beaconGeo);
  const towersMesh = new THREE.Mesh(towerGeo, towerSilMat);
  const beaconsPoints = new THREE.Points(beaconGeo, beaconPointsMat);
  balancedGroup.add(towersMesh, beaconsPoints);

  const ringArchAGeo = buildStarRingArchGeometry(4.45, 0.068, 0.22, 16, 4);
  const ringArchBGeo = buildStarRingArchGeometry(6.35, 0.088, 0.30, 24, 6);
  ownedGeos.push(ringArchAGeo, ringArchBGeo);

  const ringArchAPivot = new THREE.Group();
  ringArchAPivot.position.set(0, -0.55, -5.2);
  ringArchAPivot.rotation.set(0.26, 0.14, 0.20);
  const ringArchAMesh = new THREE.Mesh(ringArchAGeo, ringArchAMat);
  ringArchAPivot.add(ringArchAMesh);

  const ringArchBPivot = new THREE.Group();
  ringArchBPivot.position.set(0, -0.95, -8.4);
  ringArchBPivot.rotation.set(-0.20, -0.22, -0.24);
  const ringArchBMesh = new THREE.Mesh(ringArchBGeo, ringArchBMat);
  ringArchBPivot.add(ringArchBMesh);
  balancedGroup.add(ringArchAPivot, ringArchBPivot);

  const megaRingMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initPalette.goldAccentHex),
    map: materials.champagneGoldMaps.albedoMap,
    normalMap: materials.champagneGoldMaps.normalMap,
    normalScale: new THREE.Vector2(0.26, 0.26),
    roughness: 0.36,
    metalness: 0.68,
    envMapIntensity: 0.72,
  });
  const megaNodesMat = createOrbitalNodeShader(initPalette);
  const frigateHullMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initPalette.frigateHullHex),
    emissive: new THREE.Color(initPalette.towerRimHex),
    emissiveIntensity: 0.18,
    roughness: 0.34,
    metalness: 0.56,
    envMapIntensity: 0.75,
  });
  const frigateWakeMat = createFrigateWakeShader(initPalette);
  const upperCloudMat = createParallaxCloudLayerShader(
    cloudTex,
    initPalette,
    2.1,
    0.011,
    0.004,
    0.36,
  );
  const lowerCloudMat = createParallaxCloudLayerShader(
    cloudTex,
    initPalette,
    1.55,
    -0.0065,
    0.0028,
    0.52,
  );
  const cinemaGodRayMat = createCinemaGodRayShader(initPalette);
  const fgDustMat = createDepthStardustShader(glowTex, initPalette, 0.15, 0.042, 0.78, 280.0);
  const bgDustMat = createDepthStardustShader(glowTex, initPalette, 0.06, 0.014, 0.64, 340.0);

  ownedMats.push(
    megaRingMat,
    megaNodesMat,
    frigateHullMat,
    frigateWakeMat,
    upperCloudMat,
    lowerCloudMat,
    cinemaGodRayMat,
    fgDustMat,
    bgDustMat,
  );

  const { ringGeo: megaRingGeo, nodesGeo: megaNodesGeo } = buildColossalOuterMegaRing();
  ownedGeos.push(megaRingGeo, megaNodesGeo);

  const megaRingPivot = new THREE.Group();
  megaRingPivot.position.set(0, -2.25, -13.4);
  megaRingPivot.rotation.set(0.18, 0.08, -0.12);
  const megaRingSpinGroup = new THREE.Group();
  const megaRingMesh = new THREE.Mesh(megaRingGeo, megaRingMat);
  const megaNodesMesh = new THREE.Mesh(megaNodesGeo, megaNodesMat);
  bloomTargets.push(megaNodesMesh);
  megaRingSpinGroup.add(megaRingMesh, megaNodesMesh);
  megaRingPivot.add(megaRingSpinGroup);
  cinemaGroup.add(megaRingPivot);

  const { hullGeo: frigateHullGeo, wakeGeo: frigateWakeGeo } = buildHardSciFiFrigateGeometries();
  ownedGeos.push(frigateHullGeo, frigateWakeGeo);

  const frigateLanes: readonly FrigateLaneSpec[] = [
    {
      curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(-15.5, 2.25, -16.8),
        new THREE.Vector3(-5.2, 2.95, -15.8),
        new THREE.Vector3(5.6, 3.15, -16.2),
        new THREE.Vector3(16.0, 2.45, -17.4),
      ]),
      speed: 0.024,
      phase: 0.12,
      baseScale: 0.88,
      rollBias: -0.16,
      wakeLengthScale: 1.0,
    },
    {
      curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(17.5, 1.15, -21.2),
        new THREE.Vector3(6.2, 0.68, -20.0),
        new THREE.Vector3(-5.8, 0.92, -20.6),
        new THREE.Vector3(-17.8, 1.55, -21.8),
      ]),
      speed: 0.019,
      phase: 0.56,
      baseScale: 1.02,
      rollBias: 0.18,
      wakeLengthScale: 1.12,
    },
    {
      curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(-21.0, 3.85, -26.5),
        new THREE.Vector3(-7.0, 4.45, -25.4),
        new THREE.Vector3(7.4, 4.30, -25.8),
        new THREE.Vector3(21.5, 3.65, -27.2),
      ]),
      speed: 0.014,
      phase: 0.81,
      baseScale: 1.18,
      rollBias: -0.10,
      wakeLengthScale: 1.25,
    },
  ];

  const frigateHullInstanced = new THREE.InstancedMesh(
    frigateHullGeo,
    frigateHullMat,
    frigateLanes.length,
  );
  const frigateWakeInstanced = new THREE.InstancedMesh(
    frigateWakeGeo,
    frigateWakeMat,
    frigateLanes.length,
  );
  frigateHullInstanced.frustumCulled = false;
  frigateWakeInstanced.frustumCulled = false;
  cinemaGroup.add(frigateHullInstanced, frigateWakeInstanced);

  const upperCloudGeo = buildArchedCloudPlane(42, 28, 1.15);
  const lowerCloudGeo = buildArchedCloudPlane(74, 48, 2.10);
  ownedGeos.push(upperCloudGeo, lowerCloudGeo);
  const upperCloudMesh = new THREE.Mesh(upperCloudGeo, upperCloudMat);
  upperCloudMesh.position.set(0, -1.42, -10.8);
  const lowerCloudMesh = new THREE.Mesh(lowerCloudGeo, lowerCloudMat);
  lowerCloudMesh.position.set(0, -2.55, -20.5);
  cinemaGroup.add(upperCloudMesh, lowerCloudMesh);

  const cinemaGodRayGeo = buildCinemaGodRayShafts();
  ownedGeos.push(cinemaGodRayGeo);
  const cinemaGodRayMesh = new THREE.Mesh(cinemaGodRayGeo, cinemaGodRayMat);
  cinemaGroup.add(cinemaGodRayMesh);

  const fgDustGeo = buildStardustFieldGeometry(68, 'foreground');
  const bgDustGeo = buildStardustFieldGeometry(128, 'background');
  ownedGeos.push(fgDustGeo, bgDustGeo);
  const fgDustPoints = new THREE.Points(fgDustGeo, fgDustMat);
  const bgDustPoints = new THREE.Points(bgDustGeo, bgDustMat);
  cinemaGroup.add(fgDustPoints, bgDustPoints);

  const cinemaRimLight = new THREE.DirectionalLight(initPalette.cinemaRimHex, 1.32);
  cinemaRimLight.position.set(-5.2, 4.8, -5.6);
  const cinemaContourPoint = new THREE.PointLight(initPalette.cinemaPointHex, 2.35, 10.5, 1.55);
  cinemaContourPoint.position.set(2.35, 2.45, -1.95);
  cinemaGroup.add(cinemaRimLight, cinemaContourPoint);

  const scratchPos = new THREE.Vector3();
  const scratchTan = new THREE.Vector3();
  const scratchRight = new THREE.Vector3();
  const scratchUp = new THREE.Vector3();
  const scratchBasis = new THREE.Matrix4();
  const scratchQuat = new THREE.Quaternion();
  const scratchRollQuat = new THREE.Quaternion();
  const scratchScale = new THREE.Vector3();
  const scratchMatrix = new THREE.Matrix4();
  const scratchColor = new THREE.Color();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const localForward = new THREE.Vector3(1, 0, 0);

  const updateFrigates = (elapsedSec: number) => {
    for (let i = 0; i < frigateLanes.length; i += 1) {
      const lane = frigateLanes[i]!;
      const t = (elapsedSec * lane.speed + lane.phase) % 1.0;
      const fadeIn = THREE.MathUtils.smoothstep(t, 0.0, 0.08);
      const fadeOut = 1.0 - THREE.MathUtils.smoothstep(t, 0.92, 1.0);
      const envelope = Math.max(0.001, fadeIn * fadeOut);

      lane.curve.getPoint(t, scratchPos);
      lane.curve.getTangent(t, scratchTan).normalize();
      scratchRight.crossVectors(scratchTan, worldUp).normalize();
      scratchUp.crossVectors(scratchRight, scratchTan).normalize();
      scratchBasis.makeBasis(scratchTan, scratchUp, scratchRight);
      scratchQuat.setFromRotationMatrix(scratchBasis);

      const bank = lane.rollBias + Math.sin(elapsedSec * 0.45 + i * 2.1) * 0.06;
      scratchRollQuat.setFromAxisAngle(localForward, bank);
      scratchQuat.multiply(scratchRollQuat);

      const hullScale = lane.baseScale * envelope;
      scratchScale.setScalar(hullScale);
      scratchMatrix.compose(scratchPos, scratchQuat, scratchScale);
      frigateHullInstanced.setMatrixAt(i, scratchMatrix);

      scratchScale.set(hullScale * lane.wakeLengthScale, hullScale, hullScale);
      scratchMatrix.compose(scratchPos, scratchQuat, scratchScale);
      frigateWakeInstanced.setMatrixAt(i, scratchMatrix);
    }
    frigateHullInstanced.instanceMatrix.needsUpdate = true;
    frigateWakeInstanced.instanceMatrix.needsUpdate = true;
  };

  const applyPresetVisibility = (preset: GraphicsQualityPreset) => {
    const showBalanced = preset === 'balanced' || preset === 'cinema';
    const showCinema = preset === 'cinema';
    balancedGroup.visible = showBalanced;
    cinemaGroup.visible = showCinema;
    cinemaRimLight.visible = showCinema;
    cinemaContourPoint.visible = showCinema;
  };

  const lerpUniformColor = (
    mat: THREE.ShaderMaterial,
    key: string,
    hex: number,
    alpha: number,
  ) => {
    const col = mat.uniforms[key]!.value as THREE.Color;
    scratchColor.setHex(hex);
    col.lerp(scratchColor, alpha);
  };

  const blendThemeColors = (alpha: number) => {
    const target = CINEMA_THEME_PALETTES[currentTheme];

    scratchColor.setHex(target.porcelainTintHex);
    pylonBodyMat.color.lerp(scratchColor, alpha);
    scratchColor.setHex(target.goldAccentHex);
    conduitGoldMat.color.lerp(scratchColor, alpha);
    ringArchAMat.color.lerp(scratchColor, alpha);
    megaRingMat.color.lerp(scratchColor, alpha);
    lanternCoreMat.color.lerp(scratchColor, alpha);
    scratchColor.setHex(target.beaconAccentHex);
    lanternCoreMat.emissive.lerp(scratchColor, alpha);
    scratchColor.setHex(target.darkAlloyHex);
    ringArchBMat.color.lerp(scratchColor, alpha);

    lerpUniformColor(conduitNodesMat, 'uPrimary', target.nodePrimaryHex, alpha);
    lerpUniformColor(conduitNodesMat, 'uAccent', target.nodeAccentHex, alpha);
    lerpUniformColor(megaNodesMat, 'uPrimary', target.nodePrimaryHex, alpha);
    lerpUniformColor(megaNodesMat, 'uAccent', target.nodeAccentHex, alpha);

    lerpUniformColor(towerSilMat, 'uBaseColor', target.towerBaseHex, alpha);
    lerpUniformColor(towerSilMat, 'uRimColor', target.towerRimHex, alpha);
    lerpUniformColor(beaconPointsMat, 'uPrimary', target.beaconPrimaryHex, alpha);
    lerpUniformColor(beaconPointsMat, 'uAccent', target.beaconAccentHex, alpha);

    scratchColor.setHex(target.frigateHullHex);
    frigateHullMat.color.lerp(scratchColor, alpha);
    scratchColor.setHex(target.towerRimHex);
    frigateHullMat.emissive.lerp(scratchColor, alpha);
    lerpUniformColor(frigateWakeMat, 'uWakePrimary', target.frigateWakePrimaryHex, alpha);
    lerpUniformColor(frigateWakeMat, 'uWakeCore', target.frigateWakeCoreHex, alpha);

    for (const cm of [upperCloudMat, lowerCloudMat]) {
      lerpUniformColor(cm, 'uCloudLit', target.cloudLitHex, alpha);
      lerpUniformColor(cm, 'uCloudMid', target.cloudMidHex, alpha);
      lerpUniformColor(cm, 'uCloudShadow', target.cloudShadowHex, alpha);
    }

    lerpUniformColor(cinemaGodRayMat, 'uRayPrimary', target.godRayPrimaryHex, alpha);
    lerpUniformColor(cinemaGodRayMat, 'uRaySecondary', target.godRaySecondaryHex, alpha);

    for (const dm of [fgDustMat, bgDustMat]) {
      lerpUniformColor(dm, 'uColorWarm', target.dustWarmHex, alpha);
      lerpUniformColor(dm, 'uColorCool', target.dustCoolHex, alpha);
    }

    scratchColor.setHex(target.cinemaRimHex);
    cinemaRimLight.color.lerp(scratchColor, alpha);
    scratchColor.setHex(target.cinemaPointHex);
    cinemaContourPoint.color.lerp(scratchColor, alpha);
  };

  updateFrigates(0);
  applyPresetVisibility('cinema');

  return {
    applyQualityPreset(preset: GraphicsQualityPreset): void {
      applyPresetVisibility(preset);
    },

    setTheme(theme: ArenaThemeId): void {
      currentTheme = theme;
    },

    setDimFactor(dim: number): void {
      conduitNodesMat.uniforms['uDimFactor']!.value = dim;
      towerSilMat.uniforms['uDimFactor']!.value = dim;
      beaconPointsMat.uniforms['uDimFactor']!.value = dim;
      megaNodesMat.uniforms['uDimFactor']!.value = dim;
      frigateWakeMat.uniforms['uDimFactor']!.value = dim;
      upperCloudMat.uniforms['uDimFactor']!.value = dim;
      lowerCloudMat.uniforms['uDimFactor']!.value = dim;
      cinemaGodRayMat.uniforms['uDimFactor']!.value = dim;
      fgDustMat.uniforms['uDimFactor']!.value = dim;
      bgDustMat.uniforms['uDimFactor']!.value = dim;
      cinemaRimLight.intensity = 1.32 * dim;
      cinemaContourPoint.intensity = 2.35 * dim;
    },

    update(dt: number, elapsedSec: number): void {
      const alpha = Math.min(1, 1 - Math.exp(-dt * 4.8));
      blendThemeColors(alpha);

      if (balancedGroup.visible) {
        conduitNodesMat.uniforms['uTime']!.value = elapsedSec;
        towerSilMat.uniforms['uTime']!.value = elapsedSec;
        beaconPointsMat.uniforms['uTime']!.value = elapsedSec;
        lanternCoreMat.emissiveIntensity = 1.34 + 0.24 * Math.sin(elapsedSec * 1.8);
        ringArchAMesh.rotation.z = elapsedSec * 0.048;
        ringArchBMesh.rotation.z = -elapsedSec * 0.032;
      }

      if (cinemaGroup.visible) {
        megaNodesMat.uniforms['uTime']!.value = elapsedSec;
        frigateWakeMat.uniforms['uTime']!.value = elapsedSec;
        upperCloudMat.uniforms['uTime']!.value = elapsedSec;
        lowerCloudMat.uniforms['uTime']!.value = elapsedSec;
        cinemaGodRayMat.uniforms['uTime']!.value = elapsedSec;
        fgDustMat.uniforms['uTime']!.value = elapsedSec;
        bgDustMat.uniforms['uTime']!.value = elapsedSec;
        megaRingSpinGroup.rotation.z = elapsedSec * 0.018;
        updateFrigates(elapsedSec);
      }
    },

    dispose(): void {
      scene.remove(balancedGroup, cinemaGroup);
      frigateHullInstanced.dispose();
      frigateWakeInstanced.dispose();
      for (const geo of ownedGeos) geo.dispose();
      for (const mat of ownedMats) mat.dispose();
      for (const tex of ownedTextures) tex.dispose();
    },
  };
}
