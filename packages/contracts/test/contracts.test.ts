import { describe, expect, it } from 'vitest';
import {
  AudioEventBus,
  ConfigurableCommunicationPolicy,
  DEFAULT_TACTICIAN_ID,
  LearningArcMetaSchema,
  MatchStudyBlueprintSchema,
  MODE_BUDGETS,
  PrepRoomMemberSchema,
  QuestionIssueReportSchema,
  QuestionItemSchema,
  RegisterRequestSchema,
  SEASON1_AUGMENTS,
  SEASON1_ITEMS,
  SEASON1_LORE,
  SEASON1_TRAITS,
  SEASON1_UNITS,
  TACTICIAN_CATALOG,
  TacticianIdSchema,
  UserProfileSchema,
  computeEstimatedEndTimeHHMM,
  isV1SupportedDisplay,
  lookupCraftRecipe,
  CHALLENGER_STAR_STEP,
  RANK_TIER_DEFINITIONS,
  RANK_TRACK_MAX_ANCHOR,
  computeRankTrackPosition,
  formatRankTierLabel,
  resolveRankTier,
} from '../src/index.js';

describe('shared competitive rank progression', () => {
  it('resolves every tier and division from its first through its last point', () => {
    const tiers = [
      ['iron', '坚韧黑铁', 0, 299, 75, '#7a7f8a'],
      ['bronze', '英勇黄铜', 300, 599, 75, '#b07b54'],
      ['silver', '不屈白银', 600, 899, 75, '#9fb0c4'],
      ['gold', '荣耀黄金', 900, 1199, 75, '#d8b262'],
      ['platinum', '华贵铂金', 1200, 1599, 100, '#58b6b0'],
      ['emerald', '流光翡翠', 1600, 1999, 100, '#3cb882'],
      ['diamond', '璀璨钻石', 2000, 2399, 100, '#6da2ec'],
      ['master', '超凡大师', 2400, 2699, 0, '#a87ce8'],
      ['grandmaster', '傲世宗师', 2700, 2999, 0, '#d86a78'],
    ] as const;
    const divisions = ['IV', 'III', 'II', 'I'];
    expect(RANK_TIER_DEFINITIONS).toHaveLength(10);
    for (const [tierId, tierName, minScore, maxScore, divisionStep, accentHex] of tiers) {
      expect(RANK_TIER_DEFINITIONS.find(({ id }) => id === tierId)).toMatchObject({
        name: tierName, minScore, maxScore, accentHex, divisions: divisionStep ? divisions : [],
      });
      const ranges = divisionStep ? divisions.map((divisionLabel, index) => ({
        divisionLabel, first: minScore + index * divisionStep, nextMilestoneScore: minScore + (index + 1) * divisionStep,
      })) : [{ divisionLabel: null, first: minScore, nextMilestoneScore: maxScore + 1 }];
      for (const { divisionLabel, first, nextMilestoneScore } of ranges) {
        const displayLabel = divisionLabel === null ? tierName : `${tierName} ${divisionLabel}`;
        for (const score of [first, nextMilestoneScore - 1]) {
          expect(resolveRankTier(score)).toEqual({
            tierId, tierName, minScore, score, divisionLabel, stars: null, displayLabel, nextMilestoneScore, accentHex,
          });
          expect(formatRankTierLabel(score)).toBe(displayLabel);
        }
      }
    }
    expect(resolveRankTier(-1)).toEqual(resolveRankTier(0));
    expect(resolveRankTier(299.9)).toEqual(resolveRankTier(299));
    expect(formatRankTierLabel(Number.NaN)).toBe('坚韧黑铁 IV');
  });

  it('starts Challenger at one star and adds a star every 50 points without a game cap', () => {
    expect(RANK_TRACK_MAX_ANCHOR).toBe(3000);
    expect(CHALLENGER_STAR_STEP).toBe(50);
    expect(RANK_TIER_DEFINITIONS.at(-1)).toEqual({
      id: 'challenger', name: '最强王者', shortName: '王者', minScore: 3000, maxScore: null, divisions: [], accentHex: '#f0cf82',
    });
    for (const [score, stars, nextMilestoneScore] of [[3000, 1, 3050], [3049, 1, 3050], [3050, 2, 3100],
      [3150, 4, 3200], [3550, 12, 3600], [1_003_000, 20_001, 1_003_050]] as const) {
      expect(resolveRankTier(score)).toEqual({ tierId: 'challenger', tierName: '最强王者', divisionLabel: null,
        stars, displayLabel: `最强王者 · ${stars}星`, score, minScore: 3000, nextMilestoneScore, accentHex: '#f0cf82' });
      expect(formatRankTierLabel(score)).toBe(`最强王者 · ${stars}星`);
    }
  });

  it('keeps the track smooth at 3000 and extends towards a fixed or open end', () => {
    expect(computeRankTrackPosition(-1)).toBe(0);
    expect(computeRankTrackPosition(0)).toBe(0);
    expect(computeRankTrackPosition(1500)).toBeCloseTo(0.45);
    const atAnchor = computeRankTrackPosition(3000);
    expect(atAnchor).toBeCloseTo(0.9);
    expect(computeRankTrackPosition(3000.1) - atAnchor).toBeCloseTo(atAnchor - computeRankTrackPosition(2999.9), 7);
    expect(computeRankTrackPosition(3150)).toBeGreaterThan(atAnchor);
    expect(computeRankTrackPosition(1_003_000)).toBeGreaterThan(computeRankTrackPosition(3150));
    expect(computeRankTrackPosition(1_003_000)).toBeLessThan(1);
    expect(computeRankTrackPosition(3000, 4000)).toBeLessThan(1);
    expect(computeRankTrackPosition(4000, 4000)).toBe(1);
    expect(computeRankTrackPosition(5000, 4000)).toBe(1);
  });
});

describe('@pkg/contracts & canonical content invariants', () => {
  it('defaults legacy tactician fields and accepts exactly the three catalog IDs', () => {
    const legacyProfile = {
      userId: 'legacy', username: 'legacy_pilot', nickname: '领航员', emailMasked: null,
      role: 'player', sessionEpoch: 1, onboardingChoice: 'skipped',
      displaySettings: { fullscreen: false, orientation: 'landscape' }, avatarFrameId: 'owned-frame',
    };
    const legacyMember = { userId: 'legacy', nickname: '领航员', isHost: true, ready: true };
    expect(UserProfileSchema.parse(legacyProfile)).toMatchObject({ preferredTacticianId: DEFAULT_TACTICIAN_ID, avatarFrameId: 'owned-frame' });
    expect(PrepRoomMemberSchema.parse(legacyMember).tacticianId).toBe(DEFAULT_TACTICIAN_ID);
    expect(TACTICIAN_CATALOG.map(({ id }) => id)).toEqual(TacticianIdSchema.options);
    expect(TACTICIAN_CATALOG.map(({ name }) => name)).toEqual(['星汐 · 小铃', '冰核 · 小鲸', '奇点 · 小猫']);
    expect(TacticianIdSchema.safeParse('tactician_unknown').success).toBe(false);
    expect(UserProfileSchema.safeParse({ ...legacyProfile, preferredTacticianId: 'owned-frame' }).success).toBe(false);
    expect(PrepRoomMemberSchema.safeParse({ ...legacyMember, tacticianId: null }).success).toBe(false);
  });

  it('verifies 36 units, 748 card pool, and 100% unique (faction, role) bijection', () => {
    expect(SEASON1_UNITS).toHaveLength(36);
    const totalCopies = SEASON1_UNITS.reduce((acc, u) => acc + u.poolCopies, 0);
    expect(totalCopies).toBe(748);

    const pairSet = new Set(SEASON1_UNITS.map((u) => `${u.faction}::${u.role}`));
    expect(pairSet.size).toBe(36);

    const fourCostRoles = new Set(SEASON1_UNITS.filter((u) => u.cost === 4).map((u) => u.role));
    expect(fourCostRoles.size).toBe(6);
  });

  it('keeps distinct 1–4 character unit names and vessel silhouettes aligned with lore', () => {
    const loreById = new Map(SEASON1_LORE.units.map((unit) => [unit.unitId, unit]));
    expect(SEASON1_LORE.units).toHaveLength(SEASON1_UNITS.length);
    expect(loreById.size).toBe(SEASON1_UNITS.length);
    expect(new Set(SEASON1_UNITS.map((unit) => unit.name)).size).toBe(SEASON1_UNITS.length);
    expect(new Set(SEASON1_UNITS.map((unit) => unit.nameLength))).toEqual(new Set([1, 2, 3, 4]));
    expect(new Set(SEASON1_UNITS.map((unit) => unit.modelProfile.silhouetteDesc)).size).toBe(SEASON1_UNITS.length);

    for (const { id, name, nameLength, modelProfile, faction, role, cost } of SEASON1_UNITS) {
      expect(nameLength, id).toBe(name.length);
      expect(name, id).not.toMatch(/[人兵官长师者]/u);
      expect(modelProfile.archetype, id).toBe('hard_surface_vessel');
      expect(modelProfile.silhouetteDesc.trim(), id).not.toBe('');
      expect(loreById.get(id), id).toMatchObject({ name, faction, role, cost });
    }
  });

  it('classifies fourteen units as pure physical skill damage and lists matching recommendations', () => {
    expect(SEASON1_UNITS.filter(unit => unit.skillSpec.damageType === 'physical')).toHaveLength(14);
    const recommendations = {
      S22: ['I_ARMOR_PIERCER', 'I_LORENTZ_RAIL', 'I_LIFE_AXE'],
      S28: ['I_HULL_BREAKER', 'I_KEEL_FIELD', 'I_LIFE_AXE'],
      S35: ['I_MAGNETOSPHERE_GARB', 'I_POLAR_SHIELD_ARMOR', 'I_ECOSPHERE_FILM'],
    };
    for (const [id, recommendedItems] of Object.entries(recommendations)) {
      const unit = SEASON1_UNITS.find(unit => unit.id === id)!;
      expect(unit).toMatchObject({ skillSpec: { damageType: 'physical' }, recommendedItems });
      expect(unit.skillSummary).toContain(id === 'S35' ? '1.05P物理重炮压制' : '0.85P物理伤害');
      expect(recommendedItems.every(id => SEASON1_ITEMS.completedItems.some(item => item.id === id))).toBe(true);
    }
  });

  it('verifies closed 900s / 1800s / 3600s mode timelines, 38s/42s/46s prep windows, and Lv3-Lv10 shop odds = 100%', () => {
    const cases = [['quick', 900, 38], ['standard', 1800, 42], ['deep', 3600, 46]] as const;
    for (const [mode, totalSec, prepSeconds] of cases) {
      const m = MODE_BUDGETS.modes[mode];
      const timelineSum = m.timeline.reduce((s, seg) => s + seg.duration, 0);
      expect(timelineSum).toBe(totalSec);
      expect(m.total).toBe(totalSec);
      const prepSegments = m.timeline.filter((seg) => seg.kind === 'strategy');
      expect(m.strategy).toBe(prepSeconds);
      expect(prepSegments.map(seg => seg.duration)).toEqual(Array(m.rounds).fill(prepSeconds));
      for (const seg of m.timeline) {
        expect(['entry', 'learning', 'resource', 'choice', 'strategy', 'battle', 'settlement', 'rest', 'exit']).toContain(seg.kind);
      }
    }

    for (const [lvl, odds] of Object.entries(MODE_BUDGETS.shop_odds)) {
      const sum = odds.reduce((a, b) => a + b, 0);
      expect(sum, `Shop odds at ${lvl} must sum to 100`).toBe(100);
    }
  });

  it('validates adaptive arc dimensions and the active stage without requiring uniform arc lengths', () => {
    const blueprint = {
      mode: 'deep', subject: 'math', arcCount: 4, slotsPerArc: 4, difficultyTier: 'foundational', seed: 37,
      arcs: [4, 3, 3, 2].map((slotsInArc, arcIndex) => ({
        arcIndex, subject: 'math', slotsInArc, topicNodeIds: [`n${arcIndex}`], primaryNodeId: `n${arcIndex}`,
        title: '核心专题', strategy: 'structured_topic', tags: ['核心'], loadScore: 36,
        slotStages: slotsInArc === 4 ? ['intro', 'deepen', 'remediate', 'mastery']
          : slotsInArc === 3 ? ['intro', 'deepen', 'mastery'] : ['intro', 'mastery'],
      })),
    };
    expect(MatchStudyBlueprintSchema.parse(blueprint)).toEqual(blueprint);
    expect(MatchStudyBlueprintSchema.safeParse({ ...blueprint, slotsPerArc: 3 }).success).toBe(false);
    expect(MatchStudyBlueprintSchema.safeParse({ ...blueprint, difficultyTier: 'uniform' }).success).toBe(false);
    expect(MatchStudyBlueprintSchema.safeParse({ ...blueprint, arcCount: 3, arcs: blueprint.arcs.slice(0, 3) }).success).toBe(false);
    expect(MatchStudyBlueprintSchema.safeParse({ ...blueprint, mode: 'quick' }).success).toBe(false);
    const meta = {
      arcIndex: 1, arcCount: 3, slotInArc: 1, slotsPerArc: 3, stageKind: 'remediate', stageLabel: '错题订正',
      topicTitle: '核心专题', strategy: 'structured_topic', blueprintTags: ['核心'], adaptiveBranch: 'remediation_inserted',
      stageOutline: [
        { slot: 0, kind: 'intro', label: '导入', status: 'done' },
        { slot: 1, kind: 'remediate', label: '错题订正', status: 'active' },
        { slot: 2, kind: 'mastery', label: '终测', status: 'upcoming' },
      ],
    };
    expect(LearningArcMetaSchema.parse(meta)).toEqual(meta);
    expect(LearningArcMetaSchema.safeParse({ ...meta, slotInArc: 3 }).success).toBe(false);
    expect(LearningArcMetaSchema.safeParse({ ...meta, stageKind: 'stretch' }).success).toBe(false);
  });

  it('accepts a two-slot outline and rejects mismatched stages or arc dimensions', () => {
    const blueprint = {
      mode: 'quick', subject: 'english', arcCount: 2, slotsPerArc: 2, difficultyTier: 'standard', seed: 0,
      arcs: [0, 1].map(arcIndex => ({ arcIndex, subject: 'english', slotsInArc: 2, topicNodeIds: [`n${arcIndex}`],
        primaryNodeId: `n${arcIndex}`, title: '语法填空', strategy: 'modular_pack', tags: ['语法'], loadScore: 36,
        slotStages: ['intro', 'mastery'] })),
    };
    expect(MatchStudyBlueprintSchema.parse(blueprint)).toEqual(blueprint);
    const standard = (arcCount: number) => ({ ...blueprint, mode: 'standard', arcCount,
      arcs: Array.from({ length: arcCount }, (_, arcIndex) => ({ ...blueprint.arcs[0]!, arcIndex })) });
    expect(MatchStudyBlueprintSchema.parse(standard(3))).toEqual(standard(3));
    expect(MatchStudyBlueprintSchema.safeParse(standard(4)).success).toBe(false);
    expect(MatchStudyBlueprintSchema.safeParse({ ...blueprint, arcs: [{ ...blueprint.arcs[0], slotStages: ['intro', 'stretch'] }, blueprint.arcs[1]] }).success).toBe(false);
    const meta = {
      arcIndex: 0, arcCount: 2, slotInArc: 1, slotsPerArc: 2, stageKind: 'mastery', stageLabel: '终测',
      topicTitle: '语法填空', strategy: 'modular_pack', blueprintTags: ['语法'], adaptiveBranch: 'standard',
      stageOutline: [{ slot: 0, kind: 'intro', label: '熟悉', status: 'done' }, { slot: 1, kind: 'mastery', label: '终测', status: 'active' }],
    };
    expect(LearningArcMetaSchema.parse(meta)).toEqual(meta);
    expect(LearningArcMetaSchema.safeParse({ ...meta, stageOutline: meta.stageOutline.slice(0, 1) }).success).toBe(false);
  });

  it('verifies 8 components -> 36 completed items + 8 faction emblems + mothership flag', () => {
    expect(SEASON1_ITEMS.components).toHaveLength(8);
    expect(SEASON1_ITEMS.completedItems).toHaveLength(36);
    expect(SEASON1_ITEMS.emblems).toHaveLength(8);
    expect(lookupCraftRecipe('C_SWORD', 'C_BOW')?.id).toBe('I_LORENTZ_RAIL');
    expect(lookupCraftRecipe('C_BOW', 'C_SWORD')?.id).toBe('I_LORENTZ_RAIL');
    expect(lookupCraftRecipe('C_RUBBING', 'C_RUBBING')?.id).toBe('I_MOTHERSHIP_FLAG');
  });

  it('verifies 24 augments (8 silver / 10 gold / 6 prismatic), 18 traits, and 190 lore voice lines', () => {
    expect(SEASON1_AUGMENTS).toHaveLength(24);
    expect(SEASON1_TRAITS.factions).toHaveLength(8);
    expect(SEASON1_TRAITS.roles).toHaveLength(6);
    expect(SEASON1_TRAITS.uniques).toHaveLength(4);
    expect(SEASON1_LORE.eras).toHaveLength(6);
    const totalVo = SEASON1_LORE.units.reduce((s, u) => s + u.voiceLines.length, 0);
    expect(totalVo).toBe(190);
  });

  it('enforces optional email without fake email, display orientation boundary, and learning hint/review isolation', () => {
    const regNoEmail = RegisterRequestSchema.parse({
      username: 'linxian_01',
      password: `cred_${Date.now()}`,
      nickname: '林弦',
      email: '',
    });
    expect(regNoEmail.email).toBeNull();

    expect(isV1SupportedDisplay({ fullscreen: true, orientation: 'landscape' })).toBe(true);
    expect(isV1SupportedDisplay({ fullscreen: false, orientation: 'landscape' })).toBe(true);
    expect(isV1SupportedDisplay({ fullscreen: true, orientation: 'portrait' })).toBe(false);
    expect(computeEstimatedEndTimeHHMM(new Date(2026, 10, 12, 14, 15, 0), 1800)).toBe('14:45');

    expect(() =>
      QuestionItemSchema.parse({
        questionId: 'BAD_1',
        familyId: 'F1',
        subject: 'english',
        knowledgeNode: 'N1',
        stepRole: 'resource_check',
        questionType: 'single_choice',
        assessmentKind: 'retrieval',
        allowMaterialReview: false,
        stemMd: 'Test',
        answerSpec: 'A',
        hintMd: 'Illegal hint on resource check!',
        explanationMd: 'Exp',
        sourceLicense: 'test',
      }),
    ).toThrow();
  });

  it('verifies reserved non-invasive extension contracts (CommunicationMessage text typing, AudioEventBus, QuestionIssueReport)', () => {
    const policy = new ConfigurableCommunicationPolicy({ allowTextChat: true });
    expect(policy.allowTextChat).toBe(true);
    expect(policy.filterTextPayload('  你好，第4轮准备升7人口  ')).toEqual({
      allowed: true,
      sanitized: '你好，第4轮准备升7人口',
    });
    policy.setBlock('u2', 'u1', true);
    expect(policy.isSenderBlocked('u2', 'u1')).toBe(true);

    const bus = new AudioEventBus();
    let starTriggered = 0;
    bus.setAdapter({
      onPhaseChange: () => {},
      onUnitPurchase: () => {},
      onUnitStarUp: ({ newStar }) => {
        starTriggered = newStar;
      },
      onBattleStart: () => {},
      onSkillCast: () => {},
      onUnitDeath: () => {},
      onRoundResult: () => {},
      onLessonAudioPlay: () => {},
    });
    bus.emit('onUnitStarUp', { unitId: 'S01', newStar: 3 });
    expect(starTriggered).toBe(3);

    const report = QuestionIssueReportSchema.parse({
      questionId: 'MATH_Q02',
      packVersion: '1.0.0',
      attemptRef: 'att_01',
      reasonCode: 'typo_or_formula',
    });
    expect(report.reasonCode).toBe('typo_or_formula');
  });
});
