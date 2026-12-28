import React, { useEffect, useState } from 'react';
import { BarChart3, CalendarCheck, CheckCircle2, Clock, Flame, Sparkles, Trophy } from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { CheckinRecord, CheckinStats, MoodType } from '@/types/workbench';
import { FocusInsightsPanel } from './FocusInsightsPanel';
import { WeeklyReviewModal } from './WeeklyReviewModal';
import { YearlyHeatmap } from './YearlyHeatmap';

const MOODS: Array<{ id: MoodType; emoji: string; label: string }> = [
  { id: 'focused', emoji: '🎯', label: '高度专注' },
  { id: 'calm', emoji: '🌿', label: '平静从容' },
  { id: 'inspired', emoji: '✨', label: '灵感充沛' },
  { id: 'happy', emoji: '☀️', label: '心情愉悦' },
  { id: 'tired', emoji: '🌙', label: '略感疲惫' },
];

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const CheckinView: React.FC = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [records, setRecords] = useState<CheckinRecord[]>([]);
  const [stats, setStats] = useState<CheckinStats | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr());
  const [mood, setMood] = useState<MoodType>('focused');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'checkin' | 'insights'>('checkin');

  const loadAll = async () => {
    const [list, st] = await Promise.all([getApi().checkin.list(), getApi().checkin.stats()]);
    setRecords(list);
    setStats(st);
    const found = list.find((r) => r.date === selectedDate);
    if (found) {
      setMood(found.mood);
      setNote(found.note);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSelectDate = (date: string) => {
    setSelectedDate(date);
    const found = records.find((r) => r.date === date);
    if (found) {
      setMood(found.mood);
      setNote(found.note);
    } else {
      setMood('focused');
      setNote('');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await getApi().checkin.upsert({ date: selectedDate, mood, note: note.trim() });
      await loadAll();
      pushToast(`${selectedDate} 签到记录已保存`, 'success');
    } finally {
      setSaving(false);
    }
  };

  const isToday = selectedDate === todayStr();

  return (
    <div className="h-full overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">每日签到 & 学习热力图</h1>
            <p className="mt-1 text-sm text-ink-muted">
              记录每日心流状态与案头反思，365 天足迹与番茄专注时长自动联动
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-line bg-surface-elevated p-1 text-xs font-medium">
              <button
                onClick={() => setActiveTab('checkin')}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 ${
                  activeTab === 'checkin' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <CalendarCheck className="h-3.5 w-3.5" /> 签到与热力图
              </button>
              <button
                onClick={() => setActiveTab('insights')}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 ${
                  activeTab === 'insights' ? 'bg-accent text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" /> 专注时段洞察
              </button>
            </div>
            <button
              onClick={() => setReviewOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" /> 一键生成周报复盘
            </button>
            {activeTab === 'checkin' && (
              <button
                onClick={() => handleSelectDate(todayStr())}
                className="rounded-xl border border-line bg-surface-elevated px-3.5 py-2 text-xs font-semibold hover:border-accent"
              >
                回到今天 ({todayStr()})
              </button>
            )}
          </div>
        </div>

        {activeTab === 'insights' ? (
          <FocusInsightsPanel />
        ) : (
          <>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-line bg-surface-elevated p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>当前连续签到</span>
              <Flame className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 text-2xl font-bold">{stats?.currentStreak ?? 0} 天</div>
          </div>
          <div className="rounded-2xl border border-line bg-surface-elevated p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>历史最长连签</span>
              <Trophy className="h-4 w-4 text-violet-500" />
            </div>
            <div className="mt-2 text-2xl font-bold">{stats?.longestStreak ?? 0} 天</div>
          </div>
          <div className="rounded-2xl border border-line bg-surface-elevated p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>累计打卡天数</span>
              <CalendarCheck className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-2xl font-bold">{stats?.totalDays ?? 0} 天</div>
          </div>
          <div className="rounded-2xl border border-line bg-surface-elevated p-4">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>累计专注时长</span>
              <Clock className="h-4 w-4 text-accent" />
            </div>
            <div className="mt-2 text-2xl font-bold">
              {((stats?.totalFocusMinutes ?? 0) / 60).toFixed(1)} 小时
            </div>
          </div>
        </div>

        {/* 365-Day Heatmap */}
        <div className="rounded-2xl border border-line bg-surface-elevated p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">近 365 天专注与签到热力图</h2>
            <span className="text-xs text-ink-muted">点击任意方格查看或补记当日心得</span>
          </div>
          <YearlyHeatmap
            records={records}
            selectedDate={selectedDate}
            onSelectDate={handleSelectDate}
          />
        </div>

        {/* Check-in Editor + History */}
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="rounded-2xl border border-line bg-surface-elevated p-5 lg:col-span-3">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold">
                {isToday ? '今日签到打卡' : `补记 / 查看：${selectedDate}`}
              </h2>
              {records.some((r) => r.date === selectedDate) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> 已打卡
                </span>
              )}
            </div>

            <div className="mb-4">
              <label className="mb-2 block text-xs font-medium text-ink-muted">今日学习状态</label>
              <div className="flex flex-wrap gap-2">
                {MOODS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setMood(m.id)}
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      mood === m.id
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line bg-surface hover:border-accent/40'
                    }`}
                  >
                    <span>{m.emoji}</span>
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-4">
              <label className="mb-2 block text-xs font-medium text-ink-muted">
                今日学习心得 / 复盘短记
              </label>
              <textarea
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="记下今天完成的关键推进、遇到的卡点或明日最重要的一件事..."
                className="w-full rounded-xl border border-line bg-surface p-3 text-sm text-ink outline-none focus:border-accent"
              />
            </div>

            <button
              onClick={() => void handleSave()}
              disabled={saving}
              className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50"
            >
              {saving ? '保存中...' : isToday ? '一键完成今日签到' : '保存该日记录'}
            </button>
          </div>

          <div className="rounded-2xl border border-line bg-surface-elevated p-5 lg:col-span-2">
            <h2 className="mb-3 text-base font-bold">最近签到足迹</h2>
            <div className="max-h-[290px] space-y-2.5 overflow-y-auto pr-1">
              {records.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-muted">
                  完成你的第一次签到，开启连签记录！
                </div>
              ) : (
                records.slice(0, 12).map((r) => {
                  const moodObj = MOODS.find((m) => m.id === r.mood) ?? MOODS[0];
                  return (
                    <button
                      key={r.date}
                      onClick={() => handleSelectDate(r.date)}
                      className={`block w-full rounded-xl border p-3 text-left transition ${
                        selectedDate === r.date
                          ? 'border-accent bg-accent/10'
                          : 'border-line/70 bg-surface hover:border-accent/40'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold">{r.date}</span>
                        <span>
                          {moodObj.emoji} {moodObj.label}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-ink-muted">
                        {r.note || '已完成打卡，保持自律节奏'}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
          </>
        )}
      </div>
      <WeeklyReviewModal open={reviewOpen} onClose={() => setReviewOpen(false)} />
    </div>
  );
};
