import * as THREE from 'three';
import {
  BlendFunction,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  SelectiveBloomEffect,
} from 'postprocessing';
import { Easing, Group as TweenGroup, Tween } from '@tweenjs/tween.js';
import {
  NullAudioAdapter,
  AudioEventBus,
  type ArenaThemeId,
  type MatchPhaseKind,
  type UnitLocation,
  type UnitStar,
} from '@pkg/contracts';
import { isCoarsePointerDevice } from '../platform/viewportProfile.js';
import { PbrMaterialLibrary, buildProceduralStudioEnvMap } from './pbrMaterials.js';
import {
  OUTLINE_LEVEL_PIXELS,
  OUTLINE_LEVEL_STRENGTH,
  QUALITY_MAX_PIXEL_RATIO,
  readStoredGraphicsSettings,
  type GraphicsSettings,
} from './graphicsSettings.js';
import { ArenaStageAssembly, getArenaThemeLightingPreset } from './arenaBuilder.js';
import { LobbyStageAssembly } from './lobbyStageBuilder.js';
import {
  DEFAULT_TACTICIAN_ID,
  createTacticianRig,
  type TacticianRig,
} from './tacticianMeshFactory.js';
import { UnitMeshFactory, type UnitActorRig } from './unitMeshFactory.js';
import {
  StageVfxManager,
  type ResolvedSkillTargets,
  type ResolvedWorldTarget,
} from './vfxManager.js';
import {
  getUnitChoreography,
  type StageSkillCastContext,
  type UnitChoreographySpec,
} from './unitChoreography.js';
import { StageHudOverlayProjector } from './hudOverlayProjector.js';
import { attachPortraitBakerRenderer } from './unitPortraitBaker.js';
import {
  SELL_ZONE_Z_THRESHOLD,
  SpringDamper3D,
  benchSlotToStageXZ,
  boardRowToDeployRow,
  deployRowToBoardRow,
  getSeatWorldOrigin,
  hexToStageXZ,
  stageXZToBenchSlot,
  stageXZToHex,
} from './spring.js';
import type {
  BoardStageEngineOptions,
  DamageFloatKind,
  ShopCameraLayout,
  StageDamageEvent,
  StageInteractionCallbacks,
  StageLootOrbState,
  StagePerfStats,
  StagePickResult,
  StageProjectileSpec,
  StageQualityTier,
  StageSceneMode,
  StageUnitPlacement,
  StageUnitState,
  TacticianEmoteKind,
  TacticianId,
  UnitScreenProjection,
} from './types.js';

const CAMERA_FOV_DEG = 34;
const BOTTOM_OPEN_PITCH_DEG = 46;
const BOTTOM_OPEN_PITCH_RAD = THREE.MathUtils.degToRad(BOTTOM_OPEN_PITCH_DEG);
const BOTTOM_OPEN_LOOK_Z = 2.35;
const TOP_COLLAPSED_PITCH_DEG = 44;
const TOP_COLLAPSED_PITCH_RAD = THREE.MathUtils.degToRad(TOP_COLLAPSED_PITCH_DEG);
const TOP_COLLAPSED_LOOK_Z = 0.85;
const CAMERA_LAYOUT_TRANSITION_MS = 420;
const INTRO_DIVE_DURATION_MS = 1100;
const THEME_PULSE_DURATION_MS = 640;
const BASE_BLOOM_INTENSITY = 0.30;
const BASE_EXPOSURE = 0.98;
const SUBPAGE_EXPOSURE = 0.72;
const SUBPAGE_FRAME_INTERVAL_MS = 50;
const MATCH_TACTICIAN_HOME = { x: -5.85, y: 0.08, z: 5.35 } as const;
const TACTICIAN_RUN_SPEED = 7.4;
const TACTICIAN_ORB_MAGNET_RADIUS = 0.95;
const TACTICIAN_DECK_X_LIMIT = 6.95;
const TACTICIAN_DECK_Z_MIN = -5.75;
const TACTICIAN_DECK_Z_MAX = 6.95;
const MOUSE_DRAG_THRESHOLD_PX = 8;
const TOUCH_DRAG_THRESHOLD_PX = 11;
const MOUSE_HOLD_DRAG_DELAY_MS = 220;
const TOUCH_HOLD_DRAG_DELAY_MS = 280;
const TOUCH_DRAG_VISUAL_LIFT_PX = 44;
const MOUSE_DRAG_HOVER_Y = 0.32;
const TOUCH_DRAG_HOVER_Y = 0.54;
const LOBBY_TAP_MAX_DIST_MOUSE = 6;
const LOBBY_TAP_MAX_DIST_TOUCH = 11;
const MOBILE_CINEMA_MAX_PIXEL_RATIO = 1.75;

function computeMatchCameraMetrics(
  layout: ShopCameraLayout,
  aspect: number,
): { pitchRad: number; lookZ: number; distance: number; fovDeg: number } {
  const safeAspect = THREE.MathUtils.clamp(
    Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9,
    0.42,
    3.2,
  );
  const isBottomOpen = layout === 'bottom_open';
  const basePitchDeg = isBottomOpen ? BOTTOM_OPEN_PITCH_DEG : TOP_COLLAPSED_PITCH_DEG;
  const baseLookZ = isBottomOpen ? BOTTOM_OPEN_LOOK_Z : TOP_COLLAPSED_LOOK_Z;
  const baseDistance = isBottomOpen ? 23.6 : 22.0;

  let fovDeg = CAMERA_FOV_DEG;
  let pitchDeg = basePitchDeg;
  let lookZ = baseLookZ;
  let distance = baseDistance;

  if (safeAspect < 1.55) {
    const narrowT = THREE.MathUtils.clamp((1.55 - safeAspect) / (1.55 - 1.0), 0, 1);
    fovDeg = CAMERA_FOV_DEG + narrowT * 2.4;
    const halfTan = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
    let targetHalfSpan = isBottomOpen ? 10.6 : 10.2;
    if (safeAspect < 1.0) {
      const portraitT = THREE.MathUtils.clamp((1.0 - safeAspect) / 0.55, 0, 1);
      targetHalfSpan -= portraitT * 2.2;
    }
    const requiredDistance = targetHalfSpan / (halfTan * safeAspect);
    distance = Math.max(baseDistance, requiredDistance);
    lookZ = baseLookZ - narrowT * (isBottomOpen ? 0.28 : 0.22);
  } else if (safeAspect > 1.95) {
    const wideT = THREE.MathUtils.clamp((safeAspect - 1.95) / (2.35 - 1.95), 0, 1);
    pitchDeg = basePitchDeg + wideT * (isBottomOpen ? 2.6 : 2.4);
    distance = baseDistance + wideT * (isBottomOpen ? 1.85 : 1.45);
    lookZ = baseLookZ + wideT * (isBottomOpen ? 0.12 : -0.05);
  }

  return {
    pitchRad: THREE.MathUtils.degToRad(pitchDeg),
    lookZ,
    distance,
    fovDeg,
  };
}

type UnitMotionMode =
  | 'lunge'
  | 'flank_arc'
  | 'sidestep'
  | 'leap_slam'
  | 'zigzag_triple'
  | 'ascend_channel';

interface UnitMotionChoreo {
  mode: UnitMotionMode;
  ageSec: number;
  durationSec: number;
  w0x: number;
  w0z: number;
  w1x: number;
  w1z: number;
  w2x: number;
  w2z: number;
  waypointCount: number;
  peakY: number;
  colorHex: number;
  ghostCadenceSec: number;
  ghostAccumSec: number;
  baseYaw: number;
}

interface UnitMoveVfxTracker {
  prevX: number;
  prevZ: number;
  accumSec: number;
  initialized: boolean;
}

export class BoardStageEngine {
  public readonly scene = new THREE.Scene();
  public readonly camera: THREE.PerspectiveCamera;

  private container: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private selectiveBloom: SelectiveBloomEffect | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private readonly dirKeyLight: THREE.DirectionalLight;
  private readonly dirRimLight: THREE.DirectionalLight;
  private readonly dirFillLight: THREE.DirectionalLight;
  private readonly hemiFillLight: THREE.HemisphereLight;
  private readonly lightGuidePulseGeo: THREE.RingGeometry;
  private readonly lightGuidePulseMat: THREE.MeshBasicMaterial;
  private readonly lightGuidePulseRing: THREE.Mesh;
  private readonly itemDropRingGeo: THREE.RingGeometry;
  private readonly itemDropRingMat: THREE.MeshBasicMaterial;
  private readonly itemDropRingMesh: THREE.Mesh;

  private readonly materials: PbrMaterialLibrary;
  private readonly arena: ArenaStageAssembly;
  private readonly lobbyStage: LobbyStageAssembly;
  private readonly unitFactory: UnitMeshFactory;
  private readonly tweenGroup = new TweenGroup();
  private readonly vfx: StageVfxManager;
  private hudOverlay: StageHudOverlayProjector | null = null;

  private readonly matchTacticianRigs = new Map<TacticianId, TacticianRig>();
  private matchTacticianRig: TacticianRig;
  private readonly matchTacticianPosSpring = new SpringDamper3D(
    MATCH_TACTICIAN_HOME.x,
    MATCH_TACTICIAN_HOME.y,
    MATCH_TACTICIAN_HOME.z,
    18,
    0.76,
  );
  private readonly tacticianOrbQueue: string[] = [];
  private tacticianMoveTarget: { x: number; z: number } | null = null;
  private tacticianVelX = 0;
  private tacticianVelZ = 0;
  private tacticianYaw = Math.PI * 0.28;
  private tacticianTrailTimerSec = 0;

  private readonly unitStates = new Map<string, StageUnitState>();
  private readonly unitRigs = new Map<string, UnitActorRig>();
  private readonly unitMotionChoreos = new Map<string, UnitMotionChoreo>();
  private readonly unitMoveTrackers = new Map<string, UnitMoveVfxTracker>();
  private readonly unitsGroup = new THREE.Group();

  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly scratchNdc = new THREE.Vector2();
  private readonly scratchHit = new THREE.Vector3();
  private readonly scratchLookAt = new THREE.Vector3();
  private readonly scratchProj = new THREE.Vector3();

  private qualityTier: StageQualityTier;
  private graphicsSettings: GraphicsSettings = readStoredGraphicsSettings();
  private showBuiltInHudOverlay: boolean;
  private interactiveDeployEnabled: boolean;
  private currentPhase: MatchPhaseKind;
  private sceneMode: StageSceneMode;
  private currentTacticianId: TacticianId;
  private shopCameraLayout: ShopCameraLayout;
  private learningOverlayActive = false;
  private loopPaused = false;
  private webglAvailable = false;

  private activeSeatIndex = 0;
  private viewportAspect = 16 / 9;
  private cameraPitchRad = BOTTOM_OPEN_PITCH_RAD;
  private cameraBaseLookZ = BOTTOM_OPEN_LOOK_Z;
  private cameraDistance = 23.6;
  private readonly cameraLookTarget = new THREE.Vector3(0, 0, BOTTOM_OPEN_LOOK_Z);
  private introDistanceOffset = 0;
  private introPitchOffsetRad = 0;
  private introLookZOffset = 0;

  private activeCameraTween: Tween<{ x: number; z: number }> | null = null;
  private activeLayoutTween: Tween<{ pitch: number; lookZ: number; dist: number }> | null = null;
  private activeIntroTween: Tween<{
    dist: number;
    pitch: number;
    lookZ: number;
    exposure: number;
    bloom: number;
  }> | null = null;
  private activeThemePulseTween: Tween<{ progress: number }> | null = null;
  private bootDivePlayed = false;
  private readonly motionPreference =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  private audioBus: AudioEventBus;
  private callbacks: StageInteractionCallbacks;

  private selectedInstanceId: string | null = null;
  private inspectedInstanceId: string | null = null;
  private pendingDragUnitId: string | null = null;
  private pendingDragTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingTouchSwapSourceId: string | null = null;
  private draggingInstanceId: string | null = null;
  private pointerDownClient: { x: number; y: number } | null = null;
  private activePointerId: number | null = null;
  private activePointerType = 'mouse';
  private lastPointerType = 'mouse';
  private lastLobbyPointerX = 0;
  private lobbyPointerDown = false;
  private nudgedFriendlyId: string | null = null;
  private itemDropTargetUnitId: string | null = null;
  private overSellZone = false;
  private battleFrameActive = false;

  private lastFrameTimestampMs = 0;
  private lastSubpageRenderMs = 0;
  private elapsedSec = 0;
  private smoothedFps = 60;
  private readonly frameRenderStats = { drawCalls: 0, triangles: 0 };
  private clockMs = 0;
  private disposed = false;

  private readonly boundOnPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
  private readonly boundOnPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
  private readonly boundOnPointerUp = (e: PointerEvent) => this.handlePointerUp(e);
  private readonly boundOnPointerCancel = (e: PointerEvent) => this.handlePointerCancel(e);
  private readonly boundOnContextMenu = (e: MouseEvent) => this.handleContextMenu(e);
  private readonly boundOnWindowResize = () => this.handleResize();
  private readonly boundOnMotionPreferenceChange = () => {
    if (!this.motionPreference?.matches) return;
    this.resetVisualTransitions();
    if (this.activeCameraTween) {
      this.activeCameraTween.stop();
      this.tweenGroup.remove(this.activeCameraTween);
      this.activeCameraTween = null;
    }
    if (this.activeLayoutTween) {
      this.activeLayoutTween.stop();
      this.tweenGroup.remove(this.activeLayoutTween);
      this.activeLayoutTween = null;
    }
    const metrics = computeMatchCameraMetrics(this.shopCameraLayout, this.viewportAspect);
    this.cameraPitchRad = metrics.pitchRad;
    this.cameraBaseLookZ = metrics.lookZ;
    this.cameraDistance = metrics.distance;
    if (Math.abs(this.camera.fov - metrics.fovDeg) > 0.01) {
      this.camera.fov = metrics.fovDeg;
      this.camera.updateProjectionMatrix();
    }
    const origin = getSeatWorldOrigin(this.activeSeatIndex);
    this.cameraLookTarget.set(origin.x, 0, origin.z + this.cameraBaseLookZ);
    this.syncCameraFromLookTarget();
    if (this.loopPaused) this.renderSingleFrame();
  };
  private readonly boundOnContextRestored = () => {
    if (this.loopPaused) this.renderSingleFrame();
  };
  private readonly boundFrameLoop = (timestampMs: number) => this.onAnimationFrame(timestampMs);

  constructor(container?: HTMLElement | null, options?: BoardStageEngineOptions) {
    this.qualityTier = options?.qualityTier ?? this.detectDefaultQualityTier();
    this.showBuiltInHudOverlay = options?.showBuiltInHudOverlay ?? true;
    this.interactiveDeployEnabled = options?.interactiveDeployEnabled ?? true;
    this.currentPhase = options?.initialPhase ?? 'strategy';
    this.sceneMode = options?.initialSceneMode ?? 'match';
    this.currentTacticianId = options?.initialTacticianId ?? DEFAULT_TACTICIAN_ID;
    this.shopCameraLayout = options?.initialShopCameraLayout ?? 'bottom_open';
    this.callbacks = options?.callbacks ?? {};

    if (options?.audioBus) {
      this.audioBus = options.audioBus;
    } else {
      this.audioBus = new AudioEventBus();
      this.audioBus.setAdapter(NullAudioAdapter);
    }

    const initialTheme = options?.initialTheme ?? 'orbital_elevator_port';
    const lightPreset = getArenaThemeLightingPreset(initialTheme);
    this.scene.background = new THREE.Color(lightPreset.fogColor);
    this.scene.fog = new THREE.FogExp2(lightPreset.fogColor, lightPreset.fogDensity);

    const initialMetrics = computeMatchCameraMetrics(this.shopCameraLayout, this.viewportAspect);
    this.camera = new THREE.PerspectiveCamera(initialMetrics.fovDeg, this.viewportAspect, 0.5, 180);
    this.cameraPitchRad = initialMetrics.pitchRad;
    this.cameraBaseLookZ = initialMetrics.lookZ;
    this.cameraDistance = initialMetrics.distance;
    this.cameraLookTarget.set(0, 0, this.cameraBaseLookZ);
    this.syncCameraFromLookTarget();

    this.dirKeyLight = new THREE.DirectionalLight(lightPreset.keyColor, lightPreset.keyIntensity);
    this.dirKeyLight.position.set(lightPreset.keyPos[0], lightPreset.keyPos[1], lightPreset.keyPos[2]);
    this.dirRimLight = new THREE.DirectionalLight(lightPreset.rimColor, lightPreset.rimIntensity);
    this.dirRimLight.position.set(lightPreset.rimPos[0], lightPreset.rimPos[1], lightPreset.rimPos[2]);
    this.dirFillLight = new THREE.DirectionalLight(lightPreset.fillColor, lightPreset.fillIntensity);
    this.dirFillLight.position.set(lightPreset.fillPos[0], lightPreset.fillPos[1], lightPreset.fillPos[2]);
    this.hemiFillLight = new THREE.HemisphereLight(
      lightPreset.hemiSkyColor,
      lightPreset.hemiGroundColor,
      lightPreset.hemiIntensity,
    );
    this.scene.add(this.dirKeyLight, this.dirRimLight, this.dirFillLight, this.hemiFillLight);

    this.lightGuidePulseGeo = new THREE.RingGeometry(0.92, 1.0, 64);
    this.lightGuidePulseGeo.rotateX(-Math.PI * 0.5);
    this.lightGuidePulseMat = new THREE.MeshBasicMaterial({
      color: 0xf2c97d,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.lightGuidePulseRing = new THREE.Mesh(this.lightGuidePulseGeo, this.lightGuidePulseMat);
    this.lightGuidePulseRing.position.set(0, 0.032, 0);
    this.lightGuidePulseRing.visible = false;

    this.itemDropRingGeo = new THREE.RingGeometry(0.54, 0.72, 48);
    this.itemDropRingGeo.rotateX(-Math.PI * 0.5);
    this.itemDropRingMat = new THREE.MeshBasicMaterial({
      color: 0xf7cf78,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.itemDropRingMesh = new THREE.Mesh(this.itemDropRingGeo, this.itemDropRingMat);
    this.itemDropRingMesh.position.set(0, 0.048, 0);
    this.itemDropRingMesh.visible = false;

    this.materials = new PbrMaterialLibrary();
    this.materials.setUnitOutlineStrength(OUTLINE_LEVEL_STRENGTH[this.graphicsSettings.outlineLevel]);
    this.materials.setUnitOutlinePixels(OUTLINE_LEVEL_PIXELS[this.graphicsSettings.outlineLevel]);
    this.arena = new ArenaStageAssembly(this.materials, initialTheme);
    this.lobbyStage = new LobbyStageAssembly(this.materials, this.currentTacticianId);
    this.lobbyStage.setMode(this.sceneMode, true);
    this.lobbyStage.setTheme(initialTheme);
    this.lobbyStage.applyQualityPreset(this.graphicsSettings.qualityPreset);
    this.unitFactory = new UnitMeshFactory(this.materials);
    this.vfx = new StageVfxManager(this.materials, this.tweenGroup);
    this.vfx.setPositionResolver((id) => {
      const rig = this.unitRigs.get(id);
      if (!rig || !rig.root.visible) return null;
      return {
        x: rig.root.position.x,
        y: rig.root.position.y,
        z: rig.root.position.z,
      };
    });

    this.matchTacticianRig = this.getOrCreateMatchTacticianRig(this.currentTacticianId);
    this.matchTacticianRig.root.visible = true;

    this.scene.add(
      this.arena.root,
      this.unitFactory.groundBatchGroup,
      this.unitsGroup,
      this.vfx.root,
      this.lightGuidePulseRing,
      this.itemDropRingMesh,
    );

    if (container) {
      this.mount(container);
    }
  }

  private detectDefaultQualityTier(): StageQualityTier {
    if (typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) {
      return 'balanced';
    }
    return 'high';
  }

  private computeEffectiveDpr(): number {
    const raw = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const presetCap = QUALITY_MAX_PIXEL_RATIO[this.graphicsSettings.qualityPreset];
    const hwCap = this.qualityTier === 'balanced' ? 1.5 : 2.0;
    const mobileCap =
      this.graphicsSettings.qualityPreset === 'cinema' && isCoarsePointerDevice()
        ? MOBILE_CINEMA_MAX_PIXEL_RATIO
        : Number.POSITIVE_INFINITY;
    return Math.min(raw, presetCap, hwCap, mobileCap);
  }

  public applyGraphicsSettings(next: GraphicsSettings): void {
    this.graphicsSettings = next;
    this.materials.setUnitOutlineStrength(OUTLINE_LEVEL_STRENGTH[next.outlineLevel]);
    this.materials.setUnitOutlinePixels(OUTLINE_LEVEL_PIXELS[next.outlineLevel]);
    this.lobbyStage.applyQualityPreset(next.qualityPreset);
    if (this.selectiveBloom) {
      this.selectiveBloom.intensity = next.bloomEnabled ? BASE_BLOOM_INTENSITY : 0;
    }
    if (this.renderer) {
      this.renderer.setPixelRatio(this.computeEffectiveDpr());
      this.handleResize();
    }
  }

  private getActiveScene(): THREE.Scene {
    return this.sceneMode === 'match' ? this.scene : this.lobbyStage.scene;
  }

  private getActiveCamera(): THREE.PerspectiveCamera {
    return this.sceneMode === 'match' ? this.camera : this.lobbyStage.camera;
  }

  private syncComposerSceneAndBloom(): void {
    if (!this.composer || !this.selectiveBloom) return;
    const activeScene = this.getActiveScene();
    const activeCamera = this.getActiveCamera();
    this.composer.setMainScene(activeScene);
    this.composer.setMainCamera(activeCamera);

    this.selectiveBloom.selection.clear();
    if (this.sceneMode === 'match') {
      for (const obj of this.arena.getActiveBloomTargets()) this.selectiveBloom.selection.add(obj);
      for (const obj of this.vfx.getActiveBloomTargets()) this.selectiveBloom.selection.add(obj);
      for (const obj of this.matchTacticianRig.bloomTargets) this.selectiveBloom.selection.add(obj);
      this.selectiveBloom.selection.add(this.lightGuidePulseRing);
      this.selectiveBloom.selection.add(this.itemDropRingMesh);
      for (const rig of this.unitRigs.values()) {
        if (rig.manaRatio >= 0.85) this.selectiveBloom.selection.add(rig.weaponGlowMesh);
      }
    } else {
      for (const obj of this.lobbyStage.getActiveBloomTargets()) {
        this.selectiveBloom.selection.add(obj);
      }
    }
  }

  public mount(container: HTMLElement): void {
    if (this.disposed) return;
    this.container = container;
    if (getComputedStyle(container).position === 'static') {
      container.style.position = 'relative';
    }

    try {
      const renderer = new THREE.WebGLRenderer({
        powerPreference: 'high-performance',
        antialias: false,
        stencil: false,
        depth: true,
      });
      renderer.info.autoReset = false;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = this.sceneMode === 'subpage' ? SUBPAGE_EXPOSURE : BASE_EXPOSURE;
      renderer.shadowMap.enabled = false;

      renderer.domElement.style.position = 'absolute';
      renderer.domElement.style.inset = '0';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.touchAction = 'none';
      renderer.domElement.addEventListener('webglcontextrestored', this.boundOnContextRestored);

      container.appendChild(renderer.domElement);
      this.renderer = renderer;
      this.webglAvailable = true;
      attachPortraitBakerRenderer(renderer);

      const env = buildProceduralStudioEnvMap(renderer);
      this.envRenderTarget = env.renderTarget;
      this.scene.environment = env.envTexture;
      this.scene.environmentIntensity = getArenaThemeLightingPreset(this.arena.getTheme()).envIntensity;
      this.lobbyStage.scene.environment = env.envTexture;
      this.lobbyStage.scene.environmentIntensity = 0.78;

      const composer = new EffectComposer(renderer, {
        frameBufferType: THREE.HalfFloatType,
        multisampling: 0,
      });
      const activeScene = this.getActiveScene();
      const activeCamera = this.getActiveCamera();
      const renderPass = new RenderPass(activeScene, activeCamera);
      const selectiveBloom = new SelectiveBloomEffect(activeScene, activeCamera, {
        blendFunction: BlendFunction.ADD,
        luminanceThreshold: 0.90,
        luminanceSmoothing: 0.28,
        mipmapBlur: true,
        intensity: this.graphicsSettings.bloomEnabled ? BASE_BLOOM_INTENSITY : 0,
        radius: 0.50,
      });
      selectiveBloom.ignoreBackground = true;

      const smaaEffect = new SMAAEffect({
        preset: this.qualityTier === 'high' ? SMAAPreset.HIGH : SMAAPreset.MEDIUM,
      });
      const compoundPass = new EffectPass(activeCamera, selectiveBloom, smaaEffect);

      composer.addPass(renderPass);
      composer.addPass(compoundPass);
      this.composer = composer;
      this.selectiveBloom = selectiveBloom;
      this.syncComposerSceneAndBloom();
    } catch {
      this.renderer = null;
      this.composer = null;
      this.selectiveBloom = null;
      this.webglAvailable = false;
    }

    this.hudOverlay = new StageHudOverlayProjector(
      container,
      this.showBuiltInHudOverlay && this.sceneMode === 'match',
    );

    const eventSurface = this.renderer?.domElement ?? container;
    if (eventSurface instanceof HTMLElement) {
      eventSurface.style.touchAction = 'none';
    }
    eventSurface.addEventListener('pointerdown', this.boundOnPointerDown);
    eventSurface.addEventListener('contextmenu', this.boundOnContextMenu);
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', this.boundOnPointerMove);
      window.addEventListener('pointerup', this.boundOnPointerUp);
      window.addEventListener('pointercancel', this.boundOnPointerCancel);
      window.addEventListener('resize', this.boundOnWindowResize);
      this.motionPreference?.addEventListener('change', this.boundOnMotionPreferenceChange);
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }

    this.handleResize();
    this.setPhase(this.currentPhase);
    if (this.webglAvailable && this.sceneMode === 'match' && !this.learningOverlayActive) {
      this.playBootDiveTransition();
    }
    if (!this.learningOverlayActive) {
      this.resumeLoop();
    }
  }

  public getRenderer(): THREE.WebGLRenderer | null {
    return this.renderer;
  }

  public setSceneMode(mode: StageSceneMode): void {
    const prevMode = this.sceneMode;
    if (prevMode === mode) return;
    this.sceneMode = mode;

    if (mode !== 'match') {
      this.cancelActiveInteraction();
      this.lobbyStage.setMode(mode, this.motionPreference?.matches ?? false);
      if (this.learningOverlayActive) {
        this.learningOverlayActive = false;
        this.resumeLoop();
      }
    } else {
      this.arena.triggerConduitSweep();
      if (this.webglAvailable && prevMode !== 'match') {
        this.bootDivePlayed = false;
        this.playBootDiveTransition();
      }
    }

    this.hudOverlay?.setEnabled(this.showBuiltInHudOverlay && mode === 'match');
    if (this.renderer && !this.activeIntroTween) {
      this.renderer.toneMappingExposure = mode === 'subpage' ? SUBPAGE_EXPOSURE : BASE_EXPOSURE;
    }
    this.syncComposerSceneAndBloom();
    if (this.loopPaused) {
      this.renderSingleFrame();
    }
  }

  public getSceneMode(): StageSceneMode {
    return this.sceneMode;
  }

  public skipSplashIntro(): void {
    this.lobbyStage.skipSplashIntro();
  }

  private getOrCreateMatchTacticianRig(tacticianId: TacticianId): TacticianRig {
    const cached = this.matchTacticianRigs.get(tacticianId);
    if (cached) return cached;
    const rig = createTacticianRig(tacticianId, this.materials);
    rig.root.scale.setScalar(0.86);
    rig.root.position.set(
      this.matchTacticianPosSpring.x.value,
      this.matchTacticianPosSpring.y.value,
      this.matchTacticianPosSpring.z.value,
    );
    rig.root.rotation.y = Math.PI * 0.28;
    rig.root.visible = false;
    this.scene.add(rig.root);
    this.matchTacticianRigs.set(tacticianId, rig);
    return rig;
  }

  public setTactician(tacticianId: TacticianId): void {
    if (this.currentTacticianId === tacticianId) return;
    this.currentTacticianId = tacticianId;
    this.lobbyStage.setTactician(tacticianId);

    const prevYaw = this.matchTacticianRig.root.rotation.y;
    this.matchTacticianRig.root.visible = false;
    const nextRig = this.getOrCreateMatchTacticianRig(tacticianId);
    nextRig.root.position.set(
      this.matchTacticianPosSpring.x.value,
      this.matchTacticianPosSpring.y.value,
      this.matchTacticianPosSpring.z.value,
    );
    nextRig.root.rotation.y = prevYaw;
    nextRig.root.visible = true;
    this.matchTacticianRig = nextRig;
    this.syncComposerSceneAndBloom();
    if (this.loopPaused) this.renderSingleFrame();
  }

  public getTacticianId(): TacticianId {
    return this.currentTacticianId;
  }

  public triggerTacticianEmote(kind: TacticianEmoteKind): number {
    if (this.sceneMode === 'match') {
      return this.matchTacticianRig.triggerEmote(kind);
    }
    return this.lobbyStage.triggerTacticianEmote(kind);
  }

  public setShopCameraLayout(layout: ShopCameraLayout, instant = false): void {
    const changed = this.shopCameraLayout !== layout;
    this.shopCameraLayout = layout;
    const target = computeMatchCameraMetrics(layout, this.viewportAspect);

    if (this.activeLayoutTween) {
      this.activeLayoutTween.stop();
      this.tweenGroup.remove(this.activeLayoutTween);
      this.activeLayoutTween = null;
    }

    if (Math.abs(this.camera.fov - target.fovDeg) > 0.01) {
      this.camera.fov = target.fovDeg;
      this.camera.updateProjectionMatrix();
    }

    const origin = getSeatWorldOrigin(this.activeSeatIndex);
    if (instant || !changed || this.motionPreference?.matches || this.loopPaused) {
      this.cameraPitchRad = target.pitchRad;
      this.cameraBaseLookZ = target.lookZ;
      this.cameraDistance = target.distance;
      this.cameraLookTarget.set(origin.x, 0, origin.z + this.cameraBaseLookZ);
      this.syncCameraFromLookTarget();
      if (this.loopPaused) this.renderSingleFrame();
      return;
    }

    const proxy = {
      pitch: this.cameraPitchRad,
      lookZ: this.cameraBaseLookZ,
      dist: this.cameraDistance,
    };
    const tw = new Tween(proxy)
      .to(
        { pitch: target.pitchRad, lookZ: target.lookZ, dist: target.distance },
        CAMERA_LAYOUT_TRANSITION_MS,
      )
      .easing(Easing.Cubic.Out)
      .onUpdate(({ pitch, lookZ, dist }) => {
        this.cameraPitchRad = pitch;
        this.cameraBaseLookZ = lookZ;
        this.cameraDistance = dist;
        const curOrigin = getSeatWorldOrigin(this.activeSeatIndex);
        this.cameraLookTarget.set(curOrigin.x, 0, curOrigin.z + lookZ);
        this.syncCameraFromLookTarget();
      })
      .onComplete(() => {
        this.cameraPitchRad = target.pitchRad;
        this.cameraBaseLookZ = target.lookZ;
        this.cameraDistance = target.distance;
        this.activeLayoutTween = null;
        this.syncCameraFromLookTarget();
      });

    this.activeLayoutTween = tw;
    this.tweenGroup.add(tw);
    tw.start(this.clockMs);
  }

  public getShopCameraLayout(): ShopCameraLayout {
    return this.shopCameraLayout;
  }

  public getLobbyStage(): LobbyStageAssembly {
    return this.lobbyStage;
  }

  private playBootDiveTransition(): void {
    if (this.bootDivePlayed || this.motionPreference?.matches) return;
    this.bootDivePlayed = true;
    if (this.activeIntroTween) {
      this.activeIntroTween.stop();
      this.tweenGroup.remove(this.activeIntroTween);
      this.activeIntroTween = null;
    }

    const startPitchOffset = THREE.MathUtils.degToRad(-12);
    const startDistOffset = 8.4;
    const startLookZOffset = -0.55;

    this.introDistanceOffset = startDistOffset;
    this.introPitchOffsetRad = startPitchOffset;
    this.introLookZOffset = startLookZOffset;
    if (this.renderer) this.renderer.toneMappingExposure = 0.9;
    if (this.selectiveBloom) this.selectiveBloom.intensity = this.graphicsSettings.bloomEnabled ? BASE_BLOOM_INTENSITY * 0.78 : 0;
    this.arena.triggerConduitSweep();
    this.syncCameraFromLookTarget();

    const proxy = {
      dist: startDistOffset,
      pitch: startPitchOffset,
      lookZ: startLookZOffset,
      exposure: 0.9,
      bloom: BASE_BLOOM_INTENSITY * 0.78,
    };

    const tw = new Tween(proxy)
      .to(
        { dist: 0, pitch: 0, lookZ: 0, exposure: BASE_EXPOSURE, bloom: BASE_BLOOM_INTENSITY },
        INTRO_DIVE_DURATION_MS,
      )
      .easing(Easing.Cubic.Out)
      .onUpdate(({ dist, pitch, lookZ, exposure, bloom }) => {
        this.introDistanceOffset = dist;
        this.introPitchOffsetRad = pitch;
        this.introLookZOffset = lookZ;
        if (this.renderer && this.sceneMode === 'match') {
          this.renderer.toneMappingExposure = exposure;
        }
        if (this.selectiveBloom) this.selectiveBloom.intensity = bloom;
        this.syncCameraFromLookTarget();
      })
      .onComplete(() => {
        this.introDistanceOffset = 0;
        this.introPitchOffsetRad = 0;
        this.introLookZOffset = 0;
        if (this.renderer && this.sceneMode === 'match') {
          this.renderer.toneMappingExposure = BASE_EXPOSURE;
        }
        if (this.selectiveBloom) this.selectiveBloom.intensity = BASE_BLOOM_INTENSITY;
        this.activeIntroTween = null;
        this.syncCameraFromLookTarget();
      });

    this.activeIntroTween = tw;
    this.tweenGroup.add(tw);
    tw.start(this.clockMs);
  }

  private applyArenaThemeLighting(theme: ArenaThemeId): void {
    const preset = getArenaThemeLightingPreset(theme);
    this.dirKeyLight.color.setHex(preset.keyColor);
    this.dirKeyLight.intensity = preset.keyIntensity;
    this.dirKeyLight.position.set(preset.keyPos[0], preset.keyPos[1], preset.keyPos[2]);
    this.dirRimLight.color.setHex(preset.rimColor);
    this.dirRimLight.intensity = preset.rimIntensity;
    this.dirRimLight.position.set(preset.rimPos[0], preset.rimPos[1], preset.rimPos[2]);
    this.dirFillLight.color.setHex(preset.fillColor);
    this.dirFillLight.intensity = preset.fillIntensity;
    this.dirFillLight.position.set(preset.fillPos[0], preset.fillPos[1], preset.fillPos[2]);
    this.hemiFillLight.color.setHex(preset.hemiSkyColor);
    this.hemiFillLight.groundColor.setHex(preset.hemiGroundColor);
    this.hemiFillLight.intensity = preset.hemiIntensity;
    this.scene.environmentIntensity = preset.envIntensity;
    this.scene.background = new THREE.Color(preset.fogColor);
    this.scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity);
  }

  private playThemePulseTransition(): void {
    if (!this.webglAvailable || this.loopPaused || this.motionPreference?.matches || this.sceneMode !== 'match') {
      return;
    }

    if (this.activeThemePulseTween) {
      this.activeThemePulseTween.stop();
      this.tweenGroup.remove(this.activeThemePulseTween);
      this.activeThemePulseTween = null;
    }

    const preset = getArenaThemeLightingPreset(this.arena.getTheme());
    const centerOrigin = getSeatWorldOrigin(this.activeSeatIndex);
    this.lightGuidePulseRing.position.set(centerOrigin.x, 0.032, centerOrigin.z);
    this.lightGuidePulseRing.scale.setScalar(0.85);
    this.lightGuidePulseMat.opacity = 0;
    this.lightGuidePulseRing.visible = true;

    const proxy = { progress: 0 };
    const tw = new Tween(proxy)
      .to({ progress: 1 }, THEME_PULSE_DURATION_MS)
      .easing(Easing.Cubic.Out)
      .onUpdate(({ progress }) => {
        const bell = Math.sin(progress * Math.PI);
        const scale = 0.85 + progress * 9.65;
        this.lightGuidePulseRing.scale.setScalar(scale);
        this.lightGuidePulseMat.opacity = bell * 0.36;
        this.dirRimLight.intensity = preset.rimIntensity + bell * 0.22;
        this.dirKeyLight.intensity = preset.keyIntensity + bell * 0.10;
        if (this.renderer && !this.activeIntroTween) {
          this.renderer.toneMappingExposure = BASE_EXPOSURE + bell * 0.04;
        }
        if (this.selectiveBloom && !this.activeIntroTween) {
          this.selectiveBloom.intensity = BASE_BLOOM_INTENSITY + bell * 0.10;
        }
      })
      .onComplete(() => {
        this.lightGuidePulseRing.visible = false;
        this.lightGuidePulseMat.opacity = 0;
        this.dirRimLight.intensity = preset.rimIntensity;
        this.dirKeyLight.intensity = preset.keyIntensity;
        if (this.renderer && !this.activeIntroTween) {
          this.renderer.toneMappingExposure = BASE_EXPOSURE;
        }
        if (this.selectiveBloom && !this.activeIntroTween) {
          this.selectiveBloom.intensity = BASE_BLOOM_INTENSITY;
        }
        this.activeThemePulseTween = null;
      });

    this.activeThemePulseTween = tw;
    this.tweenGroup.add(tw);
    tw.start(this.clockMs);
  }

  private resetVisualTransitions(): void {
    if (this.activeIntroTween) {
      this.activeIntroTween.stop();
      this.tweenGroup.remove(this.activeIntroTween);
      this.activeIntroTween = null;
    }
    if (this.activeThemePulseTween) {
      this.activeThemePulseTween.stop();
      this.tweenGroup.remove(this.activeThemePulseTween);
      this.activeThemePulseTween = null;
    }
    this.introDistanceOffset = 0;
    this.introPitchOffsetRad = 0;
    this.introLookZOffset = 0;
    this.lightGuidePulseRing.visible = false;
    this.lightGuidePulseMat.opacity = 0;
    this.applyArenaThemeLighting(this.arena.getTheme());
    if (this.renderer) {
      this.renderer.toneMappingExposure =
        this.sceneMode === 'subpage' ? SUBPAGE_EXPOSURE : BASE_EXPOSURE;
    }
    if (this.selectiveBloom) this.selectiveBloom.intensity = BASE_BLOOM_INTENSITY;
    this.syncCameraFromLookTarget();
  }

  private syncCameraFromLookTarget(): void {
    const pitch = this.cameraPitchRad + this.introPitchOffsetRad;
    const distance = this.cameraDistance + this.introDistanceOffset;
    const lookX = this.cameraLookTarget.x;
    const lookZ = this.cameraLookTarget.z + this.introLookZOffset;
    const y = Math.sin(pitch) * distance;
    const zOffset = Math.cos(pitch) * distance;
    this.camera.position.set(lookX, y, lookZ + zOffset);
    this.scratchLookAt.set(lookX, 0, lookZ);
    this.camera.lookAt(this.scratchLookAt);
    this.camera.updateMatrixWorld();
  }

  private applyAdaptiveLobbyCamera(): void {
    if (this.viewportAspect >= 1.35) return;
    const narrowT = THREE.MathUtils.clamp((1.35 - this.viewportAspect) / (1.35 - 0.55), 0, 1);
    const targetFov = 33 + narrowT * 8;
    if (Math.abs(this.lobbyStage.camera.fov - targetFov) > 0.01) {
      this.lobbyStage.camera.fov = targetFov;
      this.lobbyStage.camera.updateProjectionMatrix();
    }
  }

  public handleResize(): void {
    const width = Math.max(1, this.container?.clientWidth || 1280);
    const height = Math.max(1, this.container?.clientHeight || 720);
    const aspect = width / height;
    this.materials.setViewportSize(width, height);
    const dpr = this.computeEffectiveDpr();

    this.viewportAspect = aspect;
    this.camera.aspect = aspect;
    const metrics = computeMatchCameraMetrics(this.shopCameraLayout, aspect);
    this.camera.fov = metrics.fovDeg;
    this.cameraDistance = metrics.distance;
    if (!this.activeLayoutTween) {
      this.cameraPitchRad = metrics.pitchRad;
      this.cameraBaseLookZ = metrics.lookZ;
      const origin = getSeatWorldOrigin(this.activeSeatIndex);
      this.cameraLookTarget.set(origin.x, 0, origin.z + this.cameraBaseLookZ);
    }
    this.camera.updateProjectionMatrix();
    this.syncCameraFromLookTarget();

    this.lobbyStage.resize(width, height);
    this.applyAdaptiveLobbyCamera();

    if (this.renderer) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(width, height, false);
    }
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    this.hudOverlay?.resize(width, height, dpr);

    if (this.loopPaused) {
      this.renderSingleFrame();
    }
  }

  private pauseLoop(): void {
    this.loopPaused = true;
    this.renderer?.setAnimationLoop(null);
  }

  private resumeLoop(): void {
    this.loopPaused = false;
    this.lastFrameTimestampMs = 0;
    this.renderer?.setAnimationLoop(this.boundFrameLoop);
  }

  public setLearningOverlayActive(active: boolean): void {
    if (this.learningOverlayActive === active) return;
    this.learningOverlayActive = active;
    this.arena.triggerConduitSweep();
    if (active) {
      this.resetVisualTransitions();
      this.renderSingleFrame();
      this.pauseLoop();
    } else {
      this.resumeLoop();
    }
  }

  public isLearningOverlayActive(): boolean {
    return this.learningOverlayActive;
  }

  public setCallbacks(callbacks: StageInteractionCallbacks): void {
    this.callbacks = callbacks;
  }

  public setArenaTheme(theme: ArenaThemeId): void {
    (this.lobbyStage as { setTheme?: (t: ArenaThemeId) => void }).setTheme?.(theme);
    if (this.arena.getTheme() === theme) {
      if (this.loopPaused) this.renderSingleFrame();
      return;
    }
    this.arena.setTheme(theme);
    this.applyArenaThemeLighting(theme);
    this.syncComposerSceneAndBloom();
    this.playThemePulseTransition();
    if (this.loopPaused) this.renderSingleFrame();
  }

  public getArenaTheme(): ArenaThemeId {
    return this.arena.getTheme();
  }

  public setPhase(phase: MatchPhaseKind): void {
    const changed = this.currentPhase !== phase;
    this.currentPhase = phase;
    if (phase !== 'battle') {
      this.battleFrameActive = false;
      this.vfx.clearCombatVfx();
      this.unitMotionChoreos.clear();
      this.unitMoveTrackers.clear();
    }
    this.arena.setBattleGridDimmed(phase === 'battle');
    if (changed) {
      this.arena.triggerConduitSweep();
      this.audioBus.emit('onPhaseChange', { phase, roundIndex: 0 });
    }
    if (!this.isControllablePhase(phase)) {
      this.cancelActiveInteraction();
    }
    if (phase === 'battle') {
      this.tacticianOrbQueue.length = 0;
      this.tacticianMoveTarget = { x: MATCH_TACTICIAN_HOME.x, z: MATCH_TACTICIAN_HOME.z };
      this.collectAllLootOrbs();
    }
    if (phase === 'learning') {
      this.setLearningOverlayActive(true);
    } else if (this.learningOverlayActive) {
      this.setLearningOverlayActive(false);
    }
  }

  public scoutSeat(seatIndex: number): void {
    const normalized = ((Math.floor(seatIndex) % 8) + 8) % 8;
    if (normalized === this.activeSeatIndex) return;
    this.battleFrameActive = false;
    this.activeSeatIndex = normalized;
    const origin = getSeatWorldOrigin(normalized);
    this.arena.triggerConduitSweep();

    if (this.activeCameraTween) {
      this.activeCameraTween.stop();
      this.tweenGroup.remove(this.activeCameraTween);
      this.activeCameraTween = null;
    }

    if (this.motionPreference?.matches || this.loopPaused) {
      this.cameraLookTarget.set(origin.x, 0, origin.z + this.cameraBaseLookZ);
      this.syncCameraFromLookTarget();
      if (this.loopPaused) this.renderSingleFrame();
      return;
    }

    const proxy = { x: this.cameraLookTarget.x, z: this.cameraLookTarget.z };
    const tw = new Tween(proxy)
      .to({ x: origin.x, z: origin.z + this.cameraBaseLookZ }, 300)
      .easing(Easing.Cubic.Out)
      .onUpdate(({ x, z }) => {
        this.cameraLookTarget.set(x, 0, z);
        this.syncCameraFromLookTarget();
      })
      .onComplete(() => {
        this.activeCameraTween = null;
      });
    this.activeCameraTween = tw;
    this.tweenGroup.add(tw);
    tw.start(this.clockMs);
  }

  public returnHome(): void {
    this.scoutSeat(0);
  }

  public getActiveSeatIndex(): number {
    return this.activeSeatIndex;
  }

  public setGoldAndCharge(integerGold: number): void {
    this.arena.setIntegerGold(integerGold);
  }

  public setCryoPodEnabled(enabled: boolean): void {
    this.arena.setCryoPodEnabled(enabled);
  }

  private resolvePlacementWorldXZ(
    placement: StageUnitPlacement,
    seatIndex = 0,
  ): { x: number; z: number; boardRow: number | null } {
    const seatOrigin = getSeatWorldOrigin(seatIndex);
    if (placement.zone === 'bench') {
      const local = benchSlotToStageXZ(placement.slot);
      return { x: seatOrigin.x + local.x, z: seatOrigin.z + local.z, boardRow: null };
    }
    const boardRow =
      placement.coordSpace === 'deploy4x7'
        ? deployRowToBoardRow(placement.row)
        : placement.row;
    const local = hexToStageXZ(boardRow, placement.col);
    return { x: seatOrigin.x + local.x, z: seatOrigin.z + local.z, boardRow };
  }

  public syncUnits(units: readonly StageUnitState[]): void {
    const incomingIds = new Set(units.map((u) => u.instanceId));
    const occupiedBenchSlots = new Set<number>();

    for (const [id, rig] of this.unitRigs.entries()) {
      if (!incomingIds.has(id)) {
        if (this.currentPhase === 'battle' && this.battleFrameActive) {
          const prevState = this.unitStates.get(id);
          if (prevState && prevState.location.zone === 'board' && (prevState.seatIndex ?? 0) === this.activeSeatIndex) {
            this.audioBus.emit('onUnitDeath', { instanceId: id });
          }
        }
        if (this.itemDropTargetUnitId === id) {
          this.itemDropTargetUnitId = null;
          this.itemDropRingMesh.visible = false;
        }
        this.selectiveBloom?.selection.delete(rig.weaponGlowMesh);
        this.unitsGroup.remove(rig.root);
        rig.dispose();
        this.unitRigs.delete(id);
        this.unitStates.delete(id);
        this.unitMotionChoreos.delete(id);
        this.unitMoveTrackers.delete(id);
      }
    }

    for (const u of units) {
      this.unitStates.set(u.instanceId, u);
      if (u.location.zone === 'bench' && (u.seatIndex ?? 0) === 0) {
        occupiedBenchSlots.add(u.location.slot);
      }

      const resolved = u.worldOverride
        ? { x: u.worldOverride.x, z: u.worldOverride.z }
        : this.resolvePlacementWorldXZ(u.location, u.seatIndex ?? 0);
      const targetY = u.worldOverride?.y ?? 0;

      let rig = this.unitRigs.get(u.instanceId);
      if (!rig) {
        rig = this.unitFactory.createUnitRig(u.instanceId, u.unitId, u.star, u.allegiance);
        rig.posSpring.snap(resolved.x, targetY, resolved.z);
        rig.root.position.set(resolved.x, targetY, resolved.z);
        this.unitsGroup.add(rig.root);
        this.unitRigs.set(u.instanceId, rig);
      } else {
        if (rig.star !== u.star) {
          rig.applyStarTier(u.star);
          if (this.itemDropTargetUnitId === u.instanceId) {
            rig.scaleSpring.setTarget(rig.scaleSpring.target * 1.12);
          }
        }
        if (rig.allegiance !== u.allegiance) rig.applyAllegiance(u.allegiance);
        if (this.draggingInstanceId !== u.instanceId) {
          rig.posSpring.setTarget(resolved.x, targetY, resolved.z);
        }
      }

      if (typeof u.facingRad === 'number') {
        rig.root.rotation.y = u.facingRad;
      } else if (u.allegiance === 'ally' && this.currentPhase !== 'battle') {
        rig.root.rotation.y = 0;
      } else if (u.allegiance === 'enemy' && this.currentPhase !== 'battle') {
        rig.root.rotation.y = 0;
      }

      const manaRatio = u.maxMana > 0 ? u.mana / u.maxMana : 0;
      const shouldBloomWeapon = rig.setManaRatio(manaRatio);
      if (this.selectiveBloom && this.sceneMode === 'match') {
        if (shouldBloomWeapon) this.selectiveBloom.selection.add(rig.weaponGlowMesh);
        else this.selectiveBloom.selection.delete(rig.weaponGlowMesh);
      }
    }

    this.arena.setBenchOccupancy(occupiedBenchSlots);
    this.unitFactory.syncGroundBatches(this.unitRigs.values());
    if (this.currentPhase === 'battle') {
      this.battleFrameActive = true;
    }
  }

  public syncLootOrbs(orbs: readonly StageLootOrbState[]): void {
    const { addedBloom, removedBloom } = this.vfx.syncLootOrbs(orbs);
    if (addedBloom.length > 0 && this.sceneMode === 'match') {
      this.audioBus.emit('onLootOrb', { action: 'drop' });
    }
    if (this.selectiveBloom) {
      for (const m of removedBloom) this.selectiveBloom.selection.delete(m);
      if (this.sceneMode === 'match') {
        for (const m of addedBloom) this.selectiveBloom.selection.add(m);
      }
    }
    for (let i = this.tacticianOrbQueue.length - 1; i >= 0; i -= 1) {
      if (!this.vfx.getLootOrbTargetPos(this.tacticianOrbQueue[i]!)) {
        this.tacticianOrbQueue.splice(i, 1);
      }
    }
  }

  public getTacticianWorldPos(): { x: number; y: number; z: number } {
    return {
      x: this.matchTacticianRig.root.position.x,
      y: this.matchTacticianRig.root.position.y,
      z: this.matchTacticianRig.root.position.z,
    };
  }

  public getLootOrbWorldPos(orbId: string): { x: number; z: number } | null {
    return this.vfx.getLootOrbWorldPos(orbId);
  }

  public getActiveGoldFloatCount(): number {
    return this.hudOverlay?.getActiveGoldFloatCount() ?? 0;
  }

  private getTacticianChestPos(): { x: number; y: number; z: number } {
    return {
      x: this.matchTacticianRig.root.position.x,
      y: this.matchTacticianRig.root.position.y + 0.56,
      z: this.matchTacticianRig.root.position.z,
    };
  }

  public moveTacticianTo(worldX: number, worldZ: number): void {
    const clampedX = Math.max(-TACTICIAN_DECK_X_LIMIT, Math.min(TACTICIAN_DECK_X_LIMIT, worldX));
    const clampedZ = Math.max(TACTICIAN_DECK_Z_MIN, Math.min(TACTICIAN_DECK_Z_MAX, worldZ));
    this.tacticianOrbQueue.length = 0;
    this.tacticianMoveTarget = { x: clampedX, z: clampedZ };
  }

  public enqueueLootOrbPickup(orbId: string): boolean {
    const target = this.vfx.getLootOrbTargetPos(orbId);
    if (!target) return false;
    this.tacticianMoveTarget = null;
    if (!this.tacticianOrbQueue.includes(orbId)) {
      this.tacticianOrbQueue.push(orbId);
    }
    this.vfx.spawnGroundClickRipple(target.x, target.z, true);
    return true;
  }

  public collectLootOrb(orbId: string): boolean {
    return this.enqueueLootOrbPickup(orbId);
  }

  private handleLootOrbBurst(
    orbId: string,
    goldAmount: number,
    burstPos: { readonly x: number; readonly y: number; readonly z: number },
    removedBloomMesh?: THREE.Object3D,
  ): void {
    if (removedBloomMesh) {
      this.selectiveBloom?.selection.delete(removedBloomMesh);
    }
    this.hudOverlay?.spawnGoldFloat(
      { x: burstPos.x, y: burstPos.y + 0.36, z: burstPos.z },
      goldAmount,
    );
    this.matchTacticianRig.triggerEmote('collect_orb');
    this.audioBus.emit('onLootOrb', { action: 'collect', gold: goldAmount });
    this.callbacks.onCollectLootOrb?.(orbId, goldAmount);
  }

  private triggerOrbMagnetCollect(orbId: string): boolean {
    return this.vfx.magnetCollectLootOrb(
      orbId,
      () => this.getTacticianChestPos(),
      0.14,
      (id, gold, burstPos, removedBloom) => {
        this.handleLootOrbBurst(id, gold, burstPos, removedBloom);
      },
      0,
    );
  }

  public collectAllLootOrbs(): void {
    this.tacticianOrbQueue.length = 0;
    const count = this.vfx.collectAllLootOrbs(
      () => this.getTacticianChestPos(),
      (id, gold, burstPos, removedBloom) => {
        this.handleLootOrbBurst(id, gold, burstPos, removedBloom);
      },
    );
    if (count > 0) {
      this.matchTacticianRig.triggerEmote('collect_orb');
    }
  }

  public playStarUpConvergence(instanceId: string, newStar: 2 | 3): void {
    const rig = this.unitRigs.get(instanceId);
    const state = this.unitStates.get(instanceId);
    const targetXZ = rig
      ? { x: rig.root.position.x, z: rig.root.position.z }
      : { x: 0, z: 0 };

    if (state) {
      this.audioBus.emit('onUnitStarUp', { unitId: state.unitId, newStar });
    }

    this.vfx.playStarUpConvergence(targetXZ, newStar, () => {
      rig?.applyStarTier(newStar);
      if (state) {
        this.unitStates.set(instanceId, { ...state, star: newStar as UnitStar });
      }
      this.matchTacticianRig.triggerEmote('cheer');
    });
  }

  public triggerUnitHit(instanceId: string, dirX = 0, dirZ = 1): void {
    this.unitRigs.get(instanceId)?.triggerHit(dirX, dirZ);
  }

  public playUnitAttack(
    instanceId: string,
    targetInstanceIdOrPos?: string | { x: number; y?: number; z: number },
    _projectileKind?: DamageFloatKind,
  ): void {
    const attacker = this.unitRigs.get(instanceId);
    if (!attacker) return;
    const choreo = getUnitChoreography(attacker.unitId);
    const targetPos = this.resolveTargetWorldPos(targetInstanceIdOrPos);
    attacker.playAction('attack', targetPos ?? undefined);
    this.audioBus.emit('onUnitAttack', {
      unitId: attacker.unitId,
      attackerInstanceId: instanceId,
      range: attacker.unitDef.stats.range,
    });

    const ax = attacker.root.position.x;
    const ay = attacker.root.position.y;
    const az = attacker.root.position.z;
    const yaw = targetPos
      ? Math.atan2(targetPos.x - ax, targetPos.z - az)
      : attacker.root.rotation.y;
    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    const resolvedTo = targetPos ?? {
      x: ax + dirX * Math.max(1.15, attacker.unitDef.stats.range * 1.1),
      y: ay + 0.72,
      z: az + dirZ * Math.max(1.15, attacker.unitDef.stats.range * 1.1),
    };

    const kick = choreo.attackRecoil;
    attacker.recoilX.impulse(dirX * kick * 4.2);
    attacker.recoilZ.impulse(dirZ * kick * 4.2);
    if (Math.abs(kick) >= 0.14 && !this.unitMotionChoreos.has(instanceId)) {
      const distToTarget = Math.hypot(resolvedTo.x - ax, resolvedTo.z - az);
      const stepDist = kick > 0 ? Math.min(distToTarget * 0.42, kick * 1.35) : kick * 0.85;
      this.unitMotionChoreos.set(instanceId, {
        mode: 'lunge',
        ageSec: 0,
        durationSec: kick > 0 ? 0.28 : 0.2,
        w0x: dirX * stepDist,
        w0z: dirZ * stepDist,
        w1x: 0,
        w1z: 0,
        w2x: 0,
        w2z: 0,
        waypointCount: 1,
        peakY: kick > 0 ? 0.14 : 0.03,
        colorHex: choreo.primaryHex,
        ghostCadenceSec: 0,
        ghostAccumSec: 0,
        baseYaw: yaw,
      });
    }

    const muzzlePos = {
      x: ax + dirX * 0.28,
      y: ay + choreo.attackMuzzleY,
      z: az + dirZ * 0.28,
    };
    this.vfx.spawnBasicAttackVfx(choreo, muzzlePos, resolvedTo, yaw);
  }

  public playUnitSkillCast(
    instanceId: string,
    targetInstanceIdOrPos?: string | { x: number; y?: number; z: number },
    context?: StageSkillCastContext,
  ): void {
    const caster = this.unitRigs.get(instanceId);
    if (!caster) return;
    const choreo = getUnitChoreography(caster.unitId);
    const primaryTargetId = typeof targetInstanceIdOrPos === 'string' ? targetInstanceIdOrPos : undefined;
    const targetPos = this.resolveTargetWorldPos(targetInstanceIdOrPos);
    caster.playAction('cast', targetPos ?? undefined);
    this.audioBus.emit('onSkillCast', { unitId: caster.unitId, casterInstanceId: instanceId });

    const ax = caster.root.position.x;
    const ay = caster.root.position.y;
    const az = caster.root.position.z;
    const resolvedTargets = this.resolveSkillTargets(instanceId, caster, primaryTargetId, context);
    const primaryTarget =
      targetPos ??
      resolvedTargets.enemies[0] ?? {
        x: ax + Math.sin(caster.root.rotation.y) * 2.2,
        y: ay + 0.72,
        z: az + Math.cos(caster.root.rotation.y) * 2.2,
      };
    const yaw = Math.atan2(primaryTarget.x - ax, primaryTarget.z - az);

    this.triggerSkillBoardChoreo(instanceId, choreo, ax, az, primaryTarget, yaw, resolvedTargets);
    this.vfx.spawnSkillChoreoVfx(
      choreo,
      instanceId,
      { x: ax, y: ay + Math.max(0.76, choreo.attackMuzzleY), z: az },
      primaryTarget,
      yaw,
      resolvedTargets,
    );
  }

  private resolveTargetRefWithId(id: string): ResolvedWorldTarget | null {
    const rig = this.unitRigs.get(id);
    if (!rig || !rig.root.visible) return null;
    return {
      id,
      x: rig.root.position.x,
      y: rig.root.position.y + 0.72,
      z: rig.root.position.z,
    };
  }

  private resolveSkillTargets(
    casterId: string,
    caster: UnitActorRig,
    primaryTargetId: string | undefined,
    context?: StageSkillCastContext,
  ): ResolvedSkillTargets {
    const cx = caster.root.position.x;
    const cz = caster.root.position.z;

    const mapIds = (ids?: readonly string[]): ResolvedWorldTarget[] => {
      if (!ids || ids.length === 0) return [];
      const out: ResolvedWorldTarget[] = [];
      for (const id of ids) {
        const t = this.resolveTargetRefWithId(id);
        if (t) out.push(t);
      }
      return out;
    };

    let enemies = mapIds(context?.enemyIds);
    let lowestHpAllies = mapIds(context?.lowestHpAllyIds);
    let nearestAllies = mapIds(context?.nearestAllyIds);
    let frontlineAllies = mapIds(context?.frontlineAllyIds);
    let farthestEnemy = context?.farthestEnemyId
      ? (this.resolveTargetRefWithId(context.farthestEnemyId) ?? undefined)
      : undefined;

    if (
      enemies.length === 0 ||
      lowestHpAllies.length === 0 ||
      nearestAllies.length === 0 ||
      frontlineAllies.length === 0 ||
      !farthestEnemy
    ) {
      const boardEnemies: { target: ResolvedWorldTarget; dist: number }[] = [];
      const boardAllies: { target: ResolvedWorldTarget; dist: number; hpRatio: number; isFront: boolean }[] = [];
      for (const [id, rig] of this.unitRigs.entries()) {
        if (!rig.root.visible) continue;
        const st = this.unitStates.get(id);
        if (st && st.location.zone !== 'board') continue;
        const d = Math.hypot(rig.root.position.x - cx, rig.root.position.z - cz);
        const item: ResolvedWorldTarget = {
          id,
          x: rig.root.position.x,
          y: rig.root.position.y + 0.72,
          z: rig.root.position.z,
        };
        if (rig.allegiance !== caster.allegiance) {
          boardEnemies.push({ target: item, dist: d });
        } else {
          const hpRatio = st && st.maxHp > 0 ? st.hp / st.maxHp : 1;
          const row = st && st.location.zone === 'board' ? st.location.row : 4;
          const isFront = st?.allegiance === 'enemy' ? row >= 2 : row <= 5;
          boardAllies.push({ target: item, dist: d, hpRatio, isFront });
        }
      }
      boardEnemies.sort((a, b) => a.dist - b.dist);
      if (enemies.length === 0) {
        enemies = boardEnemies.map((e) => e.target);
      }
      if (!farthestEnemy && boardEnemies.length > 0) {
        farthestEnemy = boardEnemies[boardEnemies.length - 1]!.target;
      }
      if (lowestHpAllies.length === 0) {
        lowestHpAllies = [...boardAllies]
          .sort((a, b) => a.hpRatio - b.hpRatio)
          .map((a) => a.target);
      }
      if (nearestAllies.length === 0) {
        const others = boardAllies.filter((a) => a.target.id !== casterId);
        const pool = others.length > 0 ? others : boardAllies;
        nearestAllies = [...pool].sort((a, b) => a.dist - b.dist).map((a) => a.target);
      }
      if (frontlineAllies.length === 0) {
        const front = boardAllies.filter((a) => a.isFront);
        frontlineAllies = (front.length > 0 ? front : boardAllies).map((a) => a.target);
      }
    }

    const casterState = this.unitStates.get(casterId);
    let isFrontRow = context?.isFrontRow;
    if (typeof isFrontRow !== 'boolean') {
      if (casterState && casterState.location.zone === 'board') {
        const r =
          casterState.location.coordSpace === 'deploy4x7'
            ? deployRowToBoardRow(casterState.location.row)
            : casterState.location.row;
        isFrontRow = caster.allegiance === 'ally' ? r <= 5 : r >= 2;
      } else {
        isFrontRow = true;
      }
    }

    return {
      primaryTargetId,
      enemies,
      farthestEnemy,
      lowestHpAllies,
      nearestAllies,
      frontlineAllies,
      isFrontRow,
    };
  }

  private triggerSkillBoardChoreo(
    instanceId: string,
    choreo: UnitChoreographySpec,
    cx: number,
    cz: number,
    target: { readonly x: number; readonly z: number },
    yaw: number,
    resolved: ResolvedSkillTargets,
  ): void {
    const dx = target.x - cx;
    const dz = target.z - cz;
    const dist = Math.hypot(dx, dz) || 1;
    const dirX = dx / dist;
    const dirZ = dz / dist;
    const perpX = -dirZ;
    const perpZ = dirX;

    switch (choreo.skillKind) {
      case 'flank_prism_dash':
      case 'wingblade_flank_cleave':
      case 'corona_flank_burst':
      case 'chrono_flank_vamp': {
        const reach = Math.min(dist + 0.35, 3.2);
        const side = choreo.skillKind === 'wingblade_flank_cleave' ? -0.95 : 0.95;
        this.unitMotionChoreos.set(instanceId, {
          mode: 'flank_arc',
          ageSec: 0,
          durationSec: 0.56,
          w0x: dirX * reach * 0.55 + perpX * side * 1.15,
          w0z: dirZ * reach * 0.55 + perpZ * side * 1.15,
          w1x: dirX * Math.max(0.45, dist - 0.55) + perpX * side * 0.65,
          w1z: dirZ * Math.max(0.45, dist - 0.55) + perpZ * side * 0.65,
          w2x: 0,
          w2z: 0,
          waypointCount: 2,
          peakY: 0.42,
          colorHex: choreo.primaryHex,
          ghostCadenceSec: 0.055,
          ghostAccumSec: 0,
          baseYaw: yaw,
        });
        break;
      }
      case 'solar_sidestep_torpedoes': {
        this.unitMotionChoreos.set(instanceId, {
          mode: 'sidestep',
          ageSec: 0,
          durationSec: 0.62,
          w0x: perpX * 1.25 - dirX * 0.35,
          w0z: perpZ * 1.25 - dirZ * 0.35,
          w1x: 0,
          w1z: 0,
          w2x: 0,
          w2z: 0,
          waypointCount: 1,
          peakY: 0.28,
          colorHex: choreo.primaryHex,
          ghostCadenceSec: 0.06,
          ghostAccumSec: 0,
          baseYaw: yaw,
        });
        break;
      }
      case 'gravity_hammer_leap_slam': {
        const leapX = dirX * Math.min(dist * 0.78, 2.2);
        const leapZ = dirZ * Math.min(dist * 0.78, 2.2);
        this.unitMotionChoreos.set(instanceId, {
          mode: 'leap_slam',
          ageSec: 0,
          durationSec: 0.86,
          w0x: leapX,
          w0z: leapZ,
          w1x: 0,
          w1z: 0,
          w2x: 0,
          w2z: 0,
          waypointCount: 1,
          peakY: 1.62,
          colorHex: choreo.primaryHex,
          ghostCadenceSec: 0.075,
          ghostAccumSec: 0,
          baseYaw: yaw,
        });
        break;
      }
      case 'liquid_zigzag_triple_slash': {
        const v0 = resolved.enemies[0] ?? target;
        const v1 = resolved.enemies[1] ?? v0;
        const v2 = resolved.enemies[2] ?? v1;
        this.unitMotionChoreos.set(instanceId, {
          mode: 'zigzag_triple',
          ageSec: 0,
          durationSec: 0.76,
          w0x: (v0.x - cx) + perpX * 0.55,
          w0z: (v0.z - cz) + perpZ * 0.55,
          w1x: (v1.x - cx) - perpX * 0.6,
          w1z: (v1.z - cz) - perpZ * 0.6,
          w2x: (v2.x - cx) + perpX * 0.45,
          w2z: (v2.z - cz) + perpZ * 0.45,
          waypointCount: 3,
          peakY: 0.32,
          colorHex: choreo.primaryHex,
          ghostCadenceSec: 0.045,
          ghostAccumSec: 0,
          baseYaw: yaw,
        });
        break;
      }
      case 'azure_dragon_dual_stance': {
        if (resolved.isFrontRow) {
          this.unitMotionChoreos.set(instanceId, {
            mode: 'flank_arc',
            ageSec: 0,
            durationSec: 0.66,
            w0x: dirX * Math.min(dist * 0.6, 1.8) + perpX * 0.8,
            w0z: dirZ * Math.min(dist * 0.6, 1.8) + perpZ * 0.8,
            w1x: dirX * Math.min(dist * 0.88, 2.2),
            w1z: dirZ * Math.min(dist * 0.88, 2.2),
            w2x: 0,
            w2z: 0,
            waypointCount: 2,
            peakY: 0.58,
            colorHex: choreo.primaryHex,
            ghostCadenceSec: 0.055,
            ghostAccumSec: 0,
            baseYaw: yaw,
          });
        } else {
          this.unitMotionChoreos.set(instanceId, {
            mode: 'ascend_channel',
            ageSec: 0,
            durationSec: 0.92,
            w0x: -dirX * 0.32,
            w0z: -dirZ * 0.32,
            w1x: 0,
            w1z: 0,
            w2x: 0,
            w2z: 0,
            waypointCount: 1,
            peakY: 0.54,
            colorHex: choreo.secondaryHex,
            ghostCadenceSec: 0,
            ghostAccumSec: 0,
            baseYaw: yaw,
          });
        }
        break;
      }
      case 'penrose_ergosphere_gamma':
      case 'event_horizon_singularity':
      case 'biosphere_sanctuary':
      case 'binary_orbital_lens':
      case 'hourglass_beacon_wave': {
        this.unitMotionChoreos.set(instanceId, {
          mode: 'ascend_channel',
          ageSec: 0,
          durationSec: 0.95,
          w0x: 0,
          w0z: 0,
          w1x: 0,
          w1z: 0,
          w2x: 0,
          w2z: 0,
          waypointCount: 1,
          peakY: 0.46,
          colorHex: choreo.primaryHex,
          ghostCadenceSec: 0,
          ghostAccumSec: 0,
          baseYaw: yaw,
        });
        break;
      }
      default:
        break;
    }
  }

  private stepUnitMotionAndMoveVfx(id: string, rig: UnitActorRig, dt: number): void {
    const safeDt = Math.max(0.001, Math.min(0.05, dt));
    const baseX = rig.root.position.x;
    const baseY = rig.root.position.y;
    const baseZ = rig.root.position.z;

    if (this.currentPhase === 'battle' && rig.root.visible) {
      let tr = this.unitMoveTrackers.get(id);
      if (!tr) {
        tr = { prevX: baseX, prevZ: baseZ, accumSec: 0, initialized: true };
        this.unitMoveTrackers.set(id, tr);
      } else {
        const moveDist = Math.hypot(baseX - tr.prevX, baseZ - tr.prevZ);
        const speed = moveDist / safeDt;
        tr.prevX = baseX;
        tr.prevZ = baseZ;
        if (speed > 0.65) {
          const choreo = getUnitChoreography(rig.unitId);
          tr.accumSec += dt;
          if (tr.accumSec >= choreo.moveCadenceSec) {
            tr.accumSec = 0;
            this.vfx.spawnMoveVfx(
              choreo.moveVfxStyle,
              baseX,
              baseY,
              baseZ,
              rig.root.rotation.y,
              choreo.primaryHex,
              choreo.secondaryHex,
            );
          }
        } else {
          tr.accumSec = Math.min(tr.accumSec, 0.08);
        }
      }
    }

    const mc = this.unitMotionChoreos.get(id);
    if (!mc) return;
    mc.ageSec += dt;
    const t = mc.ageSec / mc.durationSec;
    if (t >= 1) {
      this.unitMotionChoreos.delete(id);
      return;
    }

    let ox = 0;
    let oy = 0;
    let oz = 0;
    switch (mc.mode) {
      case 'lunge': {
        const s = t < 0.35 ? Math.sin((t / 0.35) * Math.PI * 0.5) : Math.cos(((t - 0.35) / 0.65) * Math.PI * 0.5);
        ox = mc.w0x * s;
        oz = mc.w0z * s;
        oy = mc.peakY * Math.sin(t * Math.PI);
        break;
      }
      case 'flank_arc': {
        if (t < 0.42) {
          const u = t / 0.42;
          const omt = 1 - u;
          ox = 2 * omt * u * mc.w0x + u * u * mc.w1x;
          oz = 2 * omt * u * mc.w0z + u * u * mc.w1z;
          oy = Math.sin(u * Math.PI) * mc.peakY;
        } else if (t < 0.62) {
          ox = mc.w1x;
          oz = mc.w1z;
          oy = 0.08;
        } else {
          const r = 1 - (t - 0.62) / 0.38;
          const ease = r * r;
          ox = mc.w1x * ease;
          oz = mc.w1z * ease;
          oy = Math.sin(r * Math.PI) * mc.peakY * 0.5;
        }
        break;
      }
      case 'sidestep': {
        const env = t < 0.32 ? t / 0.32 : t < 0.68 ? 1 : (1 - t) / 0.32;
        const ease = 1 - Math.pow(1 - env, 2);
        ox = mc.w0x * ease;
        oz = mc.w0z * ease;
        oy = Math.sin(t * Math.PI) * mc.peakY;
        break;
      }
      case 'leap_slam': {
        if (t < 0.36) {
          const u = t / 0.36;
          ox = mc.w0x * u;
          oz = mc.w0z * u;
          oy = Math.sin(u * Math.PI) * mc.peakY;
        } else if (t < 0.58) {
          ox = mc.w0x;
          oz = mc.w0z;
          oy = 0;
        } else {
          const r = 1 - (t - 0.58) / 0.42;
          ox = mc.w0x * r;
          oz = mc.w0z * r;
          oy = Math.sin(r * Math.PI) * 0.32;
        }
        break;
      }
      case 'zigzag_triple': {
        if (t < 0.25) {
          const u = t / 0.25;
          ox = mc.w0x * u;
          oz = mc.w0z * u;
        } else if (t < 0.5) {
          const u = (t - 0.25) / 0.25;
          ox = mc.w0x + (mc.w1x - mc.w0x) * u;
          oz = mc.w0z + (mc.w1z - mc.w0z) * u;
        } else if (t < 0.75) {
          const u = (t - 0.5) / 0.25;
          ox = mc.w1x + (mc.w2x - mc.w1x) * u;
          oz = mc.w1z + (mc.w2z - mc.w1z) * u;
        } else {
          const r = 1 - (t - 0.75) / 0.25;
          ox = mc.w2x * r;
          oz = mc.w2z * r;
        }
        oy = Math.sin(t * Math.PI) * mc.peakY;
        break;
      }
      case 'ascend_channel': {
        const s = Math.sin(t * Math.PI);
        ox = mc.w0x * s;
        oz = mc.w0z * s;
        oy = s * mc.peakY;
        break;
      }
    }

    rig.root.position.set(baseX + ox, baseY + oy, baseZ + oz);

    if (mc.ghostCadenceSec > 0) {
      mc.ghostAccumSec += dt;
      if (mc.ghostAccumSec >= mc.ghostCadenceSec) {
        mc.ghostAccumSec = 0;
        this.vfx.spawnAfterimageGhost(
          rig.root.position.x,
          rig.root.position.y,
          rig.root.position.z,
          rig.root.rotation.y,
          mc.colorHex,
          1.0,
          0.26,
          0.86,
        );
      }
    }
  }

  public spawnProjectile(spec: StageProjectileSpec): void {
    const from =
      spec.fromWorld ??
      this.resolveTargetWorldPos(spec.fromInstanceId) ?? { x: 0, y: 0.75, z: 2 };
    const to =
      spec.toWorld ??
      this.resolveTargetWorldPos(spec.toInstanceId) ?? { x: 0, y: 0.75, z: -2 };
    this.vfx.spawnProjectile(
      from,
      to,
      spec.damageKind ?? 'magic',
      spec.speedUnitsPerSec ?? 14,
      spec.arcHeight ?? 0.42,
    );
  }

  public spawnDamageNumber(event: StageDamageEvent): void {
    this.hudOverlay?.spawnDamageFloat(event, this.unitRigs);
    if (this.currentPhase === 'battle') {
      this.audioBus.emit('onCombatHit', { damageType: event.kind });
    }
  }

  private resolveTargetWorldPos(
    ref?: string | { x: number; y?: number; z: number },
  ): { x: number; y: number; z: number } | null {
    if (!ref) return null;
    if (typeof ref === 'string') {
      const rig = this.unitRigs.get(ref);
      if (!rig) return null;
      return {
        x: rig.root.position.x,
        y: rig.root.position.y + 0.72,
        z: rig.root.position.z,
      };
    }
    return { x: ref.x, y: ref.y ?? 0.72, z: ref.z };
  }

  public pickAtNdc(ndcX: number, ndcY: number): StagePickResult {
    this.scratchNdc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.scratchNdc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.scratchHit);
    const wx = hit ? hit.x : 0;
    const wz = hit ? hit.z : 0;

    if (this.activeSeatIndex === 0) {
      const orb =
        this.vfx.findLootOrbByRay(this.raycaster.ray) ??
        this.vfx.findLootOrbNear(wx, wz, 0.78);
      if (orb) {
        return {
          kind: 'loot_orb',
          orbId: orb.orbId,
          goldAmount: orb.goldAmount,
          worldX: orb.targetX,
          worldZ: orb.targetZ,
        };
      }
    }

    const origin = getSeatWorldOrigin(this.activeSeatIndex);
    const localX = wx - origin.x;
    const localZ = wz - origin.z;

    if (localZ >= SELL_ZONE_Z_THRESHOLD) {
      return { kind: 'sell_zone', worldX: wx, worldZ: wz };
    }

    const benchSlot = stageXZToBenchSlot(localX, localZ);
    if (benchSlot !== null) {
      const occupant = this.findViewedUnitAtBench(benchSlot);
      return {
        kind: 'bench_slot',
        slot: benchSlot,
        worldX: wx,
        worldZ: wz,
        unitInstanceId: occupant,
      };
    }

    const hex = stageXZToHex(localX, localZ);
    if (hex) {
      const occupant = this.findViewedUnitAtBoardHex(hex.row, hex.col);
      return {
        kind: 'board_hex',
        row: hex.row,
        col: hex.col,
        deployRow: boardRowToDeployRow(hex.row),
        worldX: wx,
        worldZ: wz,
        unitInstanceId: occupant,
      };
    }

    return { kind: 'deck_ground', worldX: wx, worldZ: wz };
  }

  public pickAtClientPoint(clientX: number, clientY: number): StagePickResult | null {
    const surface = this.renderer?.domElement ?? this.container;
    if (!surface) return null;
    const rect = surface.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    return this.pickAtNdc(ndcX, ndcY);
  }

  private projectUnitPointToClient(
    instanceId: string,
    heightY: number,
    rect: DOMRect,
  ): { screenX: number; screenY: number } | null {
    const st = this.unitStates.get(instanceId);
    if (!st) return null;
    const rig = this.unitRigs.get(instanceId);
    const pos = rig
      ? { x: rig.root.position.x, z: rig.root.position.z }
      : this.resolvePlacementWorldXZ(st.location, st.seatIndex ?? 0);
    this.scratchProj.set(pos.x, heightY, pos.z).project(this.camera);
    if (this.scratchProj.z < -1 || this.scratchProj.z > 1) return null;
    return {
      screenX: rect.left + (this.scratchProj.x * 0.5 + 0.5) * rect.width,
      screenY: rect.top + (-this.scratchProj.y * 0.5 + 0.5) * rect.height,
    };
  }

  public pickAllyUnitAtClientPoint(
    clientX: number,
    clientY: number,
  ): { instanceId: string; screenX: number; screenY: number } | null {
    if (this.sceneMode !== 'match' || this.activeSeatIndex !== 0) return null;
    const surface = this.renderer?.domElement ?? this.container;
    if (!surface) return null;
    const rect = surface.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const touchActive = this.lastPointerType === 'touch' || isCoarsePointerDevice();
    const probeY = touchActive ? Math.max(rect.top + 8, clientY - 24) : clientY;

    for (const sampleY of touchActive ? [probeY, clientY] : [clientY]) {
      const pick = this.pickAtClientPoint(clientX, sampleY);
      if (pick && (pick.kind === 'board_hex' || pick.kind === 'bench_slot') && pick.unitInstanceId) {
        const st = this.unitStates.get(pick.unitInstanceId);
        if (st && st.allegiance === 'ally' && (st.seatIndex ?? 0) === 0) {
          const head = this.projectUnitPointToClient(st.instanceId, 1.38, rect);
          return {
            instanceId: st.instanceId,
            screenX: head?.screenX ?? clientX,
            screenY: head?.screenY ?? sampleY,
          };
        }
      }
    }

    const maxDx = touchActive ? 46 : 36;
    const minDy = touchActive ? -68 : -54;
    const maxDy = touchActive ? 30 : 24;
    let bestId: string | null = null;
    let bestDistSq = Number.POSITIVE_INFINITY;
    for (const [id, st] of this.unitStates.entries()) {
      if (st.allegiance !== 'ally' || (st.seatIndex ?? 0) !== 0) continue;
      const torso = this.projectUnitPointToClient(id, 0.72, rect);
      if (!torso) continue;
      const dx = clientX - torso.screenX;
      const dy = probeY - torso.screenY;
      if (Math.abs(dx) > maxDx || dy < minDy || dy > maxDy) continue;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestId = id;
      }
    }
    if (!bestId) return null;
    const head = this.projectUnitPointToClient(bestId, 1.38, rect);
    return {
      instanceId: bestId,
      screenX: head?.screenX ?? clientX,
      screenY: head?.screenY ?? probeY,
    };
  }

  public setItemDropTargetUnit(instanceId: string | null): void {
    if (this.itemDropTargetUnitId === instanceId) return;
    if (this.itemDropTargetUnitId) {
      const prevSt = this.unitStates.get(this.itemDropTargetUnitId);
      const prevRig = this.unitRigs.get(this.itemDropTargetUnitId);
      if (prevSt && prevRig) {
        prevRig.applyStarTier(prevSt.star);
      }
    }
    this.itemDropTargetUnitId = null;
    if (!instanceId) {
      this.itemDropRingMesh.visible = false;
      return;
    }
    const nextSt = this.unitStates.get(instanceId);
    const nextRig = this.unitRigs.get(instanceId);
    if (!nextSt || !nextRig || nextSt.allegiance !== 'ally' || (nextSt.seatIndex ?? 0) !== 0) {
      this.itemDropRingMesh.visible = false;
      return;
    }
    this.itemDropTargetUnitId = instanceId;
    nextRig.applyStarTier(nextSt.star);
    nextRig.scaleSpring.setTarget(nextRig.scaleSpring.target * 1.12);
    this.itemDropRingMesh.position.set(nextRig.root.position.x, 0.048, nextRig.root.position.z);
    this.itemDropRingMesh.scale.setScalar(1);
    this.itemDropRingMesh.visible = true;
  }

  private findViewedUnitAtBoardHex(boardRow: number, col: number): string | null {
    for (const [id, st] of this.unitStates.entries()) {
      if ((st.seatIndex ?? 0) !== this.activeSeatIndex || st.location.zone !== 'board') continue;
      const r =
        st.location.coordSpace === 'deploy4x7'
          ? deployRowToBoardRow(st.location.row)
          : st.location.row;
      if (r === boardRow && st.location.col === col) return id;
    }
    return null;
  }

  private findViewedUnitAtBench(slot: number): string | null {
    for (const [id, st] of this.unitStates.entries()) {
      if ((st.seatIndex ?? 0) !== this.activeSeatIndex || st.location.zone !== 'bench') continue;
      if (st.location.slot === slot) return id;
    }
    return null;
  }

  private isControllablePhase(phase: MatchPhaseKind): boolean {
    return (
      phase === 'entry' ||
      phase === 'resource' ||
      phase === 'rest' ||
      phase === 'choice' ||
      phase === 'strategy'
    );
  }

  private canControlUnitsNow(): boolean {
    return (
      this.sceneMode === 'match' &&
      this.interactiveDeployEnabled &&
      this.isControllablePhase(this.currentPhase) &&
      this.activeSeatIndex === 0 &&
      !this.learningOverlayActive
    );
  }

  private isTouchPointerEvent(e: PointerEvent): boolean {
    return e.pointerType === 'touch';
  }

  private isSecondaryPointer(e: PointerEvent): boolean {
    return (
      this.activePointerId !== null &&
      typeof e.pointerId === 'number' &&
      e.pointerId !== this.activePointerId
    );
  }

  private getDragThresholdPx(isTouch: boolean): number {
    return isTouch ? TOUCH_DRAG_THRESHOLD_PX : MOUSE_DRAG_THRESHOLD_PX;
  }

  private resolveDragPickClientPoint(
    clientX: number,
    clientY: number,
    isTouch: boolean,
  ): { x: number; y: number } {
    if (!isTouch) {
      return { x: clientX, y: clientY };
    }
    const rawPick = this.pickAtClientPoint(clientX, clientY);
    if (rawPick?.kind === 'sell_zone') {
      return { x: clientX, y: clientY };
    }
    const surface = this.renderer?.domElement ?? this.container;
    if (!surface) {
      return { x: clientX, y: clientY - TOUCH_DRAG_VISUAL_LIFT_PX };
    }
    const rect = surface.getBoundingClientRect();
    if (rect.height <= 0) {
      return { x: clientX, y: clientY - TOUCH_DRAG_VISUAL_LIFT_PX };
    }
    const relY = (clientY - rect.top) / rect.height;
    const bottomTaper =
      relY >= 0.84 ? THREE.MathUtils.clamp((0.96 - relY) / 0.12, 0, 1) : 1;
    const liftPx = TOUCH_DRAG_VISUAL_LIFT_PX * bottomTaper;
    return {
      x: clientX,
      y: Math.max(rect.top + 12, clientY - liftPx),
    };
  }

  private pickForPointer(
    clientX: number,
    clientY: number,
    isTouch: boolean,
  ): StagePickResult | null {
    const basePick = this.pickAtClientPoint(clientX, clientY);
    if (!isTouch || !basePick) return basePick;
    if (basePick.kind === 'loot_orb') return basePick;
    if ((basePick.kind === 'board_hex' || basePick.kind === 'bench_slot') && basePick.unitInstanceId) {
      return basePick;
    }

    const surface = this.renderer?.domElement ?? this.container;
    if (!surface) return basePick;
    const rect = surface.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return basePick;

    let bestId: string | null = null;
    let bestDistSq = Number.POSITIVE_INFINITY;
    for (const [id, st] of this.unitStates.entries()) {
      if ((st.seatIndex ?? 0) !== this.activeSeatIndex) continue;
      const torso = this.projectUnitPointToClient(id, 0.72, rect);
      if (!torso) continue;
      const dx = clientX - torso.screenX;
      const dy = clientY - torso.screenY;
      if (Math.abs(dx) > 44 || dy < -62 || dy > 26) continue;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestId = id;
      }
    }

    if (!bestId) return basePick;
    const matched = this.unitStates.get(bestId);
    if (!matched) return basePick;
    const worldXZ = this.resolvePlacementWorldXZ(matched.location, matched.seatIndex ?? 0);
    if (matched.location.zone === 'board') {
      const boardRow =
        matched.location.coordSpace === 'deploy4x7'
          ? deployRowToBoardRow(matched.location.row)
          : matched.location.row;
      return {
        kind: 'board_hex',
        row: boardRow,
        col: matched.location.col,
        deployRow: boardRowToDeployRow(boardRow),
        worldX: worldXZ.x,
        worldZ: worldXZ.z,
        unitInstanceId: bestId,
      };
    }
    return {
      kind: 'bench_slot',
      slot: matched.location.slot,
      worldX: worldXZ.x,
      worldZ: worldXZ.z,
      unitInstanceId: bestId,
    };
  }

  private emitSwapWithUnit(sourceInstanceId: string, targetInstanceId: string): boolean {
    const targetState = this.unitStates.get(targetInstanceId);
    if (!targetState || targetState.allegiance !== 'ally' || (targetState.seatIndex ?? 0) !== 0) {
      return false;
    }
    if (targetState.location.zone === 'board') {
      const boardRow =
        targetState.location.coordSpace === 'deploy4x7'
          ? deployRowToBoardRow(targetState.location.row)
          : targetState.location.row;
      const deployRow = boardRowToDeployRow(boardRow);
      if (deployRow === null) return false;
      this.emitUnifiedMove(
        sourceInstanceId,
        { zone: 'board', row: deployRow, col: targetState.location.col },
        { row: boardRow, col: targetState.location.col },
      );
      return true;
    }
    this.emitUnifiedMove(
      sourceInstanceId,
      { zone: 'bench', slot: targetState.location.slot },
      null,
    );
    return true;
  }

  private applyUnitRangeHighlight(instanceId: string): void {
    const st = this.unitStates.get(instanceId);
    const rig = this.unitRigs.get(instanceId);
    if (st && rig && st.location.zone === 'board') {
      const bRow =
        st.location.coordSpace === 'deploy4x7'
          ? deployRowToBoardRow(st.location.row)
          : st.location.row;
      this.arena.setRangeHighlight({ row: bRow, col: st.location.col }, rig.unitDef.stats.range);
    } else {
      this.arena.setRangeHighlight(null, 0);
    }
  }

  private handleContextMenu(e: MouseEvent): void {
    if (
      this.lastPointerType === 'touch' ||
      isCoarsePointerDevice() ||
      this.sceneMode === 'match'
    ) {
      e.preventDefault();
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    const isTouch = this.isTouchPointerEvent(e);
    this.lastPointerType = isTouch ? 'touch' : e.pointerType || 'mouse';

    if (e.button === 2 && !isTouch) {
      if (this.sceneMode !== 'match') return;
      const pick = this.pickAtClientPoint(e.clientX, e.clientY);
      const pickedUnitId =
        pick && (pick.kind === 'board_hex' || pick.kind === 'bench_slot')
          ? pick.unitInstanceId
          : null;
      if (pickedUnitId) {
        if (this.inspectedInstanceId === pickedUnitId) {
          this.clearSelectionAndHelpers();
          this.inspectedInstanceId = null;
          this.callbacks.onInspectUnit?.(null);
        } else {
          this.clearSelectionAndHelpers();
          this.inspectedInstanceId = pickedUnitId;
          this.callbacks.onInspectUnit?.(pickedUnitId, { x: e.clientX, y: e.clientY });
          this.applyUnitRangeHighlight(pickedUnitId);
        }
      } else {
        this.clearSelectionAndHelpers();
        this.inspectedInstanceId = null;
        this.callbacks.onInspectUnit?.(null);
      }
      return;
    }

    if (e.button !== 0) return;
    if ((this.draggingInstanceId || this.lobbyPointerDown) && this.isSecondaryPointer(e)) {
      return;
    }

    this.activePointerId = typeof e.pointerId === 'number' ? e.pointerId : null;
    this.activePointerType = isTouch ? 'touch' : 'mouse';

    if (this.sceneMode === 'splash') {
      this.lobbyStage.skipSplashIntro();
      return;
    }

    if (this.sceneMode === 'lobby' || this.sceneMode === 'prep') {
      this.lobbyPointerDown = true;
      this.pointerDownClient = { x: e.clientX, y: e.clientY };
      this.lastLobbyPointerX = e.clientX;
      this.lobbyStage.beginTacticianDrag();
      return;
    }

    if (this.sceneMode !== 'match') return;

    const pick = this.pickForPointer(e.clientX, e.clientY, isTouch);
    if (!pick) return;

    this.pointerDownClient = { x: e.clientX, y: e.clientY };

    if (pick.kind === 'loot_orb') {
      this.clearSelectionAndHelpers();
      this.callbacks.onInspectUnit?.(null);
      this.enqueueLootOrbPickup(pick.orbId);
      return;
    }

    this.cancelPendingDrag();
    const pickedUnitId =
      pick.kind === 'board_hex' || pick.kind === 'bench_slot' ? pick.unitInstanceId : null;

    if (pickedUnitId) {
      const st = this.unitStates.get(pickedUnitId);
      if (st && st.allegiance === 'ally' && this.canControlUnitsNow()) {
        this.pendingTouchSwapSourceId =
          isTouch && this.selectedInstanceId && this.selectedInstanceId !== pickedUnitId
            ? this.selectedInstanceId
            : null;
        this.pendingDragUnitId = pickedUnitId;
        const holdDelayMs = isTouch ? TOUCH_HOLD_DRAG_DELAY_MS : MOUSE_HOLD_DRAG_DELAY_MS;
        this.pendingDragTimer = globalThis.setTimeout(() => {
          this.pendingDragTimer = null;
          if (this.pendingDragUnitId === pickedUnitId && !this.draggingInstanceId) {
            this.pendingDragUnitId = null;
            this.pendingTouchSwapSourceId = null;
            this.inspectedInstanceId = null;
            this.callbacks.onInspectUnit?.(null);
            this.startDraggingUnit(pickedUnitId);
          }
        }, holdDelayMs);
      } else if (this.inspectedInstanceId === pickedUnitId) {
        this.clearSelectionAndHelpers();
        this.inspectedInstanceId = null;
        this.callbacks.onInspectUnit?.(null);
      } else {
        this.clearSelectionAndHelpers();
        this.inspectedInstanceId = pickedUnitId;
        this.callbacks.onInspectUnit?.(pickedUnitId, { x: e.clientX, y: e.clientY });
      }
      return;
    }

    if (this.selectedInstanceId && this.canControlUnitsNow()) {
      if (pick.kind === 'board_hex' && pick.deployRow !== null) {
        this.emitUnifiedMove(
          this.selectedInstanceId,
          { zone: 'board', row: pick.deployRow, col: pick.col },
          { row: pick.row, col: pick.col },
        );
        this.clearSelectionAndHelpers();
        this.inspectedInstanceId = null;
        this.callbacks.onInspectUnit?.(null);
        return;
      }
      if (pick.kind === 'bench_slot') {
        this.emitUnifiedMove(this.selectedInstanceId, { zone: 'bench', slot: pick.slot }, null);
        this.clearSelectionAndHelpers();
        this.inspectedInstanceId = null;
        this.callbacks.onInspectUnit?.(null);
        return;
      }
    }

    this.clearSelectionAndHelpers();
    this.inspectedInstanceId = null;
    this.callbacks.onInspectUnit?.(null);
    this.vfx.spawnGroundClickRipple(pick.worldX, pick.worldZ);
    if (
      this.activeSeatIndex === 0 &&
      !this.learningOverlayActive &&
      this.isControllablePhase(this.currentPhase) &&
      pick.kind !== 'sell_zone'
    ) {
      this.moveTacticianTo(pick.worldX, pick.worldZ);
    }
  }

  private startDraggingUnit(instanceId: string): void {
    this.draggingInstanceId = instanceId;
    this.audioBus.emit('onUnitMove', { kind: 'pick' });
    this.arena.setDeployHighlightActive(true);
    const rig = this.unitRigs.get(instanceId);
    const st = this.unitStates.get(instanceId);
    if (rig && st) {
      rig.scaleSpring.setTarget(rig.scaleSpring.target * 1.08);
      if (st.location.zone === 'board') {
        const bRow =
          st.location.coordSpace === 'deploy4x7'
            ? deployRowToBoardRow(st.location.row)
            : st.location.row;
        this.arena.setRangeHighlight({ row: bRow, col: st.location.col }, rig.unitDef.stats.range);
      }
    }
    this.callbacks.onDragStateChange?.(instanceId, false);
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.loopPaused) return;
    if (this.isSecondaryPointer(e)) return;

    const isTouch =
      this.isTouchPointerEvent(e) ||
      (this.activePointerId !== null && this.activePointerType === 'touch');

    if (this.lobbyPointerDown && (this.sceneMode === 'lobby' || this.sceneMode === 'prep')) {
      const dx = e.clientX - this.lastLobbyPointerX;
      this.lastLobbyPointerX = e.clientX;
      this.lobbyStage.dragTacticianYaw(dx);
      return;
    }

    if (this.sceneMode !== 'match' || !this.container) return;

    if (!this.draggingInstanceId && this.pendingDragUnitId && this.pointerDownClient) {
      const moved = Math.hypot(
        e.clientX - this.pointerDownClient.x,
        e.clientY - this.pointerDownClient.y,
      );
      if (moved >= this.getDragThresholdPx(isTouch)) {
        const unitToDrag = this.pendingDragUnitId;
        this.cancelPendingDrag();
        this.inspectedInstanceId = null;
        this.callbacks.onInspectUnit?.(null);
        this.startDraggingUnit(unitToDrag);
      }
    }

    const pickClient = this.draggingInstanceId
      ? this.resolveDragPickClientPoint(e.clientX, e.clientY, isTouch)
      : { x: e.clientX, y: e.clientY };
    const pick = this.pickAtClientPoint(pickClient.x, pickClient.y);
    if (!pick) return;

    if (!isTouch || this.draggingInstanceId) {
      if (pick.kind === 'board_hex') {
        this.arena.setHoveredHex({ row: pick.row, col: pick.col });
      } else {
        this.arena.setHoveredHex(null);
      }
    }

    if (!this.draggingInstanceId) return;

    const dragRig = this.unitRigs.get(this.draggingInstanceId);
    const dragState = this.unitStates.get(this.draggingInstanceId);
    if (!dragRig || !dragState) return;

    const hoverY = isTouch ? TOUCH_DRAG_HOVER_Y : MOUSE_DRAG_HOVER_Y;
    dragRig.posSpring.setTarget(pick.worldX, hoverY, pick.worldZ);

    const nextOverSell = pick.kind === 'sell_zone';
    if (nextOverSell !== this.overSellZone) {
      this.overSellZone = nextOverSell;
      this.callbacks.onDragStateChange?.(this.draggingInstanceId, nextOverSell);
    }

    if (pick.kind === 'board_hex' && pick.deployRow !== null) {
      this.arena.setRangeHighlight({ row: pick.row, col: pick.col }, dragRig.unitDef.stats.range);

      if (pick.unitInstanceId && pick.unitInstanceId !== this.draggingInstanceId) {
        const originXZ = this.resolvePlacementWorldXZ(dragState.location, 0);
        const targetXZ = hexToStageXZ(pick.row, pick.col);
        this.arena.setFriendlySwapArc(originXZ, targetXZ);
        this.setNudgedFriendly(pick.unitInstanceId);
      } else {
        this.arena.setFriendlySwapArc(null, null);
        this.setNudgedFriendly(null);
      }
    } else if (
      pick.kind === 'bench_slot' &&
      pick.unitInstanceId &&
      pick.unitInstanceId !== this.draggingInstanceId
    ) {
      const originXZ = this.resolvePlacementWorldXZ(dragState.location, 0);
      const targetXZ = this.resolvePlacementWorldXZ({ zone: 'bench', slot: pick.slot }, 0);
      this.arena.setFriendlySwapArc(originXZ, targetXZ);
      this.setNudgedFriendly(pick.unitInstanceId);
    } else {
      this.arena.setFriendlySwapArc(null, null);
      this.setNudgedFriendly(null);
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.isSecondaryPointer(e)) return;

    const isTouch = this.isTouchPointerEvent(e) || this.activePointerType === 'touch';
    this.activePointerId = null;

    if (this.lobbyPointerDown) {
      this.lobbyPointerDown = false;
      this.lobbyStage.endTacticianDrag();
      const dragDist = this.pointerDownClient
        ? Math.hypot(e.clientX - this.pointerDownClient.x, e.clientY - this.pointerDownClient.y)
        : 999;
      const tapLimit = isTouch ? LOBBY_TAP_MAX_DIST_TOUCH : LOBBY_TAP_MAX_DIST_MOUSE;
      if (dragDist < tapLimit) {
        const variant = this.lobbyStage.triggerTacticianEmote('tap');
        this.callbacks.onTacticianTap?.(this.currentTacticianId, variant);
      }
      return;
    }

    if (this.pendingDragUnitId && !this.draggingInstanceId) {
      const clickedId = this.pendingDragUnitId;
      const swapSourceId = this.pendingTouchSwapSourceId;
      const moveDist = this.pointerDownClient
        ? Math.hypot(e.clientX - this.pointerDownClient.x, e.clientY - this.pointerDownClient.y)
        : 0;
      const dragThreshold = this.getDragThresholdPx(isTouch);
      this.cancelPendingDrag();
      if (moveDist >= dragThreshold && this.canControlUnitsNow()) {
        const dropClient = this.resolveDragPickClientPoint(e.clientX, e.clientY, isTouch);
        const dropPick = this.pickAtClientPoint(dropClient.x, dropClient.y);
        if (dropPick) {
          if (dropPick.kind === 'sell_zone') {
            this.callbacks.onSellUnitRequest?.(clickedId);
          } else if (dropPick.kind === 'board_hex' && dropPick.deployRow !== null) {
            this.emitUnifiedMove(
              clickedId,
              { zone: 'board', row: dropPick.deployRow, col: dropPick.col },
              { row: dropPick.row, col: dropPick.col },
            );
          } else if (dropPick.kind === 'bench_slot') {
            this.emitUnifiedMove(clickedId, { zone: 'bench', slot: dropPick.slot }, null);
          }
        }
        this.clearSelectionAndHelpers();
        this.inspectedInstanceId = null;
        this.callbacks.onInspectUnit?.(null);
        return;
      }
      if (
        isTouch &&
        swapSourceId &&
        swapSourceId !== clickedId &&
        this.canControlUnitsNow() &&
        this.emitSwapWithUnit(swapSourceId, clickedId)
      ) {
        this.clearSelectionAndHelpers();
        this.inspectedInstanceId = null;
        this.callbacks.onInspectUnit?.(null);
        return;
      }
      if (this.inspectedInstanceId === clickedId) {
        this.clearSelectionAndHelpers();
        this.inspectedInstanceId = null;
        this.callbacks.onInspectUnit?.(null);
      } else {
        this.selectedInstanceId = clickedId;
        this.inspectedInstanceId = clickedId;
        this.callbacks.onInspectUnit?.(clickedId, { x: e.clientX, y: e.clientY });
        if (isTouch && this.canControlUnitsNow()) {
          this.arena.setDeployHighlightActive(true);
        }
        this.applyUnitRangeHighlight(clickedId);
      }
      return;
    }

    if (!this.draggingInstanceId) return;
    const instanceId = this.draggingInstanceId;

    const dropClient = this.resolveDragPickClientPoint(e.clientX, e.clientY, isTouch);
    const pick = this.pickAtClientPoint(dropClient.x, dropClient.y);
    this.draggingInstanceId = null;
    this.overSellZone = false;
    this.callbacks.onDragStateChange?.(null, false);
    this.setNudgedFriendly(null);
    this.arena.setFriendlySwapArc(null, null);
    this.arena.setHoveredHex(null);

    const st = this.unitStates.get(instanceId);
    const rig = this.unitRigs.get(instanceId);
    if (st && rig) {
      const authXZ = this.resolvePlacementWorldXZ(st.location, st.seatIndex ?? 0);
      rig.posSpring.setTarget(authXZ.x, 0, authXZ.z);
      rig.applyStarTier(st.star);
    }

    if (pick && this.canControlUnitsNow()) {
      if (pick.kind === 'sell_zone') {
        this.callbacks.onSellUnitRequest?.(instanceId);
      } else if (pick.kind === 'board_hex' && pick.deployRow !== null) {
        this.emitUnifiedMove(
          instanceId,
          { zone: 'board', row: pick.deployRow, col: pick.col },
          { row: pick.row, col: pick.col },
        );
      } else if (pick.kind === 'bench_slot') {
        this.emitUnifiedMove(instanceId, { zone: 'bench', slot: pick.slot }, null);
      }
    }

    this.clearSelectionAndHelpers();
    this.inspectedInstanceId = null;
  }

  private handlePointerCancel(e: PointerEvent): void {
    if (this.isSecondaryPointer(e)) return;
    this.activePointerId = null;
    this.cancelActiveInteraction();
  }

  private setNudgedFriendly(friendlyId: string | null): void {
    if (this.nudgedFriendlyId === friendlyId) return;
    if (this.nudgedFriendlyId) {
      this.unitRigs.get(this.nudgedFriendlyId)?.nudgeOffsetX.setTarget(0);
    }
    this.nudgedFriendlyId = friendlyId;
    if (friendlyId) {
      this.unitRigs.get(friendlyId)?.nudgeOffsetX.setTarget(0.20);
    }
  }

  private emitUnifiedMove(
    instanceId: string,
    to: UnitLocation,
    resolvedBoardHex: { row: number; col: number } | null,
  ): void {
    this.audioBus.emit('onUnitMove', { kind: 'drop' });
    this.callbacks.onMoveUnit?.(instanceId, to, resolvedBoardHex);
  }

  public syncInspectedUnit(instanceId: string | null): void {
    this.inspectedInstanceId = instanceId;
    if (!instanceId) {
      this.clearSelectionAndHelpers();
    }
  }

  private cancelPendingDrag(): void {
    this.pendingDragUnitId = null;
    this.pendingTouchSwapSourceId = null;
    if (this.pendingDragTimer !== null) {
      globalThis.clearTimeout(this.pendingDragTimer);
      this.pendingDragTimer = null;
    }
  }

  private clearSelectionAndHelpers(): void {
    this.cancelPendingDrag();
    this.selectedInstanceId = null;
    this.arena.setDeployHighlightActive(false);
    this.arena.setRangeHighlight(null, null);
    this.arena.setFriendlySwapArc(null, null);
    this.setNudgedFriendly(null);
  }

  public cancelActiveInteraction(): void {
    if (this.draggingInstanceId) {
      const st = this.unitStates.get(this.draggingInstanceId);
      const rig = this.unitRigs.get(this.draggingInstanceId);
      if (st && rig) {
        const auth = this.resolvePlacementWorldXZ(st.location, st.seatIndex ?? 0);
        rig.posSpring.setTarget(auth.x, 0, auth.z);
        rig.applyStarTier(st.star);
      }
      this.draggingInstanceId = null;
      this.overSellZone = false;
      this.callbacks.onDragStateChange?.(null, false);
    }
    this.activePointerId = null;
    this.lobbyPointerDown = false;
    this.arena.setHoveredHex(null);
    this.setItemDropTargetUnit(null);
    this.clearSelectionAndHelpers();
  }

  private onAnimationFrame(timestampMs: number): void {
    if (this.disposed || this.loopPaused) return;

    if (this.sceneMode === 'subpage') {
      if (timestampMs - this.lastSubpageRenderMs < SUBPAGE_FRAME_INTERVAL_MS) {
        return;
      }
      this.lastSubpageRenderMs = timestampMs;
    }

    const rawDt =
      this.lastFrameTimestampMs > 0 ? (timestampMs - this.lastFrameTimestampMs) / 1000 : 1 / 60;
    this.lastFrameTimestampMs = timestampMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    if (rawDt > 0.0005) {
      const instantFps = 1 / rawDt;
      this.smoothedFps = this.smoothedFps * 0.9 + instantFps * 0.1;
    }

    this.stepSimulation(dt);
    this.renderFrameInternal(dt);
  }

  public stepManual(dtSeconds: number): void {
    this.stepSimulation(dtSeconds);
    if (this.sceneMode === 'match') {
      this.hudOverlay?.updateAndRender(dtSeconds, this.camera, this.unitStates, this.unitRigs);
    }
  }

  private stepSimulation(dt: number): void {
    this.elapsedSec += dt;
    this.clockMs += dt * 1000;
    this.tweenGroup.update(this.clockMs);

    if (this.sceneMode === 'match') {
      this.arena.update(dt);
      for (const [id, rig] of this.unitRigs.entries()) {
        rig.update(dt, this.elapsedSec);
        this.stepUnitMotionAndMoveVfx(id, rig, dt);
      }
      if (this.itemDropTargetUnitId) {
        const dropRig = this.unitRigs.get(this.itemDropTargetUnitId);
        if (dropRig && dropRig.root.visible) {
          this.itemDropRingMesh.position.set(dropRig.root.position.x, 0.048, dropRig.root.position.z);
          this.itemDropRingMesh.scale.setScalar(1 + Math.sin(this.elapsedSec * 7.5) * 0.08);
          this.itemDropRingMesh.visible = true;
        } else {
          this.itemDropRingMesh.visible = false;
        }
      }
      this.unitFactory.syncGroundBatches(this.unitRigs.values());
      this.vfx.update(dt);
      this.stepMatchTactician(dt);
    } else {
      this.lobbyStage.update(dt);
      this.applyAdaptiveLobbyCamera();
    }
  }

  private stepMatchTactician(dt: number): void {
    let curX = this.matchTacticianPosSpring.x.value;
    let curZ = this.matchTacticianPosSpring.z.value;

    while (this.tacticianOrbQueue.length > 0) {
      if (this.vfx.getLootOrbTargetPos(this.tacticianOrbQueue[0]!)) break;
      this.tacticianOrbQueue.shift();
    }

    const headOrbId = this.tacticianOrbQueue[0] ?? null;
    const orbTarget = headOrbId ? this.vfx.getLootOrbTargetPos(headOrbId) : null;
    const activeTarget = orbTarget ?? this.tacticianMoveTarget;
    const hasFollowUp = this.tacticianOrbQueue.length > 1;

    if (activeTarget) {
      const dx = activeTarget.x - curX;
      const dz = activeTarget.z - curZ;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.05) {
        const desiredSpeed = hasFollowUp
          ? TACTICIAN_RUN_SPEED
          : Math.min(TACTICIAN_RUN_SPEED, dist * 10.5);
        const dvx = (dx / dist) * desiredSpeed;
        const dvz = (dz / dist) * desiredSpeed;
        const blend = 1 - Math.exp(-16 * dt);
        this.tacticianVelX += (dvx - this.tacticianVelX) * blend;
        this.tacticianVelZ += (dvz - this.tacticianVelZ) * blend;
      } else {
        if (!headOrbId) {
          this.tacticianMoveTarget = null;
        }
        const decay = Math.exp(-18 * dt);
        this.tacticianVelX *= decay;
        this.tacticianVelZ *= decay;
      }
    } else {
      const decay = Math.exp(-18 * dt);
      this.tacticianVelX *= decay;
      this.tacticianVelZ *= decay;
    }

    curX += this.tacticianVelX * dt;
    curZ += this.tacticianVelZ * dt;

    if (
      activeTarget &&
      !headOrbId &&
      Math.hypot(activeTarget.x - curX, activeTarget.z - curZ) < 0.08
    ) {
      curX = activeTarget.x;
      curZ = activeTarget.z;
      this.tacticianVelX = 0;
      this.tacticianVelZ = 0;
      this.tacticianMoveTarget = null;
    }

    const speed = Math.hypot(this.tacticianVelX, this.tacticianVelZ);
    const speedRatio = Math.min(1, speed / TACTICIAN_RUN_SPEED);

    if (speed > 0.18) {
      const desiredYaw = Math.atan2(this.tacticianVelX, this.tacticianVelZ);
      const yawDiff = Math.atan2(
        Math.sin(desiredYaw - this.tacticianYaw),
        Math.cos(desiredYaw - this.tacticianYaw),
      );
      this.tacticianYaw += yawDiff * (1 - Math.exp(-15 * dt));
    }

    const runHopY = Math.abs(Math.sin(this.elapsedSec * 14.5)) * 0.16 * speedRatio;
    const curY = MATCH_TACTICIAN_HOME.y + runHopY;

    this.matchTacticianPosSpring.snap(curX, curY, curZ);
    this.matchTacticianRig.root.position.set(curX, curY, curZ);
    this.matchTacticianRig.root.rotation.y = this.tacticianYaw;
    const leanBlend = 1 - Math.exp(-14 * dt);
    this.matchTacticianRig.root.rotation.x +=
      (speedRatio * 0.11 - this.matchTacticianRig.root.rotation.x) * leanBlend;

    if (speed > 1.2) {
      this.tacticianTrailTimerSec += dt;
      if (this.tacticianTrailTimerSec >= 0.042) {
        this.tacticianTrailTimerSec = 0;
        this.vfx.spawnTacticianTrailSpark(curX, curY + 0.12, curZ);
      }
    } else {
      this.tacticianTrailTimerSec = 0;
    }

    if (this.activeSeatIndex === 0 && !this.learningOverlayActive) {
      const nearby = this.vfx.findCollectibleLootOrbsNear(
        curX,
        curZ,
        TACTICIAN_ORB_MAGNET_RADIUS,
      );
      for (const orb of nearby) {
        const qIdx = this.tacticianOrbQueue.indexOf(orb.orbId);
        if (qIdx >= 0) {
          this.tacticianOrbQueue.splice(qIdx, 1);
        }
        this.triggerOrbMagnetCollect(orb.orbId);
      }
    }

    this.matchTacticianRig.update(dt, this.elapsedSec);
  }

  private renderFrameInternal(dt: number): void {
    this.renderer?.info.reset();
    if (this.composer && this.renderer) {
      this.composer.render(dt);
    } else if (this.renderer) {
      this.renderer.render(this.getActiveScene(), this.getActiveCamera());
    }
    const renderInfo = this.renderer?.info.render;
    this.frameRenderStats.drawCalls = renderInfo?.calls ?? 0;
    this.frameRenderStats.triangles = renderInfo?.triangles ?? 0;
    if (this.sceneMode === 'match') {
      this.hudOverlay?.updateAndRender(dt, this.camera, this.unitStates, this.unitRigs);
    }
  }

  public renderSingleFrame(): void {
    if (this.disposed) return;
    this.renderFrameInternal(1 / 60);
  }

  public getUnitScreenProjections(): readonly UnitScreenProjection[] {
    return this.hudOverlay?.getProjections() ?? [];
  }

  public getPerfStats(): StagePerfStats {
    const info = this.renderer?.info;
    return {
      drawCalls: this.frameRenderStats.drawCalls,
      triangles: this.frameRenderStats.triangles,
      textures: info?.memory.textures ?? 0,
      geometries: info?.memory.geometries ?? 0,
      loopPaused: this.loopPaused,
      webglAvailable: this.webglAvailable,
      fpsEstimate: Math.round(this.smoothedFps),
      sceneMode: this.sceneMode,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelPendingDrag();

    this.pauseLoop();
    this.tweenGroup.removeAll();
    this.resizeObserver?.disconnect();
    attachPortraitBakerRenderer(null);

    const eventSurface = this.renderer?.domElement ?? this.container;
    eventSurface?.removeEventListener('pointerdown', this.boundOnPointerDown);
    eventSurface?.removeEventListener('contextmenu', this.boundOnContextMenu);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', this.boundOnPointerMove);
      window.removeEventListener('pointerup', this.boundOnPointerUp);
      window.removeEventListener('pointercancel', this.boundOnPointerCancel);
      window.removeEventListener('resize', this.boundOnWindowResize);
      this.motionPreference?.removeEventListener('change', this.boundOnMotionPreferenceChange);
    }

    if (this.renderer) {
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.boundOnContextRestored,
      );
      if (this.renderer.domElement.parentElement) {
        this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
      }
    }

    this.hudOverlay?.dispose();
    for (const rig of this.unitRigs.values()) rig.dispose();
    this.unitRigs.clear();
    this.unitStates.clear();

    for (const rig of this.matchTacticianRigs.values()) rig.dispose();
    this.matchTacticianRigs.clear();
    this.lobbyStage.dispose();
    this.lightGuidePulseGeo.dispose();
    this.lightGuidePulseMat.dispose();
    this.itemDropRingGeo.dispose();
    this.itemDropRingMat.dispose();
    this.unitFactory.dispose();
    this.vfx.dispose();
    this.arena.dispose();
    this.materials.dispose();
    this.envRenderTarget?.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();
  }
}
