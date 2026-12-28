import type { PomodoroSession } from '@/types/workbench';

export interface HourlyFocusPoint {
  hour: number;
  label: string;
  minutes: number;
  sessions: number;
}

export interface TaskFocusSlice {
  name: string;
  minutes: number;
  percent: number;
  sessions: number;
  color: string;
}

export interface FocusInsightsResult {
  totalMinutes: number;
  totalSessions: number;
  activeDays: number;
  avgPerActiveDay: number;
  longestSessionMinutes: number;
  peakWindowLabel: string;
  hourly: HourlyFocusPoint[];
  byTask: TaskFocusSlice[];
}

const SLICE_COLORS = [
  '#0ea5e9',
  '#10b981',
  '#8b5cf6',
  '#f59e0b',
  '#f43f5e',
  '#06b6d4',
  '#6366f1',
  '#64748b',
];

export function computeFocusInsights(
  sessions: PomodoroSession[],
  rangeDays: number,
  nowMs = Date.now()
): FocusInsightsResult {
  const cutoff = nowMs - rangeDays * 86400000;
  const workSessions = sessions.filter((s) => {
    if (s.phase !== 'work') return false;
    const t = new Date(s.startedAt).getTime();
    return !Number.isNaN(t) && t >= cutoff;
  });

  const hourly: HourlyFocusPoint[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    minutes: 0,
    sessions: 0,
  }));

  const taskMap = new Map<string, { minutes: number; sessions: number }>();
  const activeDaySet = new Set<string>();
  let totalMinutes = 0;
  let longestSessionMinutes = 0;

  for (const s of workSessions) {
    const mins = Math.max(0, Number(s.durationMinutes) || 0);
    totalMinutes += mins;
    if (mins > longestSessionMinutes) longestSessionMinutes = mins;

    const d = new Date(s.startedAt);
    const hr = d.getHours();
    if (hr >= 0 && hr < 24) {
      hourly[hr].minutes += mins;
      hourly[hr].sessions += 1;
    }

    const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    activeDaySet.add(dayKey);

    const taskName = (s.todoTitle || '').trim() || '自由专注';
    const cur = taskMap.get(taskName) ?? { minutes: 0, sessions: 0 };
    cur.minutes += mins;
    cur.sessions += 1;
    taskMap.set(taskName, cur);
  }

  // Find peak 2-hour window
  let bestStart = -1;
  let bestSum = 0;
  for (let h = 0; h < 24; h++) {
    const sum2 = hourly[h].minutes + hourly[(h + 1) % 24].minutes;
    if (sum2 > bestSum) {
      bestSum = sum2;
      bestStart = h;
    }
  }
  const peakWindowLabel =
    bestStart >= 0 && bestSum > 0
      ? `${String(bestStart).padStart(2, '0')}:00 – ${String((bestStart + 2) % 24).padStart(2, '0')}:00`
      : '暂无足够记录';

  const sortedTasks = Array.from(taskMap.entries()).sort((a, b) => b[1].minutes - a[1].minutes);
  const topTasks = sortedTasks.slice(0, 7);
  const restTasks = sortedTasks.slice(7);
  if (restTasks.length > 0) {
    const otherMinutes = restTasks.reduce((a, b) => a + b[1].minutes, 0);
    const otherSessions = restTasks.reduce((a, b) => a + b[1].sessions, 0);
    topTasks.push(['其他任务', { minutes: otherMinutes, sessions: otherSessions }]);
  }

  const byTask: TaskFocusSlice[] = topTasks.map(([name, val], idx) => ({
    name,
    minutes: val.minutes,
    sessions: val.sessions,
    percent: totalMinutes > 0 ? Math.round((val.minutes / totalMinutes) * 100) : 0,
    color: SLICE_COLORS[idx % SLICE_COLORS.length],
  }));

  const activeDays = activeDaySet.size;
  return {
    totalMinutes,
    totalSessions: workSessions.length,
    activeDays,
    avgPerActiveDay: activeDays > 0 ? Math.round(totalMinutes / activeDays) : 0,
    longestSessionMinutes,
    peakWindowLabel,
    hourly,
    byTask,
  };
}
