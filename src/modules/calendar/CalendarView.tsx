import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  PanelRight,
  Plus,
  X,
} from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type {
  CheckinRecord,
  MilestoneItem,
  PomodoroSession,
  TimeBlockItem,
  TodoItem,
  TodoQuadrant,
} from '@/types/workbench';

const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function startOfMondayWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const wd = (copy.getDay() + 6) % 7; // Mon=0 ... Sun=6
  copy.setDate(copy.getDate() - wd);
  return copy;
}

function buildMonthCells(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const start = startOfMondayWeek(first);
  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    cells.push(d);
  }
  return cells;
}

function buildWeekCells(anchor: Date): Date[] {
  const start = startOfMondayWeek(anchor);
  const cells: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    cells.push(d);
  }
  return cells;
}

function formatMin(m: number): string {
  const h = Math.floor(m / 60);
  const min = m % 60;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

const QUADRANT_DOT: Record<TodoQuadrant, string> = {
  1: 'bg-rose-500',
  2: 'bg-sky-500',
  3: 'bg-amber-500',
  4: 'bg-slate-400',
};

export const CalendarView: React.FC = () => {
  const setActiveView = useAppStore((s) => s.setActiveView);
  const pushToast = useAppStore((s) => s.pushToast);
  const isSplitMode = useAppStore((s) => Boolean(s.splitView));

  const todayYmd = toYmd(new Date());
  const [mode, setMode] = useState<'month' | 'week'>('month');
  const [cursor, setCursor] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayYmd);
  const [showDayPanel, setShowDayPanel] = useState(!isSplitMode);

  useEffect(() => {
    setShowDayPanel(!isSplitMode);
  }, [isSplitMode]);

  const [milestones, setMilestones] = useState<MilestoneItem[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [sessions, setSessions] = useState<PomodoroSession[]>([]);
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);
  const [dayBlocks, setDayBlocks] = useState<TimeBlockItem[]>([]);
  const [quickTodoTitle, setQuickTodoTitle] = useState('');

  const loadAll = async () => {
    const api = getApi();
    const [ms, td, ps, ck] = await Promise.all([
      api.milestones.list(),
      api.todos.list(),
      api.pomodoro.listSessions(180),
      api.checkin.list(),
    ]);
    setMilestones(ms);
    setTodos(td);
    setSessions(ps);
    setCheckins(ck);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    void getApi()
      .timeblocks.listByDate(selectedDate)
      .then((list) => setDayBlocks(list));
  }, [selectedDate]);

  const focusByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) {
      if (s.phase !== 'work') continue;
      const day = s.startedAt.slice(0, 10);
      map.set(day, (map.get(day) ?? 0) + (s.durationMinutes || 0));
    }
    for (const c of checkins) {
      const prev = map.get(c.date) ?? 0;
      if (c.focusMinutes > prev) map.set(c.date, c.focusMinutes);
    }
    return map;
  }, [sessions, checkins]);

  const checkinByDate = useMemo(() => {
    const map = new Map<string, CheckinRecord>();
    checkins.forEach((c) => map.set(c.date, c));
    return map;
  }, [checkins]);

  const milestonesByDate = useMemo(() => {
    const map = new Map<string, MilestoneItem[]>();
    for (const m of milestones) {
      const arr = map.get(m.targetDate) ?? [];
      arr.push(m);
      map.set(m.targetDate, arr);
    }
    return map;
  }, [milestones]);

  const todosByDate = useMemo(() => {
    const map = new Map<string, TodoItem[]>();
    for (const t of todos) {
      if (!t.dueDate) continue;
      const arr = map.get(t.dueDate) ?? [];
      arr.push(t);
      map.set(t.dueDate, arr);
    }
    return map;
  }, [todos]);

  const cells = useMemo(
    () =>
      mode === 'month'
        ? buildMonthCells(cursor.getFullYear(), cursor.getMonth())
        : buildWeekCells(cursor),
    [mode, cursor]
  );

  const shiftPeriod = (delta: number) => {
    setCursor((prev) => {
      const d = new Date(prev);
      if (mode === 'month') {
        d.setDate(1);
        d.setMonth(d.getMonth() + delta);
      } else {
        d.setDate(d.getDate() + delta * 7);
      }
      return d;
    });
  };

  const handleToggleTodo = async (todo: TodoItem) => {
    await getApi().todos.update(todo.id, { completed: !todo.completed });
    await loadAll();
  };

  const handleQuickAddTodo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTodoTitle.trim()) return;
    await getApi().todos.create({
      title: quickTodoTitle.trim(),
      quadrant: 2,
      dueDate: selectedDate,
    });
    setQuickTodoTitle('');
    await loadAll();
    pushToast(`已添加 ${selectedDate} 待办`, 'success');
  };

  const selectedMilestones = milestonesByDate.get(selectedDate) ?? [];
  const selectedTodos = todosByDate.get(selectedDate) ?? [];
  const selectedFocus = focusByDate.get(selectedDate) ?? 0;
  const selectedCheckin = checkinByDate.get(selectedDate) ?? null;

  const titleText =
    mode === 'month'
      ? `${cursor.getFullYear()} 年 ${cursor.getMonth() + 1} 月`
      : `${toYmd(cells[0])} ~ ${toYmd(cells[6])}`;

  return (
    <div className="relative flex h-full overflow-hidden">
      {/* Main Calendar Board */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden p-4 lg:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">日程总览</h1>
            <p className="text-xs text-ink-muted">
              整合重要节点倒数日、四象限待办截止日与每日专注时长
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-line bg-surface-elevated p-1 text-xs">
              <button
                onClick={() => shiftPeriod(-1)}
                className="rounded-lg p-1.5 hover:bg-surface-muted"
                title="上一周期"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[128px] text-center font-bold">{titleText}</span>
              <button
                onClick={() => shiftPeriod(1)}
                className="rounded-lg p-1.5 hover:bg-surface-muted"
                title="下一周期"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              onClick={() => {
                const now = new Date();
                setCursor(now);
                setSelectedDate(toYmd(now));
              }}
              className="rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs font-semibold hover:border-accent"
            >
              回到今天
            </button>

            <div className="flex rounded-xl border border-line bg-surface-elevated p-1 text-xs font-medium">
              <button
                onClick={() => setMode('month')}
                className={`rounded-lg px-3 py-1.5 ${
                  mode === 'month' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                月视图
              </button>
              <button
                onClick={() => setMode('week')}
                className={`rounded-lg px-3 py-1.5 ${
                  mode === 'week' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                周视图
              </button>
            </div>

            <button
              onClick={() => setShowDayPanel((v) => !v)}
              title={showDayPanel ? '收起当日详情栏' : '展开当日详情栏'}
              className={`rounded-xl border border-line p-2 transition ${
                showDayPanel
                  ? 'border-accent/50 bg-accent/15 text-accent'
                  : 'bg-surface-elevated text-ink-muted hover:text-ink'
              }`}
            >
              <PanelRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="mb-1.5 grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-ink-muted">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        {/* Grid */}
        <div
          className={`grid flex-1 grid-cols-7 gap-1.5 overflow-y-auto ${
            mode === 'month' ? 'grid-rows-6' : 'grid-rows-1'
          }`}
        >
          {cells.map((d) => {
            const ymd = toYmd(d);
            const inCurrentMonth = d.getMonth() === cursor.getMonth();
            const isToday = ymd === todayYmd;
            const isSelected = ymd === selectedDate;
            const msList = milestonesByDate.get(ymd) ?? [];
            const tdList = todosByDate.get(ymd) ?? [];
            const focusMin = focusByDate.get(ymd) ?? 0;
            const hasCheckin = checkinByDate.has(ymd);

            return (
              <div
                key={ymd}
                onClick={() => {
                  setSelectedDate(ymd);
                  if (isSplitMode) setShowDayPanel(true);
                }}
                className={`flex cursor-pointer flex-col overflow-hidden rounded-xl border p-2 transition ${
                  isSelected
                    ? 'border-accent bg-accent/10 ring-1 ring-accent/40'
                    : 'border-line/80 bg-surface-elevated hover:border-accent/50'
                } ${mode === 'month' && !inCurrentMonth ? 'opacity-45' : ''}`}
              >
                <div className="mb-1 flex items-center justify-between gap-1">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                      isToday ? 'bg-accent text-white' : 'text-ink'
                    }`}
                  >
                    {d.getDate()}
                  </span>
                  <div className="flex items-center gap-1">
                    {hasCheckin && (
                      <span
                        title="当日已签到"
                        className="h-2 w-2 rounded-full bg-emerald-500"
                      />
                    )}
                    {focusMin > 0 && (
                      <span className="rounded bg-accent/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
                        {focusMin}m
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex-1 space-y-1 overflow-y-auto">
                  {msList.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        borderLeftColor: m.color || '#0ea5e9',
                        backgroundColor: `${m.color || '#0ea5e9'}18`,
                      }}
                      className="flex items-center gap-1 truncate rounded border-l-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink"
                    >
                      <Flag className="h-2.5 w-2.5 shrink-0" style={{ color: m.color }} />
                      <span className="truncate">{m.title}</span>
                    </div>
                  ))}

                  {(mode === 'week' ? tdList : tdList.slice(0, 3)).map((t) => (
                    <div
                      key={t.id}
                      onClick={(e) => {
                        if (mode === 'week') {
                          e.stopPropagation();
                          void handleToggleTodo(t);
                        }
                      }}
                      className={`flex items-center gap-1.5 truncate rounded bg-surface px-1.5 py-0.5 text-[11px] ${
                        t.completed ? 'text-ink-muted line-through opacity-70' : 'text-ink'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${QUADRANT_DOT[t.quadrant]}`}
                      />
                      <span className="truncate">{t.title}</span>
                    </div>
                  ))}

                  {mode === 'month' && tdList.length > 3 && (
                    <div className="px-1 text-[10px] text-ink-muted">
                      +{tdList.length - 3} 项待办
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Selected-Day Detail Panel */}
      {showDayPanel && (
      <aside
        className={`flex w-[300px] shrink-0 flex-col overflow-y-auto border-l border-line bg-surface-elevated p-5 ${
          isSplitMode ? 'absolute inset-y-0 right-0 z-30 shadow-2xl' : ''
        }`}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <div className="text-base font-bold">{selectedDate}</div>
            <div className="text-xs text-ink-muted">
              {selectedDate === todayYmd ? '今天' : '选中日期日程详情'}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {selectedFocus > 0 && (
              <span className="flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent">
                <Clock className="h-3.5 w-3.5" /> {selectedFocus} 分钟
              </span>
            )}
            {isSplitMode && (
              <button
                onClick={() => setShowDayPanel(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Milestones */}
        <div className="mb-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-ink-muted">
            <span>重要节点倒数日 ({selectedMilestones.length})</span>
            <button
              onClick={() => setActiveView('dashboard')}
              className="text-[11px] font-medium text-accent hover:underline"
            >
              管理
            </button>
          </div>
          {selectedMilestones.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line px-3 py-2.5 text-xs text-ink-muted">
              当日无到期节点
            </div>
          ) : (
            selectedMilestones.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-line bg-surface p-3 text-xs"
              >
                <div className="flex items-center justify-between font-semibold">
                  <span className="flex items-center gap-1.5">
                    <Flag className="h-3.5 w-3.5" style={{ color: m.color }} />
                    {m.title}
                  </span>
                  <span className="font-mono text-accent">{m.progress}%</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${m.progress}%`, backgroundColor: m.color }}
                  />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Todos due on selectedDate */}
        <div className="mb-4 space-y-2">
          <div className="text-xs font-bold text-ink-muted">
            当日截止待办 ({selectedTodos.length})
          </div>
          <div className="space-y-1.5">
            {selectedTodos.map((t) => (
              <button
                key={t.id}
                onClick={() => void handleToggleTodo(t)}
                className="flex w-full items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-left text-xs hover:border-accent/60"
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    t.completed
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : 'border-ink-muted/60'
                  }`}
                >
                  {t.completed && <Check className="h-3 w-3" />}
                </span>
                <span className={`flex-1 truncate ${t.completed ? 'text-ink-muted line-through' : ''}`}>
                  {t.title}
                </span>
                <span className={`h-2 w-2 rounded-full ${QUADRANT_DOT[t.quadrant]}`} />
              </button>
            ))}
          </div>

          <form onSubmit={(e) => void handleQuickAddTodo(e)} className="flex gap-1.5 pt-1">
            <input
              value={quickTodoTitle}
              onChange={(e) => setQuickTodoTitle(e.target.value)}
              placeholder={`添加 ${selectedDate} 待办...`}
              className="flex-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs outline-none focus:border-accent"
            />
            <button
              type="submit"
              className="flex items-center gap-0.5 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        {/* TimeBlocks on selectedDate */}
        <div className="mb-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-ink-muted">
            <span>时间块安排 ({dayBlocks.length})</span>
            <button
              onClick={() => setActiveView('timeblock')}
              className="flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
            >
              <CalendarClock className="h-3 w-3" /> 排程
            </button>
          </div>
          {dayBlocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line px-3 py-2.5 text-xs text-ink-muted">
              当日暂无时间块
            </div>
          ) : (
            dayBlocks.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2 text-xs"
              >
                <span className="truncate font-medium">{b.title}</span>
                <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                  {formatMin(b.startMinute)}–{formatMin(b.startMinute + b.durationMinutes)}
                </span>
              </div>
            ))
          )}
        </div>

        {/* Check-in note */}
        {selectedCheckin && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
            <div className="font-semibold text-emerald-700 dark:text-emerald-300">
              当日签到感悟（{selectedCheckin.mood}）
            </div>
            <p className="mt-1 leading-relaxed text-ink">
              {selectedCheckin.note || '已完成打卡，稳步推进。'}
            </p>
          </div>
        )}
      </aside>
      )}
    </div>
  );
};
