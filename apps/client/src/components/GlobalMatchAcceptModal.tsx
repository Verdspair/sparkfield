import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { SubjectId } from '@pkg/contracts';
import {
  MatchStudyBlueprintCard,
  buildClientStudyBlueprint,
  readPrepBlueprintSeed,
} from './MatchStudyBlueprintCard.js';
import { useAppStore } from '../store/appStore.js';
import { DURATION_MODE_SHORT_LABELS, QUEUE_TYPE_LABELS } from '../utils/antiFakeZero.js';
import '../pages/lobbyPrep.css';

const MAX_ACCEPT_SECONDS = 15;

function AcceptCheckSvg(): React.JSX.Element {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.2 8.4L6.5 11.6L12.8 4.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GlobalMatchAcceptModal(): React.JSX.Element | null {
  const { authMode, inActiveMatch, profile, lobbyState, audioBus, respondMatchAccept, pushToast } =
    useAppStore();
  const prompt = lobbyState.acceptPrompt;

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [submitting, setSubmitting] = useState<boolean>(false);
  const announcedTicketIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!prompt) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 120);
    return () => clearInterval(id);
  }, [prompt]);

  const isModalVisible = authMode === 'authenticated' && !inActiveMatch && Boolean(prompt);

  useEffect(() => {
    if (!isModalVisible || !prompt) {
      if (!prompt) announcedTicketIdRef.current = null;
      return;
    }
    if (announcedTicketIdRef.current === prompt.ticketId) return;
    announcedTicketIdRef.current = prompt.ticketId;
    audioBus.emit('onUiFeedback', { kind: 'match_accept' });
  }, [audioBus, isModalVisible, prompt]);

  const activeSubject: SubjectId = useMemo(() => {
    if (!prompt) return 'english';
    if (prompt.queueType === 'ranked') {
      return lobbyState.prepRoom?.sharedSubject ?? 'english';
    }
    return lobbyState.selfPrefs?.subject ?? lobbyState.prepRoom?.sharedSubject ?? 'english';
  }, [lobbyState.prepRoom?.sharedSubject, lobbyState.selfPrefs?.subject, prompt]);

  const blueprint = useMemo(() => {
    if (!prompt) return null;
    const startNodeId =
      lobbyState.selfPrefs?.learningStartSelections?.[activeSubject] ??
      profile?.learningStartSelections?.[activeSubject];
    return buildClientStudyBlueprint({
      mode: prompt.durationMode,
      subject: activeSubject,
      startNodeId,
      seed: readPrepBlueprintSeed(prompt.roomCode),
    });
  }, [
    activeSubject,
    lobbyState.selfPrefs?.learningStartSelections,
    profile?.learningStartSelections,
    prompt,
  ]);

  if (authMode !== 'authenticated' || inActiveMatch || !prompt || !blueprint) {
    return null;
  }

  const remainingMs = Math.max(0, prompt.deadlineEpochMs - nowMs);
  const remainingSec = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / (MAX_ACCEPT_SECONDS * 1000)) * 100));
  const isUrgent = remainingSec <= 5;
  const decided = prompt.selfDecision !== 'pending';
  const totalCandidates = Math.max(1, prompt.totalCandidateHumans);

  const handleDecision = async (accept: boolean) => {
    if (decided || submitting) return;
    if (accept) {
      audioBus.emit('onUiFeedback', { kind: 'click' });
    }
    setSubmitting(true);
    try {
      await respondMatchAccept(prompt.ticketId, accept);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '提交确认失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="blc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="对局确认"
      data-testid="global-match-accept-modal"
    >
      <div className="ui-metal-frame blc-accept-card sf-accept-card-wide">
        <div className="sf-accept-header">
          <div className="sf-accept-header__copy">
            <h2 className="blc-accept-card__title sf-accept-title">对局就绪</h2>
            <p className="blc-accept-card__meta sf-accept-meta">
              {DURATION_MODE_SHORT_LABELS[prompt.durationMode]} · {QUEUE_TYPE_LABELS[prompt.queueType]} ·{' '}
              {activeSubject === 'english' ? '英语' : '数学'}
            </p>
          </div>

          <div
            className={`sf-accept-timer ${isUrgent ? 'sf-accept-timer--urgent' : ''}`.trim()}
            data-testid="accept-countdown"
          >
            <span className="sf-accept-timer__num">{String(remainingSec).padStart(2, '0')}</span>
            <span className="sf-accept-timer__unit">s</span>
          </div>
        </div>

        <div
          className="sf-accept-bar"
          role="progressbar"
          aria-label="对局确认倒计时"
          aria-valuemin={0}
          aria-valuemax={MAX_ACCEPT_SECONDS}
          aria-valuenow={remainingSec}
        >
          <div
            className={`sf-accept-bar__fill ${isUrgent ? 'sf-accept-bar__fill--urgent' : ''}`.trim()}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <MatchStudyBlueprintCard blueprint={blueprint} locked emphasizing compact />

        <div className="sf-accept-roster-row">
          <div className="blc-accept-card__progress" data-testid="accept-count-summary">
            已确认 <strong>{prompt.acceptedCount}</strong> /{' '}
            <strong>{prompt.totalCandidateHumans}</strong> 位指挥官
          </div>
          <div className="sf-accept-pips" aria-hidden="true">
            {Array.from({ length: Math.min(totalCandidates, 8) }, (_, idx) => (
              <span
                key={idx}
                className={`sf-accept-pip ${idx < prompt.acceptedCount ? 'sf-accept-pip--ready' : ''}`.trim()}
              />
            ))}
          </div>
        </div>

        <div className="blc-accept-card__actions sf-accept-actions">
          {prompt.selfDecision === 'pending' ? (
            <>
              <button
                type="button"
                className="blc-btn blc-btn--ghost sf-accept-decline-btn"
                disabled={submitting}
                onClick={() => void handleDecision(false)}
                data-testid="decline-match-btn"
              >
                拒绝
              </button>
              <button
                type="button"
                className="blc-btn blc-btn--primary sf-accept-confirm-btn"
                disabled={submitting}
                onClick={() => void handleDecision(true)}
                data-testid="accept-match-btn"
              >
                <AcceptCheckSvg />
                <span>接受对局</span>
              </button>
            </>
          ) : (
            <div
              className={`sf-accept-decided ${
                prompt.selfDecision === 'accepted' ? 'sf-accept-decided--ok' : 'sf-accept-decided--declined'
              }`.trim()}
            >
              {prompt.selfDecision === 'accepted' ? <AcceptCheckSvg /> : null}
              <span>
                {prompt.selfDecision === 'accepted' ? '已确认，等待其他指挥官就位' : '已拒绝本场对局'}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
