import React, { useEffect, useState } from 'react';
import { CheckSquare, FileText, RotateCcw, Trash2, X } from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { TrashSnapshot } from '@/types/workbench';

interface TrashModalProps {
  open: boolean;
  defaultTab?: 'notes' | 'todos';
  onClose: () => void;
  onRestored?: (kind: 'note' | 'todo') => void;
}

export const TrashModal: React.FC<TrashModalProps> = ({
  open,
  defaultTab = 'notes',
  onClose,
  onRestored,
}) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [tab, setTab] = useState<'notes' | 'todos'>(defaultTab);
  const [data, setData] = useState<TrashSnapshot>({ notes: [], todos: [] });
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getApi().trash.list();
      setData(snap);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setTab(defaultTab);
      void load();
    }
  }, [open, defaultTab]);

  if (!open) return null;

  const handleRestore = async (kind: 'note' | 'todo', id: string) => {
    await getApi().trash.restore(kind, id);
    await load();
    onRestored?.(kind);
    pushToast(kind === 'note' ? '笔记已从回收站还原' : '待办已从回收站还原', 'success');
  };

  const handlePurge = async (kind: 'note' | 'todo', id: string) => {
    await getApi().trash.purge(kind, id);
    await load();
    pushToast('已彻底删除该记录', 'info');
  };

  const handleEmpty = async () => {
    if (data.notes.length === 0 && data.todos.length === 0) return;
    await getApi().trash.empty();
    await load();
    pushToast('已清空回收站', 'info');
  };

  const formatDeleted = (iso?: string | null) => {
    if (!iso) return '';
    return iso.slice(0, 16).replace('T', ' ');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface-elevated shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <Trash2 className="h-4 w-4 text-rose-500" /> 本地回收站（30 天防误删）
            </h3>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              删除的双链笔记与四象限待办默认保留 30 天，可随时一键还原或彻底清理
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(data.notes.length > 0 || data.todos.length > 0) && (
              <button
                onClick={() => void handleEmpty()}
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-500 hover:bg-rose-500 hover:text-white"
              >
                清空全部
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 border-b border-line px-5 py-2.5 text-xs">
          <button
            onClick={() => setTab('notes')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
              tab === 'notes' ? 'bg-accent text-white' : 'text-ink-muted hover:bg-surface-muted'
            }`}
          >
            <FileText className="h-3.5 w-3.5" /> 笔记 ({data.notes.length})
          </button>
          <button
            onClick={() => setTab('todos')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium ${
              tab === 'todos' ? 'bg-accent text-white' : 'text-ink-muted hover:bg-surface-muted'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" /> 待办 ({data.todos.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-12 text-center text-xs text-ink-muted">加载回收站...</div>
          ) : tab === 'notes' ? (
            data.notes.length === 0 ? (
              <div className="py-12 text-center text-xs text-ink-muted">回收站中暂无已删除笔记</div>
            ) : (
              <div className="space-y-2">
                {data.notes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{n.title}</div>
                      <div className="mt-0.5 truncate text-xs text-ink-muted">
                        {n.folder} · 删除于 {formatDeleted(n.deletedAt)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        onClick={() => void handleRestore('note', n.id)}
                        className="flex items-center gap-1 rounded-lg bg-accent/15 px-2.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> 还原
                      </button>
                      <button
                        onClick={() => void handlePurge('note', n.id)}
                        className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-rose-500 hover:bg-rose-500/10"
                      >
                        彻底删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : data.todos.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">回收站中暂无已删除待办</div>
          ) : (
            <div className="space-y-2">
              {data.todos.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{t.title}</div>
                    <div className="mt-0.5 truncate text-xs text-ink-muted">
                      Q{t.quadrant} {t.dueDate ? `· 截止 ${t.dueDate}` : ''} · 删除于{' '}
                      {formatDeleted(t.deletedAt)}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      onClick={() => void handleRestore('todo', t.id)}
                      className="flex items-center gap-1 rounded-lg bg-accent/15 px-2.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent hover:text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> 还原
                    </button>
                    <button
                      onClick={() => void handlePurge('todo', t.id)}
                      className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-rose-500 hover:bg-rose-500/10"
                    >
                      彻底删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
