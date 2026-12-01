import { useSyncExternalStore } from 'react';

export type ViewportTier = 'phone' | 'tablet' | 'laptop' | 'desktop' | 'ultrawide';
export type InputMode = 'touch' | 'pointer' | 'hybrid';
export type ScreenOrientationKind = 'landscape' | 'portrait';

export interface ViewportProfile {
  readonly width: number;
  readonly height: number;
  readonly aspect: number;
  readonly tier: ViewportTier;
  readonly inputMode: InputMode;
  readonly orientation: ScreenOrientationKind;
  readonly coarsePointer: boolean;
  readonly maxTouchPoints: number;
  readonly isTouchPrimary: boolean;
  readonly uiScale: number;
}

const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 720;

const SAFE_AREA_DEFAULTS: readonly (readonly [string, string])[] = [
  ['--sf-safe-top', 'env(safe-area-inset-top, 0px)'],
  ['--sf-safe-right', 'env(safe-area-inset-right, 0px)'],
  ['--sf-safe-bottom', 'env(safe-area-inset-bottom, 0px)'],
  ['--sf-safe-left', 'env(safe-area-inset-left, 0px)'],
];

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundTo3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function computeViewportProfile(
  width: number,
  height: number,
  coarsePointer: boolean,
  maxTouchPoints: number,
  lastInputWasTouch?: boolean,
): ViewportProfile {
  const safeW =
    Number.isFinite(width) && width > 0 ? Math.max(1, Math.round(width)) : DEFAULT_WIDTH;
  const safeH =
    Number.isFinite(height) && height > 0 ? Math.max(1, Math.round(height)) : DEFAULT_HEIGHT;
  const safeTouchPoints =
    Number.isFinite(maxTouchPoints) && maxTouchPoints > 0 ? Math.floor(maxTouchPoints) : 0;
  const isCoarse = Boolean(coarsePointer);
  const touchCapable = isCoarse || safeTouchPoints > 0 || lastInputWasTouch === true;

  const minDim = Math.min(safeW, safeH);
  const maxDim = Math.max(safeW, safeH);

  let tier: ViewportTier;
  if (
    minDim <= 500 ||
    (maxDim <= 932 && touchCapable) ||
    (safeW <= 900 && safeH <= 520) ||
    safeW <= 640
  ) {
    tier = 'phone';
  } else if (
    safeW <= 1220 ||
    (touchCapable && safeH <= 760 && safeW <= 1480) ||
    (!touchCapable && safeH <= 640 && safeW <= 1366)
  ) {
    tier = 'tablet';
  } else if (safeW <= 1480) {
    tier = 'laptop';
  } else if (safeW <= 2100) {
    tier = 'desktop';
  } else {
    tier = 'ultrawide';
  }

  let inputMode: InputMode;
  if (isCoarse) {
    inputMode = lastInputWasTouch === false ? 'hybrid' : 'touch';
  } else if (safeTouchPoints > 0) {
    if (lastInputWasTouch === true) {
      inputMode = 'touch';
    } else if (lastInputWasTouch === false) {
      inputMode = 'pointer';
    } else {
      inputMode = 'hybrid';
    }
  } else {
    inputMode = lastInputWasTouch === true ? 'touch' : 'pointer';
  }

  const orientation: ScreenOrientationKind = safeH > safeW ? 'portrait' : 'landscape';

  let uiScale: number;
  if (tier === 'phone') {
    uiScale = roundTo3(clampNumber(0.86 + ((minDim - 320) / 140) * 0.08, 0.86, 0.94));
  } else if (tier === 'tablet') {
    uiScale = roundTo3(clampNumber(0.94 + ((safeW - 768) / 452) * 0.06, 0.94, 1));
  } else if (tier === 'ultrawide') {
    uiScale = 1.04;
  } else {
    uiScale = 1;
  }

  const isTouchPrimary = inputMode === 'touch' || (isCoarse && inputMode !== 'pointer');

  return {
    width: safeW,
    height: safeH,
    aspect: roundTo3(safeW / safeH),
    tier,
    inputMode,
    orientation,
    coarsePointer: isCoarse,
    maxTouchPoints: safeTouchPoints,
    isTouchPrimary,
    uiScale,
  };
}

const SERVER_FALLBACK_PROFILE: ViewportProfile = computeViewportProfile(
  DEFAULT_WIDTH,
  DEFAULT_HEIGHT,
  false,
  0,
  undefined,
);

let cachedProfile: ViewportProfile = SERVER_FALLBACK_PROFILE;
let lastInputWasTouchState: boolean | undefined = undefined;
let observerRefCount = 0;
let teardownActiveListeners: (() => void) | null = null;
const profileListeners = new Set<() => void>();

function profilesEqual(a: ViewportProfile, b: ViewportProfile): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.tier === b.tier &&
    a.inputMode === b.inputMode &&
    a.orientation === b.orientation &&
    a.coarsePointer === b.coarsePointer &&
    a.maxTouchPoints === b.maxTouchPoints &&
    a.isTouchPrimary === b.isTouchPrimary &&
    a.uiScale === b.uiScale
  );
}

export function isCoarsePointerDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (typeof window.matchMedia === 'function') {
      if (window.matchMedia('(pointer: coarse)').matches) {
        return true;
      }
      if (
        window.matchMedia('(any-pointer: coarse)').matches &&
        !window.matchMedia('(pointer: fine)').matches
      ) {
        return true;
      }
    }
  } catch {
  }
  return false;
}

function readViewportDimensions(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
  }
  const vv = window.visualViewport;
  if (vv && vv.width > 0 && vv.height > 0 && (!Number.isFinite(vv.scale) || vv.scale <= 1.02)) {
    return { width: vv.width, height: vv.height };
  }
  const width = window.innerWidth || document.documentElement?.clientWidth || DEFAULT_WIDTH;
  const height = window.innerHeight || document.documentElement?.clientHeight || DEFAULT_HEIGHT;
  return { width, height };
}

export function readCurrentViewportProfile(): ViewportProfile {
  if (typeof window === 'undefined') {
    return SERVER_FALLBACK_PROFILE;
  }
  const { width, height } = readViewportDimensions();
  const coarsePointer = isCoarsePointerDevice();
  const maxTouchPoints =
    typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
      ? navigator.maxTouchPoints
      : 0;
  return computeViewportProfile(
    width,
    height,
    coarsePointer,
    maxTouchPoints,
    lastInputWasTouchState,
  );
}

export function applyViewportProfileToDocument(profile: ViewportProfile): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const root = document.documentElement;
  root.dataset.viewportTier = profile.tier;
  root.dataset.inputMode = profile.inputMode;
  root.dataset.orientation = profile.orientation;
  root.style.setProperty('--sf-vw', `${profile.width}px`);
  root.style.setProperty('--sf-vh', `${profile.height}px`);
  root.style.setProperty('--sf-ui-scale', String(profile.uiScale));

  for (const [varName, fallbackValue] of SAFE_AREA_DEFAULTS) {
    if (root.style.getPropertyValue(varName).trim()) continue;
    let computed = '';
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      try {
        computed = window.getComputedStyle(root).getPropertyValue(varName).trim();
      } catch {
        computed = '';
      }
    }
    if (!computed) {
      root.style.setProperty(varName, fallbackValue);
    }
  }
}

function syncViewportProfileNow(): ViewportProfile {
  const next = readCurrentViewportProfile();
  applyViewportProfileToDocument(next);
  if (!profilesEqual(cachedProfile, next)) {
    cachedProfile = next;
    for (const listener of profileListeners) {
      listener();
    }
  }
  return cachedProfile;
}

function attachGlobalListeners(): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let rafHandle: number | null = null;
  const scheduleSync = () => {
    if (typeof window.requestAnimationFrame === 'function') {
      if (rafHandle !== null) return;
      rafHandle = window.requestAnimationFrame(() => {
        rafHandle = null;
        syncViewportProfileNow();
      });
    } else {
      syncViewportProfileNow();
    }
  };

  const onResize = () => {
    syncViewportProfileNow();
  };

  const onOrientationChange = () => {
    syncViewportProfileNow();
    scheduleSync();
  };

  const onVisualViewportResize = () => {
    scheduleSync();
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'touch') {
      if (lastInputWasTouchState !== true) {
        lastInputWasTouchState = true;
        syncViewportProfileNow();
      }
    } else if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
      if (lastInputWasTouchState !== false) {
        lastInputWasTouchState = false;
        syncViewportProfileNow();
      }
    }
  };

  const coarseMedia =
    typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
  const onCoarseMediaChange = () => {
    syncViewportProfileNow();
  };

  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('orientationchange', onOrientationChange, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
  window.visualViewport?.addEventListener('resize', onVisualViewportResize, { passive: true });
  coarseMedia?.addEventListener?.('change', onCoarseMediaChange);

  syncViewportProfileNow();

  return () => {
    if (rafHandle !== null && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafHandle);
      rafHandle = null;
    }
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onOrientationChange);
    window.removeEventListener('pointerdown', onPointerDown, true);
    window.visualViewport?.removeEventListener('resize', onVisualViewportResize);
    coarseMedia?.removeEventListener?.('change', onCoarseMediaChange);
  };
}

export function installViewportProfileObserver(): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  observerRefCount += 1;
  if (!teardownActiveListeners) {
    teardownActiveListeners = attachGlobalListeners();
  } else {
    syncViewportProfileNow();
  }

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    observerRefCount = Math.max(0, observerRefCount - 1);
    if (observerRefCount === 0 && teardownActiveListeners) {
      const cleanup = teardownActiveListeners;
      teardownActiveListeners = null;
      cleanup();
    }
  };
}

export function getCurrentViewportProfile(): ViewportProfile {
  if (typeof window === 'undefined') {
    return SERVER_FALLBACK_PROFILE;
  }
  if (!teardownActiveListeners) {
    const next = readCurrentViewportProfile();
    if (!profilesEqual(cachedProfile, next)) {
      cachedProfile = next;
    }
  }
  return cachedProfile;
}

function subscribeViewportProfile(listener: () => void): () => void {
  profileListeners.add(listener);
  const uninstall = installViewportProfileObserver();
  return () => {
    profileListeners.delete(listener);
    uninstall();
  };
}

function getServerViewportSnapshot(): ViewportProfile {
  return SERVER_FALLBACK_PROFILE;
}

export function useViewportProfile(): ViewportProfile {
  return useSyncExternalStore(
    subscribeViewportProfile,
    getCurrentViewportProfile,
    getServerViewportSnapshot,
  );
}
