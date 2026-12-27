import React, { useEffect, useState } from 'react';
import { BookTemplate, Copy, Plus, Trash2, X } from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { SnippetItem } from '@/types/workbench';

interface SnippetsModalProps {
  open: boolean;
  onClose: () => void;
  onInsert?: (content: string) => void;
}

export const SnippetsModal: React.FC<SnippetsModalProps> = ({ open, onClose, onInsert }) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [items, setItems] = useState<SnippetItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('全部');
  const [editing, setEditing] = useState<Partial<SnippetItem> | null>(null);

  const load = async () => {
    const list = await getApi().snippets.list();
    setItems(list);
  };

  useEffect(() => {
    if (open) void load();
  }, [open]);

  if (!open) return null;

  const categories = ['全部', ...Array.from(new Set(items.map((i) => i.category)))];
  const visible =
    categoryFilter === '全部' ? items : items.filter((i) => i.category === categoryFilter);

  const handleSave = async () => {
    if (!editing?.title?.trim() || !editing?.content?.trim()) return;
    await getApi().snippets.save({
      id: editing.id,
      title: editing.title.trim(),
      category: editing.category?.trim() || '通用模板',
      content: editing.content,
    });
    setEditing(null);
    await load();
    pushToast('模板片段已保存', 'success');
  };

  const handleRemove = async (id: string) => {
    await getApi().snippets.remove(id);
    await load();
    pushToast('已删除模板片段', 'info');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-surface-elevated shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <BookTemplate className="h-5 w-5 text-accent" />
            <div>
              <h2 className="text-base font-bold">常用文本片段与模板库</h2>
              <p className="text-xs text-ink-muted">
                一键插入当前笔记，也可在全局搜索 <kbd className="rounded bg-surface-muted px-1">Ctrl+K</kbd> 直接回车复制
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setEditing({ title: '', category: '通用模板', content: '' })}
              className="flex items-center gap-1 rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> 新建模板
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-line bg-surface px-5 py-2.5 text-xs">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-lg px-2.5 py-1 font-medium transition ${
                categoryFilter === cat
                  ? 'bg-accent text-white'
                  : 'border border-line bg-surface-elevated text-ink-muted hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {editing && (
            <div className="space-y-2.5 rounded-2xl border border-accent bg-surface p-4">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  value={editing.title ?? ''}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="模板名称（如：组会纪要）"
                  className="rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs outline-none focus:border-accent sm:col-span-2"
                />
                <input
                  value={editing.category ?? ''}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  placeholder="分类（如：办公模板）"
                  className="rounded-xl border border-line bg-surface-elevated px-3 py-2 text-xs outline-none focus:border-accent"
                />
              </div>
              <textarea
                rows={5}
                value={editing.content ?? ''}
                onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                placeholder="输入 Markdown / LaTeX / 常用话术内容..."
                className="w-full rounded-xl border border-line bg-surface-elevated p-3 font-mono text-xs outline-none focus:border-accent"
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-line px-3 py-1.5 text-xs"
                >
                  取消
                </button>
                <button
                  onClick={() => void handleSave()}
                  className="rounded-lg bg-accent px-4 py-1.5 text-xs font-semibold text-white"
                >
                  保存模板
                </button>
              </div>
            </div>
          )}

          {visible.map((sn) => (
            <div
              key={sn.id}
              className="rounded-2xl border border-line bg-surface p-4"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold">{sn.title}</span>
                  <span className="rounded-md bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">
                    {sn.category}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {onInsert && (
                    <button
                      onClick={() => {
                        onInsert(`\n${sn.content}\n`);
                        onClose();
                        pushToast(`已插入模板「${sn.title}」`, 'success');
                      }}
                      className="rounded-lg bg-accent px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      插入当前笔记
                    </button>
                  )}
                  <button
                    onClick={() => {
                      void navigator.clipboard.writeText(sn.content);
                      pushToast(`已复制「${sn.title}」`, 'success');
                    }}
                    className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs hover:border-accent"
                  >
                    <Copy className="h-3 w-3" /> 复制
                  </button>
                  <button
                    onClick={() => setEditing(sn)}
                    className="rounded-lg border border-line px-2.5 py-1 text-xs hover:border-accent"
                  >
                    编辑
                  </button>
                  <button
                    onClick={() => void handleRemove(sn.id)}
                    className="rounded-lg p-1 text-ink-muted hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <pre className="max-h-28 overflow-auto rounded-xl bg-surface-elevated p-2.5 font-mono text-[11px] text-ink-muted">
                {sn.content}
              </pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
