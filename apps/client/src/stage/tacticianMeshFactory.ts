import * as THREE from 'three';
import type { PbrMaterialLibrary } from './pbrMaterials.js';
import type { TacticianEmoteKind, TacticianId } from './types.js';
import { buildLuminaBellSculpt } from './tacticianLuminaBell.js';
import { buildEuropaFinSculpt } from './tacticianEuropaFin.js';
import { buildSingularityMewSculpt } from './tacticianSingularityMew.js';
import type { TacticianSculptContext } from './tacticianSculptUtils.js';

export interface TacticianCatalogEntry {
  readonly id: TacticianId;
  readonly name: string;
  readonly subtitle: string;
  readonly factionLabel: string;
  readonly rarity: 'free_signature';
  readonly accentHex: string;
  readonly secondaryHex: string;
  readonly description: string;
}

export const TACTICIAN_IDS: readonly TacticianId[] = [
  'tactician_lumina_bell',
  'tactician_europa_fin',
  'tactician_singularity_mew',
];

export const DEFAULT_TACTICIAN_ID: TacticianId = 'tactician_lumina_bell';

export const TACTICIAN_CATALOG: readonly TacticianCatalogEntry[] = [
  {
    id: 'tactician_lumina_bell',
    name: '星汐 · 小铃',
    subtitle: 'Lumina-Bell',
    factionLabel: '戴森工团',
    rarity: 'free_signature',
    accentHex: '#f2c97d',
    secondaryHex: '#4fd1ff',
    description: '三瓣白瓷锻金星穹光铃、精切引力晶芯与三道黄铜星轨环领航圣体',
  },
  {
    id: 'tactician_europa_fin',
    name: '冰核 · 小鲸',
    subtitle: 'Europa-Fin',
    factionLabel: '木卫冰海',
    rarity: 'free_signature',
    accentHex: '#4fd1ff',
    secondaryHex: '#34d399',
    description: '半透明冰蓝玉质深海星鳐、幽蓝星轨荧光肋骨与镀金测绘背冠灵体',
  },
  {
    id: 'tactician_singularity_mew',
    name: '奇点 · 小猫',
    subtitle: 'Singularity-Mew',
    factionLabel: '视界观测台',
    rarity: 'free_signature',
    accentHex: '#c084fc',
    secondaryHex: '#f2c97d',
    description: '黑曜天鹅绒短毛星穹猞猁、冷金竖瞳与尾尖微缩事件视界吸积环灵兽',
  },
];

export interface TacticianRig {
  readonly id: TacticianId;
  readonly root: THREE.Group;
  readonly visualPivot: THREE.Group;
  readonly bloomTargets: THREE.Object3D[];
  triggerEmote(kind: TacticianEmoteKind): number;
  update(dt: number, elapsedSec: number): void;
  dispose(): void;
}

interface BurstParticle {
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  scale: number;
  age: number;
  life: number;
  active: boolean;
}

export function createTacticianRig(
  id: TacticianId,
  materials: PbrMaterialLibrary,
): TacticianRig {
  const root = new THREE.Group();
  root.name = `tactician_${id}`;

  const visualPivot = new THREE.Group();
  root.add(visualPivot);

  const bloomTargets: THREE.Object3D[] = [];
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTextures.push(t);
    return t;
  };

  const burstGeo = trackGeo(new THREE.OctahedronGeometry(0.026, 0));
  const burstColorHex =
    id === 'tactician_europa_fin'
      ? 0x7dd3fc
      : id === 'tactician_singularity_mew'
        ? 0xd8b4fe
        : 0xfde68a;
  const burstMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: burstColorHex,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const burstInstanced = new THREE.InstancedMesh(burstGeo, burstMat, 20);
  burstInstanced.visible = false;
  burstInstanced.frustumCulled = false;
  root.add(burstInstanced);
  const burstTempMatrix = new THREE.Matrix4();
  const burstTempQuat = new THREE.Quaternion();
  const burstTempScale = new THREE.Vector3(1, 1, 1);
  const burstParticles: BurstParticle[] = [];
  for (let i = 0; i < 20; i += 1) {
    burstParticles.push({
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      scale: 0,
      age: 0,
      life: 0.72,
      active: false,
    });
  }

  const syncBurstInstances = (): void => {
    let anyActive = false;
    for (let i = 0; i < burstParticles.length; i += 1) {
      const p = burstParticles[i]!;
      if (!p.active || p.scale <= 0.001) {
        burstTempScale.setScalar(0.0001);
        burstTempMatrix.compose(p.pos, burstTempQuat, burstTempScale);
      } else {
        anyActive = true;
        burstTempScale.setScalar(p.scale);
        burstTempMatrix.compose(p.pos, burstTempQuat, burstTempScale);
      }
      burstInstanced.setMatrixAt(i, burstTempMatrix);
    }
    burstInstanced.visible = anyActive;
    burstInstanced.instanceMatrix.needsUpdate = true;
  };

  const spawnEmoteBurst = (count: number): void => {
    for (let i = 0; i < Math.min(count, burstParticles.length); i += 1) {
      const p = burstParticles[i]!;
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.21;
      const speed = 1.15 + (i % 4) * 0.36;
      p.pos.set(Math.cos(angle) * 0.16, 0.72 + (i % 3) * 0.12, Math.sin(angle) * 0.16);
      p.vel.set(Math.cos(angle) * speed, 1.55 + (i % 4) * 0.32, Math.sin(angle) * speed);
      p.scale = 0.85 + (i % 3) * 0.25;
      p.age = 0;
      p.life = 0.62 + (i % 3) * 0.14;
      p.active = true;
    }
    syncBurstInstances();
  };

  const sculptCtx: TacticianSculptContext = {
    materials,
    visualPivot,
    bloomTargets,
    trackGeo,
    trackMat,
    trackTex,
  };

  const built =
    id === 'tactician_europa_fin'
      ? buildEuropaFinSculpt(sculptCtx)
      : id === 'tactician_singularity_mew'
        ? buildSingularityMewSculpt(sculptCtx)
        : buildLuminaBellSculpt(sculptCtx);

  let activeEmote: TacticianEmoteKind | null = null;
  let emoteElapsed = 0;
  let emoteDuration = 0;

  return {
    id,
    root,
    visualPivot,
    bloomTargets,

    triggerEmote(kind: TacticianEmoteKind): number {
      activeEmote = kind;
      emoteElapsed = 0;
      emoteDuration = kind === 'cheer' ? 1.15 : kind === 'collect_orb' ? 0.92 : 0.76;
      spawnEmoteBurst(kind === 'cheer' ? 18 : 12);
      return kind === 'cheer' ? 1 : 0;
    },

    update(dt: number, elapsedSec: number): void {
      let emoteRatio = 0;
      let extraY = 0;
      let extraRotY = 0;
      let extraTiltZ = 0;
      let scaleMod = 1;

      if (activeEmote && emoteDuration > 0) {
        emoteElapsed += dt;
        if (emoteElapsed >= emoteDuration) {
          activeEmote = null;
        } else {
          emoteRatio = emoteElapsed / emoteDuration;
          const wave = Math.sin(emoteRatio * Math.PI);
          if (activeEmote === 'cheer') {
            extraY = wave * 0.22;
            extraRotY = emoteRatio * Math.PI * 2;
            scaleMod = 1 + wave * 0.06;
          } else if (activeEmote === 'collect_orb') {
            extraY = wave * 0.10;
            extraTiltZ = Math.sin(emoteRatio * Math.PI * 2) * 0.12;
          } else {
            extraY = wave * 0.14;
            extraRotY = Math.sin(emoteRatio * Math.PI * 2) * 0.36;
          }
        }
      }

      const hoverY =
        id === 'tactician_singularity_mew'
          ? Math.sin(elapsedSec * 1.9) * 0.010
          : Math.sin(elapsedSec * 2.1) * 0.036;
      visualPivot.position.set(0, hoverY + extraY, 0);
      visualPivot.rotation.set(0, extraRotY, extraTiltZ);
      visualPivot.scale.setScalar(scaleMod);

      let burstDirty = false;
      for (const p of burstParticles) {
        if (!p.active) continue;
        burstDirty = true;
        p.age += dt;
        const t = p.age / p.life;
        if (t >= 1) {
          p.active = false;
          p.scale = 0;
          continue;
        }
        p.vel.y -= 3.4 * dt;
        p.pos.addScaledVector(p.vel, dt);
        p.scale = Math.max(0.05, 1 - t);
      }
      if (burstDirty) {
        syncBurstInstances();
      }

      built.update(dt, elapsedSec, emoteRatio);
    },

    dispose(): void {
      for (const t of ownedTextures) t.dispose();
      for (const g of ownedGeos) g.dispose();
      for (const m of ownedMats) m.dispose();
    },
  };
}
