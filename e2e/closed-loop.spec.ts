import { expect, test } from '@playwright/test';

test.describe('PlanTodo v1.0.0 closed-loop E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // Ensure clean state by loading rich demo data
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
    await expect(page.getByTestId('about-version')).toContainText('1.0.0');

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

  test('7. Global Quick Capture (Q) parses inline duration, schedule, core, and target hints', async ({
    page,
  }) => {
    await page.keyboard.press('q');
    const input = page.getByTestId('quick-capture-input');
    await expect(input).toBeVisible();

    await input.fill('撰写架构评审材料 45m @15:30 !core #明天');
    const chips = page.getByTestId('quick-capture-chips');
    await expect(chips).toContainText('明天');
    await expect(chips).toContainText('0:45');
    await expect(chips).toContainText('15:30');
    await expect(chips).toContainText('核心');

    await input.press('Enter');
    await expect(input).toBeHidden();

    await page.getByRole('button', { name: /^规划明天/ }).first().click();
    const row = page.locator('div.group', { hasText: '撰写架构评审材料' }).first();
    await expect(row).toBeVisible();
    await expect(row.getByTestId('task-scheduled-badge')).toHaveText('15:30');
  });

  test('8. Returning user with empty Today sees MorningKickoffCard instead of unconfirmed Demo CTA', async ({
    page,
  }) => {
    // Navigate to Settings and import a backup that has only Inbox + Routines (0 Today tasks)
    await page.getByRole('button', { name: /^设置/ }).first().click();
    const returningUserBackup = JSON.stringify({
      schemaVersion: 2,
      exportedAt: '2026-12-25T08:00:00.000Z',
      data: {
        tasks: [
          {
            id: 'inbox_morning_1',
            title: '回复合作伙伴需求邮件',
            bucket: 'inbox',
            plannedDate: null,
            tier: 'optional',
            estimatedMinutes: 30,
            actualMinutes: 0,
            status: 'todo',
            subtasks: [],
            postponedCount: 0,
            createdAt: '2026-12-24T10:00:00.000Z',
            completedAt: null,
          },
        ],
        dayPlans: {},
        reviews: [],
        routines: [
          {
            id: 'rtn_morning_1',
            title: '晨间站会与同步',
            estimatedMinutes: 30,
            defaultTier: 'core',
            createdAt: '2026-12-20T09:00:00.000Z',
          },
        ],
        settings: {
          defaultBudgetMinutes: 360,
          dayStartHour: 9,
          dayEndHour: 21,
          checkinTimes: ['13:00', '17:00'],
          shutdownReminderTime: '21:00',
          notificationsEnabled: false,
          theme: 'light',
          askActualOnComplete: true,
          useEstimationBias: true,
          autoCheckUpdates: true,
        },
      },
    });

    await page.locator('input[type="file"]').setInputFiles({
      name: 'returning-user.json',
      mimeType: 'application/json',
      buffer: Buffer.from(returningUserBackup, 'utf-8'),
    });

    await page.getByRole('button', { name: /^今日执行/ }).first().click();
    const kickoff = page.getByTestId('morning-kickoff-card');
    await expect(kickoff).toBeVisible();
    await expect(page.getByRole('button', { name: '载入示例数据' })).toHaveCount(0);

    // One-click inject routine into Today Core
    await kickoff.getByRole('button', { name: '+核心' }).first().click();
    await expect(page.getByText('晨间站会与同步').first()).toBeVisible();
  });

  test('9. Near 7-Day Horizon: schedule Inbox item to +3d, switch day tab, and batch-inject matching routines', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /^收集箱/ }).first().click();
    const composer = page.getByPlaceholder('记下闪过的念头或待办，回车存入...');
    await composer.fill('准备下周客户演示稿');
    await composer.press('Enter');

    const row = page.locator('div.group', { hasText: '准备下周客户演示稿' }).first();
    await row.hover();
    await row.getByTestId('inbox-date-picker-btn').click();
    await row.getByTestId('inbox-pick-day-3').click();

    await page.getByRole('button', { name: /^规划明天/ }).first().click();
    await expect(page.getByTestId('horizon-strip')).toBeVisible();
    await page.getByTestId('horizon-day-3').click();
    await expect(page.getByTestId('horizon-day-3')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(
      page.getByRole('button', { name: '准备下周客户演示稿', exact: true })
    ).toBeVisible();

    // Switch TomorrowRail to Routines tab and batch inject matching routines for +3d
    await page.getByRole('tab', { name: /^例行模板/ }).click();
    const batchBtn = page.getByTestId('batch-apply-routines-btn');
    await expect(batchBtn).toBeVisible();
    await batchBtn.click();
    await expect(
      page.getByRole('button', { name: '深度阅读 30 分钟并记录笔记', exact: true })
    ).toBeVisible();
  });

  test('10. Ctrl+K Command Palette searches historical completed tasks and jumps to expanded Review day ledger', async ({
    page,
  }) => {
    await page.keyboard.press('Control+k');
    const paletteInput = page.getByTestId('command-palette-input');
    await expect(paletteInput).toBeVisible();

    // Search a historical completed task from demo data (9 days ago)
    await paletteInput.fill('重构数据库存储适配层');
    const resultItem = page.getByTestId('palette-task-item').first();
    await expect(resultItem).toBeVisible();
    await expect(resultItem).toContainText('重构数据库存储适配层');

    await resultItem.click();
    await expect(paletteInput).toBeHidden();

    // Should land on ReviewView with that date's task ledger expanded and visible
    await expect(page.getByTestId('completion-heatmap')).toBeVisible();
    await expect(page.getByText('重构数据库存储适配层')).toBeVisible();
  });

  test('11. ReviewView expands historical day ledger and triggers Markdown period report export', async ({
    page,
  }) => {
    await page.getByRole('button', { name: /^复盘统计/ }).first().click();

    // Expand the most recent review row (yesterday)
    const firstExpandBtn = page.locator('[data-testid^="review-expand-"]').first();
    await expect(firstExpandBtn).toBeVisible();
    await firstExpandBtn.click();
    const firstLedger = page.locator('[data-testid^="review-day-ledger-"]').first();
    await expect(firstLedger).toBeVisible();
    await expect(firstLedger.getByText('归档上周会议纪要与行动项')).toBeVisible();

    // Trigger Markdown export button
    await page.getByTestId('export-markdown-report-btn').click();
    await expect(
      page.getByText(/已复制 Markdown 复盘小结|已下载 Markdown 复盘报告/)
    ).toBeVisible();
  });

  test('12. Importing an .ics calendar file adds fixed meeting occupancy blocks to timeline and suggests net focus budget deduction', async ({
    page,
  }) => {
    // Build a local-time .ics file for today 14:00-15:30 (90m)
    const todayIso = await page.evaluate(() => {
      const d = new Date();
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}${m}${day}`;
    });

    const sampleIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:e2e-meeting-1',
      'SUMMARY:架构评审固定会议',
      `DTSTART:${todayIso}T140000`,
      `DTEND:${todayIso}T153000`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    await page.getByRole('button', { name: /^设置/ }).first().click();
    await page.getByTestId('toggle-sync-hub-btn').click();
    await expect(page.getByTestId('sync-hub-panel')).toBeVisible();

    await page.getByTestId('ics-file-input').setInputFiles({
      name: 'meetings.ics',
      mimeType: 'text/calendar',
      buffer: Buffer.from(sampleIcs, 'utf-8'),
    });

    await expect(page.getByText(/已导入近 7 天共 1 项固定日程/)).toBeVisible();

    await page.getByRole('button', { name: /^今日执行/ }).first().click();
    // Meeting appears in fixed event section and hatched event block on timeline
    await expect(
      page
        .getByTestId('today-timeline')
        .getByTestId('timeline-block-event')
        .filter({ hasText: '架构评审固定会议' })
    ).toBeVisible();

    // Net focus budget deduction nudge appears (6:00 - 1:30 = 4:30) and applies cleanly
    const nudge = page.getByTestId('meeting-budget-nudge');
    await expect(nudge).toBeVisible();
    await expect(nudge).toContainText('1:30');
    await nudge.getByRole('button', { name: /调整为 4:30/ }).click();
    await expect(nudge).toBeHidden();
  });

  test('13. PWA home-screen shortcut (?capture=1) auto-opens QuickCaptureModal and parses #会议', async ({
    page,
  }) => {
    await page.goto('/?capture=1');
    const input = page.getByTestId('quick-capture-input');
    await expect(input).toBeVisible();

    await input.fill('客户需求同步会 45m @16:30 #会议 #今天');
    const chips = page.getByTestId('quick-capture-chips');
    await expect(chips).toContainText('固定日程');
    await expect(chips).toContainText('16:30');
    await input.press('Enter');

    await expect(input).toBeHidden();
    await expect(
      page
        .getByTestId('today-timeline')
        .getByTestId('timeline-block-event')
        .filter({ hasText: '客户需求同步会' })
    ).toBeVisible();
  });
});
