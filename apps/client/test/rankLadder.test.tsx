import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  RANK_TIER_DEFINITIONS,
  computeRankTrackPosition,
  type ModeStandingSummary,
} from '@pkg/contracts';
import type { LeaderboardResponse } from '../src/api/httpClient.js';
import {
  RankBadgeButton,
  RankEmblemSvg,
} from '../src/components/RankBadgeButton.js';
import {
  RankLadderModal,
  scoreFromTrackPosition,
  selectNearbyLeaderboardRows,
} from '../src/components/RankLadderModal.js';

function makeStanding(overrides: Partial<ModeStandingSummary> = {}): ModeStandingSummary {
  return {
    seasonTermId: 's1-term-01',
    durationMode: 'standard',
    status: 'ranked',
    tierLabel: '荣耀黄金 II',
    rankScore: 1050,
    leaderboardRank: 14,
    matchesPlayed: 8,
    ...overrides,
  };
}

describe('RankBadgeButton & RankEmblemSvg', () => {
  it('renders bespoke metallic SVG emblems for all 10 rank tiers and offline without collisions', () => {
    const html = renderToStaticMarkup(
      <div>
        <RankEmblemSvg tierId="offline" size={24} />
        {RANK_TIER_DEFINITIONS.map((tier) => (
          <RankEmblemSvg key={tier.id} tierId={tier.id} size={28} />
        ))}
      </div>,
    );

    const svgCount = (html.match(/<svg /g) ?? []).length;
    expect(svgCount).toBe(11);
    const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('defaults 0-match online accounts to 坚韧黑铁 IV · 0 and separates loading/offline states', () => {
    const freshHtml = renderToStaticMarkup(
      <RankBadgeButton
        standing={makeStanding({
          status: 'ranked',
          tierLabel: '坚韧黑铁 IV',
          rankScore: 0,
          leaderboardRank: null,
          matchesPlayed: 0,
        })}
      />,
    );
    expect(freshHtml).toContain('data-tier-id="iron"');
    expect(freshHtml).toContain('坚韧黑铁 IV');
    expect(freshHtml).toContain('sf-rank-badge-btn__score">0<');
    expect(freshHtml).not.toContain('未定级');

    const nullStandingHtml = renderToStaticMarkup(<RankBadgeButton standing={null} />);
    expect(nullStandingHtml).toContain('坚韧黑铁 IV');
    expect(nullStandingHtml).toContain('sf-rank-badge-btn__score">0<');
    expect(nullStandingHtml).not.toContain('未定级');

    const offlineHtml = renderToStaticMarkup(<RankBadgeButton standing={null} offline />);
    expect(offlineHtml).toContain('data-tier-id="offline"');
    expect(offlineHtml).toContain('离线');
    expect(offlineHtml).not.toContain('sf-rank-badge-btn__score');
    expect(offlineHtml).not.toContain('未定级');

    const loadingHtml = renderToStaticMarkup(<RankBadgeButton standing={null} loading />);
    expect(loadingHtml).toContain('stat-skeleton');

    const goldHtml = renderToStaticMarkup(
      <RankBadgeButton standing={makeStanding({ rankScore: 1050 })} compact />,
    );
    expect(goldHtml).toContain('sf-rank-badge-btn--compact');
    expect(goldHtml).toContain('荣耀黄金 II');
    expect(goldHtml).toContain('1050');

    const challengerHtml = renderToStaticMarkup(
      <RankBadgeButton standing={makeStanding({ rankScore: 3250, tierLabel: '最强王者 · 6星' })} />,
    );
    expect(challengerHtml).toContain('最强王者 · 6星');
    expect(challengerHtml).toContain('3250');
  });
});

describe('RankLadderModal & track math', () => {
  it('inverts computeRankTrackPosition cleanly across 0-3000 and uncapped 3000+ scores', () => {
    for (const maxScore of [3600, 4500]) {
      for (const sample of [0, 300, 900, 1200, 1600, 2400, 2700, 3000, 3150, 3550, maxScore]) {
        const pos = computeRankTrackPosition(sample, maxScore);
        expect(scoreFromTrackPosition(pos, maxScore)).toBe(sample);
      }
    }
  });

  it('prefers nearbyEntries from backend and falls back to closest 6 from entries with signed deltas', () => {
    const selfStanding = makeStanding({ rankScore: 1050, leaderboardRank: 14 });
    const entries = [
      { leaderboardRank: 1, userId: 'u1', nickname: '第一名', tierLabel: '最强王者 · 1星', rankScore: 3020 },
      { leaderboardRank: 11, userId: 'u11', nickname: '星海', tierLabel: '荣耀黄金 I', rankScore: 1140 },
      { leaderboardRank: 12, userId: 'u12', nickname: '光锥', tierLabel: '荣耀黄金 II', rankScore: 1090 },
      { leaderboardRank: 13, userId: 'u13', nickname: '赤道', tierLabel: '荣耀黄金 II', rankScore: 1074 },
      { leaderboardRank: 14, userId: 'u-self', nickname: '我方', tierLabel: '荣耀黄金 II', rankScore: 1050 },
      { leaderboardRank: 15, userId: 'u15', nickname: '木卫', tierLabel: '荣耀黄金 II', rankScore: 1035 },
      { leaderboardRank: 16, userId: 'u16', nickname: '潮汐', tierLabel: '荣耀黄金 III', rankScore: 1010 },
      { leaderboardRank: 17, userId: 'u17', nickname: '铁穹', tierLabel: '荣耀黄金 III', rankScore: 980 },
    ];

    const baseBoard: LeaderboardResponse = {
      entries,
      self: selfStanding,
      isEmpty: false,
      selfInTopN: true,
      currentSeasonTerm: {
        seasonTermId: 's1-term-01',
        label: 'S1',
        startsAtIso: '2026-01-01T00:00:00Z',
        endsAtIso: '2026-04-01T00:00:00Z',
        rewardsSettled: false,
      },
    };

    const fallbackRows = selectNearbyLeaderboardRows({
      board: baseBoard,
      selfStanding,
      selfUserId: 'u-self',
      selfNickname: '我方',
    });
    expect(fallbackRows).toHaveLength(6);
    expect(fallbackRows.map((r) => r.entry.userId)).not.toContain('u1');
    const selfRow = fallbackRows.find((r) => r.isSelf);
    expect(selfRow?.delta).toBeNull();
    expect(fallbackRows.find((r) => r.entry.userId === 'u13')?.delta).toBe(24);
    expect(fallbackRows.find((r) => r.entry.userId === 'u15')?.delta).toBe(-15);

    const serverNearbyBoard: LeaderboardResponse = {
      ...baseBoard,
      nearbyEntries: [
        entries[0]!,
        entries[4]!,
      ],
    };
    const preferredRows = selectNearbyLeaderboardRows({
      board: serverNearbyBoard,
      selfStanding,
      selfUserId: 'u-self',
    });
    expect(preferredRows.map((r) => r.entry.userId)).toEqual(['u1', 'u-self']);
    expect(preferredRows[0]?.delta).toBe(1970);

    const freshSelf = makeStanding({ rankScore: 0, leaderboardRank: null, matchesPlayed: 0 });
    const freshRows = selectNearbyLeaderboardRows({
      board: baseBoard,
      selfStanding: freshSelf,
      selfUserId: 'u-new',
      selfNickname: '新号',
    });
    expect(freshRows.some((r) => r.isSelf && r.entry.rankScore === 0)).toBe(true);
    expect(freshRows.find((r) => r.entry.userId === 'u17')?.delta).toBe(980);
  });

  it('renders modal header, mode tabs, 10 tier nodes, slider, and starts 0-score accounts at 坚韧黑铁 IV 0', () => {
    const closedHtml = renderToStaticMarkup(
      <RankLadderModal open={false} onClose={() => undefined} />,
    );
    expect(closedHtml).toBe('');

    const freshOpenHtml = renderToStaticMarkup(
      <RankLadderModal
        open
        onClose={() => undefined}
        initialMode="standard"
        standings={[]}
        selfUserId="u-fresh"
        selfNickname="新领航员"
      />,
    );
    expect(freshOpenHtml).toContain('坚韧黑铁 IV');
    expect(freshOpenHtml).toContain('data-testid="rank-ladder-self-score">0<');
    expect(freshOpenHtml).toContain('aria-valuenow="0"');
    expect(freshOpenHtml).not.toContain('未定级');

    const standing = makeStanding({ rankScore: 1050, leaderboardRank: 14 });
    const openHtml = renderToStaticMarkup(
      <RankLadderModal
        open
        onClose={() => undefined}
        initialMode="standard"
        standings={[standing]}
        selfUserId="u-self"
        selfNickname="领航员"
      />,
    );
    expect(openHtml).toContain('data-testid="rank-ladder-modal"');
    expect(openHtml).toContain('data-testid="rank-ladder-tab-quick"');
    expect(openHtml).toContain('data-testid="rank-ladder-tab-standard"');
    expect(openHtml).toContain('data-testid="rank-ladder-tab-deep"');
    expect(openHtml).toContain('data-testid="rank-ladder-slider"');
    expect(openHtml).toContain('荣耀黄金 II');
    expect(openHtml).toContain('1050');
    expect(openHtml).toContain('3000+');
    for (const tier of RANK_TIER_DEFINITIONS) {
      expect(openHtml).toContain(`data-testid="rank-tier-node-${tier.id}"`);
      expect(openHtml).toContain(tier.shortName);
    }
  });
});
