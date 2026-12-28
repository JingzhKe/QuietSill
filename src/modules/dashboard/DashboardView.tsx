import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  Flame,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { getApi } from '@/core/api';
import { BUILTIN_WALLPAPERS } from '@/core/wallpapers';
import { WeeklyReviewModal } from '@/modules/checkin/WeeklyReviewModal';
import { useAppStore } from '@/store/useAppStore';
import { usePomodoroStore } from '@/store/usePomodoroStore';
import type {
  CheckinStats,
  MilestoneItem,
  NoteMeta,
  QuickMemo,
  TodoItem,
} from '@/types/workbench';

const MS_COLORS = ['#0ea5e9', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e'];

function calcDaysLeft(targetDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${targetDate}T00:00:00`);
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

export const DashboardView: React.FC = () => {
  const setActiveView = useAppStore((s) => s.setActiveView);
  const config = useAppStore((s) => s.config);
  const pushToast = useAppStore((s) => s.pushToast);

  const wallpaper = useMemo(() => {
    const all = [...BUILTIN_WALLPAPERS, ...(config?.customWallpapers ?? [])];
    const id = config?.activeWallpaperId ?? 'study-snow';
    return all.find((w) => w.id === id) ?? BUILTIN_WALLPAPERS[0];
  }, [config?.activeWallpaperId, config?.customWallpapers]);

  const todayMinutes = usePomodoroStore((s) => s.todayMinutes);
  const todayCount = usePomodoroStore((s) => s.todayCount);
  const refreshToday = usePomodoroStore((s) => s.refreshToday);
  const bindTodo = usePomodoroStore((s) => s.bindTodo);

  const [stats, setStats] = useState<CheckinStats | null>(null);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [notes, setNotes] = useState<NoteMeta[]>([]);
  const [milestones, setMilestones] = useState<MilestoneItem[]>([]);
  const [memos, setMemos] = useState<QuickMemo[]>([]);
  const [reviewOpen, setReviewOpen] = useState(false);

  // Add Milestone form
  const [msOpen, setMsOpen] = useState(false);
  const [msTitle, setMsTitle] = useState('');
  const [msDate, setMsDate] = useState(() => {
    const d = new Date(Date.now() + 30 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [msColor, setMsColor] = useState(MS_COLORS[0]);

  // Inline Quick Memo input
  const [memoDraft, setMemoDraft] = useState('');

  const loadAll = async () => {
    const [st, td, nt, ms, mm] = await Promise.all([
      getApi().checkin.stats(),
      getApi().todos.list(),
      getApi().notes.list(),
      getApi().milestones.list(),
      getApi().memos.list(false),
    ]);
    setStats(st);
    setTodos(td);
    setNotes(nt);
    setMilestones(ms);
    setMemos(mm);
  };

  useEffect(() => {
    void refreshToday();
    void loadAll();
    const off = getApi().system.onQuickCaptureSaved(() => {
      void loadAll();
    });
    return off;
  }, [refreshToday]);

  const hour = new Date().getHours();
  const greeting =
    hour < 6
      ? '夜深人静，注意休息'
      : hour < 12
      ? '早安，开启清醒专注的一天'
      : hour < 18
      ? '午后好，保持平稳心流'
      : '晚上好，静享案头时光';

  const pendingTodos = todos.filter((t) => !t.completed).slice(0, 5);
  const completedCount = todos.filter((t) => t.completed).length;

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim() || !msDate) return;
    await getApi().milestones.create({
      title: msTitle.trim(),
      targetDate: msDate,
      progress: 0,
      color: msColor,
    });
    setMsTitle('');
    setMsOpen(false);
    await loadAll();
    pushToast('已添加重要节点倒数日', 'success');
  };

  const setMilestoneProgress = async (msId: string, nextVal: number, persist = true) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVal)));
    setMilestones((prev) =>
      prev.map((m) => (m.id === msId ? { ...m, progress: clamped } : m))
    );
    if (persist) {
      await getApi().milestones.update(msId, { progress: clamped });
    }
  };

  const stepMilestoneProgress = async (ms: MilestoneItem, delta: number) => {
    await setMilestoneProgress(ms.id, ms.progress + delta, true);
  };

  const handleAddMemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memoDraft.trim()) return;
    await getApi().memos.create(memoDraft.trim());
    setMemoDraft('');
    await loadAll();
  };

  return (
    <div className="h-full overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Hero Banner */}
        <div className="relative overflow-hidden rounded-3xl border border-line bg-slate-900 text-white shadow-soft">
          {wallpaper.kind === 'video' ? (
            <video
              src={wallpaper.src}
              autoPlay
              loop
              muted
              playsInline
              className="absolute inset-0 h-full w-full object-cover opacity-80"
            />
          ) : (
            <img
              src={wallpaper.src}
              alt={wallpaper.name}
              className="absolute inset-0 h-full w-full object-cover opacity-80"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/50 to-slate-950/25" />

          <div className="relative flex flex-col justify-between gap-6 p-7 md:flex-row md:items-end">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-sky-300" />
                <span>当前书房场景：{wallpaper.name}</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{greeting}</h1>
              <p className="max-w-xl text-sm text-slate-200/90">
                按 <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-xs">Ctrl+K</kbd> 全局搜索与模板复制 · 按{' '}
                <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-xs">Alt+Space</kbd> 全局呼出闪念胶囊
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => setActiveView('pomodoro')}
                className="flex items-center gap-2 rounded-2xl bg-accent px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:brightness-110"
              >
                <Play className="h-4 w-4 fill-current" />
                进入沉浸自习室
              </button>
              <button
                onClick={() => setActiveView('checkin')}
                className="flex items-center gap-2 rounded-2xl bg-white/15 px-4 py-3 text-sm font-medium text-white backdrop-blur-md transition hover:bg-white/25"
              >
                <CalendarCheck className="h-4 w-4" />
                {stats?.todayCheckedIn ? '今日已签到' : '每日签到'}
              </button>
              <button
                onClick={() => setReviewOpen(true)}
                className="flex items-center gap-1.5 rounded-2xl bg-white/15 px-4 py-3 text-sm font-medium text-white backdrop-blur-md transition hover:bg-white/25"
              >
                <Sparkles className="h-4 w-4" /> 一键周报
              </button>
            </div>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-line bg-surface-elevated p-5">
            <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
              <span>今日专注时长</span>
              <Clock className="h-4 w-4 text-accent" />
            </div>
            <div className="mt-2 text-2xl font-bold">{todayMinutes} 分钟</div>
            <div className="mt-1 text-xs text-ink-muted">完成 {todayCount} 个番茄周期</div>
          </div>

          <div className="rounded-2xl border border-line bg-surface-elevated p-5">
            <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
              <span>连续签到天数</span>
              <Flame className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 text-2xl font-bold">{stats?.currentStreak ?? 0} 天</div>
            <div className="mt-1 text-xs text-ink-muted">
              累计签到 {stats?.totalDays ?? 0} 天 · 最长 {stats?.longestStreak ?? 0} 天
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-surface-elevated p-5">
            <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
              <span>待办完成度</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-2xl font-bold">
              {completedCount} / {todos.length}
            </div>
            <div className="mt-1 text-xs text-ink-muted">
              完成率 {todos.length > 0 ? Math.round((completedCount / todos.length) * 100) : 0}%
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-surface-elevated p-5">
            <div className="flex items-center justify-between text-xs font-medium text-ink-muted">
              <span>本地知识库</span>
              <FileText className="h-4 w-4 text-violet-500" />
            </div>
            <div className="mt-2 text-2xl font-bold">{notes.length} 篇笔记</div>
            <div className="mt-1 text-xs text-ink-muted">双链图谱 & 模板库就绪</div>
          </div>
        </div>

        {/* Milestones & Countdown Strip */}
        <section className="rounded-2xl border border-line bg-surface-elevated p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flag className="h-4 w-4 text-accent" />
              <h2 className="text-base font-bold">重要节点倒数日与阶段进度</h2>
            </div>
            <button
              onClick={() => setMsOpen((o) => !o)}
              className="flex items-center gap-1 rounded-lg bg-accent/12 px-2.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" /> 添加节点
            </button>
          </div>

          {msOpen && (
            <form
              onSubmit={(e) => void handleAddMilestone(e)}
              className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3 text-xs"
            >
              <input
                value={msTitle}
                onChange={(e) => setMsTitle(e.target.value)}
                placeholder="节点名称（如：毕业论文初稿截稿 / 重要项目汇报）"
                className="min-w-[200px] flex-1 bg-transparent px-2 text-sm outline-none"
              />
              <input
                type="date"
                value={msDate}
                onChange={(e) => setMsDate(e.target.value)}
                className="rounded-lg border border-line bg-surface-elevated px-2.5 py-1.5 outline-none"
              />
              <div className="flex items-center gap-1">
                {MS_COLORS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => setMsColor(c)}
                    style={{ backgroundColor: c }}
                    className={`h-4 w-4 rounded-full ${msColor === c ? 'ring-2 ring-ink ring-offset-1' : ''}`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="rounded-lg bg-accent px-3.5 py-1.5 font-semibold text-white"
              >
                保存
              </button>
            </form>
          )}

          {milestones.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line py-6 text-center text-xs text-ink-muted">
              暂无倒数日节点，点击右上角「添加节点」置顶你的核心截止日期与推进进度条。
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {milestones.map((ms) => {
                const daysLeft = calcDaysLeft(ms.targetDate);
                return (
                  <div
                    key={ms.id}
                    className="group rounded-xl border border-line/80 bg-surface p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold">{ms.title}</div>
                        <div className="mt-0.5 font-mono text-[11px] text-ink-muted">
                          目标日：{ms.targetDate}
                        </div>
                      </div>
                      <span
                        style={{ backgroundColor: `${ms.color}22`, color: ms.color }}
                        className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold"
                      >
                        {daysLeft > 0
                          ? `剩 ${daysLeft} 天`
                          : daysLeft === 0
                          ? '就是今天'
                          : `超期 ${Math.abs(daysLeft)} 天`}
                      </span>
                    </div>

                    <div className="mt-3">
                      <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-muted">
                        <span>阶段进度（拖动或输入）</span>
                        <label className="inline-flex items-center gap-0.5 font-mono font-semibold text-ink">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={ms.progress}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') return;
                              void setMilestoneProgress(ms.id, Number(raw), false);
                            }}
                            onBlur={(e) =>
                              void setMilestoneProgress(ms.id, Number(e.target.value) || 0, true)
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.target as HTMLInputElement).blur();
                              }
                            }}
                            className="w-11 rounded border border-line/80 bg-surface-elevated px-1.5 py-0.5 text-right font-mono text-[11px] text-ink outline-none focus:border-accent"
                          />
                          <span>%</span>
                        </label>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={ms.progress}
                        onChange={(e) =>
                          void setMilestoneProgress(ms.id, Number(e.target.value), false)
                        }
                        onMouseUp={(e) =>
                          void setMilestoneProgress(
                            ms.id,
                            Number((e.target as HTMLInputElement).value),
                            true
                          )
                        }
                        onTouchEnd={(e) =>
                          void setMilestoneProgress(
                            ms.id,
                            Number((e.target as HTMLInputElement).value),
                            true
                          )
                        }
                        onKeyUp={(e) =>
                          void setMilestoneProgress(
                            ms.id,
                            Number((e.target as HTMLInputElement).value),
                            true
                          )
                        }
                        style={{ accentColor: ms.color }}
                        className="h-2 w-full cursor-pointer rounded-full bg-surface-muted"
                      />
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-[11px]">
                      <div className="flex flex-wrap gap-1">
                        <button
                          onClick={() => void stepMilestoneProgress(ms, -10)}
                          className="rounded border border-line px-1.5 py-0.5 hover:border-accent"
                        >
                          -10%
                        </button>
                        <button
                          onClick={() => void stepMilestoneProgress(ms, -5)}
                          className="rounded border border-line px-1.5 py-0.5 hover:border-accent"
                        >
                          -5%
                        </button>
                        <button
                          onClick={() => void stepMilestoneProgress(ms, 5)}
                          className="rounded border border-line px-1.5 py-0.5 hover:border-accent"
                        >
                          +5%
                        </button>
                        <button
                          onClick={() => void stepMilestoneProgress(ms, 10)}
                          className="rounded border border-line px-1.5 py-0.5 hover:border-accent"
                        >
                          +10%
                        </button>
                      </div>
                      <button
                        onClick={() =>
                          void getApi()
                            .milestones.remove(ms.id)
                            .then(() => loadAll())
                        }
                        className="text-ink-muted opacity-0 hover:text-rose-500 group-hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Three-block Lower Grid: Quick Memos + Priority Todos + Recent Notes */}
        <div className="grid gap-5 lg:grid-cols-3">
          {/* Quick Memos Inbox */}
          <section className="flex flex-col rounded-2xl border border-line bg-surface-elevated p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-base font-bold">
                <Zap className="h-4 w-4 text-amber-500" /> 闪念胶囊 ({memos.length})
              </h2>
              <button
                onClick={() => void getApi().system.toggleQuickCapture(true)}
                className="text-xs font-medium text-accent hover:underline"
              >
                呼出悬浮窗
              </button>
            </div>

            <form onSubmit={(e) => void handleAddMemo(e)} className="mb-3 flex gap-1.5">
              <input
                value={memoDraft}
                onChange={(e) => setMemoDraft(e.target.value)}
                placeholder="速记一条灵感或临时想法..."
                className="flex-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs outline-none focus:border-accent"
              />
              <button
                type="submit"
                className="rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white"
              >
                记下
              </button>
            </form>

            <div className="max-h-[240px] flex-1 space-y-2 overflow-y-auto pr-1">
              {memos.length === 0 ? (
                <div className="py-8 text-center text-xs text-ink-muted">
                  按 <kbd className="rounded bg-surface-muted px-1">Alt+Space</kbd> 随时全局速记
                </div>
              ) : (
                memos.map((m) => (
                  <div
                    key={m.id}
                    className="group rounded-xl border border-line/70 bg-surface p-2.5 text-xs"
                  >
                    <p className="leading-relaxed text-ink">{m.content}</p>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-ink-muted">
                      <span>{m.createdAt.slice(5, 16).replace('T', ' ')}</span>
                      <div className="flex gap-1.5">
                        <button
                          onClick={async () => {
                            await getApi().memos.convertToTodo(m.id);
                            await loadAll();
                            pushToast('已转化为待办任务', 'success');
                          }}
                          className="text-accent hover:underline"
                        >
                          转待办
                        </button>
                        <button
                          onClick={async () => {
                            await getApi().memos.remove(m.id);
                            await loadAll();
                          }}
                          className="text-ink-muted hover:text-rose-500"
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Priority Todos */}
          <section className="rounded-2xl border border-line bg-surface-elevated p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">优先待办清单</h2>
              <button
                onClick={() => setActiveView('todos')}
                className="flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                全部 <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {pendingTodos.length === 0 ? (
              <div className="py-10 text-center text-sm text-ink-muted">暂无待办任务</div>
            ) : (
              <div className="space-y-2.5">
                {pendingTodos.map((t) => {
                  const doneSub = t.subtasks.filter((s) => s.completed).length;
                  return (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-surface px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold">{t.title}</div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-muted">
                          <span>Q{t.quadrant}</span>
                          {t.subtasks.length > 0 && (
                            <span>
                              {doneSub}/{t.subtasks.length}
                            </span>
                          )}
                          {t.focusMinutes > 0 && <span>{t.focusMinutes}m</span>}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          bindTodo(t.id, t.title);
                          setActiveView('pomodoro');
                        }}
                        className="shrink-0 rounded-lg bg-accent/12 px-2 py-1 text-[11px] font-semibold text-accent hover:bg-accent hover:text-white"
                      >
                        专注
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Notes */}
          <section className="rounded-2xl border border-line bg-surface-elevated p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">最近双链笔记</h2>
              <button
                onClick={() => setActiveView('notes')}
                className="flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                笔记库 <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {notes.length === 0 ? (
              <div className="py-10 text-center text-sm text-ink-muted">还没有笔记</div>
            ) : (
              <div className="space-y-2.5">
                {notes.slice(0, 5).map((n) => (
                  <button
                    key={n.id}
                    onClick={() => setActiveView('notes', n.id)}
                    className="block w-full rounded-xl border border-line/70 bg-surface px-3 py-2.5 text-left transition hover:border-accent/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">{n.title}</span>
                      <span className="shrink-0 text-[10px] text-ink-muted">{n.folder}</span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-ink-muted">
                      {n.excerpt || '暂无正文摘要'}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <WeeklyReviewModal open={reviewOpen} onClose={() => setReviewOpen(false)} />
    </div>
  );
};
