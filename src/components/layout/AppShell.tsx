import React from 'react';
import {
  BellOff,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  Columns2,
  FileText,
  GitBranch,
  Home,
  Keyboard,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PictureInPicture2,
  Puzzle,
  Search,
  Settings,
  Sun,
  Timer,
  Zap,
} from 'lucide-react';
import { getApi } from '@/core/api';
import { resolveIsDark } from '@/core/themes';
import { useAppStore } from '@/store/useAppStore';
import { usePomodoroStore } from '@/store/usePomodoroStore';
import type { CoreModuleId, NavViewId } from '@/types/workbench';

export const CORE_MODULE_META: Record<
  CoreModuleId,
  { label: string; shortDesc: string; icon: React.ComponentType<{ className?: string }> }
> = {
  pomodoro: { label: '沉浸自习室', shortDesc: '4K 壁纸 · 番茄钟 · 白噪音', icon: Timer },
  timeblock: { label: '今日时间块', shortDesc: '时间轴排程 · 计划实绩对比', icon: CalendarClock },
  calendar: { label: '日程总览', shortDesc: '月/周日历 · 倒数日 · 待办专注', icon: CalendarDays },
  checkin: { label: '每日签到', shortDesc: '心情打卡 · 365天热力图', icon: CalendarCheck },
  todos: { label: '四象限待办', shortDesc: '子任务进度 · 统计分析', icon: CheckSquare },
  notes: { label: '双链笔记', shortDesc: 'Markdown · 公式 · 反向链接', icon: FileText },
  pdf: { label: 'PDF 精读器', shortDesc: '离线阅读 · 双屏带页码摘录', icon: BookOpen },
  mindmap: { label: '思维导图', shortDesc: '快捷键 · Markdown 互转', icon: Network },
  flowchart: { label: '流程图', shortDesc: '拖拽连线 · 自动排版', icon: GitBranch },
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const config = useAppStore((s) => s.config);
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const plugins = useAppStore((s) => s.plugins);
  const dndStatus = useAppStore((s) => s.dndStatus);
  const toggleDnd = useAppStore((s) => s.toggleDnd);
  const setCommandOpen = useAppStore((s) => s.setCommandOpen);
  const setShortcutsOpen = useAppStore((s) => s.setShortcutsOpen);
  const updateConfig = useAppStore((s) => s.updateConfig);
  const toggleFloatingTimer = useAppStore((s) => s.toggleFloatingTimer);
  const floatingTimerOpen = useAppStore((s) => s.floatingTimerOpen);
  const splitView = useAppStore((s) => s.splitView);
  const toggleSplitMode = useAppStore((s) => s.toggleSplitMode);
  const immersiveMode = useAppStore((s) => s.immersiveMode);

  const running = usePomodoroStore((s) => s.running);
  const mode = usePomodoroStore((s) => s.mode);
  const secondsLeft = usePomodoroStore((s) => s.secondsLeft);
  const elapsedSeconds = usePomodoroStore((s) => s.elapsedSeconds);
  const formattedTime =
    mode === 'countdown'
      ? `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`
      : `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(elapsedSeconds % 60).padStart(2, '0')}`;

  const collapsed = Boolean(splitView) || (config?.sidebarCollapsed ?? false);
  const isDark = config ? resolveIsDark(config.colorMode) : false;

  const enabledCoreModules = [...(config?.modules ?? [])]
    .filter((m) => m.enabled)
    .sort((a, b) => a.order - b.order);

  const enabledPlugins = plugins.filter((p) => p.enabled);

  const navBtnClass = (id: NavViewId) =>
    `group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
      activeView === id
        ? 'bg-accent text-white shadow-sm'
        : 'text-ink hover:bg-surface-muted'
    }`;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-surface text-ink">
      {/* Sidebar — kept out of layout in immersiveMode without unmounting main children */}
      {!immersiveMode && (
      <aside
        className={`flex shrink-0 flex-col border-r border-line bg-surface-elevated transition-all duration-200 ${
          collapsed ? 'w-[62px]' : 'w-[238px]'
        }`}
      >
        {/* Brand header */}
        <div className="flex items-center justify-between px-3.5 py-3.5">
          <button
            onClick={() => setActiveView('dashboard')}
            className="flex items-center gap-2.5 overflow-hidden text-left"
          >
            <img
              src="./icon.png"
              alt="QuietSill"
              className="h-8 w-8 shrink-0 rounded-xl shadow-sm"
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-bold tracking-tight">QuietSill</div>
                <div className="truncate text-[11px] text-ink-muted">静窗专注工作台</div>
              </div>
            )}
          </button>
          <button
            onClick={() => void updateConfig({ sidebarCollapsed: !collapsed })}
            title={collapsed ? '展开侧边栏' : '收起侧边栏'}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Search Trigger */}
        <div className="px-3 pb-2">
          <button
            onClick={() => setCommandOpen(true)}
            className="flex w-full items-center justify-between rounded-xl border border-line bg-surface px-2.5 py-2 text-xs text-ink-muted transition hover:border-accent/50 hover:text-ink"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              {!collapsed && <span>全局搜索...</span>}
            </span>
            {!collapsed && (
              <kbd className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-mono">
                Ctrl+K
              </kbd>
            )}
          </button>
        </div>

        {/* Nav Scroll */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-1">
          <button onClick={() => setActiveView('dashboard')} className={navBtnClass('dashboard')}>
            <Home className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">概览首页</span>}
          </button>

          {!collapsed && (
            <div className="px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              核心工作台
            </div>
          )}

          {enabledCoreModules.map((m) => {
            const meta = CORE_MODULE_META[m.id];
            const Icon = meta.icon;
            return (
              <button
                key={m.id}
                onClick={() => setActiveView(m.id)}
                title={collapsed ? meta.label : undefined}
                className={navBtnClass(m.id)}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{meta.label}</span>}
                {!collapsed && m.id === 'pomodoro' && running && (
                  <span
                    className={`ml-auto rounded-md px-1.5 py-0.5 font-mono text-[11px] ${
                      activeView === 'pomodoro'
                        ? 'bg-white/20 text-white'
                        : 'bg-accent/15 text-accent'
                    }`}
                  >
                    {formattedTime}
                  </span>
                )}
              </button>
            );
          })}

          {enabledPlugins.length > 0 && (
            <>
              {!collapsed && (
                <div className="px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  已启用插件
                </div>
              )}
              {enabledPlugins.map((p) => {
                const viewId: NavViewId = `plugin:${p.manifest.id}`;
                return (
                  <button
                    key={p.manifest.id}
                    onClick={() => setActiveView(viewId)}
                    title={collapsed ? p.manifest.name : undefined}
                    className={navBtnClass(viewId)}
                  >
                    <span className="w-4 shrink-0 text-center text-sm leading-none">
                      {p.manifest.icon}
                    </span>
                    {!collapsed && <span className="truncate">{p.manifest.name}</span>}
                  </button>
                );
              })}
            </>
          )}
        </nav>

        {/* Bottom tools */}
        <div className="space-y-1 border-t border-line p-3">
          <button onClick={() => setActiveView('plugins')} className={navBtnClass('plugins')}>
            <Puzzle className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">插件中心 & AI 工坊</span>}
          </button>
          <button onClick={() => setActiveView('settings')} className={navBtnClass('settings')}>
            <Settings className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">设置与备份</span>}
          </button>

          {/* Compact Action Strip */}
          <div className={`mt-2 flex items-center gap-1 pt-1 ${collapsed ? 'flex-col' : 'justify-between'}`}>
            <button
              onClick={() => void toggleDnd()}
              title={dndStatus.active ? '关闭 Windows 勿扰静音' : '开启 Windows 进程级勿扰静音'}
              className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                dndStatus.active
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <BellOff className="h-3.5 w-3.5" />
              {!collapsed && <span>{dndStatus.active ? '勿扰中' : '勿扰'}</span>}
            </button>

            <button
              onClick={() => void getApi().system.toggleQuickCapture(true)}
              title={`呼出全局闪念胶囊 (${config?.quickCaptureShortcut || 'Alt+Space'})`}
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-muted hover:text-amber-500"
            >
              <Zap className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={toggleSplitMode}
              title={splitView ? '关闭左右分屏对照模式' : '开启左右分屏对照模式'}
              className={`rounded-lg p-1.5 transition ${
                splitView
                  ? 'bg-accent/15 text-accent'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => void toggleFloatingTimer()}
              title="置顶悬浮迷你计时窗"
              className={`rounded-lg p-1.5 transition ${
                floatingTimerOpen
                  ? 'bg-accent/15 text-accent'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <PictureInPicture2 className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => setShortcutsOpen(true)}
              title="快捷键速查卡 (Ctrl+/)"
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
            >
              <Keyboard className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() =>
                void updateConfig({ colorMode: isDark ? 'light' : 'dark' })
              }
              title="切换深色 / 浅色模式"
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </aside>
      )}

      {/* Main Content */}
      <main className="relative flex-1 overflow-hidden">{children}</main>
    </div>
  );
};
