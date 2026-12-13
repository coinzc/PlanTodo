import { expect, test } from '@playwright/test';

test.describe('PlanTodo v0.4.0 closed-loop E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // Ensure clean state by loading rich v0.4.0 demo data
    await page.getByRole('button', { name: '载入示例数据' }).click();
  });

  test('1. Inbox -> schedule into Tomorrow -> CapacityBar displays estimation bias overlay', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /^收集箱/ }).first().click();

    const composer = page.getByPlaceholder('记下闪过的念头或待办，回车存入...');
    await composer.fill('整理 Q4 复盘材料');
    await composer.press('Enter');

    const newRow = page.locator('div.group', { hasText: '整理 Q4 复盘材料' }).first();
    await expect(newRow).toBeVisible();
    await newRow.getByRole('button', { name: '明天' }).click();

    await page.getByRole('button', { name: /^规划明天/ }).first().click();
    await expect(
      page.getByRole('button', { name: '整理 Q4 复盘材料', exact: true })
    ).toBeVisible();

    // Demo data has 9 underestimated historical tasks (~1.24x), so rail CapacityBar shows bias overlay
    const railCapacity = page.getByLabel('明日容量预算');
    await expect(railCapacity.getByTestId('capacity-bias-hint')).toBeVisible();
    await expect(railCapacity.getByTestId('capacity-bias-hint')).toContainText('平均低估');
    await expect(railCapacity.getByTestId('capacity-bias-segment')).toBeVisible();
  });

  test('2. Today: assign time slot -> timeline shows scheduled block and projected finish time', async ({
    page,
  }) => {
    await expect(page.getByTestId('today-timeline')).toBeVisible();
    await expect(page.getByTestId('projected-finish-time')).toBeVisible();

    // Pick an unscheduled todo task and assign 16:00 via inline schedule picker
    const targetRow = page
      .locator('div.group', { hasText: '完成本周项目方案的核心架构稿' })
      .first();
    await targetRow.hover();
    await targetRow.getByRole('button', { name: '安排时段' }).click();

    const picker = targetRow.getByTestId('schedule-picker');
    await expect(picker).toBeVisible();
    await picker.getByRole('button', { name: '16:00' }).click();

    await expect(targetRow.getByTestId('task-scheduled-badge')).toHaveText('16:00');
    await expect(
      page
        .getByTestId('today-timeline')
        .getByTestId('timeline-block-scheduled')
        .filter({ hasText: '完成本周项目方案的核心架构稿' })
    ).toBeVisible();
  });

  test('3. Completing an untimed task opens ActualTimePrompt and records +50% actual duration', async ({
    page,
  }) => {
    const untimedRow = page
      .locator('div.group', { hasText: '整理本月个人财务与账单核对' })
      .first();

    await untimedRow.getByRole('button', { name: '标为已完成' }).click();

    const prompt = untimedRow.getByTestId('actual-time-prompt');
    await expect(prompt).toBeVisible();
    await prompt.getByRole('button', { name: /\+50%/ }).click();

    await expect(prompt).toBeHidden();
    // 60m + 50% = 1h 30m
    await expect(untimedRow.getByTestId('actual-vs-est')).toContainText('预 1h');
    await expect(untimedRow.getByTestId('actual-vs-est')).toContainText('实 1h 30m');
  });

  test('4. Evening Shutdown shows non-automatic PostponeAdvice for >= 3x postponed task', async ({
    page,
  }) => {
    await page.getByRole('button', { name: '晚间收尾' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: /处理未完成/ }).click();

    // Demo data includes a task postponed 3 times ("系统整理年度知识库与阅读书单归档")
    const advice = dialog.getByTestId('postpone-advice');
    await expect(advice).toBeVisible();
    await expect(advice).toContainText('已顺延 3 次');

    // Splitting into 2 smaller actionable tasks works inline inside Shutdown
    await advice.getByRole('button', { name: /拆成 2–3 小步/ }).click();
    const splitForm = advice.getByTestId('postpone-split-form');
    const inputs = splitForm.locator('input[type="text"]');
    await inputs.nth(0).fill('先归档今年读完的 5 本技术书');
    await inputs.nth(1).fill('清理失效收藏夹链接');
    await splitForm.getByRole('button', { name: '确认拆分' }).click();

    await expect(dialog.getByText('先归档今年读完的 5 本技术书')).toBeVisible();
    await expect(dialog.getByText('清理失效收藏夹链接')).toBeVisible();
  });

  test('5. Review Insights renders period comparison KPIs, 26-week SVG heatmap, and scatter plot', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /^复盘统计/ }).first().click();

    await expect(page.getByTestId('period-report-cards')).toBeVisible();
    await expect(page.getByTestId('completion-heatmap')).toBeVisible();
    await expect(page.getByTestId('estimation-scatter')).toBeVisible();
    expect(await page.getByTestId('scatter-point').count()).toBeGreaterThan(0);

    // Switch across 近 7 天 | 本周 | 本月 tabs cleanly
    await page.getByRole('tab', { name: '本周' }).click();
    await expect(page.getByRole('tab', { name: '本周' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await page.getByRole('tab', { name: '本月' }).click();
    await expect(page.getByRole('tab', { name: '本月' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  test('6. Importing a legacy schemaVersion 1 JSON backup auto-migrates to v2 and saves a pre-import snapshot', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /^设置/ }).first().click();
    await expect(page.getByTestId('about-version')).toContainText('0.4.0-beta.1');

    const beforeCount = await page.getByTestId('snapshot-row').count();

    const legacyV1Backup = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-12-01T10:00:00.000Z',
      data: {
        tasks: [
          {
            id: 'legacy_v1_task',
            title: '从旧版 v1 导入的历史核心任务',
            bucket: 'inbox',
            plannedDate: null,
            tier: 'optional',
            estimatedMinutes: 45,
            actualMinutes: 0,
            status: 'todo',
            subtasks: [],
            postponedCount: 0,
            createdAt: '2026-12-01T10:00:00.000Z',
            completedAt: null,
          },
        ],
        dayPlans: {},
        reviews: [],
        routines: [],
        settings: {
          defaultBudgetMinutes: 360,
          dayStartHour: 9,
          dayEndHour: 21,
          checkinTimes: ['13:00', '17:00'],
          shutdownReminderTime: '21:00',
          notificationsEnabled: false,
          theme: 'light',
        },
      },
    });

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'legacy-v1.json',
      mimeType: 'application/json',
      buffer: Buffer.from(legacyV1Backup, 'utf-8'),
    });

    await expect(page.getByTestId('snapshot-row')).toHaveCount(beforeCount + 1);
    await expect(page.getByTestId('snapshot-row').first()).toContainText('导入恢复前备份');

    // Verify imported v1 task is live in Inbox
    await page.getByRole('button', { name: /^收集箱/ }).first().click();
    await expect(page.getByText('从旧版 v1 导入的历史核心任务')).toBeVisible();
  });
});
