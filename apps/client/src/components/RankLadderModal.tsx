import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RANK_TIER_DEFINITIONS,
  RANK_TRACK_MAX_ANCHOR,
  computeRankTrackPosition,
  resolveRankTier,
  type DurationMode,
  type ModeStandingSummary,
  type ResolvedRankTier,
} from '@pkg/contracts';
import {
  httpClient,
  type LeaderboardEntry,
  type LeaderboardResponse,
} from '../api/httpClient.js';
import {
  DURATION_MODE_SHORT_LABELS,
  resolveEffectiveRankScore,
} from '../utils/antiFakeZero.js';
import { RankEmblemSvg, type RankEmblemTier } from './RankBadgeButton.js';
import './rankLadder.css';

const TRACK_ANCHOR_POSITION = 0.9;
const TRACK_SLOPE = TRACK_ANCHOR_POSITION / RANK_TRACK_MAX_ANCHOR;
const TRACK_TAIL_WIDTH = 1 - TRACK_ANCHOR_POSITION;
const TRACK_TAIL_SCALE = TRACK_TAIL_WIDTH / TRACK_SLOPE;
const DEFAULT_MAX_DISPLAY_SCORE = 3600;
const NEARBY_FALLBACK_LIMIT = 6;

function baseTrackPosition(score: number): number {
  if (score <= RANK_TRACK_MAX_ANCHOR) return score * TRACK_SLOPE;
  return 1 - TRACK_TAIL_WIDTH / (1 + (score - RANK_TRACK_MAX_ANCHOR) / TRACK_TAIL_SCALE);
}

export function scoreFromTrackPosition(position: number, maxDisplayScore: number): number {
  const clamped = Number.isFinite(position) ? Math.min(1, Math.max(0, position)) : 0;
  if (!Number.isFinite(maxDisplayScore) || maxDisplayScore <= 0) return 0;
  if (maxDisplayScore <= RANK_TRACK_MAX_ANCHOR) {
    return Math.round(clamped * maxDisplayScore);
  }
  const rawBase = clamped * baseTrackPosition(maxDisplayScore);
  if (rawBase <= TRACK_ANCHOR_POSITION) {
    return Math.round(rawBase / TRACK_SLOPE);
  }
  const remainder = Math.max(1e-6, 1 - rawBase);
  return Math.round(
    RANK_TRACK_MAX_ANCHOR + TRACK_TAIL_SCALE * (TRACK_TAIL_WIDTH / remainder - 1),
  );
}

export interface NearbyLeaderboardRow {
  readonly entry: LeaderboardEntry;
  readonly isSelf: boolean;
  readonly delta: number | null;
  readonly resolved: ResolvedRankTier;
}

export function selectNearbyLeaderboardRows(params: {
  readonly board: LeaderboardResponse | null;
  readonly selfStanding: ModeStandingSummary | null;
  readonly selfUserId?: string;
  readonly selfNickname?: string;
}): NearbyLeaderboardRow[] {
  const { board, selfStanding, selfUserId, selfNickname } = params;
  const anchorScore = selfStanding ? resolveEffectiveRankScore(selfStanding) : null;

  const hasBackendNearby = Boolean(board?.nearbyEntries && board.nearbyEntries.length > 0);
  let picked: LeaderboardEntry[] = [];

  if (hasBackendNearby) {
    picked = [...board!.nearbyEntries!];
  } else if (board?.entries && board.entries.length > 0) {
    if (anchorScore !== null) {
      picked = [...board.entries]
        .sort((a, b) => {
          const diff = Math.abs(a.rankScore - anchorScore) - Math.abs(b.rankScore - anchorScore);
          if (diff !== 0) return diff;
          return a.leaderboardRank - b.leaderboardRank;
        })
        .slice(0, NEARBY_FALLBACK_LIMIT);
    } else {
      picked = board.entries.slice(0, NEARBY_FALLBACK_LIMIT);
    }
  }

  if (picked.length === 0) return [];

  const isMatchingSelf = (entry: LeaderboardEntry): boolean => {
    if (selfUserId && entry.userId === selfUserId) return true;
    if (
      selfStanding?.leaderboardRank != null &&
      anchorScore !== null &&
      entry.leaderboardRank === selfStanding.leaderboardRank &&
      entry.rankScore === anchorScore
    ) {
      return true;
    }
    return false;
  };

  if (anchorScore !== null && !picked.some(isMatchingSelf) && (selfUserId || selfStanding?.leaderboardRank != null)) {
    const syntheticSelf: LeaderboardEntry = {
      leaderboardRank: selfStanding?.leaderboardRank ?? 0,
      userId: selfUserId ?? '__self__',
      nickname: selfNickname ?? '我',
      tierLabel: resolveRankTier(anchorScore).displayLabel,
      rankScore: anchorScore,
    };
    picked = [...picked.slice(0, Math.max(0, NEARBY_FALLBACK_LIMIT - 1)), syntheticSelf];
  }

  picked.sort((a, b) => {
    if (a.leaderboardRank > 0 && b.leaderboardRank > 0 && a.leaderboardRank !== b.leaderboardRank) {
      return a.leaderboardRank - b.leaderboardRank;
    }
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
    return a.leaderboardRank - b.leaderboardRank;
  });

  return picked.map((entry) => {
    const isSelf = isMatchingSelf(entry);
    const delta = isSelf ? null : anchorScore !== null ? entry.rankScore - anchorScore : null;
    return {
      entry,
      isSelf,
      delta,
      resolved: resolveRankTier(entry.rankScore),
    };
  });
}

function formatDeltaText(delta: number | null): { text: string; toneClass: string } {
  if (delta === null) return { text: '—', toneClass: 'sf-rl-delta--flat' };
  if (delta > 0) return { text: `+${delta}`, toneClass: 'sf-rl-delta--up' };
  if (delta < 0) return { text: `${delta}`, toneClass: 'sf-rl-delta--down' };
  return { text: '0', toneClass: 'sf-rl-delta--flat' };
}

export interface RankLadderModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly initialMode?: DurationMode;
  readonly standings?: readonly ModeStandingSummary[];
  readonly selfUserId?: string;
  readonly selfNickname?: string;
  readonly isOffline?: boolean;
  readonly loadLeaderboard?: (mode: DurationMode) => Promise<LeaderboardResponse>;
}

export function RankLadderModal({
  open,
  onClose,
  initialMode = 'standard',
  standings,
  selfUserId,
  selfNickname,
  isOffline = false,
  loadLeaderboard,
}: RankLadderModalProps): React.JSX.Element | null {
  const [mode, setMode] = useState<DurationMode>(initialMode);
  const [boardsByMode, setBoardsByMode] = useState<Partial<Record<DurationMode, LeaderboardResponse>>>({});
  const [loadingMode, setLoadingMode] = useState<DurationMode | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [inspectScore, setInspectScore] = useState<number>(() => {
    if (isOffline) return 0;
    const init = standings?.find((s) => s.durationMode === initialMode) ?? null;
    return resolveEffectiveRankScore(init);
  });
  const userAdjustedRef = useRef<boolean>(false);
  const standingsRef = useRef(standings);
  standingsRef.current = standings;

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setBoardsByMode({});
    setLoadError(null);
    userAdjustedRef.current = false;
    const initialStanding = standingsRef.current?.find((s) => s.durationMode === initialMode) ?? null;
    const initialScore = isOffline ? 0 : resolveEffectiveRankScore(initialStanding);
    setInspectScore(initialScore);
  }, [initialMode, isOffline, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  useEffect(() => {
    if (!open || isOffline) {
      setLoadingMode(null);
      return;
    }
    let active = true;
    setLoadingMode(mode);
    setLoadError(null);
    const fetcher = loadLeaderboard ?? ((m: DurationMode) => httpClient.getLeaderboard(m, { limit: 100 }));
    void fetcher(mode)
      .then((res) => {
        if (!active) return;
        setBoardsByMode((prev) => ({ ...prev, [mode]: res }));
        if (!userAdjustedRef.current) {
          setInspectScore(resolveEffectiveRankScore(res.self));
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : '读取段位数据失败');
      })
      .finally(() => {
        if (active) setLoadingMode((prev) => (prev === mode ? null : prev));
      });
    return () => {
      active = false;
    };
  }, [isOffline, loadLeaderboard, mode, open]);

  const board = boardsByMode[mode] ?? null;
  const standingFromProps = standings?.find((s) => s.durationMode === mode) ?? null;
  const rawSelfStanding = board?.self ?? standingFromProps;
  const isOnline = !isOffline;
  const selfStanding = useMemo<ModeStandingSummary | null>(() => {
    if (!isOnline) return null;
    if (rawSelfStanding) return rawSelfStanding;
    return {
      seasonTermId: board?.currentSeasonTerm.seasonTermId ?? '',
      durationMode: mode,
      status: 'ranked',
      tierLabel: resolveRankTier(0).displayLabel,
      rankScore: 0,
      leaderboardRank: null,
      matchesPlayed: 0,
    };
  }, [board?.currentSeasonTerm.seasonTermId, isOnline, mode, rawSelfStanding]);

  const selfScore = isOnline ? resolveEffectiveRankScore(selfStanding) : null;
  const selfResolved = selfScore !== null ? resolveRankTier(selfScore) : null;
  const heroTierId: RankEmblemTier = selfResolved ? selfResolved.tierId : 'offline';
  const heroTierLabel = isOffline ? '离线' : selfResolved!.displayLabel;

  const nearbyRows = useMemo(
    () =>
      selectNearbyLeaderboardRows({
        board,
        selfStanding,
        selfUserId,
        selfNickname,
      }),
    [board, selfNickname, selfStanding, selfUserId],
  );

  const maxDisplayScore = useMemo(() => {
    const scores: number[] = [selfScore ?? 0];
    if (board?.entries) {
      for (const e of board.entries) scores.push(e.rankScore);
    }
    if (board?.nearbyEntries) {
      for (const e of board.nearbyEntries) scores.push(e.rankScore);
    }
    const peak = Math.max(0, ...scores);
    if (peak <= DEFAULT_MAX_DISPLAY_SCORE - 200) return DEFAULT_MAX_DISPLAY_SCORE;
    return Math.ceil((peak + 200) / 100) * 100;
  }, [board, selfScore]);

  if (!open) return null;

  const inspectedTier = resolveRankTier(inspectScore);
  const sliderValue = Math.round(computeRankTrackPosition(inspectScore, maxDisplayScore) * 1000);
  const inspectPct = computeRankTrackPosition(inspectScore, maxDisplayScore) * 100;
  const selfPct = selfScore !== null ? computeRankTrackPosition(selfScore, maxDisplayScore) * 100 : null;
  const isLoading = loadingMode === mode && !board;
  const nearbyDots = nearbyRows.filter((r) => !r.isSelf);

  const handleModeSwitch = (nextMode: DurationMode) => {
    if (nextMode === mode) return;
    userAdjustedRef.current = false;
    setMode(nextMode);
    const cached = boardsByMode[nextMode]?.self ?? standings?.find((s) => s.durationMode === nextMode) ?? null;
    const nextScore = isOffline ? 0 : resolveEffectiveRankScore(cached);
    setInspectScore(nextScore);
  };

  return (
    <div
      className="sf-rl-backdrop"
      style={{ pointerEvents: 'auto' }}
      role="dialog"
      aria-modal="true"
      aria-label="段位总览"
      data-testid="rank-ladder-modal"
      onClick={onClose}
    >
      <div className="sf-rl-shell" onClick={(e) => e.stopPropagation()}>
        <header className="sf-rl-header">
          <div className="sf-rl-header__left">
            <h2 className="sf-rl-title">段位</h2>
            <div className="sf-rl-seg" role="tablist" aria-label="模式切换">
              {(['quick', 'standard', 'deep'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  className={`sf-rl-seg__btn ${mode === m ? 'sf-rl-seg__btn--active' : ''}`.trim()}
                  onClick={() => handleModeSwitch(m)}
                  data-testid={`rank-ladder-tab-${m}`}
                >
                  {DURATION_MODE_SHORT_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="sf-rl-close"
            aria-label="关闭段位总览"
            onClick={onClose}
            data-testid="rank-ladder-close-btn"
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M3 3L11 11M11 3L3 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="sf-rl-body">
          <section className="sf-rl-hero" data-testid="rank-ladder-hero">
            <div className="sf-rl-hero__main">
              <RankEmblemSvg tierId={heroTierId} size={54} />
              <div className="sf-rl-hero__copy">
                <span
                  className={`sf-rl-hero__tier ${!isOnline ? 'sf-rl-hero__tier--muted' : ''}`.trim()}
                  data-testid="rank-ladder-self-tier"
                >
                  {heroTierLabel}
                </span>
                {isOnline ? (
                  <div className="sf-rl-hero__score-wrap">
                    <span className="sf-rl-hero__score" data-testid="rank-ladder-self-score">
                      {selfScore}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            {isOnline && selfStanding?.leaderboardRank != null ? (
              <span className="sf-rl-hero__place" data-testid="rank-ladder-self-place">
                #{selfStanding.leaderboardRank}
              </span>
            ) : null}
          </section>

          <section className="sf-rl-track-panel" aria-label="段位滑动条">
            <div className="sf-rl-inspect-bar">
              <div className="sf-rl-inspect-readout" data-testid="rank-ladder-inspect-readout">
                <RankEmblemSvg tierId={inspectedTier.tierId} size={22} />
                <span className="sf-rl-inspect-tier">{inspectedTier.displayLabel}</span>
                <span className="sf-rl-inspect-score">{inspectScore}</span>
              </div>

              {selfScore !== null && inspectScore !== selfScore ? (
                <button
                  type="button"
                  className="sf-rl-anchor-btn"
                  onClick={() => {
                    userAdjustedRef.current = false;
                    setInspectScore(selfScore);
                  }}
                  data-testid="rank-ladder-back-to-self-btn"
                >
                  回到我的位置
                </button>
              ) : null}
            </div>

            <div className="sf-rl-track-stage">
              <div className="sf-rl-rail-bounds">
                <div className="sf-rl-rail-bg" />
                {selfPct !== null ? (
                  <div className="sf-rl-rail-fill" style={{ width: `${selfPct}%` }} />
                ) : null}

                {RANK_TIER_DEFINITIONS.map((tier) => {
                  const pct = computeRankTrackPosition(tier.minScore, maxDisplayScore) * 100;
                  const active = inspectedTier.tierId === tier.id;
                  return (
                    <span
                      key={tier.id}
                      className={`sf-rl-tick ${active ? 'sf-rl-tick--active' : ''}`.trim()}
                      style={{ left: `${pct}%` }}
                    />
                  );
                })}

                {nearbyDots.map((row) => {
                  const dotPct = computeRankTrackPosition(row.entry.rankScore, maxDisplayScore) * 100;
                  return (
                    <button
                      key={`dot-${row.entry.userId}`}
                      type="button"
                      className="sf-rl-peer-dot"
                      style={{ left: `${dotPct}%` }}
                      title={`${row.entry.nickname} · ${row.entry.rankScore}`}
                      aria-label={`${row.entry.nickname} ${row.entry.rankScore}`}
                      onClick={() => {
                        userAdjustedRef.current = true;
                        setInspectScore(row.entry.rankScore);
                      }}
                    />
                  );
                })}

                {selfPct !== null ? (
                  <>
                    <span
                      className="sf-rl-self-pin"
                      style={{ left: `${selfPct}%` }}
                      data-testid="rank-ladder-self-pin"
                    />
                    <span className="sf-rl-self-pin-tag" style={{ left: `${selfPct}%` }}>
                      {selfScore}
                    </span>
                  </>
                ) : null}

                <span className="sf-rl-inspect-cursor" style={{ left: `${inspectPct}%` }} />
              </div>

              <div className="sf-rl-range-wrap">
                <input
                  type="range"
                  min={0}
                  max={1000}
                  step={1}
                  value={sliderValue}
                  className="sf-rl-range"
                  aria-label="段位分数滑块"
                  aria-valuemin={0}
                  aria-valuemax={maxDisplayScore}
                  aria-valuenow={inspectScore}
                  aria-valuetext={`${inspectScore} ${inspectedTier.displayLabel}`}
                  data-testid="rank-ladder-slider"
                  onChange={(e) => {
                    userAdjustedRef.current = true;
                    const nextScore = scoreFromTrackPosition(Number(e.target.value) / 1000, maxDisplayScore);
                    setInspectScore(nextScore);
                  }}
                />
              </div>

              <div className="sf-rl-nodes-row">
                {RANK_TIER_DEFINITIONS.map((tier) => {
                  const pct = computeRankTrackPosition(tier.minScore, maxDisplayScore) * 100;
                  const active = inspectedTier.tierId === tier.id;
                  const scoreText = tier.maxScore === null ? `${tier.minScore}+` : `${tier.minScore}`;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      className={`sf-rl-node-btn ${active ? 'sf-rl-node-btn--active' : ''}`.trim()}
                      style={{ left: `${pct}%` }}
                      onClick={() => {
                        userAdjustedRef.current = true;
                        setInspectScore(tier.minScore);
                      }}
                      data-testid={`rank-tier-node-${tier.id}`}
                    >
                      <span className="sf-rl-node-name">{tier.shortName}</span>
                      <span className="sf-rl-node-score">{scoreText}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="sf-rl-nearby-panel" data-testid="rank-ladder-nearby-section">
            <div className="sf-rl-nearby-head">附近段位玩家</div>

            {isOffline ? (
              <div className="sf-rl-empty">离线模式不计入排位榜单</div>
            ) : isLoading ? (
              <div className="sf-rl-skeleton-wrap">
                <span className="stat-skeleton" style={{ width: '100%', height: 34 }} />
                <span className="stat-skeleton" style={{ width: '100%', height: 34 }} />
                <span className="stat-skeleton" style={{ width: '100%', height: 34 }} />
              </div>
            ) : loadError && !board ? (
              <div className="sf-rl-empty">{loadError}</div>
            ) : nearbyRows.length === 0 ? (
              <div className="sf-rl-empty">暂无相近段位玩家</div>
            ) : (
              <table className="sf-rl-table" aria-label="附近段位玩家">
                <thead>
                  <tr>
                    <th>排名</th>
                    <th>领航员</th>
                    <th>段位</th>
                    <th>分数</th>
                    <th>分差</th>
                  </tr>
                </thead>
                <tbody>
                  {nearbyRows.map((row) => {
                    const deltaDisplay = formatDeltaText(row.delta);
                    return (
                      <tr
                        key={row.entry.userId}
                        className={row.isSelf ? 'sf-rl-row--self' : undefined}
                        data-testid={
                          row.isSelf
                            ? 'rank-ladder-nearby-self-row'
                            : `rank-ladder-nearby-row-${row.entry.userId}`
                        }
                      >
                        <td>{row.entry.leaderboardRank > 0 ? `#${row.entry.leaderboardRank}` : '—'}</td>
                        <td>
                          <div className="sf-rl-player-cell">
                            <RankEmblemSvg tierId={row.resolved.tierId} size={22} />
                            <strong>{row.entry.nickname}</strong>
                            {row.isSelf ? <span className="sf-rl-self-tag">我</span> : null}
                          </div>
                        </td>
                        <td>{row.resolved.displayLabel}</td>
                        <td>
                          <strong>{row.entry.rankScore}</strong>
                        </td>
                        <td className={deltaDisplay.toneClass}>{deltaDisplay.text}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
