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
  readonly beaconHex: number;
  readonly planetLitHex: number;
  readonly planetDarkHex: number;
  readonly planetRimHex: number;
  readonly hairlineRingHex: number;
  readonly mistHex: number;
  readonly dustHex: number;
  readonly rimLightHex: number;
  readonly warmBounceHex: number;
}

const THEME_PALETTES: Readonly<Record<ArenaThemeId, ThemeAtmospherePalette>> = {
  orbital_elevator_port: {
    structureHex: 0x3a4d68,
    beaconHex: 0xc8dcf0,
    planetLitHex: 0x7c9db8,
    planetDarkHex: 0x1a273c,
    planetRimHex: 0xbcd8ee,
    hairlineRingHex: 0xc8d8e8,
    mistHex: 0x8ea8c2,
    dustHex: 0xdce6f2,
    rimLightHex: 0xb8d8f4,
    warmBounceHex: 0xe6cda0,
  },
  mercury_dyson_forge: {
    structureHex: 0x4b3c34,
    beaconHex: 0xe4b87c,
    planetLitHex: 0xb3784a,
    planetDarkHex: 0x261814,
    planetRimHex: 0xf0c284,
    hairlineRingHex: 0xdcc098,
    mistHex: 0xa67452,
    dustHex: 0xf0d6b2,
    rimLightHex: 0xf2c68c,
    warmBounceHex: 0xd99052,
  },
  event_horizon_observatory: {
    structureHex: 0x333858,
    beaconHex: 0x9ec0f2,
    planetLitHex: 0x5c68a4,
    planetDarkHex: 0x14172a,
    planetRimHex: 0xa6b8f8,
    hairlineRingHex: 0x9eb0e6,
    mistHex: 0x5d689c,
    dustHex: 0xc8d4fa,
    rimLightHex: 0xa8beff,
    warmBounceHex: 0x9c82d8,
  },
};

function prepMerge(raw: THREE.BufferGeometry, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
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
  merged.computeVertexNormals();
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

  const fgSlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x1f2838),
      roughness: 0.52,
      metalness: 0.62,
      envMapIntensity: 0.55,
    }),
  );
  const fgTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x8a7d65),
      roughness: 0.42,
      metalness: 0.72,
      envMapIntensity: 0.65,
    }),
  );
  const fgMicroGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal0.beaconHex),
      transparent: true,
      opacity: 0.42,
    }),
  );

  const midStructureMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal0.structureHex),
      roughness: 0.78,
      metalness: 0.34,
      transparent: true,
      opacity: 0.62,
      envMapIntensity: 0.30,
    }),
  );
  const midBeaconMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal0.beaconHex),
      transparent: true,
      opacity: 0.55,
    }),
  );
  const navWarnRedMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xd96b70),
      transparent: true,
      opacity: 0.65,
    }),
  );

  const fgPadParts: THREE.BufferGeometry[] = [];
  const fgTrimParts: THREE.BufferGeometry[] = [];
  const fgGlowParts: THREE.BufferGeometry[] = [];

  fgPadParts.push(
    prepMerge(
      new THREE.TorusGeometry(2.68, 0.055, 8, 64),
      makeMatrix(0, -0.06, 0, Math.PI * 0.5, 0, 0),
    ),
  );
  fgTrimParts.push(
    prepMerge(
      new THREE.TorusGeometry(2.58, 0.014, 6, 72),
      makeMatrix(0, -0.015, 0, Math.PI * 0.5, 0, 0),
    ),
  );
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const rx = Math.cos(ang) * 2.66;
    const rz = Math.sin(ang) * 2.66;
    const yaw = -ang + Math.PI * 0.5;
    fgPadParts.push(
      prepMerge(new THREE.CylinderGeometry(0.068, 0.098, 0.22, 6), makeMatrix(rx, 0.05, rz, 0, yaw, 0)),
    );
    fgTrimParts.push(
      prepMerge(new THREE.CylinderGeometry(0.072, 0.072, 0.022, 6), makeMatrix(rx, 0.165, rz, 0, yaw, 0)),
    );
    fgGlowParts.push(
      prepMerge(new THREE.CylinderGeometry(0.042, 0.042, 0.018, 6), makeMatrix(rx, 0.184, rz, 0, yaw, 0)),
    );
  }
  for (let i = 0; i < 24; i += 1) {
    const ang = (i / 24) * Math.PI * 2;
    const isMajor = i % 4 === 0;
    const r = 2.52;
    fgTrimParts.push(
      prepMerge(
        new THREE.CylinderGeometry(0.008, 0.008, isMajor ? 0.12 : 0.055, 4),
        makeMatrix(Math.cos(ang) * r, -0.008, Math.sin(ang) * r, Math.PI * 0.5, 0, -ang + Math.PI * 0.5),
      ),
    );
  }

  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(fgPadParts)), fgSlateMat));
  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(fgTrimParts)), fgTrimMat));
  const fgGlowMesh = new THREE.Mesh(trackGeo(mergeSafe(fgGlowParts)), fgMicroGlowMat);
  balancedGroup.add(fgGlowMesh);

  const midStructParts: THREE.BufferGeometry[] = [];
  const midLightParts: THREE.BufferGeometry[] = [];
  const midWarnParts: THREE.BufferGeometry[] = [];

  midStructParts.push(
    prepMerge(new THREE.CylinderGeometry(0.24, 0.42, 12.5, 6), makeMatrix(-8.8, 1.8, -12.8, 0.04, 0.2, -0.10)),
  );
  midStructParts.push(
    prepMerge(new THREE.CylinderGeometry(0.14, 0.22, 11.2, 6), makeMatrix(-7.4, 1.4, -13.6, 0.03, 0.2, -0.08)),
  );
  for (let lv = 0; lv < 4; lv += 1) {
    const y = -1.2 + lv * 2.3;
    midStructParts.push(
      prepMerge(new THREE.CylinderGeometry(0.055, 0.055, 2.2, 6), makeMatrix(-8.1, y, -13.2, 0, 0.2, Math.PI * 0.46)),
    );
  }
  midStructParts.push(
    prepMerge(new THREE.CylinderGeometry(0.12, 0.18, 4.6, 6), makeMatrix(-6.4, 3.8, -12.4, 0, 0.15, Math.PI * 0.48)),
  );
  midStructParts.push(
    prepMerge(new THREE.CylinderGeometry(0.07, 0.10, 3.8, 6), makeMatrix(-6.6, 5.2, -12.5, 0, 0.15, Math.PI * 0.44)),
  );
  midWarnParts.push(prepMerge(new THREE.OctahedronGeometry(0.07, 0), makeMatrix(-9.3, 7.8, -12.6)));
  midWarnParts.push(prepMerge(new THREE.OctahedronGeometry(0.06, 0), makeMatrix(-4.2, 3.9, -12.1)));
  for (let w = 0; w < 5; w += 1) {
    midLightParts.push(prepMerge(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 4), makeMatrix(-7.2 + w * 0.65, 3.72, -12.2, 0, 0, Math.PI * 0.5)));
  }

  const dockX = 7.6;
  const dockY = 1.6;
  const dockZ = -14.2;
  midStructParts.push(
    prepMerge(new THREE.CylinderGeometry(0.11, 0.11, 6.2, 6), makeMatrix(dockX, dockY + 1.3, dockZ, 0, -0.25, Math.PI * 0.5)),
  );
  midStructParts.push(
    prepMerge(new THREE.CylinderGeometry(0.09, 0.09, 5.6, 6), makeMatrix(dockX + 0.3, dockY - 0.9, dockZ - 0.4, 0, -0.25, Math.PI * 0.5)),
  );
  for (let p = -1; p <= 1; p += 1) {
    midStructParts.push(
      prepMerge(new THREE.CylinderGeometry(0.08, 0.10, 2.6, 6), makeMatrix(dockX + p * 2.2, dockY + 0.2, dockZ - 0.2, 0, -0.25, 0.08)),
    );
  }
  midStructParts.push(
    prepMerge(
      new THREE.CylinderGeometry(0.22, 0.34, 4.8, 8),
      makeMatrix(dockX - 0.3, dockY + 0.15, dockZ + 0.55, 0, -0.22, Math.PI * 0.49),
    ),
  );
  midStructParts.push(
    prepMerge(
      new THREE.ConeGeometry(0.22, 0.95, 8),
      makeMatrix(dockX - 3.05, dockY + 0.22, dockZ + 1.15, 0, -0.22, Math.PI * 0.49),
    ),
  );
  midStructParts.push(
    prepMerge(
      new THREE.CylinderGeometry(0.06, 0.24, 1.35, 6),
      makeMatrix(dockX + 0.4, dockY + 0.58, dockZ + 0.4, 0.1, -0.22, 0),
    ),
  );
  midLightParts.push(prepMerge(new THREE.CylinderGeometry(0.10, 0.14, 0.12, 8), makeMatrix(dockX + 2.2, dockY + 0.08, dockZ + 0.02, 0, -0.22, Math.PI * 0.49)));
  for (let k = 0; k < 4; k += 1) {
    midLightParts.push(prepMerge(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 4), makeMatrix(dockX - 1.7 + k * 0.72, dockY + 0.24, dockZ + 0.95, 0, 0, Math.PI * 0.5)));
  }
  midWarnParts.push(prepMerge(new THREE.OctahedronGeometry(0.06, 0), makeMatrix(dockX + 3.0, dockY + 1.4, dockZ)));

  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(midStructParts)), midStructureMat));
  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(midLightParts)), midBeaconMat));
  balancedGroup.add(new THREE.Mesh(trackGeo(mergeSafe(midWarnParts)), navWarnRedMat));

  const planetUniforms = {
    uLitColor: { value: new THREE.Color(pal0.planetLitHex) },
    uDarkColor: { value: new THREE.Color(pal0.planetDarkHex) },
    uRimColor: { value: new THREE.Color(pal0.planetRimHex) },
    uOpacity: { value: 0.72 },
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
        uniform vec3 uRimColor;
        uniform float uOpacity;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vec3 N = normalize(vNormalView);
          vec3 V = normalize(vViewDir);
          vec3 L = normalize(vec3(-0.65, 0.58, 0.48));
          float ndl = smoothstep(-0.22, 0.72, dot(N, L));
          float bands = 0.5 + 0.5 * sin(vLocalPos.y * 1.45 + sin(vLocalPos.x * 0.65) * 0.8);
          vec3 surface = mix(uDarkColor, uLitColor * (0.90 + 0.14 * bands), ndl);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
          vec3 col = mix(surface, uRimColor, fresnel * (0.35 + 0.55 * ndl));
          float edgeSoft = smoothstep(0.0, 0.18, max(dot(N, V), 0.0));
          gl_FragColor = vec4(col, uOpacity * edgeSoft);
        }
      `,
    }),
  );
  const planetGroup = new THREE.Group();
  planetGroup.position.set(11.8, 8.2, -34.0);
  const planetMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(7.2, 40, 28)), planetMat);
  planetGroup.add(planetMesh);

  const hairlineRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal0.hairlineRingHex),
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const hairlineRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(9.6, 10.25, 72)), hairlineRingMat);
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
    { x: 0.5, y: 2.2, z: -24.5, w: 30, h: 10.5, mat: mistMatFar, speed: 0.09 },
  ];
  for (const mc of mistConfigs) {
    const mesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(mc.w, mc.h)), mc.mat);
    mesh.position.set(mc.x, mc.y, mc.z);
    cinemaGroup.add(mesh);
    mistPlanes.push({ mesh, baseX: mc.x, speed: mc.speed, span: 5.5 });
  }

  const cruiserHullParts: THREE.BufferGeometry[] = [
    prepMerge(new THREE.ConeGeometry(0.055, 0.42, 6), makeMatrix(0, 0, 0.18, Math.PI * 0.5, 0, 0)),
    prepMerge(new THREE.CylinderGeometry(0.055, 0.04, 0.34, 6), makeMatrix(0, 0, -0.12, Math.PI * 0.5, 0, 0)),
  ];
  const cruiserGeo = trackGeo(mergeSafe(cruiserHullParts));
  const cruiserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal0.structureHex),
      roughness: 0.65,
      metalness: 0.45,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const cruiserTrailGeo = trackGeo(new THREE.ConeGeometry(0.022, 0.48, 6));
  cruiserTrailGeo.rotateX(-Math.PI * 0.5);
  const cruiserTrailMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal0.beaconHex),
      transparent: true,
      opacity: 0.46,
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
    { y: 3.6, z: -18.5, xSpan: 17.5, speed: 0.065, phase: 0.25, dir: 1 },
    { y: 5.4, z: -23.0, xSpan: 21.0, speed: 0.048, phase: 0.72, dir: -1 },
  ];

  const dustCount = 96;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeed = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i += 1) {
    const a = (i * 2.399963) % (Math.PI * 2);
    const rad = 2.6 + ((i * 73) % 100) * 0.13;
    dustPos[i * 3] = Math.cos(a) * rad;
    dustPos[i * 3 + 1] = -0.4 + ((i * 37) % 100) * 0.082;
    dustPos[i * 3 + 2] = -2.2 - ((i * 53) % 100) * 0.21;
    dustSeed[i] = i * 0.47;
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
    midBeaconMat.color.setHex(p.beaconHex);
    fgMicroGlowMat.color.setHex(p.beaconHex);
    planetUniforms.uLitColor.value.setHex(p.planetLitHex);
    planetUniforms.uDarkColor.value.setHex(p.planetDarkHex);
    planetUniforms.uRimColor.value.setHex(p.planetRimHex);
    hairlineRingMat.color.setHex(p.hairlineRingHex);
    mistMatNear.color.setHex(p.mistHex);
    mistMatFar.color.setHex(p.mistHex);
    cruiserMat.color.setHex(p.structureHex);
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
      planetUniforms.uOpacity.value = 0.72 * dimFactor;
      hairlineRingMat.opacity = 0.16 * dimFactor;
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

      planetMesh.rotation.y = elapsedSec * 0.014;
      for (const mp of mistPlanes) {
        mp.mesh.position.x = mp.baseX + Math.sin(elapsedSec * mp.speed) * mp.span;
      }

      for (let i = 0; i < cruiserCount; i += 1) {
        const orb = cruiserOrbits[i]!;
        const progress = ((elapsedSec * orb.speed + orb.phase) % 1) * 2 - 1;
        const x = progress * orb.xSpan * orb.dir;
        const y = orb.y + Math.sin(elapsedSec * 0.55 + i * 1.8) * 0.18;
        const yaw = orb.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        tmpQuat.setFromEuler(new THREE.Euler(0, yaw, 0));
        tmpPos.set(x, y, orb.z);
        tmpScale.setScalar(1);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        cruiserInst.setMatrixAt(i, tmpMat);

        tmpPos.set(x - orb.dir * 0.42, y, orb.z);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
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
