export const RANK_TRACK_MAX_ANCHOR = 3000;
export const CHALLENGER_STAR_STEP = 50;

const DIVISIONS = ['IV', 'III', 'II', 'I'] as const;
const rankTiers = [
  { id: 'iron', name: '坚韧黑铁', shortName: '黑铁', minScore: 0, maxScore: 299, divisions: DIVISIONS, accentHex: '#7a7f8a' },
  { id: 'bronze', name: '英勇黄铜', shortName: '黄铜', minScore: 300, maxScore: 599, divisions: DIVISIONS, accentHex: '#b07b54' },
  { id: 'silver', name: '不屈白银', shortName: '白银', minScore: 600, maxScore: 899, divisions: DIVISIONS, accentHex: '#9fb0c4' },
  { id: 'gold', name: '荣耀黄金', shortName: '黄金', minScore: 900, maxScore: 1199, divisions: DIVISIONS, accentHex: '#d8b262' },
  { id: 'platinum', name: '华贵铂金', shortName: '铂金', minScore: 1200, maxScore: 1599, divisions: DIVISIONS, accentHex: '#58b6b0' },
  { id: 'emerald', name: '流光翡翠', shortName: '翡翠', minScore: 1600, maxScore: 1999, divisions: DIVISIONS, accentHex: '#3cb882' },
  { id: 'diamond', name: '璀璨钻石', shortName: '钻石', minScore: 2000, maxScore: 2399, divisions: DIVISIONS, accentHex: '#6da2ec' },
  { id: 'master', name: '超凡大师', shortName: '大师', minScore: 2400, maxScore: 2699, divisions: [], accentHex: '#a87ce8' },
  { id: 'grandmaster', name: '傲世宗师', shortName: '宗师', minScore: 2700, maxScore: 2999, divisions: [], accentHex: '#d86a78' },
  { id: 'challenger', name: '最强王者', shortName: '王者', minScore: RANK_TRACK_MAX_ANCHOR, maxScore: null, divisions: [], accentHex: '#f0cf82' },
] as const;

type DivisionLabel = typeof DIVISIONS[number];
export type RankTierId = typeof rankTiers[number]['id'];

export interface RankTierDefinition {
  readonly id: RankTierId;
  readonly name: string;
  readonly shortName: string;
  readonly minScore: number;
  readonly maxScore: number | null;
  readonly divisions: readonly DivisionLabel[];
  readonly accentHex: string;
}

export interface ResolvedRankTier {
  readonly tierId: RankTierId;
  readonly tierName: string;
  readonly divisionLabel: DivisionLabel | null;
  readonly stars: number | null;
  readonly displayLabel: string;
  readonly score: number;
  readonly minScore: number;
  readonly nextMilestoneScore: number;
  readonly accentHex: string;
}

export const RANK_TIER_DEFINITIONS: readonly RankTierDefinition[] = rankTiers;

export function resolveRankTier(score: number): ResolvedRankTier {
  const points = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
  const tier = RANK_TIER_DEFINITIONS.find(({ maxScore }) => maxScore === null || points <= maxScore)!;
  const { id: tierId, name: tierName, minScore, maxScore, divisions, accentHex } = tier;
  let divisionLabel: DivisionLabel | null = null;
  let stars: number | null = null;
  let displayLabel = tierName;
  let nextMilestoneScore: number;
  if (maxScore === null) {
    stars = Math.floor((points - minScore) / CHALLENGER_STAR_STEP) + 1;
    displayLabel = `${tierName} · ${stars}星`;
    nextMilestoneScore = minScore + stars * CHALLENGER_STAR_STEP;
  } else if (divisions.length > 0) {
    const step = (maxScore - minScore + 1) / divisions.length;
    const divisionIndex = Math.floor((points - minScore) / step);
    divisionLabel = divisions[divisionIndex]!;
    displayLabel = `${tierName} ${divisionLabel}`;
    nextMilestoneScore = minScore + (divisionIndex + 1) * step;
  } else {
    nextMilestoneScore = maxScore + 1;
  }
  return { tierId, tierName, divisionLabel, stars, displayLabel, score: points, minScore, nextMilestoneScore, accentHex };
}

export function formatRankTierLabel(score: number): string {
  return resolveRankTier(score).displayLabel;
}

const TRACK_ANCHOR_POSITION = 0.9;
const TRACK_SLOPE = TRACK_ANCHOR_POSITION / RANK_TRACK_MAX_ANCHOR;
const TRACK_TAIL_WIDTH = 1 - TRACK_ANCHOR_POSITION;
const TRACK_TAIL_SCALE = TRACK_TAIL_WIDTH / TRACK_SLOPE;

function baseTrackPosition(score: number): number {
  if (score <= RANK_TRACK_MAX_ANCHOR) return score * TRACK_SLOPE;
  return 1 - TRACK_TAIL_WIDTH / (1 + (score - RANK_TRACK_MAX_ANCHOR) / TRACK_TAIL_SCALE);
}

export function computeRankTrackPosition(score: number, maxDisplayScore?: number): number {
  const points = Number.isNaN(score) ? 0 : Math.max(0, score);
  if (maxDisplayScore === undefined || !Number.isFinite(maxDisplayScore) || maxDisplayScore <= 0) {
    return baseTrackPosition(points);
  }
  if (points >= maxDisplayScore) return 1;
  if (maxDisplayScore <= RANK_TRACK_MAX_ANCHOR) return points / maxDisplayScore;
  return baseTrackPosition(points) / baseTrackPosition(maxDisplayScore);
}
