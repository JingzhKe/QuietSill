import React, { useEffect, useState } from 'react';
import { Copy, FileCheck2, Sparkles, X } from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { WeeklyReviewSummary } from '@/types/workbench';

interface WeeklyReviewModalProps {
  open: boolean;
  onClose: () => void;
}

export const WeeklyReviewModal: React.FC<WeeklyReviewModalProps> = ({ open, onClose }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const setActiveView = useAppStore((s) => s.setActiveView);

  const [days, setDays] = useState<7 | 14 | 30>(7);
  const [summary, setSummary] = useState<WeeklyReviewSummary | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    void getApi()
      .review.generateWeekly(days)
      .then((res) => setSummary(res));
  }, [open, days]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!summary) return;
    await navigator.clipboard.writeText(summary.markdown);
    pushToast('周报 Markdown 已复制到剪贴板', 'success');
  };

  const handleSaveAsNote = async () => {
    setSaving(true);
    try {
      const note = await getApi().review.saveWeeklyAsNote(days);
      pushToast(`周报已存入双链笔记库：「${note.title}」`, 'success');
      onClose();
      setActiveView('notes', note.id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-surface-elevated shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-accent" />
            <div>
              <h2 className="text-base font-bold">一键自动周报 / 学习复盘生成器</h2>
              <p className="text-xs text-ink-muted">
                自动汇总专注时长、签到心得、已完成待办、笔记更新与闪念记录
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            {([7, 14, 30] as const).map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  days === d
                    ? 'bg-accent text-white'
                    : 'border border-line bg-surface-elevated text-ink-muted hover:text-ink'
                }`}
              >
                近 {d} 天
              </button>
            ))}
          </div>

          {summary && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
              <span>
                专注 <strong className="text-accent">{summary.totalFocusMinutes}m</strong>
              </span>
              <span>
                签到 <strong className="text-ink">{summary.checkinDays} 天</strong>
              </span>
              <span>
                完成待办 <strong className="text-emerald-500">{summary.completedTodosCount} 项</strong>
              </span>
              <span>
                更新笔记 <strong className="text-violet-500">{summary.updatedNotesCount} 篇</strong>
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <textarea
            readOnly
            rows={16}
            value={summary?.markdown ?? '正在汇总本周期数据...'}
            className="w-full rounded-xl border border-line bg-surface p-4 font-mono text-xs leading-relaxed text-ink outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5">
          <button
            onClick={() => void handleCopy()}
            className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold hover:border-accent"
          >
            <Copy className="h-3.5 w-3.5" /> 复制 Markdown
          </button>
          <button
            onClick={() => void handleSaveAsNote()}
            disabled={saving || !summary}
            className="flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
          >
            <FileCheck2 className="h-3.5 w-3.5" />
            {saving ? '保存中...' : '一键存入双链笔记库并编辑'}
          </button>
        </div>
      </div>
    </div>
  );
};
