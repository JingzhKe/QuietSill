import React, { useEffect, useState } from 'react';
import { Archive, BellOff, FolderOpen, Monitor, Moon, Palette, Sun, Timer } from 'lucide-react';
import { getApi } from '@/core/api';
import { THEME_PRESETS } from '@/core/themes';
import { useAppStore } from '@/store/useAppStore';
import { usePomodoroStore } from '@/store/usePomodoroStore';
import type { ColorMode } from '@/types/workbench';

export const SettingsView: React.FC = () => {
  const config = useAppStore((s) => s.config);
  const updateConfig = useAppStore((s) => s.updateConfig);
  const pushToast = useAppStore((s) => s.pushToast);
  const syncFromConfig = usePomodoroStore((s) => s.syncFromConfig);

  const [dataDir, setDataDir] = useState('');
  const [dndText, setDndText] = useState('');
  const [zoteroPath, setZoteroPath] = useState('');

  useEffect(() => {
    void getApi()
      .system.getInfo()
      .then((info) => setDataDir(info.dataDir));
  }, []);

  useEffect(() => {
    if (config) {
      setDndText(config.dndTargets.join(', '));
      setZoteroPath(config.zoteroDbPath ?? '');
    }
  }, [config?.dndTargets, config?.zoteroDbPath]);

  if (!config) return null;

  const handleBackup = async () => {
    const res = await getApi().system.exportBackupZip();
    if (!res.canceled && res.filePath) {
      pushToast(`整库备份已导出至：${res.filePath}`, 'success');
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
                checked={config.minimizeToTray}
                onChange={(e) => void updateConfig({ minimizeToTray: e.target.checked })}
                className="h-4 w-4 accent-accent"
              />
              <span>点击窗口关闭按钮时最小化到系统托盘常驻后台</span>
            </label>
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

        {/* Local Data & Backup */}
        <section className="space-y-3 rounded-2xl border border-line bg-surface-elevated p-5">
          <div className="text-base font-bold">本地离线数据与整库备份</div>
          <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 font-mono text-xs text-ink-muted">
            数据目录：{dataDir || '本地用户目录/QuietSillData'}
          </div>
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
          </div>
        </section>
      </div>
    </div>
  );
};
