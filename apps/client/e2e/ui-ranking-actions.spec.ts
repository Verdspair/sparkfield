import { expect } from '@playwright/test';
import { apiResponse, backToLobby, openSubpage, settleUi, visitLobby } from './support/flowHelpers.js';
import { defaultStanding, deferred, fail, ok, season, test } from './support/mockUi.js';

const board = (nickname: string) => ({
  entries: [{ leaderboardRank: 1, userId: nickname, nickname, tierLabel: '坚韧黑铁 III', rankScore: 100 }],
  nearbyEntries: [{ leaderboardRank: 1, userId: nickname, nickname, tierLabel: '坚韧黑铁 III', rankScore: 100 }],
  self: defaultStanding('standard'),
  isEmpty: false,
  selfInTopN: false,
  currentSeasonTerm: season,
});

test('late standard response cannot replace the selected quick board', async ({ page, mock }) => {
  const gate = deferred(); const started = deferred();
  await mock({
    'GET /api/ranking/standard': async (route) => {
      started.resolve(); await gate.promise; await ok(route, board('Standard Player'));
    },
    'GET /api/ranking/quick': (route) => ok(route, board('Quick Player')),
  });
  try {
    await visitLobby(page);
    await openSubpage(page, 'ranking'); await started.promise;
    await page.getByTestId('ranking-tab-quick').click();
    await expect(page.getByTestId('ranking-board-section')).toContainText('Quick Player');
    const response = apiResponse(page, '/api/ranking/standard');
    gate.resolve(); await (await response).finished(); await settleUi(page);
    await expect(page.getByTestId('ranking-tab-quick')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('ranking-board-section')).toContainText('Quick Player');
    await expect(page.getByTestId('ranking-board-section')).not.toContainText('Standard Player');
  } finally { gate.resolve(); }
});

test('failed quick request cannot show the previous standard board under quick', async ({ page, mock }) => {
  const gate = deferred(); const started = deferred();
  await mock({
    'GET /api/ranking/standard': (route) => ok(route, board('Standard Player')),
    'GET /api/ranking/quick': async (route) => {
      started.resolve(); await gate.promise; await fail(route);
    },
  });
  try {
    await visitLobby(page);
    await openSubpage(page, 'ranking');
    await expect(page.getByTestId('ranking-board-section')).toContainText('Standard Player');
    await page.getByTestId('ranking-tab-quick').click(); await started.promise;
    const response = apiResponse(page, '/api/ranking/quick');
    gate.resolve(); await (await response).finished(); await settleUi(page);
    await expect(page.getByTestId('ranking-tab-quick')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('ranking-empty-state')).toBeVisible();
    await expect(page.getByTestId('ranking-board-section')).not.toContainText('Standard Player');
  } finally { gate.resolve(); }
});

test('lobby, ranking and profile share RankBadgeButton and RankLadderModal with zero unranked copy', async ({ page, mock }) => {
  await mock({
    'GET /api/ranking/standard': (route) => ok(route, board('标准榜首')),
    'GET /api/ranking/deep': (route) => ok(route, {
      entries: [{ leaderboardRank: 1, userId: 'deep-1', nickname: '深度领航', tierLabel: '荣耀黄金 II', rankScore: 1050 }],
      nearbyEntries: [{ leaderboardRank: 1, userId: 'deep-1', nickname: '深度领航', tierLabel: '荣耀黄金 II', rankScore: 1050 }],
      self: defaultStanding('deep'),
      isEmpty: false,
      selfInTopN: false,
      currentSeasonTerm: season,
    }),
  });

  await visitLobby(page);
  const lobbyBadge = page.getByTestId('lobby-rank-badge-btn');
  await expect(lobbyBadge).toContainText('坚韧黑铁 IV');
  await expect(lobbyBadge).toContainText('0');
  await expect(page.getByTestId('lobby-mode-capsule')).not.toContainText('未定级');
  await expect(page.getByTestId('lobby-page')).not.toContainText('未定级');

  await lobbyBadge.click();
  const modal = page.getByTestId('rank-ladder-modal');
  await expect(modal).toBeVisible();
  await expect(modal.getByTestId('rank-ladder-self-tier')).toHaveText('坚韧黑铁 IV');
  await expect(modal.getByTestId('rank-ladder-self-score')).toHaveText('0');
  await expect(modal.getByTestId('rank-ladder-slider')).toHaveAttribute('aria-valuenow', '0');
  await expect(modal.getByTestId('rank-ladder-nearby-section')).toContainText('标准榜首');
  await modal.getByTestId('rank-ladder-close-btn').click();
  await expect(modal).toHaveCount(0);

  await openSubpage(page, 'ranking');
  await expect(page.getByTestId('ranking-header-rank-badge')).toContainText('坚韧黑铁 IV');
  await expect(page.getByTestId('self-ranking-rank-badge')).toContainText('坚韧黑铁 IV');
  await expect(page.getByTestId('leaderboard-row-1').locator('.sf-rank-emblem')).toBeVisible();
  await page.getByTestId('self-ranking-rank-badge').click();
  await expect(modal).toBeVisible();
  await modal.getByTestId('rank-ladder-close-btn').click();
  await backToLobby(page);

  await openSubpage(page, 'profile');
  await expect(page.getByTestId('profile-rank-badge-quick')).toContainText('坚韧黑铁 IV');
  await expect(page.getByTestId('profile-rank-badge-standard')).toContainText('坚韧黑铁 IV');
  await expect(page.getByTestId('profile-rank-badge-deep')).toContainText('坚韧黑铁 IV');
  await expect(page.getByTestId('profile-page')).not.toContainText('未定级');
  await page.getByTestId('profile-rank-badge-deep').click();
  await expect(modal).toBeVisible();
  await expect(modal.getByTestId('rank-ladder-tab-deep')).toHaveAttribute('aria-selected', 'true');
  await expect(modal.getByTestId('rank-ladder-nearby-section')).toContainText('深度领航');
  await modal.getByTestId('rank-ladder-close-btn').click();
});
