import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CoursePackManifest,
  LessonStepKind,
  SubjectId,
} from '@pkg/contracts';
import {
  QuestionStepCard,
  type LessonStepProgressItem,
  type QuestionAnswerSubmission,
  type QuestionFeedbackView,
} from '@pkg/learning-ui';
import {
  httpClient,
  type DirectLearningSessionView,
  type LearningDashboardResponse,
} from '../api/httpClient.js';
import { SubpageShell } from '../components/SubpageShell.js';
import { STARTER_COURSE_PACKS } from '../content/starterPacks.js';
import {
  OfflineDirectLearningSession,
  buildOfflineLearningDashboard,
  getUnsyncedOfflineAttemptCount,
  syncPendingOfflineAttemptsToServer,
} from '../offline/offlinePracticeController.js';
import { useAppStore } from '../store/appStore.js';
import './subpages.css';

const STEP_LABELS: Readonly<Record<LessonStepKind, string>> = {
  material: '例题',
  practice: '练习',
  resource_check: '检验',
  remediation: '纠错',
  verification: '巩固',
};

const SHORT_SUBJECT: Readonly<Record<SubjectId, string>> = {
  english: '英语',
  math: '数学',
};

function resolveChapterTitle(
  packs: readonly CoursePackManifest[],
  subject: SubjectId,
  nodeId: string,
): string {
  const pack = packs.find((p) => p.subject === subject);
  const found = pack?.knowledgeGraph.find((n) => n.nodeId === nodeId);
  if (found) return found.title;
  return pack?.knowledgeGraph[0]?.title ?? '基础章节';
}

function isExamTrackChapter(nodeId: string, index: number): boolean {
  const match = /(?:^|_)(?:MATH|ENG)_N(\d+)/i.exec(nodeId) ?? /_N(\d+)/i.exec(nodeId);
  if (match) {
    return Number(match[1]) >= 7;
  }
  return index >= 6;
}

export function LearningHomePage(): React.JSX.Element {
  const {
    authMode,
    profile,
    lobbyState,
    audioBus,
    enterModePrepRoom,
    updateRoomSettings,
    updateSelfRoomPrefs,
    patchUserProfile,
    refreshMeAndLobby,
    setActiveTab,
    setViewingPrepRoom,
    setExternalLearningOverlay,
    pushToast,
  } = useAppStore();

  const isOffline = authMode === 'offline_practice';

  const [dashboard, setDashboard] = useState<LearningDashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [focusSubject, setFocusSubject] = useState<SubjectId>('english');
  const [unsyncedCount, setUnsyncedCount] = useState<number>(0);
  const [syncingOffline, setSyncingOffline] = useState<boolean>(false);

  const [directSession, setDirectSession] = useState<DirectLearningSessionView | null>(null);
  const [questionCursor, setQuestionCursor] = useState<number>(0);
  const [latestFeedback, setLatestFeedback] = useState<QuestionFeedbackView | null>(null);
  const [startingDirect, setStartingDirect] = useState<boolean>(false);
  const [directActionBusy, setDirectActionBusy] = useState<boolean>(false);
  const directEpochRef = useRef(0);
  const directInFlightRef = useRef(false);
  const offlineSessionRef = useRef<OfflineDirectLearningSession | null>(null);

  useEffect(() => () => {
    directEpochRef.current += 1;
  }, [authMode, profile?.userId, profile?.sessionEpoch]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      if (isOffline) {
        const localDash = await buildOfflineLearningDashboard();
        setDashboard(localDash);
        if (localDash.nextRecommendation) {
          setFocusSubject(localDash.nextRecommendation.subject);
        }
      } else {
        const [dash, pendingCnt] = await Promise.all([
          httpClient.getLearningDashboard(),
          getUnsyncedOfflineAttemptCount(profile?.userId ?? ''),
        ]);
        setDashboard(dash);
        setUnsyncedCount(pendingCnt);
        if (dash.nextRecommendation) {
          setFocusSubject(dash.nextRecommendation.subject);
        }
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '读取学习记录失败', 'warning');
      const fallback = await buildOfflineLearningDashboard(isOffline ? undefined : profile?.userId);
      setDashboard(fallback);
    } finally {
      setLoading(false);
    }
  }, [isOffline, profile?.userId, pushToast]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    setExternalLearningOverlay('standalone-direct-learning', Boolean(directSession));
    return () => setExternalLearningOverlay('standalone-direct-learning', false);
  }, [directSession, setExternalLearningOverlay]);

  const packs: CoursePackManifest[] = useMemo(() => {
    if (dashboard && dashboard.coursePacks.length > 0) {
      return dashboard.coursePacks.map((c) => c.manifest);
    }
    return STARTER_COURSE_PACKS.map((p) => p.manifest);
  }, [dashboard]);

  const focusPack = useMemo(
    () => packs.find((p) => p.subject === focusSubject) ?? packs[0] ?? null,
    [focusSubject, packs],
  );

  const activeChapterInfo = useMemo(() => {
    if (!focusPack) {
      return { title: '基础章节', index: 0, total: 1 };
    }
    const rec = dashboard?.nextRecommendation;
    const targetNodeId =
      rec && rec.subject === focusSubject
        ? rec.knowledgeNode
        : (profile?.learningStartSelections?.[focusSubject] ??
          focusPack.knowledgeGraph[0]?.nodeId ??
          '');
    const idx = Math.max(
      0,
      focusPack.knowledgeGraph.findIndex((n) => n.nodeId === targetNodeId),
    );
    return {
      title: resolveChapterTitle(packs, focusSubject, targetNodeId),
      index: idx,
      total: Math.max(1, focusPack.knowledgeGraph.length),
    };
  }, [dashboard?.nextRecommendation, focusPack, focusSubject, packs, profile?.learningStartSelections]);

  const dueNodeKeys = useMemo(() => {
    const set = new Set<string>();
    for (const card of dashboard?.dueReviews ?? []) {
      set.add(`${card.subject}:${card.knowledgeNode}`);
    }
    return set;
  }, [dashboard?.dueReviews]);

  const wrongNodeKeys = useMemo(() => {
    const set = new Set<string>();
    for (const att of dashboard?.wrongQuestions ?? []) {
      set.add(`${att.subject}:${att.knowledge_node}`);
    }
    return set;
  }, [dashboard?.wrongQuestions]);

  const handleStartStandalone = async (subjectOverride?: SubjectId) => {
    if (directInFlightRef.current) return;
    audioBus.emit('onUiFeedback', { kind: 'open' });
    const epoch = ++directEpochRef.current;
    directInFlightRef.current = true;
    const subj = subjectOverride ?? focusSubject;
    setStartingDirect(true);
    try {
      setLatestFeedback(null);
      setQuestionCursor(0);
      if (isOffline) {
        const local = await OfflineDirectLearningSession.create({
          mode: 'standard',
          subject: subj,
          learningStartSelections: profile?.learningStartSelections,
        });
        if (epoch !== directEpochRef.current) return;
        offlineSessionRef.current = local;
        setDirectSession(local.toView());
      } else {
        const session = await httpClient.startStandaloneLearning({
          mode: 'standard',
          nodeIndex: 0,
          selectedSubjects: [subj],
        });
        if (epoch !== directEpochRef.current) return;
        offlineSessionRef.current = null;
        setDirectSession(session);
      }
    } catch (err) {
      if (epoch === directEpochRef.current) {
        pushToast(err instanceof Error ? err.message : '启动练习失败', 'error');
      }
    } finally {
      if (epoch === directEpochRef.current) {
        directInFlightRef.current = false;
        setStartingDirect(false);
      }
    }
  };

  const handleBringIntoGame = async (subjectOverride?: SubjectId, startNodeId?: string) => {
    audioBus.emit('onUiFeedback', { kind: 'click' });
    const subj = subjectOverride ?? focusSubject;
    try {
      if (startNodeId) {
        const nextStarts = {
          ...(profile?.learningStartSelections ?? {}),
          [subj]: startNodeId,
        };
        await patchUserProfile({ learningStartSelections: nextStarts });
      }

      const room = lobbyState.prepRoom;
      if (!room) {
        await enterModePrepRoom('standard', subj);
        return;
      }

      const isHost = room.hostUserId === profile?.userId;
      if (room.status !== 'idle') {
        setActiveTab('lobby');
        setViewingPrepRoom(true);
        pushToast('房间正在匹配中，已返回备战房', 'info');
        return;
      }

      if (room.queueType === 'ranked') {
        if (isHost && room.sharedSubject !== subj) {
          await updateRoomSettings({ sharedSubject: subj });
        } else if (!isHost && room.sharedSubject !== subj) {
          pushToast(`排位房已锁定为${SHORT_SUBJECT[room.sharedSubject]}`, 'info');
        }
      } else {
        await updateSelfRoomPrefs({
          subject: subj,
          ...(startNodeId
            ? {
                learningStartSelections: {
                  ...(lobbyState.selfPrefs?.learningStartSelections ?? {}),
                  [subj]: startNodeId,
                },
              }
            : {}),
        });
      }

      setActiveTab('lobby');
      setViewingPrepRoom(true);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '进入备战房失败', 'error');
    }
  };

  const handleSelectStartNode = async (subj: SubjectId, nodeId: string, nodeTitle: string) => {
    audioBus.emit('onUiFeedback', { kind: 'click' });
    try {
      const next = {
        ...(profile?.learningStartSelections ?? {}),
        [subj]: nodeId,
      };
      if (lobbyState.prepRoom && lobbyState.prepRoom.status === 'idle') {
        await updateSelfRoomPrefs({ learningStartSelections: next });
      } else {
        await patchUserProfile({ learningStartSelections: next });
      }
      pushToast(`起点已设为：${nodeTitle}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '更新起点失败', 'error');
    }
  };

  const handleStartChapterPractice = async (subj: SubjectId, nodeId: string) => {
    if (directInFlightRef.current) return;
    if (!isOffline) {
      try {
        const currentSelected = profile?.learningStartSelections?.[subj];
        if (currentSelected !== nodeId) {
          const next = {
            ...(profile?.learningStartSelections ?? {}),
            [subj]: nodeId,
          };
          if (lobbyState.prepRoom && lobbyState.prepRoom.status === 'idle') {
            await updateSelfRoomPrefs({ learningStartSelections: next });
          } else {
            await patchUserProfile({ learningStartSelections: next });
          }
        }
      } catch (err) {
        pushToast(err instanceof Error ? err.message : '更新章节起点失败，继续进入练习', 'warning');
      }
    }
    await handleStartStandalone(subj);
  };

  const handleSyncOffline = async () => {
    if (syncingOffline) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    setSyncingOffline(true);
    try {
      const res = await syncPendingOfflineAttemptsToServer(profile?.userId ?? '');
      pushToast(
        res.legacyCount > 0
          ? `已同步 ${res.syncedCount} 条；${res.legacyCount} 条旧记录缺原始答案，已保留`
          : `已同步 ${res.syncedCount} 条本地记录`,
        res.legacyCount > 0 ? 'warning' : 'success',
      );
      await loadDashboard();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '同步失败', 'error');
    } finally {
      setSyncingOffline(false);
    }
  };

  const handleCloseDirect = () => {
    audioBus.emit('onUiFeedback', { kind: 'close' });
    directEpochRef.current += 1;
    directInFlightRef.current = false;
    offlineSessionRef.current = null;
    setDirectActionBusy(false);
    setDirectSession(null);
    setLatestFeedback(null);
    setQuestionCursor(0);
    void loadDashboard();
    if (!isOffline) {
      void refreshMeAndLobby().catch((err) =>
        pushToast(err instanceof Error ? err.message : '刷新学习记录失败', 'warning'),
      );
    }
  };

  const handleDirectSubmit = async (sub: QuestionAnswerSubmission) => {
    if (!directSession || directInFlightRef.current) return;
    const epoch = directEpochRef.current;
    directInFlightRef.current = true;
    setDirectActionBusy(true);
    try {
      const payload = {
        answer: sub.answer,
        status: sub.status,
        questionId: sub.questionId,
        hintUsed: sub.hintUsed,
      };
      const res = offlineSessionRef.current
        ? await offlineSessionRef.current.submit(sub.questionId, payload)
        : await httpClient.submitStandaloneAnswer({
            sessionId: directSession.sessionId,
            questionId: sub.questionId,
            submission: payload,
          });
      if (epoch !== directEpochRef.current) return;
      setLatestFeedback({
        questionId: res.feedback.questionId,
        isCorrect: res.feedback.isCorrect,
        isSkipped: res.feedback.isSkipped,
        quality: res.feedback.quality,
        explanationMd: res.feedback.explanationMd,
        stepResults: res.feedback.stepResults.map((s) => ({
          stepId: s.stepId,
          isCorrect: s.isCorrect,
        })),
      });
      if (!res.feedback.isSkipped) {
        audioBus.emit('onLearningFeedback', { correct: res.feedback.isCorrect });
      }
      setDirectSession(res.session);
    } catch (err) {
      if (epoch === directEpochRef.current) {
        pushToast(err instanceof Error ? err.message : '提交失败', 'error');
      }
    } finally {
      if (epoch === directEpochRef.current) {
        directInFlightRef.current = false;
        setDirectActionBusy(false);
      }
    }
  };

  const handleDirectNext = async () => {
    if (!directSession || directInFlightRef.current) return;
    audioBus.emit('onUiFeedback', { kind: 'click' });
    const questions = directSession.currentStep.kind === 'remediation'
      ? []
      : directSession.currentStep.questions;
    if (questions.length > 0 && questionCursor < questions.length - 1) {
      setLatestFeedback(null);
      setQuestionCursor((c) => c + 1);
      return;
    }

    if (directSession.completed) {
      const granted = directSession.result?.rewardPointsGranted ?? 0;
      handleCloseDirect();
      if (granted > 0) {
        pushToast(`已完成练习，+${granted} 积分`, 'success');
      }
      return;
    }

    const epoch = directEpochRef.current;
    directInFlightRef.current = true;
    setDirectActionBusy(true);
    try {
      const nextView = offlineSessionRef.current
        ? await offlineSessionRef.current.advance()
        : await httpClient.advanceStandaloneStep(directSession.sessionId);
      if (epoch !== directEpochRef.current) return;
      setDirectSession(nextView);
      setLatestFeedback(null);
      setQuestionCursor(0);
    } catch (err) {
      if (epoch === directEpochRef.current) {
        pushToast(err instanceof Error ? err.message : '推进步骤失败', 'error');
      }
    } finally {
      if (epoch === directEpochRef.current) {
        directInFlightRef.current = false;
        setDirectActionBusy(false);
      }
    }
  };

  if (directSession) {
    const step = directSession.currentStep;
    const questions = step.kind === 'remediation' ? [] : step.questions;
    const activeQuestion =
      questions.length > 0
        ? questions[Math.min(questionCursor, questions.length - 1)] ?? null
        : null;
    const materialMd = step.materials.map((m) => m.materialMd).join('\n\n---\n\n');
    const remediationItems = step.corrections.map((c, idx) => ({
      questionId: c.questionId,
      stemMd: `第 ${idx + 1} 题复盘`,
      explanationMd: c.explanationMd,
    }));

    const stepsProgress: LessonStepProgressItem[] = directSession.steps.map((s, idx) => ({
      kind: s.kind,
      label: STEP_LABELS[s.kind],
      status:
        directSession.completed || idx < directSession.stepIndex
          ? 'done'
          : idx === directSession.stepIndex
            ? 'active'
            : 'upcoming',
    }));

    return (
      <div
        className="learning-briefing-backdrop sf-learning-overlay-backdrop"
        data-testid="standalone-learning-overlay"
      >
        <div className="learning-briefing-modal sf-learning-overlay-modal">
          <div className="blc-standalone-topstrip sf-learning-overlay-topstrip">
            <div className="sf-learning-overlay-title">
              <strong>独立练习</strong>
              <span className="sf-learning-overlay-subject">{SHORT_SUBJECT[focusSubject]}</span>
            </div>

            <div className="sf-learning-overlay-actions">
              {directSession.completed && directSession.result ? (
                <span className="sf-learning-points-badge" data-testid="standalone-points-result">
                  {isOffline
                    ? '已完成'
                    : directSession.result.rewardPointsGranted > 0
                      ? `+${directSession.result.rewardPointsGranted} 积分`
                      : '已完成'}
                </span>
              ) : null}
              <button
                type="button"
                className="lui-btn lui-btn--ghost sf-learning-close-btn"
                onClick={handleCloseDirect}
                data-testid="close-standalone-learning-btn"
              >
                <span>结束</span>
                <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path
                    d="M3 3L11 11M11 3L3 11"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>
          </div>

          <div className="sf-learning-overlay-body">
            <QuestionStepCard
              stepKind={step.kind}
              stepsProgress={stepsProgress}
              question={activeQuestion}
              questionIndex={questionCursor}
              totalQuestions={questions.length}
              lessonMaterialMd={materialMd}
              remediationItems={remediationItems}
              feedback={latestFeedback}
              busy={directActionBusy}
              sharedRemainingSeconds={null}
              variant="overlay"
              audioBus={audioBus}
              nextStepLabel={
                questions.length > 0 && questionCursor < questions.length - 1
                  ? '下一题'
                  : directSession.completed
                    ? '完成'
                    : '下一步'
              }
              onSubmitAnswer={(s) => void handleDirectSubmit(s)}
              onSkipQuestion={(s) => void handleDirectSubmit(s)}
              onAdvanceStep={() => void handleDirectNext()}
            />
          </div>
        </div>
      </div>
    );
  }

  const dueCount = dashboard?.dueReviews.length ?? null;
  const wrongCount = dashboard?.wrongQuestions.length ?? null;
  const focusPackNodes = focusPack?.knowledgeGraph ?? [];
  const currentStartNodeId = focusPack
    ? (profile?.learningStartSelections?.[focusPack.subject] ??
      focusPack.knowledgeGraph[0]?.nodeId ??
      '')
    : '';
  const currentStartIdx = focusPack
    ? Math.max(
        0,
        focusPack.knowledgeGraph.findIndex((n) => n.nodeId === currentStartNodeId),
      )
    : 0;

  const chapterEntries = focusPack
    ? focusPackNodes.map((node, idx) => {
        const nodeKey = `${focusPack.subject}:${node.nodeId}`;
        const isStart = currentStartNodeId === node.nodeId;
        const isDue = dueNodeKeys.has(nodeKey);
        const isWrong = wrongNodeKeys.has(nodeKey);
        const isMastered = idx < currentStartIdx && !isDue && !isWrong;
        const masteryPct = isMastered ? 100 : isDue || isWrong ? 65 : isStart ? 35 : 0;
        return {
          node,
          idx,
          chapterNumber: idx + 1,
          isStart,
          isDue,
          isWrong,
          isMastered,
          masteryPct,
          isExamTrack: isExamTrackChapter(node.nodeId, idx),
        };
      })
    : [];

  const foundationalChapters = chapterEntries.filter((c) => !c.isExamTrack);
  const examTrackChapters = chapterEntries.filter((c) => c.isExamTrack);

  const overallMasteryPct =
    chapterEntries.length > 0
      ? Math.round(
          chapterEntries.reduce((sum, item) => sum + item.masteryPct, 0) / chapterEntries.length,
        )
      : 0;

  const subjectSwitcher = (
    <div className="sf-subject-switch" role="group" aria-label="学科切换">
      {(['english', 'math'] as const).map((s) => (
        <button
          key={s}
          type="button"
          className={`sf-subject-switch__btn ${focusSubject === s ? 'sf-subject-switch__btn--active' : ''}`}
          aria-pressed={focusSubject === s}
          onClick={() => {
            if (focusSubject !== s) {
              audioBus.emit('onUiFeedback', { kind: 'toggle' });
              setFocusSubject(s);
            }
          }}
          data-testid={`learning-focus-${s}`}
        >
          {SHORT_SUBJECT[s]}
        </button>
      ))}
    </div>
  );

  const renderChapterGrid = (
    items: readonly (typeof chapterEntries)[number][],
    trackTone: 'foundation' | 'exam',
  ) => (
    <div className="sf-chapter-grid">
      {items.map((item) => {
        const statusLabel = item.isDue
          ? '待复习'
          : item.isWrong
            ? '待巩固'
            : item.isMastered
              ? '已掌握'
              : item.isStart
                ? '进行中'
                : '未开始';
        const statusClass = item.isDue
          ? 'sf-chapter-status--due'
          : item.isWrong
            ? 'sf-chapter-status--wrong'
            : item.isMastered
              ? 'sf-chapter-status--done'
              : item.isStart
                ? 'sf-chapter-status--active'
                : 'sf-chapter-status--idle';

        return (
          <article
            key={item.node.nodeId}
            className={`sf-chapter-card ${
              item.isStart ? 'sf-chapter-card--active' : ''
            } ${trackTone === 'exam' ? 'sf-chapter-card--exam' : ''}`.trim()}
          >
            <div className="sf-chapter-card__head">
              <span className="sf-chapter-card__num">
                第 {String(item.chapterNumber).padStart(2, '0')} 章
              </span>
              <span className={`sf-chapter-status ${statusClass}`}>{statusLabel}</span>
            </div>

            <h4 className="sf-chapter-card__title">{item.node.title}</h4>

            <div className="sf-chapter-progress">
              <div className="sf-chapter-progress__track" aria-hidden="true">
                <div
                  className={`sf-chapter-progress__fill ${
                    item.isMastered
                      ? 'sf-chapter-progress__fill--done'
                      : trackTone === 'exam'
                        ? 'sf-chapter-progress__fill--exam'
                        : ''
                  }`.trim()}
                  style={{ width: `${item.masteryPct}%` }}
                />
              </div>
              <span className="sf-chapter-progress__pct">{item.masteryPct}%</span>
            </div>

            <div className="sf-chapter-card__footer">
              {item.isStart ? (
                <span className="sf-chapter-start-label">当前起点</span>
              ) : (
                <button
                  type="button"
                  className="sf-chapter-link-btn"
                  onClick={() =>
                    void handleSelectStartNode(
                      focusPack!.subject,
                      item.node.nodeId,
                      item.node.title,
                    )
                  }
                >
                  设为起点
                </button>
              )}

              <button
                type="button"
                className="sf-chapter-practice-btn"
                disabled={startingDirect}
                onClick={() =>
                  void handleStartChapterPractice(focusPack!.subject, item.node.nodeId)
                }
              >
                专项练习
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );

  const hasDueReviews = Boolean(dashboard && dashboard.dueReviews.length > 0);

  return (
    <SubpageShell
      title="学习中心"
      testId="learning-home-page"
      headerActions={subjectSwitcher}
    >
      <div className="sf-learning-container">
        {!isOffline && unsyncedCount > 0 ? (
          <div className="sf-learning-sync-bar" data-testid="offline-sync-banner">
            <span>本地有 {unsyncedCount} 条学习记录待同步</span>
            <button
              type="button"
              className="sf-learning-quiet-btn"
              disabled={syncingOffline}
              onClick={() => void handleSyncOffline()}
              data-testid="sync-offline-attempts-btn"
            >
              {syncingOffline ? '同步中…' : '立即同步'}
            </button>
          </div>
        ) : null}

        <section className="sf-learning-workbench" aria-label="学习工作台总览">
          <div className="sf-learning-workbench__info">
            <div className="sf-learning-workbench__eyebrow">
              <span>学习工作台</span>
              <span aria-hidden="true">·</span>
              <span>{SHORT_SUBJECT[focusSubject]}</span>
              {focusPack ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>共 {focusPack.itemCount} 题</span>
                </>
              ) : null}
            </div>

            <h2 className="sf-learning-workbench__title">
              {loading ? (
                <span className="stat-skeleton" style={{ width: 220 }} />
              ) : (
                activeChapterInfo.title
              )}
            </h2>

            <div className="sf-workbench-mastery">
              <div className="sf-workbench-mastery__meta">
                <span>
                  当前进度：第 {activeChapterInfo.index + 1} / {activeChapterInfo.total} 章
                </span>
                <span>掌握度 {overallMasteryPct}%</span>
              </div>
              <div className="sf-workbench-mastery__track" aria-hidden="true">
                <div
                  className="sf-workbench-mastery__fill"
                  style={{ width: `${Math.max(6, overallMasteryPct)}%` }}
                />
              </div>
            </div>

            <div className="sf-workbench-stats">
              <div className="sf-workbench-stat">
                <span>今日待复习</span>
                <strong data-testid="due-reviews-count">
                  {loading ? <span className="stat-skeleton" /> : (dueCount ?? '—')}
                </strong>
              </div>
              <div className="sf-workbench-stat">
                <span>待巩固错题</span>
                <strong>
                  {loading ? <span className="stat-skeleton" /> : (wrongCount ?? '—')}
                </strong>
              </div>
              <div className="sf-workbench-stat">
                <span>已设起点</span>
                <strong>第 {activeChapterInfo.index + 1} 章</strong>
              </div>
            </div>
          </div>

          <div className="sf-learning-workbench__actions">
            <button
              type="button"
              className="sf-learning-primary-cta"
              disabled={startingDirect}
              onClick={() => void handleStartStandalone()}
              data-testid="direct-standalone-study-btn"
            >
              {startingDirect
                ? '准备中…'
                : dueCount && dueCount > 0
                  ? '开始今日复习'
                  : '进入独立练习'}
            </button>

            <button
              type="button"
              className="sf-learning-quiet-btn"
              onClick={() => void handleBringIntoGame()}
              data-testid="bring-into-game-study-btn"
            >
              带入对局练习
            </button>
          </div>
        </section>

        <section className="sf-learning-panel" data-testid="course-pack-catalog">
          <div className="sf-learning-panel__head">
            <div>
              <h3 className="sf-learning-panel__title">章节地图</h3>
              {focusPack ? (
                <p className="sf-learning-panel__sub">{focusPack.title}</p>
              ) : null}
            </div>
            <span className="sf-learning-panel__meta">
              {SHORT_SUBJECT[focusSubject]} · {chapterEntries.length} 章
            </span>
          </div>

          {foundationalChapters.length > 0 ? (
            <div className="sf-chapter-section">
              <div className="sf-chapter-section__head">
                <h4 className="sf-chapter-section__title">
                  基础夯实（第 1–{foundationalChapters.length} 章）
                </h4>
                <span className="sf-chapter-section__hint">
                  核心概念、高频方法与稳态巩固
                </span>
              </div>
              {renderChapterGrid(foundationalChapters, 'foundation')}
            </div>
          ) : null}

          {examTrackChapters.length > 0 ? (
            <div className="sf-chapter-section sf-chapter-section--exam">
              <div className="sf-chapter-section__head">
                <h4 className="sf-chapter-section__title">
                  考场接轨专题（第 {examTrackChapters[0]!.chapterNumber}–
                  {examTrackChapters[examTrackChapters.length - 1]!.chapterNumber} 章 · 真题实战）
                </h4>
                <span className="sf-chapter-section__hint">
                  综合题型拆解、限时节奏与考场迁移
                </span>
              </div>
              {renderChapterGrid(examTrackChapters, 'exam')}
            </div>
          ) : null}
        </section>

        <div
          className={`sf-learning-secondary-grid ${
            hasDueReviews ? 'sf-learning-secondary-grid--two' : ''
          }`.trim()}
        >
          {hasDueReviews && dashboard ? (
            <section className="sf-learning-panel" data-testid="fsrs-due-list">
              <div className="sf-learning-panel__head">
                <h3 className="sf-learning-panel__title">
                  今日复习队列 ({dashboard.dueReviews.length})
                </h3>
                <span className="sf-learning-panel__meta">间隔记忆优先</span>
              </div>
              <div className="sf-quiet-list">
                {dashboard.dueReviews.map((card) => (
                  <div
                    key={`${card.subject}:${card.familyId}`}
                    className="sf-quiet-row"
                  >
                    <div className="sf-quiet-row__text">
                      <span className="sf-quiet-row__tag">{SHORT_SUBJECT[card.subject]}</span>
                      <strong>
                        {resolveChapterTitle(packs, card.subject, card.knowledgeNode)}
                      </strong>
                    </div>
                    <button
                      type="button"
                      className="sf-chapter-practice-btn"
                      onClick={() => void handleStartStandalone(card.subject)}
                    >
                      开始复习
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="sf-learning-panel" data-testid="wrong-questions-archive">
            <div className="sf-learning-panel__head">
              <h3 className="sf-learning-panel__title">错题归档</h3>
              <span className="sf-learning-panel__meta">
                {loading ? '读取中' : `${wrongCount ?? 0} 条`}
              </span>
            </div>
            {loading ? (
              <div style={{ padding: 12 }}>
                <span className="stat-skeleton" style={{ width: '100%', height: 64 }} />
              </div>
            ) : !dashboard || dashboard.wrongQuestions.length === 0 ? (
              <div className="sf-learning-empty">
                <svg width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                  <circle
                    cx="24"
                    cy="24"
                    r="18"
                    stroke="rgba(180, 198, 226, 0.28)"
                    strokeWidth="1.4"
                    strokeDasharray="3 3"
                  />
                  <path
                    d="M17 24.5L22 29.5L31.5 19"
                    stroke="#6fa98a"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <strong>暂无待巩固错题</strong>
                <span>保持当前节奏即可</span>
              </div>
            ) : (
              <div className="sf-quiet-list">
                {dashboard.wrongQuestions.slice(0, 15).map((att) => (
                  <div key={att.id} className="sf-quiet-row">
                    <div className="sf-quiet-row__text">
                      <span className="sf-quiet-row__tag">{SHORT_SUBJECT[att.subject]}</span>
                      <strong>
                        {resolveChapterTitle(packs, att.subject, att.knowledge_node)}
                      </strong>
                    </div>
                    <button
                      type="button"
                      className="sf-chapter-link-btn"
                      onClick={() => void handleStartStandalone(att.subject)}
                    >
                      靶向复练
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </SubpageShell>
  );
}
