import React, { useEffect, useState } from 'react';
import { BookOpen, Copy, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { getApi } from '@/core/api';
import { useAppStore } from '@/store/useAppStore';
import type { ZoteroItemHit, ZoteroStatus } from '@/types/workbench';

interface ZoteroCiteModalProps {
  open: boolean;
  onClose: () => void;
  onInsert: (text: string) => void;
}

type CiteFormat = 'gbt7714' | 'apa7' | 'intext' | 'card';

function formatCitationText(item: ZoteroItemHit, format: CiteFormat): string {
  const firstAuthor = item.authors[0] || '佚名';
  const year = item.year || 'n.d.';
  if (format === 'gbt7714') {
    return `\n${item.gbt7714}\n`;
  }
  if (format === 'apa7') {
    return `\n${item.apa7}\n`;
  }
  if (format === 'intext') {
    const authorLabel =
      item.authors.length > 2
        ? `${firstAuthor} 等`
        : item.authors.length === 2
        ? `${item.authors[0]}、${item.authors[1]}`
        : firstAuthor;
    return `（${authorLabel}，${year}）`;
  }
  // Literature reading card
  const authorsStr = item.authors.length > 0 ? item.authors.join('、') : '未知作者';
  return `\n> ### 📚 ${item.title}\n> - **作者与年份**：${authorsStr}（${year}）\n> - **出处**：${item.journal || '未标注期刊'}${item.volume ? ` ${item.volume}` : ''}${item.issue ? `(${item.issue})` : ''}${item.pages ? `: ${item.pages}` : ''}\n> - **GB/T 7714**：${item.gbt7714}\n> - **APA 7th**：${item.apa7}\n${item.doi ? `> - **DOI**：${item.doi}\n` : ''}> - **核心发现与批注**：\n\n`;
}

export const ZoteroCiteModal: React.FC<ZoteroCiteModalProps> = ({
  open,
  onClose,
  onInsert,
}) => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [status, setStatus] = useState<ZoteroStatus | null>(null);
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState<CiteFormat>('gbt7714');
  const [hits, setHits] = useState<ZoteroItemHit[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void Promise.all([getApi().zotero.status(), getApi().zotero.search('', 25)])
      .then(([st, items]) => {
        setStatus(st);
        setHits(items);
      })
      .finally(() => setLoading(false));
  }, [open]);

  const handleSearch = async (q: string) => {
    setQuery(q);
    setLoading(true);
    try {
      const items = await getApi().zotero.search(q, 30);
      setHits(items);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-surface-elevated shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <BookOpen className="h-4 w-4 text-accent" /> 从本地 Zotero 文献库一键插入引文
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              {status?.available
                ? `临时快照只读模式已连接（${status.sizeMb} MB）· 绝不锁库或修改 Zotero 原文件`
                : '未检测到本地 Zotero 数据库，可在「设置」中指定 zotero.sqlite 路径'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 border-b border-line px-5 py-3">
          <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs">
            <Search className="h-4 w-4 text-ink-muted" />
            <input
              autoFocus
              value={query}
              onChange={(e) => void handleSearch(e.target.value)}
              placeholder="输入文献标题、作者、期刊、年份或 DOI 实时检索..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-ink-muted">插入格式：</span>
            {(
              [
                { id: 'gbt7714', label: 'GB/T 7714-2015' },
                { id: 'apa7', label: 'APA 7th' },
                { id: 'intext', label: '文中夹注 (作者, 年份)' },
                { id: 'card', label: '完整文献精读卡片' },
              ] as Array<{ id: CiteFormat; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setFormat(f.id)}
                className={`rounded-lg border px-2.5 py-1 transition ${
                  format === f.id
                    ? 'border-accent bg-accent/15 font-semibold text-accent'
                    : 'border-line bg-surface text-ink-muted hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-12 text-center text-xs text-ink-muted">正在只读检索 Zotero 快照...</div>
          ) : !status?.available ? (
            <div className="rounded-xl border border-line bg-surface p-6 text-center text-xs text-ink-muted">
              未找到本地 <code>zotero.sqlite</code>。请先打开 Zotero 或在「设置与备份」中填写本地数据库路径。
            </div>
          ) : hits.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              未匹配到文献条目，请更换关键词重试
            </div>
          ) : (
            <div className="space-y-2.5">
              {hits.map((item) => (
                <div
                  key={item.itemId}
                  className="rounded-xl border border-line bg-surface p-3.5 transition hover:border-accent/50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-ink">{item.title}</div>
                      <div className="mt-1 text-xs text-ink-muted">
                        {item.authors.join('、') || '未知作者'}
                        {item.year ? ` · ${item.year}` : ''}
                        {item.journal ? ` · ${item.journal}` : ''}
                      </div>
                      <div className="mt-2 rounded-lg bg-surface-muted/70 px-2.5 py-1.5 font-mono text-[11px] text-ink-muted">
                        {format === 'apa7'
                          ? item.apa7
                          : format === 'intext'
                          ? formatCitationText(item, 'intext')
                          : item.gbt7714}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col gap-1.5">
                      <button
                        onClick={() => {
                          onInsert(formatCitationText(item, format));
                          pushToast('已插入 Zotero 文献引文', 'success');
                          onClose();
                        }}
                        className="flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110"
                      >
                        <Plus className="h-3.5 w-3.5" /> 插入笔记
                      </button>
                      <button
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            formatCitationText(item, format).trim()
                          );
                          pushToast('已复制该引文到剪贴板', 'info');
                        }}
                        className="flex items-center justify-center gap-1 rounded-lg border border-line px-2.5 py-1 text-[11px] text-ink-muted hover:border-accent hover:text-ink"
                      >
                        <Copy className="h-3 w-3" /> 复制
                      </button>
                    </div>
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
