import React, { useEffect, useMemo, useState } from 'react';
import { Award, Clock, Flame, PieChart as PieIcon, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getApi } from '@/core/api';
import type { PomodoroSession } from '@/types/workbench';
import { computeFocusInsights } from './focusInsights';

export const FocusInsightsPanel: React.FC = () => {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const [sessions, setSessions] = useState<PomodoroSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    void getApi()
      .pomodoro.listSessions(90)
      .then((list) => setSessions(list))
      .finally(() => setLoading(false));
  }, []);

  const insights = useMemo(
    () => computeFocusInsights(sessions, rangeDays),
    [sessions, rangeDays]
  );

  const maxHourMinutes = Math.max(1, ...insights.hourly.map((h) => h.minutes));

  return (
    <div className="space-y-5">
      {/* Range Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-ink-muted">
          基于本地番茄钟真实专注记录，自动分析你的 24 小时高效黄金时段与各任务耗时结构
        </div>
        <div className="flex rounded-xl border border-line bg-surface-elevated p-1 text-xs font-medium">
          {([7, 30, 90] as const).map((d) => (
            <button
              key={d}
              onClick={() => setRangeDays(d)}
              className={`rounded-lg px-3 py-1 transition ${
                rangeDays === d ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              近 {d} 天
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface-elevated p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>高效黄金时段</span>
            <Sparkles className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 font-mono text-lg font-bold text-accent">
            {insights.peakWindowLabel}
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface-elevated p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>区间累计专注</span>
            <Clock className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {(insights.totalMinutes / 60).toFixed(1)}{' '}
            <span className="text-xs font-normal text-ink-muted">小时</span>
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface-elevated p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>活跃日均投入</span>
            <Flame className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {insights.avgPerActiveDay}{' '}
            <span className="text-xs font-normal text-ink-muted">分钟/天</span>
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface-elevated p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>单次最长心流</span>
            <Award className="h-4 w-4 text-violet-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {insights.longestSessionMinutes}{' '}
            <span className="text-xs font-normal text-ink-muted">分钟</span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-line bg-surface-elevated py-16 text-center text-xs text-ink-muted">
          正在统计专注记录...
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          {/* 24-Hour Golden Efficiency Curve */}
          <div className="rounded-2xl border border-line bg-surface-elevated p-5 lg:col-span-3">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-bold">24 小时专注时段分布（分钟）</h3>
              <span className="text-[11px] text-ink-muted">
                共 {insights.totalSessions} 个专注周期 · {insights.activeDays} 个活跃日
              </span>
            </div>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={insights.hourly}>
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10 }}
                    interval={2}
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(value: unknown) => [`${Number(value)} 分钟`, '累计专注']}
                  />
                  <Bar dataKey="minutes" radius={[5, 5, 0, 0]}>
                    {insights.hourly.map((entry) => (
                      <Cell
                        key={entry.hour}
                        fill={
                          entry.minutes >= maxHourMinutes * 0.75 && entry.minutes > 0
                            ? '#0ea5e9'
                            : '#94a3b8'
                        }
                        fillOpacity={entry.minutes > 0 ? 0.9 : 0.25}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Task / Subject Breakdown */}
          <div className="rounded-2xl border border-line bg-surface-elevated p-5 lg:col-span-2">
            <div className="mb-3 flex items-center gap-1.5 text-sm font-bold">
              <PieIcon className="h-4 w-4 text-accent" /> 任务 / 科目耗时占比
            </div>
            {insights.byTask.length === 0 ? (
              <div className="py-16 text-center text-xs text-ink-muted">
                近 {rangeDays} 天暂无番茄钟记录，完成一次专注后即可在此查看分布。
              </div>
            ) : (
              <>
                <div className="h-[155px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={insights.byTask}
                        dataKey="minutes"
                        nameKey="name"
                        innerRadius={42}
                        outerRadius={66}
                        paddingAngle={3}
                      >
                        {insights.byTask.map((slice) => (
                          <Cell key={slice.name} fill={slice.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: unknown) => [`${Number(value)} 分钟`, '专注时长']}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-2 max-h-[140px] space-y-2 overflow-y-auto pr-1 text-xs">
                  {insights.byTask.map((s) => (
                    <div key={s.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 truncate font-medium">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: s.color }}
                          />
                          <span className="truncate">{s.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                          {s.minutes}m ({s.percent}%)
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${s.percent}%`, backgroundColor: s.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
