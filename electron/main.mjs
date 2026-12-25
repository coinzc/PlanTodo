import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  app,
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  nativeTheme,
  net,
  protocol,
  screen,
  shell,
} from 'electron';
import { initDesktopUpdater } from './updater.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const isDev =
  !app.isPackaged &&
  (process.argv.includes('--dev') || process.env.PLAN_DESKTOP_DEV === '1');
const isDebug = process.env.PLANTODO_DEBUG === '1' || isDev;
const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
const SHORTCUT_ACCELERATOR = 'CommandOrControl+Alt+P';
const SHORTCUT_LABEL = 'Ctrl+Alt+P';
const QUICK_CAPTURE_ACCELERATOR = 'CommandOrControl+Alt+N';
const QUICK_CAPTURE_LABEL = 'Ctrl+Alt+N';

function debugLog(...args) {
  if (isDebug) {
    console.log('[PlanTodo]', ...args);
  }
}

function resolveBuildCommit() {
  try {
    const infoPath = path.join(distDir, 'build-info.json');
    if (fs.existsSync(infoPath)) {
      const parsed = JSON.parse(fs.readFileSync(infoPath, 'utf-8'));
      if (typeof parsed.buildCommit === 'string' && parsed.buildCommit) {
        return parsed.buildCommit;
      }
    }
  } catch {
    // Ignore read error
  }
  try {
    return execSync('git rev-parse --short HEAD', {
      cwd: rootDir,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    return 'unknown';
  }
}

const BUILD_COMMIT = resolveBuildCommit();

const NORMAL_MIN_W = 400;
const NORMAL_MIN_H = 640;
const MINI_W = 360;
const MINI_H = 104;
const MINI_MIN_W = 300;
const MINI_MIN_H = 88;

// Register stable privileged origin app://plantodo so IndexedDB data persists even if portable exe moves
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

// Isolated userData directory for Playwright Electron smoke tests
const isE2ETest = Boolean(process.env.PLANTODO_TEST_USER_DATA);
if (isE2ETest && process.env.PLANTODO_TEST_USER_DATA) {
  app.setPath('userData', process.env.PLANTODO_TEST_USER_DATA);
}

// Enforce single desktop instance
const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let tray = null;
let isQuitting = false;
let currentAlwaysOnTop = false;
let preMiniAlwaysOnTop = false;
let isMiniMode = false;
let isFullScreen = false;
let normalBounds = null;
let currentIsDark = false;
let currentThemeMode = 'light';
let titleBarOverride = null;
let trayHintShown = false;
let quickCaptureReturnState = null;
let currentTrayTooltip = `PlanTodo · 日计（${SHORTCUT_LABEL} 唤起）`;

function getStateFilePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function isRectVisibleOnAnyDisplay(bounds) {
  if (typeof bounds.x !== 'number' || typeof bounds.y !== 'number') return false;
  const displays = screen.getAllDisplays();
  // Ensure at least a 80x40 strip of the window top bar lies inside an active display workArea
  return displays.some((display) => {
    const wa = display.workArea;
    const overlapX =
      Math.min(bounds.x + bounds.width, wa.x + wa.width) - Math.max(bounds.x, wa.x);
    const overlapY =
      Math.min(bounds.y + 48, wa.y + wa.height) - Math.max(bounds.y, wa.y);
    return overlapX >= 80 && overlapY >= 24;
  });
}

function loadWindowState() {
  try {
    const raw = fs.readFileSync(getStateFilePath(), 'utf-8');
    const parsed = JSON.parse(raw);
    const width =
      typeof parsed.width === 'number' ? Math.max(NORMAL_MIN_W, parsed.width) : 1320;
    const height =
      typeof parsed.height === 'number' ? Math.max(NORMAL_MIN_H, parsed.height) : 800;
    const candidate = {
      width,
      height,
      x: typeof parsed.x === 'number' ? parsed.x : undefined,
      y: typeof parsed.y === 'number' ? parsed.y : undefined,
    };
    const safeVisible = isRectVisibleOnAnyDisplay(candidate);
    return {
      width,
      height,
      x: safeVisible ? candidate.x : undefined,
      y: safeVisible ? candidate.y : undefined,
      alwaysOnTop: Boolean(parsed.alwaysOnTop),
      isDark: Boolean(parsed.isDark),
      trayHintShown: Boolean(parsed.trayHintShown),
    };
  } catch {
    return {
      width: 1320,
      height: 800,
      x: undefined,
      y: undefined,
      alwaysOnTop: false,
      isDark: false,
      trayHintShown: false,
    };
  }
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const bounds = isMiniMode && normalBounds ? normalBounds : mainWindow.getBounds();
    fs.writeFileSync(
      getStateFilePath(),
      JSON.stringify(
        {
          width: bounds.width,
          height: bounds.height,
          x: bounds.x,
          y: bounds.y,
          alwaysOnTop: isMiniMode ? preMiniAlwaysOnTop : currentAlwaysOnTop,
          isDark: currentIsDark,
          trayHintShown,
        },
        null,
        2
      )
    );
  } catch {
    // Ignore disk write issues on shutdown
  }
}

function resolveAssetPath(filename) {
  const candidates = [
    path.join(rootDir, 'build', filename),
    path.join(rootDir.replace('app.asar', 'app.asar.unpacked'), 'build', filename),
    path.join(process.resourcesPath ?? '', filename),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[0];
}

function loadNativeIcon(filename, fallbackFilename) {
  const target = resolveAssetPath(filename);
  const chosen = fs.existsSync(target)
    ? target
    : fallbackFilename
      ? resolveAssetPath(fallbackFilename)
      : target;
  try {
    const buf = fs.readFileSync(chosen);
    return nativeImage.createFromBuffer(buf);
  } catch {
    return nativeImage.createFromPath(chosen);
  }
}

function getDesktopStatePayload() {
  return {
    isDesktop: true,
    alwaysOnTop: currentAlwaysOnTop,
    miniMode: isMiniMode,
    fullScreen: isFullScreen,
    shortcut: SHORTCUT_LABEL,
    quickCaptureShortcut: QUICK_CAPTURE_LABEL,
    version: app.getVersion(),
    buildCommit: BUILD_COMMIT,
    isPortable,
    titleBarOverride,
  };
}

function broadcastDesktopState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('desktop:state-changed', getDesktopStatePayload());
}

function isHexDark(hex) {
  const clean = typeof hex === 'string' ? hex.replace('#', '') : '';
  if (clean.length < 6) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

function applyTitleBarColors(bg, symbol) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  debugLog('applyTitleBarColors', { bg, symbol, isMiniMode, isFullScreen });
  mainWindow.setBackgroundColor(bg);
  if (typeof mainWindow.setTitleBarOverlay === 'function') {
    try {
      mainWindow.setTitleBarOverlay({
        color: bg,
        symbolColor: symbol,
        height: isMiniMode ? 28 : 34,
      });
    } catch (err) {
      debugLog('setTitleBarOverlay unsupported or failed', err);
    }
  }
}

function applyTitleBarTheme(isDark) {
  currentIsDark = Boolean(isDark);
  if (titleBarOverride) {
    nativeTheme.themeSource = isHexDark(titleBarOverride.color) ? 'dark' : 'light';
    applyTitleBarColors(titleBarOverride.color, titleBarOverride.symbolColor);
    return;
  }
  nativeTheme.themeSource = currentThemeMode;
  const bg = currentIsDark ? '#111513' : '#FAF8F4';
  const symbol = currentIsDark ? '#BCC6C1' : '#4A514D';
  applyTitleBarColors(bg, symbol);
}

function setTitleBarOverride(override) {
  debugLog('setTitleBarOverride IPC received', override);
  if (
    override &&
    typeof override === 'object' &&
    typeof override.color === 'string' &&
    /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(override.color) &&
    typeof override.symbolColor === 'string' &&
    /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(override.symbolColor)
  ) {
    titleBarOverride = {
      color: override.color,
      symbolColor: override.symbolColor,
    };
    nativeTheme.themeSource = isHexDark(titleBarOverride.color) ? 'dark' : 'light';
    applyTitleBarColors(titleBarOverride.color, titleBarOverride.symbolColor);
    broadcastDesktopState();
    return;
  }
  titleBarOverride = null;
  applyTitleBarTheme(currentIsDark);
  broadcastDesktopState();
}

function setAlwaysOnTop(nextValue) {
  currentAlwaysOnTop = Boolean(nextValue);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(currentAlwaysOnTop, isMiniMode ? 'floating' : 'normal');
  }
  saveWindowState();
  rebuildTrayMenu();
  broadcastDesktopState();
  return currentAlwaysOnTop;
}

function setMiniMode(enable) {
  if (!mainWindow || mainWindow.isDestroyed()) return isMiniMode;
  const next = Boolean(enable);
  if (next === isMiniMode) return isMiniMode;

  if (next) {
    normalBounds = mainWindow.getBounds();
    preMiniAlwaysOnTop = currentAlwaysOnTop;
    isMiniMode = true;
    mainWindow.setMinimumSize(MINI_MIN_W, MINI_MIN_H);
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    }
    const display = screen.getDisplayMatching(normalBounds);
    const wa = display.workArea;
    const miniX = Math.max(wa.x + 12, wa.x + wa.width - MINI_W - 20);
    const miniY = wa.y + 20;
    mainWindow.setBounds({ x: miniX, y: miniY, width: MINI_W, height: MINI_H }, true);
    currentAlwaysOnTop = true;
    mainWindow.setAlwaysOnTop(true, 'floating');
  } else {
    isMiniMode = false;
    mainWindow.setMinimumSize(NORMAL_MIN_W, NORMAL_MIN_H);
    const restore = normalBounds ?? { width: 1320, height: 800 };
    if (isRectVisibleOnAnyDisplay(restore)) {
      mainWindow.setBounds(restore, true);
    } else {
      mainWindow.setSize(
        Math.max(NORMAL_MIN_W, restore.width || 1320),
        Math.max(NORMAL_MIN_H, restore.height || 800),
        true
      );
      mainWindow.center();
    }
    currentAlwaysOnTop = preMiniAlwaysOnTop;
    mainWindow.setAlwaysOnTop(currentAlwaysOnTop, 'normal');
  }

  applyTitleBarTheme(currentIsDark);
  saveWindowState();
  rebuildTrayMenu();
  broadcastDesktopState();
  return isMiniMode;
}

function showAndFocusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function toggleWindowVisibility() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide();
  } else {
    showAndFocusWindow();
  }
}

function openQuickCapture() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (!quickCaptureReturnState) {
    quickCaptureReturnState = {
      wasHidden: !mainWindow.isVisible() || mainWindow.isMinimized(),
      wasMini: isMiniMode,
    };
  }
  if (isMiniMode) {
    setMiniMode(false);
  }
  showAndFocusWindow();
  mainWindow.webContents.send('desktop:open-quick-capture');
}

function finishQuickCapture() {
  if (!mainWindow || mainWindow.isDestroyed() || !quickCaptureReturnState) return;
  const { wasHidden, wasMini } = quickCaptureReturnState;
  quickCaptureReturnState = null;
  if (wasMini) {
    setMiniMode(true);
  }
  if (wasHidden) {
    mainWindow.hide();
  }
}

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: `打开 / 隐藏 PlanTodo (${SHORTCUT_LABEL})`,
      click: () => toggleWindowVisibility(),
    },
    {
      label: `闪念速记 (${QUICK_CAPTURE_LABEL})`,
      click: () => openQuickCapture(),
    },
    {
      label: '迷你专注悬浮条',
      type: 'checkbox',
      checked: isMiniMode,
      click: (item) => {
        showAndFocusWindow();
        setMiniMode(item.checked);
      },
    },
    {
      label: '窗口置顶',
      type: 'checkbox',
      checked: currentAlwaysOnTop,
      click: (item) => setAlwaysOnTop(item.checked),
    },
    { type: 'separator' },
    {
      label: '退出 PlanTodo',
      click: () => {
        isQuitting = true;
        saveWindowState();
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  const iconImg = loadNativeIcon('tray.png', 'icon.png');
  tray = new Tray(iconImg.isEmpty() ? iconImg : iconImg.resize({ width: 16, height: 16 }));
  tray.setToolTip(currentTrayTooltip);
  tray.on('click', () => toggleWindowVisibility());
  rebuildTrayMenu();
}

function registerAppProtocol() {
  protocol.handle('app', (request) => {
    const reqUrl = new URL(request.url);
    let relPath = decodeURIComponent(reqUrl.pathname || '/');
    if (relPath === '/' || relPath === '') {
      relPath = '/index.html';
    }
    const normalized = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
    let targetPath = path.join(distDir, normalized);
    if (!targetPath.startsWith(distDir) || !fs.existsSync(targetPath)) {
      targetPath = path.join(distDir, 'index.html');
    }
    return net.fetch(pathToFileURL(targetPath).toString());
  });
}

function createMainWindow() {
  const saved = loadWindowState();
  currentAlwaysOnTop = saved.alwaysOnTop;
  currentIsDark = saved.isDark;
  currentThemeMode = currentIsDark ? 'dark' : 'light';
  trayHintShown = saved.trayHintShown;
  nativeTheme.themeSource = currentThemeMode;

  const initialBg = currentIsDark ? '#111513' : '#FAF8F4';
  const initialSymbol = currentIsDark ? '#BCC6C1' : '#4A514D';
  const winIcon = loadNativeIcon('icon.png');

  mainWindow = new BrowserWindow({
    width: saved.width,
    height: saved.height,
    x: saved.x,
    y: saved.y,
    minWidth: NORMAL_MIN_W,
    minHeight: NORMAL_MIN_H,
    title: 'PlanTodo · 日计',
    backgroundColor: initialBg,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: initialBg,
      symbolColor: initialSymbol,
      height: 34,
    },
    autoHideMenuBar: true,
    alwaysOnTop: currentAlwaysOnTop,
    icon: winIcon.isEmpty() ? undefined : winIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  if (isDev) {
    void mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    void mainWindow.loadURL('app://plantodo/index.html');
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  let saveTimer = null;
  const scheduleSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveWindowState, 400);
  };
  mainWindow.on('resize', scheduleSave);
  mainWindow.on('move', scheduleSave);
  const refreshTitleBar = () => applyTitleBarTheme(currentIsDark);
  mainWindow.on('enter-full-screen', () => {
    isFullScreen = true;
    refreshTitleBar();
    broadcastDesktopState();
  });
  mainWindow.on('leave-full-screen', () => {
    isFullScreen = false;
    refreshTitleBar();
    broadcastDesktopState();
  });
  mainWindow.on('restore', refreshTitleBar);
  mainWindow.on('focus', refreshTitleBar);
  mainWindow.on('show', refreshTitleBar);
  mainWindow.on('maximize', refreshTitleBar);
  mainWindow.on('unmaximize', refreshTitleBar);

  // Minimize cleanly to system tray on window close
  mainWindow.on('close', (event) => {
    saveWindowState();
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
      if (!trayHintShown) {
        trayHintShown = true;
        saveWindowState();
        try {
          if (Notification.isSupported()) {
            new Notification({
              title: 'PlanTodo 仍在托盘运行',
              body: `点击系统托盘图标或按 ${SHORTCUT_LABEL} 可随时唤起窗口。`,
            }).show();
          }
        } catch {
          // Ignore notification failure
        }
      }
    }
  });
}

function registerIpcHandlers() {
  ipcMain.handle('desktop:get-state', () => getDesktopStatePayload());

  ipcMain.handle('desktop:toggle-always-on-top', () => {
    setAlwaysOnTop(!currentAlwaysOnTop);
    return getDesktopStatePayload();
  });

  ipcMain.handle('desktop:toggle-mini-mode', () => {
    setMiniMode(!isMiniMode);
    return getDesktopStatePayload();
  });

  ipcMain.handle('desktop:toggle-fullscreen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (isMiniMode) setMiniMode(false);
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
    return getDesktopStatePayload();
  });

  ipcMain.handle('desktop:set-fullscreen', (_event, flag) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (flag && isMiniMode) setMiniMode(false);
      mainWindow.setFullScreen(Boolean(flag));
    }
    return getDesktopStatePayload();
  });

  ipcMain.on('desktop:sync-theme', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return;
    const mode = payload.mode;
    if (mode === 'light' || mode === 'dark' || mode === 'system') {
      currentThemeMode = mode;
    }
    applyTitleBarTheme(Boolean(payload.isDark));
    saveWindowState();
  });

  ipcMain.on('desktop:set-titlebar-overlay', (_event, payload) => {
    setTitleBarOverride(payload);
  });

  ipcMain.on('desktop:update-tray-tooltip', (_event, tooltipText) => {
    if (typeof tooltipText === 'string' && tooltipText.trim() && tray) {
      currentTrayTooltip = `${tooltipText.trim()}（${SHORTCUT_LABEL}）`;
      tray.setToolTip(currentTrayTooltip);
    }
  });

  ipcMain.on('desktop:notify', (_event, payload) => {
    if (!payload || typeof payload !== 'object') return;
    const title = typeof payload.title === 'string' ? payload.title.trim() : '';
    const body = typeof payload.body === 'string' ? payload.body.trim() : '';
    if (!title) return;
    try {
      if (Notification.isSupported()) {
        const n = new Notification({ title, body });
        n.on('click', () => showAndFocusWindow());
        n.show();
      }
    } catch {
      // Ignore notification errors
    }
  });

  ipcMain.on('desktop:finish-quick-capture', () => {
    finishQuickCapture();
  });

  ipcMain.handle('desktop:choose-backup-dir', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择自动备份目录（可选 OneDrive / 坚果云等同步目录）',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('desktop:write-auto-backup', async (_event, payload) => {
    try {
      const dirPath = payload?.dirPath;
      const jsonContent = payload?.jsonContent;
      const dateKey = payload?.dateKey;
      if (typeof dirPath !== 'string' || !dirPath.trim() || typeof jsonContent !== 'string') {
        return { ok: false, error: '无效的备份目录或内容' };
      }
      if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
        return { ok: false, error: '备份目录不存在' };
      }
      const latestPath = path.join(dirPath, 'plantodo-latest.json');
      fs.writeFileSync(latestPath, jsonContent, 'utf-8');
      if (typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
        const datedPath = path.join(dirPath, `plantodo-${dateKey}.json`);
        fs.writeFileSync(datedPath, jsonContent, 'utf-8');
      }
      return { ok: true, filePath: latestPath };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '写入备份失败',
      };
    }
  });

  ipcMain.handle('desktop:read-auto-backup', async (_event, dirPath) => {
    try {
      if (typeof dirPath !== 'string' || !dirPath.trim()) {
        return { ok: false, exists: false, error: '无效的同步目录' };
      }
      const latestPath = path.join(dirPath, 'plantodo-latest.json');
      if (!fs.existsSync(latestPath)) {
        return { ok: true, exists: false };
      }
      const stat = fs.statSync(latestPath);
      const content = fs.readFileSync(latestPath, 'utf-8');
      let exportedAt = null;
      try {
        const parsed = JSON.parse(content);
        if (parsed && typeof parsed.exportedAt === 'string') {
          exportedAt = parsed.exportedAt;
        }
      } catch {
        // Leave exportedAt null; renderer validation handles corrupted payloads
      }
      return {
        ok: true,
        exists: true,
        content,
        mtimeMs: stat.mtimeMs,
        exportedAt,
      };
    } catch (err) {
      return {
        ok: false,
        exists: false,
        error: err instanceof Error ? err.message : '读取同步目录失败',
      };
    }
  });

  ipcMain.handle('desktop:fetch-remote', async (_event, payload) => {
    try {
      const rawUrl = typeof payload?.url === 'string' ? payload.url.trim() : '';
      const parsedUrl = new URL(rawUrl);
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        return { ok: false, status: 0, text: '', error: '仅支持 HTTP / HTTPS 协议地址' };
      }
      const method =
        typeof payload?.method === 'string' &&
        ['GET', 'PUT', 'HEAD', 'OPTIONS', 'PROPFIND'].includes(payload.method.toUpperCase())
          ? payload.method.toUpperCase()
          : 'GET';
      const headers =
        payload?.headers && typeof payload.headers === 'object' ? payload.headers : {};
      const body = typeof payload?.body === 'string' ? payload.body : undefined;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const res = await net.fetch(parsedUrl.toString(), {
          method,
          headers,
          body: method === 'PUT' ? body : undefined,
          signal: controller.signal,
        });
        const text = method === 'HEAD' ? '' : await res.text();
        return { ok: res.ok, status: res.status, text };
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      return {
        ok: false,
        status: 0,
        text: '',
        error: err instanceof Error ? err.message : '网络请求失败',
      };
    }
  });

  ipcMain.on('desktop:quit', () => {
    isQuitting = true;
    saveWindowState();
    app.quit();
  });
}

app.setAppUserModelId('com.coinzc.plantodo');

app.on('second-instance', () => {
  showAndFocusWindow();
});

let desktopUpdater = null;

app.whenReady().then(() => {
  registerAppProtocol();
  registerIpcHandlers();
  desktopUpdater = initDesktopUpdater({
    getMainWindow: () => mainWindow,
    isPortable,
    onBeforeInstall: () => {
      isQuitting = true;
      saveWindowState();
    },
    debugLog,
  });
  createMainWindow();
  if (!isE2ETest) {
    createTray();
    try {
      globalShortcut.register(SHORTCUT_ACCELERATOR, () => {
        toggleWindowVisibility();
      });
      globalShortcut.register(QUICK_CAPTURE_ACCELERATOR, () => {
        openQuickCapture();
      });
    } catch {
      // Shortcut registration failure is non-fatal
    }
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  desktopUpdater?.dispose();
  saveWindowState();
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (isQuitting) {
    app.quit();
  }
});
