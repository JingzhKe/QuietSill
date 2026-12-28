import React, { useEffect, useRef } from 'react';
import { ArrowLeftRight, Columns2, X } from 'lucide-react';
import { ToastStack } from '@/components/common/Toast';
import { AppShell, CORE_MODULE_META } from '@/components/layout/AppShell';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { ShortcutsModal } from '@/components/layout/ShortcutsModal';
import { getApi } from '@/core/api';
import { CalendarView } from '@/modules/calendar/CalendarView';
import { CheckinView } from '@/modules/checkin/CheckinView';
import { DashboardView } from '@/modules/dashboard/DashboardView';
import { FlowchartView } from '@/modules/flowchart/FlowchartView';
import { MindMapView } from '@/modules/mindmap/MindMapView';
import { NotesView } from '@/modules/notes/NotesView';
import { PdfReaderView } from '@/modules/pdf/PdfReaderView';
import { PluginCenterView } from '@/modules/plugins/PluginCenterView';
import { PluginHostView } from '@/modules/plugins/PluginHostView';
import { PomodoroView } from '@/modules/pomodoro/PomodoroView';
import { SettingsView } from '@/modules/settings/SettingsView';
import { TimeBlockView } from '@/modules/timeblock/TimeBlockView';
import { TodosView } from '@/modules/todos/TodosView';
import { useAppStore } from '@/store/useAppStore';
import { usePomodoroStore } from '@/store/usePomodoroStore';
import type { NavViewId } from '@/types/workbench';
import { FloatingTimerWindow } from '@/windows/FloatingTimerWindow';
import { QuickCaptureWindow } from '@/windows/QuickCaptureWindow';

class ViewErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset: () => void },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-surface p-8 text-center text-ink">
          <div className="text-lg font-bold">页面渲染遇到异常</div>
          <pre className="max-w-xl overflow-auto rounded-xl border border-line bg-surface-elevated p-3 text-left text-xs text-rose-500">
            {this.state.error.message}
          </pre>
          <button
            onClick={() => {
              this.setState({ error: null });
              this.props.onReset();
            }}
            className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
          >
            返回概览首页
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const isFloatingRoute =
    typeof window !== 'undefined' && window.location.hash.includes('/floating-timer');
  const isQuickCaptureRoute =
    typeof window !== 'undefined' && window.location.hash.includes('/quick-capture');
  const isStandaloneWindow = isFloatingRoute || isQuickCaptureRoute;

  const ready = useAppStore((s) => s.ready);
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const splitView = useAppStore((s) => s.splitView);
  const splitRatio = useAppStore((s) => s.splitRatio);
  const setSplitView = useAppStore((s) => s.setSplitView);
  const swapSplitViews = useAppStore((s) => s.swapSplitViews);
  const setSplitRatio = useAppStore((s) => s.setSplitRatio);
  const immersiveMode = useAppStore((s) => s.immersiveMode);
  const plugins = useAppStore((s) => s.plugins);
  const init = useAppStore((s) => s.init);
  const syncFromConfig = usePomodoroStore((s) => s.syncFromConfig);
  const refreshToday = usePomodoroStore((s) => s.refreshToday);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isStandaloneWindow) return;
    void init().then(() => {
      syncFromConfig();
      void refreshToday();
    });
  }, [init, isStandaloneWindow, refreshToday, syncFromConfig]);

  useEffect(() => {
    if (isStandaloneWindow) return;
    const off1 = getApi().system.onFloatingAction((action) => {
      if (action === 'toggle') usePomodoroStore.getState().toggle();
      else if (action === 'reset') usePomodoroStore.getState().reset();
    });
    const off2 = getApi().system.onQuickCaptureSaved((kind) => {
      useAppStore
        .getState()
        .pushToast(kind === 'memo' ? '闪念已存入收件箱' : '闪念待办已添加到清单', 'success');
    });
    return () => {
      off1();
      off2();
    };
  }, [isStandaloneWindow]);

  if (isFloatingRoute) {
    return <FloatingTimerWindow />;
  }
  if (isQuickCaptureRoute) {
    return <QuickCaptureWindow />;
  }

  if (!ready) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-surface text-sm text-ink-muted">
        正在初始化 QuietSill 静窗专注工作台...
      </div>
    );
  }

  const renderViewById = (viewId: NavViewId) => {
    if (viewId === 'dashboard') return <DashboardView />;
    if (viewId === 'pomodoro') return <PomodoroView />;
    if (viewId === 'timeblock') return <TimeBlockView />;
    if (viewId === 'calendar') return <CalendarView />;
    if (viewId === 'checkin') return <CheckinView />;
    if (viewId === 'todos') return <TodosView />;
    if (viewId === 'notes') return <NotesView />;
    if (viewId === 'pdf') return <PdfReaderView />;
    if (viewId === 'mindmap') return <MindMapView />;
    if (viewId === 'flowchart') return <FlowchartView />;
    if (viewId === 'plugins') return <PluginCenterView />;
    if (viewId === 'settings') return <SettingsView />;
    if (viewId.startsWith('plugin:')) {
      const pid = viewId.slice('plugin:'.length);
      return <PluginHostView key={pid} pluginId={pid} />;
    }
    return <DashboardView />;
  };

  const splitOptions: Array<{ id: NavViewId; label: string }> = [
    { id: 'notes', label: CORE_MODULE_META.notes.label },
    { id: 'pdf', label: CORE_MODULE_META.pdf.label },
    { id: 'mindmap', label: CORE_MODULE_META.mindmap.label },
    { id: 'flowchart', label: CORE_MODULE_META.flowchart.label },
    { id: 'calendar', label: CORE_MODULE_META.calendar.label },
    { id: 'todos', label: CORE_MODULE_META.todos.label },
    { id: 'timeblock', label: CORE_MODULE_META.timeblock.label },
    { id: 'checkin', label: CORE_MODULE_META.checkin.label },
    { id: 'pomodoro', label: CORE_MODULE_META.pomodoro.label },
    { id: 'dashboard', label: '概览首页' },
    ...plugins
      .filter((p) => p.enabled)
      .map((p) => ({
        id: `plugin:${p.manifest.id}` as NavViewId,
        label: `${p.manifest.icon} ${p.manifest.name}`,
      })),
  ];

  const handleStartDragSplit = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const onMove = (ev: MouseEvent) => {
      const ratio = (ev.clientX - rect.left) / rect.width;
      setSplitRatio(ratio);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const showSplit = Boolean(splitView && !immersiveMode);

  return (
    <>
      <AppShell>
        {showSplit && splitView ? (
          <div ref={splitContainerRef} className="flex h-full w-full overflow-hidden bg-surface">
            {/* Left Split Pane */}
            <div
              style={{ width: `${splitRatio * 100}%` }}
              className="flex h-full min-w-0 flex-col overflow-hidden"
            >
              <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface-elevated px-3 text-xs">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
                  <span className="shrink-0 font-semibold text-ink-muted">左栏</span>
                  <select
                    value={activeView}
                    onChange={(e) => setActiveView(e.target.value as NavViewId)}
                    className="max-w-[190px] truncate rounded-lg border border-line bg-surface px-2 py-1 text-xs font-medium text-ink outline-none focus:border-accent"
                  >
                    {splitOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="hidden text-[11px] text-ink-muted sm:inline">
                  双栏对照模式
                </span>
              </div>
              <div className="relative flex-1 overflow-hidden">
                <ViewErrorBoundary
                  onReset={() => {
                    void useAppStore.getState().setImmersiveMode(false);
                    useAppStore.getState().setActiveView('dashboard');
                  }}
                >
                  {renderViewById(activeView)}
                </ViewErrorBoundary>
              </div>
            </div>

            {/* Draggable Splitter */}
            <div
              onMouseDown={handleStartDragSplit}
              onDoubleClick={() => setSplitRatio(0.5)}
              title="拖动调整左右比例 · 双击还原 1:1"
              className="group relative w-[5px] shrink-0 cursor-col-resize bg-line/80 transition hover:bg-accent"
            >
              <div className="absolute left-1/2 top-1/2 h-9 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-muted/40 group-hover:bg-white" />
            </div>

            {/* Right Split Pane */}
            <div
              style={{ width: `${(1 - splitRatio) * 100}%` }}
              className="flex h-full min-w-0 flex-col overflow-hidden"
            >
              <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface-elevated px-3 text-xs">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Columns2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span className="shrink-0 font-semibold text-ink-muted">右栏</span>
                  <select
                    value={splitView}
                    onChange={(e) => setSplitView(e.target.value as NavViewId)}
                    className="max-w-[190px] truncate rounded-lg border border-line bg-surface px-2 py-1 text-xs font-medium text-ink outline-none focus:border-accent"
                  >
                    {splitOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => setSplitRatio(0.5)}
                    title="恢复 1:1 等宽分屏"
                    className="rounded-lg px-1.5 py-1 font-mono text-[10px] text-ink-muted hover:bg-surface-muted hover:text-ink"
                  >
                    1:1
                  </button>
                  <button
                    onClick={swapSplitViews}
                    title="互换左右栏视图"
                    className="rounded-lg p-1 text-ink-muted hover:bg-surface-muted hover:text-ink"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setSplitView(null)}
                    title="退出分屏模式"
                    className="rounded-lg p-1 text-ink-muted hover:bg-surface-muted hover:text-rose-500"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="relative flex-1 overflow-hidden">
                <ViewErrorBoundary onReset={() => setSplitView(null)}>
                  {renderViewById(splitView)}
                </ViewErrorBoundary>
              </div>
            </div>
          </div>
        ) : (
          <ViewErrorBoundary
            onReset={() => {
              void useAppStore.getState().setImmersiveMode(false);
              useAppStore.getState().setActiveView('dashboard');
            }}
          >
            {renderViewById(activeView)}
          </ViewErrorBoundary>
        )}
      </AppShell>
      <CommandPalette />
      <ShortcutsModal />
      <ToastStack />
    </>
  );
};
