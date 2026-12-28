import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  BookTemplate,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  FileText,
  GitBranch,
  Home,
  Network,
  Puzzle,
  Search,
  Settings,
  Timer,
} from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { NavViewId, SearchHit } from '@/types/workbench';

const STATIC_ACTIONS: Array<{ id: string; title: string; subtitle: string; view: NavViewId }> = [
  { id: 'nav-dashboard', title: '概览首页', subtitle: '工作台总览与今日数据', view: 'dashboard' },
  { id: 'nav-pomodoro', title: '4K 沉浸自习室 & 番茄钟', subtitle: '进入专注倒计时与白噪音混音', view: 'pomodoro' },
  { id: 'nav-timeblock', title: '今日时间块规划', subtitle: '07:00-23:00 时间轴排程与实际专注对比', view: 'timeblock' },
  { id: 'nav-calendar', title: '月/周日程总览', subtitle: '整合倒数日、截止待办与每日专注时长', view: 'calendar' },
  { id: 'nav-checkin', title: '每日签到与热力图', subtitle: '打卡心情、学习感悟与连续记录', view: 'checkin' },
  { id: 'nav-todos', title: '四象限待办清单', subtitle: '任务拆分、完成度与专注时长', view: 'todos' },
  { id: 'nav-notes', title: '双链知识笔记', subtitle: 'Markdown、LaTeX 公式与双向链接', view: 'notes' },
  { id: 'nav-pdf', title: '离线 PDF 文献精读器', subtitle: '本地阅读 PDF 并双屏带页码摘录到笔记', view: 'pdf' },
  { id: 'nav-mindmap', title: '思维导图', subtitle: '快捷键编辑、Markdown 互转与导出', view: 'mindmap' },
  { id: 'nav-flowchart', title: '流程图工作台', subtitle: '拖拽节点与 Dagre 自动排版', view: 'flowchart' },
  { id: 'nav-plugins', title: '插件中心 & AI 插件工坊', subtitle: '模块插拔与 AI 60 秒零编译造插件', view: 'plugins' },
  { id: 'nav-settings', title: '工作台设置', subtitle: '主题配色、数据备份与勿扰配置', view: 'settings' },
];

export const CommandPalette: React.FC = () => {
  const open = useAppStore((s) => s.commandOpen);
  const setOpen = useAppStore((s) => s.setCommandOpen);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const pushToast = useAppStore((s) => s.pushToast);

  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useAppStore.getState().commandOpen);
      } else if (e.key === 'Escape' && useAppStore.getState().commandOpen) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const term = query.trim().toLowerCase();
    const navHits: SearchHit[] = STATIC_ACTIONS.filter(
      (a) => !term || a.title.toLowerCase().includes(term) || a.subtitle.toLowerCase().includes(term)
    ).map((a) => ({
      id: a.id,
      kind: 'module',
      title: a.title,
      subtitle: a.subtitle,
      targetView: a.view,
    }));

    void getApi()
      .search.query(query)
      .then((res) => {
        if (!active) return;
        setHits([...navHits.slice(0, 5), ...res]);
        setSelectedIdx(0);
      });

    return () => {
      active = false;
    };
  }, [open, query]);

  if (!open) return null;

  const choose = (hit: SearchHit) => {
    if (hit.kind === 'snippet' && hit.snippetContent) {
      void navigator.clipboard.writeText(hit.snippetContent);
      pushToast(`已复制模板片段「${hit.title}」到剪贴板`, 'success');
      setOpen(false);
      setQuery('');
      return;
    }
    setActiveView(hit.targetView, hit.entityId ?? null);
    setOpen(false);
    setQuery('');
  };

  const iconFor = (hit: SearchHit) => {
    if (hit.kind === 'snippet') return <BookTemplate className="h-4 w-4 text-sky-500" />;
    if (hit.kind === 'note') return <FileText className="h-4 w-4 text-accent" />;
    if (hit.kind === 'todo') return <CheckSquare className="h-4 w-4 text-emerald-500" />;
    if (hit.kind === 'mindmap') return <Network className="h-4 w-4 text-violet-500" />;
    if (hit.kind === 'flowchart') return <GitBranch className="h-4 w-4 text-amber-500" />;
    if (hit.kind === 'plugin') return <Puzzle className="h-4 w-4 text-pink-500" />;
    if (hit.targetView === 'pomodoro') return <Timer className="h-4 w-4 text-accent" />;
    if (hit.targetView === 'timeblock') return <CalendarClock className="h-4 w-4 text-sky-500" />;
    if (hit.targetView === 'calendar') return <CalendarDays className="h-4 w-4 text-indigo-500" />;
    if (hit.targetView === 'checkin') return <CalendarCheck className="h-4 w-4 text-emerald-500" />;
    if (hit.targetView === 'pdf') return <BookOpen className="h-4 w-4 text-rose-500" />;
    if (hit.targetView === 'settings') return <Settings className="h-4 w-4 text-ink-muted" />;
    return <Home className="h-4 w-4 text-accent" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/45 pt-[12vh] backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface-elevated shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <Search className="h-4 w-4 text-ink-muted" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(hits.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && hits[selectedIdx]) {
                e.preventDefault();
                choose(hits[selectedIdx]);
              }
            }}
            placeholder="搜索笔记、待办、导图、流程图、插件或跳转模块..."
            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
          />
          <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[11px] text-ink-muted">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2">
          {hits.length === 0 ? (
            <div className="py-10 text-center text-sm text-ink-muted">未找到匹配内容</div>
          ) : (
            hits.map((h, idx) => (
              <button
                key={h.id}
                onClick={() => choose(h)}
                onMouseEnter={() => setSelectedIdx(idx)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                  idx === selectedIdx ? 'bg-accent/15 text-ink' : 'text-ink hover:bg-surface-muted'
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted">
                  {iconFor(h)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{h.title}</div>
                  {h.subtitle && (
                    <div className="truncate text-xs text-ink-muted">{h.subtitle}</div>
                  )}
                </div>
                <span className="text-[11px] uppercase tracking-wider text-ink-muted">
                  {h.kind}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
