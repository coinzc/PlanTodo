import { app, ipcMain, net, shell } from 'electron';
import updaterPkg from 'electron-updater';

const { autoUpdater } = updaterPkg;

const GITHUB_OWNER = 'coinzc';
const GITHUB_REPO = 'PlanTodo';
const RELEASES_PAGE_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const LATEST_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const INITIAL_DELAY_MS = 10_000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

/**
 * Compares two semver strings (supports optional leading 'v' and pre-release like '0.4.0-beta.1').
 * Returns >0 if a > b, <0 if a < b, 0 if equal.
 */
export function compareSemver(a, b) {
  const cleanA = String(a || '0.0.0').trim().replace(/^v/i, '');
  const cleanB = String(b || '0.0.0').trim().replace(/^v/i, '');
  const [coreA, preA] = cleanA.split('-', 2);
  const [coreB, preB] = cleanB.split('-', 2);

  const numsA = coreA.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const numsB = coreB.split('.').map((n) => Number.parseInt(n, 10) || 0);

  for (let i = 0; i < 3; i++) {
    const diff = (numsA[i] ?? 0) - (numsB[i] ?? 0);
    if (diff !== 0) return diff;
  }

  if (!preA && !preB) return 0;
  if (!preA && preB) return 1; // 0.4.0 > 0.4.0-beta.1
  if (preA && !preB) return -1;

  const segsA = preA.split('.');
  const segsB = preB.split('.');
  const len = Math.max(segsA.length, segsB.length);
  for (let i = 0; i < len; i++) {
    const sa = segsA[i];
    const sb = segsB[i];
    if (sa === undefined) return -1;
    if (sb === undefined) return 1;
    const na = Number(sa);
    const nb = Number(sb);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) {
      if (na !== nb) return na - nb;
    } else if (sa !== sb) {
      return sa.localeCompare(sb);
    }
  }
  return 0;
}

export function initDesktopUpdater({
  getMainWindow,
  isPortable,
  onBeforeInstall,
  debugLog = () => {},
}) {
  let autoCheckEnabled = true;
  let initialTimer = null;
  let periodicTimer = null;
  let status = {
    phase: 'idle',
    currentVersion: app.getVersion(),
    latestVersion: undefined,
    percent: undefined,
    releaseUrl: RELEASES_PAGE_URL,
    isPortable: Boolean(isPortable),
    message: undefined,
    checkedAt: undefined,
  };

  function setStatus(patch) {
    status = {
      ...status,
      ...patch,
      currentVersion: app.getVersion(),
      isPortable: Boolean(isPortable),
    };
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('desktop:update-status', status);
    }
    return status;
  }

  async function checkViaGithubApi() {
    setStatus({
      phase: 'checking',
      message: undefined,
      checkedAt: new Date().toISOString(),
    });
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      const response = await net.fetch(LATEST_API_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `PlanTodo/${app.getVersion()}`,
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`GitHub Release 查询返回 HTTP ${response.status}`);
      }

      const json = await response.json();
      const latestTag = typeof json.tag_name === 'string' ? json.tag_name.replace(/^v/i, '') : '';
      const htmlUrl = typeof json.html_url === 'string' ? json.html_url : RELEASES_PAGE_URL;

      if (latestTag && compareSemver(latestTag, app.getVersion()) > 0) {
        return setStatus({
          phase: 'available',
          latestVersion: latestTag,
          releaseUrl: htmlUrl,
          message: isPortable
            ? `发现新版本 v${latestTag}（便携版请前往下载替换）`
            : `发现新版本 v${latestTag}`,
        });
      }

      return setStatus({
        phase: 'up_to_date',
        latestVersion: latestTag || app.getVersion(),
        releaseUrl: htmlUrl,
        message: '当前已是最新版本',
      });
    } catch (err) {
      debugLog('Portable/dev update check failed', err);
      return setStatus({
        phase: 'error',
        message: err instanceof Error ? err.message : '检查更新失败，请检查网络连接',
      });
    }
  }

  function wireNsisAutoUpdater() {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowPrerelease = app.getVersion().includes('-');

    autoUpdater.on('checking-for-update', () => {
      setStatus({
        phase: 'checking',
        message: undefined,
        checkedAt: new Date().toISOString(),
      });
    });

    autoUpdater.on('update-available', (info) => {
      setStatus({
        phase: 'downloading',
        latestVersion: info?.version,
        percent: 0,
        message: `发现新版本 v${info?.version ?? ''}，正在后台下载...`,
      });
    });

    autoUpdater.on('download-progress', (progress) => {
      setStatus({
        phase: 'downloading',
        percent: Math.round(progress?.percent ?? 0),
      });
    });

    autoUpdater.on('update-downloaded', (info) => {
      setStatus({
        phase: 'downloaded',
        latestVersion: info?.version,
        percent: 100,
        message: `新版本 v${info?.version ?? ''} 已下载就绪，重启即可完成更新`,
      });
    });

    autoUpdater.on('update-not-available', (info) => {
      setStatus({
        phase: 'up_to_date',
        latestVersion: info?.version ?? app.getVersion(),
        message: '当前已是最新版本',
      });
    });

    autoUpdater.on('error', (err) => {
      debugLog('autoUpdater error', err);
      setStatus({
        phase: 'error',
        message: err?.message ? `检查更新失败：${err.message.slice(0, 100)}` : '检查更新失败',
      });
    });
  }

  async function checkForUpdates() {
    if (status.phase === 'checking' || status.phase === 'downloading') {
      return status;
    }
    if (!app.isPackaged || isPortable) {
      return checkViaGithubApi();
    }
    try {
      await autoUpdater.checkForUpdates();
      return status;
    } catch (err) {
      debugLog('autoUpdater.checkForUpdates threw', err);
      return setStatus({
        phase: 'error',
        message: err instanceof Error ? err.message : '检查更新失败',
      });
    }
  }

  function installOrOpenDownload() {
    if (!app.isPackaged || isPortable) {
      void shell.openExternal(status.releaseUrl || RELEASES_PAGE_URL);
      return { action: 'opened_external', url: status.releaseUrl || RELEASES_PAGE_URL };
    }
    if (status.phase === 'downloaded') {
      onBeforeInstall?.();
      setImmediate(() => {
        autoUpdater.quitAndInstall(false, true);
      });
      return { action: 'quit_and_install' };
    }
    void shell.openExternal(status.releaseUrl || RELEASES_PAGE_URL);
    return { action: 'opened_external', url: status.releaseUrl || RELEASES_PAGE_URL };
  }

  function scheduleTimers() {
    if (initialTimer) clearTimeout(initialTimer);
    if (periodicTimer) clearInterval(periodicTimer);
    if (!app.isPackaged || !autoCheckEnabled) return;

    initialTimer = setTimeout(() => {
      if (autoCheckEnabled) void checkForUpdates();
    }, INITIAL_DELAY_MS);

    periodicTimer = setInterval(() => {
      if (autoCheckEnabled) void checkForUpdates();
    }, CHECK_INTERVAL_MS);
  }

  if (app.isPackaged && !isPortable) {
    wireNsisAutoUpdater();
  }

  ipcMain.handle('desktop:update-get-status', () => status);
  ipcMain.handle('desktop:update-check', () => checkForUpdates());
  ipcMain.handle('desktop:update-install', () => installOrOpenDownload());
  ipcMain.on('desktop:update-set-auto', (_event, enabled) => {
    const next = Boolean(enabled);
    if (next !== autoCheckEnabled) {
      autoCheckEnabled = next;
      scheduleTimers();
    }
  });

  scheduleTimers();

  return {
    checkForUpdates,
    getStatus: () => status,
    dispose: () => {
      if (initialTimer) clearTimeout(initialTimer);
      if (periodicTimer) clearInterval(periodicTimer);
    },
  };
}
