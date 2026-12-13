import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron, expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('Electron desktop launches with preload bridge and syncs Fullscreen Clock titleBarOverlay colors', async () => {
  const tempUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'plantodo-e2e-'));

  const electronApp = await electron.launch({
    args: [rootDir],
    cwd: rootDir,
    env: {
      ...process.env,
      PLANTODO_TEST_USER_DATA: tempUserData,
    },
  });

  try {
    const window = await electronApp.firstWindow();
    await window.waitForLoadState('domcontentloaded');

    // 1. Verify preload bridge & version/buildCommit injection
    const initialState = await window.evaluate(async () => {
      return await window.planDesktop?.getState();
    });
    expect(initialState?.isDesktop).toBe(true);
    expect(initialState?.version).toBe('0.4.0-beta.1');
    expect(initialState?.buildCommit).toBeTruthy();

    // 2. Open Fullscreen Clock (default theme 'obsidian' #111312) and verify titleBarOverlay override
    await window.getByRole('button', { name: /^全屏时钟/ }).first().click();
    await expect
      .poll(async () => {
        const st = await window.evaluate(() => window.planDesktop?.getState());
        return st?.titleBarOverride?.color;
      })
      .toBe('#111312');

    // 3. Close Fullscreen Clock (Escape) and verify titleBarOverride resets to null
    await window.keyboard.press('Escape');
    await expect
      .poll(async () => {
        const st = await window.evaluate(() => window.planDesktop?.getState());
        return st?.titleBarOverride ?? null;
      })
      .toBeNull();
  } finally {
    await electronApp.close();
    try {
      fs.rmSync(tempUserData, { recursive: true, force: true });
    } catch {
      // Ignore Windows temp file lock cleanup delay
    }
  }
});
