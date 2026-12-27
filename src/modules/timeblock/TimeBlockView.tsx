import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import { usePomodoroStore } from '@/store/usePomodoroStore';
import type { PomodoroSession, TimeBlockItem, TodoItem } from '@/types/workbench';

const HOURS = Array.from({ length: 17 }, (_, i) => i + 7); // 07:00 .. 23:00
const COLORS = ['#0ea5e9', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e'];

function formatDateOffset(baseDate: string, offsetDays: number): string {
  const d = new Date(`${baseDate}T00:00:00`);
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function minToTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const TimeBlockView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const bindTodo = usePomodoroStore((s) => s.bindTodo);

  const [date, setDate] = useState(todayStr());
  const [blocks, setBlocks] = useState<TimeBlockItem[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [sessions, setSessions] = useState<PomodoroSession[]>([]);

  // Quick-add form
  const [title, setTitle] = useState('');
  const [startHour, setStartHour] = useState(9);
  const [startMin, setStartMin] = useState(0);
  const [duration, setDuration] = useState(60);
  const [color, setColor] = useState(COLORS[0]);
  const [selectedTodoId, setSelectedTodoId] = useState<string | null>(null);

  const load = async (targetDate: string) => {
    const [tb, td, sess] = await Promise.all([
      getApi().timeblocks.listByDate(targetDate),
      getApi().todos.list(),
      getApi().pomodoro.listSessions(14),
    ]);
    setBlocks(tb);
    setTodos(td.filter((t) => !t.completed));
    setSessions(sess.filter((s) => s.phase === 'work' && s.startedAt.startsWith(targetDate)));
  };

  useEffect(() => {
    void load(date);
  }, [date]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await getApi().timeblocks.create({
      date,
      title: title.trim(),
      startMinute: startHour * 60 + startMin,
      durationMinutes: duration,
      color,
      todoId: selectedTodoId,
    });
    setTitle('');
    setSelectedTodoId(null);
    await load(date);
    pushToast('已排入今日时间块', 'success');
  };

  const quickScheduleTodo = async (todo: TodoItem, hour?: number) => {
    const chosenHour = hour ?? Math.min(22, Math.max(8, new Date().getHours()));
    await getApi().timeblocks.create({
      date,
      title: todo.title,
      startMinute: chosenHour * 60,
      durationMinutes: 60,
      color: COLORS[(todo.quadrant - 1) % COLORS.length],
      todoId: todo.id,
    });
    await load(date);
    pushToast(`已将「${todo.title}」排入 ${String(chosenHour).padStart(2, '0')}:00`, 'success');
  };

  const toggleBlock = async (b: TimeBlockItem) => {
    await getApi().timeblocks.update(b.id, { completed: !b.completed });
    await load(date);
  };

  const adjustDuration = async (b: TimeBlockItem, delta: number) => {
    const next = Math.max(15, Math.min(240, b.durationMinutes + delta));
    await getApi().timeblocks.update(b.id, { durationMinutes: next });
    await load(date);
  };

  const removeBlock = async (id: string) => {
    await getApi().timeblocks.remove(id);
    await load(date);
  };

  const totalPlannedMin = useMemo(
    () => blocks.reduce((acc, b) => acc + b.durationMinutes, 0),
    [blocks]
  );
  const completedPlannedMin = useMemo(
    () => blocks.filter((b) => b.completed).reduce((acc, b) => acc + b.durationMinutes, 0),
    [blocks]
  );
  const actualFocusMin = useMemo(
    () => sessions.reduce((acc, s) => acc + s.durationMinutes, 0),
    [sessions]
  );

  return (
    <div className="flex h-full overflow-hidden">
      {/* Main Timeline */}
      <div className="flex flex-1 flex-col overflow-hidden p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">今日时间块规划（Time Blocking）</h1>
            <p className="text-xs text-ink-muted">
              计划排程 {totalPlannedMin}m（已完成 {completedPlannedMin}m） · 实际番茄专注{' '}
              <strong className="text-accent">{actualFocusMin}m</strong>
            </p>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-line bg-surface-elevated p-1 text-xs">
            <button
              onClick={() => setDate((d) => formatDateOffset(d, -1))}
              className="rounded-lg p-1.5 hover:bg-surface-muted"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => setDate(todayStr())}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1 font-mono font-semibold hover:bg-surface-muted"
            >
              <Calendar className="h-3.5 w-3.5 text-accent" /> {date}
            </button>
            <button
              onClick={() => setDate((d) => formatDateOffset(d, 1))}
              className="rounded-lg p-1.5 hover:bg-surface-muted"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Add Time Block Bar */}
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface-elevated p-2.5 text-xs"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="输入时间块安排（例如：撰写论文方法论章节 / 文献精读）..."
            className="min-w-[180px] flex-1 bg-transparent px-2 text-sm text-ink outline-none placeholder:text-ink-muted"
          />
          <select
            value={startHour}
            onChange={(e) => setStartHour(Number(e.target.value))}
            className="rounded-lg border border-line bg-surface px-2 py-1.5 font-mono outline-none"
          >
            {HOURS.map((h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}时
              </option>
            ))}
          </select>
          <select
            value={startMin}
            onChange={(e) => setStartMin(Number(e.target.value))}
            className="rounded-lg border border-line bg-surface px-2 py-1.5 font-mono outline-none"
          >
            {[0, 15, 30, 45].map((m) => (
              <option key={m} value={m}>
                {String(m).padStart(2, '0')}分
              </option>
            ))}
          </select>
          <select
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="rounded-lg border border-line bg-surface px-2 py-1.5 outline-none"
          >
            {[30, 45, 60, 90, 120, 180].map((d) => (
              <option key={d} value={d}>
                {d} 分钟
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 px-1">
            {COLORS.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                className={`h-4 w-4 rounded-full ${color === c ? 'ring-2 ring-ink ring-offset-1' : ''}`}
              />
            ))}
          </div>
          <button
            type="submit"
            className="flex items-center gap-1 rounded-xl bg-accent px-3.5 py-1.5 font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> 排入时间轴
          </button>
        </form>

        {/* Hour-by-Hour Timeline */}
        <div className="flex-1 overflow-y-auto rounded-2xl border border-line bg-surface-elevated p-4">
          <div className="space-y-1">
            {HOURS.map((hour) => {
              const hourStart = hour * 60;
              const hourEnd = hourStart + 60;
              const hourBlocks = blocks.filter(
                (b) => b.startMinute >= hourStart && b.startMinute < hourEnd
              );
              return (
                <div
                  key={hour}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const todoId = e.dataTransfer.getData('text/plain');
                    const found = todos.find((t) => t.id === todoId);
                    if (found) void quickScheduleTodo(found, hour);
                  }}
                  className="group flex min-h-[54px] items-start gap-3 border-t border-line/50 py-1.5 first:border-t-0"
                >
                  <button
                    onClick={() => {
                      setStartHour(hour);
                      setStartMin(0);
                    }}
                    title="点此选中该起始小时"
                    className="w-14 shrink-0 pt-1 text-right font-mono text-xs text-ink-muted hover:text-accent"
                  >
                    {String(hour).padStart(2, '0')}:00
                  </button>

                  <div className="flex-1 space-y-1.5">
                    {hourBlocks.length === 0 ? (
                      <div className="h-8 rounded-lg border border-dashed border-transparent transition group-hover:border-line/70 group-hover:bg-surface/40" />
                    ) : (
                      hourBlocks.map((b) => (
                        <div
                          key={b.id}
                          style={{ borderLeftColor: b.color }}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/70 border-l-4 bg-surface px-3 py-2 text-xs transition ${
                            b.completed ? 'opacity-60' : ''
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <button
                              onClick={() => void toggleBlock(b)}
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                b.completed
                                  ? 'border-emerald-500 bg-emerald-500 text-white'
                                  : 'border-ink-muted/60'
                              }`}
                            >
                              {b.completed && <Check className="h-3 w-3" />}
                            </button>
                            <span className="font-mono text-[11px] text-ink-muted">
                              {minToTime(b.startMinute)}–{minToTime(b.startMinute + b.durationMinutes)}
                            </span>
                            <span
                              className={`truncate font-semibold ${
                                b.completed ? 'line-through' : ''
                              }`}
                            >
                              {b.title}
                            </span>
                            <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] text-ink-muted">
                              {b.durationMinutes}m
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => void adjustDuration(b, -15)}
                              className="rounded px-1.5 py-0.5 text-[11px] text-ink-muted hover:bg-surface-muted"
                            >
                              -15m
                            </button>
                            <button
                              onClick={() => void adjustDuration(b, 15)}
                              className="rounded px-1.5 py-0.5 text-[11px] text-ink-muted hover:bg-surface-muted"
                            >
                              +15m
                            </button>
                            <button
                              onClick={() => {
                                bindTodo(b.todoId, b.title);
                                setActiveView('pomodoro');
                              }}
                              title="进入自习室专注该时间块"
                              className="rounded-lg bg-accent/15 p-1 text-accent hover:bg-accent hover:text-white"
                            >
                              <Play className="h-3 w-3 fill-current" />
                            </button>
                            <button
                              onClick={() => void removeBlock(b.id)}
                              className="rounded p-1 text-ink-muted hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Column: Draggable Todos + Actual Focus Log */}
      <aside className="hidden w-[300px] shrink-0 flex-col border-l border-line bg-surface-elevated p-4 lg:flex">
        <div className="mb-3">
          <h2 className="text-sm font-bold">待排程四象限任务</h2>
          <p className="text-[11px] text-ink-muted">拖拽到左侧任意小时槽，或点击快速排程</p>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto pr-1">
          {todos.length === 0 ? (
            <div className="py-8 text-center text-xs text-ink-muted">暂无未完成待办</div>
          ) : (
            todos.map((t) => (
              <div
                key={t.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                className="flex cursor-grab items-center justify-between gap-2 rounded-xl border border-line/80 bg-surface p-2.5 text-xs active:cursor-grabbing"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{t.title}</div>
                  <div className="text-[10px] text-ink-muted">Q{t.quadrant} 象限</div>
                </div>
                <button
                  onClick={() => void quickScheduleTodo(t)}
                  className="shrink-0 rounded-lg bg-accent/15 px-2 py-1 text-[11px] font-semibold text-accent hover:bg-accent hover:text-white"
                >
                  排入
                </button>
              </div>
            ))
          )}
        </div>

        <div className="mt-4 border-t border-line pt-4">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-bold">
            <Clock className="h-4 w-4 text-accent" /> 当日实际专注记录 ({sessions.length})
          </h2>
          <div className="max-h-[200px] space-y-1.5 overflow-y-auto pr-1">
            {sessions.length === 0 ? (
              <div className="py-4 text-center text-xs text-ink-muted">当日暂无已结算番茄钟</div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className="rounded-lg border border-line/70 bg-surface px-2.5 py-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-ink-muted">
                      {s.startedAt.slice(11, 16)}
                    </span>
                    <span className="font-semibold text-accent">+{s.durationMinutes} 分钟</span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px]">
                    {s.todoTitle || '自由专注周期'}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};
