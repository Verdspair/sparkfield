import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { DescriptionModeProvider, ensureLearningUiStyles } from '@pkg/learning-ui';
import { GlobalMatchAcceptModal } from './components/GlobalMatchAcceptModal.js';
import { PersistentStageCanvas } from './components/PersistentStageCanvas.js';
import { SettingsModal } from './components/SettingsModal.js';
import { TopRoomBar } from './components/TopRoomBar.js';
import { AuthPage } from './pages/AuthPage.js';
import { LobbyPage } from './pages/LobbyPage.js';
import { PrepRoomPage } from './pages/PrepRoomPage.js';
import {
  installViewportProfileObserver,
  useViewportProfile,
} from './platform/viewportProfile.js';
import { AppStoreProvider, useAppStore } from './store/appStore.js';

const LearningHomePage = lazy(() =>
  import('./pages/LearningHomePage.js').then((m) => ({ default: m.LearningHomePage })),
);
const EncyclopediaPage = lazy(() =>
  import('./pages/EncyclopediaPage.js').then((m) => ({ default: m.EncyclopediaPage })),
);
const RankingPage = lazy(() =>
  import('./pages/RankingPage.js').then((m) => ({ default: m.RankingPage })),
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage.js').then((m) => ({ default: m.ProfilePage })),
);
const RedemptionPage = lazy(() =>
  import('./pages/RedemptionPage.js').then((m) => ({ default: m.RedemptionPage })),
);
const OnboardingModal = lazy(() =>
  import('./onboarding/OnboardingModal.js').then((m) => ({ default: m.OnboardingModal })),
);
const MatchHudOverlay = lazy(() =>
  import('./hud/MatchHudOverlay.js').then((m) => ({ default: m.MatchHudOverlay })),
);
const MatchSummaryModal = lazy(() =>
  import('./hud/MatchSummaryModal.js').then((m) => ({ default: m.MatchSummaryModal })),
);

function RouteLoadingFallback(): React.JSX.Element {
  return (
    <div className="sf-route-fallback">
      <span className="stat-skeleton" style={{ width: 220, height: 22 }} />
    </div>
  );
}

function PortraitLandscapeGuide({
  onDismiss,
}: {
  readonly onDismiss: () => void;
}): React.JSX.Element {
  return (
    <div
      className="sf-portrait-guide-overlay"
      data-testid="portrait-landscape-guide"
      role="dialog"
      aria-modal="false"
      aria-label="横屏视野建议"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding:
          'calc(20px + var(--sf-safe-top, 0px)) calc(18px + var(--sf-safe-right, 0px)) calc(20px + var(--sf-safe-bottom, 0px)) calc(18px + var(--sf-safe-left, 0px))',
        background: 'rgba(9, 15, 28, 0.78)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
      }}
    >
      <div
        className="sf-portrait-guide-card"
        style={{
          width: 'min(340px, 92vw)',
          padding: '22px 20px 18px',
          borderRadius: 'var(--sf-radius-modal, 10px)',
          background:
            'var(--sf-surface-elevated, linear-gradient(180deg, rgba(26, 40, 66, 0.94) 0%, rgba(17, 27, 46, 0.96) 100%))',
          border: '1px solid var(--hairline-accent, rgba(216, 194, 148, 0.28))',
          boxShadow:
            'var(--sf-shadow-modal, inset 0 1px 0 rgba(255, 250, 236, 0.12), 0 18px 46px rgba(4, 9, 20, 0.48))',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 12,
          color: 'var(--text-primary, #f2f5fa)',
        }}
      >
        <svg
          width="64"
          height="52"
          viewBox="0 0 64 52"
          fill="none"
          aria-hidden="true"
          style={{ display: 'block', flexShrink: 0 }}
        >
          <rect
            x="9"
            y="8"
            width="20"
            height="34"
            rx="3.5"
            stroke="#dec592"
            strokeWidth="1.75"
            fill="rgba(222, 197, 146, 0.08)"
          />
          <line
            x1="16"
            y1="38"
            x2="22"
            y2="38"
            stroke="#dec592"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <rect
            x="23"
            y="24"
            width="32"
            height="19"
            rx="3.5"
            stroke="#7bb9e8"
            strokeWidth="1.75"
            strokeDasharray="3.2 2.4"
            fill="rgba(123, 185, 232, 0.08)"
          />
          <path
            d="M34 11C42.5 11 48.5 15 50.2 20.5"
            stroke="#f2e1bc"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M46.5 18.8L50.5 21.2L52.2 16.9"
            stroke="#f2e1bc"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <h3
          style={{
            margin: 0,
            fontSize: 16,
            fontWeight: 600,
            letterSpacing: '0.02em',
            color: 'var(--accent-gold-bright, #f2e1bc)',
          }}
        >
          请横屏以获得完整棋盘视野
        </h3>

        <p
          style={{
            margin: 0,
            fontSize: 13,
            lineHeight: 1.55,
            color: 'var(--text-secondary, #c2cde0)',
          }}
        >
          横屏方向可完整展示战棋盘、备战席与商店槽位，触控排兵布阵更顺手。
        </p>

        <button
          type="button"
          className="sf-portrait-guide-dismiss"
          data-testid="portrait-guide-dismiss-btn"
          onClick={onDismiss}
          style={{
            marginTop: 4,
            minHeight: 44,
            padding: '10px 18px',
            borderRadius: 'var(--sf-radius-pill, 5px)',
            border: '1px solid var(--hairline-accent, rgba(216, 194, 148, 0.34))',
            background: 'rgba(31, 47, 76, 0.78)',
            color: 'var(--text-primary, #f2f5fa)',
            fontSize: 13.5,
            fontWeight: 500,
            cursor: 'pointer',
            width: '100%',
            touchAction: 'manipulation',
          }}
        >
          继续当前方向查看
        </button>
      </div>
    </div>
  );
}

function AppViewportRouter(): React.JSX.Element {
  const {
    authMode,
    entryGatePassed,
    inActiveMatch,
    activeTab,
    viewingPrepRoom,
    redemptionOpen,
    onboardingOpen,
    lobbyState,
    toasts,
    dismissToast,
  } = useAppStore();

  const viewport = useViewportProfile();
  const [portraitGuideDismissed, setPortraitGuideDismissed] = useState(false);
  const quickDismissTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    ensureLearningUiStyles();
    return installViewportProfileObserver();
  }, []);

  useEffect(() => {
    if (!inActiveMatch || viewport.orientation !== 'portrait') {
      setPortraitGuideDismissed(false);
    }
  }, [inActiveMatch, viewport.orientation]);

  useEffect(() => {
    const timers = quickDismissTimersRef.current;
    const activeIds = new Set(toasts.map((t) => t.id));

    for (const [id, handle] of timers.entries()) {
      if (!activeIds.has(id)) {
        window.clearTimeout(handle);
        timers.delete(id);
      }
    }

    for (const toast of toasts) {
      if (toast.tone !== 'info' && toast.tone !== 'success') continue;
      if (timers.has(toast.id)) continue;
      const handle = window.setTimeout(() => {
        timers.delete(toast.id);
        dismissToast(toast.id);
      }, 2200);
      timers.set(toast.id, handle);
    }
  }, [dismissToast, toasts]);

  useEffect(() => {
    const timers = quickDismissTimersRef.current;
    return () => {
      for (const handle of timers.values()) {
        window.clearTimeout(handle);
      }
      timers.clear();
    };
  }, []);

  const visibleToasts = toasts.slice(-2);
  const showStartGate =
    authMode === 'unauthenticated' || (authMode === 'authenticated' && !entryGatePassed);
  const canOpenSettings =
    (authMode === 'authenticated' && entryGatePassed) || authMode === 'offline_practice';
  const showPortraitGuide =
    inActiveMatch &&
    viewport.tier === 'phone' &&
    viewport.orientation === 'portrait' &&
    (viewport.inputMode === 'touch' || viewport.coarsePointer || viewport.maxTouchPoints > 0) &&
    !portraitGuideDismissed;

  return (
    <div className="blc-root">
      <PersistentStageCanvas />

      <div className="blc-ui-layer">
        {authMode === 'booting' ? (
          <div className="blc-auth-viewport" data-testid="boot-loading-screen">
            <div className="ui-metal-frame sf-boot-card">
              <h3 className="sf-boot-card__title">SparkField · 灵光之野</h3>
              <span className="stat-skeleton" style={{ width: '78%', height: 14 }} />
            </div>
          </div>
        ) : showStartGate ? (
          <AuthPage />
        ) : inActiveMatch ? (
          <Suspense fallback={<RouteLoadingFallback />}>
            <MatchHudOverlay />
            <MatchSummaryModal />
          </Suspense>
        ) : onboardingOpen ? (
          <Suspense fallback={<RouteLoadingFallback />}>
            <OnboardingModal />
          </Suspense>
        ) : (
          <>
            <TopRoomBar />

            <Suspense fallback={<RouteLoadingFallback />}>
              {redemptionOpen ? (
                <RedemptionPage />
              ) : activeTab === 'lobby' ? (
                viewingPrepRoom && lobbyState.prepRoom ? (
                  <PrepRoomPage />
                ) : (
                  <LobbyPage />
                )
              ) : activeTab === 'learning' ? (
                <LearningHomePage />
              ) : activeTab === 'encyclopedia' ? (
                <EncyclopediaPage />
              ) : activeTab === 'ranking' ? (
                <RankingPage />
              ) : (
                <ProfilePage />
              )}
            </Suspense>

            <GlobalMatchAcceptModal />
          </>
        )}
      </div>

      {showPortraitGuide ? (
        <PortraitLandscapeGuide onDismiss={() => setPortraitGuideDismissed(true)} />
      ) : null}

      {canOpenSettings ? <SettingsModal /> : null}

      {visibleToasts.length > 0 ? (
        <div className="blc-toast-stack" aria-live="polite" data-testid="toast-banner-stack">
          {visibleToasts.map((t) => (
            <div key={t.id} className="blc-toast" data-tone={t.tone}>
              <span className="blc-toast__dot" aria-hidden="true" />
              <span className="blc-toast__text">{t.text}</span>
              <button
                type="button"
                className="blc-toast__close"
                aria-label="关闭提示"
                onClick={() => dismissToast(t.id)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function App(): React.JSX.Element {
  return (
    <DescriptionModeProvider>
      <AppStoreProvider>
        <AppViewportRouter />
      </AppStoreProvider>
    </DescriptionModeProvider>
  );
}
