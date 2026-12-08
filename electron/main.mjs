import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  app,
  BrowserWindow,
  Menu,
  Tray,
  globalShortcut,
  ipcMain,
  nativeImage,
  net,
  protocol,
  shell,
} from 'electron';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const isDev =
  !app.isPackaged &&
  (process.argv.includes('--dev') || process.env.PLAN_DESKTOP_DEV === '1');
const SHORTCUT_ACCELERATOR = 'CommandOrControl+Alt+P';
const SHORTCUT_LABEL = 'Ctrl+Alt+P';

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
let currentTrayTooltip = `PlanTodo · 日计（${SHORTCUT_LABEL} 唤起）`;

function getStateFilePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  try {
    const raw = fs.readFileSync(getStateFilePath(), 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      width: typeof parsed.width === 'number' ? Math.max(400, parsed.width) : 1120,
      height: typeof parsed.height === 'number' ? Math.max(640, parsed.height) : 760,
      x: typeof parsed.x === 'number' ? parsed.x : undefined,
      y: typeof parsed.y === 'number' ? parsed.y : undefined,
      alwaysOnTop: Boolean(parsed.alwaysOnTop),
    };
  } catch {
    return { width: 1120, height: 760, alwaysOnTop: false };
  }
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const bounds = mainWindow.getBounds();
    fs.writeFileSync(
      getStateFilePath(),
      JSON.stringify(
        {
          width: bounds.width,
          height: bounds.height,
          x: bounds.x,
          y: bounds.y,
          alwaysOnTop: currentAlwaysOnTop,
        },
        null,
        2
      )
    );
  } catch {
    // Ignore disk write issues on shutdown
  }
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

function broadcastDesktopState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('desktop:state-changed', {
    isDesktop: true,
    alwaysOnTop: currentAlwaysOnTop,
    shortcut: SHORTCUT_LABEL,
    version: app.getVersion(),
  });
}

function setAlwaysOnTop(nextValue) {
  currentAlwaysOnTop = Boolean(nextValue);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(currentAlwaysOnTop, 'normal');
  }
  saveWindowState();
  rebuildTrayMenu();
  broadcastDesktopState();
  return currentAlwaysOnTop;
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

function rebuildTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: `打开 / 隐藏 PlanTodo (${SHORTCUT_LABEL})`,
      click: () => toggleWindowVisibility(),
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

function resolveAssetPath(filename) {
  const candidates = [
    path.join(rootDir, 'build', filename),
    path.join(rootDir.replace('app.asar', 'app.asar.unpacked'), 'build', filename),
    path.join(process.resourcesPath ?? '', filename),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[0];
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

  const winIcon = loadNativeIcon('icon.png');
  mainWindow = new BrowserWindow({
    width: saved.width,
    height: saved.height,
    x: saved.x,
    y: saved.y,
    minWidth: 400,
    minHeight: 640,
    title: 'PlanTodo · 日计',
    backgroundColor: '#F7F5F0',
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

  // Minimize cleanly to system tray on window close
  mainWindow.on('close', (event) => {
    saveWindowState();
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function registerIpcHandlers() {
  ipcMain.handle('desktop:get-state', () => ({
    isDesktop: true,
    alwaysOnTop: currentAlwaysOnTop,
    shortcut: SHORTCUT_LABEL,
    version: app.getVersion(),
  }));

  ipcMain.handle('desktop:toggle-always-on-top', () => {
    const next = setAlwaysOnTop(!currentAlwaysOnTop);
    return {
      isDesktop: true,
      alwaysOnTop: next,
      shortcut: SHORTCUT_LABEL,
      version: app.getVersion(),
    };
  });

  ipcMain.on('desktop:update-tray-tooltip', (_event, tooltipText) => {
    if (typeof tooltipText === 'string' && tooltipText.trim() && tray) {
      currentTrayTooltip = `${tooltipText.trim()}（${SHORTCUT_LABEL}）`;
      tray.setToolTip(currentTrayTooltip);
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

app.whenReady().then(() => {
  registerAppProtocol();
  registerIpcHandlers();
  createMainWindow();
  createTray();

  try {
    globalShortcut.register(SHORTCUT_ACCELERATOR, () => {
      toggleWindowVisibility();
    });
  } catch {
    // Shortcut registration failure is non-fatal
  }
});

app.on('before-quit', () => {
  isQuitting = true;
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
