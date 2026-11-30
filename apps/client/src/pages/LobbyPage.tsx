import React, { useEffect, useMemo, useState } from 'react';
import {
  MODE_BUDGETS,
  resolveRankTier,
  type DurationMode,
  type ModeStandingSummary,
  type SubjectId,
} from '@pkg/contracts';
import { GameUiIcon } from '../components/GameUiIcons.js';
import { RankBadgeButton, RankEmblemSvg } from '../components/RankBadgeButton.js';
import { RankLadderModal } from '../components/RankLadderModal.js';
import { StatusValueText } from '../components/StatusValueText.js';
import { TacticianPortrait } from '../components/UnitPortrait.js';
import { useAppStore } from '../store/appStore.js';
import {
  formatPointsBalanceDisplay,
  formatStandingBadgeText,
  resolveEffectiveRankScore,
} from '../utils/antiFakeZero.js';
import './lobbyPrep.css';

interface ModeCardMeta {
  readonly mode: DurationMode;
  readonly title: string;
  readonly minutes: number;
  readonly arcSummary: string;
}

const MODE_CARDS: readonly ModeCardMeta[] = [
  {
    mode: 'quick',
    title: '超快',
    minutes: 15,
    arcSummary: '1 专题 · 2 轮学习',
  },
  {
    mode: 'standard',
    title: '标准',
    minutes: 30,
    arcSummary: '2 专题 · 3 轮学习',
  },
  {
    mode: 'deep',
    title: '深度',
    minutes: 60,
    arcSummary: '3 专题 · 6 轮学习',
  },
];

const SUBJECT_OPTIONS: readonly { readonly id: SubjectId; readonly label: string }[] = [
  { id: 'english', label: '英语' },
  { id: 'math', label: '数学' },
];

function CloseIconSvg({ size = 14 }: { readonly size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M3.2 3.2L10.8 10.8M10.8 3.2L3.2 10.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function RoomCodeIconSvg(): React.JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M6.2 2.5L4.8 13.5M11.2 2.5L9.8 13.5M2.6 5.8H13.4M2.2 10.2H13"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CheckIconSvg(): React.JSX.Element {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M2.8 7.3L5.6 10.1L11.2 4.1"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ModeEmblemSvg({ mode, size = 46 }: { readonly mode: DurationMode; readonly size?: number }): React.JSX.Element {
  if (mode === 'quick') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <path
          d="M27 6L12 26H23L20 42L36 21H25L27 6Z"
          fill="rgba(123,185,232,0.22)"
          stroke="#93c8f0"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M9 17L16 14M39 31L32 34"
          stroke="#b4dcf7"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (mode === 'standard') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <polygon
          points="24,5 39,14 39,34 24,43 9,34 9,14"
          fill="rgba(222,197,146,0.20)"
          stroke="#dec592"
          strokeWidth="2"
        />
        <path
          d="M17 31L31 17M25 17H31V23M31 31L17 17"
          stroke="#f2e1bc"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="24" r="3" fill="#93c8f0" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path
        d="M9 32L13 15L20 22L24 10L28 22L35 15L39 32H9Z"
        fill="rgba(194,168,240,0.22)"
        stroke="#c2a8f0"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect x="11" y="34" width="26" height="4" rx="2" fill="#dec592" />
      <circle cx="24" cy="24" r="2.6" fill="#f2e1bc" />
    </svg>
  );
}

function NavIconLearning(): React.JSX.Element {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 6.5C4 5.67 4.67 5 5.5 5H11C11.55 5 12 5.45 12 6V19C12 18.45 11.55 18 11 18H5.5C4.67 18 4 17.33 4 16.5V6.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M20 6.5C20 5.67 19.33 5 18.5 5H13C12.45 5 12 5.45 12 6V19C12 18.45 12.45 18 13 18H18.5C19.33 18 20 17.33 20 16.5V6.5Z"
        stroke="#93c8f0"
        strokeWidth="1.7"
      />
    </svg>
  );
}

function NavIconCollection(): React.JSX.Element {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <polygon
        points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <polygon points="12,7.5 16,12 12,16.5 8,12" stroke="#93c8f0" strokeWidth="1.5" />
    </svg>
  );
}

function NavIconRanking(): React.JSX.Element {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M8 5H16V10C16 12.21 14.21 14 12 14C9.79 14 8 12.21 8 10V5Z"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path d="M8 7H5V9.5C5 10.88 6.12 12 7.5 12H8M16 7H19V9.5C19 10.88 17.88 12 16.5 12H16" stroke="#93c8f0" strokeWidth="1.5" />
      <path d="M12 14V18M8.5 19H15.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function NavIconMall(): React.JSX.Element {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="9" width="16" height="11" rx="2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M12 9V20M4 13H20" stroke="#93c8f0" strokeWidth="1.5" />
      <path d="M12 9C12 6.5 9.5 5 8 6.5C6.5 8 9.5 9 12 9ZM12 9C12 6.5 14.5 5 16 6.5C17.5 8 14.5 9 12 9Z" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function NavIconProfile(): React.JSX.Element {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.6" stroke="currentColor" strokeWidth="1.7" />
      <path d="M5.5 19.5C6.4 16.2 8.9 14.5 12 14.5C15.1 14.5 17.6 16.2 18.5 19.5" stroke="#93c8f0" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function pickHighestStanding(
  standings: readonly ModeStandingSummary[],
  preferredMode: DurationMode,
): ModeStandingSummary | null {
  if (standings.length === 0) return null;
  return standings.reduce((best, cur) => {
    const bestScore = resolveEffectiveRankScore(best);
    const curScore = resolveEffectiveRankScore(cur);
    if (curScore > bestScore) return cur;
    if (curScore === bestScore && cur.durationMode === preferredMode) return cur;
    return best;
  });
}

export function LobbyPage(): React.JSX.Element {
  const {
    authMode,
    profile,
    preferredTacticianId,
    rewardPointsBalance,
    standings,
    dataLoading,
    lobbyState,
    audioBus,
    enterModePrepRoom,
    joinRoomByCode,
    setActiveTab,
    openRedemption,
    openSettings,
    setViewingPrepRoom,
    pushToast,
  } = useAppStore();

  const [selectedMode, setSelectedMode] = useState<DurationMode>(
    () => lobbyState.prepRoom?.durationMode ?? 'standard',
  );
  const [selectedSubject, setSelectedSubject] = useState<SubjectId>(
    () => lobbyState.selfPrefs?.subject ?? lobbyState.prepRoom?.sharedSubject ?? 'english',
  );
  const [modeOverlayOpen, setModeOverlayOpen] = useState<boolean>(false);
  const [codeModalOpen, setCodeModalOpen] = useState<boolean>(false);
  const [rankModalOpen, setRankModalOpen] = useState<boolean>(false);
  const [rankModalMode, setRankModalMode] = useState<DurationMode>('standard');
  const [roomCodeInput, setRoomCodeInput] = useState<string>('');
  const [enteringMode, setEnteringMode] = useState<DurationMode | null>(null);
  const [joiningCode, setJoiningCode] = useState<boolean>(false);

  useEffect(() => {
    if (lobbyState.prepRoom?.durationMode) {
      setSelectedMode(lobbyState.prepRoom.durationMode);
    }
  }, [lobbyState.prepRoom?.durationMode]);

  useEffect(() => {
    if (!modeOverlayOpen && !codeModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        audioBus.emit('onUiFeedback', { kind: 'close' });
        setModeOverlayOpen(false);
        setCodeModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [audioBus, codeModalOpen, modeOverlayOpen]);

  const isOffline = authMode === 'offline_practice';
  const pointsDisplay = formatPointsBalanceDisplay(rewardPointsBalance, {
    loading: dataLoading,
    offline: isOffline,
  });

  const highestStanding = useMemo(
    () => pickHighestStanding(standings, selectedMode),
    [selectedMode, standings],
  );

  const selectedModeMeta = useMemo(
    () => MODE_CARDS.find((c) => c.mode === selectedMode) ?? MODE_CARDS[1]!,
    [selectedMode],
  );

  const openRankModal = (mode: DurationMode) => {
    audioBus.emit('onUiFeedback', { kind: 'open' });
    setRankModalMode(mode);
    setRankModalOpen(true);
  };

  const handleEnterPrepRoom = async (mode: DurationMode) => {
    if (enteringMode) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setEnteringMode(mode);
    setSelectedMode(mode);
    try {
      await enterModePrepRoom(mode, selectedSubject);
      setModeOverlayOpen(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '进入备战房失败', 'error');
    } finally {
      setEnteringMode(null);
    }
  };

  const handleModeCardClick = (mode: DurationMode) => {
    if (selectedMode === mode) {
      void handleEnterPrepRoom(mode);
      return;
    }
    audioBus.emit('onUiFeedback', { kind: 'toggle' });
    setSelectedMode(mode);
  };

  const handleJoinRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = roomCodeInput.trim().toUpperCase();
    if (trimmed.length < 4) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setJoiningCode(true);
    try {
      await joinRoomByCode(trimmed);
      setCodeModalOpen(false);
      setRoomCodeInput('');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '加入房间失败', 'error');
    } finally {
      setJoiningCode(false);
    }
  };

  const hasActivePrepRoom = Boolean(lobbyState.prepRoom);

  return (
    <>
      <div className="sf-lobby-viewport" data-testid="lobby-page">

      <header className="sf-lobby-topbar">
        <div className="sf-season-crest" data-testid="lobby-season-crest">
          <span className="sf-season-crest__emblem" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
              <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" stroke="#f2e1bc" strokeWidth="1.6" />
              <circle cx="10" cy="10" r="2.8" fill="#93c8f0" />
            </svg>
          </span>
          <div className="sf-season-crest__meta">
            <span className="sf-season-crest__brand">SparkField · 灵光之野</span>
            <span className="sf-season-crest__sub">S1 · 光锥之外</span>
          </div>
        </div>

        <div className="sf-lobby-top-right">
          <button
            type="button"
            className="sf-lobby-points-btn"
            onClick={() => openRedemption('lobby')}
            data-testid="lobby-points-capsule"
            title="积分商城"
          >
            <GameUiIcon name="coin" size={15} />
            <strong className="sf-lobby-points-val">
              <StatusValueText value={pointsDisplay} />
            </strong>
            {!isOffline ? <span className="sf-lobby-points-unit">积分</span> : null}
          </button>

          <button
            type="button"
            className="sf-gear-btn"
            onClick={() => openSettings('display')}
            aria-label="打开设置"
            title="系统设置"
            data-testid="open-settings-btn"
          >
            <GameUiIcon name="gear" size={18} />
          </button>
        </div>
      </header>

      <nav className="sf-lobby-nav-rail" aria-label="主大厅功能导航" data-testid="lobby-nav-rail">
        <button
          type="button"
          className="sf-lobby-nav-item"
          onClick={() => setActiveTab('learning')}
          data-testid="dock-tab-learning"
        >
          <span className="sf-lobby-nav-icon">
            <NavIconLearning />
          </span>
          <span>学习中心</span>
        </button>

        <button
          type="button"
          className="sf-lobby-nav-item"
          onClick={() => setActiveTab('encyclopedia')}
          data-testid="dock-tab-encyclopedia"
        >
          <span className="sf-lobby-nav-icon">
            <NavIconCollection />
          </span>
          <span>藏品图鉴</span>
        </button>

        <button
          type="button"
          className="sf-lobby-nav-item"
          onClick={() => setActiveTab('ranking')}
          data-testid="dock-tab-ranking"
        >
          <span className="sf-lobby-nav-icon">
            <NavIconRanking />
          </span>
          <span>排行榜</span>
        </button>

        <button
          type="button"
          className="sf-lobby-nav-item"
          onClick={() => openRedemption('lobby')}
          data-testid="dock-tab-redemption"
        >
          <span className="sf-lobby-nav-icon">
            <NavIconMall />
          </span>
          <span>积分商城</span>
        </button>

        <button
          type="button"
          className="sf-lobby-nav-item"
          onClick={() => setActiveTab('profile')}
          data-testid="dock-tab-profile"
        >
          <span className="sf-lobby-nav-icon">
            <NavIconProfile />
          </span>
          <span>个人档案</span>
        </button>
      </nav>

      <footer className="sf-lobby-bottombar">
        <div className="sf-lobby-bottom-left">
          <button
            type="button"
            className="sf-player-badge"
            onClick={() => setActiveTab('profile')}
            data-testid="lobby-player-card"
          >
            <TacticianPortrait
              tacticianId={preferredTacticianId}
              size="sm"
              alt={profile?.nickname ?? '指挥官'}
            />
            <span className="sf-player-badge__name">
              {profile?.nickname ?? '星港领航员'}
            </span>
          </button>

          <RankBadgeButton
            compact
            standing={highestStanding}
            loading={dataLoading}
            offline={isOffline}
            onClick={() => openRankModal(highestStanding?.durationMode ?? selectedMode)}
            testId="lobby-rank-badge-btn"
          />

          <button
            type="button"
            className="sf-join-code-chip"
            onClick={() => {
              audioBus.emit('onUiFeedback', { kind: 'open' });
              setCodeModalOpen(true);
            }}
            data-testid="open-join-code-btn"
          >
            <RoomCodeIconSvg />
            <span>房间码加入</span>
          </button>
        </div>

        <div className="sf-lobby-action-hub">
          <button
            type="button"
            className="sf-mode-capsule"
            onClick={() => {
              audioBus.emit('onUiFeedback', { kind: 'open' });
              setModeOverlayOpen(true);
            }}
            data-testid="lobby-mode-capsule"
          >
            <span className="sf-mode-capsule__icon">
              <ModeEmblemSvg mode={selectedModeMeta.mode} size={22} />
            </span>
            <span className="sf-mode-capsule__text">
              <span className="sf-mode-capsule__title">
                <span>
                  {selectedModeMeta.title} {selectedModeMeta.minutes}分
                </span>
                <GameUiIcon name="chevronDown" size={14} className="sf-mode-capsule__caret" />
              </span>
              <span className="sf-mode-capsule__sub">
                {selectedSubject === 'english' ? '英语' : '数学'}
              </span>
            </span>
          </button>

          {hasActivePrepRoom ? (
            <button
              type="button"
              className="sf-start-action-btn sf-start-action-btn--resume"
              onClick={() => {
                audioBus.emit('onUiFeedback', { kind: 'click' });
                setViewingPrepRoom(true);
              }}
              data-testid="lobby-resume-prep-btn"
            >
              <span className="sf-start-action__label">回到房间</span>
              <span className="sf-start-action__sub">{lobbyState.prepRoom?.roomCode}</span>
            </button>
          ) : (
            <button
              type="button"
              className="sf-start-action-btn"
              disabled={enteringMode !== null}
              onClick={() => void handleEnterPrepRoom(selectedMode)}
              data-testid="lobby-start-game-btn"
            >
              <span className="sf-start-action__label">
                {enteringMode ? '载入中' : '开始游戏'}
              </span>
              <span className="sf-start-action__sub">
                {selectedModeMeta.title} · {selectedModeMeta.minutes}分
              </span>
            </button>
          )}
        </div>
      </footer>

      <div
        className={`sf-mode-overlay ${modeOverlayOpen ? '' : 'sf-mode-overlay--closed'}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-hidden={!modeOverlayOpen}
        aria-label="选择对局模式"
        data-testid="lobby-mode-overlay"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            audioBus.emit('onUiFeedback', { kind: 'close' });
            setModeOverlayOpen(false);
          }
        }}
      >
        <div className="sf-mode-drawer">
          <div className="sf-mode-drawer__head">
            <h2 className="sf-mode-drawer__title">选择模式</h2>
            <button
              type="button"
              className="sf-ghost-pill-btn"
              onClick={() => {
                audioBus.emit('onUiFeedback', { kind: 'close' });
                setModeOverlayOpen(false);
              }}
              data-testid="close-mode-overlay-btn"
            >
              <CloseIconSvg size={13} />
              <span>关闭</span>
            </button>
          </div>

          <div className="sf-mode-step-bar">
            <span className="sf-step-num">01</span>
            <span className="sf-step-label">选择时长</span>
          </div>

          <div className="sf-mode-emblems-grid" aria-label="对局模式">
            {MODE_CARDS.map((card) => {
              const spec = MODE_BUDGETS.modes[card.mode];
              const standing = standings.find((s) => s.durationMode === card.mode) ?? null;
              const standingDisplay = formatStandingBadgeText(standing, dataLoading, {
                offline: isOffline,
              });
              const emblemTier = isOffline
                ? ('offline' as const)
                : resolveRankTier(resolveEffectiveRankScore(standing)).tierId;
              const isSelected = selectedMode === card.mode;
              const isCurrentRoomMode = lobbyState.prepRoom?.durationMode === card.mode;

              return (
                <button
                  key={card.mode}
                  type="button"
                  className={`sf-emblem-card sf-emblem-card--${card.mode} ${
                    isSelected ? 'sf-emblem-card--selected' : ''
                  }`.trim()}
                  aria-pressed={isSelected}
                  disabled={enteringMode !== null}
                  onClick={() => handleModeCardClick(card.mode)}
                  onDoubleClick={() => void handleEnterPrepRoom(card.mode)}
                  data-testid={`mode-card-${card.mode}`}
                >
                  {isSelected ? (
                    <span className="sf-emblem-check" aria-hidden="true">
                      <CheckIconSvg />
                    </span>
                  ) : null}

                  <div className="sf-emblem-crest">
                    <ModeEmblemSvg mode={card.mode} size={30} />
                  </div>

                  <div className="sf-emblem-title">{card.title}</div>

                  <div className="sf-emblem-duration">
                    <strong>{card.minutes}</strong>
                    <span>分钟</span>
                  </div>

                  <div className="sf-emblem-meta">
                    {card.arcSummary} · {spec.rounds} 场战斗
                  </div>

                  <div className="sf-emblem-footer">
                    <strong
                      className="sf-emblem-rank"
                      data-testid={`lobby-rank-${card.mode}`}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      {!dataLoading ? <RankEmblemSvg tierId={emblemTier} size={18} /> : null}
                      <StatusValueText value={standingDisplay} />
                    </strong>
                    {enteringMode === card.mode ? (
                      <span className="sf-emblem-enter-tag">进入中…</span>
                    ) : isCurrentRoomMode ? (
                      <span className="sf-emblem-enter-tag">当前房间</span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="sf-mode-drawer__footer">
            <div className="sf-prep-control-cluster">
              <span className="sf-step-num">02</span>
              <span className="sf-prep-cluster-label">选择学科</span>
              <div className="sf-seg-group">
                {SUBJECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`sf-seg-btn ${selectedSubject === opt.id ? 'sf-seg-btn--active' : ''}`.trim()}
                    onClick={() => {
                      if (selectedSubject !== opt.id) {
                        audioBus.emit('onUiFeedback', { kind: 'toggle' });
                        setSelectedSubject(opt.id);
                      }
                    }}
                    data-testid={`lobby-subject-${opt.id}`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="sf-gold-btn"
              disabled={enteringMode !== null}
              onClick={() => void handleEnterPrepRoom(selectedMode)}
              data-testid="mode-overlay-confirm-btn"
            >
              {enteringMode
                ? '正在进入…'
                : hasActivePrepRoom
                  ? `切换并进入 ${selectedModeMeta.title} 备战房`
                  : `进入 ${selectedModeMeta.title} 备战房`}
            </button>
          </div>
        </div>
      </div>

      {codeModalOpen ? (
        <div
          className="blc-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="房间码加入"
          data-testid="join-room-code-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              audioBus.emit('onUiFeedback', { kind: 'close' });
              setCodeModalOpen(false);
            }
          }}
        >
          <div className="sf-join-dialog">
            <div className="sf-join-dialog__head">
              <h3 className="sf-join-dialog__title">加入房间</h3>
              <button
                type="button"
                className="sf-ghost-pill-btn sf-join-dialog__close"
                aria-label="关闭"
                onClick={() => {
                  audioBus.emit('onUiFeedback', { kind: 'close' });
                  setCodeModalOpen(false);
                }}
              >
                <CloseIconSvg size={13} />
              </button>
            </div>
            <form
              className="sf-join-dialog__form"
              onSubmit={(e) => void handleJoinRoomSubmit(e)}
            >
              <input
                type="text"
                className="blc-input sf-join-dialog__input"
                placeholder="输入房间码"
                maxLength={10}
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                autoFocus
                data-testid="room-code-input"
              />
              <button
                type="submit"
                className="sf-gold-btn sf-join-dialog__submit"
                disabled={joiningCode || roomCodeInput.trim().length < 4}
                data-testid="confirm-join-code-btn"
              >
                {joiningCode ? '加入中…' : '加入'}
              </button>
            </form>
          </div>
        </div>
      ) : null}
      </div>

      <RankLadderModal
        open={rankModalOpen}
        onClose={() => {
          audioBus.emit('onUiFeedback', { kind: 'close' });
          setRankModalOpen(false);
        }}
        initialMode={rankModalMode}
        standings={standings}
        selfUserId={profile?.userId}
        selfNickname={profile?.nickname}
        isOffline={isOffline}
      />
    </>
  );
}
