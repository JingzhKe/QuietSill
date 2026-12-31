import React, { useEffect, useState } from 'react';
import {
  Archive,
  BellOff,
  Cloud,
  ExternalLink,
  FolderCog,
  FolderOpen,
  History,
  Keyboard,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Sun,
  Timer,
  Upload,
  Volume2,
} from 'lucide-react';
import { ambientAudio } from '@/core/ambientSound';
import { getApi } from '@/core/api';
import { THEME_PRESETS } from '@/core/themes';
import { useAppStore } from '@/store/useAppStore';
import { usePomodoroStore } from '@/store/usePomodoroStore';
import type {
  AutoSnapshotInfo,
  ColorMode,
  PomodoroChimePreset,
  UpdateCheckResult,
} from '@/types/workbench';

const CHIME_OPTIONS: Array<{ id: PomodoroChimePreset; label: string }> = [
  { id: 'bell', label: '颂钵清音' },
  { id: 'zen', label: '禅意双音' },
  { id: 'crystal', label: '水晶琶音' },
  { id: 'chime', label: '柔和风铃' },
];

const SHORTCUT_PRESETS = [
  'Alt+Space',
  'CommandOrControl+Shift+Space',
  'Alt+Shift+Q',
  'CommandOrControl+Alt+N',
];

export const SettingsView: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const updateConfig = useAppStore((s) => s.updateConfig);
  const pushToast = useAppStore((s) => s.pushToast);
  const syncFromConfig = usePomodoroStore((s) => s.syncFromConfig);

  const [dataDir, setDataDir] = useState('');
  const [defaultDataDir, setDefaultDataDir] = useState('');
  const [isCustomDataDir, setIsCustomDataDir] = useState(false);
  const [pendingDir, setPendingDir] = useState<{
    dirPath: string;
    hasExistingData: boolean;
  } | null>(null);
  const [switchingDir, setSwitchingDir] = useState(false);
  const [appVersion, setAppVersion] = useState('1.0.6');
  const [dndText, setDndText] = useState('');
  const [zoteroPath, setZoteroPath] = useState('');
  const [shortcutInput, setShortcutInput] = useState('Alt+Space');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [snapshots, setSnapshots] = useState<AutoSnapshotInfo[]>([]);
  const [restoring, setRestoring] = useState(false);

  const loadSnapshots = () => {
    void getApi()
      .system.listAutoSnapshots()
      .then((list) => setSnapshots(list));
  };

  useEffect(() => {
    void getApi()
      .system.getInfo()
      .then((info) => {
        setDataDir(info.dataDir);
        setDefaultDataDir(info.defaultDataDir ?? info.dataDir);
        setIsCustomDataDir(Boolean(info.isCustomDataDir));
        setAppVersion(info.version);
      });
    loadSnapshots();
  }, []);

  useEffect(() => {
    if (config) {
      setDndText(config.dndTargets.join(', '));
      setZoteroPath(config.zoteroDbPath ?? '');
      setShortcutInput(config.quickCaptureShortcut || 'Alt+Space');
    }
  }, [config?.dndTargets, config?.zoteroDbPath, config?.quickCaptureShortcut]);

  if (!config) return null;

  const handleBackup = async () => {
    const res = await getApi().system.exportBackupZip();
    if (!res.canceled && res.filePath) {
      pushToast(`整库备份已导出至：${res.filePath}`, 'success');
    }
  };

  const handlePickWorkspaceDir = async () => {
    const res = await getApi().system.pickWorkspaceDir();
    if (res.canceled || !res.dirPath) return;
    setPendingDir({
      dirPath: res.dirPath,
      hasExistingData: Boolean(res.hasExistingData),
    });
  };

  const handleConfirmSwitchDir = async (mode: 'migrate' | 'use-existing') => {
    if (!pendingDir) return;
    setSwitchingDir(true);
    try {
      const res = await getApi().system.switchWorkspaceDir({
        targetDir: pendingDir.dirPath,
        mode,
      });
      if (res.ok) {
        setPendingDir(null);
        setDataDir(res.dataDir);
        setIsCustomDataDir(res.isCustom);
        pushToast(
          mode === 'migrate'
            ? `已迁移 ${res.copiedFiles ?? 0} 个文件至新目录（原目录已留安全快照），正在刷新...`
            : '已切换至所选同步工作区目录，正在刷新...',
          'success'
        );
        window.setTimeout(() => window.location.reload(), 900);
      } else {
        pushToast(res.error || '切换数据目录失败', 'error');
      }
    } finally {
      setSwitchingDir(false);
    }
  };

  const handleResetWorkspaceDir = async () => {
    if (!window.confirm(`确定要恢复到系统默认数据目录吗？\n默认目录：${defaultDataDir}\n系统会将当前目录数据复制回默认目录。`)) {
      return;
    }
    setSwitchingDir(true);
    try {
      const res = await getApi().system.resetWorkspaceDir('migrate');
      if (res.ok) {
        setDataDir(res.dataDir);
        setIsCustomDataDir(false);
        pushToast('已迁移并恢复至默认数据目录，正在刷新...', 'success');
        window.setTimeout(() => window.location.reload(), 900);
      } else {
        pushToast(res.error || '恢复默认目录失败', 'error');
      }
    } finally {
      setSwitchingDir(false);
    }
  };

  const handleImportBackup = async () => {
    setRestoring(true);
    try {
      const res = await getApi().system.importBackupZip();
      if (res.canceled) return;
      if (res.restored) {
        pushToast('工作区已从 .zip 还原（还原前已自动保存安全快照），正在刷新界面...', 'success');
        window.setTimeout(() => window.location.reload(), 900);
      } else {
        pushToast(res.error || '还原失败，请检查备份包是否完整', 'error');
      }
    } finally {
      setRestoring(false);
    }
  };

  const handleCreateSnapshotNow = async () => {
    const snap = await getApi().system.createSnapshotNow();
    loadSnapshots();
    pushToast(`已创建本地快照：${snap.fileName}`, 'success');
  };

  const handleRestoreSnapshot = async (fileName: string) => {
    if (!window.confirm(`确定要回滚到快照「${fileName}」吗？\n还原前系统会自动保存当前状态的保护快照。`)) {
      return;
    }
    setRestoring(true);
    try {
      const res = await getApi().system.restoreAutoSnapshot(fileName);
      if (res.restored) {
        pushToast('已成功回滚至所选快照，正在刷新界面...', 'success');
        window.setTimeout(() => window.location.reload(), 900);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '回滚快照失败', 'error');
    } finally {
      setRestoring(false);
    }
  };

  const handleSaveShortcut = async (acc: string) => {
    const cleaned = acc.trim();
    if (!cleaned) return;
    const res = await getApi().system.setQuickCaptureShortcut(cleaned);
    if (res.ok) {
      setShortcutInput(res.activeShortcut);
      await updateConfig({ quickCaptureShortcut: res.activeShortcut });
      pushToast(`全局闪念快捷键已生效：${res.activeShortcut}`, 'success');
    } else {
      setShortcutInput(res.activeShortcut);
      pushToast(res.error || '快捷键注册失败，请换一个组合键', 'error');
    }
  };

  const handleToggleAutoLaunch = async (enabled: boolean) => {
    const res = await getApi().system.setAutoLaunch(enabled);
    await updateConfig({ autoLaunch: res.enabled });
    if (!res.supported) {
      pushToast('当前平台不支持开机自启配置', 'error');
    } else {
      pushToast(
        res.enabled ? '已开启开机静默自启（启动后常驻托盘）' : '已关闭开机自启',
        'success'
      );
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const info = await getApi().system.checkForUpdates();
      setUpdateInfo(info);
      if (info.error) {
        pushToast(`检查更新失败：${info.error}`, 'error');
      } else if (info.hasUpdate) {
        pushToast(`发现新版本 v${info.latestVersion}！`, 'success');
      } else {
        pushToast(`当前 v${info.currentVersion} 已是最新版本`, 'info');
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold">工作台设置与本地数据</h1>
          <p className="mt-1 text-sm text-ink-muted">
            外观配色自动同步到所有 AI 插件 · 100% 本地明文文件与 SQLite 存储
          </p>
        </div>

        {/* Appearance */}
        <section className="space-y-4 rounded-2xl border border-line bg-surface-elevated p-5">
          <div className="flex items-center gap-2 text-base font-bold">
            <Palette className="h-4 w-4 text-accent" /> 外观模式与主题配色
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'light', label: '浅色模式', icon: Sun },
                { id: 'dark', label: '暗夜模式', icon: Moon },
                { id: 'system', label: '跟随系统', icon: Monitor },
              ] as Array<{ id: ColorMode; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  onClick={() => void updateConfig({ colorMode: m.id })}
                  className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    config.colorMode === m.id
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line bg-surface hover:border-accent/50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {m.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {THEME_PRESETS.map((t) => (
              <button
                key={t.id}
                onClick={() => void updateConfig({ themePreset: t.id })}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs font-semibold transition ${
                  config.themePreset === t.id
                    ? 'border-accent bg-accent/10 text-ink'
                    : 'border-line bg-surface hover:border-accent/40'
                }`}
              >
                <span
                  className="h-5 w-5 shrink-0 rounded-full shadow-inner"
                  style={{ backgroundColor: t.swatch }}
                />
                <span>{t.name}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Pomodoro */}
        <section className="space-y-4 rounded-2xl border border-line bg-surface-elevated p-5">
          <div className="flex items-center gap-2 text-base font-bold">
            <Timer className="h-4 w-4 text-accent" /> 番茄钟与沉浸自习室偏好
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="text-xs">
              <span className="mb-1 block text-ink-muted">专注时长（分钟）</span>
              <input
                type="number"
                min={5}
                max={120}
                value={config.pomodoro.workMinutes}
                onChange={(e) => {
                  const val = Math.max(5, Math.min(120, Number(e.target.value) || 25));
                  void updateConfig({
                    pomodoro: { ...config.pomodoro, workMinutes: val },
                  }).then(() => syncFromConfig());
                }}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm font-mono outline-none focus:border-accent"
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block text-ink-muted">短休息（分钟）</span>
              <input
                type="number"
                min={1}
                max={30}
                value={config.pomodoro.shortBreakMinutes}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(30, Number(e.target.value) || 5));
                  void updateConfig({
                    pomodoro: { ...config.pomodoro, shortBreakMinutes: val },
                  }).then(() => syncFromConfig());
                }}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm font-mono outline-none focus:border-accent"
              />
            </label>
            <label className="text-xs">
              <span className="mb-1 block text-ink-muted">长休息（分钟）</span>
              <input
                type="number"
                min={5}
                max={60}
                value={config.pomodoro.longBreakMinutes}
                onChange={(e) => {
                  const val = Math.max(5, Math.min(60, Number(e.target.value) || 15));
                  void updateConfig({
                    pomodoro: { ...config.pomodoro, longBreakMinutes: val },
                  }).then(() => syncFromConfig());
                }}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm font-mono outline-none focus:border-accent"
              />
            </label>
          </div>

          <div className="space-y-2.5 pt-1 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={config.pomodoro.autoEnterImmersive}
                onChange={(e) =>
                  void updateConfig({
                    pomodoro: { ...config.pomodoro, autoEnterImmersive: e.target.checked },
                  })
                }
                className="h-4 w-4 accent-accent"
              />
              <span>点击「开始专注」时自动进入全屏沉浸自习室（按 Esc 随时平滑退出）</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={config.pomodoro.autoEnableDnd}
                onChange={(e) =>
                  void updateConfig({
                    pomodoro: { ...config.pomodoro, autoEnableDnd: e.target.checked },
                  })
                }
                className="h-4 w-4 accent-accent"
              />
              <span>开始专注时自动启用 Windows 进程级勿扰静音</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={config.pomodoro.soundOnFinish !== false}
                onChange={(e) =>
                  void updateConfig({
                    pomodoro: { ...config.pomodoro, soundOnFinish: e.target.checked },
                  })
                }
                className="h-4 w-4 accent-accent"
              />
              <span>专注或休息倒计时结束时播放柔和提示音</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={config.pomodoro.desktopNotification !== false}
                onChange={(e) =>
                  void updateConfig({
                    pomodoro: { ...config.pomodoro, desktopNotification: e.target.checked },
                  })
                }
                className="h-4 w-4 accent-accent"
              />
              <span>倒计时结束时弹出 Windows 桌面系统通知</span>
            </label>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-ink-muted">提示音色：</span>
              {CHIME_OPTIONS.map((opt) => {
                const active = (config.pomodoro.chimePreset ?? 'bell') === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => {
                      void updateConfig({
                        pomodoro: { ...config.pomodoro, chimePreset: opt.id },
                      });
                      ambientAudio.playBellChime(opt.id);
                    }}
                    className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition ${
                      active
                        ? 'border-accent bg-accent/15 font-semibold text-accent'
                        : 'border-line bg-surface hover:border-accent/50'
                    }`}
                  >
                    <Volume2 className="h-3 w-3" /> {opt.label}
                  </button>
                );
              })}
              <button
                onClick={() =>
                  void getApi().system.notify(
                    'QuietSill 通知测试',
                    '桌面系统通知已就绪，番茄钟结束时会准时提醒你。'
                  )
                }
                className="ml-auto rounded-lg border border-line bg-surface px-2.5 py-1 text-xs text-ink-muted hover:border-accent hover:text-ink"
              >
                测试系统通知
              </button>
            </div>
            <label className="flex cursor-pointer items-center gap-2 pt-1">
              <input
                type="checkbox"
                checked={config.minimizeToTray}
                onChange={(e) => void updateConfig({ minimizeToTray: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
              <span>点击窗口关闭按钮时最小化到系统托盘常驻后台</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(config.autoLaunch)}
                onChange={(e) => void handleToggleAutoLaunch(e.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              <span>开机自动静默启动到系统托盘（适合全天候随时呼出闪念与番茄钟）</span>
            </label>
          </div>
        </section>

        {/* Global Shortcut Customizer */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface-elevated p-5">
          <div className="flex items-center gap-2 text-base font-bold">
            <Keyboard className="h-4 w-4 text-accent" /> 全局闪念胶囊快捷键
          </div>
          <p className="text-xs text-ink-muted">
            若默认的 <code>Alt+Space</code> 与 PowerToys、Listary 等工具冲突，可直接切换预设或输入自定义 Electron 组合键（即时生效）。
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SHORTCUT_PRESETS.map((preset) => (
              <button
                key={preset}
                onClick={() => void handleSaveShortcut(preset)}
                className={`rounded-lg border px-2.5 py-1 font-mono text-xs transition ${
                  shortcutInput === preset
                    ? 'border-accent bg-accent/15 font-semibold text-accent'
                    : 'border-line bg-surface hover:border-accent/50'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={shortcutInput}
              onChange={(e) => setShortcutInput(e.target.value)}
              placeholder="例如 Alt+Shift+Q 或 CommandOrControl+Shift+Space"
              className="flex-1 rounded-xl border border-line bg-surface px-3 py-2 font-mono text-xs outline-none focus:border-accent"
            />
            <button
              onClick={() => void handleSaveShortcut(shortcutInput)}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              应用快捷键
            </button>
          </div>
        </section>

        {/* Windows DND targets */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface-elevated p-5">
          <div className="flex items-center gap-2 text-base font-bold">
            <BellOff className="h-4 w-4 text-amber-500" /> Windows 进程级勿扰静音名单
          </div>
          <p className="text-xs text-ink-muted">
            使用英文逗号分隔进程名（无需 .exe 后缀）。启用勿扰后仅静音名单中应用，绝不影响 QuietSill 的白噪音与专注纯音乐。
          </p>
          <div className="flex gap-2">
            <input
              value={dndText}
              onChange={(e) => setDndText(e.target.value)}
              className="flex-1 rounded-xl border border-line bg-surface px-3 py-2 font-mono text-xs outline-none focus:border-accent"
            />
            <button
              onClick={() => {
                const list = dndText
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                void updateConfig({ dndTargets: list });
                pushToast('已更新勿扰静音进程名单', 'success');
              }}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              保存名单
            </button>
          </div>
        </section>

        {/* Local Zotero Read-Only Path */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface-elevated p-5">
          <div className="text-base font-bold">📚 本地 Zotero 文献库只读路径</div>
          <p className="text-xs text-ink-muted">
            留空时默认读取当前用户目录 <code>Zotero\zotero.sqlite</code>。检索时全程采用临时快照只读模式，绝不锁库或修改 Zotero 原始数据。
          </p>
          <div className="flex gap-2">
            <input
              value={zoteroPath}
              onChange={(e) => setZoteroPath(e.target.value)}
              placeholder="默认留空（自动检测 C:\Users\<用户名>\Zotero\zotero.sqlite）"
              className="flex-1 rounded-xl border border-line bg-surface px-3 py-2 font-mono text-xs outline-none focus:border-accent"
            />
            <button
              onClick={() => {
                void updateConfig({ zoteroDbPath: zoteroPath.trim() });
                pushToast('已保存 Zotero 只读路径配置', 'success');
              }}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              保存路径
            </button>
          </div>
        </section>

        {/* Local Data, Custom Sync Folder & Backup */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface-elevated p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-base font-bold">
              <Cloud className="h-4 w-4 text-accent" /> 本地数据目录、云盘多端同步与整库备份
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                isCustomDataDir
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-surface-muted text-ink-muted'
              }`}
            >
              {isCustomDataDir ? '已启用自定义同步目录' : '系统默认目录'}
            </span>
          </div>

          <p className="text-xs text-ink-muted">
            将工作区目录指向本机 <strong>OneDrive / 坚果云 / iCloud / D 盘同步文件夹</strong>，即可在多台电脑之间 100% 离线同步所有笔记、导图、流程图与待办（建议等网盘同步完成后再在另一台设备打开，避免 SQLite 冲突）。
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 font-mono text-xs text-ink-muted">
            <span className="min-w-0 flex-1 truncate" title={dataDir}>
              当前目录：{dataDir || '本地用户目录/QuietSillData'}
            </span>
            <div className="flex shrink-0 items-center gap-1.5 font-sans">
              <button
                disabled={switchingDir}
                onClick={() => void handlePickWorkspaceDir()}
                className="flex items-center gap-1 rounded-lg border border-accent/40 bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent hover:text-white disabled:opacity-50"
              >
                <FolderCog className="h-3.5 w-3.5" /> 更改 / 迁移目录
              </button>
              {isCustomDataDir && (
                <button
                  disabled={switchingDir}
                  onClick={() => void handleResetWorkspaceDir()}
                  className="rounded-lg border border-line px-2.5 py-1 text-xs text-ink-muted hover:border-accent hover:text-ink disabled:opacity-50"
                >
                  恢复默认
                </button>
              )}
            </div>
          </div>

          {pendingDir && (
            <div className="space-y-2.5 rounded-xl border border-accent/50 bg-accent/10 p-3.5 text-xs">
              <div className="font-bold text-ink">
                确认切换数据目录至：<code className="font-mono">{pendingDir.dirPath}</code>
              </div>
              <p className="text-ink-muted">
                {pendingDir.hasExistingData
                  ? '检测到该文件夹中已存在 QuietSill 工作区数据（可能是另一台电脑同步过来的）。请选择直接接入已有数据，或用当前电脑的数据覆盖迁移：'
                  : '该目录为新目录。点击「迁移当前数据到新目录」后，系统会先在原目录留存保护快照，再安全复制全部笔记、导图、插件与数据库。'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={switchingDir}
                  onClick={() => void handleConfirmSwitchDir('migrate')}
                  className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
                >
                  {switchingDir ? '迁移中...' : '迁移当前全部数据到此目录'}
                </button>
                <button
                  disabled={switchingDir}
                  onClick={() => void handleConfirmSwitchDir('use-existing')}
                  className="rounded-lg border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:border-accent disabled:opacity-50"
                >
                  直接读取此目录已有数据（不覆盖）
                </button>
                <button
                  disabled={switchingDir}
                  onClick={() => setPendingDir(null)}
                  className="rounded-lg px-2.5 py-1.5 text-xs text-ink-muted hover:text-ink"
                >
                  取消
                </button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => void getApi().system.openDataDir()}
              className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold hover:border-accent"
            >
              <FolderOpen className="h-4 w-4" /> 打开本地数据文件夹
            </button>
            <button
              onClick={() => void handleBackup()}
              className="flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110"
            >
              <Archive className="h-4 w-4" /> 一键导出 .zip 全量备份
            </button>
            <button
              disabled={restoring}
              onClick={() => void handleImportBackup()}
              className="flex items-center gap-1.5 rounded-xl border border-accent/50 bg-accent/10 px-4 py-2 text-xs font-semibold text-accent hover:bg-accent hover:text-white disabled:opacity-50"
            >
              <Upload className="h-4 w-4" /> 从 .zip 备份还原工作区
            </button>
            <button
              onClick={() => void handleCreateSnapshotNow()}
              className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold hover:border-accent"
            >
              <History className="h-4 w-4" /> 立即生成本地快照
            </button>
          </div>

          <div className="pt-2">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-ink-muted">
                自动每日本地快照（默认保留最近 7 天 · 存于 .snapshots/）
              </span>
              <span className="text-[11px] text-ink-muted">共 {snapshots.length} 份</span>
            </div>
            {snapshots.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line px-3 py-3 text-xs text-ink-muted">
                暂无本地快照，点击「立即生成本地快照」或重启应用即可自动创建。
              </div>
            ) : (
              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {snapshots.map((s) => (
                  <div
                    key={s.fileName}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono font-medium">{s.fileName}</div>
                      <div className="text-[11px] text-ink-muted">
                        日期 {s.date} · {(s.sizeBytes / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    <button
                      disabled={restoring}
                      onClick={() => void handleRestoreSnapshot(s.fileName)}
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-ink hover:border-accent hover:text-accent disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" /> 回滚此快照
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Version & GitHub Releases Update Checker */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface-elevated p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-base font-bold">版本信息与 GitHub 在线更新</div>
              <p className="mt-0.5 text-xs text-ink-muted">
                当前运行版本：<code>v{appVersion}</code> · 官方开源仓库 <code>JingzhKe/QuietSill</code>
              </p>
            </div>
            <button
              disabled={checkingUpdate}
              onClick={() => void handleCheckUpdate()}
              className="flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              {checkingUpdate ? '正在检查...' : '检查 GitHub 新版本'}
            </button>
          </div>

          {updateInfo && (
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                updateInfo.error
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : updateInfo.hasUpdate
                  ? 'border-accent/50 bg-accent/10 text-ink'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {updateInfo.error ? (
                <div>检查失败：{updateInfo.error}</div>
              ) : updateInfo.hasUpdate ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-accent">
                      发现新版本：{updateInfo.releaseName || `v${updateInfo.latestVersion}`}
                    </span>
                    <button
                      onClick={() => void getApi().system.openExternalUrl(updateInfo.releaseUrl)}
                      className="flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> 前往 Release 下载
                    </button>
                  </div>
                  {updateInfo.notes && (
                    <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg bg-surface p-2.5 text-[11px] text-ink-muted">
                      {updateInfo.notes}
                    </pre>
                  )}
                  {updateInfo.assets.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {updateInfo.assets.map((a) => (
                        <button
                          key={a.name}
                          onClick={() => void getApi().system.openExternalUrl(a.downloadUrl)}
                          className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-medium hover:border-accent"
                        >
                          下载 {a.name} ({(a.size / 1024 / 1024).toFixed(1)} MB)
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span>
                    当前已是最新版本（<code>v{updateInfo.currentVersion}</code>）
                  </span>
                  <button
                    onClick={() => void getApi().system.openExternalUrl(updateInfo.releaseUrl)}
                    className="flex items-center gap-1 text-xs underline opacity-80 hover:opacity-100"
                  >
                    查看 Releases <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
