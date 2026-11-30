import React, { useEffect, useState } from 'react';
import { resolveRankTier, type DurationMode } from '@pkg/contracts';
import { httpClient, type LeaderboardResponse } from '../api/httpClient.js';
import { RankBadgeButton, RankEmblemSvg } from '../components/RankBadgeButton.js';
import { RankLadderModal } from '../components/RankLadderModal.js';
import { StatusValueText } from '../components/StatusValueText.js';
import { SubpageShell } from '../components/SubpageShell.js';
import { TacticianPortrait } from '../components/UnitPortrait.js';
import { useAppStore } from '../store/appStore.js';
import {
  DURATION_MODE_SHORT_LABELS,
  formatLeaderboardPlaceText,
} from '../utils/antiFakeZero.js';
import './subpages.css';

function RankCrestIcon({ rank }: { readonly rank: number }): React.JSX.Element | null {
  if (rank > 3) return null;
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ marginRight: 4, verticalAlign: '-1px' }}>
      <path
        d="M2.5 11.5L4 5L8 8L12 5L13.5 11.5H2.5Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RankingPage(): React.JSX.Element {
  const {
    authMode,
    profile,
    standings,
    currentSeasonTerm,
    preferredTacticianId,
    audioBus,
    pushToast,
  } = useAppStore();
  const isOffline = authMode === 'offline_practice';

  const [queryMode, setQueryMode] = useState<DurationMode>('standard');
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(!isOffline);
  const [rankModalOpen, setRankModalOpen] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setBoard(null);
    if (isOffline) {
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    const fetchBoard = async () => {
      try {
        const res = await httpClient.getLeaderboard(queryMode, { limit: 100 });
        if (active) setBoard(res);
      } catch (err) {
        if (active) pushToast(err instanceof Error ? err.message : '读取排行失败', 'warning');
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchBoard();
    return () => {
      active = false;
    };
  }, [isOffline, pushToast, queryMode]);

  const standingFromStore = standings.find((s) => s.durationMode === queryMode) ?? null;
  const selfStanding = board?.self ?? standingFromStore;
  const seasonLabel = board?.currentSeasonTerm.label ?? currentSeasonTerm?.label ?? 'S1 · 光锥之外';

  const openRankModal = () => {
    audioBus.emit('onUiFeedback', { kind: 'open' });
    setRankModalOpen(true);
  };

  const modeSelector = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <RankBadgeButton
        compact
        standing={selfStanding}
        loading={loading}
        offline={isOffline}
        onClick={openRankModal}
        testId="ranking-header-rank-badge"
      />
      <div className="blc-seg-tabs" role="tablist" aria-label="模式切换">
        {(['quick', 'standard', 'deep'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={queryMode === m}
            className={`blc-seg-tab ${queryMode === m ? 'blc-seg-tab--active' : ''}`}
            onClick={() => {
              if (m !== queryMode) {
                audioBus.emit('onUiFeedback', { kind: 'toggle' });
                setBoard(null);
                setLoading(!isOffline);
                setQueryMode(m);
              }
            }}
            data-testid={`ranking-tab-${m}`}
          >
            {DURATION_MODE_SHORT_LABELS[m]}
          </button>
        ))}
      </div>
    </div>
  );

  const selfFooter = (
    <section
      className="sf-self-rank-footer"
      aria-label="我的排名"
      data-testid="ranking-self-summary"
    >
      <div className="blc-self-standing-bar__who">
        <TacticianPortrait
          tacticianId={preferredTacticianId}
          size="sm"
          alt={profile?.nickname ?? '领航员'}
        />
        <strong>{profile?.nickname ?? '领航员'}</strong>
      </div>

      <div className="blc-self-standing-bar__metrics">
        <RankBadgeButton
          standing={selfStanding}
          loading={loading}
          offline={isOffline}
          onClick={openRankModal}
          testId="self-ranking-rank-badge"
        />

        <div className="blc-stat-cell">
          <span>名次</span>
          <strong data-testid="self-ranking-place">
            {isOffline ? (
              <span style={{ color: 'var(--text-secondary)' }}>—</span>
            ) : (
              <StatusValueText
                value={formatLeaderboardPlaceText(selfStanding, board?.selfInTopN, loading, {
                  offline: isOffline,
                })}
              />
            )}
          </strong>
        </div>

        <div className="blc-stat-cell">
          <span>场次</span>
          <strong>
            {isOffline ? (
              '—'
            ) : loading ? (
              <span className="stat-skeleton" />
            ) : (
              `${selfStanding?.matchesPlayed ?? 0}`
            )}
          </strong>
        </div>
      </div>
    </section>
  );

  return (
    <>
      <SubpageShell
        title="排行榜"
        subtitle={seasonLabel}
        testId="ranking-page"
        headerActions={modeSelector}
        footer={selfFooter}
      >
        <section
          className="sf-ranking-board"
          data-testid="ranking-board-section"
        >
          {isOffline ? (
            <div className="sf-star-empty">
              <strong>离线模式</strong>
              <span style={{ fontSize: 13 }}>登录后计入段位排行</span>
            </div>
          ) : loading ? (
            <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <span className="stat-skeleton" style={{ width: '100%', height: 42 }} />
              <span className="stat-skeleton" style={{ width: '100%', height: 42 }} />
              <span className="stat-skeleton" style={{ width: '100%', height: 42 }} />
            </div>
          ) : !board || board.isEmpty ? (
            <div className="sf-star-empty" data-testid="ranking-empty-state">
              <strong>暂无排行</strong>
            </div>
          ) : (
            <div className="blc-table-scroll">
              <table className="blc-table sf-ranking-table" aria-label="赛季名次">
                <thead>
                  <tr>
                    <th>名次</th>
                    <th>领航员</th>
                    <th>段位</th>
                    <th>分数</th>
                  </tr>
                </thead>
                <tbody>
                  {board.entries.map((entry) => {
                    const isMe = entry.userId === profile?.userId;
                    const resolved = resolveRankTier(entry.rankScore);
                    return (
                      <tr
                        key={entry.userId}
                        className={isMe ? 'blc-table-row--self' : undefined}
                        data-testid={`leaderboard-row-${entry.leaderboardRank}`}
                      >
                        <td>
                          <span
                            className={`blc-rank-num ${
                              entry.leaderboardRank <= 3
                                ? `blc-rank-num--top${entry.leaderboardRank}`
                                : ''
                            }`.trim()}
                          >
                            <RankCrestIcon rank={entry.leaderboardRank} />
                            #{entry.leaderboardRank}
                          </span>
                        </td>
                        <td>
                          <strong>{entry.nickname}</strong>
                          {isMe ? (
                            <span className="blc-tag-mini" style={{ marginLeft: 6 }}>
                              我
                            </span>
                          ) : null}
                        </td>
                        <td>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                            <RankEmblemSvg tierId={resolved.tierId} size={22} />
                            <span style={{ fontSize: 12.5, color: 'var(--text-primary)', fontWeight: 600 }}>
                              {resolved.displayLabel}
                            </span>
                          </div>
                        </td>
                        <td>
                          <strong>{entry.rankScore}</strong>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </SubpageShell>

      <RankLadderModal
        open={rankModalOpen}
        onClose={() => {
          audioBus.emit('onUiFeedback', { kind: 'close' });
          setRankModalOpen(false);
        }}
        initialMode={queryMode}
        standings={standings}
        selfUserId={profile?.userId}
        selfNickname={profile?.nickname}
        isOffline={isOffline}
      />
    </>
  );
}
