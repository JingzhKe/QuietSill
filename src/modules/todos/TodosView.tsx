import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  LayoutGrid,
  List,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrashModal } from '@/components/common/TrashModal';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import { usePomodoroStore } from '@/store/usePomodoroStore';
import type { TodoItem, TodoQuadrant, TodoRecurrence } from '@/types/workbench';

const RECURRENCE_LABELS: Record<TodoRecurrence, string> = {
  none: '不重复',
  daily: '每日循环',
  weekdays: '工作日循环',
  weekly: '每周循环',
  monthly: '每月循环',
};

const QUADRANTS: Array<{
  id: TodoQuadrant;
  title: string;
  subtitle: string;
  color: string;
  badgeClass: string;
}> = [
  {
    id: 1,
    title: '重要且紧急',
    subtitle: '立即优先处理',
    color: '#ef4444',
    badgeClass: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
  },
  {
    id: 2,
    title: '重要不紧急',
    subtitle: '长期核心价值',
    color: '#0ea5e9',
    badgeClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
  },
  {
    id: 3,
    title: '紧急不重要',
    subtitle: '高效速战速决',
    color: '#f59e0b',
    badgeClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
  },
  {
    id: 4,
    title: '不重要不紧急',
    subtitle: '闲暇灵活安排',
    color: '#64748b',
    badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-400',
  },
];

export const TodosView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const isSplitMode = useAppStore((s) => Boolean(s.splitView));
  const bindTodo = usePomodoroStore((s) => s.bindTodo);

  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [viewMode, setViewMode] = useState<'quadrant' | 'list' | 'stats'>('quadrant');
  const [newTitle, setNewTitle] = useState('');
  const [newQuadrant, setNewQuadrant] = useState<TodoQuadrant>(2);
  const [newDue, setNewDue] = useState('');
  const [newRecurrence, setNewRecurrence] = useState<TodoRecurrence>('none');
  const [trashOpen, setTrashOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');

  const load = async () => {
    const list = await getApi().todos.list();
    setTodos(list);
  };

  useEffect(() => {
    void load();
  }, []);

  const selectedTodo = useMemo(
    () => todos.find((t) => t.id === selectedId) ?? null,
    [todos, selectedId]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const created = await getApi().todos.create({
      title: newTitle.trim(),
      quadrant: newQuadrant,
      dueDate: newDue || null,
      recurrence: newRecurrence,
    });
    setNewTitle('');
    setNewDue('');
    setNewRecurrence('none');
    await load();
    setSelectedId(created.id);
    pushToast('已添加待办任务', 'success');
  };

  const toggleTodo = async (todo: TodoItem) => {
    const completingRecurring =
      !todo.completed && Boolean(todo.recurrence && todo.recurrence !== 'none');
    await getApi().todos.update(todo.id, { completed: !todo.completed });
    await load();
    if (completingRecurring) {
      pushToast('已完成本期循环任务，已自动生成下期日程', 'success');
    }
  };

  const deleteTodo = async (id: string) => {
    await getApi().todos.remove(id);
    if (selectedId === id) setSelectedId(null);
    await load();
    pushToast('已移入回收站（30 天内可还原）', 'info');
  };

  const addSubtask = async () => {
    if (!selectedTodo || !newSubtaskTitle.trim()) return;
    await getApi().todos.addSubtask(selectedTodo.id, newSubtaskTitle.trim());
    setNewSubtaskTitle('');
    await load();
  };

  const toggleSubtask = async (subId: string) => {
    await getApi().todos.toggleSubtask(subId);
    await load();
  };

  const removeSubtask = async (subId: string) => {
    await getApi().todos.removeSubtask(subId);
    await load();
  };

  const calcPercent = (t: TodoItem): number => {
    if (t.completed) return 100;
    if (t.subtasks.length === 0) return 0;
    const done = t.subtasks.filter((s) => s.completed).length;
    return Math.round((done / t.subtasks.length) * 100);
  };

  const statsData = useMemo(() => {
    return QUADRANTS.map((q) => {
      const items = todos.filter((t) => t.quadrant === q.id);
      const done = items.filter((t) => t.completed).length;
      return {
        name: q.title,
        total: items.length,
        done,
        rate: items.length > 0 ? Math.round((done / items.length) * 100) : 0,
        color: q.color,
      };
    });
  }, [todos]);

  const overallRate =
    todos.length > 0
      ? Math.round((todos.filter((t) => t.completed).length / todos.length) * 100)
      : 0;

  const renderCard = (t: TodoItem) => {
    const pct = calcPercent(t);
    return (
      <div
        key={t.id}
        onClick={() => setSelectedId(t.id)}
        className={`group cursor-pointer rounded-xl border p-3 transition ${
          selectedId === t.id
            ? 'border-accent bg-accent/10'
            : 'border-line/70 bg-surface hover:border-accent/45'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <button
            onClick={(e) => {
              e.stopPropagation();
              void toggleTodo(t);
            }}
            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
              t.completed
                ? 'border-emerald-500 bg-emerald-500 text-white'
                : 'border-ink-muted/60 hover:border-accent'
            }`}
          >
            {t.completed && <Check className="h-3 w-3" />}
          </button>
          <div className="min-w-0 flex-1">
            <div
              className={`truncate text-sm font-medium ${
                t.completed ? 'text-ink-muted line-through' : ''
              }`}
            >
              {t.title}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
              {t.dueDate && (
                <span className="inline-flex items-center gap-0.5">
                  <Calendar className="h-3 w-3" /> {t.dueDate}
                </span>
              )}
              {t.recurrence && t.recurrence !== 'none' && (
                <span className="inline-flex items-center gap-0.5 rounded bg-violet-500/12 px-1.5 py-0.5 text-[10px] font-medium text-violet-600 dark:text-violet-400">
                  <Repeat className="h-2.5 w-2.5" /> {RECURRENCE_LABELS[t.recurrence]}
                </span>
              )}
              {t.subtasks.length > 0 && (
                <span>
                  子任务 {t.subtasks.filter((s) => s.completed).length}/{t.subtasks.length} ({pct}%)
                </span>
              )}
              {t.focusMinutes > 0 && (
                <span className="inline-flex items-center gap-0.5 text-accent">
                  <Clock className="h-3 w-3" /> {t.focusMinutes}m
                </span>
              )}
            </div>
            {t.subtasks.length > 0 && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full bg-accent transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            )}
          </div>
          {!t.completed && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                bindTodo(t.id, t.title);
                setActiveView('pomodoro');
              }}
              title="绑定到沉浸自习室专注"
              className="rounded-lg p-1.5 text-accent opacity-0 transition hover:bg-accent hover:text-white group-hover:opacity-100"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="relative flex h-full overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden p-4 lg:p-6">
        {/* Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">四象限待办与完成度</h1>
            <p className="text-xs text-ink-muted">
              总完成率 {overallRate}% · 点击任意任务拆分阶段子任务或直接进入番茄专注
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTrashOpen(true)}
              title="打开 30 天防误删回收站"
              className="flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs font-medium text-ink-muted hover:border-accent hover:text-ink"
            >
              <Trash2 className="h-3.5 w-3.5" /> 回收站
            </button>
            <div className="flex rounded-xl border border-line bg-surface-elevated p-1 text-xs font-medium">
              <button
                onClick={() => setViewMode('quadrant')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                  viewMode === 'quadrant' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> 四象限
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                  viewMode === 'list' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <List className="h-3.5 w-3.5" /> 清单
              </button>
              <button
                onClick={() => setViewMode('stats')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                  viewMode === 'stats' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" /> 统计图
              </button>
            </div>
          </div>
        </div>

        {/* Quick Add Form */}
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface-elevated p-2.5"
        >
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="输入新的待办任务，按回车快速创建..."
            className="min-w-[200px] flex-1 bg-transparent px-2 text-sm text-ink outline-none placeholder:text-ink-muted"
          />
          <select
            value={newQuadrant}
            onChange={(e) => setNewQuadrant(Number(e.target.value) as TodoQuadrant)}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink outline-none"
          >
            {QUADRANTS.map((q) => (
              <option key={q.id} value={q.id}>
                Q{q.id} · {q.title}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={newDue}
            onChange={(e) => setNewDue(e.target.value)}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink outline-none"
          />
          <select
            value={newRecurrence}
            onChange={(e) => setNewRecurrence(e.target.value as TodoRecurrence)}
            title="周期重复规则"
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink outline-none"
          >
            {(Object.keys(RECURRENCE_LABELS) as TodoRecurrence[]).map((r) => (
              <option key={r} value={r}>
                {RECURRENCE_LABELS[r]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="flex items-center gap-1 rounded-xl bg-accent px-4 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" /> 添加
          </button>
        </form>

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto pr-1">
          {viewMode === 'quadrant' && (
            <div className={`grid grid-cols-1 gap-4 ${isSplitMode ? '' : 'md:grid-cols-2'}`}>
              {QUADRANTS.map((q) => {
                const items = todos.filter((t) => t.quadrant === q.id);
                return (
                  <div
                    key={q.id}
                    className="flex min-h-[240px] flex-col rounded-2xl border border-line bg-surface-elevated p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <div>
                        <span
                          className={`inline-block rounded-lg px-2 py-0.5 text-xs font-bold ${q.badgeClass}`}
                        >
                          Q{q.id} · {q.title}
                        </span>
                        <span className="ml-2 text-xs text-ink-muted">{q.subtitle}</span>
                      </div>
                      <span className="text-xs font-mono text-ink-muted">{items.length}</span>
                    </div>
                    <div className="space-y-2">
                      {items.length === 0 ? (
                        <div className="py-8 text-center text-xs text-ink-muted">暂无任务</div>
                      ) : (
                        items.map(renderCard)
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'list' && (
            <div className="space-y-2 rounded-2xl border border-line bg-surface-elevated p-4">
              {todos.length === 0 ? (
                <div className="py-12 text-center text-sm text-ink-muted">暂无待办任务</div>
              ) : (
                todos.map(renderCard)
              )}
            </div>
          )}

          {viewMode === 'stats' && (
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-2xl border border-line bg-surface-elevated p-5">
                <h3 className="mb-4 text-sm font-bold">各象限任务完成率 (%)</h3>
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={statsData}>
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="rate" radius={[8, 8, 0, 0]}>
                        {statsData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-2xl border border-line bg-surface-elevated p-5">
                <h3 className="mb-4 text-sm font-bold">任务与专注时长汇总</h3>
                <div className="space-y-3">
                  {statsData.map((s) => (
                    <div
                      key={s.name}
                      className="flex items-center justify-between rounded-xl border border-line/70 bg-surface px-4 py-3 text-sm"
                    >
                      <span className="font-medium">{s.name}</span>
                      <span className="text-xs text-ink-muted">
                        已完成 <strong className="text-ink">{s.done}</strong> / {s.total} （{s.rate}%）
                      </span>
                    </div>
                  ))}
                  <div className="rounded-xl bg-accent/10 p-4 text-xs text-accent">
                    累计绑定待办专注时长：
                    <strong>
                      {todos.reduce((a, b) => a + b.focusMinutes, 0)} 分钟
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Detail Drawer */}
      {selectedTodo && (
        <aside
          className={`flex w-[320px] shrink-0 flex-col border-l border-line bg-surface-elevated p-5 ${
            isSplitMode ? 'absolute inset-y-0 right-0 z-30 shadow-2xl' : ''
          }`}
        >
          <div className="mb-4 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
              <CheckSquare className="h-4 w-4 text-accent" /> 任务详情与子任务
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => void deleteTodo(selectedTodo.id)}
                title="删除任务"
                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <input
            value={selectedTodo.title}
            onChange={(e) => {
              const val = e.target.value;
              setTodos((prev) =>
                prev.map((t) => (t.id === selectedTodo.id ? { ...t, title: val } : t))
              );
            }}
            onBlur={() =>
              void getApi().todos.update(selectedTodo.id, { title: selectedTodo.title })
            }
            className="mb-3 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-bold outline-none focus:border-accent"
          />

          <textarea
            rows={3}
            value={selectedTodo.description}
            placeholder="补充任务说明、验收标准或参考资料..."
            onChange={(e) => {
              const val = e.target.value;
              setTodos((prev) =>
                prev.map((t) => (t.id === selectedTodo.id ? { ...t, description: val } : t))
              );
            }}
            onBlur={() =>
              void getApi().todos.update(selectedTodo.id, {
                description: selectedTodo.description,
              })
            }
            className="mb-4 rounded-xl border border-line bg-surface p-3 text-xs outline-none focus:border-accent"
          />

          <div className="mb-3 grid grid-cols-2 gap-2">
            <select
              value={selectedTodo.quadrant}
              onChange={(e) => {
                const q = Number(e.target.value) as TodoQuadrant;
                void getApi()
                  .todos.update(selectedTodo.id, { quadrant: q })
                  .then(() => load());
              }}
              className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs outline-none"
            >
              {QUADRANTS.map((q) => (
                <option key={q.id} value={q.id}>
                  Q{q.id} · {q.title}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={selectedTodo.dueDate ?? ''}
              onChange={(e) =>
                void getApi()
                  .todos.update(selectedTodo.id, { dueDate: e.target.value || null })
                  .then(() => load())
              }
              className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs outline-none"
            />
          </div>

          <div className="mb-4 flex items-center gap-2 text-xs">
            <Repeat className="h-3.5 w-3.5 text-violet-500" />
            <span className="text-ink-muted">重复规则</span>
            <select
              value={selectedTodo.recurrence ?? 'none'}
              onChange={(e) =>
                void getApi()
                  .todos.update(selectedTodo.id, {
                    recurrence: e.target.value as TodoRecurrence,
                  })
                  .then(() => load())
              }
              className="flex-1 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs outline-none"
            >
              {(Object.keys(RECURRENCE_LABELS) as TodoRecurrence[]).map((r) => (
                <option key={r} value={r}>
                  {RECURRENCE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-2 flex items-center justify-between text-xs font-semibold">
            <span>子任务拆分（完成度 {calcPercent(selectedTodo)}%）</span>
          </div>

          <div className="flex-1 space-y-1.5 overflow-y-auto">
            {selectedTodo.subtasks.map((st) => (
              <div
                key={st.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line/70 bg-surface px-2.5 py-2 text-xs"
              >
                <button
                  onClick={() => void toggleSubtask(st.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                      st.completed
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-ink-muted/60'
                    }`}
                  >
                    {st.completed && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <span className={st.completed ? 'text-ink-muted line-through' : ''}>
                    {st.title}
                  </span>
                </button>
                <button
                  onClick={() => void removeSubtask(st.id)}
                  className="text-ink-muted hover:text-rose-500"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-3 flex gap-1.5">
            <input
              value={newSubtaskTitle}
              onChange={(e) => setNewSubtaskTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void addSubtask();
                }
              }}
              placeholder="新增子任务..."
              className="flex-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-accent"
            />
            <button
              onClick={() => void addSubtask()}
              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white"
            >
              添加
            </button>
          </div>
        </aside>
      )}
      <TrashModal
        open={trashOpen}
        defaultTab="todos"
        onClose={() => setTrashOpen(false)}
        onRestored={(kind) => {
          if (kind === 'todo') void load();
        }}
      />
    </div>
  );
};
