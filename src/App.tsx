import React, { useEffect } from 'react';
import { ToastStack } from '@/components/common/Toast';
import { AppShell } from '@/components/layout/AppShell';
import { CommandPalette } from '@/components/layout/CommandPalette';
import { getApi } from '@/core/api';
import { CheckinView } from '@/modules/checkin/CheckinView';
import { DashboardView } from '@/modules/dashboard/DashboardView';
import { FlowchartView } from '@/modules/flowchart/FlowchartView';
import { MindMapView } from '@/modules/mindmap/MindMapView';
import { NotesView } from '@/modules/notes/NotesView';
import { PluginCenterView } from '@/modules/plugins/PluginCenterView';
import { PluginHostView } from '@/modules/plugins/PluginHostView';
import { PomodoroView } from '@/modules/pomodoro/PomodoroView';
import { SettingsView } from '@/modules/settings/SettingsView';
import { TimeBlockView } from '@/modules/timeblock/TimeBlockView';
import { TodosView } from '@/modules/todos/TodosView';
import { useAppStore } from '@/store/useAppStore';
import { usePomodoroStore } from '@/store/usePomodoroStore';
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
  const init = useAppStore((s) => s.init);
  const syncFromConfig = usePomodoroStore((s) => s.syncFromConfig);
  const refreshToday = usePomodoroStore((s) => s.refreshToday);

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

  const renderView = () => {
    if (activeView === 'dashboard') return <DashboardView />;
    if (activeView === 'pomodoro') return <PomodoroView />;
    if (activeView === 'timeblock') return <TimeBlockView />;
    if (activeView === 'checkin') return <CheckinView />;
    if (activeView === 'todos') return <TodosView />;
    if (activeView === 'notes') return <NotesView />;
    if (activeView === 'mindmap') return <MindMapView />;
    if (activeView === 'flowchart') return <FlowchartView />;
    if (activeView === 'plugins') return <PluginCenterView />;
    if (activeView === 'settings') return <SettingsView />;
    if (activeView.startsWith('plugin:')) {
      const pid = activeView.slice('plugin:'.length);
      return <PluginHostView key={pid} pluginId={pid} />;
    }
    return <DashboardView />;
  };

  return (
    <>
      <AppShell>
        <ViewErrorBoundary
          onReset={() => {
            void useAppStore.getState().setImmersiveMode(false);
            useAppStore.getState().setActiveView('dashboard');
          }}
        >
          {renderView()}
        </ViewErrorBoundary>
      </AppShell>
      <CommandPalette />
      <ToastStack />
    </>
  );
};
