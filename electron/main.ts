import {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  net,
  Notification,
  protocol,
  Tray,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { FloatingTimerPayload } from '../src/types/workbench';
import { loadConfig } from './config';
import { WorkbenchDatabase } from './db/database';
import { registerIpcHandlers } from './ipc/handlers';
import { PluginManager } from './plugins/pluginManager';
import { dndManager } from './services/dndManager';
import { seedInitialWorkspaceData } from './utils/seedData';
import { createAutoSnapshot, getWorkspacePaths } from './workspace';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'quietsill-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
  {
    scheme: 'quietsill-plugin',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let floatingWindow: BrowserWindow | null = null;
let quickCaptureWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let db: WorkbenchDatabase | null = null;
let isQuitting = false;
let latestFloatingState: FloatingTimerPayload | null = null;
let currentQuickShortcut: string | null = null;

function registerQuickCaptureShortcut(
  accelerator: string
): { ok: boolean; activeShortcut: string; error?: string } {
  const cleaned = accelerator.trim() || 'Alt+Space';
  const prev = currentQuickShortcut;
  if (prev) {
    try {
      globalShortcut.unregister(prev);
    } catch {}
    currentQuickShortcut = null;
  }

  try {
    if (globalShortcut.register(cleaned, () => toggleQuickCaptureWindow())) {
      currentQuickShortcut = cleaned;
      return { ok: true, activeShortcut: cleaned };
    }
  } catch (err) {
    // Restore previous shortcut if syntax was invalid
    if (prev) {
      try {
        if (globalShortcut.register(prev, () => toggleQuickCaptureWindow())) {
          currentQuickShortcut = prev;
        }
      } catch {}
    }
    return {
      ok: false,
      activeShortcut: currentQuickShortcut ?? prev ?? 'Alt+Space',
      error: err instanceof Error ? err.message : '快捷键格式无效或已被系统占用',
    };
  }

  // Occupied by another app — restore previous or try fallback
  const fallback = prev || 'CommandOrControl+Shift+Space';
  try {
    if (globalShortcut.register(fallback, () => toggleQuickCaptureWindow())) {
      currentQuickShortcut = fallback;
    }
  } catch {}
  return {
    ok: false,
    activeShortcut: currentQuickShortcut ?? fallback,
    error: `快捷键「${cleaned}」已被其他软件占用，请换一个组合键`,
  };
}

function applyAutoLaunch(enabled: boolean): { enabled: boolean; supported: boolean } {
  if (process.platform !== 'win32' && process.platform !== 'darwin') {
    return { enabled: false, supported: false };
  }
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      args: enabled ? ['--hidden'] : [],
    });
    return { enabled, supported: true };
  } catch {
    return { enabled: false, supported: false };
  }
}

function sendDesktopNotification(title: string, body: string): boolean {
  try {
    if (!Notification.isSupported()) return false;
    const iconPath = resolveIconPath();
    const n = new Notification({
      title,
      body,
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
      silent: false,
    });
    n.on('click', () => {
      if (!mainWindow) mainWindow = createMainWindow();
      mainWindow.show();
      mainWindow.focus();
    });
    n.show();
    return true;
  } catch {
    return false;
  }
}

function resolveIconPath(): string {
  const candidates = [
    path.join(process.cwd(), 'public', 'icon.png'),
    path.join(__dirname, '..', 'public', 'icon.png'),
    path.join(process.resourcesPath, 'icon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[0];
}

function getRendererEntry(hash = ''): { isDev: boolean; url: string } {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    return { isDev: true, url: hash ? `${devUrl}#${hash}` : devUrl };
  }
  const indexHtml = path.join(__dirname, '..', 'dist', 'index.html');
  const fileUrl = pathToFileURL(indexHtml).toString();
  return { isDev: false, url: hash ? `${fileUrl}#${hash}` : fileUrl };
}

function createMainWindow(startHidden = false): BrowserWindow {
  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 980,
    minHeight: 640,
    show: !startHidden,
    title: 'QuietSill · 静窗专注工作台',
    icon: resolveIconPath(),
    backgroundColor: '#f8fafc',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  const entry = getRendererEntry();
  void win.loadURL(entry.url);

  win.on('close', (e) => {
    const cfg = loadConfig();
    if (!isQuitting && cfg.minimizeToTray) {
      e.preventDefault();
      win.hide();
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  return win;
}

function toggleFloatingTimerWindow(show?: boolean): boolean {
  const shouldShow = show ?? !(floatingWindow && !floatingWindow.isDestroyed() && floatingWindow.isVisible());

  if (!shouldShow) {
    if (floatingWindow && !floatingWindow.isDestroyed()) {
      floatingWindow.hide();
    }
    return false;
  }

  if (!floatingWindow || floatingWindow.isDestroyed()) {
    floatingWindow = new BrowserWindow({
      width: 280,
      height: 118,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      resizable: false,
      skipTaskbar: true,
      hasShadow: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });
    const entry = getRendererEntry('/floating-timer');
    void floatingWindow.loadURL(entry.url);
    floatingWindow.webContents.once('did-finish-load', () => {
      if (latestFloatingState && floatingWindow && !floatingWindow.isDestroyed()) {
        floatingWindow.webContents.send('floating:update', latestFloatingState);
      }
    });
    floatingWindow.on('closed', () => {
      floatingWindow = null;
    });
  } else {
    floatingWindow.show();
  }
  return true;
}

function toggleQuickCaptureWindow(show?: boolean): boolean {
  const isVisible = Boolean(
    quickCaptureWindow && !quickCaptureWindow.isDestroyed() && quickCaptureWindow.isVisible()
  );
  const shouldShow = show ?? !isVisible;

  if (!shouldShow) {
    if (quickCaptureWindow && !quickCaptureWindow.isDestroyed()) {
      quickCaptureWindow.hide();
    }
    return false;
  }

  if (!quickCaptureWindow || quickCaptureWindow.isDestroyed()) {
    quickCaptureWindow = new BrowserWindow({
      width: 560,
      height: 132,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      resizable: false,
      skipTaskbar: true,
      center: true,
      hasShadow: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });
    const entry = getRendererEntry('/quick-capture');
    void quickCaptureWindow.loadURL(entry.url);
    quickCaptureWindow.on('blur', () => {
      if (quickCaptureWindow && !quickCaptureWindow.isDestroyed()) {
        quickCaptureWindow.hide();
      }
    });
    quickCaptureWindow.on('closed', () => {
      quickCaptureWindow = null;
    });
  } else {
    quickCaptureWindow.center();
    quickCaptureWindow.show();
    quickCaptureWindow.focus();
  }
  return true;
}

function setupTray(): void {
  const iconPath = resolveIconPath();
  const img = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 18, height: 18 })
    : nativeImage.createEmpty();

  tray = new Tray(img);
  tray.setToolTip('QuietSill · 静窗专注工作台');
  const menu = Menu.buildFromTemplate([
    {
      label: '打开 QuietSill 主窗口',
      click: () => {
        if (!mainWindow) mainWindow = createMainWindow();
        mainWindow.show();
        mainWindow.focus();
      },
    },
    {
      label: '切换悬浮迷你计时窗',
      click: () => toggleFloatingTimerWindow(),
    },
    {
      label: '呼出全局闪念胶囊 (Alt+Space)',
      click: () => toggleQuickCaptureWindow(true),
    },
    { type: 'separator' },
    {
      label: '退出 QuietSill',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
  tray.on('double-click', () => {
    if (!mainWindow) mainWindow = createMainWindow();
    mainWindow.show();
    mainWindow.focus();
  });
}

function registerMediaProtocol(pluginManager: PluginManager): void {
  protocol.handle('quietsill-media', async (request) => {
    const paths = getWorkspacePaths();
    const url = new URL(request.url);
    const bucket = url.hostname; // wallpapers | sounds | assets | pdf-doc
    const fileName = decodeURIComponent(url.pathname.replace(/^\/+/, ''));

    if (bucket === 'pdf-doc') {
      try {
        const pdfId = path.basename(fileName).replace(/\.pdf$/i, '');
        if (!fs.existsSync(paths.pdfLibraryFile)) {
          return new Response('PDF library empty', { status: 404 });
        }
        const entries = JSON.parse(fs.readFileSync(paths.pdfLibraryFile, 'utf-8')) as Array<{
          id: string;
          filePath: string;
        }>;
        const found = entries.find((e) => e.id === pdfId);
        if (!found || !found.filePath || !fs.existsSync(found.filePath)) {
          return new Response('PDF file not found on disk', { status: 404 });
        }
        const resp = await net.fetch(pathToFileURL(found.filePath).toString(), {
          headers: request.headers,
        });
        const headers = new Headers(resp.headers);
        headers.set('content-type', 'application/pdf');
        headers.set('content-disposition', 'inline');
        return new Response(resp.body, { status: resp.status, headers });
      } catch {
        return new Response('Failed to load PDF', { status: 500 });
      }
    }

    const safeName = path.basename(fileName);

    let dir = paths.assetsDir;
    if (bucket === 'wallpapers') dir = paths.wallpapersDir;
    else if (bucket === 'sounds') dir = paths.soundsDir;

    const fullPath = path.join(dir, safeName);
    if (!fs.existsSync(fullPath)) {
      return new Response('Not Found', { status: 404 });
    }
    return net.fetch(pathToFileURL(fullPath).toString(), {
      headers: request.headers,
    });
  });

  protocol.handle('quietsill-plugin', (request) => {
    try {
      const url = new URL(request.url);
      const pluginId = decodeURIComponent(url.hostname);
      const varsParam = url.searchParams.get('vars');
      let themeVars: Record<string, string> = {};
      if (varsParam) {
        try {
          themeVars = JSON.parse(varsParam) as Record<string, string>;
        } catch {}
      }
      const html = pluginManager.getEntryHtml(pluginId, themeVars);
      return new Response(html, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    } catch (err) {
      return new Response(
        `<!doctype html><html><body style="font-family:sans-serif;padding:24px;color:#ef4444;">插件加载失败：${String(
          err
        )}</body></html>`,
        { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } }
      );
    }
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const paths = getWorkspacePaths();
    db = new WorkbenchDatabase(paths.dbFile);
    await db.init();
    seedInitialWorkspaceData(db);
    // Automatically take a daily local snapshot (keeps latest 7 days) without blocking startup
    void createAutoSnapshot(7, false).catch((err) =>
      console.warn('[snapshot] auto snapshot skipped:', err)
    );
    await dndManager.recoverIfNeeded();

    const pluginManager = new PluginManager();
    pluginManager.ensureBuiltinPlugins();

    registerMediaProtocol(pluginManager);
    registerIpcHandlers(db, pluginManager, {
      getMainWindow: () => mainWindow,
      toggleFloatingTimer: toggleFloatingTimerWindow,
      toggleQuickCapture: toggleQuickCaptureWindow,
      setQuickCaptureShortcut: registerQuickCaptureShortcut,
      setAutoLaunch: applyAutoLaunch,
      notify: sendDesktopNotification,
    });

    ipcMain.on('floating:sync', (_e, payload: FloatingTimerPayload) => {
      latestFloatingState = payload;
      if (floatingWindow && !floatingWindow.isDestroyed()) {
        floatingWindow.webContents.send('floating:update', payload);
      }
    });

    ipcMain.on(
      'floating:action',
      (_e, action: 'toggle' | 'reset' | 'openMain' | 'close') => {
        if (action === 'close') {
          toggleFloatingTimerWindow(false);
          return;
        }
        if (action === 'openMain') {
          if (!mainWindow) mainWindow = createMainWindow();
          mainWindow.show();
          mainWindow.focus();
          return;
        }
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('floating:action-forward', action);
        }
      }
    );

    const startHidden = process.argv.includes('--hidden');
    mainWindow = createMainWindow(startHidden);
    setupTray();

    // Register Global Quick Capture shortcut (try configured shortcut, fallback to Ctrl+Shift+Space)
    const desired = loadConfig().quickCaptureShortcut || 'Alt+Space';
    const reg = registerQuickCaptureShortcut(desired);
    if (!reg.ok) {
      console.warn('[shortcut]', reg.error ?? 'Could not register quick capture shortcut');
    }
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  app.on('before-quit', async () => {
    isQuitting = true;
    try {
      if (dndManager.getStatus().active) {
        await dndManager.setActive(false);
      }
    } catch {}
    if (db) db.close();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && isQuitting) {
      app.quit();
    }
  });
}
