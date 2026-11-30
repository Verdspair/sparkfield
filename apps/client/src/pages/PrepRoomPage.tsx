import React, { useEffect, useMemo, useState } from 'react';
import {
  MODE_BUDGETS,
  computeEstimatedEndTimeHHMM,
  type CoursePackManifest,
  type DurationMode,
  type QueueType,
  type SubjectId,
} from '@pkg/contracts';
import { httpClient } from '../api/httpClient.js';
import { GameUiIcon } from '../components/GameUiIcons.js';
import {
  MatchStudyBlueprintCard,
  buildClientStudyBlueprint,
  readPrepBlueprintSeed,
  writePrepBlueprintSeed,
} from '../components/MatchStudyBlueprintCard.js';
import { TacticianPortrait } from '../components/UnitPortrait.js';
import { STARTER_COURSE_PACKS } from '../content/starterPacks.js';
import { TACTICIAN_CATALOG } from '../stage/index.js';
import { useAppStore } from '../store/appStore.js';
import {
  DURATION_MODE_SHORT_LABELS,
  QUEUE_TYPE_LABELS,
} from '../utils/antiFakeZero.js';
import './lobbyPrep.css';

const SHORT_SUBJECT_LABELS: Readonly<Record<SubjectId, string>> = {
  english: '英语',
  math: '数学',
};

const TOTAL_SEATS = 8;

function CopyIconSvg(): React.JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <rect x="4.5" y="4.5" width="7.2" height="7.2" rx="1.4" stroke="currentColor" strokeWidth="1.35" />
      <path d="M9.5 4.5V3.4A1.1 1.1 0 0 0 8.4 2.3H3.4A1.1 1.1 0 0 0 2.3 3.4V8.4A1.1 1.1 0 0 0 3.4 9.5H4.5" stroke="currentColor" strokeWidth="1.35" />
    </svg>
  );
}

function InvitePlusIconSvg(): React.JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 4.5v11M4.5 10h11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function BotSeatIconSvg(): React.JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="4" y="6" width="12" height="9.5" rx="2.4" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10 3.5V6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="7.7" cy="10.6" r="1.1" fill="currentColor" />
      <circle cx="12.3" cy="10.6" r="1.1" fill="currentColor" />
    </svg>
  );
}

function CheckMarkSvg({ size = 10 }: { readonly size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M2.2 6.3L4.9 9L9.8 3.3" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PrepRoomPage(): React.JSX.Element | null {
  const {
    authMode,
    profile,
    preferredTacticianId,
    lobbyState,
    audioBus,
    setActiveTab,
    setViewingPrepRoom,
    openSettings,
    updateRoomSettings,
    updateSelfRoomPrefs,
    startMatchOrQueue,
    cancelMatchQueue,
    leavePrepRoom,
    pushToast,
  } = useAppStore();

  const room = lobbyState.prepRoom;
  const selfPrefs = lobbyState.selfPrefs;
  const [packs, setPacks] = useState<CoursePackManifest[]>(() =>
    STARTER_COURSE_PACKS.map((p) => p.manifest),
  );
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  const [busy, setBusy] = useState<boolean>(false);
  const [blueprintSeed, setBlueprintSeed] = useState<number>(() =>
    room ? readPrepBlueprintSeed(room.roomCode) : 0,
  );

  useEffect(() => {
    if (!room?.roomCode) return;
    setBlueprintSeed(readPrepBlueprintSeed(room.roomCode));
  }, [room?.roomCode]);

  useEffect(() => {
    const id = setInterval(() => setClockNow(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (authMode === 'authenticated') {
      void httpClient
        .getCoursePacks()
        .then((rows) => {
          if (rows.length > 0) setPacks(rows.map((r) => r.manifest));
        })
        .catch(() => undefined);
    }
  }, [authMode]);

  const activeSubject: SubjectId = useMemo(() => {
    if (!room) return 'english';
    if (room.queueType === 'ranked') return room.sharedSubject;
    return selfPrefs?.subject ?? room.sharedSubject;
  }, [room, selfPrefs?.subject]);

  const subjectManifest = useMemo(
    () =>
      packs.find((p) => p.subject === activeSubject) ??
      STARTER_COURSE_PACKS.find((p) => p.manifest.subject === activeSubject)!.manifest,
    [activeSubject, packs],
  );

  const activeTacticianEntry = useMemo(
    () =>
      TACTICIAN_CATALOG.find((t) => t.id === preferredTacticianId) ?? TACTICIAN_CATALOG[0]!,
    [preferredTacticianId],
  );

  const selectedStartNodeId =
    selfPrefs?.learningStartSelections?.[activeSubject] ??
    profile?.learningStartSelections?.[activeSubject] ??
    subjectManifest.knowledgeGraph[0]!.nodeId;

  const blueprint = useMemo(
    () =>
      buildClientStudyBlueprint({
        mode: room?.durationMode ?? 'standard',
        subject: activeSubject,
        startNodeId: selectedStartNodeId,
        seed: blueprintSeed,
      }),
    [activeSubject, blueprintSeed, room?.durationMode, selectedStartNodeId],
  );

  if (!room) return null;

  const isOffline = authMode === 'offline_practice';
  const isSoloView = room.queueType === 'solo' || isOffline;
  const isHost = room.hostUserId === profile?.userId;
  const isIdle = room.status === 'idle';
  const selfMember = room.members.find((m) => m.userId === profile?.userId);
  const allNonHostReady = room.members.every((m) => m.isHost || m.ready);

  const estimatedEndHHMM = computeEstimatedEndTimeHHMM(clockNow, room.plannedTotalSeconds);
  const modeSpec = MODE_BUDGETS.modes[room.durationMode];
  const plannedMinutes = Math.round(room.plannedTotalSeconds / 60);

  const selectedNodeIndex = Math.max(
    0,
    subjectManifest.knowledgeGraph.findIndex((n) => n.nodeId === selectedStartNodeId),
  );
  const selectedNode =
    subjectManifest.knowledgeGraph[selectedNodeIndex] ?? subjectManifest.knowledgeGraph[0]!;
  const resolvedNodeTitle = selectedNode.title;

  const emptySeatCount = Math.max(0, TOTAL_SEATS - room.members.length);

  const handleRerollPack = () => {
    if (!isIdle || busy) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    const nextSeed = blueprintSeed + 1;
    setBlueprintSeed(nextSeed);
    writePrepBlueprintSeed(room.roomCode, nextSeed);
  };

  const handleCopyCode = async () => {
    audioBus.emit('onUiFeedback', { kind: 'click' });
    try {
      await navigator.clipboard.writeText(room.roomCode);
      pushToast(`已复制房间码 ${room.roomCode}`, 'success');
    } catch {
      pushToast(`房间码 ${room.roomCode}`, 'info');
    }
  };

  const handleChangeQueueType = async (qt: QueueType) => {
    if (!isHost || !isIdle || busy || qt === room.queueType) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setBusy(true);
    try {
      await updateRoomSettings({ queueType: qt });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '切换模式失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeDurationMode = async (dm: DurationMode) => {
    if (!isHost || !isIdle || busy || dm === room.durationMode) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setBusy(true);
    try {
      await updateRoomSettings({ durationMode: dm });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '切换时长失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeSubject = async (subj: SubjectId) => {
    if (!isIdle || busy || subj === activeSubject) return;
    if (room.queueType === 'ranked') {
      if (!isHost) return;
      audioBus.emit('onUiFeedback', { kind: 'click' });
      setBusy(true);
      try {
        await updateRoomSettings({ sharedSubject: subj });
      } catch (err) {
        pushToast(err instanceof Error ? err.message : '切换学科失败', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setBusy(true);
    try {
      await updateSelfRoomPrefs({ subject: subj });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '切换学科失败', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePrimaryAction = async () => {
    if (busy) return;
    if (isHost) {
      audioBus.emit('onUiFeedback', { kind: room.status === 'queuing' ? 'close' : 'click' });
    } else if (selfMember) {
      audioBus.emit('onUiFeedback', { kind: 'toggle' });
    }
    setBusy(true);
    try {
      if (isHost) {
        if (room.status === 'queuing') {
          await cancelMatchQueue();
        } else {
          await startMatchOrQueue();
        }
      } else if (selfMember) {
        await updateSelfRoomPrefs({ ready: !selfMember.ready });
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '操作未完成', 'error');
    } finally {
      setBusy(false);
    }
  };

  const isGuestReady = !isHost && Boolean(selfMember?.ready);
  const isHostWaiting = isHost && isIdle && !allNonHostReady;
  const isQueuing = isHost && room.status === 'queuing';

  const primaryLabel = isHost
    ? room.status === 'queuing'
      ? '取消排队'
      : room.queueType === 'solo'
        ? '开始对局'
        : !allNonHostReady
          ? '等待准备'
          : '开始匹配'
    : selfMember?.ready
      ? '取消准备'
      : '准备';

  const primaryToneClass = isQueuing
    ? 'sf-prep-primary-btn--cancel'
    : isGuestReady
      ? 'sf-prep-primary-btn--ready'
      : isHostWaiting
        ? 'sf-prep-primary-btn--waiting'
        : '';

  return (
    <div className="sf-prep-viewport" data-testid="prep-room-page">
      <header className="sf-prep-topbar">
        <div className="sf-prep-topbar__left">
          <button
            type="button"
            className="sf-ghost-pill-btn"
            onClick={() => {
              audioBus.emit('onUiFeedback', { kind: 'click' });
              setViewingPrepRoom(false);
            }}
            data-testid="prep-back-to-lobby-view-btn"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M9.2 3.2L5.4 7L9.2 10.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>返回大厅</span>
          </button>

          <div className="sf-prep-mode-title">
            <strong>
              {DURATION_MODE_SHORT_LABELS[room.durationMode]} · {plannedMinutes} 分钟
            </strong>
            <span>
              {QUEUE_TYPE_LABELS[room.queueType]} · {blueprint.arcCount} 轮学习 · {modeSpec.rounds} 场战斗
            </span>
          </div>

          <button
            type="button"
            className="sf-ghost-pill-btn sf-ghost-pill-btn--danger"
            onClick={() => {
              audioBus.emit('onUiFeedback', { kind: 'close' });
              void leavePrepRoom();
            }}
            data-testid="prep-leave-room-btn"
          >
            离开房间
          </button>
        </div>

        <div className="sf-prep-topbar__right">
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

      <div className="sf-prep-middle">
        <div className="sf-prep-left-wing">
          <div className="sf-prep-host-plate">
            <TacticianPortrait
              tacticianId={preferredTacticianId}
              size="sm"
              alt={activeTacticianEntry.name}
            />
            <div className="sf-prep-host-meta">
              <span className="sf-prep-host-name">{profile?.nickname ?? '星港领航员'}</span>
              <span className="sf-prep-host-sub">{activeTacticianEntry.name}</span>
            </div>
            <div className="sf-prep-host-actions">
              <button
                type="button"
                className="sf-prep-mini-link"
                onClick={() => openSettings('display')}
                data-testid="prep-switch-tactician-btn"
              >
                换领航员
              </button>
              <button
                type="button"
                className="sf-prep-mini-link"
                onClick={() => {
                  setViewingPrepRoom(false);
                  setActiveTab('encyclopedia');
                }}
                data-testid="prep-open-collection-btn"
              >
                藏品
              </button>
            </div>
          </div>
        </div>

        <div className="sf-prep-right-stack">
          <section
            className="sf-prep-roster-panel"
            aria-label="8 个备战席位"
            data-testid="prep-left-roster"
          >
            <div className="sf-prep-roster-head">
              <div className="sf-prep-roster-title">
                <span>备战席位</span>
                <span className="sf-prep-roster-count">
                  {room.members.length} / {TOTAL_SEATS}
                </span>
              </div>

              {!isSoloView ? (
                <div className="sf-prep-room-code" data-testid="prep-room-code-box">
                  <span className="sf-prep-room-code__label">房间码</span>
                  <strong className="sf-prep-room-code__val">{room.roomCode}</strong>
                  <button
                    type="button"
                    className="sf-prep-copy-btn"
                    onClick={() => void handleCopyCode()}
                    data-testid="copy-room-code-btn"
                  >
                    <CopyIconSvg />
                    <span>复制</span>
                  </button>
                </div>
              ) : (
                <div className="sf-prep-solo-note" data-testid="solo-invite-hidden-note">
                  单人 · AI 补位
                </div>
              )}
            </div>

            <div className="sf-seat-grid">
              {room.members.map((member, idx) => {
                const isSelf = member.userId === profile?.userId;
                const isReady = member.isHost || member.ready;
                return (
                  <div
                    key={member.userId}
                    className="sf-seat-card"
                    style={{ animationDelay: `${idx * 30}ms` }}
                    data-testid={`prep-seat-member-${idx}`}
                  >
                    <div
                      className={`sf-seat-ring ${isReady ? 'sf-seat-ring--ready' : ''} ${
                        member.isHost ? 'sf-seat-ring--host' : ''
                      } ${isSelf ? 'sf-seat-ring--self' : ''}`.trim()}
                    >
                      <TacticianPortrait
                        tacticianId={member.tacticianId}
                        size="sm"
                        alt={member.nickname}
                        className="sf-seat-portrait"
                      />
                      <span
                        className={`sf-seat-status-dot ${
                          isReady ? 'sf-seat-status-dot--ok' : ''
                        }`.trim()}
                        title={member.isHost ? '房主已就绪' : member.ready ? '已就绪' : '未准备'}
                      >
                        {isReady ? (
                          <CheckMarkSvg size={10} />
                        ) : (
                          <svg width="8" height="8" viewBox="0 0 8 8" fill="none" aria-hidden="true">
                            <circle cx="4" cy="4" r="1.5" fill="currentColor" />
                          </svg>
                        )}
                      </span>
                    </div>
                    <span className="sf-seat-name">{member.nickname}</span>
                    <span
                      className={`sf-seat-sub ${
                        member.isHost
                          ? 'sf-seat-sub--host'
                          : member.ready
                            ? 'sf-seat-sub--ok'
                            : ''
                      }`.trim()}
                    >
                      {member.isHost ? (
                        <>
                          <GameUiIcon name="star" size={10} />
                          <span>房主</span>
                        </>
                      ) : member.ready ? (
                        '已就绪'
                      ) : (
                        '未准备'
                      )}
                    </span>
                  </div>
                );
              })}

              {Array.from({ length: emptySeatCount }, (_, emptyIdx) => {
                const slotNum = room.members.length + emptyIdx;
                if (isSoloView) {
                  return (
                    <div
                      key={`ai-${slotNum}`}
                      className="sf-seat-card sf-seat-card--empty"
                      style={{ animationDelay: `${slotNum * 30}ms` }}
                    >
                      <div className="sf-seat-ai-ghost" aria-hidden="true">
                        <BotSeatIconSvg />
                      </div>
                      <span className="sf-seat-name sf-seat-name--muted">AI 席位</span>
                      <span className="sf-seat-sub">自动补位</span>
                    </div>
                  );
                }
                return (
                  <div
                    key={`invite-${slotNum}`}
                    className="sf-seat-card sf-seat-card--empty"
                    style={{ animationDelay: `${slotNum * 30}ms` }}
                  >
                    <button
                      type="button"
                      className="sf-seat-invite-btn"
                      onClick={() => void handleCopyCode()}
                      title="复制房间码邀请"
                      aria-label="邀请好友加入空席"
                      data-testid={`prep-invite-slot-${slotNum}`}
                    >
                      <InvitePlusIconSvg />
                    </button>
                    <span className="sf-seat-name sf-seat-name--secondary">邀请好友</span>
                    <span className="sf-seat-sub">空席</span>
                  </div>
                );
              })}
            </div>
          </section>

          <MatchStudyBlueprintCard
            blueprint={blueprint}
            locked={!isIdle || Boolean(lobbyState.acceptPrompt)}
            emphasizing={
              room.status === 'queuing' ||
              room.status === 'accept_check' ||
              Boolean(lobbyState.acceptPrompt)
            }
            onRerollPack={handleRerollPack}
            onOpenChapterSelect={() => openSettings('learning')}
          />
        </div>
      </div>

      <footer
        className="sf-prep-bottom-dock"
        aria-label="备战控制栏"
        data-testid="prep-right-controls"
      >
        <div className="sf-prep-controls-row">
          <div className="sf-prep-control-cluster">
            <span className="sf-prep-cluster-label">时长</span>
            <div className="sf-seg-group">
              {(['quick', 'standard', 'deep'] as const).map((dm) => (
                <button
                  key={dm}
                  type="button"
                  disabled={!isHost || !isIdle || busy}
                  className={`sf-seg-btn ${
                    room.durationMode === dm ? 'sf-seg-btn--active' : ''
                  }`.trim()}
                  onClick={() => void handleChangeDurationMode(dm)}
                  data-testid={`prep-duration-${dm}`}
                >
                  {dm === 'quick' ? '15分' : dm === 'standard' ? '30分' : '60分'}
                </button>
              ))}
            </div>
          </div>

          <div className="sf-prep-control-cluster">
            <span className="sf-prep-cluster-label">队列</span>
            <div className="sf-seg-group">
              {(['ranked', 'casual', 'solo'] as const).map((qt) => {
                const disabledByParty = qt === 'solo' && room.members.length > 1;
                const disabledByOffline = isOffline && qt !== 'solo';
                return (
                  <button
                    key={qt}
                    type="button"
                    disabled={!isHost || !isIdle || busy || disabledByParty || disabledByOffline}
                    className={`sf-seg-btn ${
                      room.queueType === qt ? 'sf-seg-btn--active' : ''
                    }`.trim()}
                    onClick={() => void handleChangeQueueType(qt)}
                    data-testid={`prep-queue-${qt}`}
                  >
                    {QUEUE_TYPE_LABELS[qt]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sf-prep-control-cluster">
            <span className="sf-prep-cluster-label">学科</span>
            <div className="sf-seg-group">
              {(['english', 'math'] as const).map((subj) => {
                const locked = !isIdle || busy || (room.queueType === 'ranked' && !isHost);
                return (
                  <button
                    key={subj}
                    type="button"
                    disabled={locked}
                    className={`sf-seg-btn ${
                      activeSubject === subj ? 'sf-seg-btn--active' : ''
                    }`.trim()}
                    onClick={() => void handleChangeSubject(subj)}
                    data-testid={`prep-shared-subject-${subj}`}
                  >
                    {SHORT_SUBJECT_LABELS[subj]}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            className="sf-prep-chapter-chip"
            onClick={() => openSettings('learning')}
            title={`${resolvedNodeTitle} · 调整起始章节`}
            data-testid="prep-chapter-summary-btn"
          >
            <span className="sf-prep-chapter-chip__tag">起点</span>
            <span className="sf-prep-chapter-chip__text">
              第 {selectedNodeIndex + 1} 节 · {resolvedNodeTitle}
            </span>
            <span className="sf-prep-chapter-chip__icon" aria-hidden="true">
              <GameUiIcon name="edit" size={13} />
            </span>
          </button>
        </div>

        <div className="sf-prep-action-cluster">
          <div className="sf-prep-eta" data-testid="estimated-end-time-box">
            <strong>预计 {estimatedEndHHMM} 结束</strong>
          </div>

          <button
            type="button"
            className={`sf-gold-btn sf-prep-primary-btn ${primaryToneClass}`.trim()}
            disabled={busy || isHostWaiting}
            onClick={() => void handlePrimaryAction()}
            data-testid="prep-primary-action-btn"
          >
            {isGuestReady ? <CheckMarkSvg size={13} /> : null}
            <span>{primaryLabel}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
